// Local-only comparison of manually verified public search observations.
import {readFileSync,writeFileSync,realpathSync} from 'node:fs';
import {dirname,resolve,relative,isAbsolute} from 'node:path';
import {fileURLToPath} from 'node:url';
import {pathToFileURL} from 'node:url';
const statuses=new Set(['found','not-found','unavailable']);
function check(record){
 if(!record||record.schema!==1||!/^\d{4}-\d{2}-\d{2}T.*Z$/.test(record.observedAt)||!Number.isFinite(Date.parse(record.observedAt))||!Array.isArray(record.observations)||!record.observations.length)throw Error('Invalid audit envelope');
 const byId=new Map(),identities=new Set();
 for(const x of record.observations){
  if(!x||typeof x.id!=='string'||!x.id.trim()||byId.has(x.id)||typeof x.query!=='string'||!x.query.trim()||typeof x.provider!=='string'||!x.provider.trim()||!statuses.has(x.status))throw Error('Invalid or duplicate observation');
  const identity=JSON.stringify([x.provider,x.query]);if(identities.has(identity))throw Error('Duplicate provider/query identity');identities.add(identity);
  if(typeof x.evidence!=='string'||!x.evidence.trim())throw Error('Evidence or access limitation required');
  if(x.status==='found'){
   let url;try{url=new URL(x.resultUrl)}catch{throw Error('Found observation needs result URL')}
   if(url.origin!=='https://ankit-parekh.org'||url.username||url.password||url.search||url.hash||url.href!==x.resultUrl)throw Error('Found result must be canonical portfolio host');
  }else if(x.resultUrl!==undefined)throw Error('Non-found observation cannot have result URL');
  if(x.status==='unavailable'&&!x.evidence.trim())throw Error('Unavailable requires limitation');
  byId.set(x.id,x);
 }
 return byId;
}
export function compare(previous,current){
 const a=check(previous),b=check(current);
 if(Date.parse(current.observedAt)<=Date.parse(previous.observedAt))throw Error('Current audit must be newer');
 const changes=[];
 for(const [id,x] of b){
  const old=a.get(id);
  if(old&&(old.query!==x.query||old.provider!==x.provider))throw Error('Query/provider changed for '+id);
  let change='unchanged';
  if(!old)change='new-query';
  else if(x.status==='unavailable'||old.status==='unavailable')change='not-comparable';
  else if(old.status==='not-found'&&x.status==='found')change='new-appearance';
  else if(old.status==='found'&&x.status==='not-found')change='lost-appearance';
  else if(old.status==='found'&&x.status==='found'&&old.resultUrl!==x.resultUrl)change='result-changed';
  changes.push({id,provider:x.provider,query:x.query,previous:old?.status??null,current:x.status,change,evidence:x.evidence,...(x.resultUrl?{resultUrl:x.resultUrl}:{})});
 }
 for(const [id,x] of a)if(!b.has(id))changes.push({id,provider:x.provider,query:x.query,previous:x.status,current:null,change:'query-not-tested'});
 return {kind:'private-manual-search-comparison',previous:previous.observedAt,current:current.observedAt,changes};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [a,b,out]=process.argv.slice(2);
 if(!a||!b||!out||!out.endsWith('.json'))throw Error('Usage: node scripts/compare-discoverability.mjs previous.json current.json private-output.json');
 const result=compare(JSON.parse(readFileSync(a,'utf8')),JSON.parse(readFileSync(b,'utf8')));
 const repo=realpathSync(fileURLToPath(new URL('../',import.meta.url))),target=resolve(realpathSync(dirname(resolve(out))),resolve(out).split(/[\\/]/).pop());
 const rel=relative(repo,target);if(!rel||(!rel.startsWith('..'+(process.platform==='win32'?'\\':'/'))&&rel!=='..'&&!isAbsolute(rel)))throw Error('Private output must be outside the repository');
 writeFileSync(target,JSON.stringify(result,null,2)+'\n',{flag:'wx',mode:0o600});
 console.log('Private comparison written; review observed evidence independently.');
}
