// Final ambition targets are reported separately from existing fail-closed floors.
// No synthetic run may count an absent report as meeting a target.
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {representativeRoutes} from './public-routes.mjs';
export function assess(report,route){
 const expected='http://127.0.0.1:8765'+route.path;
 if(!report||report.runtimeError||report.requestedUrl!==expected||report.finalDisplayedUrl!==expected)return {id:route.id,status:'unverified'};
 const performance=report.categories?.performance?.score,lcp=report.audits?.['largest-contentful-paint']?.numericValue;
 if(!Number.isFinite(performance)||performance<0||performance>1||!Number.isFinite(lcp)||lcp<0)return {id:route.id,status:'unverified'};
 return {id:route.id,status:performance>=.98&&lcp<=2500?'meets-target':'below-target',performance:performance*100,lcpMs:lcp};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const dir=process.argv[2]||'visitor-reports';
 const observations=representativeRoutes('_site').map(route=>{try{return assess(JSON.parse(readFileSync(join(dir,'lighthouse-'+route.id+'.json'),'utf8')),route);}catch{return {id:route.id,status:'unverified'};}});
 const report={kind:'synthetic-lab-target-assessment-not-field-data',targets:{performance:98,lcpMs:2500},observations};
 writeFileSync(join(dir,'phase11-targets.json'),JSON.stringify(report,null,2)+'\n');
 console.log('Phase 11 target attainment:',observations.filter(x=>x.status==='meets-target').length+'/'+observations.length);
 for(const row of observations)console.log(row.id,row.status,row.performance??'unknown',row.lcpMs??'unknown');
 if(process.argv.includes('--require-targets')&&observations.some(x=>x.status!=='meets-target'))process.exitCode=1;
}
