/* Adapted from Ops Universe ThemeToggle.tsx and useTheme.tsx.
   Shared by the portfolio, projects and the staged engineering blog. */
(() => {
  'use strict';
  const root = document.documentElement;
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  const MODE_KEY = 'theme', PALETTE_KEY = 'portfolio.palette';
  const modes = [
    {id:'light',label:'Light',icon:'sun'},
    {id:'dark',label:'Dark',icon:'moon'},
    {id:'system',label:'Auto',icon:'monitor'}
  ];
  const palettes = [
    {id:'aurora',name:'Aurora',note:'Lavender, indigo and iridescent glow',swatch:['#7454F0','#F496D6','#6EC8FF']},
    {id:'graphite',name:'Graphite',note:'Monochrome line-art',swatch:['#111113','#8C8C96','#E4E4E7']},
    {id:'forest',name:'Forest',note:'Earthy green and mint accents',swatch:['#365C2C','#D5ED91','#7DE2D3']}
  ];
  const icons = {
    sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42m0-14.14-1.42 1.42m-11.3 11.3-1.42 1.42"/>',
    moon:'<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
    monitor:'<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8m-4-4v4"/>',
    check:'<path d="m5 12 4 4L19 6"/>'
  };
  const svg = name => '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+icons[name]+'</svg>';
  const gradient = p => 'conic-gradient('+p.swatch.concat(p.swatch[0]).join(',')+')';
  let preference = 'system', palette = 'aurora';
  let syncControls = () => {};
  function restore() {
    try {
      const mode = localStorage.getItem(MODE_KEY);
      const pal = localStorage.getItem(PALETTE_KEY);
      preference = modes.some(m=>m.id===mode) ? mode : 'system';
      palette = palettes.some(p=>p.id===pal) ? pal : 'aurora';
    } catch { /* retain the session preference when storage is unavailable */ }
  }
  function persist(key,value) {
    try { localStorage.setItem(key,value); } catch {}
  }
  function apply() {
    const resolved = preference === 'system' ? (media.matches ? 'dark' : 'light') : preference;
    root.dataset.theme = resolved;
    root.dataset.palette = palette;
    root.dataset.themePreference = preference;
    root.style.colorScheme = resolved;
    syncControls();
  }
  restore();
  apply(); // before the first paint; retain the existing theme storage key
  media.addEventListener('change',apply);
  window.addEventListener('storage',event=>{
    if(event.key===MODE_KEY || event.key===PALETTE_KEY || event.key===null){restore();apply();}
  });
  window.addEventListener('pageshow',()=>{restore();apply();});


  // Orbit Glass is decorative enhancement only: existing links, dropdowns,
  // mobile navigation and theme behavior keep their original event handlers.
  function initOrbit(button) {
    const header=button.closest('header.top, header.project-header');
    if(!header || header.classList.contains('orbit-ready')) return;
    const nav=header.querySelector('nav');
    header.classList.add('orbit-ready');
    if(document.querySelector('.article') && header.querySelector('.reading-progress')) {
      header.classList.add('orbit-article'); // retain article-specific progress from blog UI
    }
    let frame=0;
    const update=()=>{
      frame=0;
      const y=Math.max(0,window.scrollY);
      const max=Math.max(1,root.scrollHeight-window.innerHeight);
      header.classList.toggle('orbit-scrolled',y>24);
      header.style.setProperty('--orbit-progress',String(Math.min(1,y/max)));
    };
    const schedule=()=>{if(!frame) frame=window.requestAnimationFrame(update);};
    window.addEventListener('scroll',schedule,{passive:true});
    window.addEventListener('resize',schedule,{passive:true});
    update();
    if(!nav) return;
    nav.classList.add('orbit-nav');
    const candidate=el=>{
      const link=el instanceof Element ? el.closest('a') : null;
      return link && link.parentElement===nav && !link.classList.contains('ask-nav') ? link : null;
    };
    let active=null;
    const clear=()=>{active=null;nav.style.setProperty('--orbit-opacity','0');};
    const place=link=>{
      if(!link || !link.getClientRects().length){clear();return;}
      active=link;
      const a=link.getBoundingClientRect(),b=nav.getBoundingClientRect();
      nav.style.setProperty('--orbit-x',(a.left-b.left)+'px');
      nav.style.setProperty('--orbit-y',(a.top-b.top)+'px');
      nav.style.setProperty('--orbit-w',a.width+'px');
      nav.style.setProperty('--orbit-h',a.height+'px');
      nav.style.setProperty('--orbit-opacity','1');
    };
    nav.addEventListener('pointerover',event=>{
      if(event.pointerType!=='touch') {
        const link=candidate(event.target);
        if(link) place(link); else clear();
      }
    });
    nav.addEventListener('pointerleave',()=>{const link=candidate(document.activeElement);if(link)place(link);else clear();});
    nav.addEventListener('focusin',event=>{const link=candidate(event.target);if(link)place(link);else clear();});
    nav.addEventListener('focusout',event=>{const link=candidate(event.relatedTarget);if(link)place(link);else clear();});
    window.addEventListener('resize',()=>{if(active)place(active);},{passive:true});
  }

  function init() {
    const button = document.querySelector('[data-site-theme]');
    if(!button) return;
    initOrbit(button);
    const dot = document.createElement('span');
    dot.className='theme-picker-dot';
    dot.setAttribute('aria-hidden','true');
    button.append(dot);
    button.setAttribute('aria-expanded','false');
    button.setAttribute('aria-controls','portfolio-theme-picker');
    button.setAttribute('aria-haspopup','dialog');
    const panel = document.createElement('div');
    panel.id='portfolio-theme-picker';
    panel.className='theme-picker-panel';
    panel.setAttribute('role','dialog');
    panel.setAttribute('aria-label','Theme settings');
    panel.hidden=true;
    panel.innerHTML=
      '<fieldset class="theme-picker-field"><legend>Mode</legend><div class="theme-picker-modes">'+
      modes.map(m=>'<label class="theme-picker-mode"><input type="radio" name="portfolio-mode" value="'+m.id+'"><span>'+svg(m.icon)+m.label+'</span></label>').join('')+
      '</div></fieldset><fieldset class="theme-picker-field"><legend>Palette</legend><div class="theme-picker-palettes">'+
      palettes.map(p=>'<label class="theme-picker-palette"><input type="radio" name="portfolio-palette" value="'+p.id+'"><span class="theme-picker-choice"><span class="theme-picker-swatch" aria-hidden="true" style="background:'+gradient(p)+'"></span><span class="theme-picker-copy"><strong>'+p.name+'</strong><small>'+p.note+'</small></span><span class="theme-picker-check">'+svg('check')+'</span></span></label>').join('')+
      '</div></fieldset>';
    const topLayer=typeof panel.showPopover==='function';
    if(topLayer) panel.setAttribute('popover','manual');
    document.body.append(panel);
    let open=false;
    const position=()=>{
      if(!open)return;
      const r=button.getBoundingClientRect();
      const width=panel.offsetWidth;
      const left=Math.max(12,Math.min(r.right-width,window.innerWidth-width-12));
      const below=Math.max(0,window.innerHeight-r.bottom-20);
      const above=Math.max(0,r.top-20);
      const upward=below<260&&above>below;
      panel.style.left=left+'px';
      panel.style.maxHeight=Math.max(80,upward?above:below)+'px';
      panel.style.top=upward?Math.max(12,r.top-panel.offsetHeight-8)+'px':(r.bottom+8)+'px';
    };
    function close(focus=false){
      if(!open)return;
      open=false;
      if(topLayer)panel.hidePopover();
      panel.hidden=true;
      button.setAttribute('aria-expanded','false');
      if(focus)button.focus();
    }
    function show(){
      open=true;
      panel.hidden=false;
      if(topLayer)panel.showPopover();
      button.setAttribute('aria-expanded','true');
      position();
      panel.querySelector('input[name="portfolio-mode"]:checked')?.focus({preventScroll:true});
    }
    syncControls=()=>{
      const dark=root.dataset.theme==='dark';
      button.querySelector('[data-theme-icon="sun"]').hidden=dark;
      button.querySelector('[data-theme-icon="moon"]').hidden=!dark;
      const current=palettes.find(p=>p.id===palette);
      dot.style.background=gradient(current);
      const label='Theme settings ('+current.name+', '+(preference==='system'?'Auto':preference==='dark'?'Dark':'Light')+')';
      button.setAttribute('aria-label',label);
      button.title=label;
      for(const input of panel.querySelectorAll('input'))input.checked=input.value===(input.name==='portfolio-mode'?preference:palette);
      position();
    };
    button.addEventListener('click',()=>open?close(true):show());
    panel.addEventListener('change',event=>{
      const input=event.target;
      if(!input.checked)return;
      if(input.name==='portfolio-mode'&&modes.some(m=>m.id===input.value)){
        preference=input.value;persist(MODE_KEY,preference);
      }else if(input.name==='portfolio-palette'&&palettes.some(p=>p.id===input.value)){
        palette=input.value;persist(PALETTE_KEY,palette);
      }else return;
      apply();
    });
    document.addEventListener('pointerdown',event=>{
      if(open&&!panel.contains(event.target)&&!button.contains(event.target))close();
    });
    document.addEventListener('keydown',event=>{
      if(open&&event.key==='Escape'){event.preventDefault();close(true);}
      // Portal is non-modal; leaving its last/first tab stop returns to the trigger.
      if(open&&event.key==='Tab'&&panel.contains(document.activeElement)){
        const checked=[...panel.querySelectorAll('input:checked')];
        if((event.shiftKey&&document.activeElement===checked[0])||(!event.shiftKey&&document.activeElement===checked[checked.length-1])){
          event.preventDefault();close(true);
        }
      }
    });
    window.addEventListener('resize',position);
    window.addEventListener('scroll',position,{passive:true});
    apply();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});
  else init();
})();
