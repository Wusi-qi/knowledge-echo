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

function hinge(parent,name,y){
  const group=new THREE.Group();
  group.name=name;
  group.position.y=y;
  parent.add(group);
  return group;
}
const spineAxis=.497;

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

  // The continuous cloth cover is the original resting shape when both halves are flat.
  const flatBacking=box(book,linen,[11.46,.19,6.99],[0,.125,.05],.17);
  box(book,binding,[.72,.28,7.08],[0,.142,.05],.14);
  const leftCover=hinge(book,'Left cover hinge',spineAxis);
  const rightCover=hinge(book,'Right cover',0);
  const leftBulk=hinge(book,'Left page block',spineAxis);
  const rightBulk=hinge(book,'Right page block',0);
  const turning=[];
  const movingBacking=[];
  for(const side of [-1,1]){
    const coverGroup=side<0?leftCover:rightCover;
    const bulk=side<0?leftBulk:rightBulk;
    const y=coverGroup.position.y;
    const pageY=bulk.position.y;
    movingBacking.push(box(coverGroup,linen,[5.73,.19,6.99],[side*2.865,.125-y,.05],.17));
    box(coverGroup,cover,[5.65,.093,6.85],[side*2.77,.210-y,.05],.095);
    box(bulk,edge,[5.36,.19,6.52],[side*2.70,.332-pageY,.04],.105);
    for(let i=0;i<6;i++){
      const layer=side<0?hinge(book,'Turning leaf '+(i+1),spineAxis):bulk;
      if(side<0) turning.push(layer);
      box(layer,leaves[i%leaves.length],[5.37-(i%3)*.015,.015,6.54-(i%2)*.018],
        [side*2.70,.263+i*.028-layer.position.y,.041],.007).castShadow=false;
    }
    const top=side<0?hinge(book,'Left top leaf',spineAxis):bulk;
    if(side<0) turning.push(top);
    box(top,ivory,[5.36,.082,6.51],[side*2.70,paperTop-.041-top.position.y,.038],.041);
  }
  box(book,clay('#dbc3a7'),[.051,.012,6.33],[0,paperTop+.001,.08],.006).castShadow=false;
  const ribbon=box(book,clay('#ae82bc'),[.23,.027,.61],[.29,.30,3.53],.013);
  ribbon.rotation.x=-.14;
  box(book,clay('#d3b6e0'),[.18,.019,.30],[.29,.236,3.88],.009).rotation.x=-.24;
  return {
    pose(coverAmount,bulkAmount,leafAmounts){
      leftCover.rotation.z=-Math.PI*(1-coverAmount);
      leftBulk.rotation.z=-Math.PI*(1-bulkAmount);
      turning.forEach((leaf,i)=>{leaf.rotation.z=-Math.PI*(1-leafAmounts[i]);});
      const coverFlat=coverAmount===1;
      flatBacking.visible=coverFlat;
      for(const half of movingBacking) half.visible=!coverFlat;
    }
  };
}
