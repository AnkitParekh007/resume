// One normal bounded initial viewport screen per device, no clicks or form submission.
// Third-party and dynamic requests are blocked; these are limited renders, not Lighthouse or final rubric scores.
import {chromium} from 'playwright';
import robotsParser from 'robots-parser';
import {lookup} from 'node:dns/promises';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {UA,eligibleUrl,publicAddress,allowedRequest} from './phase14-benchmark-policy.mjs';
const cohort=process.argv[2],out=process.argv[3]||'phase14-reports';
assert.ok(['India-based','International'].includes(cohort));
const all=JSON.parse(readFileSync('docs/benchmarks/portfolio-excellence/evidence.json','utf8')).items;
assert.equal(all.length,50);assert.equal(new Set(all.map(x=>x.url)).size,50);
const items=all.filter(x=>x.cohort===cohort);assert.equal(items.length,25);
mkdirSync(out,{recursive:true});
const file=join(out,'observations.json'),results=[];
const browser=await chromium.launch({headless:true,args:['--disable-background-networking','--force-webrtc-ip-handling-policy=disable_non_proxied_udp']});
function save(){writeFileSync(file,JSON.stringify({schema:1,kind:'same-origin-readonly-initial-viewport-screening-not-final-benchmark',cohort,browserVersion:browser.version(),results,qualifiedRubricScores:0,limitations:['No external asset origin or dynamic requests, no form/click, no Lighthouse ranking, no location or claim verification, no bypass of denied/redirected origins.']},null,2)+'\n');}
async function policy(target){
 const dns=await lookup(target.hostname,{all:true});
 if(!dns.length||dns.some(x=>!publicAddress(x.address)))throw Error('nonpublic or unresolved DNS');
 const robotsUrl=new URL('/robots.txt',target);
 const response=await fetch(robotsUrl,{redirect:'manual',headers:{'User-Agent':UA},signal:AbortSignal.timeout(8000)});
 let body='';
 if(response.status===404||response.status===410){await response.body?.cancel();}
 else if(response.ok&&response.headers.get('content-type')?.includes('text/plain')){
  const reader=response.body.getReader(),decoder=new TextDecoder();let size=0;try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>512000)throw Error('robots policy exceeds size limit');body+=decoder.decode(value,{stream:true});}body+=decoder.decode();}finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
 }else{await response.body?.cancel();throw Error('robots policy unavailable or redirected: '+response.status);}
 const robots=robotsParser(robotsUrl.href,body);
 if(robots.isAllowed(target.href,UA)===false||robots.getCrawlDelay(UA)>0)throw Error('robots policy disallows screen or requires crawl delay');
 return robots;
}
try{
 for(const [index,item] of items.entries()){
  const row={name:item.name,url:item.url,cohort,date:new Date().toISOString(),observations:[]};
  results.push(row);
  let target,robots;
  try{target=eligibleUrl(item.url);robots=await policy(target);}
  catch(e){row.status='policy-or-access-unavailable';row.reason=String(e.message).slice(0,200);save();console.log('SKIP',index+1,item.name,row.reason);continue;}
  for(const [device,width,height] of [['desktop',1440,900],['mobile',390,844]]){
   const result={device,width,height,status:'unavailable',blocked:0,requested:0,performance:null,rubric:null};row.observations.push(result);
   const context=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',colorScheme:'light',acceptDownloads:false,serviceWorkers:'block',userAgent:UA});
   try{
    await context.routeWebSocket('**/*',ws=>ws.close());
    const page=await context.newPage();
    await context.route('**/*',async route=>{
     const request=route.request();let main=false;try{main=request.frame()===page.mainFrame();}catch{}
     if(result.requested>=80||!allowedRequest({url:request.url(),method:request.method(),type:request.resourceType(),isMain:main},target,robots)){result.blocked++;await route.abort();return;}
     result.requested++;
     try{
      const headers={...request.headers()};delete headers.cookie;delete headers.authorization;
      const response=await route.fetch({maxRedirects:0,maxRetries:0,timeout:8000,headers});
      const status=response.status();
      if(status<200||status>=300){if(request.resourceType()==='document')result.httpStatus=status;result.blocked++;await route.abort();return;}
      const responseHeaders=response.headers();
      const advertised=Number(responseHeaders['content-length']||0);
      if(advertised>6000000){result.blocked++;await route.abort();return;}
      const body=await response.body();if(body.length>6000000){result.blocked++;await route.abort();return;}
      for(const key of ['set-cookie','content-encoding','content-length','transfer-encoding','location','refresh','report-to','nel'])delete responseHeaders[key];
      await route.fulfill({status,headers:responseHeaders,body});
     }catch{result.blocked++;await route.abort().catch(()=>{});}
    });
    page.on('popup',popup=>popup.close().catch(()=>{}));
    const response=await page.goto(target.href,{waitUntil:'domcontentloaded',timeout:12000});
    if(!response?.ok()||page.url()!==target.href)throw Error('initial document unavailable or redirected');
    await page.waitForTimeout(750);
    const observation=await page.evaluate(()=>{
     const links=[...document.querySelectorAll('a[href]')].filter(a=>a.getClientRects().length>0);
     const label=a=>(a.textContent+' '+(a.getAttribute('aria-label')||'')+' '+(a.getAttribute('href')||'')).slice(0,500).toLowerCase();
     const count=re=>links.filter(a=>re.test(label(a))).length;
     const h=[...document.querySelectorAll('h1,h2')].filter(e=>e.getClientRects().length).map(e=>e.innerText.trim()).filter(Boolean).slice(0,6).map(s=>s.slice(0,120));
     return {title:document.title.slice(0,120),visibleHeadings:h,visibleLinkCounts:{resume:count(/resume|résumé|\bcv\b/),contact:count(/contact|mailto:/),caseStudy:count(/case.stud/),project:count(/project|selected.work/),source:count(/github\.com|gitlab\.com|source.code/)},horizontalOverflow:document.documentElement.scrollWidth>innerWidth+1,bodyTextCharacters:(document.body?.innerText||'').length,paintEntries:performance.getEntriesByType('paint').map(p=>({name:p.name,ms:Math.round(p.startTime)}))};
    });
    result.observation=observation;
    const screenshot=String(index+1).padStart(2,'0')+'-'+device+'.png';
    await page.screenshot({path:join(out,screenshot),animations:'disabled',timeout:5000});
    result.screenshot=screenshot;
    result.status=observation.bodyTextCharacters>0?'limited-render-observed':'shell-render-observed';
   }catch(e){result.reason=String(e.message).split('\n')[0].slice(0,240);}
   finally{await context.close();save();}
   // No retry or external navigation, and avoid back-to-back requests to the same origin.
   await new Promise(resolve=>setTimeout(resolve,1500));
  }
  row.status=row.observations.some(x=>x.status.endsWith('observed'))?'initial-screen-attempted':'render-unavailable';
  save();console.log('SCREEN',index+1,item.name,row.observations.map(x=>x.status).join(','));
 }
}finally{await browser.close();save();}
assert.equal(results.length,25,'Incomplete candidate inventory');
console.log('SCREEN COMPLETE',cohort,results.length,'candidate outcomes; not final benchmark qualification');
