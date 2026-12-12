import { literalEnd } from '../guard/lexical.mjs';
// Lexical inventory, not execution. Keep uncertain computed arguments for human review.
export function tokens(code) {
  const out=[]; let i=0,line=1;
  while(i<code.length) {
    const start=i,at=line,c=code[i],n=code[i+1];
    if (/\s/.test(c)) { if(c === '\n') line++; i++; continue; }
    if(c === '/' && n === '/') { while(i<code.length && code[i] !== '\n') i++; continue; }
    if(c === '/' && n === '*') { i+=2;while(i<code.length && !(code[i] === '*' && code[i+1] === '/')) { if(code[i++] === '\n') line++; } i+=2;continue; }
    if(c === '"' || c === "'" || c === '`') {
      i=literalEnd(code,start); line+=code.slice(start,i).split('\n').length-1;
      out.push({type:c === '`' ? 'template' : 'string',value:code.slice(start+1,i-1),raw:code.slice(start,i),start,end:i,line:at}); continue;
    }
    const word=code.slice(i).match(/^[A-Za-z_$][\w$]*|^\d+(?:\.\d+)?/);
    if(word) { i+=word[0].length; out.push({type:/^\d/.test(word[0])?'number':'identifier',value:word[0],start,end:i,line:at});continue; }
    out.push({type:'punctuation',value:c,start,end:++i,line:at});
  }
  return out;
}
export function analyzeJS(code,file,offset=0) {
  const ts=tokens(code), calls=[], declarations=[], globals=[], imports=[], configurations=[], identifiers=new Map();
  let depth=0;
  for(let i=0;i<ts.length;i++) {
    const t=ts[i],next=ts[i+1];
    if(t.value === '{') depth++; if(t.value === '}') depth--;
    if(t.type === 'identifier') {
      if(!identifiers.has(t.value)) identifiers.set(t.value,{name:t.value,file,firstLine:t.line+offset,uses:0});
      identifiers.get(t.value).uses++;
    }
    if(['function','class'].includes(t.value) && next?.type === 'identifier') declarations.push({name:next.value,kind:t.value,depth,file,line:t.line+offset});
    if(['let','const','var'].includes(t.value)) {
      let nesting=0,pattern=true;
      for(let k=i+1;k<ts.length;k++) {
        const item=ts[k],v=item.value;
        if(nesting===0 && ([';',')','in','of'].includes(v))) break;
        if(nesting===0 && v === '=') {pattern=false;continue;}
        if(nesting===0 && v === ',') {pattern=true;continue;}
        if(pattern && item.type==='identifier' && ts[k+1]?.value!==':') declarations.push({name:v,kind:t.value,depth,file,line:item.line+offset});
        if(['[','{','('].includes(v)) nesting++;
        if([']','}',')'].includes(v)) nesting--;
      }
    }
    if((t.value==='from' || t.value==='import') && next?.type==='string') imports.push({file,line:t.line+offset,url:next.value});
    if(t.value==='import' && next?.value==='(' && ts[i+2]?.type==='string') imports.push({file,line:t.line+offset,url:ts[i+2].value});
    if(['streamingMode','dataStreamingMode','profile','namePrefix','range','autoReconnect','forceDeviceSelection'].includes(t.value) && next?.value===':') configurations.push({file,line:t.line+offset,key:t.value,expression:code.slice(t.start,Math.min(code.length,t.start+140))});
    if(['window','document','globalThis'].includes(t.value) && next?.value === '.' && ts[i+2]?.type === 'identifier') globals.push({name:t.value+'.'+ts[i+2].value,file,line:t.line+offset});
    if(t.type !== 'identifier' || next?.value !== '(') continue;
    let level=1,j=i+2;
    for(;j<ts.length;j++) { if(ts[j].value === '(') level++; if(ts[j].value === ')' && --level === 0) break; }
    // Above balance only changes on parentheses; strings are single tokens.
    const arg=ts[i+2],last=ts[j];
    calls.push({method:t.value,receiver:ts[i-1]?.value === '.' ? ts[i-2]?.value : null,arg:arg?.type === 'string' || arg?.type === 'template' ? arg.value : null,dynamic:arg?.type === 'template' && arg.value.includes('${'),file,line:t.line+offset,expression:code.slice(t.start,Math.min(last?.end ?? t.end,t.start+360))});
  }
  return {calls,declarations,globals,imports,configurations,identifierReferences:[...identifiers.values()]};
}
