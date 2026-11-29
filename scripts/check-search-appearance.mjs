// Verify the actual normalized static search appearance and sitelink destinations.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
const root=process.argv[2]||'.';
const origin='https://ankit-parekh.org';
const read=p=>readFileSync(join(root,p),'utf8');
const names=[['/open-source-projects/','Open Source Projects'],['/blog/','Blog']];
const pages=[['index.html','/', 'Ankit Parekh | Frontend Architect &amp; Forward Deployed Engineer'],['open-source-projects/index.html','/open-source-projects/','Open Source Projects | Ankit Parekh'],['blog/index.html','/blog/','Engineering Insights | AI &amp; Software Engineering | Ankit Parekh']];
const ld=html=>JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'];
for(const [file,url,title] of pages){
  const html=read(file);
  assert.ok(html.includes('<title>'+title+'</title>'),file+': title');
  assert.ok(html.includes('<link rel="canonical" href="'+origin+url+'">'),file+': canonical');
  assert.ok(html.includes('<meta property="og:site_name" content="Ankit Parekh">'),file+': site name');
  assert.ok(html.includes('sizes="192x192"'),file+': favicon');
  assert.ok(read('sitemap.xml').includes('<loc>'+origin+url+'</loc>'),file+': missing sitemap');
  const graph=ld(html);
  if(url==='/'){
    const site=graph.filter(x=>x['@type']==='WebSite');
    assert.equal(site.length,1);assert.equal(site[0].name,'Ankit Parekh');assert.equal(site[0].url,origin+'/');
    assert.ok(graph.some(x=>x['@type']==='Person'&&x['@id']===origin+'/#person'));
    const content=html.slice(html.indexOf('<main id="top">'),html.indexOf('</main>',html.indexOf('<main id="top">')));
    for(const [href,name] of names)assert.ok(content.includes('<a href="'+href+'">'+name+'</a>'),file+': contextual link '+name);
  } else {
    const crumbs=graph.find(x=>x['@type']==='BreadcrumbList').itemListElement;
    assert.equal(crumbs[0].item,origin+'/');assert.equal(crumbs.at(-1).item,origin+url);assert.equal(crumbs.at(-1).name,url==='/blog/'?'Engineering Insights':names.find(x=>x[0]===url)[1]);
  }
  assert.equal((html.match(/<h1\b/g)||[]).length,1,file+': H1');
}
function visit(path){
  for(const e of readdirSync(join(root,path),{withFileTypes:true})){
    const file=path+'/'+e.name;
    if(e.isDirectory())visit(file);
    else if(e.name==='index.html'){
      const html=read(file), primary=html.match(/<nav aria-label="Primary">([\s\S]*?)<\/nav>/)?.[1],footer=html.match(/<nav aria-label="Footer">([\s\S]*?)<\/nav>/)?.[1];
      for(const [href,name] of names){
        const anchor=new RegExp('<a href="'+href+'"(?: aria-current="page")?>'+name+'<\\/a>');
        assert.match(primary||'',anchor,file+': primary '+name);
        assert.match(footer||'',anchor,file+': footer '+name);
      }
      const crumbs=ld(html).find(x=>x['@type']==='BreadcrumbList').itemListElement;
      assert.equal(crumbs[0].item,origin+'/');assert.equal(crumbs[1].name,'Engineering Insights');
      assert.deepEqual(crumbs.map(x=>x.position),crumbs.map((_,i)=>i+1));
    }
  }
}
visit('blog');
console.log('PASS preferred site name, exact titles, canonical routes, contextual links, blog navigation and breadcrumb hierarchy');
