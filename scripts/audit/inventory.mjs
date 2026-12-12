#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve, extname } from 'node:path';
import { EXAMPLES } from './examples.mjs';
import { diskSnapshot, collect, sha, unique, references, localPath, attrsKey } from '../guard/common.mjs';
import { contracts, vendor } from '../guard/dom.mjs';
import { analyzeJS } from './javascript.mjs';
const root=fileURLToPath(new URL('../..',import.meta.url));
const snapshot=diskSnapshot(root);
const read=p=>JSON.parse(readFileSync(resolve(root,p),'utf8'));
const overrides=read('scripts/audit/overrides.json'),shots=read('scripts/audit/screenshots.json'),catalog=read('catalog.json');
const version=url=>url.match(/(?:@v?|\/v?|[- ])(\d+\.\d+(?:\.\d+)?(?:[-\w.]*))(?=[/\s;"']|$)/)?.[1] ?? 'not declared';
const inventory=EXAMPLES.map(example=>{
  const c=collect(snapshot,example),manual=overrides.examples[example];
  if(!manual?.reason || !manual?.evidence?.length) throw new Error(`Missing reviewed override/evidence: ${example}`);
  const entry=catalog.entries.find(e=>e.path.replace(/\/$/,'') === example);
  const files=c.files.map(path=>{const bytes=snapshot.read(path);return {path,bytes:bytes.length,sha256:sha(bytes),kind:extname(path).slice(1) || 'untyped'};});
  const sources=[];
  for(const [file,text] of c.texts) {
    if(/\.m?js$/.test(file) && !vendor(file)) sources.push({file,line:1,code:text,shared:!file.startsWith(example+'/')});
    if(c.html.has(file)) for(const node of c.html.get(file).nodes) for(const [event,body] of Object.entries(node.attrs)) if(/^on/.test(event)) sources.push({file,line:node.line,code:body,handler:event});
    if(c.html.has(file)) for(const script of c.html.get(file).scripts) if(!script.attrs.src) sources.push({file,line:script.line,code:script.body,inline:script.ordinal+1});
  }
  const analyses=sources.map(s=>({...analyzeJS(s.code,s.file,s.line-1),shared:s.shared,inline:s.inline}));
  const application=analyses.filter(s=>!s.shared),calls=application.flatMap(s=>s.calls);
  const sdkMethods=new Set('OrpheCoreInsole coreProfile insoleProfile begin stop connect disconnect reset isConnected buildCoreToolkit buildInsoleToolkit buildDeviceSlot guardCoreToolkitBluetooth on onEvent setLED setLEDBrightness setRange readDeviceInformation resetAttitude resetAnalysisLogs readDateTime syncTime forgetRememberedDevice'.split(' '));
  const sdkCalls=calls.filter(c=>sdkMethods.has(c.method) || c.receiver==='commands');
  const dom=sources.map(s=>contracts(s.code,s.file));
  const pages=[...c.html].map(([file,p])=>({file,scripts:p.scripts.map(s=>({ordinal:s.ordinal+1,line:s.line,attrs:s.attrs,src:s.attrs.src ?? null,bytes:Buffer.byteLength(s.body),sha256:sha(s.body),local:s.attrs.src ? localPath(file,s.attrs.src) : null})),css:p.styles.map(s=>({tag:s.tag,line:s.line,attrs:s.attrs})),ids:p.nodes.filter(n=>n.attrs.id).map(n=>({id:n.attrs.id,tag:n.tag,line:n.line})),classes:unique(p.nodes.flatMap(n=>(n.attrs.class ?? '').split(/\s+/).filter(Boolean))),controls:p.nodes.filter(n=>/^(?:input|select|option|textarea|button|form|canvas|audio|img)$/.test(n.tag)).map(n=>({tag:n.tag,line:n.line,attrs:n.attrs,valueText:/^(?:option|textarea)$/.test(n.tag)?n.body:undefined})),handlers:p.nodes.flatMap(n=>Object.entries(n.attrs).filter(([k])=>/^on/.test(k)).map(([event,code])=>({tag:n.tag,id:n.attrs.id ?? null,line:n.line,event,code}))),duplicateIds:unique(p.nodes.filter(n=>n.attrs.id).map(n=>n.attrs.id)).filter(id=>p.nodes.filter(n=>n.attrs.id===id).length>1),loadOrder:p.order.map(n=>({tag:n.tag,line:n.line,src:n.attrs.src,href:n.attrs.href})),missingViewport:!p.nodes.some(n=>n.tag==='meta' && n.attrs.name==='viewport')}));
  const libs=application.flatMap(a=>a.imports).map(i=>({source:i.file,line:i.line,url:i.url,version:version(i.url),kind:'module import'}));
  for(const p of pages) for(const style of p.css) if(style.attrs.href) libs.push({source:p.file,line:style.line,url:style.attrs.href,version:version(style.attrs.href),kind:'stylesheet'});
  for(const p of pages) for(const s of p.scripts) if(s.src) libs.push({source:p.file,line:s.line,url:s.src,version:version(s.src),local:s.local});
  for(const file of c.scripts) if(vendor(file)) {
    const header=c.texts.get(file).slice(0,3000);
    libs.push({source:file,local:file,version:header.match(/(?:v|version[: ]*)\s*(\d+\.\d+(?:\.\d+)?)/i)?.[1] ?? 'not declared',header:header.split('\n').slice(0,5).join('\n').slice(0,500)});
  }
  const assets=files.filter(f=>/^(?:png|jpe?g|gif|svg|webp|mp3|wav|ogg|ttf|woff2?|obj|stl|mp4|webm)$/.test(f.kind)).map(f=>({...f,origin:'not verified; existing repository asset',evidence:`${example}/README.md and source references; no rights conclusion`}));
  const knownAssets=new Set(assets.map(a=>a.path));
  for(const [file,text] of c.texts) for(const ref of references(text)) {
    const path=localPath(file,ref);
    if(path && !knownAssets.has(path) && /\.(?:png|jpe?g|gif|svg|mp3|wav|ogg|ttf|woff2?|obj|stl)(?:$)/i.test(path) && snapshot.read(path)) {
      const data=snapshot.read(path);knownAssets.add(path);assets.push({path,bytes:data.length,sha256:sha(data),kind:extname(path).slice(1),origin:'not verified; existing shared repository asset',evidence:file});
    }
  }
  const loads=sources.filter(s=>!s.shared).flatMap(s=>references(s.code).map(url=>({file:s.file,url,dynamic:url.includes('${')})));
  const staticUI=[];
  for(const p of pages) {
    if(p.missingViewport) staticUI.push(`${p.file}: viewport meta is absent`);
    if(p.duplicateIds.length) staticUI.push(`${p.file}: duplicate ids ${p.duplicateIds.join(', ')}`);
  }
  const assetRefs=[...c.texts].flatMap(([file,text])=>references(text).map(url=>({file,url}))).filter(x=>!x.url.includes('${'));
  const missing=assetRefs.filter(x=>{const candidates=[localPath(x.file,x.url),localPath(example+'/index.html',x.url)].filter(Boolean);return candidates.length && candidates.every(p=>snapshot.read(p)===null);});
  const raw=shots[example];
  return {example,catalog:entry ? {id:entry.id,device:entry.device,devices:entry.devices,device_count:entry.device_count,validation:entry.validation,needs_real_device_validation:entry.needs_real_device_validation,status:entry.status} : null,files,pages,libraries:libs,scriptFiles:[...c.scripts].map(file=>({file,bytes:Buffer.byteLength(c.texts.get(file)),sha256:sha(c.texts.get(file)),shared:!file.startsWith(example+'/'),vendor:vendor(file)})),sdk:{calls:sdkCalls,configurationMentions:application.flatMap(a=>a.configurations),callbacks:unique(sdkCalls.filter(c=>c.method==='on').map(c=>c.arg).filter(Boolean)),events:unique(sdkCalls.filter(c=>c.method==='onEvent').map(c=>c.arg).filter(Boolean)),legacyCallbacks:unique(sources.filter(s=>!s.shared).flatMap(s=>s.code.match(/\bgot[A-Z]\w*\b/g)||[])),constructorEvents:unique(sources.filter(s=>!s.shared).flatMap(s=>[...s.code.matchAll(/\b(onConnect|onScan|onError|onDisconnect)\s*\([^)]*\)\s*\{/g)].map(m=>m[1]))),dataModes:unique(calls.flatMap(c=>[...c.expression.matchAll(/['"](SENSOR_VALUES|STEP_ANALYSIS(?:_AND_SENSOR_VALUES)?)['"]/g)].map(m=>m[1])))},domContract:{selectors:dom.flatMap(d=>d.selectors),dynamic:dom.flatMap(d=>d.dynamic),explicitGlobals:analyses.flatMap(a=>a.globals),declarations:application.flatMap(a=>a.declarations),identifierReferences:application.flatMap(a=>a.identifierReferences),note:'Lexical declarations include local scopes (depth); computed selectors and IIFE state need the reviewed notes. All baseline ids/classes/control values are conservatively protected.'},assetOrigins:assets,assetLoads:loads,thirdPartyResourceMentions:unique([...c.texts.values()].flatMap(t=>t.match(/https?:\/\/[^\s<>"'`\\)]+/g)||[])),missingLocalReferences:missing,staticUI,review:manual,capture:{ok:raw?.ok ?? false,shots:raw?.shots ?? [],measurements:raw?.results ?? {},logs:raw?.logs ?? [],note:raw?.captureNote ?? 'As-is initial page; no physical sensor',firstAttempt:raw?.firstAttempt}};
});
const result={schemaVersion:1,baseCommit:execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),sourceOfTruth:'scripts/audit/inventory.mjs + reviewed scripts/audit/overrides.json + scripts/audit/screenshots.json',scope:EXAMPLES,limits:['Static lexical analysis is not a JavaScript interpreter. Dynamic selectors, library-created DOM and runtime state remain explicit.', 'Screenshots cover main index.html only; auxiliary test.html scripts and assets are inventoried and guarded, not played.', 'No real-device or firmware validation is claimed.'],lanes:overrides.lanes,groups:overrides.groups,worstUI:overrides.worstUI,examples:inventory};
writeFileSync(resolve(root,'scripts/audit/inventory.json'),JSON.stringify(result,null,2)+'\n');
const esc=x=>String(x ?? '—').replace(/\|/g,'\\|').replace(/\n/g,' ');
const code=x=>'`'+String(x).replace(/`/g,"'")+'`';
let md=`# Example inventory / 旧29例の台帳\n\n<!-- GENERATED by scripts/audit/inventory.mjs; edit overrides.json for reviewed corrections. -->\n\n基準コミット: ${code(result.baseCommit)}。実機確認はしていません。再生成: ${code('node scripts/audit/inventory.mjs')}。詳細なファイルサイズ・ハッシュ・全セレクター・全コール位置は [inventory.json](../scripts/audit/inventory.json) にあります。\n\nHTMLは属性・スクリプト・要素を走査し、JSは文字列とコメントを区別した字句解析で呼び出しを抽出します。動的セレクター、動的資産、IIFE内の状態は未解決の式と人手の補足を残します。「同じ入力パターン」は同じゲームルールという意味ではありません。各例自身の base/head 同値性を replay で確かめることが前提です。\n\n## 5 lanes / 担当案\n\n| Lane | 対象 | 理由 |\n|---|---|---|\n`;
for(const l of result.lanes) md+=`| ${l.id}: ${l.name} | ${l.examples.join(', ')} | ${l.reason} |\n`;
md+='\n## Input patterns / 入力パターン\n\n| Group | Motion → SDK → logic | Representative | Members | Limits |\n|---|---|---|---|---|\n';
for(const g of result.groups) md+=`| ${g.id} | ${esc(g.pattern)} | ${g.representatives.join(', ')} | ${g.examples.join(', ')} | ${esc(g.limits)} |\n`;
md+='\n## Ten highest-priority UI findings / 優先する10件\n\n';
for(const [i,f] of result.worstUI.entries()) md+=`${i+1}. **${f.example}**: ${f.issue} Evidence: ${f.shots.map(code).join(', ')}.\n`;
md+='\nScreenshots: `.shots/audit-<example>-desktop.png` (1440×900), `-mobile.png` (390×844), `-full.jpg` (0.5 scale). They are local review artifacts; [screenshots.json](../scripts/audit/screenshots.json) retains measurements and console/network logs. POSE camera-denial alert was suppressed only for its retry capture; the first timeout is retained. External links were not fetched for HTTP status; missing local references below are static evidence, not external dead-link claims.\n';
for(const e of inventory) {
  const r=e.review;
  md+=`\n## ${e.example}\n\n${r.summary}\n\n- **Input / devices:** ${r.input}; ${r.devices}\n- **Connect:** ${r.connect}\n- **Probes:** ${r.probes}\n- **End/result boundary:** ${r.end}\n- **No-device path:** ${r.fallback}\n- **UI review:** ${r.ui.join(' / ')}\n- **Reviewed correction:** ${r.reason}\n- **Evidence:** ${r.evidence.map(code).join(', ')}\n- **Catalog (not a validation claim):** ${code(JSON.stringify(e.catalog))}\n- **SDK subscriptions:** ${e.sdk.callbacks.map(code).join(', ') || 'none'}; lifecycle ${e.sdk.events.map(code).join(', ') || 'none'}; constructor events ${e.sdk.constructorEvents.map(code).join(', ') || 'none'}\n- **Declared modes:** ${e.sdk.dataModes.map(code).join(', ') || 'default; see reviewed note'}\n- **Scripts:** ${e.scriptFiles.length} local (including shared/vendor); ${e.pages.reduce((n,p)=>n+p.scripts.filter(s=>!s.src).length,0)} inline blocks.\n- **Static concerns:** ${e.staticUI.join('; ') || 'No viewport/duplicate-id finding.'}\n- **Capture:** ${e.capture.ok ? 'captured' : 'failed'}; ${e.capture.note}. ${e.capture.shots.map(code).join(', ')}\n`;
  const errors=e.capture.logs.filter(l=>/error|fail|warn|blocked|denied/i.test(l));
  if(errors.length) md+=`- **Console/network baseline:** ${unique(errors).map(x=>code(x)).join('; ')}\n`;
  if(r.todo?.length) md+=`- **TODO(owner):** ${r.todo.join('; ')}\n`;
  md+='\n<details><summary>Files / libraries / DOM contract / assets</summary>\n\n| File | Bytes |\n|---|---:|\n';
  for(const f of e.files) md+=`| ${code(f.path)} | ${f.bytes} |\n`;
  md+='\n**Loaded libraries/scripts (versions from URL/header, never guessed):**\n\n';
  for(const l of e.libraries) md+=`- ${code(l.url ?? l.local)} — ${esc(l.version)} (${code(l.source)})\n`;
  for(const p of e.pages) {
    md+=`\n**${p.file}**\n\n- Script order: ${p.scripts.map(s=>`${s.ordinal}. ${code(s.src ?? 'inline')} @${s.line} ${code(attrsKey(s.attrs))}`).join('; ')}\n- IDs: ${p.ids.map(n=>code(n.id+' <'+n.tag+'>')).join(', ')}\n- Classes: ${p.classes.map(code).join(', ')}\n- Inline handlers: ${p.handlers.map(h=>code(`${h.tag}#${h.id ?? ''} ${h.event}=${h.code}`)).join('; ') || 'none'}\n`;
  }
  md+=`\n**Static selectors:** ${unique(e.domContract.selectors.map(s=>s.selector)).map(code).join(', ') || 'none'}\n\n**Computed DOM expressions:** ${unique(e.domContract.dynamic.map(s=>s.method+'('+s.expression)).map(code).join('; ') || 'none'}\n\n**Explicit globals:** ${unique(e.domContract.explicitGlobals.map(s=>s.name)).map(code).join(', ')}\n\n**Top-level declarations (lexical candidates):** ${unique(e.domContract.declarations.filter(d=>d.depth===0).map(d=>d.name)).map(code).join(', ')}\n\n**Assets with unverified origin:** ${e.assetOrigins.map(a=>code(a.path)).join(', ') || 'No local media files detected.'} No copyright or ownership judgment is made. Shared/CDN references remain in the JSON.\n\n</details>\n`;
}
writeFileSync(resolve(root,'docs/EXAMPLE-INVENTORY.md'),md);
console.log(`Generated ${inventory.length} examples, ${inventory.reduce((n,e)=>n+e.files.length,0)} files, ${result.groups.length} patterns.`);
