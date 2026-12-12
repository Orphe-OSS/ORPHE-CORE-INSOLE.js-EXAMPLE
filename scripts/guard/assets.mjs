import { sdkDistribution, siteDistribution, retiredSite } from './sdk-distribution.mjs';
import { collect, localPath, unique, issue, parseHTML } from './common.mjs';
import { loadedURLs, thirdParty } from './loads.mjs';
const shared=file=>file.startsWith('assets/');
function checkTexts(base,head,a,b,example,{includeShared=true}={}) {
  const out=[],fail=(file,message)=>out.push(issue('assets',shared(file)?'[shared]':example,file,message));
  for(const [file,text] of a) {
    const refs=loadedURLs(file,text);
    for(const ref of unique(refs)) {
      const candidates=unique([localPath(file,ref),localPath(`${example}/index.html`,ref)].filter(Boolean));
      for(const path of candidates) if((includeShared||!shared(path))&&base.read(path)!==null&&head.read(path)===null&&!retiredSite(path,b)) fail(shared(path)?path:file,`asset removed/renamed: ${ref} → ${path}`);
    }
    if(head.read(file)===null&&!retiredSite(file,b)) fail(file,'referenced file removed/renamed');
  }
  // Moving an existing load between files (analytics → kit) is not a new URL.
  // Only reachable load sites in the baseline count; prose never authorizes it.
  const oldURLs=new Set([...a].flatMap(([file,text])=>loadedURLs(file,text).map(sdkDistribution)));
  for(const [file,text] of b) {
    const old=a.get(file)??'';
    for(const url of loadedURLs(file,text)) if(thirdParty(url)&&!oldURLs.has(sdkDistribution(url))&&!siteDistribution(url)) fail(file,`new third-party URL: ${url}`);
    if(/\.(?:html?|svg)$/.test(file)) for(const n of parseHTML(text).nodes) for(const [key,value] of Object.entries(n.attrs)) {
      if(['src','href','action'].includes(key)&&/^(?:javascript:|data:text\/html)/i.test(value.trim())&&!old.includes(value)) fail(file,`new executable URL: ${value.slice(0,100)}`);
    }
  }
  return out;
}
export function guardAssets(base,head,example,{includeShared=true}={}) {
  const a=collect(base,example),b=collect(head,example),out=[];
  for(const file of a.files) if(head.read(file)===null) out.push(issue('assets',example,file,'base file removed/renamed (includes dynamically loaded assets)'));
  const filter=texts=>new Map([...texts].filter(([f])=>includeShared||!shared(f)));
  return out.concat(checkTexts(base,head,filter(a.texts),filter(b.texts),example,{includeShared}));
}
export function guardSharedAssets(base,head,examples) {
  const a=new Map(),b=new Map(),resources=new Set(),pages=new Map();
  for(const example of examples) {
    const old=collect(base,example);
    for(const file of old.resources) if(shared(file)) resources.add(file);
    for(const [file,text] of old.texts) if(shared(file)) a.set(file,text);
    for(const [file,text] of collect(head,example).texts) { if(shared(file)) b.set(file,text); else if(/\.html$/.test(file)) pages.set(file,text); }
  }
  for(const file of [...a.keys()]) if(retiredSite(file,pages)) a.delete(file);
  const out=checkTexts(base,head,a,b,'[shared]');
  for(const file of resources) if(base.read(file)!==null&&head.read(file)===null&&!retiredSite(file,pages)&&!out.some(i=>i.file===file)) out.push(issue('assets','[shared]',file,'shared asset removed/renamed'));
  return out;
}
