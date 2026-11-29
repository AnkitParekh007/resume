/* Opt-in, bounded event collection. No analytics on localhost, previews, sensitive URL variants or privacy page. */
(function(){
 'use strict';
 const cfg=window.portfolioAnalyticsConfig||{}, key='portfolio.analytics.consent.v1';
 const prod=location.origin==='https://ankit-parekh.org';
 const safeUrl=prod&&!location.search&&!location.hash;
 const isBlog=location.pathname.startsWith('/blog/'),isProjects=location.pathname==='/open-source-projects/';
 const eligible=safeUrl&&(location.pathname==='/'||isBlog||isProjects);
 const blocked=navigator.globalPrivacyControl===true||navigator.doNotTrack==='1';
 const ga=/^G-[A-Z0-9]{4,20}$/.test(cfg.ga||'')?cfg.ga:'';
 const clarity=/^[a-z0-9]{4,20}$/.test(cfg.clarity||'')?cfg.clarity:'';
 const available=prod&&!blocked&&Boolean(ga||clarity);
 let choice=null, gaStarted=false, clarityStarted=false, timer=0;
 try{const v=JSON.parse(localStorage.getItem(key)||'null');if(v&&typeof v.ga==='boolean'&&typeof v.clarity==='boolean')choice=v;}catch{}
 function load(src){const script=document.createElement('script');script.async=true;script.src=src;script.referrerPolicy='no-referrer';document.head.append(script);}
 function cleanReferrer(){try{return new URL(document.referrer).origin+'/';}catch{return '';}}
 function event(name,params={}){
   if(!eligible||blocked||!gaStarted||!choice?.ga)return;
   window.gtag('event',name,{...params,send_to:ga,page_location:location.origin+location.pathname,page_referrer:cleanReferrer()});
 }
 function start(){
   if(!eligible||blocked)return;
   if(ga&&choice?.ga&&!gaStarted){
     gaStarted=true;
     window['ga-disable-'+ga]=false;
     window.dataLayer=window.dataLayer||[];
     window.gtag=function(){window.dataLayer.push(arguments);};
     window.gtag('consent','default',{analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
     window.gtag('js',new Date());
     window.gtag('config',ga,{send_page_view:false,allow_google_signals:false,allow_ad_personalization_signals:false,page_location:location.origin+location.pathname,page_referrer:cleanReferrer()});
     event('page_view',{page_title:document.title});
     load('https://www.googletagmanager.com/gtag/js?id='+encodeURIComponent(ga));
     if(location.pathname.startsWith('/blog/articles/'))timer=window.setTimeout(()=>event('article_engaged'),30000);
   }
   // Clarity is intentionally limited to public projects and articles; no portfolio forms, blog search listings, or privacy page.
   if(clarity&&choice?.clarity&&!clarityStarted&&(isProjects||location.pathname.startsWith('/blog/articles/'))){
     clarityStarted=true;
     document.querySelectorAll('input,textarea,select,[contenteditable],form').forEach(el=>el.setAttribute('data-clarity-mask','true'));
     window.clarity=window.clarity||function(){(window.clarity.q=window.clarity.q||[]).push(arguments);};
     window.clarity('consentv2',{analytics_Storage:'granted',ad_Storage:'denied'});
     load('https://www.clarity.ms/tag/'+encodeURIComponent(clarity));
   }
 }
 function save(next){
   try{localStorage.setItem(key,JSON.stringify(next));}catch{dialog.querySelector('[role=status]').textContent='Your browser cannot save preferences. Tracking stays off.';return;}
   const revokeGa=Boolean(choice?.ga&&!next.ga),revokeClarity=Boolean(choice?.clarity&&!next.clarity);
   const reload=(gaStarted&&revokeGa)||(clarityStarted&&revokeClarity);
   choice=next;
   if(revokeGa||revokeClarity){
     if(revokeGa){window.clearTimeout(timer);if(gaStarted){window['ga-disable-'+ga]=true;window.gtag('consent','update',{analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});}}
     if(revokeClarity&&clarityStarted)window.clarity('consentv2',{analytics_Storage:'denied',ad_Storage:'denied'});
     for(const name of document.cookie.split(';').map(x=>x.split('=')[0].trim()).filter(x=>(revokeGa&&/^_ga(?:_|$)/.test(x))||(revokeClarity&&/^_cl(?:ck|sk)$/.test(x)))){
       for(const domain of ['', '; domain=ankit-parekh.org'])document.cookie=name+'=; Max-Age=0; path=/'+domain+'; Secure; SameSite=Lax';
     }
     if(reload){location.reload();return;}
   }
   dialog.close();start();
 }
 const dialog=document.createElement('dialog');
 dialog.className='analytics-dialog';dialog.setAttribute('aria-labelledby','analytics-heading');dialog.setAttribute('data-clarity-mask','true');
 dialog.innerHTML='<h2 id="analytics-heading">Privacy &amp; analytics</h2><p>Optional analytics help improve this portfolio. No analytics are required to use the website.</p><label><input type="checkbox" name="ga"> Google Analytics — visits and selected interactions</label><label><input type="checkbox" name="clarity"> Microsoft Clarity — masked heatmaps and session recordings on projects and articles only</label><p><a href="/privacy.html#analytics">Privacy policy</a></p><p role="status" aria-live="polite"></p><div class="analytics-actions"><button type="button" data-choice="reject">Reject optional</button><button type="button" data-choice="save">Save choices</button></div>';
 document.body.append(dialog);
 function open(){
   const a=dialog.querySelector('[name=ga]'),c=dialog.querySelector('[name=clarity]');
   a.disabled=!available||!ga;c.disabled=!available||!clarity;
   a.checked=Boolean(available&&ga&&choice?.ga);c.checked=Boolean(available&&clarity&&choice?.clarity);
   dialog.querySelector('[role=status]').textContent=available?'':'Optional analytics are unavailable or disabled on this browser.';
   if(!dialog.open)dialog.showModal();
 }
 document.querySelectorAll('[data-analytics-settings]').forEach(a=>a.addEventListener('click',e=>{if(available||location.pathname==='/privacy.html'){e.preventDefault();open();}}));
 dialog.addEventListener('click',e=>{
   const b=e.target.closest('[data-choice]');if(!b)return;
   if(b.dataset.choice==='reject')save({ga:false,clarity:false});
   else save({ga:Boolean(available&&ga&&dialog.querySelector('[name=ga]').checked),clarity:Boolean(available&&clarity&&dialog.querySelector('[name=clarity]').checked)});
 });
 // An unobtrusive, dismissible prompt, never a mandatory wall.
 if(eligible&&available&&!choice){
   const notice=document.createElement('aside');notice.className='analytics-notice';notice.setAttribute('aria-label','Optional analytics');
   notice.innerHTML='<span>Optional analytics help improve this site.</span><button type="button" data-preferences>Choose settings</button><button type="button" data-decline>Reject optional</button>';
   document.body.append(notice);
   notice.querySelector('[data-preferences]').onclick=()=>open();
   notice.querySelector('[data-decline]').onclick=()=>{try{localStorage.setItem(key,JSON.stringify({ga:false,clarity:false}));choice={ga:false,clarity:false};notice.remove();}catch{notice.remove();}};
   dialog.addEventListener('close',()=>{if(choice)notice.remove();});
 }
 document.addEventListener('click',e=>{
   const a=e.target.closest('a[href]');if(!a)return;
   const raw=a.getAttribute('href');if(!raw)return;
   if(raw.startsWith('mailto:'))return event('contact_intent',{channel:'email'});
   let u;try{u=new URL(a.href);}catch{return;}
   if(u.origin===location.origin&&/^\/AnkitParekh_Resume\.(pdf|docx)$/i.test(u.pathname))event('resume_download',{file_type:u.pathname.split('.').at(-1).toLowerCase()});
   else if(u.origin===location.origin&&u.pathname==='/open-source-projects/')event('section_open',{section:'projects'});
   else if(u.origin===location.origin&&u.pathname==='/blog/')event('section_open',{section:'blog'});
   else if(u.origin===location.origin&&u.pathname.startsWith('/blog/articles/'))event('article_open');
   else if(u.hostname==='github.com'||u.hostname.endsWith('.github.io'))event('project_link');
   else if(u.hostname==='linkedin.com'||u.hostname.endsWith('.linkedin.com'))event('contact_intent',{channel:'linkedin'});
 });
 let scrolled=false;window.addEventListener('scroll',()=>{if(!scrolled&&document.documentElement.scrollHeight>innerHeight&&scrollY/(document.documentElement.scrollHeight-innerHeight)>=.75){scrolled=true;event('scroll_depth',{percent:75});}},{passive:true});
 window.addEventListener('storage',e=>{
   if(e.key!==key||!prod)return;
   if(gaStarted){window['ga-disable-'+ga]=true;window.clearTimeout(timer);}
   if(clarityStarted)window.clarity('consentv2',{analytics_Storage:'denied',ad_Storage:'denied'});
   location.reload();
 });
 start();
})();
