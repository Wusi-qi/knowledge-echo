import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { paperTop } from './book.js';

export const assetSpecs = {
  author_tripo: { label:'答主', height:1.94, onRug:true },
  commenter_a_tripo: { label:'评论者 A', height:1.83, onRug:true },
  commenter_b_tripo: { label:'评论者 B', height:1.87, onRug:true },
  discussion_table_tripo: { label:'讨论桌', height:1.03, onRug:true },
  chair_tripo: { label:'靠背椅', height:1.14, onRug:true },
  commenter_stool_tripo: { label:'评论者凳', height:.60, onRug:true },
  plant_tripo: { label:'窗边绿植', height:1.54 },
  cervical_spine_demo: { label:'颈椎教学模型', height:2.21 }
};

export function setTransform(group, settings) {
  const [x,y,z]=settings.position;
  const spec=assetSpecs[settings.id];
  group.position.set(x,paperTop+(spec.onRug?.042:0)+y,z);
  group.rotation.fromArray(settings.rotation.map(THREE.MathUtils.degToRad));
  group.scale.setScalar(settings.scale);
  group.visible=settings.visible;
}

function seatModel(model, height) {
  const world=new THREE.Box3().setFromObject(model);
  if(world.isEmpty()) throw new Error('模型未包含可定位的几何');
  const size=world.getSize(new THREE.Vector3());
  if(!Number.isFinite(size.y)||size.y<=0) throw new Error('模型包围盒无效');
  const center=world.getCenter(new THREE.Vector3());
  const centered=new THREE.Group();
  centered.add(model);
  model.position.sub(new THREE.Vector3(center.x,world.min.y,center.z));
  centered.scale.setScalar(height/size.y);
  model.traverse(node=>{
    if(!node.isMesh) return;
    node.castShadow=true;
    node.receiveShadow=true;
  });
  return centered;
}

function placeholder(height) {
  const proxy=new THREE.Mesh(
    new THREE.BoxGeometry(height*.60,height,height*.60),
    new THREE.MeshBasicMaterial({color:'#8a63c9',wireframe:true,transparent:true,opacity:.48})
  );
  proxy.position.y=height/2;
  return proxy;
}

export async function loadModels({slots,catalogURL,onChange,concurrency=3}) {
  let byID;
  try{
    const response=await fetch(catalogURL);
    if(!response.ok) throw new Error('资产目录 HTTP '+response.status);
    const {assets}=await response.json();
    byID=new Map(assets.map(entry=>[entry.id,entry]));
  }catch(error){
    for(const slot of slots.values()){
      slot.group.add(placeholder(assetSpecs[slot.id].height));
      onChange(slot,'failed',0,error.message);
    }
    return;
  }

  const loader=new GLTFLoader();
  const queue=[...slots.values()];
  async function worker(){
    while(queue.length){
      const slot=queue.shift();
      onChange(slot,'loading',0);
      try{
        const entry=byID.get(slot.id);
        if(entry?.format!=='glb'||!entry.path?.startsWith('models/imported/')) throw new Error('目录缺少入库 GLB');
        const {scene}=await loader.loadAsync(new URL(entry.path,catalogURL).href,event=>{
          if(event.lengthComputable) onChange(slot,'loading',Math.min(99,Math.round(99*event.loaded/event.total)));
        });
        slot.group.add(seatModel(scene,assetSpecs[slot.id].height));
        onChange(slot,'loaded',100);
      }catch(error){
        slot.group.add(placeholder(assetSpecs[slot.id].height));
        onChange(slot,'failed',0,error.message);
      }
    }
  }
  await Promise.all(Array.from({length:concurrency},worker));
}
