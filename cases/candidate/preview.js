import {nextPosition, edgePoints} from "./layout.js";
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
  const place=new Map([['root',{x:0,y:0}]]);
  $('entryKind').textContent=data.sources[0].type==='article'?'知乎文章 · 候选':'知乎问答 · 候选';
  $('question').textContent=data.title;$('baseline').href=url();
  for(const source of data.sources){
    element('h3',source.title,$('sources'));element('p',source.authorCandidate?'文稿所列候选作者：'+source.authorCandidate:'作者待确认',$('sources'));
    element('p','待核验 · 原文链接与段落位置尚未提供',$('sources'));
  }
  element('h3','待补充',$('sources'));const missing=element('ul','',$('sources'));
  for(const item of data.missing)element('li',item,missing);
  const expanded=new Set(['root']), cards=new Map(), sizes=new Map();
  const stage=$('stage');
  let active='root',view='original',x=0,y=0,z=1,drag=null,ignoreClick=false,extensionAdded=false;
  const transform=()=>{$('world').style.transform='translate('+x+'px,'+y+'px) scale('+z+')';};
  function zoom(factor,px=stage.clientWidth/2,py=stage.clientHeight/2){
    const next=Math.max(.15,Math.min(2.5,z*factor)),ratio=next/z;
    x=px+(x-px)*ratio;y=py+(y-py)*ratio;z=next;transform();
  }
  function center(node){
    const p=place.get(node);
    x=stage.clientWidth/2-p.x*z;y=stage.clientHeight/2-p.y*z;transform();
  }
  function reset(){z=1;center('root');}
  function fit(){
    const boxes=[...cards.keys()].map(box);
    const left=Math.min(...boxes.map(b=>b.x-b.w/2)),right=Math.max(...boxes.map(b=>b.x+b.w/2));
    const top=Math.min(...boxes.map(b=>b.y-b.h/2)),bottom=Math.max(...boxes.map(b=>b.y+b.h/2));
    z=Math.min(1,(stage.clientWidth-36)/(right-left),(stage.clientHeight-36)/(bottom-top));
    x=(stage.clientWidth-(left+right)*z)/2;y=(stage.clientHeight-(top+bottom)*z)/2;transform();
  }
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
    const actions=element('div','',panel);actions.className='branch-tools';
    element('button','定位此节点',actions).onclick=()=>center(n.id);
    if(children(n).length){
      const button=element('button',expanded.has(n.id)?'折叠下级':'展开下级',actions);button.setAttribute('aria-expanded',String(expanded.has(n.id)));button.onclick=()=>toggle(n);
    }
    const target=componentNodes[id][n.component];
    if(target){const link=element('a','打开已有组件 ›',element('p','',panel));link.href=url(target);link.target='_blank';link.rel='noopener';element('p','独立打开正式基线组件，素材仅供教学演示。',panel);}
    else if(n.kind==='explanation')element('p','呈现方式：图文说明。',panel);
  }
  const box=id=>({...place.get(id),...sizes.get(id)});
  const parents=n=>n.parents.length?n.parents:['root'];
  let edges=[];
  function paint(){
    for(const [id,button] of cards){
      const {x,y,w,h}=box(id);
      button.style.left=(x-w/2)+'px';button.style.top=(y-h/2)+'px';
    }
    for(const {from,to,line} of edges){
      const [a,b]=edgePoints(box(from),box(to));
      for(const [key,value] of Object.entries({x1:a.x,y1:a.y,x2:b.x,y2:b.y}))line.setAttribute(key,value);
    }
  }
  function render(){
    if(!visible(map.get(active)))active='root';
    const focused=document.activeElement.dataset.node;
    $('nodes').replaceChildren();$('edges').replaceChildren();
    cards.clear();edges=[];
    for(const n of all.filter(visible)){
      const node=element('button',n.title,$('nodes'));
      node.className='node';node.dataset.kind=n.kind;node.dataset.node=n.id;
      node.setAttribute('aria-pressed',String(n.id===active));
      node.onclick=()=>{select(n);};
      cards.set(n.id,node);
      sizes.set(n.id,{w:node.offsetWidth,h:node.offsetHeight});
      if(n!==root)for(const p of parents(n)){
        if(!cards.has(p)||!expanded.has(p))continue;
        const line=document.createElementNS('http://www.w3.org/2000/svg','line');
        line.dataset.from=p;line.dataset.to=n.id;
        if(n.id===active||p===active)line.dataset.active='';
        $('edges').append(line);
        edges.push({from:p,to:n.id,line});
      }
    }
    const roots=all.filter(n=>n!==root&&!n.parents.length).map(n=>n.id);
    for(const id of cards.keys()){
      if(place.has(id))continue;
      const n=map.get(id),links=edges.filter(e=>e.to===id&&place.has(e.from));
      const occupied=[...cards.keys()].filter(k=>place.has(k)).map(box);
      const index=roots.indexOf(id);
      place.set(id,nextPosition(sizes.get(id),links.map(e=>box(e.from)),occupied,
        edges.filter(e=>place.has(e.from)&&place.has(e.to)).map(e=>edgePoints(box(e.from),box(e.to))),index,roots.length,
        n.kind==='extension'));
    }
    paint();detail(map.get(active));
    if(focused)cards.get(focused)?.focus({preventScroll:true});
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
  $('fit').onclick=fit;$('locate').onclick=()=>center(active);
  stage.addEventListener('wheel',e=>{
    e.preventDefault();
    const r=stage.getBoundingClientRect();
    zoom(e.deltaY<0?1.12:1/1.12,e.clientX-r.left,e.clientY-r.top);
  },{passive:false});
  stage.addEventListener('click',e=>{
    if(e.detail&&ignoreClick){e.stopPropagation();ignoreClick=false;}
  },true);
  stage.onpointerdown=e=>{
    if(e.button!==0||!e.isPrimary)return;
    ignoreClick=false;
    const node=e.target.closest('[data-node]')?.dataset.node;
    drag={pointer:e.pointerId,node,startX:e.clientX,startY:e.clientY,start:node?place.get(node):{x,y},moved:false};
  };
  stage.onpointermove=e=>{
    if(!drag||e.pointerId!==drag.pointer)return;
    const dx=e.clientX-drag.startX,dy=e.clientY-drag.startY;
    if(!drag.moved&&Math.hypot(dx,dy)<6)return;
    if(!drag.moved){
      drag.moved=true;stage.setPointerCapture(e.pointerId);stage.dataset.dragging='';
    }
    if(drag.node){place.set(drag.node,{x:drag.start.x+dx/z,y:drag.start.y+dy/z});paint();}
    else{x=drag.start.x+dx;y=drag.start.y+dy;transform();}
  };
  function endDrag(e){
    if(drag?.pointer!==e.pointerId)return;
    ignoreClick=drag.moved;drag=null;delete stage.dataset.dragging;
  }
  window.addEventListener('pointerup',endDrag);
  stage.onpointercancel=endDrag;stage.onlostpointercapture=endDrag;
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
