'use strict';

function createReceptorMotionScene(svg) {
  mountMotionArtwork(svg);
  const ns='http://www.w3.org/2000/svg';
  const get=id=>svg.querySelector('#'+id);
  const clamp=n=>Math.min(1,Math.max(0,n));
  const ease=(p,from,to)=>{
    const t=clamp((p-from)/(to-from));
    return t*t*(3-2*t);
  };
  const mix=(a,b,p)=>a+(b-a)*p;
  const bell=(p,at,radius)=>1-ease(Math.abs(p-at),0,radius);
  function set(element,attributes) {
    for(const [key,value] of Object.entries(attributes)) element.setAttribute(key,value);
  }
  function element(tag,attributes,parent) {
    const node=document.createElementNS(ns,tag);
    set(node,attributes);
    parent.append(node);
    return node;
  }
  function art(parent,id,x,y,width,height) {
    return element('use',{href:'#'+id,x,y,width,height},parent);
  }
  function pose(node,x,y,opacity,scale=1,angle=0) {
    set(node,{transform:`translate(${x} ${y}) rotate(${angle}) scale(${scale})`,opacity});
  }

  const sites=[155,360,565];
  const dockY=241;
  const binds=[.405,.422,.439];
  const offStarts=[null,.555,.576];
  const offEnds=[null,.642,.657];
  const coffeeSettles=[.787,.819];
  const resting=[
    [143,111],[333,119],[509,105],[68,164],[236,165],[430,149],[581,173],[282,67],[542,55]
  ];
  const starts=[
    [117,90],[326,108],[520,86],[-26,135],[166,45],[480,22],[737,137],[280,26],[663,40]
  ];
  const focus=get('focus-wash');
  const caption=get('caption');
  const captions=['清醒期间 · 腺苷逐渐积累','腺苷结合 · 信号开始传递','自然解离 · 咖啡因接近空位','部分受体被占据 · 腺苷信号减弱'];

  const receptors=sites.map((x,i)=>{
    const receptor=element('g',{'data-receptor':i},get('receptors'));
    art(receptor,'receptor',x-52,198,104,117);
    const violet=art(get('contacts'),'binding-halo',x-44,dockY-37,88,80);
    const gold=art(get('contacts'),'caffeine-halo',x-44,dockY-37,88,80);
    const signal=element('g',{'data-signal':i,transform:`translate(${x} 0)`},get('signals'));
    const arrow=art(signal,'signal-arrow',-15,306,30,54);
    const waves=Array.from({length:2},()=>art(signal,'signal-ripple',-28,-10,56,20));
    return {receptor,violet,gold,signal,arrow,waves};
  });

  function character(id,index,size) {
    const node=element('g',{'data-particle':id,'data-index':index},get('particles'));
    art(node,id,-size/2,-size/2,size,size);
    const face=art(node,id==='adenosine'?'face-calm':'face-bright',-size*.42,-size*.36,size*.84,size*.84);
    return {node,face};
  }
  const adenosine=resting.map((_,i)=>character('adenosine',i,i<3?65:43));
  const caffeine=Array.from({length:3},(_,i)=>character('caffeine',i,i<2?64:48));
  const trails=caffeine.map(()=>art(get('trails'),'motion-trail',0,-12,68,24));

  function adenosinePose(p,i) {
    const [rx,ry]=resting[i];
    const [sx,sy]=starts[i];
    const arrival=i<3?ease(p,0,.14):ease(p,.025+(i-3)*.021,.14+(i-3)*.021);
    const b=i<3?ease(p,.257+i*.011,binds[i]):0;
    const release=i===1||i===2?ease(p,offStarts[i],offEnds[i]):0;
    const free=1-b*(1-release);
    const settle=i<3?bell(p,binds[i],.026):0;
    const x=mix(mix(mix(sx,rx,arrival),sites[i]??rx,b),i===1?289:645,release);
    const y=mix(mix(mix(sy,ry,arrival),dockY,b),i===1?159:145,release);
    return {
      x:x+Math.sin(p*32+i*1.7)*5*free,
      y:y+Math.sin(p*25+i*1.35)*4*free-settle*2*free,
      opacity:i<3?1:arrival,
      scale:1-.32*b*(1-release)+settle*.035,
      angle:Math.sin(24*p+i)*5*free,
      resting:b*(1-release)>.9
    };
  }

  function caffeinePose(p,i) {
    const start=.51+i*.023;
    const enter=ease(p,start,start+.13);
    const drift=ease(p,start+.024,start+.18);
    const dock=i<2?ease(p,.666+i*.036,coffeeSettles[i]):0;
    const hover=[452,602,650][i];
    const x=mix(mix(749,hover,enter),sites[i+1]??hover,dock);
    const y=mix(mix([78,121,49][i],[124,97,77][i],drift)-22*Math.sin(drift*Math.PI),dockY,dock);
    const wave=Math.sin(p*33+i);
    return {x,y:y+wave*3*(1-dock),opacity:ease(p,start,start+.065),
      scale:1-.31*dock+(i<2?bell(p,coffeeSettles[i],.024)*.045:0),
      angle:(-9+wave*7)*(1-dock),docked:dock>.91};
  }

  function render(p,phase) {
    const focusX=mix(mix(344,255,ease(p,.19,.35)),550,ease(p,.46,.67));
    set(focus,{cx:focusX,cy:mix(123,227,ease(p,.15,.44))});
    if(caption.textContent!==captions[phase]) caption.textContent=captions[phase];

    for(const [i,{node,face}] of adenosine.entries()) {
      const a=adenosinePose(p,i);
      pose(node,a.x,a.y,a.opacity,a.scale,a.angle);
      face.setAttribute('href',a.resting?'#face-rest':'#face-calm');
    }
    for(const [i,{node,face}] of caffeine.entries()) {
      const c=caffeinePose(p,i);
      pose(node,c.x,c.y,c.opacity,c.scale,c.angle);
      face.setAttribute('href',c.docked?'#face-focus':'#face-bright');
      const past=caffeinePose(Math.max(0,p-.018),i);
      const dx=past.x-c.x,dy=past.y-c.y;
      const speed=Math.hypot(dx,dy);
      pose(trails[i],c.x,c.y,c.opacity*ease(speed,3,29)*.78,mix(.42,.92,ease(speed,3,40)),Math.atan2(dy,dx)*180/Math.PI);
    }

    for(const [i,{receptor,violet,gold,signal,arrow,waves}] of receptors.entries()) {
      const adenosineContact=ease(p,binds[i]-.024,binds[i]+.015)*
        (i===0?1:1-ease(p,offStarts[i],offEnds[i]-.013));
      const caffeineContact=i>0?ease(p,coffeeSettles[i-1]-.015,coffeeSettles[i-1]+.024):0;
      set(violet,{opacity:.52*adenosineContact+.36*bell(p,binds[i],.047)});
      set(gold,{opacity:i>0?caffeineContact*(.41+.49*bell(p,coffeeSettles[i-1],.048)):0});
      set(receptor,{'data-occupant':caffeineContact>.7?'caffeine':adenosineContact>.7?'adenosine':'empty'});
      set(signal,{opacity:adenosineContact});
      const pulse=.77+.18*Math.sin(Math.PI*2*(p*8+i*.08));
      set(arrow,{opacity:pulse});
      for(const [j,ripple] of waves.entries()) {
        const cycle=(p*8+i*.14+j*.5)%1;
        pose(ripple,0,355+cycle*29,Math.sin(cycle*Math.PI)*.82,mix(.48,1.13,cycle));
      }
    }
  }
  return {render};
}
