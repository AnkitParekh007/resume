// Same static build for PR verification, synthetic tests and production.
import {cpSync,existsSync,lstatSync,mkdirSync,readdirSync,realpathSync} from 'node:fs';
import {join,resolve,relative} from 'node:path';
import {spawnSync} from 'node:child_process';
import {TOP_FILES,PUBLIC_DIRS,isPublicFile} from './public-files.mjs';
import assert from 'node:assert/strict';
const source=resolve('.'),output=resolve(process.argv[2]||'_site');
assert.ok(output!==source&&!source.startsWith(output+'/'),'Unsafe staging destination');
assert.ok(!PUBLIC_DIRS.some(d=>output===join(source,d)||output.startsWith(join(source,d)+'/')),'Destination inside a public source directory');
assert.ok(!existsSync(output)||(!lstatSync(output).isSymbolicLink()&&lstatSync(output).isDirectory()&&readdirSync(output).length===0),'Stage must be an empty directory');
mkdirSync(output,{recursive:true});
assert.equal(realpathSync(output),output,'Unexpected symlink in staging path');
function copy(path){
 const input=join(source,path),stat=lstatSync(input);
 assert.ok(!stat.isSymbolicLink(),'Unexpected symlink: '+path);
 if(stat.isDirectory()){
  mkdirSync(join(output,path),{recursive:true});
  for(const name of readdirSync(input).sort())copy(path+'/'+name);
 }else{
  assert.ok(stat.isFile()&&isPublicFile(path),'Unexpected public source file: '+path);
  cpSync(input,join(output,path),{errorOnExist:true,force:false});
 }
}
for(const path of [...TOP_FILES,...PUBLIC_DIRS])copy(path);
for(const script of ['apply-blog-chrome.mjs','optimize-blog-seo.mjs','check-search-appearance.mjs','stage-analytics.mjs','stage-critical-assets.mjs','check-excellence-release.mjs','check-public-secrets.mjs']){
 const result=spawnSync(process.execPath,['scripts/'+script,output],{stdio:'inherit'});
 if(result.status!==0||result.error)throw Error('Staging gate failed: '+script);
}
console.log('PASS shared public release staging');
