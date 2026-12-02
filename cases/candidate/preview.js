const $=id=>document.getElementById(id);
const query=new URLSearchParams(location.search);
const id=['cervical','photography','sleep'].includes(query.get('case'))?query.get('case'):'cervical';
const componentNodes={cervical:{structure:'structure'},photography:{aperture:'aperture',shutter:'shutter',iso:'iso'},sleep:{pressure:'pressure',rhythm:'rhythm',caffeine:'caffeine'}};
const coverage={covered:'已覆盖',partial:'暂定部分覆盖',uncovered:'未覆盖',unverified:'覆盖待核验'};
const element=(tag,value,parent)=>{const el=document.createElement(tag);el.textContent=value;parent?.append(el);return el;};
const url=(node)=>'./index.html?'+new URLSearchParams({casePreview:id,...(node?{labNode:node}:{})});
function draw(data){
  const root={id:'root',title:data.topic,kind:'root',parents:[],text:data.title};
  const all=[root,...data.nodes];
  const map=new Map(all.map(node=>[node.id,node]));
  const place=new Map(), depth=new Map(), counts=new Map();
  for(const node of all){
    const level=node===root?0:node.parents.length?1+Math.max(...node.parents.map(p=>depth.get(p))):1;
    depth.set(node.id,level);
    const index=counts.get(level)||0;
    place.set(node.id,[20+level*190,28+index*76]);counts.set(level,index+1);
  }
  $('entryKind').textContent=data.sources[0].type==='article'?'知乎文章 · 候选':'知乎问答 · 候选';
  $('question').textContent=data.title;$('baseline').href=url();
  for(const source of data.sources){
    element('h3',source.title,$('sources'));element('p',source.authorCandidate?'文稿所列候选作者：'+source.authorCandidate:'作者待确认',$('sources'));
    element('p','待核验 · 原文链接与段落位置尚未提供',$('sources'));
  }
  element('h3','待补充',$('sources'));const missing=element('ul','',$('sources'));
  for(const item of data.missing)element('li',item,missing);
  const expanded=new Set(['root']);let active='root',view='original',x=0,y=0,z=1,drag=null,extensionAdded=false;
  const transform=()=>{$('world').style.transform='translate('+x+'px,'+y+'px) scale('+z+')';};
  function zoom(factor){z=Math.max(.35,Math.min(1.8,z*factor));transform();}
  function reset(){x=0;y=0;z=Math.min(1,$('stage').clientWidth/380);transform();}
  function eligible(n){return n.kind!=='extension'||view==='personal'&&extensionAdded;}
  function visible(n){return n===root||eligible(n)&&(n.parents.length?n.parents:['root']).some(p=>expanded.has(p)&&visible(map.get(p)));}
  function children(n){return all.filter(item=>item!==root&&eligible(item)&&(item.parents.includes(n.id)||n===root&&!item.parents.length));}
  function toggle(n){if(expanded.has(n.id))expanded.delete(n.id);else expanded.add(n.id);render();}
  function select(n){active=n.id;render();}
  function detail(n){
    $('detail-title').textContent=n.title;const panel=$('detail');panel.replaceChildren();
    const label=n===root?'主题':n.kind==='question'?(n.intent==='explicit'?'原题明确疑惑':'推导疑惑')+' · '+coverage[n.coverage]:n.kind==='extension'?'其他回答候选 · 组件演示':'解释候选 · 原文待核验';
    element('span',label,panel).className='tag';element('p',n.text,panel);
    if(n.sourceRefs?.length)element('p','候选来源：'+data.sources.filter(s=>n.sourceRefs.includes(s.id)).map(s=>s.title).join('、'),panel);
    if(n.kind==='extension')element('p','来源归属仅供审核，未核验的候选片段尚未展示。',panel);
    if(n.parents.length>1)element('p','关联疑惑：'+n.parents.map(p=>map.get(p).title).join('、'),panel);
    if(children(n).length){
      const button=element('button',expanded.has(n.id)?'折叠下级':'展开下级',panel);button.setAttribute('aria-expanded',String(expanded.has(n.id)));button.onclick=()=>toggle(n);
    }
    const target=componentNodes[id][n.component];
    if(target){const link=element('a','打开已有组件 ›',element('p','',panel));link.href=url(target);link.target='_blank';link.rel='noopener';element('p','独立打开正式基线组件，素材仅供教学演示。',panel);}
    else if(n.kind==='explanation')element('p','呈现方式：图文说明。',panel);
  }
  function render(){
    if(!visible(map.get(active)))active='root';
    $('nodes').replaceChildren();$('edges').replaceChildren();
    for(const n of all.filter(visible)){
      const [left,top]=place.get(n.id);
      if(n!==root)for(const p of n.parents.length?n.parents:['root']){
        if(!visible(map.get(p))||!expanded.has(p))continue;
        const [px,py]=place.get(p),line=document.createElementNS('http://www.w3.org/2000/svg','line');
        for(const [key,value] of Object.entries({x1:px+158,y1:py+22,x2:left,y2:top+22}))line.setAttribute(key,value);
        $('edges').append(line);
      }
      const node=element('button',n.title,$('nodes'));
      node.className='node';node.dataset.kind=n.kind;node.dataset.node=n.id;
      node.style.left=left+'px';node.style.top=top+'px';
      node.setAttribute('aria-pressed',String(n.id===active));node.onclick=()=>{select(n);$('detail-title').tabIndex=-1;$('detail-title').focus({preventScroll:true});};
    }
    detail(map.get(active));
  }
  const extension=all.find(n=>n.kind==='extension');
  $('view').onchange=e=>{view=e.target.value;$('showExtension').hidden=view!=='personal'||!extension||extensionAdded;render();};
  $('showExtension').onclick=()=>{
    extensionAdded=true;$('showExtension').hidden=true;
    for(const parent of extension.parents)expanded.add(parent);
    expanded.add('root');active=extension.id;render();
    $('status').textContent='已加载预设演示节点。该节点没有经过检索或 AI 生成。';
  };
  $('plus').onclick=()=>zoom(1.15);$('minus').onclick=()=>zoom(1/1.15);$('reset').onclick=reset;
  const stage=$('stage');stage.onwheel=e=>{e.preventDefault();zoom(e.deltaY<0?1.12:1/1.12);};
  stage.onpointerdown=e=>{if(e.button!==0||e.target.closest('button'))return;drag=[e.clientX-x,e.clientY-y];stage.setPointerCapture(e.pointerId);};
  stage.onpointermove=e=>{if(!drag)return;x=e.clientX-drag[0];y=e.clientY-drag[1];transform();};
  stage.onlostpointercapture=()=>{drag=null;};
  stage.onkeydown=e=>{const movement={ArrowLeft:[35,0],ArrowRight:[-35,0],ArrowUp:[0,35],ArrowDown:[0,-35]}[e.key];if(!movement||e.target!==stage)return;e.preventDefault();x+=movement[0];y+=movement[1];transform();};
  $('ask').onsubmit=e=>{
    e.preventDefault();const input=e.currentTarget.querySelector('input'),question=input.value.trim();
    if(!question)return;
    const message='已记录待核验追问：'+question+'。暂无经核验的依据。';
    $('status').textContent=message;
    element('li',question,$('pending'));input.value='';
  };
  reset();render();
}
fetch(new URL(id+'.json',import.meta.url)).then(response=>{
  if(!response.ok)throw Error('load failed');
  return response.json();
}).then(draw).catch(()=>{$('status').textContent='候选配置暂不可用，请返回 Case Lab。';});
