import test from 'node:test';import assert from 'node:assert/strict';import {findings,scan} from './check-public-secrets.mjs';import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';import {join} from 'node:path';import {tmpdir} from 'node:os';
test('recognizes representative synthetic credential shapes without printing values',()=>{
 assert.deepEqual(findings('ghp_'+'a'.repeat(36)),['github-token']);
 assert.deepEqual(findings('-----BEGIN '+'PRIVATE KEY-----'),['private-key']);
 assert.deepEqual(findings('sk-proj-'+'a'.repeat(85)),['openai-project-key']);
 assert.deepEqual(findings('G-TEST1234 public analytics ID; use $API_KEY'),[]);
 const root=mkdtempSync(join(tmpdir(),'public-secret-fixtures-'));
 try{writeFileSync(join(root,'sample.html'),'ghp_'+'a'.repeat(36));assert.deepEqual(scan(root),[{path:'sample.html',rule:'github-token'}]);}
 finally{rmSync(root,{recursive:true,force:true});}
});
