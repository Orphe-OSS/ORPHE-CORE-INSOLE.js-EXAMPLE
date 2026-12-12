import { readFileSync } from 'node:fs';
import { attrsKey } from './common.mjs';
const rules=JSON.parse(readFileSync(new URL('./sanctioned.json',import.meta.url),'utf8')).tags;
export function sanctioned(node) {
  if (node.duplicateAttrs?.length || node.body.trim()) return null;
  return rules.find(rule=>{
    if(node.tag !== rule.tag) return false;
    if(!Object.entries(rule.required).every(([k,v])=>node.attrs[k] === v)) return false;
    if(rule.localCSSAttribute && !/^(?:\.\/)?(?:[\w-]+\/)*[\w.-]+\.css$/.test(node.attrs[rule.localCSSAttribute] ?? '')) return false;
    return Object.keys(node.attrs).every(k=>k in rule.required || k === rule.localCSSAttribute || rule.dataAttributes && /^data-[\w-]+$/.test(k));
  }) ?? null;
}
// Legacy analytics is NOT independently exempt: only a one-for-one replacement
// at the same position among non-infrastructure scripts may retire it.
export function scriptPartition(before,after) {
  const a=before.filter(n=>!sanctioned(n)), b=after.filter(n=>!sanctioned(n));
  const removed=new Set(), replacements=new Set();
  for(const rule of rules.filter(r=>r.replaces)) {
    const legacy=a.filter(n=>!n.body.trim() && !n.duplicateAttrs?.length && attrsKey(n.attrs) === attrsKey(rule.replaces));
    const kits=after.filter(n=>sanctioned(n)?.id === rule.id);
    if(legacy.length !== 1 || kits.length !== 1 || before.some(n=>sanctioned(n)?.id === rule.id)) continue;
    const old=legacy[0], kit=kits[0];
    const oldPrefix=a.slice(0,a.indexOf(old));
    const newPrefix=b.filter(n=>n.index<kit.index);
    // The script guard separately validates prefix identities/order/edits. A
    // permitted hook in a preceding inline script must not block this rewrite.
    if(oldPrefix.length !== newPrefix.length) continue;
    // Existing legacy tags in head make this an addition, not a replacement.
    if(b.some(n=>n.attrs.src === rule.replaces.src)) continue;
    removed.add(old); replacements.add(kit);
  }
  return {before:a.filter(n=>!removed.has(n)),after:b,retired:removed,replacements};
}
