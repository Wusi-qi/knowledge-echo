const statuses={available:'已实现',internal:'内部测试',planned:'待开发',lab:'实验室'};
const sources={demo:'教学示例 · 来源未核验',pending:'待采集与核验',verified:'已核验'};
const modes={aperture:'光圈',shutter:'快门',iso:'ISO',pressure:'睡眠压力',rhythm:'昼夜节律',both:'双曲线'};
const views={article:'图文讲解',interactive_2d:'2D 演示',scene_3d:'3D 探索'};
const root=new URL('../',import.meta.url);
const q=id=>document.getElementById(id);
let openId, revision=0;

function element(tag,value,className) {
  const node=document.createElement(tag);
  if(value) node.textContent=value;
  if(className) node.className=className;
  return node;
}
function chip(text,status) {
  return element('span',text,'chip'+(status?' '+status:''));
}
function link(text,url,className) {
  const node=element('a',text,className);
  node.href=url;
  return node;
}
async function readJSON(url) {
  const response=await fetch(url);
  if(!response.ok) throw new Error('HTTP '+response.status);
  return response.json();
}
const caseFile=name=>new URL(name,import.meta.url);
function showNodes(target,nodes,entry) {
  const list=element('ul',null,'nodes');
  for(const node of nodes) {
    const row=element('li');
    row.append(element('span',node.title));
    const presentation=node.presentation;
    const label=presentation
      ? [views[presentation.type],modes[presentation.config?.mode],node.id===entry?'默认节点':null].filter(Boolean).join(' · ')
      : '规划节点';
    row.append(element('small',label));
    list.append(row);
  }
  target.append(element('hr',null,'rule'),element('h3',entry?'知识节点':'知识节点草案'),list);
}
function catalog(entries,select) {
  const nav=q('case-list');
  for(const status of ['available','internal','planned']) {
    nav.append(element('p',statuses[status],'catalog-label'));
    for(const entry of entries.filter(item=>item.status===status)) {
      const button=element('button',null,'case-choice');
      button.type='button';
      button.dataset.caseId=entry.id;
      button.append(element('strong',entry.title),element('small',entry.domain));
      button.onclick=()=>{
        if(location.hash!=='#'+entry.id) history.replaceState(null,'','#'+entry.id);
        select(entry);
        if(matchMedia('(max-width: 700px)').matches) q('case-detail').scrollIntoView({block:'start'});
      };
      nav.append(button);
    }
  }
}
function templateCatalog(templates) {
  for(const item of templates) {
    const row=element('details',null,'template');
    const summary=element('summary',item.title);
    summary.append(chip(statuses[item.status],item.status));
    const list=element('dl');
    for(const [label,text] of [
      ['模板 ID',item.id],['Schema',item.schemaComponent||'待映射'],
      ['输入',item.inputs.join('、')],['动作',item.actions.join('、')],
      ['资产',item.assets.join('、')],['边界',item.boundary]
    ]) list.append(element('dt',label),element('dd',text));
    if(item.implementation?.pullRequest) {
      const cell=element('dd');
      cell.append(link('查看独立实验室 PR #'+item.implementation.pullRequest,
        'https://github.com/Wusi-qi/knowledge-echo/pull/'+item.implementation.pullRequest));
      list.append(element('dt','实现'),cell);
    }
    row.append(summary,list);
    q('template-list').append(row);
  }
}
async function init() {
  const [{cases},{templates}]=await Promise.all([
    readJSON(caseFile('registry.json')),
    readJSON(caseFile('templates.json'))
  ]);
  const templateMap=new Map(templates.map(item=>[item.id,item]));
  const payloads=new Map();
  async function select(entry) {
    if(openId===entry.id) return;
    openId=entry.id;
    const token=++revision;
    const target=q('case-detail');
    for(const button of q('case-list').querySelectorAll('button')) {
      button.setAttribute('aria-current',String(button.dataset.caseId===entry.id));
    }
    const meta=element('div',null,'meta');
    meta.append(chip(entry.domain),chip(statuses[entry.status],entry.status),chip(sources[entry.sourceStatus]));
    target.replaceChildren(meta,element('h2',entry.title,'case-title'));
    if(entry.status==='planned') {
      target.append(element('p','待开发。节点和模板为规划草案，目前没有已核验的原文。','subtle'));
    }
    const chips=element('div',null,'chips');
    for(const id of entry.templateIds) {
      const item=templateMap.get(id);
      if(item) chips.append(chip(item.title+' · '+statuses[item.status],item.status));
    }
    if(entry.status==='planned') {
      target.append(element('h3','拟用模板'),chips);
      showNodes(target,entry.plannedNodes);
      target.append(link('查看案例登记配置',caseFile('registry.json')));
      return;
    }

    const actions=element('div',null,'actions');
    if(entry.preview==='product_canvas') {
      const url=new URL('index.html',root);
      url.searchParams.set('casePreview',entry.id);
      actions.append(link('预览正式案例',url,'button'));
    }
    if(!/^[a-z0-9-]+\.json$/.test(entry.payload||'')) {
      target.append(element('p','案例配置路径无效。','subtle'));
      return;
    }
    const file=caseFile(entry.payload);
    actions.append(link('查看案例 JSON',file));
    target.append(actions,element('h3','使用的模板'),chips);
    const status=element('p','正在加载知识节点…','subtle');
    target.append(status);
    try {
      if(!payloads.has(entry.id)) payloads.set(entry.id,readJSON(file));
      const data=await payloads.get(entry.id);
      if(data.id!==entry.id||data.schemaVersion!=='1.0.0'||!Array.isArray(data.nodes)) throw new Error('Invalid case data');
      if(token!==revision) return;
      status.remove();
      showNodes(target,data.nodes,data.entryNodeId);
    } catch {
      payloads.delete(entry.id);
      if(token!==revision) return;
      status.textContent='知识节点暂时无法读取。';
      const retry=element('button','重试','case-choice');
      retry.type='button';
      retry.onclick=()=>{openId=undefined;select(entry);};
      status.after(retry);
    }
  }
  const route=()=>select(cases.find(entry=>'#'+entry.id===location.hash)||cases[0]);
  catalog(cases,select);
  templateCatalog(templates);
  q('load-status').hidden=true;
  q('workspace').hidden=false;
  q('templates').hidden=false;
  await route();
  addEventListener('hashchange',()=>{if(location.hash!=='#templates') route();});
}
init().catch(()=>{q('load-status').textContent='案例库暂时无法读取。请刷新重试，并确认页面经 HTTP 服务访问。';});
