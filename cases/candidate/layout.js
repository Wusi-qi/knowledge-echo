const gap=16;
const offset=(p,x,y)=>({x:p.x+x,y:p.y+y});
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const overlaps=(a,b)=>Math.abs(a.x-b.x)<(a.w+b.w)/2+gap&&Math.abs(a.y-b.y)<(a.h+b.h)/2+gap;
function border(a,b){
  const dx=b.x-a.x,dy=b.y-a.y;
  if(!dx&&!dy)return {x:a.x,y:a.y};
  const scale=Math.min(a.w/2/Math.abs(dx),a.h/2/Math.abs(dy));
  return offset(a,dx*scale,dy*scale);
}
export function edgePoints(a,b){return [border(a,b),border(b,a)];}
function crosses([a,b],[c,d]){
  const side=(p,q,r)=>(q.x-p.x)*(r.y-p.y)-(q.y-p.y)*(r.x-p.x);
  return side(a,b,c)*side(a,b,d)<0&&side(c,d,a)*side(c,d,b)<0;
}
function clips([a,b],c){
  const [l,r,t,u]=[c.x-c.w/2,c.x+c.w/2,c.y-c.h/2,c.y+c.h/2];
  const tl={x:l,y:t},tr={x:r,y:t},bl={x:l,y:u},br={x:r,y:u};
  return [[tl,tr],[tr,br],[br,bl],[bl,tl]].some(side=>crosses([a,b],side));
}
export function nextPosition(size,parents,occupied,edges,index,count,extension,bounds){
  const parent=parents[0];
  if(index>=0){
    const angle=(index+.5)*Math.PI*2/count-Math.PI;
    const ideal=offset(parent,Math.cos(angle)*207,Math.sin(angle)*158);
    if(!occupied.some(item=>overlaps({...size,...ideal},item)))return ideal;
  }
  const origin=parents.reduce((sum,p)=>offset(sum,p.x/parents.length,p.y/parents.length),{x:0,y:0});
  const bearing=Math.atan2(origin.y,origin.x);
  let best,score=Infinity;
  for(const radius of [100,130,165,205,250,310,385]){
    for(let step=0;step<24;step++){
      const angle=bearing+step*Math.PI/12;
      const point=offset(origin,Math.cos(angle)*radius,Math.sin(angle)*radius);
      const candidate={...size,...point};
      if(occupied.some(item=>overlaps(candidate,item)))continue;
      const segments=parents.map(p=>edgePoints(p,candidate));
      const crossings=segments.reduce((sum,s)=>sum+edges.filter(e=>crosses(s,e)).length,0);
      const occlusions=segments.reduce((sum,s)=>sum+occupied.filter(c=>clips(s,c)).length,0)
        +edges.filter(e=>clips(e,candidate)).length;
      const outside=bounds&&(point.x-size.w/2<bounds.left||point.x+size.w/2>bounds.right||
        point.y-size.h/2<bounds.top||point.y+size.h/2>bounds.bottom);
      const cost=(outside?520:0)+parents.reduce((sum,p)=>sum+distance(p,point)/parents.length,0)
        +(1-Math.cos(angle-bearing))*(extension?10:32)+crossings*130+occlusions*370;
      if(cost<score){score=cost;best=point;}
    }
  }
  const outOfBounds=(x,y)=>!!bounds&&(x-size.w/2<bounds.left||x+size.w/2>bounds.right||y-size.h/2<bounds.top||y+size.h/2>bounds.bottom);
  if(best&&!outOfBounds(best.x,best.y))return best;
  if(bounds){
    const stepX=Math.max(12,Math.round(size.w/8)),stepY=Math.max(10,Math.round(size.h/5));
    let gridBest,gridScore=Infinity;
    for(let y=bounds.top+size.h/2;y+size.h/2<=bounds.bottom+.5;y+=stepY){
      for(let x=bounds.left+size.w/2;x+size.w/2<=bounds.right+.5;x+=stepX){
        const candidate={...size,x,y};
        if(occupied.some(item=>overlaps(candidate,item)))continue;
        const score=distance(origin,{x,y})+(1-Math.cos(Math.atan2(y-origin.y,x-origin.x)-bearing))*(extension?10:32);
        if(score<gridScore){gridScore=score;gridBest={x,y};}
      }
    }
    if(gridBest)return gridBest;
  }
  if(best)return best;
  const right=Math.max(...occupied.map(c=>c.x+c.w/2));
  return {x:right+size.w/2+gap,y:origin.y};
}
