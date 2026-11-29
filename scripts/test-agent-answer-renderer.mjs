import {test} from 'node:test';import assert from 'node:assert/strict';import {safeDestination,inlineTokens,renderAnswer} from '../js/agent-answer-renderer.mjs';
test('only known exact destinations are allowed',()=>{assert.equal(safeDestination('https://ankit-parekh.org/#selected'),'https://ankit-parekh.org/#selected');assert.equal(safeDestination('https://github.com/AnkitParekh007/ngx-copilot-platform'),'https://github.com/AnkitParekh007/ngx-copilot-platform');for(const v of ['javascript:alert(1)','https://ankit-parekh.org.evil.example/','https://evil.example/','https://ankit-parekh.org/?secret=1','https://attacker@ankit-parekh.org/','https://github.com/AnkitParekh007/unknown','other@example.org'])assert.equal(safeDestination(v),null);});
test('untrusted links and HTML remain literal text',()=>{const t=inlineTokens('[proof](https://evil.example/) <img src=x onerror=alert(1)> [selected](https://ankit-parekh.org/#selected)');assert.equal(t.filter(x=>x.kind==='link').length,1);assert.ok(t.some(x=>x.text.includes('<img')));assert.ok(t.some(x=>x.text.includes('https://evil.example/')));assert.deepEqual(inlineTokens('**strong**'),[{kind:'strong',text:'strong'}]);});
test('raw links, punctuation and known email',()=>{const t=inlineTokens('See https://ankit-parekh.org/#work. Email ankit77parekh@gmail.com.');assert.deepEqual(t.filter(x=>x.kind==='link').map(x=>x.href),['https://ankit-parekh.org/#work','mailto:ankit77parekh@gmail.com']);assert.ok(t.some(x=>x.text==='.'));});
test('renderer builds nodes without HTML parsing',()=>{const make=(localName,text='')=>({localName,textContent:text,children:[],append(...nodes){this.children.push(...nodes)}});const doc={createElement:make,createTextNode:t=>make('#text',t),createDocumentFragment:()=>make('#fragment')};const out=renderAnswer(doc,'<script>alert(1)</script>\n\n- [valid](https://ankit-parekh.org/#work)\n- [bad](https://evil.example/)');assert.equal(out.children[0].children[0].localName,'#text');assert.equal(out.children[1].children[0].children[0].href,'https://ankit-parekh.org/#work');assert.equal(out.children[1].children[1].children[0].localName,'#text');});

import {PUBLIC_EVIDENCE_URLS,SECTIONS,CONTACT_EMAIL} from '../js/public-evidence.mjs';
import {PROFILE} from '../agent-api/src/profile.js';
import {CHAT_SYSTEM,JD_SYSTEM} from '../agent-api/src/prompts.js';
test('public profile and prompt evidence agree with exact client link policy',()=>{
 const sources=[...new Set((PROFILE.match(/https:\/\/[^\s),]+/g)||[]).map(x=>x.replace(/[.,;:]+$/,'')))];
 const expected=[...new Set([...sources,...Object.values(SECTIONS)])].sort();
 assert.deepEqual([...PUBLIC_EVIDENCE_URLS],expected);
 for(const url of PUBLIC_EVIDENCE_URLS)assert.equal(safeDestination(url),url);
 for(const url of [SECTIONS.career,SECTIONS.work,SECTIONS.skills,SECTIONS.delivery,SECTIONS.contact]){assert.ok(CHAT_SYSTEM.includes(url));assert.ok(JD_SYSTEM.includes(url));}
 assert.ok(PROFILE.includes(CONTACT_EMAIL));
});
test('URL normalization and Unicode tricks cannot create clickable links',()=>{
 for(const raw of [' https://ankit-parekh.org/','https://ANKIT-PAREKH.ORG/','https://ankit-parekh.org:443/','https://ankit-parekh.org/./','https://ankit-parekh.org/\n','https://ankit-parekh.org/?q=1','https://ankit-parekh.org/#%77ork','https://ankit-pаrekh.org/','https://ankit-parekh.org\\@evil.example/','mailto:'+CONTACT_EMAIL+'?subject=x'])assert.equal(safeDestination(raw),null,raw);
});