import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

const loader=new GLTFLoader();
const catalogURL=new URL('../catalog.json',import.meta.url);
let catalog,variants,decoder;
const pending=[];
const records=new Map();
const rejectedVariants=new Set();
let active=0;
function entries(){
  return catalog??=fetch(catalogURL).then(async response=>{
    if(!response.ok) throw new Error('资产目录 HTTP '+response.status);
    return new Map((await response.json()).assets.map(asset=>[asset.id,asset]));
  }).catch(error=>{catalog=undefined;throw error;});
}

function pump(){
  while(active<3&&pending.length){
    const record=pending.shift();
    active++;
    void run(record);
  }
}

async function run(record){
  try{
    const asset=(await entries()).get(record.id);
    if(asset?.format!=='glb'||!asset.path?.startsWith('models/imported/')) throw new Error('目录缺少入库 GLB');
    let path=asset.path;
    if(record.optimized){
      variants??=fetch(new URL('./product-assets.json',import.meta.url)).then(r=>r.ok?r.json():null).catch(()=>null);
      const candidate=(await variants)?.assets?.[record.id]?.path;
      if(candidate){
        try{
          decoder??=import('three/addons/libs/meshopt_decoder.module.js').then(({MeshoptDecoder})=>MeshoptDecoder);
          loader.setMeshoptDecoder(await decoder);
          path=candidate;
          record.usingVariant=true;
        }catch{decoder=undefined;}
      }
    }
    const url=new URL(path,catalogURL);
    const start=performance.now();
    let transferred;
    const gltf=await loader.loadAsync(url.href,event=>{
      if(event.lengthComputable&&event.total>0){
        record.progress=Math.min(99,Math.round(event.loaded/event.total*99));
        for(const notify of record.listeners) notify(record.progress);
        if(event.loaded>=event.total) transferred=performance.now();
      }
    });
    performance.measure('knowledge-echo:asset:'+record.id, {start,end:performance.now()});
    if(transferred!==undefined){
      performance.measure('knowledge-echo:transfer:'+record.id,{start,end:transferred});
      performance.measure('knowledge-echo:decode:'+record.id,{start:transferred,end:performance.now()});
    }
    record.complete=true;
    record.resolve(gltf.scene);
  }catch(error){
    if(record.usingVariant) rejectedVariants.add(record.id);
    records.delete(record.key);
    record.reject(error);
  }finally{
    active--;
    pump();
  }
}

export async function loadAsset(id,onProgress,optimized=false){
  if(optimized&&rejectedVariants.has(id)) return loadAsset(id,onProgress,false);
  const key=(optimized?'web:':'source:')+id;
  let record=records.get(key);
  if(!record){
    record={id,key,optimized,complete:false,progress:0,listeners:new Set()};
    record.promise=new Promise((resolve,reject)=>Object.assign(record,{resolve,reject}));
    records.set(key,record);
    pending.push(record);
    pump();
  }
  if(onProgress&&!record.complete){
    record.listeners.add(onProgress);
    onProgress(record.progress);
  }
  try{
    return (await record.promise).clone(true);
  }catch(error){
    if(record.usingVariant) return loadAsset(id,onProgress,false);
    throw error;
  }finally{
    record.listeners.delete(onProgress);
  }
}

export function warmAssets(ids){
  return Promise.allSettled(ids.map(id=>loadAsset(id,undefined,true)));
}
