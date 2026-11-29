import test from 'node:test';
import assert from 'node:assert/strict';
import { readJson } from '../src/request-body.js';

const enc = new TextEncoder();
const request = (chunks, headers = {}, signal) => new Request('https://example.test/', {
  method:'POST', headers, signal, duplex:'half',
  body:new ReadableStream({start(c){for(const chunk of chunks)c.enqueue(chunk);c.close();}})
});
const status = expected => error => error.status === expected;
test('exact byte boundary and split UTF-8 decode', async () => {
  const data = enc.encode(JSON.stringify({x:'é🌱'}));
  const chunks = Array.from(data, b => Uint8Array.of(b));
  assert.deepEqual(await readJson(request(chunks), data.length), {x:'é🌱'});
  await assert.rejects(readJson(request(chunks),data.length-1),status(413));
});
test('actual bytes override missing, invalid or understated length', async () => {
  for(const headers of [{},{'Content-Length':'1'},{'Content-Length':'invalid'}]){
    await assert.rejects(readJson(request([enc.encode('"abcdef"')],headers),4),status(413));
  }
  await assert.rejects(readJson(request([enc.encode('{}')],{'Content-Length':'99'}),4),status(413));
  assert.deepEqual(await readJson(request([enc.encode('{}')],{'Content-Length':'invalid'}),4),{});
});
test('malformed, invalid UTF-8 and empty JSON are 400', async () => {
  for(const bytes of [enc.encode(''),enc.encode('{'),Uint8Array.of(0x22,0xff,0x22)]){
    await assert.rejects(readJson(request([bytes])),status(400));
  }
});
test('oversize and abort cancel the producer without consuming remaining data', async () => {
  let cancelled=false;
  const req=new Request('https://example.test/',{method:'POST',duplex:'half',body:new ReadableStream({
    pull(c){c.enqueue(enc.encode('xxxxxxxx'));},cancel(){cancelled=true;}
  })});
  await assert.rejects(readJson(req,4),status(413));
  assert.equal(cancelled,true);
  const controller=new AbortController();
  let stop=false;
  const pending=new Request('https://example.test/',{method:'POST',duplex:'half',signal:controller.signal,body:new ReadableStream({cancel(){stop=true;}})});
  const result=assert.rejects(readJson(pending),status(400));
  controller.abort();
  await result;
  assert.equal(stop,true);
});
