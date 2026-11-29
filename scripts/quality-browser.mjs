// Local cross-browser journey + screenshot evidence; never visits production.
import {chromium,firefox} from 'playwright';import assert from 'node:assert/strict';import {mkdirSync,writeFileSync} from 'node:fs';import {join} from 'node:path';
const base='http://127.0.0.1:8765',output=process.argv[2]||'visitor-reports';mkdirSync(output,{recursive:true});
const results=[];
for(const [name,engine] of [['chromium',chromium],['firefox',firefox]]){
 const browser=await engine.launch({headless:true});
 try{for(const [mode,w] of [['desktop',1440],['mobile',390]]){
 const context=await browser.newContext({viewport:{width:w,height:900},reducedMotion:'reduce'});
 try{await context.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
 const page=await context.newPage();
 for(const [route,path] of [['home','/'],['projects','/open-source-projects/'],['blog','/blog/']]){
  const response=await page.goto(base+path,{waitUntil:'domcontentloaded'});assert.ok(response?.ok(),path);
  await page.locator('h1').first().waitFor({state:'visible'});assert.equal(await page.locator('h1').count(),1);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+' '+mode+' '+route+' overflow');
  await page.keyboard.press('Tab');assert.ok(await page.evaluate(()=>document.activeElement&&document.activeElement!==document.body),'No keyboard focus');
  await page.screenshot({path:join(output,'quality-'+name+'-'+mode+'-'+route+'.png'),animations:'disabled'});
  results.push({engine:name,device:mode,route,status:'pass'});
 }
 }finally{await context.close();}
 }}finally{await browser.close();}
}
writeFileSync(join(output,'cross-browser-quality.json'),JSON.stringify({kind:'synthetic-loopback-only',results},null,2));console.log('PASS',results.length,'cross-browser route cases');
