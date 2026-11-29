// Local cross-browser journey + screenshot evidence; never visits production.
import {chromium,firefox,webkit} from 'playwright';
import {representativeRoutes} from './public-routes.mjs';import assert from 'node:assert/strict';import {mkdirSync,writeFileSync} from 'node:fs';import {join} from 'node:path';
const base='http://127.0.0.1:8765',output=process.argv[2]||'visitor-reports';mkdirSync(output,{recursive:true});
const results=[];
for(const [name,engine] of [['chromium',chromium],['firefox',firefox],['webkit',webkit]]){
 const browser=await engine.launch({headless:true});
 try{for(const [mode,w] of [['desktop',1440],['mobile',390]]){
 const context=await browser.newContext({viewport:{width:w,height:900},reducedMotion:'reduce'});
 try{await context.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
 const page=await context.newPage();
 const loaded=new Set();page.on('request',r=>loaded.add(new URL(r.url()).pathname));
 for(const {id:route,path} of representativeRoutes('_site')){
  loaded.clear();
  const response=await page.goto(base+path,{waitUntil:'domcontentloaded'});assert.ok(response?.ok(),path);
  await page.locator('h1').first().waitFor({state:'visible'});assert.equal(await page.locator('h1').count(),1);
  if(route==='projects'){
   const font=page.locator('head > link[href*="fonts.googleapis.com/css2"]');
   assert.equal(await font.count(),1);
   assert.equal(await font.getAttribute('media'),'print',name+' blocked remote font must not be render blocking');
   assert.equal(await page.locator('.reveal').evaluateAll(els=>els.every(el=>Number(getComputedStyle(el).opacity)===1)),true,'reduced-motion story content visible');
   const story=page.locator('#open-source-projects .opening-grid');
   assert.equal(await story.evaluate(el=>getComputedStyle(el).display),'grid',name+' story CSS must be applied');
   const image=page.locator('#open-source-projects .assistant-art img');
   assert.ok(await image.evaluate(el=>el.getBoundingClientRect().width<=el.parentElement.clientWidth+1),name+' project artwork exceeds its container');
  }
  if(path.startsWith('/blog/')){
   const font=page.locator('head > link[href*="fonts.googleapis.com/css2"]');
   assert.equal(await font.count(),1);
   assert.equal(await font.getAttribute('media'),'print',name+' blocked remote font must not be render blocking');
   for(const link of await page.locator('a.read[aria-label]').all())assert.match(await link.getAttribute('aria-label'),/^Read article: /);
   assert.equal(await page.locator('link[href*="fonts.googleapis.com/css2"][href*="display=swap"]').count(),0);
  }
  const layout=await page.evaluate(()=>{
   const viewport=innerWidth, width=document.documentElement.scrollWidth;
   const offenders=width>viewport+1?[...document.querySelectorAll('body *')].map(el=>({el,r:el.getBoundingClientRect()})).filter(({r})=>r.width>0&&(r.right>viewport+1||r.left< -1)).slice(0,25).map(({el,r})=>({tag:el.tagName,id:el.id,classes:el.getAttribute('class'),left:Math.round(r.left),right:Math.round(r.right)})):[];
   return {viewport,width,offenders};
  });
  assert.ok(layout.width<=layout.viewport+1,name+' '+mode+' '+route+' overflow '+JSON.stringify(layout));
  if(route==='home'){
   const brands=page.locator('svg use[href^="/assets/home-brand-symbols.svg#"]');
   assert.equal(await brands.count(),60);
   await page.waitForFunction(()=>{const uses=[...document.querySelectorAll('svg use[href^="/assets/home-brand-symbols.svg#"]')].filter(el=>el.closest('svg').getClientRects().length&&getComputedStyle(el).visibility!=='hidden');return uses.length>0&&uses.every(el=>{try{const b=el.getBBox();return b.width>0&&b.height>0;}catch{return false;}});},null,{timeout:10000});
   assert.equal(loaded.has('/js/agent-answer-renderer.mjs'),false,'disabled assistant must not request answer renderer');
   assert.equal(await page.locator('head > link[href*="fonts.googleapis.com/css2"][href*="display=swap"]').count(),0);
   if(mode==='mobile'){
    assert.equal(await page.locator('.hero .role-pill').first().evaluate(el=>getComputedStyle(el).backdropFilter),'none');
    const headline=page.locator('#typed'), initial=await headline.textContent();
    await page.emulateMedia({reducedMotion:'no-preference'});
    // Observe the actual mobile behavior, with no production request.
    await page.waitForFunction(first=>document.querySelector('#typed').textContent!==first,initial,{timeout:10000});
    const complete=await headline.textContent();
    assert.ok(await page.locator('.statement .sizer').evaluateAll((els,value)=>els.some(el=>el.textContent===value),complete),'mobile headline must change by complete phrases');
    await page.emulateMedia({reducedMotion:'reduce'});
    // MediaQueryList change events are asynchronous across browser engines.
    // Wait for both the preference and the headline's real restored state.
    await page.waitForFunction(first=>matchMedia('(prefers-reduced-motion: reduce)').matches &&
      document.querySelector('#typed').textContent===first,initial,{timeout:10000});
    // Verify no stale rotation timer changes the headline after restoration.
    // Observe longer than the normal 5-second mobile rotation interval.
    const mutations=await page.evaluate(ms=>new Promise(resolve=>{
      let changes=0;
      const observer=new MutationObserver(records=>{changes+=records.length;});
      observer.observe(document.querySelector('#typed'),{childList:true,characterData:true,subtree:true});
      setTimeout(()=>{changes+=observer.takeRecords().length;observer.disconnect();resolve(changes);},ms);
    }),5200);
    assert.equal(mutations,0,name+' reduced-motion headline must stay static');
    assert.equal(await headline.textContent(),initial);
   }
   const tabs=page.locator('#sectors [role="tab"]'),panels=page.locator('#sectors [role="tabpanel"]');
   await tabs.first().focus();await page.keyboard.press('ArrowDown');
   assert.equal(await tabs.nth(1).getAttribute('aria-selected'),'true');
   assert.equal(await tabs.nth(1).getAttribute('tabindex'),'0');
   assert.equal(await panels.nth(1).isVisible(),true);
   assert.equal(await panels.first().isVisible(),false);
   await page.keyboard.press('Home');assert.equal(await tabs.first().getAttribute('aria-selected'),'true');
   await page.evaluate(()=>scrollTo(0,0));
  }
  await page.keyboard.press('Tab');assert.ok(await page.evaluate(()=>document.activeElement&&document.activeElement!==document.body),name+' '+route+' no keyboard focus');
  await page.screenshot({path:join(output,'quality-'+name+'-'+mode+'-'+route+'.png'),animations:'disabled'});
  results.push({engine:name,device:mode,route,status:'pass'});
 }
 }finally{await context.close();}
 }}finally{await browser.close();}
}
writeFileSync(join(output,'cross-browser-quality.json'),JSON.stringify({kind:'synthetic-loopback-only',results},null,2));console.log('PASS',results.length,'cross-browser route cases');
