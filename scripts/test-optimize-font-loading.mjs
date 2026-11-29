import {test} from 'node:test';
import assert from 'node:assert/strict';
import {optimizeFontLink,fixArticleLinkNames} from './optimize-font-loading.mjs';
test('optional nonblocking font retains exact family URL and no-script fallback',()=>{
 for(const amp of ['&','&amp;']){
 const source='<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Figtree'+amp+'display=swap">';
 const result=optimizeFontLink(source);
 assert.match(result,/media="print" onload="this.media='all'"/);
 assert.match(result,/<noscript><link rel="stylesheet"/);
 assert.equal((result.match(/display=optional/g)||[]).length,2);
 assert.equal(optimizeFontLink(result),result);
 assert.ok(!result.includes('display=swap'));
 }
 assert.equal(optimizeFontLink('<link rel="stylesheet" href="/css/site-header.css">'),'<link rel="stylesheet" href="/css/site-header.css">');
});
test('article link name includes visible text and retains title',()=>{
 const source='<a class="read" href="/blog/articles/test/" aria-label="Read Engineering &amp; design">Read article <span aria-hidden="true">↗</span></a>';
 const result=fixArticleLinkNames(source);
 assert.match(result,/aria-label="Read article: Engineering &amp; design"/);
 assert.equal(fixArticleLinkNames(result),result);
});
