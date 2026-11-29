// Expanded visual qualification; local staged artifact only.
import {chromium,firefox,webkit} from 'playwright';
import {createRequire} from 'node:module';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {representativeRoutes} from './public-routes.mjs';
const engineName=process.argv[2],out=process.argv[3]||'matrix-reports';
const engine={chromium,firefox,webkit}[engineName];
assert.ok(engine,'Explicit browser engine required');
const base='http://127.0.0.1:8765',widths=[320,390,768,1024,1440,1920];
const themes=['light','dark'],palettes=['aurora','graphite','forest'];
const routes=representativeRoutes('_site');
assert.equal(routes.length,10,'Representative route inventory changed; reconcile qualification scope');
assert.equal(new Set(routes.map(r=>r.id)).size,10);
const axe=createRequire(import.meta.url).resolve('axe-core/axe.min.js');
mkdirSync(out,{recursive:true});
const results=[],accessibility=[];
const browser=await engine.launch({headless:true});
try{
 for(const mode of themes)for(const palette of palettes)for(const width of widths){
  const context=await browser.newContext({viewport:{width,height:width<=390?844:900},colorScheme:mode,reducedMotion:'reduce',serviceWorkers:'block'});
  try{
   await context.addInitScript(({mode,palette})=>{try{localStorage.setItem('theme',mode);localStorage.setItem('portfolio.palette',palette);}catch{}},{mode,palette});
   await context.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
   for(const route of routes){
    const id=engineName+'-'+mode+'-'+palette+'-'+width+'-'+route.id;
    const result={id,engine:engineName,mode,palette,width,route:route.id,path:route.path,paletteApplicable:route.id!=='privacy',status:'fail'};
    const page=await context.newPage();
    try{
     const response=await page.goto(base+route.path,{waitUntil:'load',timeout:15000});
     assert.ok(response?.ok(),'Route did not load');
     assert.equal(new URL(page.url()).pathname,route.path,'Unexpected redirect');
     const heading=page.locator('h1');assert.equal(await heading.count(),1);
     await heading.waitFor({state:'visible',timeout:5000});
     const layout=()=>page.evaluate(()=>{
      const el=document.documentElement;
      return {width:innerWidth,scrollWidth:el.scrollWidth,theme:el.dataset.theme,palette:el.dataset.palette||null,bodyBackground:getComputedStyle(document.body).backgroundColor};
     });
     const initial=await layout();result.initial=initial;
     assert.equal(initial.theme,mode,'Resolved theme mismatch');
     // Privacy has a legacy two-mode design and no palette selector.
     if(result.paletteApplicable)assert.equal(initial.palette,palette,'Resolved palette mismatch');
     assert.ok(initial.scrollWidth<=initial.width+1,'Initial horizontal overflow: '+JSON.stringify(initial));
     if(result.paletteApplicable){
      const trigger=page.locator('[data-site-theme]');assert.equal(await trigger.count(),1);
      await trigger.waitFor({state:'visible',timeout:5000});
      await trigger.click();
      const panel=page.getByRole('dialog',{name:'Theme settings'});
      await panel.waitFor({state:'visible',timeout:5000});
      const box=await panel.boundingBox();assert.ok(box&&box.x>=-1&&box.x+box.width<=width+1&&box.y>=-1&&box.y+box.height<=page.viewportSize().height+1,'Theme picker outside viewport: '+JSON.stringify(box));
      assert.equal(await panel.locator('input[name="portfolio-mode"]:checked').getAttribute('value'),mode);
      assert.equal(await panel.locator('input[name="portfolio-palette"]:checked').getAttribute('value'),palette);
      await page.keyboard.press('Escape');
      assert.equal(await trigger.getAttribute('aria-expanded'),'false','Theme picker did not close');
     }
     await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));
     await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
     const end=await layout();result.end=end;
     assert.ok(end.scrollWidth<=end.width+1,'Scrolled horizontal overflow: '+JSON.stringify(end));
     await page.evaluate(()=>{document.activeElement?.blur?.();window.scrollTo(0,0);});
     await page.keyboard.press('Tab');
     assert.ok(await page.evaluate(()=>document.activeElement&&document.activeElement!==document.body),'No keyboard focus');
     // Capture both representative widths in every theme, with failures captured at any width.
     if(width===390||width===1440){
      await page.screenshot({path:join(out,id+'.png'),animations:'disabled',timeout:10000});
      result.screenshot=id+'.png';
     }
     if(engineName==='chromium'&&(width===390||width===1440)){
      await page.addScriptTag({path:axe});
      const audit=await page.evaluate(()=>axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}}));
      const violations=audit.violations.map(v=>({id:v.id,impact:v.impact,targets:v.nodes.map(n=>n.target)}));
      accessibility.push({id,violations,incomplete:audit.incomplete.map(v=>v.id)});
      assert.equal(violations.filter(v=>['critical','serious'].includes(v.impact)).length,0,'Serious or critical axe violations: '+JSON.stringify(violations));
     }
     result.status='pass';
    }catch(error){
     result.error=String(error.message||error).slice(0,4000);
     console.error('MATRIX FAIL',id,result.error);
     try{await page.screenshot({path:join(out,id+'-failure.png'),animations:'disabled',timeout:3000});result.screenshot=id+'-failure.png';}catch{}
    }finally{results.push(result);await page.close();}
   }
  }finally{await context.close();}
 }
}finally{
 await browser.close();
 writeFileSync(join(out,'matrix-'+engineName+'.json'),JSON.stringify({kind:'synthetic-loopback-only',engine:engineName,browserVersion:browser.version(),expected:360,results,accessibility},null,2)+'\n');
}
assert.equal(results.length,360,'Incomplete engine matrix');
assert.equal(new Set(results.map(r=>r.id)).size,360,'Duplicate matrix case');
if(engineName==='chromium')assert.equal(accessibility.length,120,'Incomplete expanded axe matrix');
assert.equal(results.filter(r=>r.status!=='pass').length,0,'One or more matrix cases failed');
console.log('PASS',engineName,results.length,'matrix cases;',accessibility.length,'expanded axe observations');
