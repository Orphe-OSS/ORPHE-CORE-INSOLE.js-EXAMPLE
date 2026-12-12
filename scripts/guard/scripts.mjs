import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { protectedRanges } from './lexical.mjs';
import { collect, lf, attrsKey, issue, unique } from './common.mjs';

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

// A deliberately small data grammar. Hooks may READ state, never assign/call/evaluate code in arguments.
function dataOnly(text) {
  const tokens = text.match(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|(?:\d+(?:\.\d+)?|\.\d+)|[A-Za-z_$][\w$]*|[^\s]/g) || [];
  let i=0;
  function value() {
    const t=tokens[i++];
    if (!t) return false;
    if (t === '-' || t === '+') return /^\d/.test(tokens[i++] || '');
    if (t === '{') {
      if (tokens[i] === '}') { i++; return true; }
      do { const key=tokens[i++]; if (!/^(?:["']|[\w$])/.test(key || '') || ['__proto__','constructor','prototype'].includes(key)) return false;
        if (tokens[i++] !== ':' || !value()) return false;
        if (tokens[i] !== ',') break; i++;
      } while (tokens[i] !== '}');
      return tokens[i++] === '}';
    }
    if (t === '[') {
      if (tokens[i] === ']') { i++; return true; }
      do { if (!value()) return false; if (tokens[i] !== ',') break; i++; } while(tokens[i] !== ']');
      return tokens[i++] === ']';
    }
    if (/^["']|^\d|^\.\d/.test(t)) return true;
    if (!/^[A-Za-z_$][\w$]*$/.test(t) || /^(?:new|delete|await|yield|function|class|this|import)$/.test(t)) return false;
    while (tokens[i] === '.' || tokens[i] === '[') {
      if (tokens[i++] === '.') { const p=tokens[i++]; if (!/^[A-Za-z_$][\w$]*$/.test(p || '') || /^(?:constructor|prototype|__proto__)$/.test(p)) return false; }
      else { if (!/^\d+$/.test(tokens[i++] || '') || tokens[i++] !== ']') return false; }
    }
    return true;
  }
  if (!tokens.length) return true;
  do { if (!value()) return false; if (tokens[i] !== ',') break; i++; } while(i<tokens.length);
  return i === tokens.length;
}
export function safeHook(line) {
  const match = line.match(/^try\s*\{\s*window\.(OrpheSite|OrpheShell)\s*&&\s*window\.\1\.([\w.]+)\((.*)\);\s*\}\s*catch\s*(?:\(\s*[A-Za-z_$][\w$]*\s*\))?\s*\{\s*\}\s*\/\/\s*\[(site-kit|shell)\]\s*$/);
  if (!match) return false;
  const [,target,method,args,marker]=match;
  if (target === 'OrpheSite' && (marker !== 'site-kit' || !/^(?:track|result|feedback\.(?:hide|show))$/.test(method))) return false;
  if (target === 'OrpheShell' && (marker !== 'shell' || !/^[A-Za-z][\w]*$/.test(method) || /constructor|prototype/.test(method))) return false;
  if (!dataOnly(args)) return false;
  try { new vm.Script(line); return true; } catch { return false; }
}
export function compareCode(before,after) {
  if (lf(before) === lf(after)) return null;
  const a=lines(before), b=lines(after);
  let i=0, previous='';
  for (const line of b) {
    if (a[i]?.value === line.value) { previous=a[i++].value; continue; }
    if (line.safe && !/^[\"']/.test(a[i]?.value ?? '') && safeHook(line.value) && (!previous || /[;{}]\s*(?:\/\/.*)?$/.test(previous))) continue;
    return `line ${line.number}: expected ${JSON.stringify(a[i]?.value?.slice(0,140) ?? '<end>')}; got ${JSON.stringify(line.value.slice(0,140))}`;
  }
  if (i < a.length) return `removed line ${a[i].number}: ${a[i].value.slice(0,140)}`;
  if (lf(before) !== lf(after)) {
    // Syntax-check only changed code, never evaluate it. Module grammar accepts both script styles.
    const checked=spawnSync(process.execPath,['--check','--input-type=module'],{input:after,encoding:'utf8',maxBuffer:8*1024*1024});
    if(checked.status !== 0) return 'changed script is not syntactically self-contained: '+(checked.stderr ?? checked.error?.message ?? '').split('\n').find(l=>/Error/.test(l));
  }
  return null;
}
export const hookBlock = script => !script.attrs.src && lines(script.body).length > 0 && lines(script.body).every(l=>l.safe && safeHook(l.value)) && Object.keys(script.attrs).length === 0;
export function guardScripts(base,head,example) {
  const a=collect(base,example), b=collect(head,example), out=[];
  const fail=(file,message)=>out.push(issue('scripts',example,file,message));
  for (const file of unique([...a.scripts,...b.scripts])) {
    const before=a.texts.get(file), after=b.texts.get(file);
    if (before === undefined) { fail(file,'new external script: requires reviewed allow entry'); continue; }
    if (after === undefined) { fail(file,'script removed or no longer reachable'); continue; }
    const error=compareCode(before,after);
    if (error) fail(file,error);
  }
  for (const [file, parsed] of a.html) {
    const next=b.html.get(file);
    if (!next) { fail(file,'HTML entry point removed'); continue; }
    let j=0;
    for (const old of parsed.scripts) {
      while (next.scripts[j] && hookBlock(next.scripts[j]) && !hookBlock(old)) j++;
      const current=next.scripts[j++];
      if (!current) { fail(file,`script #${old.ordinal+1} removed (${old.attrs.src ?? 'inline'})`); continue; }
      if (attrsKey(old.attrs) !== attrsKey(current.attrs)) fail(file,`script #${old.ordinal+1}: order/src/attributes changed: ${attrsKey(old.attrs)} → ${attrsKey(current.attrs)}`);
      const error=compareCode(old.body,current.body);
      if (error) fail(file,`inline script #${old.ordinal+1} (base HTML line ${old.line}): ${error}`);
    }
    for (;j<next.scripts.length;j++) if (!hookBlock(next.scripts[j])) fail(file,`new script #${j+1} is not a guarded hook block`);
  }
  for (const [file,p] of b.html) if (!a.html.has(file) && p.scripts.length) fail(file,'new HTML with executable scripts requires review');
  return out;
}
