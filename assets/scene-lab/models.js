import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { paperTop, discussionTop, exhibitTop } from './book.js';

export const assetSpecs = {
  author_tripo: { label:'答主', height:2.08, surface:discussionTop, receiveShadow:false },
  commenter_a_tripo: { label:'评论者 A', height:1.98, surface:discussionTop },
  commenter_b_tripo: { label:'评论者 B', height:1.99, surface:discussionTop },
  discussion_table_tripo: { label:'讨论桌', height:.97, surface:discussionTop },
  chair_tripo: { label:'靠背椅', height:1.10, surface:discussionTop },
  commenter_stool_tripo: { label:'评论者凳', height:.55, surface:discussionTop },
  plant_tripo: { label:'窗边绿植', height:1.54 },
  cervical_spine_demo: { label:'颈椎教学模型', height:2.37, surface:exhibitTop }
};

export const surfaceHeight = id => assetSpecs[id].surface ?? paperTop;

export function setTransform(group, settings) {
  const [x,y,z]=settings.position;
  group.position.set(x,surfaceHeight(settings.id)+y,z);
  group.rotation.fromArray(settings.rotation.map(THREE.MathUtils.degToRad));
  group.scale.setScalar(settings.scale);
  group.visible=settings.visible;
}

function seatModel(model, {height,receiveShadow=true}) {
  const world=new THREE.Box3().setFromObject(model);
  if(world.isEmpty()) throw new Error('模型未包含可定位的几何');
  const size=world.getSize(new THREE.Vector3());
  if(!Number.isFinite(size.y)||size.y<=0) throw new Error('模型包围盒无效');
  const center=world.getCenter(new THREE.Vector3());
  const centered=new THREE.Group();
  centered.add(model);
  model.position.sub(new THREE.Vector3(center.x,world.min.y,center.z));
  centered.scale.setScalar(height/size.y);
  centered.userData.footprint=[size.x*height/size.y,size.z*height/size.y];
  model.traverse(node=>{
    if(!node.isMesh) return;
    node.castShadow=true;
    // The author is one mesh. Skipping reception removes its hairline self-shadow
    // artifacts while keeping its silhouette in the scene's shadow map.
    node.receiveShadow=receiveShadow;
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
      slot.presentation.add(placeholder(assetSpecs[slot.id].height));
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
        const fitted=seatModel(scene,assetSpecs[slot.id]);
        slot.footprint=fitted.userData.footprint;
        slot.presentation.add(fitted);
        onChange(slot,'loaded',100);
      }catch(error){
        slot.presentation.add(placeholder(assetSpecs[slot.id].height));
        onChange(slot,'failed',0,error.message);
      }
    }
  }
  await Promise.all(Array.from({length:concurrency},worker));
}
