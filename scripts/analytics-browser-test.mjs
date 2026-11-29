// Simulate the production origin entirely inside Playwright routing; no production or vendor requests.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {routes,publicRoutes} from './public-routes.mjs';
const base='http://127.0.0.1:8765',site='https://ankit-parekh.org';
const browser=await chromium.launch({headless:true});
try{
 const context=await browser.newContext({serviceWorkers:'block'});
 const vendors=[];
 await context.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(url.origin===site){
     if(url.pathname==='/js/analytics-config.js')return route.fulfill({contentType:'application/javascript',body:'window.portfolioAnalyticsConfig='+JSON.stringify({ga:'G-TEST1234',clarity:'test123',routes:Object.fromEntries(publicRoutes('_site').map(r=>[r.path,{ga:r.ga,record:r.record}]))})+';'});
     const response=await context.request.get(base+url.pathname);
     return route.fulfill({status:response.status(),headers:response.headers(),body:await response.body()});
   }
   if(['www.googletagmanager.com','www.clarity.ms'].includes(url.hostname)){
     vendors.push(url.hostname);
     return route.fulfill({contentType:'application/javascript',body:'/* mock vendor; no external calls */'});
   }
   return route.abort();
 });
 const page=await context.newPage();
 await page.goto(site+'/');
 await page.locator('.analytics-notice').waitFor();
 assert.equal(vendors.length,0);
 await page.locator('[data-decline]').click();
 await page.reload();
 assert.equal(await page.locator('.analytics-notice').count(),0);
 assert.equal(vendors.length,0);
 await page.locator('[data-analytics-settings]').click();
 await page.locator('[name=ga]').check();
 await page.locator('[name=clarity]').check();
 await page.locator('[data-choice=save]').click();
 await page.waitForFunction(()=>window.dataLayer?.some(x=>x[0]==='event'&&x[1]==='page_view'));
 await page.waitForRequest(req=>req.url().includes('googletagmanager.com'),{timeout:3000}).catch(()=>{});
 assert.ok(vendors.includes('www.googletagmanager.com'));assert.ok(!vendors.includes('www.clarity.ms'));
 const events=await page.evaluate(()=>window.dataLayer.map(x=>Array.from(x)));
 assert.equal(events.filter(x=>x[0]==='event'&&x[1]==='page_view').length,1);
 await page.goto(site+'/open-source-projects/');
 await page.waitForFunction(()=>typeof window.clarity==='function');
 await page.waitForRequest(req=>req.url().includes('clarity.ms'),{timeout:3000}).catch(()=>{});
 assert.ok(vendors.includes('www.clarity.ms'));
 for(const r of routes.filter(r=>['recruiter','case-studies','lab','recognition'].includes(r.id))){
  const before=vendors.filter(v=>v==='www.clarity.ms').length;
  await page.goto(site+r.path);await page.waitForLoadState('networkidle');
  assert.ok(await page.evaluate(()=>window.dataLayer?.some(x=>x[0]==='event'&&x[1]==='page_view')));
  assert.equal(vendors.filter(v=>v==='www.clarity.ms').length,before);
  assert.equal(await page.locator('[data-analytics-settings]').count(),1);
 }
 await page.goto(site+'/privacy.html');
 await page.locator('[data-analytics-settings]').click();
 await page.locator('[data-choice=reject]').click();
 const prior=vendors.length;
 await page.goto(site+'/open-source-projects/');
 await page.waitForLoadState('networkidle');
 assert.equal(vendors.length,prior);
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('portfolio.analytics.consent.v1')).ga),false);
 console.log('PASS browser opt-in, independent provider scope, mock pageview and cross-page revocation; zero real provider requests');
}finally{await browser.close();}
