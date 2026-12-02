/* Versioned local overlay. Public v1 payloads stay immutable. */
const SleepExploration=(()=>{
  const key='knowledgeEcho.exploration.v1.sleep';
  const fresh=()=>({version:1,caseId:'sleep',view:'personal',turns:[],canvas:{}});
  const sources={initial:'初始回答',other:'其他回答',ai:'AI 补充'};
  const validText=s=>typeof s==='string'&&s.trim().length>0&&s.length<=2000;
  const validId=s=>typeof s==='string'&&/^[a-z][a-z0-9-]{0,63}$/.test(s);
  function mock(question,current,graph){
    const other=/其他|别的|观点|答主/.test(question);
    const nap=/午睡|小睡/.test(question);
    const light=/光照|晨光|阳光/.test(question);
    if(other)return {type:'supplement',target:current,source:'other',text:'从作息记录的角度，可以对照不同日子的清醒时长与困意变化。这是一条虚构的补充观点。'};
    if(nap||light){
      const id=nap?'personal-nap':'personal-light';
      if(graph.byNode.has(id))return {type:'locate',target:id,text:'你的地图中已有这个节点，已定位。'};
      return {type:'add',id,target:nap?'pressure':'rhythm',source:nap?'ai':'other',title:nap?'午睡与睡眠压力':'晨光与昼夜节律',text:nap?'白天的小睡可以释放一部分睡眠压力。观察午睡前后困意变化，有助于理解睡眠时间轴。':'这条示例观点从每天接触晨光的时间切入，观察环境光线与作息节律的关系。',presentation:{type:'article'}};
    }
    const found=graph.nodes.find(n=>question.includes(n.title.replace(/[？?]$/,''))||n.id==='caffeine'&&question.includes('咖啡因'));
    if(found)return {type:'locate',target:found.id,text:'已定位到相关知识节点。'};
    return {type:'answer',target:current,source:'ai',text:/疲劳|困意|很累/.test(question)?'疲劳描述身体或精神的疲惫，困意描述入睡倾向，两者可以不同步。':'本地演示支持区分疲劳与困意、探索午睡或晨光、定位咖啡因节点，以及补充其他答主观点。'};
  }
  function apply(graph,p){
    if(!p||!graph.byNode.has(p.target)||!validText(p.text))return false;
    if(p.type==='locate')return p.source===undefined && p.sourceRef===undefined;
    const validRef=typeof p.sourceRef==='string'&&(
      p.sourceRef==='mock-sleep-'+p.source||p.sourceRef==='ai-server'
    );
    if(!['other','ai'].includes(p.source)||!validRef)return false;
    if(p.type==='answer'||p.type==='supplement')return true;
    if(p.type!=='add'||!validId(p.id)||!p.id.startsWith('personal-')||graph.byNode.has(p.id)||!validText(p.title))return false;
    const refs=Array.isArray(p.citations)?p.citations:[];
    const n={id:p.id,title:p.title,label:sources[p.source]+(p.remote?' · AI 生成':' · Mock'),description:p.text,source:p.source,remote:!!p.remote,citations:refs,points:[],speakers:[],mode:'text',unavailable:p.presentation?.type!=='article'||!!p.presentation?.component,blocks:[{type:'paragraph',text:p.text,refs}]};
    graph.nodes.push(n);graph.byNode.set(n.id,n);graph.relations.push({from:p.target,to:n.id,type:'related'});return true;
  }
  const clone=base=>({...base,nodes:[...base.nodes],byNode:new Map(base.byNode),relations:[...base.relations]});
  let session=fresh(),graph;
  function rebuild(base){
    graph=clone(base);
    session.turns=session.turns.filter(t=>validText(t?.question)&&apply(graph,t.patch));
  }
  function init(base){
    try{const s=JSON.parse(localStorage.getItem(key));
      if(s?.version===1&&s.caseId==='sleep'&&Array.isArray(s.turns))session={...fresh(),view:s.view==='original'?'original':'personal',turns:s.turns.slice(0,200),canvas:s.canvas&&typeof s.canvas==='object'?s.canvas:{}};
    }catch{}
    rebuild(base);
  }
  function save(){try{localStorage.setItem(key,JSON.stringify(session));return true;}catch{return false;}}
  async function ask(question,current){
    if(!validText(question)||session.turns.length>=200)return null;
    let patch=null;
    if(window.KnowledgeEchoAPI?.config?.aiEnabled){
      try{
        const result=await window.KnowledgeEchoAPI.explore({caseId:'sleep',nodeId:current,question});
        patch=result?.patch||null;
      }catch(error){
        if(!['AUTH_REQUIRED','AI_NOT_CONFIGURED'].includes(error.code))throw error;
      }
    }
    if(!patch)patch=mock(question,current,graph);
    if(patch.source&&patch.sourceRef!=='ai-server')patch.sourceRef='mock-sleep-'+patch.source;
    if(!apply(graph,patch))return null;
    session.turns.push({question,patch});return patch;
  }
  return {
    init,
    ask,
    save,
    sources,
    get session(){return session;},
    get graph(){return graph;},
    hydrate(next,base){
      if(next?.version===1&&next.caseId==='sleep'&&Array.isArray(next.turns)){
        session={...fresh(),view:next.view==='original'?'original':'personal',turns:next.turns.slice(0,200),canvas:next.canvas&&typeof next.canvas==='object'?next.canvas:{}};
      }
      rebuild(base);save();
    },
    reset(base){session=fresh();rebuild(base);save();}
  };
})();
