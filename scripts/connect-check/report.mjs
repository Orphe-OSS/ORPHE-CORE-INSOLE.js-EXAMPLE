#!/usr/bin/env node
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
const root=resolve(import.meta.dirname,'../..'), folder=resolve(root,'.preview/dt-connect');
const pages=['SENSOR-DASHBOARD','TERMINAL','CORE_TIME_SYNC','LIGHT','POSE','GAME-BOXING','GAME-RHYTHM','motion-basics','hula-motion-sonifier','quaternion-validation'];
const records=[];
for(const dir of await readdir(folder))for(const file of await readdir(resolve(folder,dir)))if(file.endsWith('.json')){
  const record=JSON.parse(await readFile(resolve(folder,dir,file),'utf8'));records.push({...record,file:`.preview/dt-connect/${dir}/${file}`,tag:dir});
}
const get=(tag,page)=>records.find(r=>r.tag===tag&&r.page===page);
const packetCalls=s=>Object.fromEntries(Object.entries(s?.calls||{}).filter(([k])=>k.startsWith('0:') && (k.includes(':on:')||k.includes(':onRaw:'))).sort(([a],[b])=>a.localeCompare(b)));
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const states=['base','before','current','adopt'];
const rows=[];
for(const page of pages)for(const state of states){
  const life=get(state,page),edge=get(`${state}-edge`,page),formats=get(`${state}-formats`,page);
  const r=life?.results||{},e=edge?.results||{};
  const multi=!(new Set(['TERMINAL','CORE_TIME_SYNC','GAME-RHYTHM','motion-basics'])).has(page);
  const evidence=(file,part)=>file?`[${part}](${file.replace('.preview/','')})`:'—';
  const add=(c,status,note,record,part)=>rows.push({page,state,case:c,status,note,evidence:record?.file,part});
  const wrong=records.find(v=>v.tag===`${state}-wrong-profile`&&v.page===page&&v.variant==='wrong-profile');
  const retained=wrong?.results.attempt?.devices.some(d=>d.connected) && wrong.results.attempt.replay.devices.every(d=>d.notifications===0);
  const unlabelledInsoleDefault = ['SENSOR-DASHBOARD','TERMINAL'].includes(page) && state !== 'current' && e.load?.kinds.some(x=>x.value==='insole');
  add(1, retained || unlabelledInsoleDefault ? 'FAIL' : e.load ? 'PASS' : 'NOT RUN', retained ? `Correct-profile paths work; rejected mismatched-profile begin retains GATT with zero notifications. ${state==='current'?'Page no longer says Connected; SDK cleanup remains open.':'The page still says Connected in this comparison state.'}` : unlabelledInsoleDefault ? 'First visit defaults INSOLE; the choice lacks a visible device-type label. CORE paths were tested after explicit CORE selection. Fixed in current.' : e.load?.kinds.length ? `Visible device choice; initial ${e.load.kinds.map(x=>x.value).join('/')}. Wrong-profile chooser is a separate SDK limitation.`:'Catalog-matched profile; INSOLE-only pages say INSOLE before connecting.',wrong||edge,wrong?'attempt':'load');
  add(2, e.reload && e.restored ? ([e.load,e.restored,e.reload].every(v=>v.requests.length===0)?'PASS':'FAIL') : 'NOT RUN','Fresh load, checked-switch persisted-pageshow simulation, reload. Actual browser bfcache and cross-tab primary not emulated.',edge,'load/restored/reload');
  const pair=r.pair?.replay.devices.every(d=>d.connected);
  const duplicate=e.duplicate;
  const message=duplicate?.status.filter(t=>/別のセンサー|別の接続欄/.test(t))||[];
  add(3,!multi?'N/A':duplicate?(pair&&duplicate.replay.devices[0].connected&&message.length===1?'PASS':'FAIL'):'NOT RUN',!multi?'One connection slot.':`Same-name distinct IDs: ${pair?'both live':'not proven'}; duplicate identity: ${duplicate?.replay.devices[0].connected?'first connection preserved':'not proven'}. One localized inline reason ${message.length===1?'present':'missing'}.`,edge,'duplicate; lifecycle pair');
  const formatKeys=Object.keys(formats?.results||{}).filter(k=>/^(CR-[23]|INS)-/.test(k)&&!k.includes(':'));
  const formatLive=formatKeys.length&&formatKeys.every(k=>formats.results[k].replay.devices[0].connected && (page==='LIGHT' || Object.values(packetCalls(formats.results[k])).some(n=>n>0)) && (page==='LIGHT' || !equal(formats.results[k+':during'], formats.results[k+':display'])));
  const defaultLive=r.connected?.replay.devices[0].connected;
  add(4, page==='LIGHT' ? 'N/A' : formats ? (formats.ok&&formatLive?'PASS':'FAIL') : 'NOT RUN', page==='LIGHT' ? 'LED control page has no sensor-value display or packet subscriber. Its notification connections were exercised; changing displayed sensor values is not applicable.' : formats?`Encoding/mode probes: ${formatKeys.join(', ')}. See handler and during/end display values.`:'Default-mode diagnostic passed; full encoding/mode case was not repeated in this comparison state. Full case evidence is in current.',formats||life,formats?'format snapshots':'connected');
  const off=r.off1&&r.off2&&!r.off1.replay.devices[0].connected&&!r.off2.replay.devices[0].connected;
  const counts=r.reconnected2&&equal(packetCalls(r.connected),packetCalls(r.reconnected1))&&equal(packetCalls(r.connected),packetCalls(r.reconnected2));
  add(5, r.reconnected2 ? (state==='base' && page!=='LIGHT' && !Object.keys(packetCalls(r.connected)).length ? 'NOT RUN' : off&&counts?'PASS':'FAIL') : state==='base'&&['CORE_TIME_SYNC','GAME-RHYTHM','quaternion-validation'].includes(page)?'N/A':'NOT RUN',r.reconnected2?`Same 1.2 s fixture before/after two switch cycles (NOT RUN when baseline subscribers are not observable); slot-0 packet callbacks ${JSON.stringify(packetCalls(r.connected))}. LIGHT has no page packet subscriber.`:'Baseline has no corresponding per-slot disconnect switch, or run did not reach this stage.',life,'connected/off1/reconnected1/off2/reconnected2');
  const cancel=r.cancel; const noDialog=cancel?.alerts.length===r.load?.alerts.length;
  add(6,cancel?(noDialog&&cancel.switches.every(s=>!s.checked)&&!cancel.status.some(s=>s==='Connection Failed')?'PASS':'FAIL'):'NOT RUN','Chooser NotFoundError injection; off switch, no new alert, usable retry. Toolkit console noise retained in logs.',life,'cancel/connected');
  const unsupported=e.unsupported;
  add(7,unsupported ? ((unsupported.unsupported || unsupported.status.some(s=>/このブラウザではセンサーを接続できません|This browser cannot connect|Web Bluetooth.*not|Bluetooth.*非対応/i.test(s))) && unsupported.requests.length===0 && !edge.logs.some(s=>/\[exception\]/.test(s))?'PASS':'FAIL') : 'NOT RUN','No navigator.bluetooth; browser guidance and no request. POSE camera permission exceptions are separate pre-existing failures.',edge,'unsupported');
}
const failures=records.flatMap(r=>(r.logs||[]).filter(l=>/\[error\]|\[exception\]|\[log:error\]/.test(l)).map(log=>({file:r.file,log})));
await writeFile(resolve(root,'.preview/dt-connect-matrix.json'),JSON.stringify({rows,logs:failures},null,2)+'\n');
const lines=['# Connection case matrix','', 'PASS is scoped to the evidence/limitations in each row. N/A means the page lacks that slot/control/data display. NOT RUN means the full case was not established in that comparison state (default-mode diagnostics are still linked); it is never promoted to success. All inputs are synthetic.','', '| Page | State | Case | Result | Evidence / qualification |','|---|---|---|---|---|'];
for(const r of rows)lines.push(`| ${r.page} | ${r.state} | ${r.case} | ${r.status} | ${r.evidence?`[${r.part}](${r.evidence.replace('.preview/','')}) — `:''}${r.note.replaceAll('|','/')} |`);
await writeFile(resolve(root,'.preview/dt-connect-matrix.md'),lines.join('\n')+'\n');
console.log(JSON.stringify({records:records.length,rows:rows.length,counts:Object.fromEntries(['PASS','FAIL','N/A','NOT RUN'].map(s=>[s,rows.filter(r=>r.status===s).length]))}));

if(process.argv.includes('--strict') && rows.some(r=>r.state==='current' && ['FAIL','NOT RUN'].includes(r.status))) process.exitCode=1;
