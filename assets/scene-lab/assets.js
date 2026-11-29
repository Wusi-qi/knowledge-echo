import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

const loader=new GLTFLoader();
const catalogURL=new URL('../catalog.json',import.meta.url);
let catalog;
const pending=[];
const records=new Map();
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
    const url=new URL(asset.path,catalogURL);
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
    records.delete(record.id);
    record.reject(error);
  }finally{
    active--;
    pump();
  }
}

export async function loadAsset(id,onProgress){
  let record=records.get(id);
  if(!record){
    record={id,complete:false,progress:0,listeners:new Set()};
    record.promise=new Promise((resolve,reject)=>Object.assign(record,{resolve,reject}));
    records.set(id,record);
    pending.push(record);
    pump();
  }
  if(onProgress&&!record.complete){
    record.listeners.add(onProgress);
    onProgress(record.progress);
  }
  try{
    return (await record.promise).clone(true);
  }finally{
    record.listeners.delete(onProgress);
  }
}

export function warmAssets(ids){
  return Promise.allSettled(ids.map(id=>loadAsset(id)));
}
