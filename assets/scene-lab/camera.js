import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';

export function createCamera(viewport, renderer, defaults, onView) {
  const camera=new THREE.PerspectiveCamera(defaults.fov,1,.1,160);
  const controls=new OrbitControls(camera,renderer.domElement);
  controls.enableDamping=true;
  controls.dampingFactor=.085;
  controls.minDistance=4;
  controls.maxDistance=52;
  controls.maxPolarAngle=Math.PI*.53;
  let view=defaults.view;
  let fov=defaults.fov;
  let initial;
  function resize(){
    const width=viewport.clientWidth;
    const height=Math.max(1,renderer.domElement.clientHeight);
    if(!width) return;
    renderer.setSize(width,height,false);
    camera.aspect=width/height;
    camera.fov=THREE.MathUtils.radToDeg(2*Math.atan(Math.tan(THREE.MathUtils.degToRad(fov/2))*Math.max(1,1.39/camera.aspect)));
    camera.updateProjectionMatrix();
  }
  function apply(settings){
    const damping=controls.enableDamping;
    controls.enableDamping=false;
    controls.update();
    controls.target.fromArray(settings.target);
    camera.position.fromArray(settings.position);
    fov=settings.fov;
    controls.update();
    controls.enableDamping=damping;
    view=settings.view;
    renderer.domElement.setAttribute('data-view',view);
    resize();
    onView(view,fov);
  }
  function preview(settings){
    camera.position.fromArray(settings.position);
    controls.target.fromArray(settings.target);
    camera.lookAt(controls.target);
    if(fov!==settings.fov){
      fov=settings.fov;
      resize();
    }
    if(view!=='custom'){
      view='custom';
      renderer.domElement.dataset.view=view;
      onView(view,fov);
    }
  }
  controls.addEventListener('start',()=>{initial=[camera.position.clone(),controls.target.clone()];});
  controls.addEventListener('end',()=>{
    if(initial&&(camera.position.distanceToSquared(initial[0])+controls.target.distanceToSquared(initial[1])>0.00001)){
      view='custom';
      renderer.domElement.setAttribute('data-view',view);
      onView(view,fov);
    }
  });
  const presets={
    perspective:defaults,
    front:{...defaults,view:'front',position:[0,4.6,14.8]},
    top:{...defaults,view:'top',position:[0,15.9,.02]}
  };
  const observer=new ResizeObserver(resize);
  observer.observe(viewport);
  apply(defaults);
  return {
    camera,controls,apply,preview,
    dispose(){observer.disconnect();controls.dispose();},
    suspend(){observer.disconnect();controls.enabled=false;},
    resume(){controls.enabled=true;observer.observe(viewport);resize();},
    rotate:angle=>{
      camera.position.sub(controls.target).applyAxisAngle(camera.up,angle).add(controls.target);
      controls.update();
    },
    zoom:factor=>{camera.position.sub(controls.target).multiplyScalar(factor).add(controls.target);controls.update();},
    preset:key=>apply({...presets[key],fov}),
    reset:()=>apply(defaults),
    setFov:value=>{fov=value;resize();},
    settings:()=>({view,position:camera.position.toArray(),target:controls.target.toArray(),fov})
  };
}
