import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

export const paperTop = 0.48;
export const clay = color => new THREE.MeshStandardMaterial({color, roughness:0.88});

export function box(parent, material, size, position, radius=0.06) {
  const shape = new RoundedBoxGeometry(...size, 3, Math.min(radius, ...size.map(n=>n/2)));
  const mesh = new THREE.Mesh(shape,material);
  mesh.position.set(...position);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export function createBook(scene) {
  const book=new THREE.Group();
  book.name='Open book';
  scene.add(book);
  const cover=clay('#9173bc');
  const binding=clay('#785ba2');
  const paper=clay('#fff3dd');
  const paperEdge=clay('#e4cfaa');
  const lines=clay('#f3e4cd');
  box(book,cover,[13.1,.24,8.75],[0,.14,0],.14);
  box(book,binding,[.63,.31,8.91],[0,.157,0],.15);
  for(const side of [-1,1]){
    const x=side*3.09;
    box(book,paperEdge,[6.16,.21,8.36],[x,.332,0],.10);
    for(let i=0;i<4;i++){
      box(book,lines,[6.17,.018,8.37],[x,.27+i*.042,0],.008).castShadow=false;
    }
    box(book,paper,[6.16,.11,8.36],[x,paperTop-.055,0],.055);
  }
  box(book,clay('#ebd8bc'),[.04,.012,8.3],[0,paperTop+.001,0],.006).castShadow=false;
  const ribbon=box(book,clay('#b48ac8'),[.24,.035,.74],[.31,.28,4.44],.017);
  ribbon.rotation.x=-.12;
  return book;
}
