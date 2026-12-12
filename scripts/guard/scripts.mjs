import { sdkDistribution } from './sdk-distribution.mjs';
import { spawnSync } from 'node:child_process';
import { protectedRanges } from './lexical.mjs';
import { collect, lf, issue, unique, localPath } from './common.mjs';

import { safeHook } from './hook-parser.mjs';
import { sanctioned, scriptPartition } from './sanctioned.mjs';
import { alignScripts, scriptAttrs, scriptLabel } from './alignment.mjs';
export { safeHook } from './hook-parser.mjs';

// Only indentation, trailing whitespace and empty lines OUTSIDE literals/comments may change.
// Keeping line boundaries avoids return/throw/postfix automatic-semicolon-insertion changes.
export function lines(code) {
  code=lf(code);
  const ranges=protectedRanges(code); let position=0;
  return code.split('\n').map((line,index)=>{
    const start=position; position+=line.length+1;
    const protectedAt=p=>ranges.some(([a,b])=>p>=a && p<b);
    const leading=line.length-line.trimStart().length, trailing=line.length-line.trimEnd().length;
    const first=protectedAt(start) ? 0 : leading;
    const end=trailing && !protectedAt(start+line.length-1) ? line.length-trailing : line.length;
    return {value:line.slice(first,end),number:index+1,safe:!protectedAt(start)};
  }).filter(line=>line.value !== '' || !line.safe);
}

// Keep directive prologues intact even when comments separate them from the
// opening brace. Tokens inside strings/comments cannot create a fake prologue.
function directiveRanges(code) {
  const protectedAt=new Map(protectedRanges(code)),tokens=[];let i=0;
  while(i<code.length) {
    if(/\s/.test(code[i])) {i++;continue;}
    const end=protectedAt.get(i);
    if(end) {
      if(!code.startsWith('//',i)&&!code.startsWith('/*',i)) tokens.push({value:code.slice(i,end),literal:/^["']/.test(code[i]),start:i,end});
      i=end;continue;
    }
    const value=code.slice(i).match(/^[\w$]+|^./)[0];tokens.push({value,start:i,end:i+value.length});i+=value.length;
  }
  const ranges=[];
  for(let k=0;k<=tokens.length;k++) {
    if(k>0&&tokens[k-1].value!=='{') continue;
    const start=k?tokens[k-1].end:0;let j=k,last;
    while(tokens[j]?.literal) {
      const literal=tokens[j],next=tokens[j+1];
      if(next&&next.value!==';'&&!/\n/.test(code.slice(literal.end,next.start))) break;
      last=literal.start;j+=next?.value===';'?2:1;
    }
    if(last!==undefined) ranges.push([start,last]);
  }
  return ranges;
}

export function compareCode(before,after) {
  before=sdkDistribution(before); after=sdkDistribution(after);
  if (lf(before) === lf(after)) return null;
  before=lf(before); after=lf(after);
  const a=lines(before), b=lines(after),directives=directiveRanges(before);
  const offsets=[];let offset=0;for(const line of before.split('\n')) {offsets.push(offset);offset+=line.length+1;}
  let i=0; const additions=[];
  for (const line of b) {
    if (a[i]?.value === line.value) { i++; continue; }
    const insertion=offsets[(a[i]?.number??offsets.length+1)-1]??before.length;
    if (line.safe && !directives.some(([start,end])=>insertion>=start&&insertion<=end) && safeHook(line.value)) { additions.push(line.number); continue; }
    return `line ${line.number}: expected ${JSON.stringify(a[i]?.value?.slice(0,140) ?? '<end>')}; got ${JSON.stringify(line.value.slice(0,140))}`;
  }
  if (i < a.length) return `removed line ${a[i].number}: ${a[i].value.slice(0,140)}`;
  if (lf(before) !== lf(after)) {
    // Syntax-check only changed code, never evaluate it. Module grammar accepts both script styles.
    // A lexical declaration is illegal in an unbraced body or an expression.
    // Probe insertion sites without executing code so a hook cannot steal control flow.
    const probe=lf(after).split('\n').map((line,i)=>additions.includes(i+1)?`let __orphe_guard_hook_${i};`:line).join('\n');
    const siteCheck=spawnSync(process.execPath,['--check','--input-type=module'],{input:probe,encoding:'utf8'});
    if(siteCheck.status !== 0) return 'hook insertion is not a standalone statement position';
    const checked=spawnSync(process.execPath,['--check','--input-type=module'],{input:after,encoding:'utf8',maxBuffer:8*1024*1024});
    if(checked.status !== 0) return 'changed script is not syntactically self-contained: '+(checked.stderr ?? checked.error?.message ?? '').split('\n').find(l=>/Error/.test(l));
  }
  return null;
}
export function guardScripts(base,head,example) {
  const a=collect(base,example), b=collect(head,example), out=[];
  const fail=(file,message)=>out.push(issue('scripts',example,file,message));
  const infrastructure=new Set();
  for(const [file,parsed] of a.html) {
    const next=b.html.get(file);
    if(!next) { fail(file,'HTML entry point removed'); continue; }
    const parts=scriptPartition(parsed.scripts,next.scripts);
    for(const node of [...parsed.scripts,...next.scripts].filter(n=>sanctioned(n))) infrastructure.add(localPath(file,node.attrs.src));
    for(const node of parts.retired) infrastructure.add(localPath(file,node.attrs.src));
    const aligned=alignScripts(parts.before,parts.after,compareCode);
    for(const [old,current] of aligned.pairs) {
      if(current.duplicateAttrs?.length && JSON.stringify(old.duplicateAttrs)!==JSON.stringify(current.duplicateAttrs)) fail(file,`${scriptLabel(old)}: duplicate attributes changed`);
      if(scriptAttrs(old)!==scriptAttrs(current)) fail(file,`${scriptLabel(old)}: attributes/src changed: ${scriptAttrs(old)} → ${scriptAttrs(current)}`);
      const error=compareCode(old.body,current.body);
      if(error) fail(file,`inline script #${old.ordinal+1} (base HTML line ${old.line}): ${error}`);
    }
    for(const old of aligned.removed) fail(file,`${scriptLabel(old)} removed`);
    for(const node of aligned.added) fail(file,`new script at line ${node.line} (${node.attrs.src ?? 'inline'}) is unsanctioned`);
    for(const [one,two] of aligned.reordered) fail(file,`relative order changed: ${scriptLabel(one)} ↔ ${scriptLabel(two)}`);
  }
  // Only exact infrastructure entry tags are exempt, never arbitrary shared JS.
  for (const file of unique([...a.scripts,...b.scripts])) {
    if(infrastructure.has(file)) continue;
    const before=a.texts.get(file), after=b.texts.get(file);
    if (before === undefined) { fail(file,'new external script: requires reviewed allow entry'); continue; }
    if (after === undefined) { fail(file,'script removed or no longer reachable'); continue; }
    const error=compareCode(before,after);
    if (error) fail(file,error);
  }
  for (const [file,p] of b.html) if (!a.html.has(file) && p.scripts.length) fail(file,'new HTML with executable scripts requires review');
  return out;
}
