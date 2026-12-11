import test from 'node:test';
import assert from 'node:assert/strict';
import {parseLeet,parseHR,parseGFG,validate,renderCard,getStats,handle} from './worker.mjs';
const base='https://cards.example.test';
const lc={data:{matchedUser:{submitStatsGlobal:{acSubmissionNum:[{difficulty:'All',count:40},{difficulty:'Easy',count:25},{difficulty:'Medium',count:15},{difficulty:'Hard',count:0}]},profile:{ranking:1000}}}};
const hr={models:[{badge_name:'Problem Solving',stars:3,solved:26,points:286}]};
const gfg={data:{total_problems_solved:47,coding_score:83,Easy:30,Medium:16,Hard:1}};
const mock=async()=>new Response(JSON.stringify(lc));
function cache(){const map=new Map();return {async match(k){return map.get(k.url)?.clone()},async put(k,v){map.set(k.url,v.clone())}}}
test('LeetCode normalizes actual difficulty counts',()=>{const s=parseLeet(lc);assert.equal(s.solved,40);assert.equal(s.difficulty[2].value,0)});
test('HackerRank does not infer unique total',()=>{const s=parseHR(hr);assert.equal(s.solved,null);assert.equal(s.problemSolved,26);assert.equal(s.badges[0].stars,3)});
test('GFG JSON normalization and no fabricated zeros',()=>{assert.equal(parseGFG(gfg).solved,47);assert.equal(parseGFG({data:{coding_score:83}}).solved,null);assert.throws(()=>parseGFG({data:{}}))});
test('Reject invalid or unsafe input',()=>{for(const query of ['platform=constructor&username=abc','platform=leetcode&username=%3Cscript%3E','username=abc&theme=evil','username=abc&type=bad'])assert.throws(()=>validate(new URL(base+'/?'+query)))});
test('XML escapes untrusted badge names',()=>{const svg=renderCard({p:'hackerrank',u:'abc',type:'trophies',theme:'dark'},{stats:parseHR({models:[{badge_name:'<script>&'}]}),fetchedAt:0});assert.ok(svg.includes('&lt;script&gt;&amp;'));assert.ok(!svg.includes('<script>'))});
test('Cache freshness and stale-on-error',async()=>{const c=cache(),u=new URL(base),now=Date.now();let calls=0;const fetcher=async()=>{calls++;return mock()};assert.equal((await getStats(u,'leetcode','cachetest',c,fetcher,now)).stats.solved,40);await getStats(u,'leetcode','cachetest',c,fetcher,now+1000);assert.equal(calls,1);const stale=await getStats(u,'leetcode','cachetest',c,async()=>{throw Error('outage')},now+3600001);assert.equal(stale.stale,true);assert.equal(stale.stats.solved,40)});
test('Unavailable SVG and JSON are honest',async()=>{const fail=async()=>{throw Error('outage')};const res=await handle(new Request(base+'/api/card?username=missing'),{},cache(),fail);assert.equal(res.headers.get('x-stats-status'),'unavailable');assert.match(await res.text(),/Stats unavailable/);const json=await handle(new Request(base+'/api/stats?username=missing'),{},cache(),fail);assert.equal(json.status,503)});
test('API returns SVG and builder HTML',async()=>{const res=await handle(new Request(base+'/api/card?username=abc&theme=dark'),{},cache(),mock);assert.match(res.headers.get('content-type'),/image\/svg/);assert.match(await res.text(),/40 solved/);assert.match(await (await handle(new Request(base+'/'),{},cache(),mock)).text(),/Coding Stats Card Studio/)});
