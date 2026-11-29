import * as THREE from 'three';

export function createLighting(scene, renderer) {
  const hemi=new THREE.HemisphereLight('#fff2e6','#c4afd4',1.86);
  scene.add(hemi);
  const sun=new THREE.DirectionalLight('#fff2df',2.30);
  sun.position.set(-5.5,13,5.2);
  sun.target.position.set(0,.5,0);
  sun.castShadow=true;
  sun.shadow.mapSize.set(2048,2048);
  Object.assign(sun.shadow.camera,{left:-10,right:10,top:9,bottom:-9,near:.5,far:28});
  sun.shadow.bias=-.0004;
  sun.shadow.normalBias=.028;
  sun.shadow.radius=5;
  sun.shadow.blurSamples=8;
  scene.add(sun,sun.target);
  const fill=new THREE.DirectionalLight('#e8dcff',.78);
  fill.position.set(6,5,3);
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

export function createContactShadows(scene, slots, surfaceHeight){
  const side=64;
  const pixels=new Uint8Array(side*side*4);
  for(let y=0;y<side;y++){
    for(let x=0;x<side;x++){
      const radius=Math.hypot((x+.5)/side*2-1,(y+.5)/side*2-1);
      const i=(y*side+x)*4;
      pixels.fill(255,i,i+3);
      pixels[i+3]=Math.round(255*Math.max(0,1-radius*radius)**2.8);
    }
  }
  const texture=new THREE.DataTexture(pixels,side,side,THREE.RGBAFormat);
  texture.minFilter=THREE.LinearFilter;
  texture.magFilter=THREE.LinearFilter;
  texture.needsUpdate=true;
  const geometry=new THREE.PlaneGeometry(1,1);
  const shadows=new Map();
  let settings;
  for(const {id} of slots.values()){
    const material=new THREE.MeshBasicMaterial({
      map:texture,color:'#69516f',transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1
    });
    const shadow=new THREE.Mesh(geometry,material);
    shadow.visible=false;
    scene.add(shadow);
    shadows.set(id,shadow);
  }
  function update(slot){
    const shadow=shadows.get(slot.id);
    const height=surfaceHeight(slot.id);
    const lift=Math.max(0,slot.group.position.y-height);
    const reveal=slot.reveal??1;
    shadow.visible=!!settings?.shadows&&slot.group.visible&&!!slot.footprint&&lift<.45&&reveal>0;
    if(!shadow.visible) return;
    const [width,depth]=slot.footprint;
    const scale=slot.group.scale.x*reveal;
    shadow.scale.set(width*scale*1.3,depth*scale*1.4,1);
    shadow.position.set(slot.group.position.x,height+.004,slot.group.position.z);
    shadow.rotation.set(-Math.PI/2,slot.group.rotation.y,0,'YXZ');
    shadow.material.opacity=settings.shadowOpacity*.84*(1-lift/.45)*reveal;
  }
  return {
    update,
    configure(next){
      settings=next;
      for(const slot of slots.values()) update(slot);
    }
  };
}
