import * as THREE from 'three';
import {loadAsset} from './assets.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';

export function createStructure({dialog,exhibit,onMode=()=>{}}){
  const q=id=>dialog.querySelector('#'+id);
  const viewport=q('structure-canvas');
  const modes=q('structure-modes');
  const list=q('structure-parts');
  const models=new Map();
  const poses=new Map();
  const selectedParts=new Map(exhibit.parts.map(part=>[part.id,{visible:true,highlight:false}]));
  let view=exhibit.views[0].id;
  let entry=null;
  let renderer,scene,camera,controls,observer,returnFocus;
  let revision=0;
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
  const button=(label,cls)=>{
    const node=document.createElement('button');
    node.type='button';
    node.textContent=label;
    node.className=cls;
    return node;
  };
  q('structure-title').textContent=exhibit.label;
  q('structure-notice').textContent=exhibit.notice;

  function storePose(){
    if(!camera||!entry) return;
    poses.set(view,{position:camera.position.clone(),target:controls.target.clone()});
  }
  function resize(){
    const w=Math.max(1,viewport.clientWidth),h=Math.max(1,viewport.clientHeight);
    renderer.setSize(w,h,false);
    camera.aspect=w/h;
    camera.updateProjectionMatrix();
  }
  function startRenderer(){
    renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
    renderer.setClearColor(0x000000,0);
    renderer.outputColorSpace=THREE.SRGBColorSpace;
    renderer.toneMapping=THREE.ACESFilmicToneMapping;
    renderer.domElement.setAttribute('aria-label','颈椎模型，可鼠标拖动旋转');
    renderer.domElement.setAttribute('role','img');
    viewport.prepend(renderer.domElement);
    camera=new THREE.PerspectiveCamera(36,1,.025,60);
    controls=new OrbitControls(camera,renderer.domElement);
    controls.enableDamping=!reducedMotion.matches;
    controls.minDistance=1.7;
    controls.maxDistance=16;
    scene=new THREE.Scene();
    scene.add(new THREE.HemisphereLight('#fff2e9','#c5addb',2.35));
    const key=new THREE.DirectionalLight('#fff0df',2.4);
    key.position.set(3,5,6);
    const fill=new THREE.DirectionalLight('#dfd3ff',1.0);
    fill.position.set(-4,3,-3);
    scene.add(key,fill);
    observer=new ResizeObserver(resize);
    observer.observe(viewport);
    resize();
    renderer.setAnimationLoop(()=>{
      controls.update();
      renderer.render(scene,camera);
    });
  }
  function applyPose(pose){
    camera.position.copy(pose?.position??new THREE.Vector3(2.75,1.82,4.27));
    controls.target.copy(pose?.target??new THREE.Vector3());
    controls.update();
  }
  async function load(definition){
    if(models.has(definition.id)) return models.get(definition.id);
    const model=await loadAsset(definition.asset);
    const bounds=new THREE.Box3().setFromObject(model);
    const size=bounds.getSize(new THREE.Vector3());
    if(bounds.isEmpty()||!Number.isFinite(Math.max(size.x,size.y,size.z))) throw new Error('模型几何无法定位');
    const wrapper=new THREE.Group();
    model.position.sub(bounds.getCenter(new THREE.Vector3()));
    wrapper.add(model);
    wrapper.scale.setScalar(2.2/Math.max(size.x,size.y,size.z));
    const partMeshes=new Map();
    if(definition.id==='exploded') for(const part of exhibit.parts){
      const nodes=part.nodes.map(name=>model.getObjectByName(name));
      if(nodes.some(node=>!node?.isMesh)) throw new Error('拆解模型缺少部件 '+part.label);
      partMeshes.set(part.id,nodes.map(mesh=>{
        const normal=mesh.material;
        const highlighted=normal.clone();
        highlighted.emissive.set(part.accent);
        highlighted.emissiveIntensity=.48;
        return {mesh,normal,highlighted};
      }));
    }
    const loaded={wrapper,partMeshes};
    models.set(definition.id,loaded);
    return loaded;
  }
  function reflectParts(){
    if(!entry) return;
    for(const [id,meshes] of entry.partMeshes){
      const settings=selectedParts.get(id);
      for(const {mesh,normal,highlighted} of meshes){
        mesh.visible=settings.visible;
        mesh.material=settings.highlight?highlighted:normal;
      }
    }
    for(const row of list.querySelectorAll('[data-part]')){
      const {visible,highlight}=selectedParts.get(row.dataset.part);
      row.querySelector('input').checked=visible;
      const control=row.querySelector('button');
      control.disabled=!visible;
      control.setAttribute('aria-pressed',String(highlight));
    }
  }
  function buildParts(){
    list.replaceChildren();
    if(view!=='exploded'||!entry){
      const text=document.createElement('p');
      text.className='structure-help';
      text.textContent='切换到拆解展示后，可以分别显隐和高亮三个部件。';
      list.append(text);
      return;
    }
    for(const part of exhibit.parts){
      const row=document.createElement('div');
      row.className='part-row';
      row.dataset.part=part.id;
      const label=document.createElement('label');
      const input=document.createElement('input');
      input.type='checkbox';
      input.setAttribute('aria-label','显示'+part.label);
      input.onchange=()=>{
        const settings=selectedParts.get(part.id);
        settings.visible=input.checked;
        if(!input.checked) settings.highlight=false;
        reflectParts();
      };
      label.append(input,part.label);
      const high=button('高亮','part-highlight');
      high.setAttribute('aria-label','高亮'+part.label);
      high.onclick=()=>{
        const settings=selectedParts.get(part.id);
        settings.highlight=!settings.highlight;
        reflectParts();
      };
      row.append(label,high);
      list.append(row);
    }
    reflectParts();
  }
  async function choose(id){
    const token=++revision;
    storePose();
    if(entry) scene.remove(entry.wrapper);
    entry=null;
    view=id;
    const definition=exhibit.views.find(item=>item.id===id);
    q('structure-description').textContent=definition.description;
    q('structure-status').textContent='正在加载模型…';
    q('structure-reset').disabled=true;
    for(const control of modes.querySelectorAll('button')) control.setAttribute('aria-pressed',String(control.dataset.structureView===view));
    buildParts();
    try{
      const result=await load(definition);
      if(token!==revision||!dialog.open) return;
      entry=result;
      scene.add(entry.wrapper);
      applyPose(poses.get(view));
      q('structure-status').textContent='';
      q('structure-reset').disabled=false;
      buildParts();
    }catch(error){
      if(token===revision) q('structure-status').textContent=error.message+'。可切换模式或返回讨论。';
    }
  }
  for(const definition of exhibit.views){
    const control=button(definition.label,'structure-mode');
    control.dataset.structureView=definition.id;
    control.onclick=()=>choose(definition.id);
    modes.append(control);
  }
  q('structure-close').onclick=()=>dialog.close();
  q('structure-reset').onclick=()=>{if(entry){applyPose();storePose();}};
  function release(){
    ++revision;
    storePose();
    entry=null;
    if(renderer){
      renderer.setAnimationLoop(null);
      observer.disconnect();
      controls.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
      renderer=null;
    }
    onMode(false);
    if(returnFocus?.isConnected) returnFocus.focus({preventScroll:true});
  }
  dialog.addEventListener('close',release);
  const open=source=>{
    if(dialog.open) return;
    returnFocus=source?.focus?source:document.activeElement;
    dialog.showModal();
    onMode(true);
    try{
      startRenderer();
      choose(view);
    }catch{
      q('structure-status').textContent='无法初始化结构观察。请返回讨论场景后重试。';
    }
  };
  open.dispose=()=>{
    dialog.removeEventListener('close',release);
    if(dialog.open) dialog.close();
    if(renderer) release();
  };
  return open;
}

export function createStructureDialog(){
  const template=document.createElement('template');
  template.innerHTML=`<dialog id="structure-dialog" class="structure-dialog" aria-labelledby="structure-title">
  <div class="structure-header">
    <div><p class="kicker">颈椎教学演示</p><h2 id="structure-title">结构观察</h2></div>
    <button type="button" class="action" id="structure-close" autofocus>返回讨论场景</button>
  </div>
  <p id="structure-notice" class="structure-notice"></p>
  <div class="structure-grid">
    <div id="structure-canvas" class="structure-canvas"><p id="structure-status" role="status"></p></div>
    <div class="structure-controls">
      <nav id="structure-modes" aria-label="观察模式"></nav>
      <p id="structure-description"></p>
      <div id="structure-parts" aria-label="颈椎部件"></div>
      <button type="button" class="action" id="structure-reset">复位视角</button>
      <p class="structure-help">拖动旋转 · 滚轮缩放</p>
    </div>
  </div>
</dialog>`;
  const dialog=template.content.firstElementChild;
  document.body.append(dialog);
  return dialog;
}
