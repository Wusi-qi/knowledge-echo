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
import {createStructure,createStructureDialog} from './structure.js';
import {warmAssets} from './assets.js';

export const prefetchScene=()=>warmAssets(Object.keys(assetSpecs));
const defaultURL=new URL('./default-config.json',import.meta.url);
let defaultConfig;
function sceneDefaults(){
  return defaultConfig??=fetch(defaultURL).then(async response=>{
    if(!response.ok) throw new Error('默认配置读取失败');
    return await response.json();
  }).catch(error=>{defaultConfig=undefined;throw error;});
}

export function startLab(){return mountScene();}

export async function mountScene({
  get=id=>document.getElementById(id),product=false,signal=new AbortController().signal,
  onSelect=()=>{},onMode=()=>{},onReady=()=>{},onOpened=()=>{},animate=true
}={}){
  const q=get;
  const loading=q('loading');
  const started=performance.now();
  const defaults=validateConfig(await sceneDefaults());
  if(signal.aborted) return;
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
  renderer.domElement.tabIndex=0;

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
  const panel=product?null:bindPanel({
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
  const discussionURL=new URL('./cervical-discussion.json',import.meta.url);
  const dialog=createStructureDialog();
  const hover=q('exhibit-hover');
  let discussion,exhibit,structure;
  let queuedSelection;
  const dataReady=fetch(discussionURL).then(async response=>{
    if(!response.ok) throw new Error('配置读取失败');
    const content=await response.json();
    if(signal.aborted) return;
    if(content.version!==1||!content.topics||!content.speakers?.some(s=>s.asset===content.defaultSpeaker)) throw new Error('配置版本或人物无效');
    exhibit=content.exhibit;
    structure=createStructure({dialog,exhibit,onMode});
    const openExhibit=structure;
    discussion=createDiscussion({
      config:content,configURL:discussionURL,layer:q('discussion'),board:room.board,slots,specs:assetSpecs,room:room.room,openExhibit,onSelect
    });
    hover.textContent=exhibit.label;
    if(queuedSelection) discussion.select(queuedSelection);
  }).catch(()=>{if(!signal.aborted) q('message').textContent='讨论内容配置暂不可用。';});
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
  const opening=createOpening({
    book,room,slots,camera,destination:()=>config.camera,refreshShadows,
    reducedMotion,
    onState({time,playing,direction,ready}){
      const open=time===DURATION;
      viewport.dataset.openingState=playing?(direction>0?'opening':'closing'):open?'open':time===0?'closed':'paused';
      if(toggle) toggle.textContent=playing?'暂停':open?'合上书本':direction<0?'继续合书':'播放开书';
      if(toggle) toggle.disabled=!ready;
      if(progress) progress.disabled=!ready;
      replay.disabled=!ready;
      skip.disabled=!ready||open;
      if(progress){
        progress.value=Math.round(time);
        timeLabel.value=(time/1000).toFixed(2)+' / 3.50 s';
        progress.setAttribute('aria-valuetext',timeLabel.value);
      }
      if(product){
        skip.hidden=!ready||open;
        if(ready&&open&&!playing) onOpened();
        const status=q('stage-animation');
        status.hidden=!ready||open;
        if(!status.hidden) status.textContent='正在展开知识之书…';
      }
      if(!product){
        q('export').disabled=!ready||!open||playing;
        q('config-input').disabled=!ready||!open||playing;
        q('inspector').inert=!open||playing;
      }
      camera.controls.enabled=!playing;
      if(!open) hover.hidden=true;
      for(const control of (product?q('viewport-controls'):document.querySelector('.viewbar')).querySelectorAll('button')) control.disabled=playing;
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
        panel?.selectAsset(mesh.name);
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
  if(toggle) toggle.onclick=()=>opening.toggle();
  replay.onclick=()=>opening.replay();
  skip.onclick=()=>opening.skip();
  if(progress) progress.oninput=()=>opening.seek(progress.valueAsNumber);
  let frames=0;
  let last=performance.now();
  let ready=false;
  let measured=false;
  let firstValid=false;
  let animationStart;
  let uploadStart,uploadEnd,uploadCpu=0,uploadCount=0;
  let uploadFence,uploadFenceDone=false;
  const gl=renderer.getContext();
  let parked=false;
  const measure=(name,start,end=performance.now())=>performance.measure('knowledge-echo:'+name,{start,end});
  let firstFrame=true;
  let lastShadowFrame=-Infinity;
  const fmt=new Intl.NumberFormat('zh-CN');
  const gpuTextures=new Set();
  const uploadQueue=[];
  function queueUploads(slot){
    slot.presentation.traverse(node=>{
      if(!node.isMesh) return;
      for(const material of [node.material].flat()) for(const value of Object.values(material)){
        if(value?.isTexture&&!gpuTextures.has(value)){
          gpuTextures.add(value);
          uploadQueue.push(value);
        }
      }
    });
  }
  function uploadNext(){
    const start=performance.now();
    uploadStart??=start;
    renderer.initTexture(uploadQueue.shift());
    uploadEnd=performance.now();
    uploadCpu+=uploadEnd-start;
    uploadCount++;
  }
  function draw(now){
    if(!document.hidden&&!dialog.open){
      if(product&&uploadQueue.length) uploadNext();
      if(product&&ready&&uploadStart!==undefined&&!uploadQueue.length&&!uploadFenceDone&&gl.fenceSync){
        if(!uploadFence){
          uploadFence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
          gl.flush();
        }else{
          const status=gl.clientWaitSync(uploadFence,0,0);
          if(status===gl.ALREADY_SIGNALED||status===gl.CONDITION_SATISFIED){
            measure('upload-fence-span',uploadStart);
            gl.deleteSync(uploadFence);
            uploadFence=null;
            uploadFenceDone=true;
          }else if(status===gl.WAIT_FAILED){
            gl.deleteSync(uploadFence);
            uploadFence=null;
            uploadFenceDone=true;
          }
        }
      }
      const presenting=opening.tick(now);
      if(presenting&&(now-lastShadowFrame>=32||viewport.dataset.openingState==='open'||viewport.dataset.openingState==='closed')){
        refreshShadows();
        lastShadowFrame=now;
      }
      const changed=presenting?false:camera.controls.update();
      if(ready||firstFrame||changed||renderer.shadowMap.needsUpdate){
        renderer.render(scene,camera.camera);
        if(!firstValid){firstValid=true;if(product)measure('first-frame',started);}
        if(product&&animationStart===undefined&&viewport.dataset.openingState==='opening') animationStart=performance.now();
        discussion?.render(camera.camera,viewport.dataset.openingState==='open');
        firstFrame=false;
        frames++;
        if(ready&&!measured&&viewport.dataset.openingState==='open'){
          measured=true;
          if(!product) q('load-time').textContent=((performance.now()-started)/1000).toFixed(2)+' s';
          else{
            measure('full-scene',started);
            if(animationStart!==undefined) measure('opening',animationStart);
            if(uploadStart!==undefined){
              measure('upload-cpu',0,uploadCpu);
              measure('upload-span',uploadStart,uploadEnd);
              performance.mark('knowledge-echo:uploaded-textures',{detail:uploadCount});
            }
          }
        }
      }
    }
    if(!product&&now-last>=950){
      q('fps').textContent=document.hidden||dialog.open||!ready?'—':Math.round(frames*1000/(now-last))+' fps';
      q('triangles').textContent=fmt.format(renderer.info.render.triangles);
      q('drawcalls').textContent=fmt.format(renderer.info.render.calls);
      last=now;
      frames=0;
    }
  }
  renderer.setAnimationLoop(draw);
  renderer.domElement.addEventListener('webglcontextlost',()=>{
    if(signal.aborted) return;
    q('stage-error').hidden=false;
    q('stage-error').textContent='WebGL 上下文中断，请重新加载页面。';
    if(!product) q('fps').textContent='—';
  });
  renderer.domElement.addEventListener('webglcontextrestored',()=>{
    q('stage-error').hidden=true;
    applyLight(config.lighting);
  });
  function updateProgress(slot,status,progress,error=''){
    Object.assign(slot,{status,progress,error});
    panel?.updateStatus(slot);
    if(product&&status==='loaded')queueUploads(slot);
    contacts.update(slot);
    const loaded=[...slots.values()].filter(s=>s.status==='loaded').length;
    const failed=[...slots.values()].filter(s=>s.status==='failed').length;
    const done=loaded+failed;
    loading.textContent=done===slots.size
      ? '模型 '+loaded+'/'+slots.size+(failed?' · '+failed+' 个回退':' · 已就绪')
      : '正在加载模型 '+done+'/'+slots.size;
    if(product){
      loading.hidden=done===slots.size&&!failed;
      const fraction=[...slots.values()].reduce((sum,asset)=>sum+(asset.status==='failed'?100:asset.progress),0);
      q('asset-progress').value=Math.floor(fraction/slots.size);
      q('asset-progress').hidden=done===slots.size;
    }
    if(status!=='loading') renderer.shadowMap.needsUpdate=true;
    if(done===slots.size&&!ready){
      ready=true;
      loading.dataset.state=failed?'partial':'ready';
    }
  }
  const present=async()=>{
    loading.textContent='正在加载模型 0/'+slots.size;
    await loadModels({slots,onChange:updateProgress,signal,optimized:product});
    if(signal.aborted) return;
    performance.measure('knowledge-echo:models-ready',{start:started,end:performance.now()});
    if(product&&(!animate||reducedMotion.matches)){
      const warmStart=performance.now();
      opening.seek(DURATION,{useCamera:false});
      const compiling=renderer.compileAsync(scene,camera.camera).catch(()=>{});
      while(uploadQueue.length) uploadNext();
      void compiling.then(()=>{if(!signal.aborted)measure('shader-ready',warmStart);});
    }else if(!reducedMotion.matches&&animate){
      const warmStart=performance.now();
      // Upload and compile once before the first reveal. Cached GLBs remain immutable.
      opening.seek(DURATION,{useCamera:false});
      const compiling=renderer.compileAsync(scene,camera.camera).catch(()=>{});
      if(product){
        opening.initialize();
        // Preparatory shaders run during the cover and wall animation, before models appear.
        void compiling.then(()=>{
          if(!signal.aborted) measure('shader-ready',warmStart);
        });
      }else{
        const warmup=new THREE.WebGLRenderTarget(64,64);
        renderer.setRenderTarget(warmup);
        renderer.render(scene,camera.camera);
        renderer.setRenderTarget(null);
        warmup.dispose();
        opening.initialize();
        await compiling;
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
        if(signal.aborted) return;
        performance.measure('knowledge-echo:gpu-warmup',{start:warmStart,end:performance.now()});
      }
    }
    opening.ready(animate);
    await dataReady;
    if(!signal.aborted) onReady();
  };
  const release=()=>{
    renderer.setAnimationLoop(null);
    if(uploadFence)gl.deleteSync(uploadFence);
    camera.dispose();
    structure?.dispose();
    dialog.remove();
    discussion?.dispose();
    const ownedGeometries=new Set(),ownedMaterials=new Set(),ownedTextures=new Set();
    scene.traverse(node=>{
      if(!node.isMesh) return;
      // Cached GLTF source resources belong to the page session. Scene-owned
      // materials, static geometry and placeholders belong to this mount.
      for(let parent=node.parent;parent;parent=parent.parent){
        if(slots.get(parent.name)?.status==='loaded') return;
      }
      ownedGeometries.add(node.geometry);
      for(const material of [node.material].flat()){
        if(!material) continue;
        ownedMaterials.add(material);
        for(const value of Object.values(material)) if(value?.isTexture) ownedTextures.add(value);
      }
    });
    for(const value of [...ownedGeometries,...ownedMaterials,...ownedTextures]) value.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    renderer.domElement.remove();
  };
  signal.addEventListener('abort',release,{once:true});
  const loaded=present();
  const controller={
    loaded,
    isOpen:()=>viewport.dataset.openingState==='open',
    suspend(){
      if(parked) return;
      parked=true;
      renderer.setAnimationLoop(null);
      camera.suspend();
      renderer.domElement.remove();
    },
    resume(){
      if(!parked||signal.aborted) return;
      const start=performance.now();
      parked=false;
      viewport.prepend(renderer.domElement);
      camera.resume();
      renderer.render(scene,camera.camera);
      discussion?.render(camera.camera,true);
      renderer.setAnimationLoop(draw);
      measure('restore',start);
    },
    select(id){queuedSelection=id;discussion?.select(id);},
    openStructure(source){if(viewport.dataset.openingState==='open') structure?.(source);},
    closeStructure(){if(dialog.open){dialog.close();return true;}return false;},
    reset:camera.reset,
    zoom(factor){if(camera.controls.enabled) camera.zoom(factor);},
    rotate(angle){if(camera.controls.enabled) camera.rotate(angle);}
  };
  if(!product) await loaded;
  return controller;
}
