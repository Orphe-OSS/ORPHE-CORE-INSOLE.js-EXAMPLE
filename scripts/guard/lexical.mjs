// Literal ranges are protected because whitespace inside strings/templates is program data.
// This scanner does not interpret expressions or execute page code.
export function literalEnd(code,start) {
  const quote=code[start]; let i=start+1;
  while(i<code.length) {
    const c=code[i++];
    if(c === '\\') { i++; continue; }
    if(c === quote) return i;
    if(quote === '`' && c === '$' && code[i] === '{') i=expressionEnd(code,i+1);
  }
  return code.length;
}
function regexEnd(code,start) {
  let i=start+1,bracket=false;
  while(i<code.length) {
    const c=code[i++];
    if(c === '\\') {i++;continue;}
    if(c === '[') bracket=true;if(c === ']') bracket=false;
    if(c === '/' && !bracket) { while(/[a-z]/i.test(code[i] ?? '') && i<code.length) i++;return i; }
    if(c === '\n') return start+1;
  }
  return start+1;
}
const regexAllowed = last => !last || /^[=([{,:;!?&|+*%~<>-]$/.test(last) || /^(?:return|throw|case|typeof|void|delete|yield|await|else|do|in|of)$/.test(last);
function expressionEnd(code,start) {
  let i=start,depth=1,last='';
  while(i<code.length && depth) {
    const c=code[i],n=code[i+1];
    if(c === '"' || c === "'" || c === '`') {i=literalEnd(code,i);last='value';continue;}
    if(c === '/' && n === '/') {const end=code.indexOf('\n',i);i=end<0?code.length:end;continue;}
    if(c === '/' && n === '*') {const end=code.indexOf('*/',i+2);i=end<0?code.length:end+2;continue;}
    if(c === '/' && regexAllowed(last)) {const end=regexEnd(code,i);if(end>i+1) {i=end;last='value';continue;}}
    if(/[A-Za-z_$]/.test(c)) {const word=code.slice(i).match(/^[\w$]+/)[0];last=word;i+=word.length;continue;}
    if(c === '{') depth++;if(c === '}') depth--;
    if(!/\s/.test(c)) last=c;i++;
  }
  return i;
}
export function protectedRanges(code) {
  const ranges=[];let i=0,last='';
  while(i<code.length) {
    const c=code[i],n=code[i+1],start=i;
    if(c === '"' || c === "'" || c === '`') { i=literalEnd(code,i);ranges.push([start,i]);last='value';continue; }
    if(c === '/' && n === '*') {const end=code.indexOf('*/',i+2);i=end<0?code.length:end+2;ranges.push([start,i]);continue;}
    if(c === '/' && n === '/') {const end=code.indexOf('\n',i);i=end<0?code.length:end;ranges.push([start,i]);continue;}
    if(c === '/' && regexAllowed(last)) {const end=regexEnd(code,i);if(end>i+1) {i=end;ranges.push([start,i]);last='value';continue;}}
    if(/[A-Za-z_$]/.test(c)) {const word=code.slice(i).match(/^[\w$]+/)[0];last=word;i+=word.length;continue;}
    if(!/\s/.test(c)) last=c;i++;
  }
  return ranges;
}
