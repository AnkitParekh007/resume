// Public routes: no visitor input or provider configuration belongs in this file.
import {readdirSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
export const ORIGIN='https://ankit-parekh.org';
export const routes=Object.freeze([
 {id:'home',path:'/',file:'index.html',index:true,ga:true,record:false},
 {id:'projects',path:'/open-source-projects/',file:'open-source-projects/index.html',index:true,ga:true,record:true},
 {id:'blog',path:'/blog/',file:'blog/index.html',index:true,ga:true,record:false},
 {id:'recruiter',path:'/recruiter/',file:'recruiter/index.html',index:true,ga:true,record:false},
 {id:'case-studies',path:'/case-studies/',file:'case-studies/index.html',index:true,ga:true,record:false},
 {id:'lab',path:'/lab/',file:'lab/index.html',index:true,ga:true,record:false},
 {id:'recognition',path:'/recognition/',file:'recognition/index.html',index:true,ga:true,record:false},
 {id:'privacy',path:'/privacy.html',file:'privacy.html',index:false,ga:false,record:false}
].map(Object.freeze));
export function publicRoutes(root){
 const out=[...routes];
 function walk(dir){
  for(const entry of readdirSync(join(root,dir),{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))){
   const file=dir+'/'+entry.name;
   if(entry.isDirectory())walk(file);
   else if(entry.isFile()&&entry.name==='index.html'&&file!=='blog/index.html'){
    const path='/'+file.slice(0,-'index.html'.length);
    out.push({id:path.slice(1,-1).replaceAll('/','--'),path,file,index:!path.startsWith('/blog/page/'),ga:true,record:path.startsWith('/blog/articles/')});
   }
  }
 }
 walk('blog');
 return out;
}
export function representativeRoutes(root){
 const all=publicRoutes(root);
 return [...routes,...['/blog/articles/','/blog/categories/','/blog/category/'].map(prefix=>all.find(r=>r.path.startsWith(prefix))).filter(Boolean)];
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){for(const r of representativeRoutes(process.argv[2]||'_site'))console.log(r.id+'\t'+r.path);}
