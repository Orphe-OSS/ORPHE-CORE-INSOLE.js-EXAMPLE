#!/usr/bin/env node
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { pageEntries } from '../apply-site-kit.mjs';
import { enableSite, inspect, run, issues } from './bridge-utils.mjs';
const selected = ['index.html','VISUALIZE/index.html','GAME-PINGPONG/index.html','GAME-HURDLE/index.html','HUB/index.html','play/index.html','stats/index.html','privacy/index.html','ASSET-KIT/index.html'];
const pages = process.argv.includes('--all') ? [...pageEntries().keys()] : process.argv.slice(2).filter(p=>!p.startsWith('--')).length ? process.argv.slice(2).filter(p=>!p.startsWith('--')) : selected;
mkdirSync('.shots',{recursive:true});mkdirSync('.preview',{recursive:true});
const records=[];
async function smoke(page) {
 const name=page.replace(/\/index\.html$/,'').replace(/[^a-z0-9-]/gi,'-').toLowerCase();
 const result=await run({url:page+'?lang=ja&sitekit-debug=1',viewport:{w:1440,h:900},initSource:enableSite+`Object.defineProperty(navigator,'bluetooth',{value:undefined,configurable:true});`+(page.startsWith('POSE/')?'window.__cameraAlerts=[];window.alert=m=>window.__cameraAlerts.push(String(m));':'')+(page.startsWith('p5.ORPHE.')?'window.name="ORPHE-CORE";':''),steps:[
 {wait:1200},{eval:inspect,as:'desktop'},{shot:`adopt-${name}-desktop.png`},{shot:`adopt-${name}-full.jpg`,full:true,scale:.4},
 {viewport:{w:390,h:844,mobile:true}},{wait:300},{eval:inspect,as:'mobile'},{shot:`adopt-${name}-mobile.png`}
 ]});
 writeFileSync(`.shots/adopt-${name}.json`,JSON.stringify(result,null,2));
 const entry={page,ok:result.ok,error:result.error,...result.results,issues:issues(result.logs)};records.push(entry);
 console.log(JSON.stringify(entry));
 if(!result.ok||entry.desktop?.version!=='0.6.0'||entry.desktop?.entries!==1||entry.mobile?.entries!==1)process.exitCode=1;
}
for(let i=0;i<pages.length;i+=2)await Promise.allSettled(pages.slice(i,i+2).map(smoke)).then(rs=>rs.forEach(r=>{if(r.status==='rejected'){console.error(r.reason);process.exitCode=1;}}));
// A targeted rerun refreshes its rows without losing the complete smoke table.
for(const [page] of pageEntries()) {
 if(records.some(r=>r.page===page))continue;
 const name=page.replace(/\/index\.html$/,'').replace(/[^a-z0-9-]/gi,'-').toLowerCase();
 const file=`.shots/adopt-${name}.json`;
 if(existsSync(file)) {const result=JSON.parse(readFileSync(file,'utf8'));records.push({page,ok:result.ok,error:result.error,...result.results,issues:issues(result.logs)});}
}
records.sort((a,b)=>a.page.localeCompare(b.page));
writeFileSync('.preview/fin-adopt-smoke.json',JSON.stringify(records,null,2));
writeFileSync('.preview/fin-adopt-smoke.md',['# SDK v0.6.0 smoke','',`対象 ${records.length} ページ。解析通信は analytics:false。1440×900 と 390×844。画像・生ログは .shots/adopt-*。`,'','| Page | Version | Desktop entry | Mobile entry | Logs / error |','|---|---|---:|---:|---|',...records.map(r=>`| ${r.page} | ${r.desktop?.version||'—'} | ${r.desktop?.entries??'—'} | ${r.mobile?.entries??'—'} | ${JSON.stringify(r.error||r.issues).replaceAll('|','\\|')} |`),''].join('\n'));
