// Verify the previously broken selector and progressive-enhancement contract.
import {chromium,firefox,webkit} from 'playwright';
import assert from 'node:assert/strict';
import {join} from 'node:path';
const base='http://127.0.0.1:8765',output=process.argv[2]||'visitor-reports';
for(const [name,engine] of [['chromium',chromium],['firefox',firefox],['webkit',webkit]]){
 const browser=await engine.launch({headless:true});
 try{
  for(const enabled of [true,false]){
   const context=await browser.newContext({viewport:{width:1440,height:900},javaScriptEnabled:enabled,reducedMotion:'no-preference',serviceWorkers:'block'});
   try{
    await context.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
    const page=await context.newPage();
    await page.goto(base+'/open-source-projects/',{waitUntil:'load'});
    const reveals=page.locator('#open-source-projects .reveal');
    assert.ok(await reveals.count()>0,name+' reveal inventory');
    if(enabled){
     await page.locator('#open-source-projects.js').waitFor({state:'attached'});
     const below=reveals.last();
     assert.equal(await below.evaluate(el=>el.getBoundingClientRect().top>=innerHeight&&!el.classList.contains('in-view')),true,name+' offscreen unrevealed fixture');
     // Adding the enhancement class can initiate a CSS transition from 1 to 0.
     // Wait for its endpoint rather than sampling an intermediate frame.
     await page.waitForFunction(()=>{const el=[...document.querySelectorAll('#open-source-projects .reveal')].at(-1);return el&&!el.classList.contains('in-view')&&Number(getComputedStyle(el).opacity)===0;},null,{timeout:5000});
     assert.equal(await below.evaluate(el=>Number(getComputedStyle(el).opacity)),0,name+' offscreen reveal style');
     await below.scrollIntoViewIfNeeded();
     await page.waitForFunction(()=>document.querySelector('#open-source-projects .reveal:last-child.in-view')||[...document.querySelectorAll('#open-source-projects .reveal')].at(-1)?.classList.contains('in-view'));
     await page.waitForFunction(()=>Number(getComputedStyle([...document.querySelectorAll('#open-source-projects .reveal')].at(-1)).opacity)===1);
     await page.screenshot({path:join(output,'story-'+name+'-revealed.png'),animations:'disabled'});
     await page.emulateMedia({reducedMotion:'reduce'});
     await page.waitForFunction(()=>[...document.querySelectorAll('#open-source-projects .reveal')].every(el=>Number(getComputedStyle(el).opacity)===1));
    }else assert.equal(await reveals.evaluateAll(els=>els.every(el=>Number(getComputedStyle(el).opacity)===1)),true,name+' no-JS content visible');
    await page.emulateMedia({media:'print'});
    assert.equal(await reveals.evaluateAll(els=>els.every(el=>Number(getComputedStyle(el).opacity)===1)),true,name+' print content visible');
   }finally{await context.close();}
  }
 }finally{await browser.close();}
}
console.log('PASS story reveal, reduced motion, no-JS and print checks across three engines');
