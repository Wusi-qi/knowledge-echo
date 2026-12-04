const component = 'receptor_competition_v1';
export const caffeineTopic = 'caffeine-receptor';
const validId = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,63}$/.test(value);
const validText = value => typeof value === 'string' && value.trim() && value.length <= 2000;
const exact = (value, keys) => value !== null && typeof value === 'object' &&
  !Array.isArray(value) && Object.keys(value).length === keys.length &&
  keys.every(key => Object.hasOwn(value, key));
const article = reason => ({presentation:{type:'article'}, mode:'text', reason});

export function resolvePresentation(value, {registry, caseId, topic, dynamic = false}) {
  if (value === undefined || exact(value, ['type']) && value.type === 'article') return article(null);
  if (!exact(value, ['type', 'component', 'config'])) return article('invalid-presentation');
  const definition = registry?.templates?.find(entry =>
    entry.status === 'available' && entry.schemaComponent === value.component &&
    entry.capabilityAudit?.presentation.type === value.type);
  if (!definition) return article('unknown-component');

  if (value.component === 'cervical_discussion_v1' && !dynamic && caseId === 'cervical') {
    // The existing 3D renderer and its contract remain responsible for static scene configuration.
    return {mode:'legacy-static-scene', reason:null};
  }
  if (dynamic && (value.component !== component || definition.capabilityAudit.dynamicNode.eligibleForPilot !== true)) {
    return article('dynamic-disabled');
  }
  const {allowedModes} = definition.capabilityAudit.presentation;
  if (!exact(value.config, ['mode']) || !Array.isArray(allowedModes) || !allowedModes.includes(value.config.mode)) return article('invalid-config');
  if (dynamic && (caseId !== 'sleep' || topic !== caffeineTopic)) return article('out-of-scope');
  if (value.component === component && (caseId !== 'sleep' || value.config.mode !== 'caffeine')) {
    return article('out-of-scope');
  }
  return {
    presentation:{type:value.type, component:value.component, config:{mode:value.config.mode}},
    mode:value.config.mode,
    reason:null
  };
}

export function adaptPilotAdd(response, {caseId, nodes, registry, sources}) {
  const {topic, patch} = response ?? {};
  if (!patch || patch.type !== 'add' || !validId(patch.id) || !patch.id.startsWith('personal-') ||
      !validId(patch.target) || !nodes.some(node => node.id === patch.target) ||
      !validText(patch.title) || !validText(patch.text)) {
    return {type:'reject', reason:'invalid-patch'};
  }
  const source = sources.get(patch.sourceRef);
  if (!validId(patch.sourceRef) || !source || !['ai', 'other'].includes(patch.source) || source.kind !== patch.source) {
    return {type:'reject', reason:'invalid-source'};
  }

  const resolved = resolvePresentation(patch.presentation, {registry, caseId, topic, dynamic:true});
  if (resolved.mode === 'caffeine') {
    const existing = nodes.find(node => {
      if (node.topic !== caffeineTopic && node.id !== 'caffeine') return false;
      return resolvePresentation(node.presentation, {registry, caseId}).mode === 'caffeine';
    });
    if (existing) return {type:'locate', target:existing.id};
  }
  if (nodes.some(node => node.id === patch.id)) return {type:'reject', reason:'duplicate-id'};

  return {type:'add', target:patch.target, node:{
    id:patch.id, title:patch.title, text:patch.text, source:patch.source, sourceRef:patch.sourceRef,
    topic:topic === caffeineTopic ? topic : null,
    presentation:resolved.presentation, mode:resolved.mode, fallbackReason:resolved.reason
  }};
}
