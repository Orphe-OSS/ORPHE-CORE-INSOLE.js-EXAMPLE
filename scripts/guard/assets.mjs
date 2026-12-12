import { collect, references, localPath, unique, issue, decodeHTML } from './common.mjs';
function urls(text) { text=decodeHTML(text).replace(/\\([0-9a-f]{1,6})\s?/gi,(_,hex)=>String.fromCodePoint(parseInt(hex,16))); return unique(text.match(/(?:https?:)?\/\/[^\s<>"'`\\)]+/g) || []).filter(url=>!/^https?:\/\/orphe-oss\.github\.io(?:\/|$)/.test(url)); }
export function guardAssets(base,head,example) {
  const a=collect(base,example), b=collect(head,example), out=[];
  const fail=(file,message)=>out.push(issue('assets',example,file,message));
  // Protect all local files as a conservative superset of dynamic filenames (piano${n}, sound arrays).
  for(const file of a.files) if(head.read(file) === null) fail(file,'base file removed/renamed (includes dynamically loaded assets)');
  for(const [file,text] of a.texts) {
    const refs=references(text);
    const parsed=a.html.get(file);
    if(parsed) refs.push(...parsed.nodes.flatMap(n=>[n.attrs.src,n.attrs.href,n.attrs.poster].filter(Boolean)));
    for(const ref of unique(refs)) {
      const candidates=unique([localPath(file,ref),localPath(`${example}/index.html`,ref)].filter(Boolean));
      for(const path of candidates) if(base.read(path) !== null && head.read(path) === null) fail(file,`asset removed/renamed: ${ref} → ${path}`);
    }
  }
  const oldURLs=new Set([...a.texts.values()].flatMap(urls));
  for(const [file,text] of b.texts) {
    for(const url of urls(text)) if(!oldURLs.has(url)) fail(file,`new third-party URL: ${url}`);
    const old=a.texts.get(file) ?? '';
    for(const m of text.matchAll(/(?:src|href|action)\s*=\s*["']\s*(javascript:[^"']*|data:text\/html[^"']*)/gi)) if(!old.includes(m[1])) fail(file,`new executable URL: ${m[1].slice(0,100)}`);
  }
  return out;
}
