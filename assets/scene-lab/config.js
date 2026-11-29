import {assetSpecs} from './models.js';

const bounded = (number, min, max) => typeof number==='number'&&Number.isFinite(number)&&number>=min&&number<=max;
const vector = (value, min, max) => Array.isArray(value)&&value.length===3&&value.every(n=>bounded(n,min,max));
export const lightRanges = {ambient:[0,5],key:[0,8],fill:[0,5],shadowOpacity:[0,0.8]};

export function validateConfig(config) {
  if(config?.version!==1) throw new Error('需要版本为 1 的场景配置。');
  const {camera,lighting,assets}=config;
  if(!camera||!['perspective','front','top','custom'].includes(camera.view)||!vector(camera.position,-150,150)||
     !vector(camera.target,-35,35)||!bounded(camera.fov,20,65)||
     Math.hypot(...camera.position.map((v,i)=>v-camera.target[i]))<0.5) throw new Error('镜头参数无效。');
  if(!lighting||typeof lighting.shadows!=='boolean'||
     Object.entries(lightRanges).some(([name,limits])=>!bounded(lighting[name],...limits))) throw new Error('光影参数无效。');
  if(!Array.isArray(assets)||assets.length!==Object.keys(assetSpecs).length||
     new Set(assets.map(asset=>asset?.id)).size!==assets.length) throw new Error('配置需要完整的八个场景资产。');
  for(const asset of assets){
    if(!asset||!Object.hasOwn(assetSpecs,asset.id)||typeof asset.visible!=='boolean'||!vector(asset.position,-30,30)||
       !vector(asset.rotation,-360,360)||!bounded(asset.scale,.05,5)) throw new Error('资产变换参数无效。');
  }
  return {
    version:1,
    camera:{view:camera.view,position:[...camera.position],target:[...camera.target],fov:camera.fov},
    lighting:Object.fromEntries(['shadows',...Object.keys(lightRanges)].map(key=>[key,lighting[key]])),
    assets:assets.map(({id,visible,position,rotation,scale})=>({id,visible,position:[...position],rotation:[...rotation],scale}))
  };
}
