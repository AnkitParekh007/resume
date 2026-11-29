import test from 'node:test';
import assert from 'node:assert/strict';
import {compare} from './compare-discoverability.mjs';
const obs=(id,status)=>({id,query:'portfolio test '+id,provider:'synthetic fixture',status,evidence:'synthetic fixture only',...(status==='found'?{resultUrl:'https://ankit-parekh.org/'}:{})});
const audit=(day,observations)=>({schema:1,observedAt:'2026-11-'+day+'T08:00:00Z',observations});
test('only comparable observations imply appearance or disappearance',()=>{
 const result=compare(audit('28',[obs('a','not-found'),obs('b','found'),obs('c','unavailable'),obs('d','found')]),audit('29',[obs('a','found'),obs('b','not-found'),obs('c','found'),obs('e','found')]));
 assert.deepEqual(result.changes.map(x=>x.change),['new-appearance','lost-appearance','not-comparable','new-query','query-not-tested']);
});
test('fails closed on invalid inputs, missing evidence and query drift',()=>{
 const a=audit('28',[obs('a','found')]);
 assert.throws(()=>compare(a,a));
 assert.throws(()=>compare(a,audit('29',[obs('a','found'),obs('a','found')])));
 assert.throws(()=>compare(a,audit('29',[{...obs('a','found'),resultUrl:'https://other.example/'}])));
 assert.throws(()=>compare(a,audit('29',[{...obs('a','not-found'),evidence:''}])));
 assert.throws(()=>compare(a,audit('29',[{...obs('a','not-found'),query:'changed'}])));
});

test('rejects noncanonical destinations and duplicated query/provider observations',()=>{const a=audit('28',[obs('a','found')]);for(const resultUrl of ['https://ankit-parekh.org/?q=private','https://ankit-parekh.org/#x','https://ankit-parekh.org:444/','https://ANKIT-PAREKH.ORG/','https://ankit-parekh.org'])assert.throws(()=>compare(a,audit('29',[{...obs('a','found'),resultUrl}])));assert.throws(()=>compare(a,audit('29',[obs('a','found'),{...obs('a','found'),id:'b'}])));});
