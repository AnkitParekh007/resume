import {test} from 'node:test';import assert from 'node:assert/strict';import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';import {inspectReport,checkReports,FLOOR} from './check-quality-gates.mjs';
const sample=[{id:'home',path:'/',index:true},{id:'projects',path:'/open-source-projects/',index:true},{id:'blog',path:'/blog/',index:true}];
const good=(route=sample[0])=>({requestedUrl:'http://127.0.0.1:8765'+route.path,finalDisplayedUrl:'http://127.0.0.1:8765'+route.path,categories:Object.fromEntries(Object.keys(FLOOR).map(k=>[k,{score:1}])),audits:{'largest-contentful-paint':{numericValue:2000},'cumulative-layout-shift':{numericValue:.02}}});
test('valid lab reports pass; absent, nonnumeric or out-of-range data fail closed',()=>{assert.deepEqual(inspectReport(good()),[]);assert.ok(inspectReport({}).length);assert.ok(inspectReport({runtimeError:{code:'FAILED_DOCUMENT_REQUEST'}}).length);const r=good();r.categories.accessibility.score=.89;r.audits['largest-contentful-paint'].numericValue=4001;assert.equal(inspectReport(r).length,2);});
test('required reports cannot silently disappear',()=>{const d=mkdtempSync(join(tmpdir(),'portfolio-quality-'));try{writeFileSync(join(d,'lighthouse-home.json'),JSON.stringify(good()));assert.equal(checkReports(d,sample).length,2);for(const r of sample.slice(1))writeFileSync(join(d,'lighthouse-'+r.id+'.json'),JSON.stringify(good(r)));assert.deepEqual(checkReports(d,sample),[]);writeFileSync(join(d,'lighthouse-projects.json'),JSON.stringify(good()));assert.ok(checkReports(d,sample).some(x=>x.includes('route identity mismatch')));}finally{rmSync(d,{recursive:true,force:true});}});

test('complex Lighthouse diagnostic payloads cannot suppress failing gates',()=>{
 const d=mkdtempSync(join(tmpdir(),'portfolio-diagnostics-'));
 try{const report=good();report.categories.performance={score:.59,auditRefs:[{id:'complex'},{id:'total-blocking-time'}]};
 report.audits.complex={score:.4,details:{items:{type:'network-tree'}}};
 report.audits['total-blocking-time']={score:.2,numericValue:820};
 writeFileSync(join(d,'lighthouse-home.json'),JSON.stringify(report));
 assert.deepEqual(checkReports(d,[sample[0]]),['lighthouse-home.json: performance missing or below 0.75']);
 }finally{rmSync(d,{recursive:true,force:true})}
});
