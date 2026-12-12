import { parseHTML, unique } from './common.mjs';
import { protectedRanges } from './lexical.mjs';
function unescapeJS(value) {
  return value.replace(/\\(?:u\{([\da-f]+)\}|u([\da-f]{4})|x([\da-f]{2})|([\s\S]))/gi,(_,a,b,c,d)=>a||b||c?String.fromCodePoint(parseInt(a||b||c,16)):({n:'\n',r:'\r',t:'\t'}[d]??d));
}
function jsTokens(code) {
  const ranges=new Map(protectedRanges(code).map(([a,b])=>[a,b]));const tokens=[];let i=0;
  while(i<code.length) {
    if(/\s/.test(code[i])) {i++;continue;}
    const end=ranges.get(i);
    if(end) {
      const raw=code.slice(i,end);
      if(/^['"`]/.test(raw)) tokens.push({kind:'string',value:unescapeJS(raw.slice(1,-1)),dynamic:raw[0]==='`'&&raw.includes('${')});
      i=end;continue;
    }
    const m=code.slice(i).match(/^(?:[A-Za-z_$][\w$]*|\d+|=>|\?\.|===|==|[^\s])/);
    tokens.push({kind:'token',value:m[0]});i+=m[0].length;
  }
  return tokens;
}
// Resolve only statically spelled strings and simple string aliases/concatenation.
// Never execute example code to discover a URL.
export function scriptLoads(code) {
  const tokens=jsTokens(code), aliases=new Map(), xhr=new Set(), result=[];
  const at=i=>tokens[i]?.value;
  function value(i,seen=new Set()) {
    const t=tokens[i];if(!t) return null;
    let text,end=i+1;
    if(t.kind==='string'&&!t.dynamic) text=t.value;
    else if(aliases.has(t.value)&&!seen.has(t.value)) {const next=new Set(seen);next.add(t.value);const v=value(aliases.get(t.value),next);if(!v)return null;text=v.text;}
    else if(at(i)==='new'&&at(i+1)==='URL'&&at(i+2)==='(') return value(i+3,seen);
    else return null;
    if(at(end)==='+') {const right=value(end+1,seen);if(!right)return null;text+=right.text;end=right.end;}
    return {text,end};
  }
  for(let i=0;i<tokens.length;i++) {
    if(['const','let','var'].includes(at(i)) && at(i+2)==='=') aliases.set(at(i+1),i+3);
    if(at(i+1)==='='&&at(i+2)==='new'&&at(i+3)==='XMLHttpRequest') xhr.add(at(i));
  }
  const add=i=>{const v=value(i);if(v) result.push(v.text);};
  const loaders=new Set('fetch Request WebSocket EventSource Worker SharedWorker Audio Image import load loadSound loadImage loadFont loadJSON loadStrings loadTable loadXML loadBytes loadModel loadShader createImg createVideo createAudio sendBeacon'.split(' '));
  for(let i=0;i<tokens.length;i++) {
    // Property names containing loader words are not calls; arguments are parsed
    // from token boundaries, so comments and documentation strings cannot match.
    if(loaders.has(at(i))&&at(i+1)==='(') {add(i+2); if(at(i)==='loadShader') {let j=i+2;while(j<tokens.length&&![')',','].includes(at(j))) j++;if(at(j)===',')add(j+1);}}
    if(at(i)==='import'&&tokens[i+1]?.kind==='string') add(i+1);
    if(at(i)==='from'&&tokens[i+1]?.kind==='string') add(i+1);
    if(xhr.has(at(i))&&at(i+1)==='.'&&at(i+2)==='open'&&at(i+3)==='(') {
      let j=i+4;while(j<tokens.length&&![')',','].includes(at(j))) j++;if(at(j)===',')add(j+1);
    }
    if(['src','poster','srcset'].includes(at(i)) && at(i-1)==='.' && at(i+1)==='=') add(i+2);
    if(at(i)==='setAttribute'&&at(i+1)==='('&&['src','poster'].includes(at(i+2))&&at(i+3)===',') add(i+4);
  }
  return unique(result);
}
function cssLoads(code) {
  // Strip comments without touching quoted URL data.
  code=code.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\/\*[\s\S]*?\*\//g,m=>m.startsWith('/*')?' ':m);
  const urls=[];
  const re=/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\burl\(\s*(?:"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)'|((?:\\[\da-f]{1,6}\s?|\\.|[^\s)])+))\s*\)|@import\s+(?:"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)')/gi;
  for(const m of code.matchAll(re)) {const url=m[1]??m[2]??m[3]??m[4]??m[5];if(url!==undefined)urls.push(url.replace(/\\([\da-f]{1,6})\s?|\\(.)/gi,(_,hex,c)=>hex?String.fromCodePoint(parseInt(hex,16)):c));}
  return urls;
}
export function loadedURLs(file,text) {
  if(/\.m?js$/i.test(file)) return scriptLoads(text);
  if(/\.css$/i.test(file)) return unique(cssLoads(text));
  if(!/\.(?:html?|svg)$/i.test(file)) return [];
  const urls=[],p=parseHTML(text);
  for(const n of p.nodes) {
    if(['script','img','audio','video','source','iframe','track','embed','input'].includes(n.tag)&&n.attrs.src) urls.push(n.attrs.src);
    if(n.tag==='link'&&/(?:^|\s)(?:stylesheet|preload|modulepreload|icon|apple-touch-icon|mask-icon)(?:\s|$)/i.test(n.attrs.rel??'')&&n.attrs.href) urls.push(n.attrs.href);
    if(n.tag==='video'&&n.attrs.poster) urls.push(n.attrs.poster);
    if(['img','source'].includes(n.tag)&&n.attrs.srcset) urls.push(...n.attrs.srcset.split(',').map(s=>s.trim().split(/\s/)[0]));
    if(n.tag==='object'&&n.attrs.data) urls.push(n.attrs.data);
    if(n.tag==='form'&&n.attrs.action) urls.push(n.attrs.action);
    if(['image','use'].includes(n.tag)) urls.push(...[n.attrs.href,n.attrs['xlink:href']].filter(Boolean));
    if(n.attrs.style) urls.push(...cssLoads(n.attrs.style));
    if(n.tag==='style') urls.push(...cssLoads(n.body));
    if(n.tag==='script'&&!n.attrs.src) urls.push(...scriptLoads(n.body));
    for(const [key,value] of Object.entries(n.attrs)) if(key.startsWith('on')) urls.push(...scriptLoads(value));
  }
  return unique(urls);
}
export function thirdParty(url) {
  if(!/^(?:(?:https?|wss?):)?\/\//i.test(url)) return false;
  try {return new URL(url.startsWith('//')?'https:'+url:url).hostname!=='orphe-oss.github.io';} catch {return true;}
}
