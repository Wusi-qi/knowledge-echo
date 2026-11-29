import * as THREE from 'three';

export function createLighting(scene, renderer) {
  const hemi=new THREE.HemisphereLight('#fff4ed','#c3a8db',1.9);
  scene.add(hemi);
  const sun=new THREE.DirectionalLight('#fff1dd',3.2);
  sun.position.set(-4.6,14,6);
  sun.target.position.set(0,.5,0);
  sun.castShadow=true;
  sun.shadow.mapSize.set(2048,2048);
  Object.assign(sun.shadow.camera,{left:-10,right:10,top:9,bottom:-9,near:.5,far:28});
  sun.shadow.bias=-.0004;
  sun.shadow.normalBias=.028;
  sun.shadow.radius=4;
  sun.shadow.blurSamples=8;
  scene.add(sun,sun.target);
  const fill=new THREE.DirectionalLight('#e4d6ff',1.0);
  fill.position.set(6,6,-6);
  scene.add(fill);

  const floor=new THREE.Mesh(new THREE.PlaneGeometry(120,120),new THREE.ShadowMaterial({color:'#644e78',opacity:.23}));
  floor.rotation.x=-Math.PI/2;
  floor.position.y=.008;
  floor.receiveShadow=true;
  scene.add(floor);

  return settings=>{
    hemi.intensity=settings.ambient;
    sun.intensity=settings.key;
    fill.intensity=settings.fill;
    floor.material.opacity=settings.shadowOpacity;
    sun.castShadow=settings.shadows;
    renderer.shadowMap.enabled=settings.shadows;
    renderer.shadowMap.needsUpdate=true;
    floor.visible=settings.shadows;
  };
}
