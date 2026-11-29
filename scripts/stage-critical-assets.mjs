// Reduce critical request count on the two measured entry pages.
// Source files remain separate, cacheable and untouched on other pages.
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
export const plans=Object.freeze({
 'index.html':['css/hero.css','/css/site-header.css','/css/neural-circuit.css','/js/site-theme.js','/css/visitor-analytics.css'],
 'blog/index.html':['/blog/assets/blog.css','/css/site-header.css','/js/site-theme.js','/css/visitor-analytics.css']
});
export function inlineCritical(html,assets,read){
 for(const href of assets){
  const script=href.endsWith('.js');
  const tag=script?'<script src="'+href+'"></script>':'<link rel="stylesheet" href="'+href+'">';
  assert.equal(html.split(tag).length,2,'Unexpected critical resource markup: '+href);
  const data=read(href.replace(/^\//,''));
  assert.ok(data.length>0&&data.length<65536,'Unexpected critical asset size: '+href);
  if(script)assert.ok(!/<\/script/i.test(data),'Unsafe inline script terminator: '+href);
  else {
   assert.ok(!/<\/style|@import\b/i.test(data),'Unsafe inline CSS: '+href);
   for(const match of data.matchAll(/url\(\s*['"]?([^'")\s]+)/gi))assert.ok(match[1].startsWith('#'),'Relative or remote CSS URL requires review: '+href);
  }
  const replacement=script?'<script data-critical-source="'+href+'">\n'+data+'\n</script>':'<style data-critical-source="'+href+'">\n'+data+'\n</style>';
  html=html.replace(tag,()=>replacement);
 }
 return html;
}
export function splitBrandSymbols(html){
 const sprite=html.match(/<svg width="0" height="0" style="position:absolute" aria-hidden="true">[\s\S]*?<\/svg>/);
 assert.ok(sprite,'Missing inline symbol sprite');
 const symbols=[...sprite[0].matchAll(/<symbol\b[^>]*id="(b-[^"]+)"[^>]*>[\s\S]*?<\/symbol>/g)];
 assert.ok(symbols.length>0,'Missing brand symbols');
 const ids=new Set(symbols.map(x=>x[1]));assert.equal(ids.size,symbols.length,'Duplicate brand symbol');
 for(const symbol of symbols)assert.doesNotMatch(symbol[0],/url\(#|href="#|<script\b|<foreignObject\b/i,'Unsafe external symbol reference');
 const inline=sprite[0].replace(/<symbol\b[^>]*id="b-[^"]+"[^>]*>[\s\S]*?<\/symbol>/g,'');
 let output=html.replace(sprite[0],()=>inline);
 output=output.replace(/<use href="#(b-[^"]+)"/g,(_,id)=>{assert.ok(ids.has(id),'Unknown brand symbol '+id);return '<use href="/assets/home-brand-symbols.svg#'+id+'"';});
 assert.doesNotMatch(output,/<use href="#b-/);
 return {html:output,svg:'<svg xmlns="http://www.w3.org/2000/svg">'+symbols.map(x=>x[0]).join('')+'</svg>\n',count:ids.size};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const root=process.argv[2];assert.ok(root,'Stage root required');
 for(const [file,assets] of Object.entries(plans)){
  const path=join(root,file),original=readFileSync(path,'utf8');
  let output=inlineCritical(original,assets,p=>readFileSync(join(root,p),'utf8'));
  if(file==='index.html'){
   const split=splitBrandSymbols(output);output=split.html;
   writeFileSync(join(root,'assets/home-brand-symbols.svg'),split.svg,{flag:'wx'});
   console.log('PASS',split.count,'brand symbols moved intact to same-origin staged SVG');
  }
  writeFileSync(path,output);
 }
 console.log('PASS exact critical asset inlining for homepage and blog index; unchanged stylesheet order');
}
