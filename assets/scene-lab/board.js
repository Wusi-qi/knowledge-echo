import * as THREE from 'three';

export function createBoard(panel, configURL){
  const canvas=document.createElement('canvas');
  canvas.width=1024;
  canvas.height=430;
  const ctx=canvas.getContext('2d');
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  const art=new THREE.Mesh(new THREE.PlaneGeometry(3.88,1.63),new THREE.MeshBasicMaterial({
    map:texture,transparent:true,depthWrite:false,toneMapped:false
  }));
  art.position.z=.044;
  panel.add(art);
  art.visible=false;

  function pill(x,y,w,h,r,fill){
    ctx.beginPath();
    ctx.roundRect(x,y,w,h,r);
    ctx.fillStyle=fill;
    ctx.fill();
  }
  function text(value,x,y,color,size,maxWidth){
    ctx.fillStyle=color;
    ctx.font=size+'px "Microsoft YaHei UI", sans-serif';
    ctx.fillText(value,x,y,maxWidth);
  }
  function wrap(value,x,y,width){
    const lines=[];
    let current='';
    ctx.font='34px "Microsoft YaHei UI", sans-serif';
    for(const character of value){
      if(current&&ctx.measureText(current+character).width>width){
        lines.push(current);
        current='';
      }
      current+=character;
    }
    if(current) lines.push(current);
    lines.slice(0,3).forEach((line,i)=>text(line,x,y+i*52,'#655176',34,width));
  }

  let generation=0;
  const update=(topic,status)=>{
    const token=++generation;
    if(!topic){art.visible=false;return;}
    const diagram=topic.diagram;
    ctx.clearRect(0,0,canvas.width,canvas.height);
    ctx.textBaseline='alphabetic';
    pill(31,33,157,49,24,'#e9def5');
    text(status,55,66,'#553b70',25,121);
    text(topic.title,36,152,'#382448','700 56',570);
    wrap(topic.text,39,226,565);
    text('知识回响',39,377,'#796588',24,220);
    pill(636,38,356,343,28,'#f1e8f5');
    if(diagram?.type==='structure-stack'){
      const h=diagram.highlight;
      const bone=h==='bone'?'#aa8bcb':'#cebde0';
      const disc=h==='disc'?'#519b8c':'#9ec9be';
      const nerve=h==='nerve'?'#c67940':'#dba477';
      pill(688,106,126,55,21,bone);
      pill(702,174,97,35,16,disc);
      pill(688,222,126,55,21,bone);
      ctx.beginPath();
      ctx.moveTo(799,192);
      ctx.bezierCurveTo(817,192,824,214,833,228);
      ctx.lineWidth=8;
      ctx.lineCap='round';
      ctx.strokeStyle=nerve;
      ctx.stroke();
      for(const [i,label] of (diagram.labels??[]).slice(0,3).entries()) text(label,844,137+i*53,'#4f3a65',24,125);
      text('结构示意',689,321,'#675277',25,130);
    }else if(diagram?.src){
      const image=new Image();
      const url=new URL(diagram.src,configURL);
      if(url.origin===location.origin){
        image.onload=()=>{
          if(generation!==token) return;
          const scale=Math.min(320/image.width,309/image.height);
          const w=image.width*scale,h=image.height*scale;
          ctx.drawImage(image,814-w/2,210-h/2,w,h);
          texture.needsUpdate=true;
        };
        image.src=url.href;
      }
    }
    texture.needsUpdate=true;
    art.visible=true;
  };
  update.dispose=()=>{
    generation++;
    art.removeFromParent();
    art.geometry.dispose();
    art.material.dispose();
    texture.dispose();
  };
  return update;
}
