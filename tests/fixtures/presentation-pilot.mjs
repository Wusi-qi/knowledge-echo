import {adaptPilotAdd, caffeineTopic} from '../../cases/presentation-pilot.mjs';
import {mountCaffeinePlayer} from '../../cases/motion-player-host.mjs';
const $ = id => document.getElementById(id);
const query = new URLSearchParams(location.search);
const read = async name => (await fetch('../../cases/'+name+'.json')).json();
const [candidate, registry] = await Promise.all([read('sleep'),read('templates')]);
const nodes = candidate.nodes.filter(node => query.has('formal') || ['pressure','rhythm'].includes(node.id));
const context = {caseId:query.has('wrong-case')?'photography':'sleep',nodes,registry,
  sources:new Map([['mock-sleep-ai',{kind:'ai',label:'Mock 来源 · 教学示意，无外部链接'}]])};
const response = {topic:caffeineTopic,patch:{
  type:'add',id:'personal-caffeine',target:'pressure',title:'咖啡因与受体',
  text:'咖啡因受体竞争的受控教学示意。咖啡因不能替代睡眠。',
  source:'ai',sourceRef:'mock-sleep-ai',
  presentation:{type:'interactive_2d',component:'receptor_competition_v1',config:{mode:'caffeine'}}
}};
if(query.has('bad-mode')) response.patch.presentation.config.mode='incorrect';
if(query.has('unknown')) response.patch.presentation.component='unknown';
if(query.has('bad-source')) response.patch.sourceRef='unverified';
const key='controlled-presentation-fixture:'+location.search;
const state={view:'personal',selected:'pressure',position:0,zoom:100,added:false,...JSON.parse(sessionStorage.getItem(key)||'{}')};
let closePlayer;
const result=()=>adaptPilotAdd(response,context);
function save(){sessionStorage.setItem(key,JSON.stringify(state));}
function render(){
  const adapted=state.added?result():null;
  const visible=state.view==='personal'&&adapted?.type==='add'?[...nodes,adapted.node]:nodes;
  const selected=visible.find(n=>n.id===state.selected)||visible[0];
  $('nodes').replaceChildren(...visible.map(n=>{
    const button=document.createElement('button');
    button.textContent=n.title;button.dataset.id=n.id;button.setAttribute('aria-pressed',String(n===selected));
    button.onclick=()=>{state.selected=n.id;save();render();};return button;
  }));
  $('nodes').style.transform='translateX('+state.position+'px) scale('+state.zoom/100+')';
  $('title').textContent=selected.title;
  $('explanation').textContent=selected.text||selected.description;
  $('source').textContent=context.sources.get(selected.sourceRef)?.label||'候选基线 · Mock';
  $('open').hidden=selected.mode!=='caffeine';
  $('open').onclick=()=>{
    $('player').hidden=false;$('canvas').hidden=true;$('back').hidden=false;$('open').hidden=true;
    closePlayer=mountCaffeinePlayer($('player'),{
      timeoutMs:query.has('short-timeout')?800:8000,
      onState(value){
        $('state').dataset.reason=value.reason||'';
        $('state').textContent={loading:'载入动画',ready:'动画已就绪',fallback:'动画不可用，已保留图文讲解'}[value.type];
        if(value.type==='fallback'){back();$('open').hidden=true;}
      },
      onStep(step){$('step').textContent='第 '+(step.index+1)+' 幕 · '+step.title;}
    });
  };
}
function back(){
  closePlayer?.();$('player').hidden=true;$('canvas').hidden=false;$('back').hidden=true;$('step').textContent='';render();
}
$('back').onclick=back;
$('patch').onclick=()=>{
  const adapted=result();
  if(adapted.type==='reject'){$('state').textContent='补丁已拒绝';return;}
  state.added=adapted.type==='add';state.selected=adapted.node?.id||adapted.target;
  $('state').textContent=adapted.type==='locate'?'已定位现有节点':'已应用 Mock 补丁';
  save();render();
};
for(const field of ['view','position','zoom']){
  const input=$(field);input.value=state[field];
  input.onchange=()=>{state[field]=field==='view'?input.value:Number(input.value);back();save();};
}
render();
