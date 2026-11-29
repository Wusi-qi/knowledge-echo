export const DURATION = 3500;
const clamp = x => Math.max(0,Math.min(1,x));
const ease = x => x*x*(3-2*x);
const step = (time,start,end) => ease(clamp((time-start)/(end-start)));
const tween = (start,end,weight) => start.map((value,i)=>value+(end[i]-value)*weight);
const closedCamera = {position:[8.9,6.1,10.65],target:[2.84,.62,.10]};
const reveals = {
  furniture:[2240,2760],
  knowledge:[2365,2875],
  characters:[2750,3270]
};

export function createOpening({book,room,slots,camera,destination,refreshShadows,onState,reducedMotion}){
  let time=0;
  let direction=0;
  let resumeDirection=1;
  let closingCamera;
  let previousFrame;
  let started=false;
  function pose(useCamera=true){
    const cover=step(time,280,1115);
    const bulk=step(time,455,1220);
    const leafAmounts=Array.from({length:7},(_,i)=>step(time,520+i*49,1230+i*31));
    book.pose(cover,bulk,leafAmounts);
    const rearAmount=step(time,1505,1920);
    const sideAmount=step(time,1810,2210);
    room.pose(rearAmount,sideAmount,time>=1416,step(time,1430,1525),step(time,1740,1845));
    for(const slot of slots.values()){
      const [start,end]=reveals[slot.category];
      const reveal=step(time,start+slot.delay,end+slot.delay);
      slot.reveal=reveal;
      slot.presentation.visible=reveal>0;
      slot.presentation.scale.setScalar(reveal||1);
    }
    if(useCamera){
      const final=closingCamera??destination();
      const p=step(time,390,DURATION);
      if(time===DURATION) camera.apply(final);
      else{
        const rise=step(time,260,660)*(1-step(time,940,1480));
        const position=tween(closedCamera.position,final.position,p);
        const target=tween(closedCamera.target,final.target,step(time,330,1530));
        position[1]+=.6*rise;
        position[2]+=2.15*rise;
        target[1]+=1.95*rise;
        camera.preview({position,target,fov:final.fov});
      }
    }
    report();
  }
  function report(){
    onState({time,playing:direction!==0,direction:direction||resumeDirection,ready:started});
  }
  function seek(next,{useCamera=true,keepDirection=false}={}){
    if(!keepDirection){
      resumeDirection=1;
      closingCamera=undefined;
    }
    time=Math.max(0,Math.min(DURATION,next));
    direction=0;
    previousFrame=undefined;
    pose(useCamera);
    refreshShadows();
  }
  function begin(nextDirection){
    if(!started) return;
    if(reducedMotion.matches){
      seek(nextDirection>0?DURATION:0);
      return;
    }
    if(nextDirection<0&&time===DURATION) closingCamera=camera.settings();
    direction=nextDirection;
    resumeDirection=nextDirection;
    previousFrame=undefined;
    report();
  }
  return {
    initialize(){seek(reducedMotion.matches?DURATION:0);},
    ready(animate=true){
      started=true;
      seek(reducedMotion.matches||!animate?DURATION:0);
      if(!reducedMotion.matches&&animate) begin(1);
    },
    toggle(){
      if(direction){
        seek(time,{useCamera:false,keepDirection:true});
        return;
      }
      begin(time===DURATION?-1:time===0?1:resumeDirection);
    },
    replay(){
      seek(0);
      begin(1);
    },
    skip(){seek(DURATION);},
    seek,
    tick(now){
      if(!direction) return false;
      const elapsed=previousFrame===undefined?0:Math.min(now-previousFrame,100);
      time=Math.max(0,Math.min(DURATION,time+elapsed*direction));
      previousFrame=now;
      if((time===DURATION&&direction>0)||(time===0&&direction<0)){
        direction=0;
        if(time===0){
          resumeDirection=1;
          closingCamera=undefined;
        }
      }
      pose();
      return true;
    }
  };
}
