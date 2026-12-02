(()=>{
  const select=document.querySelector("#theme");
  if(select){select.value=document.documentElement.dataset.theme||"system";select.addEventListener("change",()=>{const t=select.value;if(t==="system")delete document.documentElement.dataset.theme;else document.documentElement.dataset.theme=t;try{if(t==="system")localStorage.removeItem("theme");else localStorage.setItem("theme",t)}catch{}})}
  const article=document.querySelector(".article"),progress=document.querySelector(".reading-progress");
  if(article&&progress){progress.hidden=false;const headings=Array.from(article.querySelectorAll(".prose h2[id],.prose h3[id]"));const links=Array.from(document.querySelectorAll(".toc a"));let scheduled=false;
    const update=()=>{scheduled=false;const r=article.getBoundingClientRect();const distance=Math.max(1,r.height-window.innerHeight+100);const value=Math.min(1,Math.max(0,(100-r.top)/distance));progress.style.transform="scaleX("+value+")";let active="";for(const h of headings){if(h.getBoundingClientRect().top<=140)active=h.id;else break}for(const a of links){if(a.hash==="#"+active)a.setAttribute("aria-current","location");else a.removeAttribute("aria-current")}};
    const schedule=()=>{if(!scheduled){scheduled=true;requestAnimationFrame(update)}};window.addEventListener("scroll",schedule,{passive:true});window.addEventListener("resize",schedule,{passive:true});update();
  }
  const share=document.querySelector(".share-button"),status=document.querySelector("#share-status");
  if(share&&navigator.clipboard?.writeText){share.hidden=false;share.addEventListener("click",async()=>{try{const canonical=document.querySelector('link[rel="canonical"]').href;await navigator.clipboard.writeText(canonical);share.textContent="Link copied";status.textContent="Article link copied";setTimeout(()=>{share.textContent="Copy article link"},1800)}catch{status.textContent="Unable to copy; use the address bar.";share.textContent="Copy unavailable"}})}
  for(const button of document.querySelectorAll(".copy-code")){
    if(!navigator.clipboard?.writeText)continue;
    button.hidden=false;
    button.addEventListener("click",async()=>{
      try{await navigator.clipboard.writeText(button.closest("figure").querySelector("code").textContent);button.textContent="Copied";}
      catch{button.textContent="Copy unavailable";}
      setTimeout(()=>{button.textContent="Copy code"},1800);
    });
  }
  const search=document.querySelector("#search");if(!search)return;
  fetch("/blog/pagefind/pagefind-entry.json",{method:"GET"}).then(r=>{if(!r.ok)throw Error("Search unavailable");return r.json()}).then(()=>{const css=document.createElement("link");css.rel="stylesheet";css.href="/blog/pagefind/pagefind-ui.css";document.head.append(css);const js=document.createElement("script");js.src="/blog/pagefind/pagefind-ui.js";js.onload=()=>{if(window.PagefindUI){search.hidden=false;new window.PagefindUI({element:"#pagefind-search",baseUrl:"/",showImages:false,showSubResults:true,translations:{placeholder:"Search AI, RAG, TypeScript, architecture…"}});const field=document.querySelector("#pagefind-search input");if(field)field.setAttribute("aria-label","Search engineering articles")}};document.head.append(js)}).catch(()=>{});
})();
