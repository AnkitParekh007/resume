import test from 'node:test';import assert from 'node:assert/strict';import {inlineCritical,plans} from './stage-critical-assets.mjs';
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
