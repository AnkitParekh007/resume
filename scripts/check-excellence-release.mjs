import {readFileSync,statSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {publicRoutes,routes} from './public-routes.mjs';
import {isPublicFile,TOP_FILES,STATIC_FILES} from './public-files.mjs';
export {routes};
export function verify(root,{strictInventory=true}={}){
 const errors=[];
 try{
  const result=spawnSync('python3',[fileURLToPath(new URL('./check-canonicals.py',import.meta.url)),root],{input:JSON.stringify(publicRoutes(root)),encoding:'utf8'});
  if(result.status!==0||result.error)errors.push('Canonical parser failed');
  else errors.push(...JSON.parse(result.stdout));
 }catch{errors.push('Canonical route inventory or parser failed');}
 for(const file of strictInventory?[...TOP_FILES,...STATIC_FILES,'js/analytics-config.js']:['privacy.html','robots.txt','CNAME','.nojekyll','AnkitParekh_Resume.pdf','AnkitParekh_Resume.docx','blog/feed.xml','blog/sitemap.xml']){
  try{const s=statSync(join(root,file));if(!s.isFile()||(file!=='.nojekyll'&&s.size===0))errors.push('Invalid '+file)}catch{errors.push('Missing '+file)}
 }
 function walk(dir){
  for(const e of readdirSync(join(root,dir),{withFileTypes:true})){
   const p=join(dir,e.name);
   if(e.isSymbolicLink())errors.push('Unexpected symlink '+p);
   else if(/^(?:\.git|\.github|\.env(?:\..*)?|agent-api|visitor-reports|node_modules|docs|scripts)$/i.test(e.name))errors.push('Nonpublic artifact '+p);
   else if(e.isDirectory())walk(p);
   else if(!e.isFile()||!isPublicFile(p))errors.push('Unapproved public file '+p);
  }
 }
 walk('');
 return errors;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const errors=verify(process.argv[2]||'_site');
 for(const e of errors)console.error(e);
 if(errors.length)process.exitCode=1;else console.log('PASS combined static release artifact checks; independent phase acceptance is still required.');
}
