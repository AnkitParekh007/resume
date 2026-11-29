import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {verify,routes} from './check-excellence-release.mjs';
test('combined artifact checks all routes and rejects missing or nonpublic files',()=>{
 const root=mkdtempSync(join(tmpdir(),'portfolio-release-'));
 try{
 const put=(p,v)=>{mkdirSync(dirname(join(root,p)),{recursive:true});writeFileSync(join(root,p),v)};
 for(const r of routes)put(r.file,'<html><head><link rel="canonical" href="https://ankit-parekh.org'+r.path+'"></head></html>');
 put('sitemap.xml','<urlset>'+routes.filter(r=>r.index).map(r=>'<url><loc>https://ankit-parekh.org'+r.path+'</loc></url>').join('')+'</urlset>');
 for(const p of ['robots.txt','CNAME','.nojekyll','AnkitParekh_Resume.pdf','AnkitParekh_Resume.docx','blog/feed.xml'])put(p,'fixture');
 put('blog/sitemap.xml','<urlset/>');
 assert.deepEqual(verify(root,{strictInventory:false}),[]);
 put('assets/private-export.json','fixture');assert.ok(verify(root,{strictInventory:false}).some(x=>x.includes('Unapproved public file assets/private-export.json')));rmSync(join(root,'assets/private-export.json'));
 assert.ok(verify(root).some(x=>x.includes('Missing assets/gitbanner.png')));
 const expected='https://ankit-parekh.org/lab/';
 for(const bad of ['', '<link rel="canonical" href="'+expected+'"><link rel="canonical" href="'+expected+'">',...['https://other.example/lab/',expected+'?x=1',expected+'#x',expected.slice(0,-1),'not a URL'].map(u=>'<link rel="canonical" href="'+u+'">')]){
  put('lab/index.html','<html><head><meta property="og:url" content="'+expected+'">'+bad+'</head></html>');
  assert.ok(verify(root,{strictInventory:false}).some(x=>x.includes('Canonical mismatch: lab/index.html')),bad);
 }
 put('lab/index.html','<html><head><link href="'+expected+'" rel="alternate canonical"></head></html>');assert.deepEqual(verify(root,{strictInventory:false}),[]);
 rmSync(join(root,'lab/index.html'));put('visitor-reports/private.json','fixture');
 assert.ok(verify(root,{strictInventory:false}).some(x=>x.includes('Missing or invalid lab/index.html')));
 assert.ok(verify(root,{strictInventory:false}).some(x=>x.includes('Nonpublic artifact visitor-reports')));
 }finally{rmSync(root,{recursive:true,force:true})}
});
