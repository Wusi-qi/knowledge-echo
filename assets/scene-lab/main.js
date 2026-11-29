import * as THREE from 'three';
import {createBook} from './book.js';
import {createRoom} from './room.js';
import {assetSpecs,loadModels,setTransform,surfaceHeight} from './models.js';
import {createLighting,createContactShadows} from './lighting.js';
import {createCamera} from './camera.js';
import {validateConfig} from './config.js';
import {bindPanel} from './panel.js';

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

  createBook(scene);
  createRoom(scene);
  const updateLights=createLighting(scene,renderer);
  let config=defaults;
  const slots=new Map(config.assets.map(entry=>{
    const group=new THREE.Group();
    group.name=entry.id;
    scene.add(group);
    setTransform(group,entry);
    return [entry.id,{id:entry.id,group,status:'queued',progress:0,error:''}];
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
  q('export').disabled=false;
  let frames=0;
  let last=performance.now();
  let ready=false;
  let measured=false;
  let firstFrame=true;
  const fmt=new Intl.NumberFormat('zh-CN');
  function draw(now){
    if(!document.hidden){
      const changed=camera.controls.update();
      if(ready||firstFrame||changed||renderer.shadowMap.needsUpdate){
        renderer.render(scene,camera.camera);
        firstFrame=false;
        frames++;
        if(ready&&!measured){
          measured=true;
          q('load-time').textContent=((performance.now()-started)/1000).toFixed(2)+' s';
        }
      }
    }
    if(now-last>=950){
      q('fps').textContent=document.hidden||!ready?'—':Math.round(frames*1000/(now-last))+' fps';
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
  await loadModels({slots,catalogURL:new URL('../catalog.json',import.meta.url),onChange:updateProgress});
}
