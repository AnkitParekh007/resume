// Apply to staged output only; generated blog source stays under blogOps ownership.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {publicRoutes} from './public-routes.mjs';
const root=process.argv[2];assert.ok(root,'Usage: stage-analytics.mjs <staged-site>');
const ga=process.env.GA4_MEASUREMENT_ID||'',clarity=process.env.CLARITY_PROJECT_ID||'';
assert.ok(!ga||/^G-[A-Z0-9]{4,20}$/.test(ga),'Invalid GA4 measurement ID');
assert.ok(!clarity||/^[a-z0-9]{4,20}$/.test(clarity),'Invalid Clarity project ID');
const config={ga,clarity,routes:Object.fromEntries(publicRoutes(root).map(r=>[r.path,{ga:r.ga,record:r.record}]))};
writeFileSync(join(root,'js/analytics-config.js'),'window.portfolioAnalyticsConfig='+JSON.stringify(config)+';\n');
const tags='<link rel="stylesheet" href="/css/visitor-analytics.css"><script src="/js/analytics-config.js" defer></script><script src="/js/visitor-analytics.js" defer></script>';
let count=0;
function apply(route){
 const {file}=route;
 const p=join(root,file);let html=readFileSync(p,'utf8');
 assert.ok(html.includes('</head>'),file+': no head');
 if(!html.includes(tags))html=html.replace('</head>',tags+'</head>');
 if(!html.includes('data-analytics-settings')){
   const link='<a href="/privacy.html#analytics" data-analytics-settings>Privacy &amp; analytics</a>';
   if(file==='index.html')html=html.replace('<nav class="site-destinations" aria-label="Explore the portfolio">','$&'+link);
   else if(file==='privacy.html')html=html.replace('<h2>Your choices</h2>','<p>'+link+'</p>$&');
   else if(file==='open-source-projects/index.html')html=html.replace('<nav class="site-destinations" aria-label="Explore the portfolio">','$&'+link);
   else if(file.startsWith('blog/'))html=html.replace('<nav aria-label="Footer">','   else html=html.replace('<nav aria-label="Footer">','$&'+link);'+link);
   else html=html.replace(/<footer\b[^>]*>/,'   else html=html.replace('<nav aria-label="Footer">','$&'+link);'+link);
 }
 assert.ok(html.includes('data-analytics-settings'),file+': settings link missing');
 assert.equal(html.split(tags).length,2);
 writeFileSync(p,html);count++;
}
for(const route of publicRoutes(root))apply(route);
console.log('PASS privacy and analytics controls staged on '+count+' pages; providers: '+(ga?'GA4 configured':'GA4 off')+', '+(clarity?'Clarity configured':'Clarity off'));
