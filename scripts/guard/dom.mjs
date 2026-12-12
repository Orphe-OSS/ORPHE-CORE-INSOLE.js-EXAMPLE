import { collect, attrsKey, unique, issue, localPath } from './common.mjs';
import { compareCode } from './scripts.mjs';
import { sanctioned, scriptPartition } from './sanctioned.mjs';
import { alignScripts, scriptLabel } from './alignment.mjs';
export const vendor = file => /(?:^|\/)(?:[^/]*\.min\.js|p5(?:\.[\w]+)*\.js|chart\.js|pose\.js|bluejelly\.js|(?:camera|drawing|control)_utils(?:_3d)?\.js)$/.test(file);
export function contracts(code, file) {
  const selectors=[], dynamic=[], globals=[];
  const re=/(?:\b(getElementById|getElementsByClassName|getElementsByName|getElementsByTagName|querySelectorAll|querySelector|selectAll|select|parent)|\b(jQuery)|(?<![\w$])(\$))\s*\(\s*([^\n;]*)/g;
  for (const m of code.matchAll(re)) {
    const method=m[1] || m[2] || m[3], argument=m[4], line=code.slice(0,m.index).split('\n').length;
    const literal=argument.match(/^(["'`])((?:\\.|(?!\1)[^\\])*)\1\s*(?:,|\))/);
    if (!literal || literal[2].includes('${') || literal[2].includes('\\')) { dynamic.push({file,line,method,expression:argument.slice(0,200)}); continue; }
    let value=literal[2];
    if (method === 'getElementById' || method === 'parent') value='#'+value.replace(/^#/,'');
    else if (method === 'getElementsByClassName') value='.'+value.trim().split(/\s+/).join('.');
    else if (method === 'getElementsByName') value=`[name="${value}"]`;
    if (!value.startsWith('<')) selectors.push({file,line,method,selector:value});
  }
  for (const m of code.matchAll(/\b(window|document)\.([A-Za-z_$][\w$]*)/g)) globals.push(`${m[1]}.${m[2]}`);
  return {selectors,dynamic,globals:unique(globals)};
}
function splitSelector(selector) {
  let depth=0, quote='', part='', parts=[], combinator=' ';
  for (let i=0;i<selector.length;i++) {
    const c=selector[i];
    if (quote) { part+=c; if (c === quote && selector[i-1] !== '\\') quote=''; continue; }
    if (c === '"' || c === "'") { quote=c; part+=c; continue; }
    if (c === '[') depth++; if (c === ']') depth--;
    if (!depth && /[\s>+~]/.test(c)) {
      if (part) { parts.push({part,combinator}); part=''; combinator=' '; }
      if (c.trim()) combinator=c;
    } else part+=c;
  }
  if (part) parts.push({part,combinator});
  return parts;
}
function simple(node,selector) {
  let rest=selector;
  const tag=rest.match(/^(\*|[\w-]+)/);
  if (tag) { if (tag[1] !== '*' && node.tag !== tag[1].toLowerCase()) return false; rest=rest.slice(tag[0].length); }
  while(rest) {
    let m=rest.match(/^([.#])([\w-]+)/);
    if (m) { if (m[1] === '#' ? node.attrs.id !== m[2] : !(node.attrs.class ?? '').split(/\s+/).includes(m[2])) return false; rest=rest.slice(m[0].length); continue; }
    m=rest.match(/^\[([\w:-]+)(?:\s*([~|^$*]?=)\s*(?:"([^"]*)"|'([^']*)'|([^\]\s]+)))?\s*\]/);
    if (m) {
      const value=node.attrs[m[1]], wanted=m[3] ?? m[4] ?? m[5];
      if (value === undefined) return false;
      if (m[2] && !({'=':()=>value === wanted,'~=':()=>value.split(/\s+/).includes(wanted),'|=':()=>value === wanted || value.startsWith(wanted+'-'),'^=':()=>value.startsWith(wanted),'$=':()=>value.endsWith(wanted),'*=':()=>value.includes(wanted)}[m[2]]())) return false;
      rest=rest.slice(m[0].length); continue;
    }
    // State is runtime-owned. Match its structural target, not its current checked/visible state.
    m=rest.match(/^:(checked|disabled|enabled|focus|hover|active|visible|hidden)\b/);
    if (m) { rest=rest.slice(m[0].length); continue; }
    throw new Error(`Unsupported selector syntax: ${rest}`);
  }
  return true;
}
export function select(nodes,selector) {
  // Commas inside attributes are not split; functional pseudo selectors deliberately fail closed.
  if (/[():]/.test(selector.replace(/:(checked|disabled|enabled|focus|hover|active|visible|hidden)\b/g,''))) throw new Error('Complex selector');
  const groups=selector.split(/,(?=(?:[^"']|"[^"]*"|'[^']*')*$)/).map(s=>splitSelector(s.trim()));
  function match(node,parts,index) {
    if (!node || !simple(node,parts[index].part)) return false;
    if (!index) return true;
    const op=parts[index].combinator;
    if (op === '>') return match(node.parent,parts,index-1);
    if (op === '+' || op === '~') {
      const siblings=nodes.filter(n=>n.parent === node.parent && n.index<node.index);
      return op === '+' ? match(siblings.at(-1),parts,index-1) : siblings.some(n=>match(n,parts,index-1));
    }
    for(let p=node.parent;p;p=p.parent) if(match(p,parts,index-1)) return true;
    return false;
  }
  return nodes.filter(n=>groups.some(parts=>parts.length && match(n,parts,parts.length-1)));
}
const semantic = node => Object.fromEntries(Object.entries(node.attrs).filter(([k])=>/^(?:id|name|value|type|checked|selected|multiple|min|max|step|width|height|for|data-.+|on.+)$/.test(k)));
function counterpart(old,node) {
  if (old.tag !== node.tag) return false;
  if (!(old.attrs.class ?? '').split(/\s+/).filter(Boolean).every(c=>(node.attrs.class ?? '').split(/\s+/).includes(c))) return false;
  return Object.entries(semantic(old)).every(([k,v])=> k.startsWith('on') ? !compareCode(v,node.attrs[k] ?? '') : node.attrs[k] === v);
}
const skeleton = parsed => {
  const nodes=parsed.nodes.filter(n=>!['script','style','link','meta','title'].includes(n.tag));
  return JSON.stringify(nodes.map(n=>[n.tag,n.attrs.id ?? '',n.attrs.class ?? '',nodes.indexOf(n.parent)]));
};
function checkLoadOrder(old,next,pairs,fail) {
  const mapped=new Map(pairs),used=new Set(mapped.values());
  for(const node of old.styles) {
    const current=next.styles.find(n=>!used.has(n)&&n.tag===node.tag&&attrsKey(n.attrs)===attrsKey(node.attrs));
    if(current) {mapped.set(node,current);used.add(current);}
    else fail(`stylesheet removed/attributes changed at base line ${node.line}`);
  }
  for(const node of next.styles) if(node.tag==='link'&&!used.has(node)&&!sanctioned(node)) fail(`new stylesheet at line ${node.line} (${node.attrs.href}) is unsanctioned`);
  const ordered=old.order.filter(n=>mapped.has(n));
  for(let i=0;i<ordered.length;i++) for(let j=i+1;j<ordered.length;j++) {
    const x=ordered[i],y=ordered[j];
    if(x.tag==='script'&&y.tag==='script') continue; // Report script moves once, in scripts guard.
    if(mapped.get(x).index>mapped.get(y).index) fail(`script/CSS load order changed: <${x.tag}> at base line ${x.line} crossed <${y.tag}> at base line ${y.line}`);
  }
}
export function guardDOM(base,head,example) {
  const a=collect(base,example), b=collect(head,example), out=[];
  const infrastructure=new Set();
  for(const [file,parsed] of a.html) for(const n of parsed.scripts) if(sanctioned(n)) infrastructure.add(localPath(file,n.attrs.src));
  const code=[...a.texts].filter(([f])=>/\.m?js$/.test(f) && !vendor(f) && !infrastructure.has(f)).map(([f,t])=>contracts(t,f));
  const fail=(file,message)=>out.push(issue('dom',example,file,message));
  for (const [file,old] of a.html) {
    const next=b.html.get(file); if (!next) { fail(file,'HTML entry point removed'); continue; }
    const all=[...code,...old.scripts.filter(n=>!n.attrs.src).map(n=>contracts(n.body,file))];
    const ids=p=>p.nodes.reduce((map,n)=>{if(n.attrs.id) map.set(n.attrs.id,(map.get(n.attrs.id)||0)+1);return map;},new Map());
    const oldIds=ids(old), newIds=ids(next);
    for(const [id,count] of oldIds) if ((newIds.get(id)||0)<count) fail(file,`removed/renamed id #${id} (${count} → ${newIds.get(id)||0})`);
    for(const [id,count] of newIds) if(count>1 && count>(oldIds.get(id)||0)) fail(file,`duplicated id #${id} (${count})`);
    const targets=new Set();
    for(const c of all.flatMap(c=>c.selectors)) {try {for(const n of select(old.nodes,c.selector)) targets.add(n);} catch { /* Report unsupported selectors below. */ }}
    const consumed=new Set(), anchors=[];
    for(const n of old.nodes) {
      if (!targets.has(n) && !n.attrs.id && !n.attrs.class && !Object.keys(semantic(n)).length && !/^(?:input|select|option|textarea|button|audio|img|canvas|form)$/.test(n.tag)) continue;
      if (['script','style','link'].includes(n.tag)) continue;
      const found=next.nodes.find(m=>!consumed.has(m.index) && counterpart(n,m));
      if (!found) fail(file,`DOM contract lost: <${n.tag}> at base line ${n.line} ${attrsKey({...semantic(n),class:n.attrs.class ?? ''})}`);
      else { consumed.add(found.index); anchors.push([n,found]); if (/^(?:option|textarea)$/.test(n.tag) && !('value' in n.attrs) && n.body !== found.body) fail(file,`implicit ${n.tag} value changed at base line ${n.line}`); }
    }
    // Synchronous scripts must see the same baseline anchors while the parser is running.
    const parts=scriptPartition(old.scripts,next.scripts);
    const aligned=alignScripts(parts.before,parts.after,compareCode);
    const replacementPairs=[...parts.retired].map((n,i)=>[n,[...parts.replacements][i]]);
    for (const [script,current] of [...aligned.pairs,...replacementPairs]) {
      if (!current || script.attrs.type === 'module' || script.attrs.src && ('defer' in script.attrs || 'async' in script.attrs)) continue;
      const crossed=anchors.find(([n,m])=>(n.index<script.index)!==(m.index<current.index));
      if (crossed) fail(file,`${scriptLabel(script)} crossed DOM anchor <${crossed[0].tag}> #${crossed[0].attrs.id ?? ''} at base line ${crossed[0].line}; parser-time availability changed`);
    }
    const unresolved=[];
    for(const c of all.flatMap(c=>c.selectors)) {
      try {
        const before=select(old.nodes,c.selector), after=select(next.nodes,c.selector);
        if(before.length && after.length !== before.length) fail(file,`selector ${JSON.stringify(c.selector)} target count ${before.length} → ${after.length} (${c.file}:${c.line})`);
        else if (before.some((n,i)=>!counterpart(n,after[i]))) fail(file,`selector ${JSON.stringify(c.selector)} target/order changed (${c.file}:${c.line})`);
      } catch { unresolved.push(c.selector); }
    }
    const unknownDynamic=all.flatMap(c=>c.dynamic).filter(c=> !['getElementById','parent'].includes(c.method) && !/^["'`]#[\w-]*(?:\$\{[^}]+\}[\w-]*)*["'`]\s*\)/.test(c.expression));
    if((unresolved.length || unknownDynamic.length) && skeleton(old) !== skeleton(next)) fail(file,`complex selector / unresolved dynamic selector needs reviewed DOM diff: ${unique([...unresolved,...unknownDynamic.map(c=>c.method+'('+c.expression)]).join(', ')}; unsupported selectors fail closed when structure changes`);
    checkLoadOrder(old,next,[...aligned.pairs,...replacementPairs],message=>fail(file,message));
    for(const n of next.nodes) {
      for(const [key,value] of Object.entries(n.attrs)) if(key.startsWith('on') && !old.nodes.some(o=>o.tag === n.tag && o.attrs[key] === value)) fail(file,`new inline handler ${key} on <${n.tag}> at line ${n.line}`);
    }
    for(const n of next.nodes) if('srcdoc' in n.attrs && !old.nodes.some(o=>o.tag===n.tag && o.attrs.srcdoc===n.attrs.srcdoc)) fail(file,'new or changed srcdoc executable content');
    const special=p=>p.nodes.filter(n=>n.tag === 'base' || (n.tag === 'meta' && /refresh/i.test(n.attrs['http-equiv'] ?? ''))).map(n=>attrsKey(n.attrs));
    if(JSON.stringify(special(old)) !== JSON.stringify(special(next))) fail(file,'base URL / meta refresh changed');
  }
  return out;
}
