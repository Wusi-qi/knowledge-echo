import {lightRanges,validateConfig} from './config.js';

const field=(id,label,value,min,max,step)=>{
  return '<label class="field" for="'+id+'">'+label+'<input id="'+id+'" type="number" min="'+min+'" max="'+max+'" step="'+step+'" value="'+value+'"></label>';
};

export function bindPanel({specs,slots,getConfig,applyConfig,setAsset,setLight,camera}){
  const q=id=>document.getElementById(id);
  const list=q('asset-list');
  const transform=q('transform');
  const lighting=q('lighting-panel');
  const message=q('message');
  const rows=new Map();
  let selected=getConfig().assets[0].id;
  const current=id=>getConfig().assets.find(entry=>entry.id===id);
  const names=['X','Y','Z'];
  const lightLabels={ambient:'环境光',key:'主光',fill:'补光',shadowOpacity:'投影浓度'};
  function reflect(){
    for(const [id,row] of rows){
      row.button.setAttribute('aria-pressed',String(id===selected));
      row.checkbox.checked=current(id).visible;
    }
  }
  for(const {id} of getConfig().assets){
    const row=document.createElement('div');
    row.className='asset';
    row.innerHTML='<button type="button" data-model="'+id+'">'+specs[id].label+'<small></small></button>'+
      '<label class="toggle"><input type="checkbox" aria-label="显示'+specs[id].label+'">显示</label>';
    const button=row.querySelector('button');
    const checkbox=row.querySelector('input');
    rows.set(id,{button,checkbox,status:button.querySelector('small')});
    button.onclick=()=>selectAsset(id);
    checkbox.onchange=()=>{
      const entry=current(id);
      entry.visible=checkbox.checked;
      setAsset(entry);
    };
    list.append(row);
  }

  function watchNumber(input,update){
    let lastValue=input.value;
    const valid=()=>Number.isFinite(input.valueAsNumber)&&input.checkValidity();
    input.addEventListener('input',()=>{
      if(!valid()) return;
      lastValue=input.value;
      update(input.valueAsNumber);
    });
    input.addEventListener('change',()=>{
      if(!valid()) input.value=lastValue;
    });
  }
  function renderTransform(){
    const entry=current(selected);
    transform.innerHTML='<h2>'+specs[selected].label+'</h2><p class="group-title">位置 · 相对书页</p><div class="fields">'+
      names.map((axis,i)=>field('position-'+i,'位置 '+axis,entry.position[i],-30,30,.01)).join('')+
      '</div><p class="group-title">旋转 · 度</p><div class="fields">'+
      names.map((axis,i)=>field('rotation-'+i,'旋转 '+axis,entry.rotation[i],-360,360,1)).join('')+
      '</div><p class="group-title">比例</p><div class="fields">'+field('model-scale','统一缩放',entry.scale,.05,5,.01)+'</div>';
    for(const kind of ['position','rotation']){
      names.forEach((_,i)=>watchNumber(q(kind+'-'+i),value=>{entry[kind][i]=value;setAsset(entry);}));
    }
    watchNumber(q('model-scale'),value=>{entry.scale=value;setAsset(entry);});
  }

  function renderLighting(){
    const {lighting:values}=getConfig();
    lighting.innerHTML='<h2>镜头</h2><div class="light-fields">'+field('camera-fov','视野角度',camera.settings().fov,20,65,1)+'</div>'+
      '<p class="group-title">光影</p><div class="light-fields">'+
      Object.entries(lightRanges).map(([key,limits])=>field('light-'+key,lightLabels[key],values[key],...limits,.01)).join('')+
      '<label class="toggle"><input type="checkbox" id="shadows" '+(values.shadows?'checked':'')+'>启用阴影</label></div>';
    watchNumber(q('camera-fov'),camera.setFov);
    for(const key of Object.keys(lightRanges)){
      watchNumber(q('light-'+key),value=>{values[key]=value;setLight(values);});
    }
    q('shadows').onchange=event=>{values.shadows=event.target.checked;setLight(values);};
  }
  reflect();
  renderTransform();
  renderLighting();
  function showPanel(key){
    const assets=key==='assets';
    q('assets-panel').hidden=!assets;
    lighting.hidden=assets;
    for(const button of document.querySelectorAll('[data-panel]')) button.setAttribute('aria-pressed',String(button.dataset.panel===key));
  }
  function selectAsset(id){
    selected=id;
    showPanel('assets');
    reflect();
    renderTransform();
  }
  for(const button of document.querySelectorAll('[data-panel]')) button.onclick=()=>showPanel(button.dataset.panel);
  for(const button of document.querySelectorAll('button[data-view]')) button.onclick=()=>camera.preset(button.dataset.view);
  q('reset').onclick=camera.reset;
  q('export').onclick=()=>{
    const data={...getConfig(),camera:camera.settings()};
    const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)+'\n'],{type:'application/json'}));
    const anchor=document.createElement('a');
    anchor.href=url;
    anchor.download='knowledge-echo-scene.json';
    anchor.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
    message.textContent='已导出场景配置。';
  };
  q('config-input').onchange=async event=>{
    const input=event.currentTarget;
    const file=input.files[0];
    if(!file) return;
    try{
      if(file.size>128000) throw new Error('配置文件不能超过 128 KB。');
      const config=validateConfig(JSON.parse(await file.text()));
      applyConfig(config);
      reflect();
      renderTransform();
      renderLighting();
      message.textContent='已应用场景配置。';
    }catch(error){
      message.textContent='导入失败 · '+error.message;
    }finally{
      input.value='';
    }
  };
  return {selectAsset,updateStatus(slot){
    const row=rows.get(slot.id);
    row.button.dataset.status=slot.status;
    row.button.title=slot.error||'';
    row.status.textContent=slot.status==='loaded'?'':slot.status==='failed'?'回退':slot.status==='loading'?slot.progress+'%':'';
  }};
}
