// Automated checks, not manual WCAG conformance. All traffic remains loopback.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {representativeRoutes} from './public-routes.mjs';
const require=createRequire(import.meta.url),axe=require.resolve('axe-core/axe.min.js');
const base='http://127.0.0.1:8765',out=process.argv[2]||'visitor-reports';
mkdirSync(out,{recursive:true});
const browser=await chromium.launch({headless:true});
const evidence=[];
const blockers=[];
try {
 for(const [mode,w] of [['desktop',1440],['mobile',390]]){
  const context=await browser.newContext({viewport:{width:w,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
  try{
   await context.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
   const page=await context.newPage();
   async function audit(id,state){
    await page.addScriptTag({path:axe});
    const result=await page.evaluate(async()=>await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}}));
    const violations=result.violations.map(v=>({id:v.id,impact:v.impact,description:v.description,nodes:v.nodes.map(n=>({target:n.target,summary:n.failureSummary}))}));
    evidence.push({engine:'chromium',mode,id,state,violations,incomplete:result.incomplete.map(v=>({id:v.id,impact:v.impact})),passes:result.passes.length});
    for(const v of violations.filter(v=>['critical','serious'].includes(v.impact)))blockers.push({mode,id,state,...v});
   }
   for(const route of representativeRoutes('_site')){
    const response=await page.goto(base+route.path,{waitUntil:'load'});assert.ok(response?.ok(),route.path);
    await audit(route.id,'initial');
    if(route.id==='recruiter'){
     await page.locator('#job-description').fill('Angular, RAG and customer delivery');
     await page.getByRole('button',{name:'Find relevant evidence'}).click();
     await audit(route.id,'results');
    }else if(route.id==='lab'){
     await page.locator('#scenario').selectOption('normal');
     await page.getByRole('button',{name:'Generate proposal'}).click();
     await audit(route.id,'awaiting-approval');
     await page.locator('#lab-approve').click();
     await audit(route.id,'approved-synthetic');
    }else if(route.id==='case-studies'){
     await page.locator('.case-flow details').nth(1).locator('summary').click();
     await audit(route.id,'expanded-architecture');
    }else if(route.id==='home'){
     await page.locator('#sectors [role="tab"]').nth(1).click();
     await audit(route.id,'industry-tab');
    }else if(route.id==='privacy'){
     await page.locator('[data-analytics-settings]').click();
     await audit(route.id,'consent-dialog');
    }
   }
  }finally{await context.close();}
 }
}finally{
 await browser.close();
 writeFileSync(join(out,'axe-quality.json'),JSON.stringify({kind:'synthetic-automated-only',evidence,blockers},null,2));
}
for(const item of blockers)console.error('AXE',JSON.stringify(item));
assert.equal(blockers.length,0,'Serious/critical automated accessibility violations');
console.log('PASS',evidence.length,'automated accessibility route/state cases');
