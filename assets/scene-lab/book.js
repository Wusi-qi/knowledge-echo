import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

export const paperTop = .48;
export const discussionTop = .526;
export const exhibitTop = .502;
export const clay = color => new THREE.MeshStandardMaterial({color,roughness:.89});

export function box(parent,material,size,position,radius=.06){
  const geometry=new RoundedBoxGeometry(...size,3,Math.min(radius,...size.map(value=>value/2)));
  const mesh=new THREE.Mesh(geometry,material);
  mesh.position.set(...position);
  mesh.castShadow=true;
  mesh.receiveShadow=true;
  parent.add(mesh);
  return mesh;
}

export function createBook(scene){
  const book=new THREE.Group();
  book.name='Open book';
  scene.add(book);
  const linen=clay('#9b80bd');
  const cover=clay('#b6a0d0');
  const binding=clay('#82659f');
  const ivory=clay('#fff3dd');
  const edge=clay('#e6cfac');
  const leaves=[clay('#f5e5c8'),clay('#fbedcf'),clay('#f3dfbd')];

  box(book,linen,[11.46,.19,6.99],[0,.125,.05],.17);
  box(book,binding,[.72,.28,7.08],[0,.142,.05],.14);
  for(const side of [-1,1]){
    const x=side*2.77;
    box(book,cover,[5.65,.093,6.85],[x,.210,.05],.095);
    box(book,edge,[5.36,.19,6.52],[side*2.70,.332,.04],.105);
    for(let i=0;i<6;i++){
      const material=leaves[i%leaves.length];
      const width=5.37-(i%3)*.015;
      box(book,material,[width,.015,6.54-(i%2)*.018],[side*2.70,.263+i*.028,.041],.007).castShadow=false;
    }
    box(book,ivory,[5.36,.082,6.51],[side*2.70,paperTop-.041,.038],.041);
  }
  box(book,clay('#dbc3a7'),[.051,.012,6.33],[0,paperTop+.001,.08],.006).castShadow=false;
  const ribbon=box(book,clay('#ae82bc'),[.23,.027,.61],[.29,.30,3.53],.013);
  ribbon.rotation.x=-.14;
  box(book,clay('#d3b6e0'),[.18,.019,.30],[.29,.236,3.88],.009).rotation.x=-.24;
  return book;
}
