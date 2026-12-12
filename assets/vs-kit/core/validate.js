export const budgets = { character: { triangles: 6000, drawCalls: 12 }, venue: { triangles: 150000, drawCalls: 150 }, prop: { triangles: 3000 } };
export const joints = ['hips', 'spine', 'chest', 'neck', 'head', 'shoulderL', 'shoulderR', 'elbowL', 'elbowR', 'handL', 'handR', 'hipL', 'hipR', 'kneeL', 'kneeR', 'footL', 'footR'];
const bilingual = value => value && ['ja', 'en'].every(k => typeof value[k] === 'string' && value[k].trim());
const positive = value => Number.isFinite(value) && value > 0;
const point = value => value && (value.isObject3D || (['x', 'y', 'z'].every(k => Number.isFinite(value[k]))) || (Array.isArray(value) && value.length === 3 && value.every(Number.isFinite)));
export function measure(object) {
  let triangles = 0, drawCalls = 0;
  object?.traverse?.(node => {
    if (!node.isMesh && !node.isPoints && !node.isLine) return;
    const geometry = node.geometry;
    const count = geometry?.index?.count ?? geometry?.attributes?.position?.count ?? 0;
    if (node.isMesh) triangles += Math.floor(Math.min(count, geometry?.drawRange?.count ?? Infinity) / 3) * (node.isInstancedMesh ? node.count : 1);
    drawCalls += Array.isArray(node.material) ? (geometry?.groups?.length || node.material.length) : 1;
  });
  return { triangles, drawCalls };
}
export function validateDescriptor(d) {
  const problems = [];
  if (!d || typeof d !== 'object') return ['descriptor: missing object'];
  if (!['character', 'venue', 'prop', 'env'].includes(d.kind)) problems.push('kind: invalid');
  if (typeof d.id !== 'string' || !/^(character|venue|prop|env)-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(d.id) || !d.id.startsWith(`${d.kind}-`)) problems.push('id: invalid or wrong kind prefix');
  for (const field of ['name', 'summary']) if (!bilingual(d[field])) problems.push(`${field}: Japanese and English required`);
  if (!Array.isArray(d.tags) || d.tags.some(v => typeof v !== 'string')) problems.push('tags: string array required');
  if (d.rig !== undefined && !['full', 'none'].includes(d.rig)) problems.push('rig: full or none required');
  if (typeof d.create !== 'function') problems.push('create: function required');
  if (!Array.isArray(d.options)) problems.push('options: array required');
  const keys = new Set();
  for (const o of Array.isArray(d.options) ? d.options : []) {
    if (!o || typeof o !== 'object') { problems.push('option: object required'); continue; }
    if (!/^[a-zA-Z][\w]*$/.test(o.key) || keys.has(o.key)) problems.push(`option ${o.key}: invalid or duplicate key`);
    keys.add(o.key);
    if (!bilingual(o.label)) problems.push(`option ${o.key}: bilingual label required`);
    if (!['select', 'color', 'range', 'boolean', 'seed', 'text'].includes(o.type)) problems.push(`option ${o.key}: invalid type`);
    if (!Object.hasOwn(o, 'default')) problems.push(`option ${o.key}: default required`);
    if (o.type === 'select' && (!Array.isArray(o.choices) || !o.choices.length || !o.choices.includes(o.default))) problems.push(`option ${o.key}: invalid choices/default`);
    if (o.type === 'range' && !(Number.isFinite(o.min) && Number.isFinite(o.max) && o.max > o.min && positive(o.step) && o.default >= o.min && o.default <= o.max)) problems.push(`option ${o.key}: invalid range/default`);
    if (o.type === 'boolean' && typeof o.default !== 'boolean') problems.push(`option ${o.key}: boolean default required`);
    if (o.type === 'color' && !/^#[\da-f]{6}$/i.test(o.default)) problems.push(`option ${o.key}: hex color required`);
    if (o.type === 'seed' && !Number.isInteger(o.default)) problems.push(`option ${o.key}: integer seed required`);
    if (o.type === 'text' && !(Number.isInteger(o.maxLength) && o.maxLength > 0 && typeof o.default === 'string' && o.default.length <= o.maxLength)) problems.push(`option ${o.key}: bounded text required`);
  }
  return problems;
}
export function validateSkin(object) {
  const problems=[];
  object?.traverse?.(node=>{
    if(!node.isSkinnedMesh)return;
    const {position,skinIndex,skinWeight}=node.geometry?.attributes||{},bones=node.skeleton?.bones;
    const prefix=`skin ${node.name||'mesh'}`;
    if(!bones?.length||!position||skinIndex?.itemSize!==4||skinWeight?.itemSize!==4||skinIndex.count!==position.count||skinWeight.count!==position.count){problems.push(`${prefix}: skeleton and matching four-component skin attributes required`);return;}
    for(let i=0;i<position.count;i++){
      let sum=0;
      for(let j=0;j<4;j++){
        const weight=skinWeight.array[i*4+j],index=skinIndex.array[i*4+j];sum+=weight;
        if(!Number.isFinite(weight)||weight<0||!Number.isInteger(index)||index<0||index>=bones.length){problems.push(`${prefix}: invalid weight or bone index`);return;}
      }
      if(Math.abs(sum-1)>1e-4){problems.push(`${prefix}: weights must sum to one`);return;}
    }
  });
  return problems;
}
export function validateInstance(d, instance) {
  const problems = [];
  if (!instance || typeof instance !== 'object') return ['instance: missing object'];
  if (!instance.object?.isObject3D) problems.push('object: THREE.Object3D required');
  for (const key of ['radius', 'height']) if (!positive(instance.bounds?.[key])) problems.push(`bounds.${key}: positive finite number required`);
  for (const key of ['triangles', 'drawCalls']) {
    const value = instance.stats?.[key];
    if (!(Number.isInteger(value) && value >= 0)) problems.push(`stats.${key}: nonnegative integer required`);
    if (value > (budgets[d.kind]?.[key] ?? Infinity)) problems.push(`budget.${key}: ${value} > ${budgets[d.kind][key]}`);
  }
  if (!instance.anchors || typeof instance.anchors !== 'object') problems.push('anchors: object required');
  if (d.kind === 'venue') {
    if (!point(instance.anchors?.spawn)) problems.push('anchors.spawn: point required');
    const camera = instance.anchors?.cameraDefault;
    if (!point(camera?.position) || !point(camera?.lookAt)) problems.push('anchors.cameraDefault: position + lookAt required');
    if (!point(instance.anchors?.sun)) problems.push('anchors.sun: direction required');
  }
  if (d.kind === 'character' && (d.rig ?? 'full') === 'full') {
    for (const joint of joints) if (!instance.anchors?.[joint]?.isObject3D) problems.push(`anchors.${joint}: Object3D required`);
    if (!Array.isArray(instance.animations) || !instance.animations.length || instance.animations.some(v => typeof v !== 'string')) problems.push('animations: nonempty string array required');
    if (typeof instance.play !== 'function') problems.push('play: function required');
  }
  for (const method of ['update', 'setState', 'play', 'pose', 'setJoint']) if (instance[method] !== undefined && typeof instance[method] !== 'function') problems.push(`${method}: expected function`);
  if (typeof instance.dispose !== 'function') problems.push('dispose: function required');
  problems.push(...validateSkin(instance.object));
  return problems;
}
export function validate(d, instance) {
  return [...validateDescriptor(d), ...(arguments.length > 1 ? validateInstance(d, instance) : [])];
}
