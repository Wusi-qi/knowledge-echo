import * as THREE from 'three';
import {createBoard} from './board.js';

const linkURL=value=>{
  try{
    const url=new URL(value);
    return ['https:','http:'].includes(url.protocol)?url.href:null;
  }catch{return null;}
};
const element=(tag,cls,text)=>{
  const item=document.createElement(tag);
  if(cls) item.className=cls;
  if(text) item.textContent=text;
  return item;
};
const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
const overlap=(a,b)=>a.x<b.x+b.w+6&&a.x+a.w+6>b.x&&a.y<b.y+b.h+6&&a.y+a.h+6>b.y;

export function createDiscussion({config,configURL,layer,board,slots,specs,room,openExhibit,onSelect=()=>{}}){
  const updateBoard=createBoard(board,configURL);
  const canvas=layer.parentElement.querySelector('canvas');
  const speakers=new Map(config.speakers.map(speaker=>[speaker.asset,speaker]));
  const pins=new Map();
  let active=config.defaultSpeaker;
  const card=element('article','talk-card');
  card.setAttribute('aria-label','人物对话');
  const thread=element('div','talk-thread');
  thread.setAttribute('aria-live','polite');
  card.append(thread);
  const open=element('button','talk-open',config.exhibit.label);
  open.type='button';
  open.onclick=()=>openExhibit(open);
  card.append(open);
  layer.append(card);
  const line=element('span','talk-line');
  line.setAttribute('aria-hidden','true');
  layer.prepend(line);
  const exhibitPin=element('button','talk-pin exhibit-pin',config.exhibit.pinLabel??config.exhibit.label);
  exhibitPin.type='button';
  exhibitPin.title=config.exhibit.label;
  exhibitPin.onclick=()=>openExhibit(exhibitPin);
  layer.append(exhibitPin);
  const fallback=element('div','talk-fallback');
  fallback.setAttribute('aria-label','对话入口');
  layer.append(fallback);
  const sources=new Map(config.sources.map(source=>[source.id,source]));
  const blockedBounds=new Map();
  const blockers=[];
  for(const id of ['Rear wall hinge','Side wall hinge']){
    room.getObjectByName(id)?.traverse(node=>{
      if(!node.isMesh||node.material.transparent) return;
      node.geometry.computeBoundingBox();
      const bounds=node.geometry.boundingBox;
      if(bounds.max.y-bounds.min.y>1.08&&bounds.max.x-bounds.min.x>.2) blockers.push(node);
    });
  }
  const ray=new THREE.Ray();
  const hit=new THREE.Vector3();
  const direction=new THREE.Vector3();
  const center=new THREE.Vector3();
  const point=new THREE.Vector3();
  const body=new THREE.Vector3();

  function addAnchor(id,button,lift){
    const slot=slots.get(id);
    if(!slot) return;
    const anchor=new THREE.Object3D();
    anchor.name='interaction:'+id;
    anchor.position.set(0,specs[id].height+lift,0);
    slot.group.add(anchor);
    pins.set(id,{anchor,button,slot});
  }
  for(const [id,speaker] of speakers){
    const button=element('button','talk-pin',speaker.label);
    button.type='button';
    button.dataset.speaker=id;
    button.setAttribute('aria-label',speaker.label+'的对话');
    button.onclick=()=>select(id);
    layer.append(button);
    addAnchor(id,button,.10);
    const alternate=element('button','talk-switch',speaker.label);
    alternate.type='button';
    alternate.dataset.speaker=id;
    alternate.onclick=()=>select(id);
    fallback.append(alternate);
  }
  addAnchor(config.exhibit.asset,exhibitPin,.11);

  function content(){
    const speaker=speakers.get(active);
    if(!speaker) return;
    const topic=config.topics[speaker.topic];
    if(!topic) return;
    thread.replaceChildren();
    const meta=element('div','talk-meta');
    meta.append(element('strong',null,speaker.label),element('span',null,speaker.role),element('span','mock-mark',config.statusLabel));
    thread.append(meta,element('h2',null,topic.title),element('p',null,speaker.text));
    const nodes=element('ul','talk-nodes');
    for(const node of topic.nodes) nodes.append(element('li',null,node));
    thread.append(nodes);
    const citations=element('details','talk-source');
    citations.append(element('summary',null,'内容来源'));
    for(const id of topic.sources){
      const source=sources.get(id);
      if(!source) continue;
      const url=linkURL(source.url);
      if(url){
        const link=element('a',null,source.label);
        link.href=url;
        link.target='_blank';
        link.rel='noopener noreferrer';
        citations.append(link);
      }else citations.append(element('strong',null,source.label));
      citations.append(element('p',null,source.description));
    }
    thread.append(citations);
    updateBoard(topic,config.statusLabel);
    layer.dataset.topic=speaker.topic;
    onSelect(speaker,topic,config);
    for(const button of layer.querySelectorAll('[data-speaker]')){
      button.setAttribute('aria-pressed',String(button.dataset.speaker===active));
    }
  }
  function select(id){
    if(!speakers.has(id)) return false;
    if(active!==id){
      active=id;
      content();
    }
    return true;
  }
  content();
  updateBoard(null);
  let shown=false;
  let layoutKey;

  function interactiveBounds(){
    const meshes=[...blockers,...[...slots.values()].filter(slot=>slot.group.visible&&slot.status==='loaded').map(slot=>slot.presentation)];
    return meshes.map(mesh=>{
      if(!blockedBounds.has(mesh)) blockedBounds.set(mesh,new THREE.Box3());
      const bounds=blockedBounds.get(mesh);
      if(mesh.isMesh) bounds.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld);
      else bounds.setFromObject(mesh);
      return {mesh,bounds};
    });
  }
  function obstructed(from,to,slot,bounds){
    direction.subVectors(to,from);
    const distance=direction.length();
    ray.set(from,direction.multiplyScalar(1/distance));
    return bounds.some(({mesh,bounds:box})=>mesh!==slot.presentation&&
      ray.intersectBox(box,hit)&&from.distanceTo(hit)<distance-.04);
  }
  function project(pin,camera,width,height,bounds){
    if(!pin.slot.group.visible||pin.slot.status!=='loaded') return null;
    pin.anchor.getWorldPosition(center);
    point.copy(center).project(camera);
    if(point.z>=1||point.z<=-1||Math.abs(point.x)>1||Math.abs(point.y)>1) return null;
    if(obstructed(camera.position,center,pin.slot,bounds)) return null;
    pin.slot.group.localToWorld(body.set(0,specs[pin.slot.id].height*.61,0));
    if(obstructed(camera.position,body,pin.slot,bounds)) return null;
    return {x:(point.x+1)*width/2,y:(1-point.y)*height/2};
  }
  function render(camera,enabled){
    if(layer.hidden===enabled) layer.hidden=!enabled;
    if(shown!==enabled){
      shown=enabled;
      layoutKey=undefined;
      const topic=config.topics[speakers.get(active)?.topic];
      updateBoard(enabled?topic:null,config.statusLabel);
    }
    if(!enabled) return;

    const width=layer.clientWidth;
    const height=canvas.clientHeight;
    const docked=layer.clientHeight-height>80;
    const w=card.offsetWidth;
    const h=card.offsetHeight;
    const matrices=[camera.matrixWorld.elements,camera.projectionMatrix.elements];
    for(const {group,status} of slots.values()) matrices.push(group.visible?[status,...group.matrixWorld.elements]:['hidden']);
    const nextKey=[active,width,height,docked,w,h,...matrices.flat().map(value=>typeof value==='number'?Math.round(value*10000):value)].join();
    if(layoutKey===nextKey) return;
    layoutKey=nextKey;
    const bounds=interactiveBounds();
    const anchors=new Map([...pins].map(([id,pin])=>[id,project(pin,camera,width,height,bounds)]));
    const focus=anchors.get(active);
    const edge=12,top=62,bottom=Math.max(top+50,height-47);
    const full=width<620;
    fallback.hidden=!full&&![...speakers.keys()].some(id=>!anchors.get(id));
    const base={x:edge,y:docked?height+9:top,w,h};
    const subjects=[...anchors.values()].filter(Boolean).map(anchor=>({x:anchor.x-33,y:anchor.y-14,w:66,h:72}));
    const choices=focus&&!full&&!docked?[
      {x:focus.x-w-36,y:Math.max(top,focus.y-h*.79),w,h},
      {x:focus.x+34,y:Math.max(top,focus.y-h*.79),w,h},
      {x:focus.x-w/2,y:focus.y-h-35,w,h},
      base,{...base,x:width-w-edge}
    ]:[base];
    const placed=choices.find(candidate=>candidate.x>=edge&&candidate.x+w<=width-edge&&candidate.y>=top&&
      candidate.y+h<bottom&&subjects.every(subject=>!overlap(candidate,subject)))??base;
    card.style.transform='translate3d('+Math.round(placed.x)+'px,'+Math.round(placed.y)+'px,0)';
    layer.dataset.anchorState=focus?'anchored':'out-of-view';
    const occupied=[placed];
    if(!fallback.hidden)occupied.push({x:0,y:bottom-39,w:width,h:40});
    for(const [id,pin] of pins){
      const anchor=anchors.get(id);
      const button=pin.button;
      button.hidden=!anchor;
      if(!anchor) continue;
      const bw=button.offsetWidth,bh=button.offsetHeight;
      let area;
      for(const [dx,dy] of [[0,0],[0,-34],[0,35],[-55,-28],[55,-28],[-58,17],[58,17]]){
        const x=clamp(anchor.x-bw/2+dx,edge,Math.max(edge,width-edge-bw));
        const y=clamp(anchor.y-bh/2+dy,top,Math.max(top,bottom-bh));
        const next={x,y,w:bw,h:bh};
        if(occupied.every(other=>!overlap(next,other))){area=next;break;}
      }
      button.hidden=!area;
      if(area){
        occupied.push(area);
        button.style.transform='translate3d('+Math.round(area.x)+'px,'+Math.round(area.y)+'px,0)';
      }else if(speakers.has(id))fallback.hidden=false;
    }
    line.hidden=!focus||docked;
    if(!line.hidden){
      const x=clamp(focus.x,placed.x,placed.x+w);
      const y=clamp(focus.y,placed.y,placed.y+h);
      line.style.width=Math.hypot(focus.x-x,focus.y-y)+'px';
      line.style.transform='translate3d('+x+'px,'+y+'px,0) rotate('+Math.atan2(focus.y-y,focus.x-x)+'rad)';
    }
  }
  return {
    render,select,
    dispose(){updateBoard.dispose();layer.replaceChildren();layer.hidden=true;},
    showExhibit:openExhibit,
    blocks(raycaster,distance){
      return blockers.some(mesh=>{
        if(!blockedBounds.has(mesh)) return false;
        return raycaster.ray.intersectBox(blockedBounds.get(mesh),hit)&&raycaster.ray.origin.distanceTo(hit)<distance-.04;
      });
    },
    hover(id){exhibitPin.classList.toggle('is-hovered',id===config.exhibit.asset);}
  };
}
