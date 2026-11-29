import * as THREE from 'three';
import {box, clay, paperTop} from './book.js';

export function createRoom(scene) {
  const room=new THREE.Group();
  room.name='Book discussion room';
  scene.add(room);
  const cream=clay('#f3e9dd');
  const trim=clay('#ffefe0');
  const lavender=clay('#c4add9');
  const purple=clay('#9472ba');
  const oak=clay('#dcb48b');
  const board=clay('#fffaf0');
  const sage=clay('#b4bcaa');
  const y=paperTop;
  const z=-3.53;
  box(room,cream,[7.34,3.30,.25],[1.76,y+1.65,z],.11);
  box(room,cream,[.44,3.30,.25],[-5.19,y+1.65,z],.10);
  box(room,cream,[3.17,.74,.25],[-3.47,y+.37,z],.07);
  box(room,cream,[3.17,.45,.25],[-3.47,y+3.075,z],.07);
  box(room,lavender,[11.04,.12,.36],[.04,y+3.30,z],.06);
  box(room,lavender,[11.02,.19,.11],[.04,y+.12,z+.16],.045);
  box(room,lavender,[.26,1.56,2.1],[-5.38,y+.78,-2.59],.13);
  box(room,trim,[.34,.13,2.22],[-5.38,y+1.56,-2.59],.065);

  const windowFrame=new THREE.Group();
  windowFrame.position.set(-3.47,y+1.77,z+.07);
  room.add(windowFrame);
  box(windowFrame,oak,[3.29,.17,.40],[0,-1.03,.10],.07);
  box(windowFrame,trim,[3.25,.14,.23],[0,1.04,0],.06);
  for(const side of [-1,1]){
    box(windowFrame,trim,[.14,2.11,.23],[side*1.56,0,0],.06);
  }
  box(windowFrame,trim,[.105,2.02,.20],[0,.015,0],.04);
  box(windowFrame,trim,[3.1,.105,.20],[0,.16,0],.04);
  const glass=new THREE.MeshStandardMaterial({color:'#bededf',transparent:true,opacity:.25,roughness:.22,depthWrite:false});
  box(windowFrame,glass,[3.01,1.99,.022],[0,0,-.085],.009).castShadow=false;

  box(room,oak,[4.57,2.21,.15],[1.55,y+1.85,z+.20],.14);
  const panel=box(room,board,[4.31,1.95,.085],[1.55,y+1.85,z+.29],.07);
  panel.name='knowledge_board';
  box(room,oak,[4.67,.15,.30],[1.55,y+.72,z+.31],.06);
  for(const [i,mat] of [lavender,sage,purple].entries()){
    const chalk=box(room,mat,[.19,.064,.095],[2.75+i*.27,y+.83,z+.44],.026);
    chalk.rotation.y=-.12+i*.13;
  }

  const rug=box(room,clay('#e0d2eb'),[6.05,.032,4.23],[-.66,y+.014,.29],.016);
  rug.castShadow=false;
  const rugInset=box(room,clay('#eadcf0'),[5.80,.018,3.98],[-.66,y+.033,.29],.009);
  rugInset.castShadow=false;
  for(const side of [-1,1]){
    for(let i=0;i<13;i++){
      const width=i%3===0?.24:.14;
      box(room,clay('#d7bfdc'),[width,.008,.027],[side*(3.94+(i%3)*.028),y+.004,-1.65+i*.25],.004).castShadow=false;
    }
  }
  for(let i=0;i<3;i++){
    box(room,oak,[.53,.035,.075],[5.38-i*.2,y+.022,2.32+i*.20],.014).castShadow=false;
  }
  return {room,board:panel};
}
