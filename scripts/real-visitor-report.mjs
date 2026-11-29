// Read-only local report. Never upload real visitor data or credentials to public CI.
import {readFileSync,writeFileSync} from 'node:fs';
import {createSign} from 'node:crypto';
import assert from 'node:assert/strict';
const account=process.env.GOOGLE_APPLICATION_CREDENTIALS;
const property=process.env.GA4_PROPERTY_ID||'';
const site=process.env.GSC_SITE_URL||'sc-domain:ankit-parekh.org';
assert.ok(account,'Set GOOGLE_APPLICATION_CREDENTIALS to a local service account JSON file');
assert.ok(!property||/^\d+$/.test(property),'GA4_PROPERTY_ID must be numeric');
assert.ok(['sc-domain:ankit-parekh.org','https://ankit-parekh.org/'].includes(site),'Only the portfolio property is allowed');
const key=JSON.parse(readFileSync(account,'utf8'));
assert.equal(key.type,'service_account');
const encode=obj=>Buffer.from(JSON.stringify(obj)).toString('base64url');
const now=Math.floor(Date.now()/1000);
const unsigned=encode({alg:'RS256',typ:'JWT'})+'.'+encode({iss:key.client_email,scope:'https://www.googleapis.com/auth/webmasters.readonly https://www.googleapis.com/auth/analytics.readonly',aud:'https://oauth2.googleapis.com/token',iat:now,exp:now+300});
const signature=createSign('RSA-SHA256').update(unsigned).sign(key.private_key).toString('base64url');
async function request(url,opts){const res=await fetch(url,{...opts,signal:AbortSignal.timeout(30000)});if(!res.ok)throw Error('Request failed: '+new URL(url).hostname+' HTTP '+res.status);return res.json();}
const token=await request('https://oauth2.googleapis.com/token',{method:'POST',body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion:unsigned+'.'+signature})});
const post=(url,body)=>request(url,{method:'POST',headers:{Authorization:'Bearer '+token.access_token,'Content-Type':'application/json'},body:JSON.stringify(body)});
const date=n=>new Date(Date.now()-n*86400000).toISOString().slice(0,10);
const range={startDate:date(31),endDate:date(3)};
const report={generatedAt:new Date().toISOString(),range,kind:'private-real-visitor-report',notes:['Search Console final data may lag; grouped rows are not exhaustive.','GA4 represents consented measured traffic; click intents are not conversions.'],gsc:{},ga4:null};
const gsc='https://www.googleapis.com/webmasters/v3/sites/'+encodeURIComponent(site)+'/searchAnalytics/query';
for(const [label,dimensions] of [['totals',[]],['queries',['query']],['pages',['page']]]){
 try{const result=await post(gsc,{...range,type:'web',dataState:'final',dimensions,rowLimit:25});report.gsc[label]=result.rows||[];}catch(e){report.gsc[label]={error:e.message};}
}
if(property){
 const url='https://analyticsdata.googleapis.com/v1beta/properties/'+property+':runReport';
 report.ga4={};
 for(const [label,dimensions,metrics] of [['traffic',[],['activeUsers','sessions','screenPageViews','engagementRate']],['pages',['pagePath'],['screenPageViews','activeUsers']],['events',['eventName'],['eventCount']]]){
  try{report.ga4[label]=await post(url,{dateRanges:[range],dimensions:dimensions.map(name=>({name})),metrics:metrics.map(name=>({name})),limit:25});}catch(e){report.ga4[label]={error:e.message};}
 }
}
const out=process.argv[2];assert.ok(out&&out.endsWith('.json'),'Supply a private output JSON path');
writeFileSync(out,JSON.stringify(report,null,2),{mode:0o600,flag:'wx'});
console.log('Private report written; inspect any provider errors locally.');
