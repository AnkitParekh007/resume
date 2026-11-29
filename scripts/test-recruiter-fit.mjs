import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {findEvidence,MAX_INPUT} from '../js/recruiter-fit.mjs';
const html=readFileSync('recruiter/index.html','utf8'),home=readFileSync('index.html','utf8'),map=readFileSync('sitemap.xml','utf8'),ui=readFileSync('js/recruiter-fit-ui.mjs','utf8');
test('role evidence is bounded, case-insensitive and unique',()=>{const r=findEvidence('Angular ANGULAR, React and Next.js; RAG + MCP; customers and evaluations');assert.deepEqual(r.map(x=>x.id),['angular','react','rag','mcp','eval','customer']);assert.equal(findEvidence('orangery fragments mcprefix').length,0);assert.equal(findEvidence(' ').length,0);assert.equal(findEvidence(' '.repeat(MAX_INPUT)+' Angular').length,0);assert.throws(()=>findEvidence(null),TypeError);for(const x of r)assert.match(x.href,/^\/#(?:work|stack|selected|focus|approach)$/);});
test('recruiter route is discoverable and keeps one heading',()=>{assert.match(home,/href="\/recruiter\/"/);assert.match(map,/<loc>https:\/\/ankit-parekh\.org\/recruiter\/<\/loc>/);assert.match(html,/<link rel="canonical" href="https:\/\/ankit-parekh\.org\/recruiter\/"/);assert.equal((html.match(/<h1\b/g)||[]).length,1);for(const link of ['/AnkitParekh_Resume.pdf','/AnkitParekh_Resume.docx','/#contact'])assert.ok(html.includes('href="'+link+'"'));assert.match(html,/not an AI hiring recommendation/);assert.match(html,/not distinct role-specific documents/);});
test('matcher does not use network, storage or HTML interpolation',()=>{assert.doesNotMatch(ui,/\b(?:fetch|XMLHttpRequest|localStorage|sessionStorage|sendBeacon|innerHTML|eval)\b/);assert.match(ui,/event\.preventDefault\(\)/);assert.match(ui,/textContent/);assert.match(html,/maxlength="12000"/);});

test('all three role lenses link to the actual engineering case study anchors',()=>{
 const cases=readFileSync('case-studies/index.html','utf8');
 for(const id of ['mapping','governed-ai','performance']){
  assert.ok(html.includes('href="/case-studies/#'+id+'"'));
  assert.ok(cases.includes('id="'+id+'"'));
 }
});
