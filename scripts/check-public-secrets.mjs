// High-confidence credential patterns in allowlisted public text. No values are logged.
// A pass is not a comprehensive secret audit; binary artifacts are reviewed separately.
import {readdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
const rules=[
 ['private-key',/-----BEGIN (?:RSA |EC |DSA |OPENSSH |ENCRYPTED )?PRIVATE KEY-----/],
 ['github-token',/\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{70,})\b/],
 ['anthropic-key',/\bsk-ant-api\d{2}-[A-Za-z0-9_-]{80,}\b/],
 ['openai-project-key',/\bsk-proj-[A-Za-z0-9_-]{80,}\b/],
 ['aws-access-key-id',/\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/],
 ['slack-token',/\bxox[baprs]-[A-Za-z0-9-]{25,}\b/]
];
export function findings(text){return rules.filter(([,pattern])=>pattern.test(text)).map(([name])=>name);}
export function scan(root){
 const hits=[];
 function walk(dir){
  for(const entry of readdirSync(join(root,dir),{withFileTypes:true})){
   const path=dir?dir+'/'+entry.name:entry.name;
   if(entry.isSymbolicLink()){hits.push({path,rule:'unexpected-symlink'});continue;}
   if(entry.isDirectory())walk(path);
   else if(entry.isFile()&&/\.(?:html|m?js|css|json|xml|svg|txt|md|webmanifest)$/i.test(path)){
    for(const rule of findings(readFileSync(join(root,path),'utf8')))hits.push({path,rule});
   }
  }
 }
 walk('');return hits;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const hits=scan(process.argv[2]||'_site');
 for(const hit of hits)console.error('PUBLIC ARTIFACT REVIEW',hit.path,hit.rule);
 if(hits.length)process.exitCode=1;else console.log('PASS limited high-confidence public text credential scan (not a comprehensive audit)');
}
