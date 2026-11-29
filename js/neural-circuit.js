/* Hybrid Neural Circuit: original SVG motion, based on the approved local design study.
   No external requests, scroll hijacking, layout mutation or agent API integration. */
(() => {
  'use strict';
  const canvas = document.getElementById('resume-view');
  const layer = document.getElementById('neural-circuit');
  const svg = layer?.querySelector('svg');
  if (!canvas || !svg || !window.requestAnimationFrame) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const hoverMedia = matchMedia('(min-width: 1280px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
  const modules = [
    ['.hero','INTENT'], ['#focus','UI'], ['#approach','CONTEXT'],
    ['#work','ORCHESTRATE'], ['#selected','TOOLS'], ['#sectors','RETRIEVE'],
    ['#oss','EVALUATE'], ['#education','KNOWLEDGE'], ['#courses','VALIDATE'],
    ['#stack','ASSEMBLE'], ['#ask','GOVERN'], ['#contact','DEPLOY']
  ];
  const A='var(--spark-2)', B='var(--spark-1)', C='var(--spark-3)';
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const path=(d,c=A,o=.28,w=1)=>`<path d="${d}" fill="none" stroke="${c}" stroke-opacity="${o}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const dot=(x,y,r,c=A,o=.35)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" opacity="${o}"/>`;
  let track, marker, speech, speechLane, face, pointer=null, hoverFrame=0, checkpoints=[], nodes=[], length=0, frame=0, rebuild=0, geometry='';
  function rounded(pts,r) {
    let d=`M${pts[0][0]} ${pts[0][1]}`;
    for(let i=1;i<pts.length-1;i++){
      const [x,y]=pts[i],a=pts[i-1],b=pts[i+1],l1=Math.hypot(x-a[0],y-a[1]),l2=Math.hypot(x-b[0],y-b[1]);
      if(!l1||!l2){d+=` L${x} ${y}`;continue;}
      const q=Math.min(r,l1/2,l2/2);
      d+=` L${x+(a[0]-x)*q/l1} ${y+(a[1]-y)*q/l1} Q${x} ${y} ${x+(b[0]-x)*q/l2} ${y+(b[1]-y)*q/l2}`;
    }
    return d+` L${pts[pts.length-1][0]} ${pts[pts.length-1][1]}`;
  }
  function build(){
    rebuild=0;
    const w=canvas.clientWidth,h=canvas.offsetHeight,base=canvas.getBoundingClientRect();
    const wrap=canvas.querySelector('.hero .wrap');
    if(!w||h<60||!wrap)return;
    const rect=wrap.getBoundingClientRect(),style=getComputedStyle(wrap);
    // Actual text boundaries, including the original responsive padding.
    const gL=rect.left-base.left+parseFloat(style.paddingLeft);
    const gR=base.right-rect.right+parseFloat(style.paddingRight);
    if(!Number.isFinite(gL)||!Number.isFinite(gR)||Math.min(gL,gR)<18)return;
    let laneStart=0,laneEnd=gL;
    // The persistent wide-screen table of contents retains its original space.
    const toc=document.getElementById('toc');
    if(toc && getComputedStyle(toc).display!=='none' && !toc.classList.contains('open')){
      const t=toc.getBoundingClientRect(),before=t.left-base.left,after=t.right-base.left;
      if(before>20 && before<gL)laneEnd=before-3;
      else if(gL-after>=20)laneStart=after+2;
    }
    const span=Math.max(18,laneEnd-laneStart),wide=span>=72,modWide=gR>=72;
    const radius=wide?17:8,lo=laneStart+clamp(span*.22,radius,span-radius),hi=laneStart+clamp(span*.78,radius,span-radius);
    const left=(lo+hi)/2,right=w-gR/2,ro=w-gR*.22,ri=w-gR*.78;
    const next=modules.map(([sel,module])=>{const el=canvas.querySelector(sel);if(!el||el.hidden||!el.getClientRects().length)return null;const r=el.getBoundingClientRect();return {module,y:r.top-base.top+Math.min(90,r.height*.22)};}).filter(Boolean);
    const key=JSON.stringify([w,h,gL,gR,laneStart,laneEnd,next.map(s=>[s.module,Math.round(s.y)])]);
    if(key===geometry && track){queue();return;}
    geometry=key;checkpoints=next;
    if(!checkpoints.length)return;
    let pts=[[left,12]],leftDeco='',rightDeco='',mods='',chips='';
    checkpoints.forEach((s,i)=>{
      const prev=pts[pts.length-1][1],y=Math.max(prev+8,s.y),x=i%2?hi:lo;
      s.y=y;
      const turn=prev+(y-prev)*.42;
      pts.push([pts[pts.length-1][0],turn],[x,turn],[x,y]);
      const c=[A,B,C][i%3];
      leftDeco+=path(`M${lo} ${Math.max(0,y-45)} H${hi} V${y-17} H${x}`,c,.36);
      rightDeco+=path(`M${ri} ${Math.max(0,y-55)} V${y+35} H${ro}`,B,.24);
      for(let j=0;j<3;j++){const xx=j%2?lo:hi;leftDeco+=path(`M${x} ${y-18+j*8} H${xx}`,c,.22)+dot(xx,y-18+j*8,1.5,c,.5);}
      if(i>0)rightDeco+=path(`M${right} ${checkpoints[i-1].y} V${y}`,B,.27,1.6);
      const bw=modWide?Math.min(98,gR*.68):Math.min(18,gR-6),bh=modWide?49:20,mx=right;
      mods+=`<g class="nc-module" data-y="${y}" data-c="${c}" data-module="${s.module}"><rect class="nc-modbox" x="${mx-bw/2}" y="${y-bh/2}" width="${bw}" height="${bh}" rx="${modWide?7:4}" fill="var(--sheet)" stroke="${c}" stroke-opacity=".6"/><rect x="${mx-bw/2+3}" y="${y-bh/2+3}" width="${bw-6}" height="${bh-6}" rx="3" fill="none" stroke="${c}" stroke-opacity=".17"/><path d="M${mx-4} ${y-4}h8v8h-8z M${mx-6} ${y-2}h2 M${mx+4} ${y-2}h2 M${mx-6} ${y+2}h2 M${mx+4} ${y+2}h2" fill="none" stroke="${c}" stroke-width="1.2"/><circle cx="${mx+bw/2-4}" cy="${y-bh/2+4}" r="1.5" fill="${c}"/></g>`;
      chips+=`<g class="nc-checkpoint" data-y="${y}"><rect x="${x-4}" y="${y-4}" width="8" height="8" rx="2" fill="var(--sheet)" stroke="${c}" stroke-width="1.2"/><circle cx="${x}" cy="${y}" r="9" fill="none" stroke="${c}" stroke-opacity=".2"/></g>`;
      if(wide)for(let k=0;k<5;k++){const xx=lo+(hi-lo)*((k*7%11)/11),yy=y-32+k*17;leftDeco+=dot(xx,yy,1.3,c,.5);if(k>0)leftDeco+=path(`M${lo+(hi-lo)*(((k-1)*7%11)/11)} ${yy-17} L${xx} ${yy}`,c,.18);}
    });
    pts.push([pts[pts.length-1][0],Math.max(h-26,pts[pts.length-1][1]+8)]);
    const d=rounded(pts,Math.min(13,span*.2)),scale=wide?1:.46;
    speechLane={start:laneStart,end:laneEnd,height:h,scale};
    svg.setAttribute('viewBox',`0 0 ${w} ${h}`);
    svg.innerHTML=`<defs><pattern id="nc-dots" width="22" height="22" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r=".65" fill="${A}" opacity=".17"/></pattern><linearGradient id="nc-trail" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${A}"/><stop offset="1" stop-color="${B}"/></linearGradient><linearGradient id="nc-speech-gradient" x1="0" y1="0" x2="1" y2="1"><stop class="nc-speech-stop-a" offset="0"/><stop class="nc-speech-stop-b" offset="1"/></linearGradient><radialGradient id="nc-halo"><stop stop-color="${B}" stop-opacity=".28"/><stop offset="1" stop-color="${B}" stop-opacity="0"/></radialGradient></defs><rect x="${w-gR+3}" width="${gR-3}" height="${h}" fill="url(#nc-dots)"/>${rightDeco}${mods}<g class="nc-left"><rect x="${laneStart}" width="${Math.max(0,laneEnd-laneStart-3)}" height="${h}" fill="url(#nc-dots)"/>${leftDeco}${path(d,A,.23,1.6)}<path class="nc-route" d="${d}" stroke="url(#nc-trail)" stroke-width="2.4" fill="none" stroke-linecap="round"/>${chips}<g class="nc-agent"><circle r="${wide?33:13}" fill="url(#nc-halo)"/><g class="nc-face" transform="scale(${scale})"><path d="M-13 13h26" stroke="${B}" opacity=".32" stroke-width="3" stroke-linecap="round"/><rect x="-13" y="-11" width="26" height="23" rx="7" fill="var(--sheet)" stroke="${A}" stroke-width="1.8"/><rect x="-9" y="-7" width="18" height="12" rx="4" fill="var(--paper)" stroke="${B}" stroke-opacity=".7"/><circle class="nc-eye nc-eye-left" cx="-4" cy="-2" r="1.8" fill="${B}"/><circle class="nc-eye nc-eye-right" cx="4" cy="-2" r="1.8" fill="${B}"/><path class="nc-mouth" d="M-2 2h4" stroke="${B}" stroke-width="1" stroke-linecap="round"/><path class="nc-smile" d="M-3 1 Q0 5 3 1" stroke="${B}" stroke-width="1.2" fill="none" stroke-linecap="round"/><path d="M-3 8h6M0 -11v-5" stroke="${A}" stroke-width="1.7" stroke-linecap="round"/><circle class="nc-antenna-ring" cy="-17" r="3.8" fill="none" stroke="${B}" stroke-width="1"/><circle cy="-17" r="2.7" fill="${B}"/><path d="M-16 -2v8M16 -2v8M-6 12v4M6 12v4" stroke="${A}" stroke-width="2.2" stroke-linecap="round"/></g><g class="nc-speech"><rect rx="7" fill="url(#nc-speech-gradient)" stroke="${A}" stroke-width="1"/><path fill="var(--sheet)" stroke="${A}" stroke-width="1" stroke-linejoin="round"/><text text-anchor="middle" dominant-baseline="central"></text></g></g></g>`;
    track=svg.querySelector('.nc-route');marker=svg.querySelector('.nc-agent');speech=svg.querySelector('.nc-speech');face=svg.querySelector('.nc-face');
    length=track.getTotalLength();nodes=[...svg.querySelectorAll('.nc-module,.nc-checkpoint')];
    render();
  }
  // One speech bubble follows the robot, not a fixed column of labels.
  // Keep the complete bubble inside the available left gutter, including near the TOC.
  function updateSpeech(pt, stage){
    if(!speech||!speechLane)return;
    const word=stage==='INTENT'?'INPUT':stage;
    const {start,end,height,scale}=speechLane;
    const inset=2,usable=end-start-inset*2,pillHeight=18;
    const boxWidth=Math.max(36,Math.ceil(word.length*6.1+15));
    const horizontal=usable>=boxWidth;
    const bw=horizontal?boxWidth:pillHeight,bh=horizontal?pillHeight:boxWidth;
    const text=speech.querySelector('text');
    if(text.textContent!==word)text.textContent=word;
    if(usable<bw){speech.style.display='none';return;}
    speech.style.display='';
    const gx=clamp(pt.x-bw/2,start+inset,end-inset-bw);
    const gap=scale*19+5;
    const above=pt.y-gap-bh>=2;
    const gy=above?pt.y-gap-bh:Math.max(2,Math.min(height-bh-2,pt.y+gap));
    const tx=clamp(pt.x-gx,5,bw-5),tailY=above?bh:0,tipY=above?bh+5:-5;
    speech.setAttribute('transform',`translate(${gx-pt.x} ${gy-pt.y})`);
    const rect=speech.querySelector('rect'),tail=speech.querySelector('path');
    rect.setAttribute('width',bw);rect.setAttribute('height',bh);
    tail.setAttribute('d',`M${tx-3} ${tailY} L${tx} ${tipY} L${tx+3} ${tailY}`);
    text.setAttribute('x',bw/2);text.setAttribute('y',bh/2);
    text.setAttribute('transform',horizontal?'':`rotate(-90 ${bw/2} ${bh/2})`);
  }
  // Observe pointer proximity without turning any decorative SVG into a hit target.
  // Re-evaluate on scroll as well: the robot can move under a stationary pointer.
  function updateHover(){
    hoverFrame=0;
    let hovered=false;
    if(pointer && face && marker && hoverMedia.matches && !document.hidden &&
       !document.querySelector('dialog[open], .toc.open')){
      const r=face.getBoundingClientRect(), x=pointer.x, y=pointer.y;
      if(r.width>0 && r.height>0 && x>=r.left-3 && x<=r.right+3 && y>=r.top-3 && y<=r.bottom+3){
        const target=document.elementFromPoint(x,y);
        // Respect real controls, the sticky header and other foreground overlays.
        hovered=!!target && canvas.contains(target) &&
          !target.closest('a,button,input,textarea,select,summary,label,[role="button"],[contenteditable],dialog');
      }
    }
    if(marker)marker.classList.toggle('is-hovered',hovered);
    layer.dataset.agentHover=String(hovered);
  }
  function queueHover(){if(!hoverFrame)hoverFrame=requestAnimationFrame(updateHover);}
  function clearHover(){pointer=null;queueHover();}
  addEventListener('pointermove',e=>{
    if(e.pointerType!=='mouse' && e.pointerType!=='pen'){clearHover();return;}
    pointer={x:e.clientX,y:e.clientY};queueHover();
  },{passive:true});
  document.documentElement.addEventListener('pointerleave',clearHover,{passive:true});
  addEventListener('blur',clearHover);
  document.addEventListener('visibilitychange',clearHover);
  hoverMedia.addEventListener('change',queueHover);
  function render(){
    frame=0;if(!track||!length)return;
    const max=Math.max(1,document.documentElement.scrollHeight-innerHeight);
    const p=clamp(scrollY/max,0,1),h=canvas.offsetHeight;
    const target=p>=.999?h-26:clamp(-canvas.getBoundingClientRect().top+innerHeight*.40+p*innerHeight*.18,12,h-26);
    const staticOn=reduced.matches;
    let low=0,high=length;
    for(let i=0;i<18;i++){const m=(low+high)/2;if(track.getPointAtLength(m).y<target)low=m;else high=m;}
    const dist=p>=.999?length:(low+high)/2,pt=track.getPointAtLength(dist);
    track.setAttribute('stroke-dasharray',`${length} ${length}`);
    track.setAttribute('stroke-dashoffset',staticOn?'0':String(length-dist));
    marker.setAttribute('transform',`translate(${pt.x} ${pt.y})`);
    marker.style.display=staticOn?'none':'';
    let active=checkpoints[0];
    checkpoints.forEach(s=>{if(s.y<=target)active=s;});
    if(!staticOn)updateSpeech(pt,active?.module||'INTENT');
    nodes.forEach(n=>{
      const reached=staticOn||p>=.999||Number(n.dataset.y)<=target;
      const rect=n.querySelector('rect');
      n.classList.toggle('is-active',reached);
      if(n.classList.contains('nc-module')){n.style.opacity=reached?'1':'.34';rect.setAttribute('fill',reached?n.dataset.c:'var(--sheet)');rect.setAttribute('fill-opacity',reached?'.14':'1');}
      else rect.setAttribute('fill',reached?A:'var(--sheet)');
    });
    layer.dataset.progress=String(p);
    layer.dataset.stage=active?.module||'INTENT';
    layer.dataset.motion=staticOn?'static':'scroll';
    layer.dataset.ready='true';
    queueHover();
  }
  function queue(){if(!frame)frame=requestAnimationFrame(render);}
  function queueBuild(){if(!rebuild)rebuild=requestAnimationFrame(build);}
  addEventListener('scroll',queue,{passive:true});
  addEventListener('resize',queueBuild,{passive:true});
  addEventListener('pageshow',queueBuild);
  reduced.addEventListener('change',queue);
  canvas.addEventListener('toggle',queueBuild,true);
  if('ResizeObserver' in window){const ro=new ResizeObserver(queueBuild);ro.observe(canvas);const wrap=canvas.querySelector('.hero .wrap');if(wrap)ro.observe(wrap);}
  document.fonts?.ready.then(queueBuild);
  queueBuild();
})();
