import test from 'node:test';import assert from 'node:assert/strict';import {inlineCritical,plans,splitBrandSymbols} from './stage-critical-assets.mjs';
test('exact source content, tag order and literal replacement characters preserved',()=>{
 const input='<head><link rel="stylesheet" href="/x.css"><script src="/theme.js"></script><link rel="stylesheet" href="keep.css"></head>';
 const assets={'x.css':'a{color:red;fill:url(#gradient)}','theme.js':'const value="$&";'};
 const output=inlineCritical(input,['/x.css','/theme.js'],p=>assets[p]);
 assert.equal(output,'<head><style data-critical-source="/x.css">\n'+assets['x.css']+'\n</style><script data-critical-source="/theme.js">\n'+assets['theme.js']+'\n</script><link rel="stylesheet" href="keep.css"></head>');
});
test('fails closed for missing, duplicate, unsafe and relative resources',()=>{
 const tag='<link rel="stylesheet" href="/x.css">';
 for(const input of ['',tag+tag])assert.throws(()=>inlineCritical(input,['/x.css'],()=> 'a{}'));
 for(const css of ['a{background:url(../private.png)}','@import "x.css";','</style>',''])assert.throws(()=>inlineCritical(tag,['/x.css'],()=>css));
 assert.throws(()=>inlineCritical('<script src="/theme.js"></script>',['/theme.js'],()=>'</script>'));
});

test('only home and blog index inline critical assets, preserving other page caching',()=>{assert.deepEqual(Object.keys(plans),['index.html','blog/index.html']);});

test('brand split preserves UI symbol and exact brand geometry; rejects invalid references',()=>{const brand='<symbol id="b-a" viewBox="0 0 24 24"><path d="M0 0L20 20"/></symbol>',ui='<symbol id="i-a"><path d="M0 0L3 3"/></symbol>';const html='<svg width="0" height="0" style="position:absolute" aria-hidden="true">'+brand+ui+'</svg><svg><use href="#b-a"/></svg><svg><use href="#i-a"/></svg>';const result=splitBrandSymbols(html);assert.equal(result.count,1);assert.ok(result.svg.includes(brand));assert.ok(result.html.includes(ui));assert.ok(result.html.includes('href="/assets/home-brand-symbols.svg#b-a"'));assert.ok(result.html.includes('href="#i-a"'));assert.throws(()=>splitBrandSymbols(html.replace('#b-a','#b-missing')));assert.throws(()=>splitBrandSymbols(html.replace('M0 0L20 20','M0 0L20 20" fill="url(#bad)')));});
