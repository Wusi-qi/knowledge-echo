import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {adaptPilotAdd, caffeineTopic, resolvePresentation} from '../cases/presentation-pilot.mjs';
const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const registry = read('../cases/templates.json');
const sleep = read('../cases/sleep.json');
const nodes = sleep.nodes.filter(node => node.id !== 'caffeine');
const sources = new Map([['mock-sleep-ai',{kind:'ai'}]]);
const context = {caseId:'sleep', nodes, sources, registry};
const presentation = {type:'interactive_2d',component:'receptor_competition_v1',config:{mode:'caffeine'}};
const response = {topic:caffeineTopic,patch:{
  type:'add',id:'personal-caffeine',target:'pressure',title:'咖啡因与受体',text:'示例解释',
  source:'ai',sourceRef:'mock-sleep-ai',presentation
}};
const changed = patch => ({...response,patch:{...response.patch,...patch}});
test('static and dynamic caffeine share a resolver and survive serialization',()=>{
  const added=adaptPilotAdd(JSON.parse(JSON.stringify(response)),context);
  assert.equal(added.type,'add');
  assert.equal(added.node.mode,'caffeine');
  assert.deepEqual(added.node.presentation,resolvePresentation(presentation,{registry,caseId:'sleep'}).presentation);
  assert.equal(added.node.sourceRef,'mock-sleep-ai');
  assert.ok(!nodes.some(node=>node.id===added.node.id));
});
test('static photography remains available; dynamic photography is disabled',()=>{
  const photo={type:'interactive_2d',component:'photo_mini_v1',config:{mode:'iso'}};
  assert.equal(resolvePresentation(photo,{registry,caseId:'photography'}).mode,'iso');
  assert.equal(adaptPilotAdd(changed({presentation:photo}),context).node.fallbackReason,'dynamic-disabled');
});
test('bad modes, unknown IDs, injected resource paths and HTML fall back with source intact',()=>{
  for(const [value,reason] of [
    [{...presentation,config:{mode:'other'}},'invalid-config'],
    [{...presentation,config:{mode:'caffeine',url:'https://example.com/'}},'invalid-config'],
    [{...presentation,html:'<script>'},'invalid-presentation'],
    [{...presentation,component:'made_up'},'unknown-component']
  ]){
    const {node}=adaptPilotAdd(changed({presentation:value}),context);
    assert.deepEqual(node.presentation,{type:'article'});
    assert.equal(node.fallbackReason,reason);
    assert.equal(node.sourceRef,'mock-sleep-ai');
  }
});
test('case, topic and deployed registry restrict dynamic matching',()=>{
  assert.equal(adaptPilotAdd(response,{...context,caseId:'photography'}).node.fallbackReason,'out-of-scope');
  assert.equal(adaptPilotAdd({...response,topic:'unrelated'},context).node.fallbackReason,'out-of-scope');
  assert.equal(adaptPilotAdd(response,{...context,registry:{templates:[]}}).node.fallbackReason,'unknown-component');
});
test('a bad source or parent rejects the patch',()=>{
  assert.equal(adaptPilotAdd(changed({sourceRef:'missing'}),context).reason,'invalid-source');
  assert.equal(adaptPilotAdd(changed({source:'other'}),context).reason,'invalid-source');
  assert.equal(adaptPilotAdd(changed({target:'missing'}),context).reason,'invalid-patch');
});
test('deduplicates production caffeine and personal nodes by concept, not keywords',()=>{
  assert.deepEqual(adaptPilotAdd(response,{...context,nodes:sleep.nodes}),{type:'locate',target:'caffeine'});
  const {node}=adaptPilotAdd(response,context);
  assert.deepEqual(adaptPilotAdd(response,{...context,nodes:[...nodes,node]}),{type:'locate',target:'personal-caffeine'});
  assert.equal(adaptPilotAdd(changed({id:'personal-existing'}),{
    ...context,nodes:[...nodes,{id:'personal-existing'}]
  }).reason,'duplicate-id');
});
