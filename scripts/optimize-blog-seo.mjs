// Improve generated public metadata without changing editorial ownership or article content.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
const origin = 'https://ankit-parekh.org';
const dry = process.argv[2] === '--check';
const root = dry ? '.' : process.argv[2];
assert.ok(root, 'Usage: node scripts/optimize-blog-seo.mjs --check|<site>');
const read = path => readFileSync(join(root,path),'utf8');
const sitemap = new Set([...read('blog/sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]));
const seen = new Set(), titles = new Set(), descriptions = new Set();
const clean = s => s.replace(/<[^>]*>/g,'').replace(/&(?:amp|quot|apos|lt|gt|#39);/g, e=>({'&amp;':'&','&quot;':'"','&apos;':"'",'&#39;':"'",'&lt;':'<','&gt;':'>'}[e])).replace(/\s+/g,' ').trim();
const escape = s => s.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
function optimize(input, path) {
  let out=input;
  const canonical=out.match(/<link rel="canonical" href="([^"]+)">/)?.[1];
  const expected=origin+'/'+path.replace(/index\.html$/,'');
  assert.equal(canonical,expected,path+': canonical');
  assert.ok(!seen.has(canonical),path+': duplicate canonical');seen.add(canonical);
  const article=path.startsWith('blog/articles/');
  const oldTitle=out.match(/<title>([^<]+)<\/title>/)?.[1];
  const oldDescription=out.match(/<meta name="description" content="([^"]+)">/)?.[1];
  assert.ok(oldTitle&&oldDescription,path+': metadata missing');
  let title=clean(oldTitle), description=clean(oldDescription);
  const script=out.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(script,path+': JSON-LD missing');
  let data=JSON.parse(script[1]);
  const collection=data['@type']==='CollectionPage'?data:data['@graph']?.find(x=>x['@type']==='CollectionPage');
  if(article){
    const post=data['@graph']?.find(x=>x['@type']==='BlogPosting');
    assert.ok(post&&post.headline&&post.datePublished&&post.editor?.['@id']===origin+'/#person',path+': incomplete article metadata');
    assert.equal(post.url,canonical,path+': article URL');
    assert.equal(post.mainEntityOfPage,canonical,path+': article main entity');
    assert.ok(out.includes('<time datetime="'+post.datePublished+'"'),path+': publication date differs');
    assert.ok(out.includes('AI-assisted editorial content'),path+': disclosure missing');
    title=post.headline+' | Ankit Parekh';
    if(description.startsWith('An engineering article in the ')){
      const first=out.match(/<div class="prose">[\s\S]*?<p>([\s\S]*?)<\/p>/)?.[1];
      assert.ok(first,path+': no content for fallback description');
      const words=clean(first).split(' ');let result='';
      for(const word of words){if((result+' '+word).trim().length>160)break;result=(result+' '+word).trim();}
      description=result.replace(/[,;:]$/,'')+(result===clean(first)?'':'…');
    }
    post.description=description;
    // The shared portfolio banner is not an article-specific illustration.
    if(post.image===origin+'/assets/gitbanner.png')delete post.image;
    const breadcrumb=data['@graph'].find(x=>x['@type']==='BreadcrumbList');
    assert.ok(breadcrumb,path+': missing breadcrumbs');
    if(breadcrumb.itemListElement[0]?.item!==origin+'/')breadcrumb.itemListElement.unshift({'@type':'ListItem',name:'Portfolio',item:origin+'/'});
    breadcrumb.itemListElement.forEach((item,i)=>{item.position=i+1;if(item.item===origin+'/blog/')item.name='Engineering Insights';});
    if(post.isPartOf?.['@type']==='Blog')post.isPartOf.isPartOf={'@id':origin+'/#website'};
  } else {
    assert.equal(collection?.url,canonical,path+': collection URL');
    if(path==='blog/index.html'){
      title='Engineering Insights | AI & Software Engineering | Ankit Parekh';
      description='AI engineering, system architecture and technical articles by Ankit Parekh, covering agents, RAG, frontend systems, harnesses and forward deployed engineering.';
      collection.name='Engineering Insights';
    }
    const page=path.match(/^blog\/page\/(\d+)\/index\.html$/);
    if(page){title='Engineering Blog — Page '+page[1]+' | Ankit Parekh';description='Browse page '+page[1]+' of Engineering Insights: articles on AI engineering, architecture, harnesses, frontend systems and forward deployed engineering.';collection.description=description;}
    collection.description=description;
    collection['@id']=canonical+'#webpage';
    collection.isPartOf={'@id':origin+'/blog/#blog'};
    collection.breadcrumb={'@id':canonical+'#breadcrumb'};
    const crumbs=[{name:'Portfolio',item:origin+'/'},{name:'Engineering Insights',item:origin+'/blog/'}];
    if(canonical!==origin+'/blog/')crumbs.push({name:collection.name,item:canonical});
    const {'@context':context,...node}=collection;
    data={'@context':context||'https://schema.org','@graph':[node,{'@type':'Blog','@id':origin+'/blog/#blog',name:'Engineering Insights',url:origin+'/blog/',isPartOf:{'@id':origin+'/#website'},publisher:{'@id':origin+'/#person'}},{'@type':'BreadcrumbList','@id':canonical+'#breadcrumb',itemListElement:crumbs.map((crumb,i)=>({'@type':'ListItem',position:i+1,...crumb}))}]};
  }
  assert.ok(!titles.has(title),path+': duplicate title');titles.add(title);
  assert.ok(!descriptions.has(description),path+': duplicate description');descriptions.add(description);
  assert.ok(description.length>=35,path+': insufficient description');
  out=out.replace(/<title>[^<]+<\/title>/,()=>'<title>'+escape(title)+'</title>');
  for(const [key,value] of [['name="description"',description],['property="og:description"',description],['name="twitter:description"',description],['property="og:site_name"','Ankit Parekh']]){
    const re=new RegExp('<meta '+key+' content="[^"]*">');
    assert.ok(re.test(out),path+': missing '+key);out=out.replace(re,()=>'<meta '+key+' content="'+escape(value)+'">');
  }
  if(path==='blog/index.html'){
    for(const key of ['property="og:title"','name="twitter:title"']){
      out=out.replace(new RegExp('<meta '+key+' content="[^"]*">'),()=>'<meta '+key+' content="'+escape(title)+'">');
    }
  }
  out=out.replace(script[0],()=>'<script type="application/ld+json">'+JSON.stringify(data).replace(/</g,'\\u003c')+'</script>');
  const icon='<link rel="icon" type="image/png" sizes="192x192" href="/favicons/android-chrome-192x192.png">';
  if(!out.includes(icon))out=out.replace('</head>',icon+'</head>');
  const projects='<a href="/open-source-projects/">Open Source Projects</a>';
  out=out.replace('<a href="/open-source-projects/">Projects</a>',projects);
  if(!out.includes(projects))out=out.replace('<nav aria-label="Primary"><a href="/">Portfolio</a>',()=>'<nav aria-label="Primary"><a href="/">Portfolio</a>'+projects);
  out=out.replace(/(<a href="\/blog\/"(?: aria-current="page")?>)Blog<\/a>/g,'$1Engineering Insights</a>');
  out=out.replace('<nav aria-label="Footer"><a href="/blog/">All articles</a>','<nav aria-label="Footer">'+projects+'<a href="/blog/">Engineering Insights</a>');
  assert.ok(out.includes(projects),path+': portfolio projects link missing');
  assert.ok(out.match(/<nav aria-label="Primary">[\s\S]*?<a href="\/blog\/"(?: aria-current="page")?>Engineering Insights<\/a>/),path+': journal navigation missing');
  assert.ok(out.includes('<meta property="og:url" content="'+canonical+'">'),path+': social canonical mismatch');
  assert.ok(out.includes('index,follow'),path+': unexpectedly not indexable');
  for(const match of out.matchAll(/(?:href|src)="(\/blog\/[^"#?]*)"/g)){
    const rel=match[1].slice(1);assert.ok(existsSync(join(root,rel.endsWith('/')?rel+'index.html':rel)),path+': missing internal destination '+match[1]);
  }
  if(!/^blog\/page\//.test(path))assert.ok(sitemap.has(canonical),path+': missing sitemap entry');
  return out;
}
function visit(path){
  for(const entry of readdirSync(join(root,path),{withFileTypes:true})){
    const child=path+'/'+entry.name;
    if(entry.isDirectory())visit(child);
    else if(entry.isFile()&&entry.name==='index.html'){
      const out=optimize(read(child),child);
      if(!dry)writeFileSync(join(root,child),out);
    }
  }
}
visit('blog');
for(const url of sitemap)assert.ok(seen.has(url),'Sitemap references non-existent page: '+url);
console.log('PASS SEO metadata, structured data, internal blog links and sitemap for '+seen.size+' blog pages'+(dry?' (dry run)':''));
