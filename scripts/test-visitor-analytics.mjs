import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {routes} from './public-routes.mjs';
const routePolicy=Object.fromEntries([...routes,{path:'/blog/articles/example/',ga:true,record:true}].map(r=>[r.path,{ga:r.ga,record:r.record}]));
const source=readFileSync('js/visitor-analytics.js','utf8');
function run({origin='https://ankit-parekh.org',path='/',search='',hash='',consent=null,gpc=false,dnt='0'}={}){
 const scripts=[],listeners={},nodes=[],timers=[];
 const input={checked:false,disabled:false,textContent:''};
 const node=()=>({setAttribute(){},querySelector(){return input},addEventListener(){},append(){},showModal(){this.open=true},close(){this.open=false}});
 const document={title:'Portfolio',referrer:'https://example.com/private?secret=1',body:{append(x){nodes.push(x)}},head:{append(x){scripts.push(x.src)}},createElement(){return node()},querySelectorAll(){return []},addEventListener(n,f){listeners[n]=f},documentElement:{scrollHeight:2000}};
 const window={portfolioAnalyticsConfig:{ga:'G-TEST1234',clarity:'test123',routes:routePolicy},setTimeout(f){timers.push(f);return 1},addEventListener(){},clearTimeout(){}};
 const sandbox={window,document,location:{origin,pathname:path,search,hash},navigator:{globalPrivacyControl:gpc,doNotTrack:dnt},localStorage:{getItem(){return JSON.stringify(consent)}},URL,Date,innerHeight:800,scrollY:0};
 vm.runInNewContext(source,sandbox);return {scripts,window,listeners,nodes,timers};
}
const both={ga:true,clarity:true};
test('default and rejected consent load no trackers',()=>{assert.equal(run().scripts.length,0);assert.equal(run({consent:{ga:false,clarity:false}}).scripts.length,0)});
test('localhost, query, hash, GPC and DNT are excluded',()=>{for(const opts of [{origin:'http://127.0.0.1:8000'},{search:'?x=secret'},{hash:'#secret'},{gpc:true},{dnt:'1'}])assert.equal(run({...opts,consent:both}).scripts.length,0)});
test('homepage GA only; privacy none',()=>{assert.deepEqual(run({consent:both}).scripts,['https://www.googletagmanager.com/gtag/js?id=G-TEST1234']);assert.equal(run({path:'/privacy.html',consent:both}).scripts.length,0)});
test('article can enable both separately; referrer sanitized and pageview explicit',()=>{const a=run({path:'/blog/articles/example/',consent:both});assert.equal(a.scripts.length,2);const events=a.window.dataLayer.map(x=>Array.from(x));assert.equal(events.filter(x=>x[0]==='event'&&x[1]==='page_view').length,1);assert.equal(events.find(x=>x[1]==='page_view')[2].page_referrer,'https://example.com/');assert.equal(a.timers.length,1);assert.equal(run({path:'/blog/',consent:{ga:false,clarity:true}}).scripts.length,0);assert.equal(run({path:'/open-source-projects/',consent:{ga:false,clarity:true}}).scripts.length,1)});

test('new public pages GA only with opt-in; unknown route fails closed',()=>{for(const path of ['/recruiter/','/case-studies/','/lab/','/recognition/']){assert.equal(run({path}).scripts.length,0);assert.deepEqual(run({path,consent:both}).scripts,['https://www.googletagmanager.com/gtag/js?id=G-TEST1234']);assert.equal(run({path,consent:{ga:false,clarity:true}}).scripts.length,0);}assert.equal(run({path:'/unknown/',consent:both}).scripts.length,0);});
