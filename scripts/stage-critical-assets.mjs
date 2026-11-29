// Reduce critical request count on the two measured slow entry pages.
// Source files remain separate, cacheable and untouched on other pages.
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
export const plans=Object.freeze({
 'index.html':['css/ask-agent.css','css/hero.css','/css/site-header.css','/css/neural-circuit.css','/js/site-theme.js','/css/visitor-analytics.css'],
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
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const root=process.argv[2];assert.ok(root,'Stage root required');
 for(const [file,assets] of Object.entries(plans)){
  const path=join(root,file),original=readFileSync(path,'utf8');
  writeFileSync(path,inlineCritical(original,assets,p=>readFileSync(join(root,p),'utf8')));
 }
 console.log('PASS exact critical asset inlining for home and blog index; unchanged stylesheet order');
}
