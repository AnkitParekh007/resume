// Model output is untrusted. Only exact approved destinations can become links.
import {PUBLIC_EVIDENCE_URLS, CONTACT_EMAIL} from './public-evidence.mjs';
const LINKS = new Set(PUBLIC_EVIDENCE_URLS);
const EMAIL = CONTACT_EMAIL;
export function safeDestination(value){
 if(value===EMAIL||value==='mailto:'+EMAIL)return 'mailto:'+EMAIL;
 if(typeof value!=='string')return null;
 try{const url=new URL(value);if(url.protocol!=='https:'||url.username||url.password||url.href!==value||!LINKS.has(value))return null;return url.href;}catch{return null;}
}
export function inlineTokens(text){
 const tokens=[];let cursor=0;
 const pattern=/\[([^\]\n]+)\]\(([^\s)]+)\)|\*\*([^*\n]+)\*\*|`([^`\n]+)`|(https:\/\/[^\s<>()]+)|\b([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})\b/g;
 for(const m of text.matchAll(pattern)){
  if(m.index>cursor)tokens.push({kind:'text',text:text.slice(cursor,m.index)});
  if(m[1]!==undefined){const href=safeDestination(m[2]);tokens.push(href?{kind:'link',text:m[1],href}:{kind:'text',text:m[1]+' ('+m[2]+')'});}
  else if(m[3]!==undefined)tokens.push({kind:'strong',text:m[3]});
  else if(m[4]!==undefined)tokens.push({kind:'code',text:m[4]});
  else{const raw=m[5]||m[6],target=raw.replace(/[.,;:!?]+$/,'');const href=safeDestination(target);tokens.push(href?{kind:'link',text:target,href}:{kind:'text',text:target});if(raw.length>target.length)tokens.push({kind:'text',text:raw.slice(target.length)});}
  cursor=m.index+m[0].length;
 }
 if(cursor<text.length)tokens.push({kind:'text',text:text.slice(cursor)});
 return tokens;
}
function appendInline(doc,element,text){
 for(const token of inlineTokens(text)){
  if(token.kind==='text'){element.append(doc.createTextNode(token.text));continue;}
  const child=doc.createElement(token.kind==='link'?'a':token.kind);child.textContent=token.text;
  if(token.kind==='link'){child.href=token.href;if(token.href.startsWith('https:')){child.target='_blank';child.rel='noopener noreferrer';}}
  element.append(child);
 }
}
export function renderAnswer(doc,text){
 const fragment=doc.createDocumentFragment();let para=[],list=null;
 function flushPara(){if(para.length){const p=doc.createElement('p');appendInline(doc,p,para.join(' '));fragment.append(p);para=[];}}
 function flushList(){if(list){fragment.append(list);list=null;}}
 for(const raw of text.replace(/\r\n/g,'\n').split('\n')){
  const line=raw.trim();if(!line){flushPara();flushList();continue;}
  const unordered=/^[-*\u2022]\s+(.*)$/.exec(line),ordered=/^\d+[.)]\s+(.*)$/.exec(line),m=unordered||ordered;
  if(m){flushPara();const tag=unordered?'ul':'ol';if(list&&list.localName!==tag)flushList();if(!list)list=doc.createElement(tag);const li=doc.createElement('li');appendInline(doc,li,m[1]);list.append(li);}
  else{flushList();para.push(line);}
 }
 flushPara();flushList();return fragment;
}
