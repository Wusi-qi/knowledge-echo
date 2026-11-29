import * as THREE from 'three';
import {createBook} from './book.js';
import {createRoom} from './room.js';
import {assetSpecs,loadModels,setTransform,surfaceHeight} from './models.js';
import {createLighting,createContactShadows} from './lighting.js';
import {createCamera} from './camera.js';
import {validateConfig} from './config.js';
import {bindPanel} from './panel.js';
import {createOpening,DURATION} from './opening.js';
import {createDiscussion} from './discussion.js';
import {createStructure} from './structure.js';

export async function startLab(){
  const q=id=>document.getElementById(id);
  const loading=q('loading');
  const started=performance.now();
  const response=await fetch(new URL('./default-config.json',import.meta.url));
  if(!response.ok) throw new Error('默认配置读取失败');
  const defaults=validateConfig(await response.json());
  const scene=new THREE.Scene();
  const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
  renderer.setClearColor(0x000000,0);
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.05;
  renderer.shadowMap.type=THREE.VSMShadowMap;
  renderer.shadowMap.autoUpdate=false;
  renderer.domElement.setAttribute('aria-label','三维书本知识讨论场景');
  renderer.domElement.setAttribute('role','img');
  q('viewport').prepend(renderer.domElement);

  const book=createBook(scene);
  const room=createRoom(scene);
  const updateLights=createLighting(scene,renderer);
  let config=defaults;
  const categories=Object.fromEntries(['furniture','knowledge','characters'].map(name=>{
    const group=new THREE.Group();
    group.name=name;
    scene.add(group);
    return [name,group];
  }));
  const order={furniture:0,knowledge:0,characters:0};
  const slots=new Map(config.assets.map(entry=>{
    const group=new THREE.Group();
    group.name=entry.id;
    const category=entry.id==='cervical_spine_demo'?'knowledge':
      entry.id==='author_tripo'||entry.id.startsWith('commenter_')&&!entry.id.includes('stool')?'characters':'furniture';
    const presentation=new THREE.Group();
    group.add(presentation);
    categories[category].add(group);
    setTransform(group,entry);
    return [entry.id,{id:entry.id,group,presentation,category,delay:order[category]++*55,status:'queued',progress:0,error:''}];
  }));
  const contacts=createContactShadows(scene,slots,surfaceHeight);
  const applyLight=settings=>{
    updateLights(settings);
    contacts.configure(settings);
  };
  const syncView=(view,fov)=>{
    for(const button of document.querySelectorAll('button[data-view]')) button.setAttribute('aria-pressed',String(button.dataset.view===view));
    const input=q('camera-fov');
    if(input) input.value=fov;
  };
  const camera=createCamera(q('viewport'),renderer,defaults.camera,syncView);
  const setAsset=entry=>{
    const slot=slots.get(entry.id);
    setTransform(slot.group,entry);
    contacts.update(slot);
    renderer.shadowMap.needsUpdate=true;
  };
  const panel=bindPanel({
    specs:assetSpecs,slots,
    getConfig:()=>config,
    applyConfig:next=>{
      config=next;
      for(const entry of config.assets) setAsset(entry);
      camera.apply(config.camera);
      applyLight(config.lighting);
    },
    setAsset,setLight:applyLight,camera
  });
  applyLight(config.lighting);
  const toggle=q('opening-toggle');
  const replay=q('opening-replay');
  const skip=q('opening-skip');
  const progress=q('opening-progress');
  const timeLabel=q('opening-time');
  const viewport=q('viewport');
  const refreshShadows=()=>{
    for(const slot of slots.values()) contacts.update(slot);
    renderer.shadowMap.needsUpdate=true;
  };
  const catalogURL=new URL('../catalog.json',import.meta.url);
  const discussionURL=new URL('./cervical-discussion.json',import.meta.url);
  const dialog=q('structure-dialog');
  const hover=q('exhibit-hover');
  let discussion,exhibit;
  void fetch(discussionURL).then(async response=>{
    if(!response.ok) throw new Error('配置读取失败');
    const content=await response.json();
    if(content.version!==1||!content.topics||!content.speakers?.some(s=>s.asset===content.defaultSpeaker)) throw new Error('配置版本或人物无效');
    exhibit=content.exhibit;
    const openExhibit=createStructure({dialog,exhibit,catalogURL});
    discussion=createDiscussion({
      config:content,configURL:discussionURL,layer:q('discussion'),board:room.board,slots,specs:assetSpecs,room:room.room,openExhibit
    });
    hover.textContent=exhibit.label;
  }).catch(()=>{q('message').textContent='讨论内容配置暂不可用，仍可使用场景调节。';});
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
  const opening=createOpening({
    book,room,slots,camera,destination:()=>config.camera,refreshShadows,
    reducedMotion,
    onState({time,playing,direction,ready}){
      const open=time===DURATION;
      viewport.dataset.openingState=playing?(direction>0?'opening':'closing'):open?'open':time===0?'closed':'paused';
      toggle.textContent=playing?'暂停':open?'合上书本':direction<0?'继续合书':'播放开书';
      toggle.disabled=!ready;
      progress.disabled=!ready;
      replay.disabled=!ready;
      skip.disabled=!ready||open;
      progress.value=Math.round(time);
      timeLabel.value=(time/1000).toFixed(2)+' / 3.50 s';
      progress.setAttribute('aria-valuetext',timeLabel.value);
      q('export').disabled=!ready||!open||playing;
      q('config-input').disabled=!ready||!open||playing;
      q('inspector').inert=!open||playing;
      camera.controls.enabled=!playing;
      if(!open) hover.hidden=true;
      for(const control of document.querySelectorAll('.viewbar button')) control.disabled=playing;
    }
  });
  opening.initialize();
  const raycaster=new THREE.Raycaster();
  let origin=null;
  let dragging=false;
  const canvas=renderer.domElement;
  canvas.addEventListener('pointerdown',event=>{
    dragging=true;
    hover.hidden=true;
    origin=event.button===0&&event.isPrimary?[event.clientX,event.clientY]:null;
  });
  function hits(event,groups){
    const rect=canvas.getBoundingClientRect();
    raycaster.setFromCamera(new THREE.Vector2(
      (event.clientX-rect.left)/rect.width*2-1,1-(event.clientY-rect.top)/rect.height*2
    ),camera.camera);
    const hit=raycaster.intersectObjects(groups,true)[0];
    if(hit&&discussion?.blocks(raycaster,hit.distance)) return null;
    return hit;
  }
  canvas.addEventListener('pointerup',event=>{
    dragging=false;
    if(!origin||event.button!==0||viewport.dataset.openingState!=='open') return;
    const drift=Math.hypot(event.clientX-origin[0],event.clientY-origin[1]);
    origin=null;
    if(drift>5) return;
    const candidates=[...slots.values()].filter(slot=>slot.group.visible).map(slot=>slot.group);
    const hit=hits(event,candidates);
    for(let mesh=hit?.object;mesh;mesh=mesh.parent){
      if(slots.get(mesh.name)?.group!==mesh) continue;
      if(discussion&&mesh.name===exhibit.asset&&slots.get(mesh.name).status==='loaded') discussion.showExhibit();
      else{
        discussion?.select(mesh.name);
        panel.selectAsset(mesh.name);
      }
      break;
    }
  });
  function resetPointer(){
    dragging=false;
    origin=null;
    hover.hidden=true;
    discussion?.hover(null);
  }
  canvas.addEventListener('pointercancel',resetPointer);
  canvas.addEventListener('pointerleave',resetPointer);
  canvas.addEventListener('pointermove',event=>{
    if(dragging||!discussion||viewport.dataset.openingState!=='open'||event.pointerType==='touch') return;
    const slot=slots.get(exhibit.asset);
    const over=slot?.status==='loaded'&&slot.group.visible&&!!hits(event,[slot.group]);
    discussion.hover(over?exhibit.asset:null);
    hover.hidden=!over;
    if(over){
      const rect=viewport.getBoundingClientRect();
      hover.style.left=Math.max(10,Math.min(rect.width-hover.offsetWidth-10,event.clientX-rect.left+12))+'px';
      hover.style.top=Math.max(58,event.clientY-rect.top-38)+'px';
    }
  });
  toggle.onclick=()=>opening.toggle();
  replay.onclick=()=>opening.replay();
  skip.onclick=()=>opening.skip();
  progress.oninput=()=>opening.seek(progress.valueAsNumber);
  let frames=0;
  let last=performance.now();
  let ready=false;
  let measured=false;
  let firstFrame=true;
  let lastShadowFrame=-Infinity;
  const fmt=new Intl.NumberFormat('zh-CN');
  function draw(now){
    if(!document.hidden&&!dialog.open){
      const presenting=opening.tick(now);
      if(presenting&&(now-lastShadowFrame>=32||viewport.dataset.openingState==='open'||viewport.dataset.openingState==='closed')){
        refreshShadows();
        lastShadowFrame=now;
      }
      const changed=presenting?false:camera.controls.update();
      if(ready||firstFrame||changed||renderer.shadowMap.needsUpdate){
        renderer.render(scene,camera.camera);
        discussion?.render(camera.camera,viewport.dataset.openingState==='open');
        firstFrame=false;
        frames++;
        if(ready&&!measured&&viewport.dataset.openingState==='open'){
          measured=true;
          q('load-time').textContent=((performance.now()-started)/1000).toFixed(2)+' s';
        }
      }
    }
    if(now-last>=950){
      q('fps').textContent=document.hidden||dialog.open||!ready?'—':Math.round(frames*1000/(now-last))+' fps';
      q('triangles').textContent=fmt.format(renderer.info.render.triangles);
      q('drawcalls').textContent=fmt.format(renderer.info.render.calls);
      last=now;
      frames=0;
    }
  }
  renderer.setAnimationLoop(draw);
  renderer.domElement.addEventListener('webglcontextlost',()=>{
    q('stage-error').hidden=false;
    q('stage-error').textContent='WebGL 上下文中断，请重新加载页面。';
    q('fps').textContent='—';
  });
  renderer.domElement.addEventListener('webglcontextrestored',()=>{
    q('stage-error').hidden=true;
    applyLight(config.lighting);
  });
  function updateProgress(slot,status,progress,error=''){
    Object.assign(slot,{status,progress,error});
    panel.updateStatus(slot);
    contacts.update(slot);
    const loaded=[...slots.values()].filter(s=>s.status==='loaded').length;
    const failed=[...slots.values()].filter(s=>s.status==='failed').length;
    const done=loaded+failed;
    loading.textContent=done===slots.size
      ? '模型 '+loaded+'/'+slots.size+(failed?' · '+failed+' 个回退':' · 已就绪')
      : '正在加载模型 '+done+'/'+slots.size;
    if(status!=='loading') renderer.shadowMap.needsUpdate=true;
    if(done===slots.size&&!ready){
      ready=true;
      loading.dataset.state=failed?'partial':'ready';
    }
  }
  loading.textContent='正在加载模型 0/'+slots.size;
  await loadModels({slots,catalogURL,onChange:updateProgress});
  if(!reducedMotion.matches){
    // Draw the full scene into a scratch target to upload textures and warm shadows.
    opening.seek(DURATION,{useCamera:false});
    const compiling=renderer.compileAsync(scene,camera.camera).catch(()=>{});
    const warmup=new THREE.WebGLRenderTarget(64,64);
    renderer.setRenderTarget(warmup);
    renderer.render(scene,camera.camera);
    renderer.setRenderTarget(null);
    warmup.dispose();
    opening.initialize();
    await compiling;
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  }
  opening.ready();
}
