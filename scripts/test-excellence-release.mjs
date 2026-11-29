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
 for(const r of routes)put(r+'index.html','<link rel="canonical" href="https://ankit-parekh.org/'+r+'">');
 put('sitemap.xml',routes.map(r=>'<loc>https://ankit-parekh.org/'+r+'</loc>').join(''));
 for(const p of ['privacy.html','robots.txt','CNAME','.nojekyll','AnkitParekh_Resume.pdf','AnkitParekh_Resume.docx','blog/feed.xml','blog/sitemap.xml'])put(p,'fixture');
 assert.deepEqual(verify(root),[]);
 rmSync(join(root,'lab/index.html'));put('visitor-reports/private.json','fixture');
 assert.ok(verify(root).some(x=>x.includes('Missing lab/index.html')));
 assert.ok(verify(root).some(x=>x.includes('Nonpublic artifact visitor-reports')));
 }finally{rmSync(root,{recursive:true,force:true})}
});
