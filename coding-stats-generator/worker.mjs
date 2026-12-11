const PLATFORMS = {
 leetcode:{name:'LeetCode',accent:'#ffa116',profile:'https://leetcode.com/u/'},
 hackerrank:{name:'HackerRank',accent:'#2ec866',profile:'https://www.hackerrank.com/profile/'},
 geeksforgeeks:{name:'GeeksforGeeks',accent:'#2f8d46',profile:'https://www.geeksforgeeks.org/profile/'}
};
const THEMES={paper:{bg:'#f6f7fd',panel:'#ffffff',ink:'#0e1030',muted:'#555a79',line:'#dcdff0'},dark:{bg:'#0b0c1e',panel:'#14162f',ink:'#f1f2ff',muted:'#b6b9d6',line:'#272a4b'}};
const FRESH=3600000, STALE=7*86400000;
const inflight=new Map();
function number(v){if(typeof v==='string'&&/^\d+$/.test(v.trim()))v=Number(v);return typeof v==='number'&&Number.isSafeInteger(v)&&v>=0?v:null}

function pick(obj,keys){for(const k of keys){const n=number(obj?.[k]);if(n!==null)return n}return null}

function clean(v,max=64){return String(v??'').replace(/[\u0000-\u001f\u007f]/g,'').slice(0,max)}

function xml(v){return clean(v,240).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]))}

function parseLeet(j){
 const u=j?.data?.matchedUser;if(!u||!Array.isArray(u.submitStatsGlobal?.acSubmissionNum))throw Error('Unexpected LeetCode response');
 const values=Object.fromEntries(u.submitStatsGlobal.acSubmissionNum.map(x=>[x.difficulty,number(x.count)]));
 if(values.All==null)throw Error('Missing solved count');
 return {solved:values.All,difficulty:['Easy','Medium','Hard'].map(k=>({label:k,value:values[k]})).filter(x=>x.value!=null),rank:number(u.profile?.ranking),badges:[]};
}

function parseHR(j){
 const raw=Array.isArray(j?.models)?j.models:Array.isArray(j?.data)?j.data:null;
 if(!raw)throw Error('Unexpected HackerRank badge response');
 const badges=raw.map(x=>({name:clean(x.badge_name??x.name??x.badge?.name),stars:pick(x,['stars','star_count']),solved:pick(x,['solved','challenges_solved']),points:pick(x,['points','score'])})).filter(x=>x.name);
 if(raw.length&&!badges.length)throw Error('Missing HackerRank badge names');
 const problem=badges.find(x=>/problem.solving/i.test(x.name));
 return {solved:null,rank:null,difficulty:[],badges,problemSolved:problem?.solved??null,problemPoints:problem?.points??null};
}

function parseGFG(j){
 const root=j?.data;if(!root||typeof root!=='object')throw Error('Unexpected GeeksforGeeks profile response');
 const candidates=[root,root.user_profile,root.userProfile,root.profile,root.user_info,root.info,root.user,root.profile_info].filter(x=>x&&typeof x==='object');
 let solved=null,score=null,rank=null,difficulty=[];
 for(const p of candidates){
  solved??=pick(p,['total_problems_solved','totalProblemsSolved','problems_solved','total_solved','problem_solved','solved_problem_count','solved_problems_count']);
  score??=pick(p,['overall_coding_score','coding_score','codingScore','score']);
  rank??=pick(p,['institute_rank','instituteRank']);
  const d=p.solvedStats??p.difficulty??p.problems_solved_by_difficulty??p;
  const entries=['School','Basic','Easy','Medium','Hard'].map(label=>({label,value:pick(d,[label,label.toLowerCase(),label.toLowerCase()+'_solved'])})).filter(x=>x.value!==null);
  if(entries.length>difficulty.length)difficulty=entries;
 }
 if(solved===null&&score===null&&difficulty.length===0)throw Error('Missing GeeksforGeeks statistics');
 return {solved,score,rank,difficulty,badges:[]};
}

function validate(url){
 const p=url.searchParams.get('platform')??'leetcode',u=url.searchParams.get('username')??url.searchParams.get('handle')??'',theme=url.searchParams.get('theme')??'paper',type=url.searchParams.get('type')??'solved';
 if(!Object.hasOwn(PLATFORMS,p)||!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,47}$/.test(u)||!Object.hasOwn(THEMES,theme)||!['solved','trophies'].includes(type))throw Error('Invalid platform, username, theme or card type');
 return {p,u,theme,type};
}

async function readJSON(url,init={},fetcher=fetch){
 const response=await fetcher(url,{...init,redirect:'error',signal:AbortSignal.timeout(8000),headers:{accept:'application/json',...init.headers}});
 if(!response.ok)throw Error('Provider returned '+response.status);
 const body=await response.text();if(body.length>2000000)throw Error('Provider response too large');
 return JSON.parse(body);
}

async function fetchStats(p,u,fetcher=fetch){
 const id=encodeURIComponent(u);
 if(p==='leetcode')return parseLeet(await readJSON('https://leetcode.com/graphql',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({query:'query Card($username:String!){matchedUser(username:$username){submitStatsGlobal{acSubmissionNum{difficulty count}} profile{ranking}}}',variables:{username:u}})},fetcher));
 if(p==='hackerrank')return parseHR(await readJSON('https://www.hackerrank.com/rest/hackers/'+id+'/badges',{},fetcher));
 return parseGFG(await readJSON('https://authapi.geeksforgeeks.org/api-get/user-profile-info/?handle='+id+'&article_count=false&redirect=true',{},fetcher));
}

function renderCard({p,u,theme,type},entry){
 const t=THEMES[theme],brand=PLATFORMS[p],s=entry?.stats,stale=entry?.stale;
 const title=brand.name+' · '+u;
 let rows=[],heading='',sub='';
 if(!s){heading='Stats unavailable';sub='Provider temporarily unavailable';}
 else if(type==='trophies'||p==='hackerrank'){
   heading=p==='hackerrank'?String(s.badges.length)+' badges':String(s.solved??'—')+' solved';
   sub=p==='hackerrank'?'Public achievements':'Problem-solving statistics';
   if(p==='hackerrank'){
    rows=s.badges.slice(0,5).map(b=>[b.name,b.stars===null?'Badge':b.stars+' / 5 stars']);
    if(type==='solved'&&s.problemSolved!==null&&s.problemSolved!==undefined)rows.unshift(['Problem solving challenges',String(s.problemSolved)]);
    if(!rows.length)rows=[['Public badges','None']];
   }else rows=s.difficulty.map(d=>[d.label,String(d.value)]);
 }else{
   heading=s.solved===null?(s.score!=null?String(s.score)+' score':'Solved count unavailable'):String(s.solved)+' solved';
   sub='Public coding profile';
   rows=s.difficulty.map(d=>[d.label,String(d.value)]);
   if(s.score!=null&&s.solved!==null)rows.push(['Coding score',String(s.score)]);
   if(s.rank!=null)rows.push([p==='geeksforgeeks'?'Institute rank':'Rank',String(s.rank)]);
 }
 rows=rows.slice(0,7);
 const height=156+rows.length*28;
 const date=entry?.fetchedAt?new Date(entry.fetchedAt).toISOString().slice(0,10):'';
 const footer=s?(stale?'Cached · '+date:'Updated '+date):'Try again later · no invented statistics';
 return `<svg xmlns="http://www.w3.org/2000/svg" width="440" height="${height}" viewBox="0 0 440 ${height}" role="img" aria-labelledby="title desc"><title id="title">${xml(title)}</title><desc id="desc">${xml(heading+'; '+rows.map(r=>r.join(': ')).join('; ')+'; '+footer)}</desc><rect width="438" height="${height-2}" x="1" y="1" rx="18" fill="${t.bg}" stroke="${t.line}"/><circle cx="404" cy="29" r="45" fill="${brand.accent}" opacity=".09"/><rect x="20" y="20" width="12" height="12" rx="4" fill="${brand.accent}"/><g font-family="system-ui,Segoe UI,sans-serif"><text x="42" y="31" font-size="14" font-weight="600" fill="${t.ink}">${xml(clean(brand.name+' · '+u,47))}</text><text x="20" y="76" font-size="29" font-weight="750" fill="${t.ink}">${xml(heading)}</text><text x="20" y="98" font-size="12" fill="${t.muted}">${xml(sub)}</text>${rows.map((r,i)=>`<rect x="16" y="${111+i*28}" width="408" height="25" rx="7" fill="${t.panel}"/><text x="28" y="${128+i*28}" font-size="12" fill="${t.muted}">${xml(clean(r[0],36))}</text><text x="412" y="${128+i*28}" font-size="12" font-weight="600" text-anchor="end" fill="${t.ink}">${xml(clean(r[1],24))}</text>`).join('')}<text x="20" y="${height-13}" font-size="10" fill="${t.muted}">${xml(footer)}</text></g></svg>`;
}

async function getStats(url,p,u,cache,fetcher=fetch,now=Date.now()){
 const key=new Request(new URL('/__coding_stats_cache/v1/'+p+'/'+encodeURIComponent(u),url.origin));
 let prior=null;try{const hit=await cache?.match(key);if(hit)prior=await hit.json()}catch{}
 if(prior?.stats&&now-prior.fetchedAt<FRESH)return {...prior,stale:false};
 if(prior?.retryAfter>now)return prior.stats?{...prior,stale:true}:null;
 const id=p+':'+u;
 if(inflight.has(id))return inflight.get(id);
 const job=(async()=>{
   try{
    const stats=await fetchStats(p,u,fetcher);const entry={stats,fetchedAt:now};
    try{await cache?.put(key,new Response(JSON.stringify(entry),{headers:{'cache-control':'public, max-age=604800','content-type':'application/json'}}))}catch{}
    return {...entry,stale:false};
   }catch{
    const valid=prior?.stats&&now-prior.fetchedAt<STALE;
    const entry={...(valid?prior:{}),retryAfter:now+300000};
    try{await cache?.put(key,new Response(JSON.stringify(entry),{headers:{'cache-control':'public, max-age='+(valid?Math.max(1,Math.ceil((STALE-(now-prior.fetchedAt))/1000)):300),'content-type':'application/json'}}))}catch{}
    return valid?{...prior,stale:true}:null;
   }finally{inflight.delete(id)}
 })();
 inflight.set(id,job);return job;
}

function builder(){
 return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Coding Stats Card Studio</title><style>
 :root{color-scheme:light dark;font:16px system-ui;--accent:#7c3aed}body{max-width:920px;margin:auto;padding:32px 20px;background:light-dark(#f6f7fd,#0b0c1e);color:light-dark(#0e1030,#f1f2ff)}h1{letter-spacing:-.04em;font-size:clamp(30px,5vw,48px);margin:8px 0}p{line-height:1.6;color:light-dark(#555a79,#b6b9d6)}.grid{display:grid;grid-template-columns:1fr 1.25fr;gap:16px;margin-top:24px}.panel{background:light-dark(white,#14162f);border-radius:18px;padding:22px;min-width:0;border:1px solid light-dark(#dcdff0,#272a4b)}label{display:block;font-size:13px;font-weight:600;margin:12px 0 6px}input,select,button,textarea{font:inherit;box-sizing:border-box;width:100%;border:1px solid light-dark(#dcdff0,#414362);border-radius:10px;padding:11px;background:light-dark(#f6f7fd,#20223d);color:inherit}button{margin-top:12px;background:#5b34e0;color:white;border:none;font-weight:650;cursor:pointer}button:focus-visible,select:focus-visible,input:focus-visible,textarea:focus-visible{outline:2px solid #a78bfa;outline-offset:3px}img{display:block;width:100%;height:auto;margin:12px 0}textarea{font:12px ui-monospace,monospace;min-height:140px;resize:vertical}small{color:light-dark(#555a79,#b6b9d6)}@media(max-width:650px){.grid{grid-template-columns:1fr}}</style>
 <main><small>DEVELOPER TOOLS / PUBLIC CODING PROFILES</small><h1>Coding Stats Card Studio</h1><p>Generate embeddable, brand-colored SVG cards for GitHub READMEs and portfolios. Public data only; cached or unavailable results are labeled.</p><div class="grid"><form class="panel" id="form"><h2>Customize</h2><label for="platform">Platform</label><select id="platform"><option value="leetcode">LeetCode</option><option value="hackerrank">HackerRank</option><option value="geeksforgeeks">GeeksforGeeks</option></select><label for="username">Public username</label><input id="username" required pattern="[A-Za-z0-9][A-Za-z0-9_.\\-]{0,47}" maxlength="48" value="ankit77parekh"><label for="type">Card style</label><select id="type"><option value="solved">Solved / overview</option><option value="trophies">Achievements</option></select><label for="theme">Preview theme</label><select id="theme"><option value="paper">Paper</option><option value="dark">Dark</option></select><button type="submit">Generate card</button><p><small>Provider integrations are unofficial and can change. HackerRank shows public badges, not an inferred global solved count.</small></p></form><section class="panel"><h2>Preview</h2><img id="preview" alt="Generated coding statistics"><label for="snippet">GitHub README embed · automatic theme</label><textarea id="snippet" readonly></textarea><button id="copy" type="button">Copy embed</button><p role="status" id="status"></p></section></div></main><script>
 const $=id=>document.getElementById(id);
 const profiles={leetcode:'https://leetcode.com/u/',hackerrank:'https://www.hackerrank.com/profile/',geeksforgeeks:'https://www.geeksforgeeks.org/profile/'};
 function generate(){const p=$('platform').value,u=$('username').value.trim(),type=$('type').value,theme=$('theme').value;if(!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,47}$/.test(u)){ $('status').textContent='Enter a valid public username.';return;}const card=t=>location.origin+'/api/card?'+new URLSearchParams({platform:p,username:u,type,theme:t});$('preview').src=card(theme);const url=profiles[p]+encodeURIComponent(u);const a=s=>s.replaceAll('&','&amp;').replaceAll('"','&quot;');$('snippet').value='<a href="'+a(url)+'"><picture>\\n  <source media="(prefers-color-scheme: dark)" srcset="'+a(card('dark'))+'" />\\n  <img src="'+a(card('paper'))+'" alt="'+u+' on '+p+'" />\\n</picture></a>';$('status').textContent='';}
 $('form').addEventListener('submit',e=>{e.preventDefault();generate()});$('copy').addEventListener('click',async()=>{try{await navigator.clipboard.writeText($('snippet').value);$('status').textContent='Copied!'}catch{$('snippet').select();$('status').textContent='Select and copy the embed manually.'}});$('preview').addEventListener('error',()=>{$('status').textContent='The provider may be unavailable. Try again later.'});generate();
 </script></html>`;
}

async function handle(request,env={},cache=globalThis.caches?.default,fetcher=fetch){
 const url=new URL(request.url);
 if(request.method!=='GET')return new Response('Method not allowed',{status:405,headers:{allow:'GET'}});
 if(url.pathname==='/'||url.pathname==='/builder')return new Response(builder(),{headers:{'content-type':'text/html; charset=utf-8','content-security-policy':"default-src 'self'; img-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",'x-content-type-options':'nosniff'}});
 if(url.pathname!=='/api/card'&&url.pathname!=='/api/stats')return new Response('Not found',{status:404});
 let q;try{q=validate(url)}catch{return new Response('Invalid platform, username, theme or type',{status:400})}
 if(env.RATE_LIMIT){const limit=await env.RATE_LIMIT.limit({key:request.headers.get('CF-Connecting-IP')||'unknown'});if(!limit.success)return new Response('Too many requests',{status:429,headers:{'retry-after':'60'}})}
 const entry=await getStats(url,q.p,q.u,cache,fetcher);
 const headers={'cache-control':entry?(entry.stale?'public, max-age=300':'public, max-age=900'):'public, max-age=60','x-content-type-options':'nosniff','x-stats-status':entry?(entry.stale?'stale':'fresh'):'unavailable'};
 if(url.pathname==='/api/stats')return new Response(JSON.stringify(entry?{platform:q.p,username:q.u,...entry}:{platform:q.p,username:q.u,error:'Public provider unavailable'}),{status:entry?200:503,headers:{...headers,'content-type':'application/json; charset=utf-8'}});
 return new Response(renderCard(q,entry),{headers:{...headers,'content-type':'image/svg+xml; charset=utf-8','content-security-policy':"default-src 'none'; style-src 'none'; sandbox"}});
}

export {parseLeet,parseHR,parseGFG,validate,renderCard,getStats,handle};
export default {fetch(request,env){return handle(request,env)}};
