import {readFileSync,readdirSync} from 'node:fs';import {join} from 'node:path';import {fileURLToPath} from 'node:url';
import {representativeRoutes} from './public-routes.mjs';
export const FLOOR={performance:.75,accessibility:.90,'best-practices':.90,seo:.90};
export function inspectReport(report,{index=true}={}){
 const violations=[];if(!report||report.runtimeError){violations.push('missing report or Lighthouse runtime error');return violations;}
 for(const [name,min] of Object.entries(FLOOR)){if(name==='seo'&&!index)continue;const score=report.categories?.[name]?.score;if(!Number.isFinite(score)||score<min||score>1)violations.push(name+' missing or below '+min);}
 for(const [id,max] of [['largest-contentful-paint',4000],['cumulative-layout-shift',.1]]){const value=report.audits?.[id]?.numericValue;if(!Number.isFinite(value)||value<0||value>max)violations.push(id+' missing or exceeds '+max);}
 return violations;
}
export function checkReports(dir,expected=representativeRoutes('_site')){
 const failures=[];const files=readdirSync(dir);
 for(const route of expected){const file='lighthouse-'+route.id+'.json';if(!files.includes(file)){failures.push(file+': missing');continue;}
  let r;
  try{r=JSON.parse(readFileSync(join(dir,file),'utf8'));}catch(e){failures.push(file+': invalid JSON');continue;}
  const expectedUrl='http://127.0.0.1:8765'+route.path;
  const violations=inspectReport(r,route);
  if(r?.requestedUrl!==expectedUrl||r?.finalDisplayedUrl!==expectedUrl)violations.push('report route identity mismatch');
  for(const v of violations)failures.push(file+': '+v);
  if(violations.length){
   for(const category of Object.keys(FLOOR)){
    if(r.categories?.[category]?.score>=FLOOR[category])continue;
    const refs=r.categories?.[category]?.auditRefs;
    for(const ref of Array.isArray(refs)?refs:[]){
     const audit=r.audits?.[ref.id];if(!Number.isFinite(audit?.score)||audit.score>=1)continue;
     const items=Array.isArray(audit.details?.items)?audit.details.items:[];
     console.error('AUDIT',file,ref.id,JSON.stringify({displayValue:audit.displayValue,numericValue:audit.numericValue,items:items.slice(0,12).map(item=>({selector:item.node?.selector,explanation:item.node?.explanation,duration:item.duration,url:item.url}))}));
    }
   }
  }
 }
 return failures;
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const failures=checkReports(process.argv[2]||'visitor-reports');console.log('Transitional local Lighthouse quality floor; not field metrics or final award-quality acceptance.');
 for(const failure of failures)console.error('FAIL',failure);
 if(failures.length)process.exitCode=1;else console.log('PASS local Lighthouse floors for all required routes');
}
