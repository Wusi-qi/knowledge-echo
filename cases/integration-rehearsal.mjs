import {adaptPilotAdd, caffeineTopic, resolvePresentation} from './presentation-pilot.mjs';
import {demoCases} from './demo-content.mjs';
export {demoCases};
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
const discussionTargets = {
  sleep:{alertness:'tired',rhythm:'rhythm',pressure:'pressure'}
};
const key = 'knowledgeEcho.integration.v1';
const mockSources = new Map([['mock-sleep-ai',{kind:'ai'}]]);
export const mockQuestion = '喝咖啡为什么会让人没那么困？';
const validId = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,63}$/.test(value);
const validPersonalId = value => typeof value === 'string' && /^personal-[a-z0-9-]{1,55}$/.test(value);
const validText = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 2000;
function turnNode(turn, demo, targets){
  const patch = turn?.patch;
  if(!patch || patch.type !== 'add' || !validPersonalId(patch.id) || targets.has(patch.id)) return null;
  if(!validId(patch.target) || !targets.has(patch.target)) return null;
  if(!validText(patch.title) || patch.title.length > 100 || !validText(patch.text)) return null;
  const citations = Array.isArray(patch.citations) ? patch.citations.slice(0, 6) : [];
  const refs = citations.filter(item => item && typeof item.id === 'string').map(item => ({
    id: item.id,
    kind: item.kind === 'zhihu_quote' ? 'zhihu_quote' : 'editorial_source',
    text: item.quote || item.text || '',
    title: item.title || demo.source?.title || '',
    author: item.author || demo.source?.author || '',
    url: item.url || demo.source?.url || ''
  }));
  return {
    id: patch.id, title: patch.title.trim(), label: 'AI 追问', description: patch.text,
    blocks: [{type: 'paragraph', text: patch.text, refs}],
    mode: 'text', points: [], speakers: [], parents: [patch.target],
    kind: 'extension', remote: true, source: 'ai', unavailable: false
  };
}

export async function createRehearsal(){
  const ids = Object.keys(maps);
  const [registry, ...loaded] = await Promise.all([read('templates.json'),...ids.map(id=>read('candidate/'+id+'.json'))]);
  const configs = new Map(loaded.map(data=>[data.id,data]));
  const saved = new Map();
  try{
    const stored = JSON.parse(localStorage.getItem(key));
    for(const id of ids)if(stored?.[id]){
      const previous=stored[id];
      saved.set(id,{...previous,
        revealed:Array.isArray(previous.revealed)?previous.revealed:[],
        turns:Array.isArray(previous.turns)?previous.turns:[]});
    }
  }catch{}
  function state(id){
    if(!saved.has(id))saved.set(id,{expanded:[],revealed:[],canvas:{},response:null,turns:[]});
    return saved.get(id);
  }
  function persist(){
    try{localStorage.setItem(key,JSON.stringify(Object.fromEntries(saved)));}catch{}
  }
  function initialNodes(id,baseline){
    const config = configs.get(id);
    const demo = demoCases[id];
    return config.nodes.filter(n=>n.kind!=='extension').map(n=>{
      const preset = baseline.byNode.get(maps[id][n.id]);
      const mode = preset?.mode || 'text';
      const {paras=[],note=''} = demo.nodes[n.id]||{};
      const refs = [{id:'main',kind:'editorial_source',text:note,...demo.source}];
      return {id:n.id,title:n.title,label:n.kind==='question'?'展开问题':mode==='text'?'知识讲解':'可交互',
        description:paras[0]||'',blocks:paras.map(text=>({type:'paragraph',text,refs})),mode,
        points:[],speakers:preset?.speakers||[],parents:n.parents,kind:n.kind};
    });
  }
  function parentMap(id){
    const map = new Map(configs.get(id).nodes.map(node=>[node.id,node.parents||[]]));
    const s = state(id);
    if(s.response?.patch) map.set(s.response.patch.id,[s.response.patch.target]);
    for(const turn of (s.turns||[]).slice(-30)){
      const patch = turn?.patch;
      if(validPersonalId(patch?.id) && typeof patch.target === 'string') map.set(patch.id,[patch.target]);
    }
    return map;
  }
  function buildNodes(id,baseline){
    const nodes = initialNodes(id,baseline);
    const s = state(id), demo = demoCases[id];
    const targets = new Set(nodes.map(node=>node.id));
    if(s.response){
      const result = adaptPilotAdd(s.response,{caseId:id,nodes,registry,sources:mockSources});
      if(result.type==='add'){
        const {paras=[],note=''} = demo.nodes['personal-caffeine'];
        const refs = [{id:'main',kind:'editorial_source',text:note,...demo.source}];
        nodes.push({...result.node,parents:[result.target],kind:'extension',label:'演示追问',
        points:[],speakers:[],unavailable:!!result.node.fallbackReason,
        blocks:paras.map(text=>({type:'paragraph',text,refs}))});
        targets.add(result.node.id);
      }
    }
    for(const turn of (s.turns||[]).slice(-30)){
      const node = turnNode(turn,demo,targets);
      if(node){nodes.push(node);targets.add(node.id);}
    }
    return nodes;
  }
  function view(id,baseline){
    const config=configs.get(id),s=state(id),demo=demoCases[id];
    const nodes=buildNodes(id,baseline);
    const expanded=new Set(s.expanded);
    const revealed=new Set(s.revealed);
    for(const node of nodes)if(node.remote)revealed.add(node.id);
    const visible=new Set();
    for(const node of nodes){
      if(revealed.has(node.id)&&
        (!node.parents.length||node.parents.some(p=>expanded.has(p)&&visible.has(p))))visible.add(node.id);
    }
    const allByNode=new Map(nodes.map(n=>[n.id,n]));
    const shown=nodes.filter(n=>visible.has(n.id));
    const comments=demo.featuredComments
      ? demo.featuredComments.map(comment=>({...comment,kind:'zhihu_featured'}))
      : baseline.comments.map(comment=>({...comment,node:discussionTargets[id]?.[comment.node]})).filter(comment=>comment.node);
    return {...baseline,question:demo.title,title:config.topic,author:demo.source.author||demo.source.title,
      bio:'知乎原文',summary:demo.summary,demo:true,source:demo.source.url,discussionKind:demo.featuredComments?'zhihu_featured':null,
      stats:'',wordCount:null,comments,questions:[],display:{},nodes:shown,entry:shown[0]?.id,
      byNode:new Map(shown.map(n=>[n.id,n])),allByNode,
      relations:shown.flatMap(n=>n.parents.filter(p=>visible.has(p)&&expanded.has(p)).map(p=>({from:p,to:n.id,type:'related'}))),
      topicKind:config.sources[0].type};
  }
  function toggle(id,node){
    const s=state(id);
    if(s.expanded.includes(node)){
      s.expanded=s.expanded.filter(n=>n!==node);
    }else{
      const children=[...parentMap(id)].filter(([,parents])=>parents.includes(node)).map(([child])=>child);
      s.expanded=[...s.expanded,node];
      s.revealed=[...new Set([...s.revealed,...children])];
    }
    persist();
  }
  function reveal(id,nodeId){
    const parents=parentMap(id);
    const s=state(id);
    const expanded=new Set(s.expanded);
    const revealed=new Set(s.revealed),visited=new Set();
    const visit=target=>{
      if(visited.has(target))return;
      visited.add(target);
      revealed.add(target);
      for(const parent of parents.get(target)||[]){
        expanded.add(parent);
        visit(parent);
      }
    };
    visit(nodeId);
    s.expanded=[...expanded];
    s.revealed=[...revealed];
  }
  const mockAdapter={
    async followUp({caseId,scenario}){
      if(caseId!=='sleep'||scenario!=='caffeine-demo')return null;
      return {topic:caffeineTopic,patch:{type:'add',id:'personal-caffeine',target:'factors',title:'咖啡因与腺苷受体',
        text:demoCases.sleep.nodes['personal-caffeine'].paras[0],
        source:'ai',sourceRef:'mock-sleep-ai',
        presentation:{type:'interactive_2d',component:'receptor_competition_v1',config:{mode:'caffeine'}}}};
    }
  };
  async function ask(id,baseline,scenario){
    const response=await mockAdapter.followUp({caseId:id,scenario});
    if(!response)return null;
    const s=state(id);
    const nodes=buildNodes(id,baseline);
    const result=adaptPilotAdd(response,{caseId:id,nodes,registry,sources:mockSources});
    if(result.type==='add')s.response=response;
    if(result.type!=='reject'){
      reveal(id,result.node?.id||result.target);
      persist();
    }
    return result;
  }
  async function followUp(id,baseline,{question,nodeId}){
    const api=window.KnowledgeEchoAPI;
    if(!api?.config?.aiEnabled||!validText(question))return null;
    const nodes=buildNodes(id,baseline);
    const current=nodes.some(node=>node.id===nodeId)?nodeId:configs.get(id).nodes.find(node=>node.kind!=='extension')?.id;
    if(!current)return null;
    const s=state(id);
    const history=(s.turns||[]).slice(-12).map(turn=>({question:turn.question,patch:turn.patch}));
    const result=await api.rehearsalExplore({caseId:id,nodeId:current,question,history});
    const patch=result?.patch;
    if(!patch)return null;
    if(patch.type==='locate'){
      if(!nodes.some(node=>node.id===patch.target))return null;
      reveal(id,patch.target);
      persist();
      return {type:'locate',target:patch.target};
    }
    const node=turnNode({question,patch},demoCases[id],new Set(nodes.map(item=>item.id)));
    if(!node)return null;
    s.turns=[...(s.turns||[]),{question,patch}].slice(-30);
    reveal(id,node.id);
    persist();
    return {type:'add',node};
  }
  return {state,persist,view,toggle,reveal,ask,followUp};
}
