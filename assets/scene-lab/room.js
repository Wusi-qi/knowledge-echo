import * as THREE from 'three';
import {box,clay,paperTop,discussionTop,exhibitTop} from './book.js';

export function createRoom(scene){
  const room=new THREE.Group();
  room.name='Book discussion room';
  scene.add(room);
  const cream=clay('#f6e8dc');
  const ivory=clay('#fff3df');
  const lavender=clay('#c7b2db');
  const border=clay('#b99ace');
  const pastel=clay('#d8c5e5');
  const oak=clay('#d7b28b');
  const sage=clay('#b2bda9');
  const board=clay('#fff8e9');
  const y=paperTop;
  const rear=-2.88;
  const left=-4.89;

  const backWall=new THREE.Group();
  const sideWall=new THREE.Group();
  const floorDetails=new THREE.Group();
  backWall.name='Rear wall hinge';
  sideWall.name='Side wall hinge';
  floorDetails.name='Page insets';
  backWall.position.set(0,y,rear+.58);
  sideWall.position.set(left+.24,y,0);
  room.add(backWall,sideWall,floorDetails);
  function mount(group,material,size,position,radius){
    return box(group,material,size,position.map((value,axis)=>value-group.position.getComponent(axis)),radius);
  }

  // The full rear and shorter left return frame the open front and right.
  mount(backWall,cream,[6.88,3.49,.35],[1.51,y+1.745,rear],.15);
  mount(backWall,cream,[.45,3.49,.35],[-4.73,y+1.745,rear],.12);
  mount(backWall,cream,[3.0,.89,.35],[-3.42,y+.445,rear],.10);
  mount(backWall,cream,[3.0,.52,.35],[-3.42,y+3.23,rear],.10);
  mount(sideWall,cream,[.35,3.49,1.91],[left,y+1.745,rear+.81],.16);
  mount(sideWall,pastel,[.33,1.14,.91],[left,y+.57,-.78],.14);
  mount(backWall,lavender,[10.22,.13,.48],[.02,y+3.49,rear],.065);
  mount(sideWall,lavender,[.48,.13,2.02],[left,y+3.49,rear+.79],.065);
  mount(sideWall,lavender,[.46,.13,.95],[left,y+1.145,-.78],.06);
  mount(backWall,lavender,[9.9,.18,.13],[.04,y+.15,rear+.203],.054);
  mount(sideWall,lavender,[.13,.18,2.53],[left+.18,y+.15,-1.60],.054);
  mount(backWall,ivory,[9.83,.048,.087],[.04,y+.257,rear+.205],.024);
  mount(sideWall,ivory,[.087,.048,2.49],[left+.18,y+.257,-1.60],.024);

  const frame=new THREE.Group();
  frame.position.set(-3.42,1.92,rear+.21-backWall.position.z);
  backWall.add(frame);
  box(frame,lavender,[3.20,.20,.31],[0,1.05,0],.085);
  box(frame,lavender,[3.23,.17,.42],[0,-1.015,.06],.075);
  box(frame,ivory,[3.01,.125,.21],[0,.92,.048],.045);
  box(frame,ivory,[2.98,.113,.18],[0,-.89,.07],.045);
  for(const side of [-1,1]){
    box(frame,lavender,[.17,2.02,.28],[side*1.50,0,0],.065);
    box(frame,ivory,[.088,1.90,.21],[side*1.36,0,.055],.043);
  }
  box(frame,ivory,[.104,1.85,.19],[0,.01,.058],.042);
  box(frame,ivory,[2.78,.106,.19],[0,.13,.058],.042);
  const pane=new THREE.MeshStandardMaterial({color:'#bfd7d3',transparent:true,opacity:.24,roughness:.35,depthWrite:false});
  box(frame,pane,[2.76,1.80,.02],[0,0,-.05],.009).castShadow=false;

  mount(backWall,border,[4.48,2.13,.205],[1.15,y+2.05,rear+.252],.15);
  mount(backWall,pastel,[4.30,1.96,.116],[1.15,y+2.05,rear+.353],.113);
  const panel=mount(backWall,board,[4.07,1.76,.077],[1.15,y+2.05,rear+.407],.079);
  panel.name='knowledge_board';
  mount(backWall,lavender,[4.01,.13,.28],[1.15,y+.98,rear+.42],.06);
  for(const [i,material] of [oak,sage,border].entries()){
    const marker=mount(backWall,material,[.18,.056,.081],[2.23+i*.22,y+1.075,rear+.47],.027);
    marker.rotation.y=-.12+i*.14;
  }

  box(floorDetails,border,[5.97,.027,4.12],[-.775,y+.011,.37],.013).castShadow=false;
  box(floorDetails,clay('#eadcf0'),[5.70,.022,3.88],[-.775,discussionTop-.011,.37],.011).castShadow=false;

  // An inset on the page defines the display zone beneath the model's original base.
  box(floorDetails,pastel,[2.48,.016,2.85],[3.56,y+.004,-.42],.008).castShadow=false;
  box(floorDetails,clay('#f3e8e8'),[2.31,.018,2.68],[3.56,exhibitTop-.009,-.42],.009).castShadow=false;
  box(floorDetails,lavender,[1.25,.015,.072],[3.56,exhibitTop+.006,.715],.007).castShadow=false;
  for(let i=0;i<3;i++){
    box(floorDetails,i===2?border:oak,[.40-i*.065,.014,.039],[4.79-i*.19,y+.006,2.47+i*.12],.007).castShadow=false;
  }

  // A few workshop notebooks sit on the open side of the display board.
  for(const [i,material] of [lavender,ivory,sage].entries()){
    const x=4.04+i*.23;
    const book=mount(backWall,material,[.19,.38+i*.043,.29],[x,y+.96+(i*.043)/2,rear+.30],.027);
    book.rotation.z=(1-i)*.08;
  }
  mount(backWall,oak,[.94,.12,.48],[4.29,y+.73,rear+.34],.059);
  return {
    room,board:panel,
    pose(rearAmount,sideAmount,present,rearThickness,sideThickness){
      room.visible=present;
      backWall.visible=rearThickness>0;
      sideWall.visible=sideThickness>0;
      backWall.scale.z=rearThickness;
      sideWall.scale.x=sideThickness;
      backWall.rotation.x=Math.PI/2*(1-rearAmount);
      sideWall.rotation.z=-Math.PI/2*(1-sideAmount);
    }
  };
}
