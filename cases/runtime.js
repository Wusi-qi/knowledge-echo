/* Case payloads use the v1 contract. This adapter guards the fields used by the current UI. */
const KnowledgeCases=(()=>{
  const legacyIds=['cervical','photography','sleep'];
  const defaults=()=>[];
  const id=value=>typeof value==='string'&&/^[a-z0-9][a-z0-9_-]{0,63}$/.test(value);
  const text=(value,fallback='')=>typeof value==='string'&&value.trim()?value:fallback;
  const list=value=>Array.isArray(value)?value:[];
  const availableModes={
    photo_mini_v1:{type:'interactive_2d',modes:['aperture','shutter','iso']},
    receptor_competition_v1:{type:'interactive_2d',modes:['caffeine']},
    sleep_timeline_v1:{type:'interactive_2d',modes:['pressure','rhythm','both']},
    cervical_discussion_v1:{type:'scene_3d',modes:[]}
  };
  const root=new URL('.',document.currentScript.src);
  async function json(name) {
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),5000);
    try {
      const response=await fetch(new URL(name,root),{signal:controller.signal});
      if(!response.ok) throw Error('HTTP '+response.status);
      return await response.json();
    } finally {clearTimeout(timer);}
  }
  function sourceURL(data) {
    const {url,questionId,answerId}=data.answer||{};
    if(data.dataStatus!=='published'||typeof questionId!=='string'||typeof answerId!=='string'||!/^\d+$/.test(questionId)||!/^\d+$/.test(answerId)) return '';
    try {
      const source=new URL(url);
      if(source.protocol==='https:'&&['zhihu.com','www.zhihu.com'].includes(source.hostname)
        &&!source.username&&!source.password&&!source.port&&!source.search&&!source.hash
        &&source.pathname.replace(/\/$/,'')==='/question/'+questionId+'/answer/'+answerId) return source.href;
    } catch {}
    return '';
  }
  function adapt(data,entry,registryModes) {
    const display=entry.display||{};
    const caseId=entry.id;
    const source=sourceURL(data);
    const released=data.dataStatus==='published'&&!!source;
    const fragments=new Map(list(data.sourceFragments).filter(fragment=>id(fragment?.id)).map(fragment=>[fragment.id,fragment]));
    const media=value=>{
      if(value?.kind!=='preset'||!id(value.id)) return null;
      return {id:value.id,alt:text(value.alt)};
    };
    function readBlock(block) {
      if(!['paragraph','heading','image'].includes(block?.type)) return null;
      const kind=block.origin?.kind;
      const refs=list(block.origin?.sourceRefs).map(key=>fragments.get(key)).filter(Boolean);
      const quote=kind==='zhihu_quote'&&released&&refs.length===1&&refs[0].kind==='zhihu_quote'&&refs[0].quote===block.text;
      if(kind==='zhihu_quote'&&!quote) return null;
      const content=text(block.text);
      const image=block.type==='image'?media(block.media):null;
      if(block.type==='image'?!image:!content) return null;
      return {type:block.type,text:content,media:image,caption:text(block.caption),
        label:quote?'知乎原文':kind==='ai_supplement'?'AI 补充':kind==='editorial'?'编辑整理':'',refs};
    }
    const byNode=new Map();
    for(const raw of list(data.nodes).slice(0,64)) {
      if(!id(raw?.id)||byNode.has(raw.id)) continue;
      const blocks=list(raw.blocks).map(readBlock).filter(Boolean);
      if(!blocks.some(block=>block.type==='paragraph')) blocks.unshift({
        type:'paragraph',text:text(raw.description,'暂无知识讲解。'),refs:[]
      });
      const p=raw.presentation;
      const spec=Object.hasOwn(availableModes,p?.component)?availableModes[p.component]:null;
      const registered=spec&&registryModes.has(p.component)&&p.type===spec.type;
      const mode=registered&&spec.modes.includes(p.config?.mode)?p.config.mode:
        registered&&p.component==='cervical_discussion_v1'&&caseId==='cervical'?'3d':'text';
      byNode.set(raw.id,{id:raw.id,title:text(raw.title,'未命名节点'),description:text(raw.description),
        label:text(display.labels?.[raw.id],text(raw.description,'知识节点 · 示例')),
        points:list(display.points?.[raw.id]).filter(item=>typeof item==='string'),blocks,mode,
        unavailable:p?.type!=='article'&&mode==='text',
        speakers:mode==='3d'?list(p.config?.speakers):[]});
    }
    if(!byNode.size) byNode.set('overview',{id:'overview',title:'主题简介',label:'知识说明',points:[],
      blocks:[{type:'paragraph',text:'节点配置暂不可用。',refs:[]}],mode:'text'});
    const answer=data.answer||{};
    const stats=['upvotes','favorites','comments'].flatMap((key,i)=>
      Number.isSafeInteger(answer.stats?.[key])&&answer.stats[key]>=0
        ?[answer.stats[key].toLocaleString('zh-CN')+' '+['赞同','收藏','评论'][i]]:[]);
    return {id:caseId,title:text(data.title,entry.title),question:text(answer.title,entry.title),
      author:text(answer.author?.name,'未提供答主'),bio:text(answer.author?.bio),summary:text(answer.summary?.text,'暂无摘要。'),
      stats:stats.join(' · '),wordCount:Number.isSafeInteger(answer.stats?.wordCount)&&answer.stats.wordCount>=0?answer.stats.wordCount:null,
      cover:media(data.cover),tags:list(data.tags).filter(item=>typeof item==='string'),display,
      internal:entry.status==='internal',demo:!released,source,fragments:[...fragments.values()],
      nodes:[...byNode.values()],byNode,entry:byNode.has(data.entryNodeId)?data.entryNodeId:byNode.keys().next().value,
      relations:list(data.relations).filter(link=>byNode.has(link?.from)&&byNode.has(link?.to)&&link.from!==link.to),
      comments:list(data.comments).filter(c=>id(c?.id)&&text(c.text)&&c.kind===(released?'zhihu_comment':'demo')).map(c=>({
        id:c.id,question:c.text,likes:Number.isInteger(c.likes)&&c.likes>=0?c.likes:null,node:byNode.has(c.nodeId)?c.nodeId:null
      })),
      questions:list(data.recommendedQuestions).filter(item=>byNode.has(item?.nodeId)&&text(item.text)),
      degraded:!!entry.degraded};
  }
  async function load(seeds) {
    try {
      const remote=await window.KnowledgeEchoAPI?.request('/api/catalog');
      const remoteCases=list(remote?.cases).filter(item=>id(item?.entry?.id)&&id(item?.data?.id));
      if(remoteCases.length){
        const registryModes=new Set(list(remote.templates).filter(t=>t?.status==='available').map(t=>t.schemaComponent));
        return remoteCases.map(item=>adapt(item.data,item.entry,registryModes))
          .filter(item=>item.nodes.length);
      }
    } catch {}
    const [registry,templates]=await Promise.allSettled([json('registry.json'),json('templates.json')]);
    const registered=list(templates.value?.templates).filter(t=>t?.status==='available');
    const registryModes=new Set(registered.map(t=>t.schemaComponent));
    const entries=list(registry.value?.cases).filter(entry=>id(entry?.id)&&
      ['available','internal'].includes(entry.status)&&entry.preview==='product_canvas'&&entry.payload===entry.id+'.json');
    const fallback=seeds.map(seed=>({id:seed.id,title:seed.title,status:'available'}));
    const selection=entries.some(e=>e.status==='available')?entries:fallback;
    const unique=[...new Map(selection.map(entry=>[entry.id,entry])).values()];
    return Promise.all(unique.map(async entry=>{
      let data;
      try {
        if(!entry.payload) throw Error('Missing payload');
        data=await json(entry.payload);
        if(data?.schemaVersion!=='1.0.0'||data.id!==entry.id||!Array.isArray(data.nodes)) throw Error('Invalid payload');
      } catch {
        const seed=seeds.find(item=>item.id===entry.id);
        return adapt(seed||{title:entry.title},{...entry,degraded:true},registryModes);
      }
      return adapt(data,entry,registryModes);
    }));
  }
  function readSaved() {
    const storageKey = () => window.KnowledgeEchoAPI?.storageKey?.('savedIds') || 'knowledgeEcho.guest.savedIds.v1';
    function read(key) {
      try {return JSON.parse(localStorage.getItem(key)||'null');} catch {return null;}
    }
    const key=storageKey();
    const stable=read(key);
    if(Array.isArray(stable)) return [...new Set(stable.filter(id))];
    const guest=window.KnowledgeEchoAPI?.storageScope?.()==='guest';
    const legacyStable=guest?read('knowledgeEchoSavedIds'):null;
    if(Array.isArray(legacyStable)){
      const result=[...new Set(legacyStable.filter(id))];
      save(result);
      return result;
    }
    const previous=guest?read('knowledgeEchoSaved'):null;
    const result=guest&&Array.isArray(previous)?[...new Set(previous.map(value=>Number.isInteger(value)?legacyIds[value]:null).filter(Boolean))]:defaults();
    save(result);
    return result;
  }
  function save(ids) {
    const key=window.KnowledgeEchoAPI?.storageKey?.('savedIds') || 'knowledgeEcho.guest.savedIds.v1';
    try {localStorage.setItem(key,JSON.stringify(ids));} catch {}
  }
  return {load,readSaved,save};
})();
