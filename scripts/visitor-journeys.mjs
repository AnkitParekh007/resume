import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
const base='http://127.0.0.1:8765';
const root=process.argv[2]||'_site', output=process.argv[3]||'visitor-reports';
mkdirSync(output,{recursive:true});
const results=[];
const blog=readFileSync(join(root,'blog/index.html'),'utf8');
const article=blog.match(/href="(\/blog\/articles\/[^"]+\/)"/)?.[1];
assert.ok(article,'No published article');
const browser=await chromium.launch({headless:true});
try{
 for(const [name,viewport] of [['desktop',{width:1440,height:900}],['mobile',{width:390,height:844}]]){
  const context=await browser.newContext({viewport,acceptDownloads:true});
  // Allow only loopback. No external analytics, forms, external navigation or search engine requests.
  await context.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
  const page=await context.newPage();
  const step=async(label,fn)=>{const start=Date.now();try{await fn();results.push({device:name,step:label,status:'pass',ms:Date.now()-start});}catch(e){results.push({device:name,step:label,status:'fail',error:String(e.message).slice(0,250)});}};
  const go=async path=>{const response=await page.goto(base+path,{waitUntil:'domcontentloaded'});assert.ok(response?.ok(),path+' failed');await page.locator('h1').first().waitFor({state:'visible'});};
  // Match the real responsive navigation: compact links are hidden until the menu opens.
  const openPortfolioNav=async()=>{
    const toggle=page.locator('#navToggle');
    await page.locator('header.top.nav-ready').waitFor({state:'attached'});
    if(await toggle.isVisible()){
      if(await toggle.getAttribute('aria-expanded')!=='true')await toggle.click();
      assert.equal(await toggle.getAttribute('aria-expanded'),'true');
    }
    await page.locator('#siteNav').waitFor({state:'visible'});
  };
  await step('portfolio and stable heading',async()=>{await go('/');assert.match(await page.locator('h1').innerText(),/Ankit Parekh/);assert.equal(await page.locator('.analytics-notice').count(),0);});
  await step('theme modes and palettes persist across portfolio, projects and blog',async()=>{
    await go('/');
    const html=page.locator('html'), trigger=page.locator('[data-site-theme]');
    const picker=page.getByRole('dialog',{name:'Theme settings'});
    const choose=async(group,value)=>{await picker.locator('input[name="'+group+'"][value="'+value+'"] + span').click();};
    await trigger.click();await picker.waitFor({state:'visible'});
    await choose('portfolio-mode','dark');await choose('portfolio-palette','graphite');
    assert.equal(await html.getAttribute('data-theme'),'dark');assert.equal(await html.getAttribute('data-palette'),'graphite');
    await page.keyboard.press('Escape');assert.equal(await trigger.getAttribute('aria-expanded'),'false');
    await go('/open-source-projects/');assert.equal(await html.getAttribute('data-theme'),'dark');assert.equal(await html.getAttribute('data-palette'),'graphite');
    await page.locator('[data-site-theme]').click();await choose('portfolio-palette','forest');await choose('portfolio-mode','light');
    await go('/blog/');assert.equal(await html.getAttribute('data-theme'),'light');assert.equal(await html.getAttribute('data-palette'),'forest');
    await page.locator('[data-site-theme]').click();await choose('portfolio-mode','system');await choose('portfolio-palette','aurora');
    await page.emulateMedia({colorScheme:'dark'});await page.waitForFunction(()=>document.documentElement.dataset.theme==='dark');
    await page.emulateMedia({colorScheme:'light'});await page.waitForFunction(()=>document.documentElement.dataset.theme==='light');
    assert.equal(await html.getAttribute('data-theme-preference'),'system');
    await page.keyboard.press('Escape');await go('/');assert.equal(await html.getAttribute('data-palette'),'aurora');
  });
  await step('projects via navigation',async()=>{await go('/');await openPortfolioNav();await page.locator('#siteNav a.oss-nav').click();await page.waitForURL(base+'/open-source-projects/');assert.equal(await page.locator('article.project').count(),8);assert.equal(await page.getByText('Skip to projects',{exact:true}).count(),0);});
  await step('blog via navigation',async()=>{await go('/open-source-projects/');await page.locator('nav[aria-label="Portfolio navigation"] a[href="/blog/"]').click();await page.waitForURL(base+'/blog/');assert.equal(await page.locator('h1').innerText(),'Engineering Insights');});
  await step('blog via portfolio navigation',async()=>{await go('/');await openPortfolioNav();await page.locator('#siteNav a[href="/blog/"]').click();await page.waitForURL(base+'/blog/');assert.equal(await page.locator('h1').innerText(),'Engineering Insights');});
  await step('article navigation and scroll',async()=>{await go('/blog/');await page.locator('a[href="'+article+'"]').first().click();await page.waitForURL(base+article);assert.ok(await page.locator('.prose p').count()>0);await page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));});
  await step('resume PDF available',async()=>{const response=await context.request.get(base+'/AnkitParekh_Resume.pdf');assert.ok(response.ok());assert.equal((await response.body()).subarray(0,5).toString(),'%PDF-');});
  await step('privacy controls reachable and disabled locally',async()=>{await go('/privacy.html');await page.locator('[data-analytics-settings]').click();await page.locator('.analytics-dialog').waitFor({state:'visible'});assert.ok(await page.locator('[name=ga]').isDisabled());assert.ok(await page.locator('[name=clarity]').isDisabled());await page.locator('[data-choice=reject]').click();});
  await step('recruiter evidence matcher stays local',async()=>{
    await go('/'); await page.locator('a[href="/recruiter/"]').click();await page.waitForURL(base+'/recruiter/');
    assert.match(await page.locator('h1').innerText(),/customer problem/);
    assert.equal(await page.locator('a[href="/AnkitParekh_Resume.pdf"]').count(),1);
    await page.locator('#job-description').fill('Angular, RAG and customer delivery');
    await page.getByRole('button',{name:'Find relevant evidence'}).click();
    const found=page.locator('#fit-results');
    assert.match(await found.innerText(),/Angular/);assert.match(await found.innerText(),/Retrieval-augmented generation/);
    assert.equal(await found.locator('a').count(),3);
    await page.getByRole('button',{name:'Clear',exact:true}).click();
    assert.equal(await page.locator('#job-description').inputValue(),'');
    assert.equal(await found.innerText(),'');
    const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);assert.equal(overflow,false);
  });
  await step('role lens case-study destinations and Word resume',async()=>{
    await go('/recruiter/');
    for(const id of ['mapping','governed-ai','performance']){
      await page.locator('a[href="/case-studies/#'+id+'"]').click();
      await page.waitForURL(base+'/case-studies/#'+id);
      await page.locator('#'+id).waitFor({state:'visible'});
      await go('/recruiter/');
    }
    const word=await context.request.get(base+'/AnkitParekh_Resume.docx');
    assert.ok(word.ok());assert.equal((await word.body()).subarray(0,2).toString(),'PK');
  });
  await step('assistant CSS only applied when mocked health enables features',async()=>{
    await go('/');
    assert.equal(await page.locator('#ask-agent-css').getAttribute('media'),'print');
    assert.equal(await page.locator('#askLaunch').isVisible(),false);
    const mock=route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,contact:true})});
    await context.route(base+'/api/health',mock);
    try{
      await go('/?askAgent='+encodeURIComponent(base));
      await page.locator('#askLaunch').waitFor({state:'visible'});
      await page.locator('#ctaMsg').waitFor({state:'visible'});
      assert.equal(await page.locator('#ask-agent-css').getAttribute('media'),'all');
    }finally{await context.unroute(base+'/api/health',mock);}
  });
  await step('engineering case studies and native architecture explorer',async()=>{
    await go('/');await page.locator('a[href="/case-studies/"]').click();await page.waitForURL(base+'/case-studies/');
    assert.equal(await page.locator('article.ex-section').count(),3);
    const step=page.locator('.case-flow details').nth(1);
    await step.locator('summary').click();assert.equal(await step.getAttribute('open'),'');
    assert.match(await step.innerText(),/Retrieval and citations/);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
  });
  await step('synthetic lab enforces review and explicit approval',async()=>{
    await go('/');await page.locator('a[href="/lab/"]').click();await page.waitForURL(base+'/lab/');
    const state=page.locator('#lab-output'), approve=page.locator('#lab-approve');
    await page.locator('#scenario').selectOption('normal');assert.ok(await approve.isDisabled());
    await page.getByRole('button',{name:'Generate proposal'}).click();assert.match(await state.innerText(),/awaiting-approval/);assert.ok(await approve.isEnabled());
    await approve.click();assert.match(await state.innerText(),/applied-synthetic/);assert.ok(await approve.isDisabled());
    await page.locator('#scenario').selectOption('incomplete');await page.getByRole('button',{name:'Generate proposal'}).click();assert.match(await state.innerText(),/needs-review/);assert.ok(await approve.isDisabled());
    await page.locator('#scenario').selectOption('injection');await page.getByRole('button',{name:'Generate proposal'}).click();assert.match(await state.innerText(),/blocked/);assert.ok(await approve.isDisabled());
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
  });
  await context.close();
 }
}finally{await browser.close();}
writeFileSync(join(output,'journeys.json'),JSON.stringify({kind:'synthetic-loopback-only',results},null,2));
for(const result of results)console.log(result.status.toUpperCase(),result.device,result.step,result.error||'');
assert.ok(results.every(x=>x.status==='pass'),'Synthetic journey failed');
