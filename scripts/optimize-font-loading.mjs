// Preserve the custom font family and fallback. The font stylesheet must not
// block initial layout; optional display avoids late replacement and CLS.
export function optimizeFontLink(html){
 const pattern=/<link rel="stylesheet" href="(https:\/\/fonts\.googleapis\.com\/css2\?[^"<>]+)">/g;
 let count=0;
 const result=html.replace(pattern,(tag,url,offset,source)=>{
  // The same helper may be called on already optimized staged output.
  if(source.slice(0,offset).lastIndexOf('<noscript>')>source.slice(0,offset).lastIndexOf('</noscript>'))return tag;
  if(!/display=(?:swap|optional)(?=&|$)/.test(url))throw Error('Unexpected Google font display parameter');
  const href=url.replace(/display=(?:swap|optional)(?=&|$)/,'display=optional');
  count++;
  return '<link rel="stylesheet" media="print" onload="this.media=\'all\'" href="'+href+'"><noscript><link rel="stylesheet" href="'+href+'"></noscript>';
 });
 if(count>1)throw Error('Multiple critical font stylesheets');
 return result;
}
export function fixArticleLinkNames(html){
 // The generated link's visible label is "Read article". Retain the title
 // in its accessible name and ensure that the visible phrase is included.
 return html.replace(/(<a class="read"[^>]* aria-label=")Read (?!article: )([^"]+)(")/g,(_,a,title,b)=>a+'Read article: '+title+b);
}
