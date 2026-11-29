import {readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
const dir=process.argv[2]||'visitor-reports';
console.log('## Synthetic portfolio intelligence — not real traffic');
console.log('| Page | Performance | Accessibility | Best practices | SEO | LCP lab | CLS lab |');
console.log('|---|---:|---:|---:|---:|---:|---:|');
for(const name of readdirSync(dir).filter(x=>/^lighthouse-.*\.json$/.test(x))){
 const r=JSON.parse(readFileSync(join(dir,name),'utf8'));const c=r.categories||{},a=r.audits||{};
 const score=k=>Number.isFinite(c[k]?.score)?Math.round(c[k].score*100):'n/a';
 console.log('| '+name.replace(/^lighthouse-|\.json$/g,'')+' | '+['performance','accessibility','best-practices','seo'].map(score).join(' | ')+' | '+(a['largest-contentful-paint']?.displayValue||'n/a')+' | '+(a['cumulative-layout-shift']?.displayValue||'n/a')+' |');
}
console.log('\nLocal mobile lab scores; external services, real user performance and production network latency are not represented.');
