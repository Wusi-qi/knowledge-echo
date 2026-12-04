import {adaptPilotAdd, caffeineTopic, resolvePresentation} from './presentation-pilot.mjs';
export {mountCaffeinePlayer} from './motion-player-host.mjs';
export {nextPosition, edgePoints} from './candidate/layout.js';

const root = new URL('./', import.meta.url);
const read = async path => {
  const response = await fetch(new URL(path, root));
  if (!response.ok) throw new Error('无法读取预演配置');
  return response.json();
};
const maps = {
  cervical:{structure:'structure'},
  photography:{aperture:'aperture',shutter:'shutter',iso:'iso'},
  sleep:{pressure:'pressure',rhythm:'rhythm'}
};
const coverage = {covered:'已覆盖',partial:'部分覆盖待核验',uncovered:'未覆盖',unverified:'覆盖待核验'};
const key = 'knowledgeEcho.integration.v1';
const mockSources = new Map([['mock-sleep-ai',{kind:'ai'}]]);
export const mockQuestion = '喝咖啡为什么会让人没那么困？';

export async function createRehearsal(){
  const ids = Object.keys(maps);
  const [registry, ...loaded] = await Promise.all([read('templates.json'),...ids.map(id=>read('candidate/'+id+'.json'))]);
  const configs = new Map(loaded.map(data=>[data.id,data]));
  const saved = new Map();
  try{
    const stored = JSON.parse(localStorage.getItem(key));
    for(const id of ids)if(stored?.[id])saved.set(id,stored[id]);
  }catch{}
  function state(id){
    if(!saved.has(id))saved.set(id,{expanded:[],view:'personal',canvas:{},response:null});
    return saved.get(id);
  }
  function persist(){
    try{localStorage.setItem(key,JSON.stringify(Object.fromEntries(saved)));}catch{}
  }
  function initialNodes(id,baseline){
    const config = configs.get(id);
    return config.nodes.filter(n=>n.kind!=='extension').map(n=>{
      const preset = baseline.byNode.get(maps[id][n.id]);
      const mode = preset?.mode || 'text';
      const sourceRefs = (n.sourceRefs || []).map(ref=>config.sources.find(s=>s.id===ref)).filter(Boolean);
      const notes = sourceRefs.map(s=>({id:s.id,kind:'demo_note',text:s.title+' · 候选待核验'}));
      return {id:n.id,title:n.title,label:n.kind==='question'?coverage[n.coverage]:'解释候选',
        description:n.text,blocks:[{type:'paragraph',text:n.text,refs:notes}],mode,
        points:[],speakers:preset?.speakers||[],parents:n.parents,kind:n.kind};
    });
  }
  function view(id,baseline){
    const config=configs.get(id),s=state(id),source=config.sources[0];
    const nodes=initialNodes(id,baseline);
    if(s.view==='personal'&&s.response){
      const result=adaptPilotAdd(s.response,{caseId:id,nodes,registry,sources:mockSources});
      if(result.type==='add')nodes.push({...result.node,parents:[result.target],kind:'extension',label:'AI 补充 · Mock',
        points:[],speakers:[],unavailable:!!result.node.fallbackReason,
        blocks:[{type:'paragraph',text:result.node.text,refs:[{id:result.node.sourceRef,kind:'demo_note',
          text:'Mock 教学示意 · 候选依据「人睡觉为什么会醒？」尚未核验'}]}]});
    }
    const expanded=new Set(s.expanded);
    const visible=new Set();
    for(const node of nodes){
      if(!node.parents.length||node.parents.some(p=>expanded.has(p)&&visible.has(p)))visible.add(node.id);
    }
    const allByNode=new Map(nodes.map(n=>[n.id,n]));
    const shown=nodes.filter(n=>visible.has(n.id));
    return {...baseline,question:config.title,title:config.topic,author:source.authorCandidate?'候选作者 · '+source.authorCandidate:'候选作者待确认',
      bio:'集成预演 · 来源待核验',summary:'候选画布 · 按疑惑组织解释，来源和段落定位待确认。',demo:true,source:'',
      stats:'',wordCount:null,comments:[],questions:[],display:{},nodes:shown,entry:shown[0].id,
      byNode:new Map(shown.map(n=>[n.id,n])),allByNode,
      relations:shown.flatMap(n=>n.parents.filter(p=>visible.has(p)&&expanded.has(p)).map(p=>({from:p,to:n.id,type:'related'}))),
      topicKind:source.type};
  }
  function toggle(id,node){
    const s=state(id);
    s.expanded=s.expanded.includes(node)?s.expanded.filter(n=>n!==node):[...s.expanded,node];
    persist();
  }
  const mockAdapter={
    async followUp({caseId,scenario}){
      if(caseId!=='sleep'||scenario!=='caffeine-demo')return null;
      return {topic:caffeineTopic,patch:{type:'add',id:'personal-caffeine',target:'factors',title:'咖啡因与腺苷受体',
        text:'Mock 教学解释：咖啡因可暂时减弱困意，不能替代睡眠。',
        source:'ai',sourceRef:'mock-sleep-ai',
        presentation:{type:'interactive_2d',component:'receptor_competition_v1',config:{mode:'caffeine'}}}};
    }
  };
  async function ask(id,baseline,scenario){
    const response=await mockAdapter.followUp({caseId:id,scenario});
    if(!response)return null;
    const s=state(id);
    const nodes=initialNodes(id,baseline);
    if(s.response){
      const existing=adaptPilotAdd(s.response,{caseId:id,nodes,registry,sources:mockSources});
      if(existing.type==='add')nodes.push(existing.node);
    }
    const result=adaptPilotAdd(response,{caseId:id,nodes,registry,sources:mockSources});
    if(result.type==='add')s.response=response;
    if(result.type!=='reject'){
      s.view='personal';
      if(!s.expanded.includes(response.patch.target))s.expanded.push(response.patch.target);
      persist();
    }
    return result;
  }
  return {state,persist,view,toggle,ask};
}
