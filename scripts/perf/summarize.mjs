import { readdir, readFile, writeFile } from 'node:fs/promises';
const dir=new URL('../../.preview/perf/',import.meta.url);
const results=[];
for(const file of await readdir(dir))if(file.endsWith('.json'))results.push({...JSON.parse(await readFile(new URL(file,dir),'utf8')),file});
const f=n=>typeof n==='number'?n.toFixed(2):'—';
const match=results.find(r=>r.name==='GAME-SUPER-BOXING'&&r.tag==='match'&&r.ok);
const rows=results.filter(r=>r.tag==='sweep'||r.file.startsWith('sweep-')).map(r=>r.name==='GAME-SUPER-BOXING'&&match?match:r).sort((a,b)=>(b.results?.perf?.callbackBusyMsPerSecond||0)-(a.results?.perf?.callbackBusyMsPerSecond||0));
let md='# Input-load sweep (real-time, 60 seconds per successful run)\n\n';
md+='Busy = instrumented callbacks only; excludes browser style/paint. Delay = arrival to render opportunity, not compositor presentation. See scripts/perf/README.md. Rows with errors are partial; zero-input rows are incomplete. Sensor packet counts exclude STEP_ANALYSIS notifications, so STEP-only pages can show zero with active input. SUPER-BOXING uses the separate active-match run (UI calibration skip), with the same two-device input.\n\n';
md+='| Page | Input ms/s | Callback ms/s | Frame p50 / p95 / max ms | Wildcard/s by slot | Events / serial packet | Page listener calls/s | Delay p95 at 5 / 30 / 60 s (ms) | Sensor packets | Logs / status |\n|---|---:|---:|---|---|---|---|---|---:|---|\n';
for(const r of rows){const p=r.results?.perf||{},i=(p.instances||[]).filter(x=>Object.keys(x.callsPerSecond||{}).length||x.wild);const errors=(r.logs||[]).filter(l=>/\[(exception|error|log:error)\]/.test(l));const delivered=p.replay?.devices?.reduce((n,d)=>n+d.notifications,0);
  md+=`| ${r.name} | ${f(p.inputBusyMsPerSecond)} | ${f(p.callbackBusyMsPerSecond)} | ${[p.frameMs?.p50,p.frameMs?.p95,p.frameMs?.max].map(f).join(' / ')} | ${i.map(x=>`${x.id}: ${f(x.wildPerSecond)}`).join('; ')} | ${i.map(x=>`${x.id}: ${f(x.wildPerSerialPacket)}`).join('; ')} | ${i.map(x=>`${x.id}: `+Object.entries(x.callsPerSecond).map(([k,v])=>`${k}=${f(v)}`).join(', ')).join('; ')} | ${(p.checkpoints||[]).slice(0,3).map(x=>f(x.renderOpportunityMs.p95)).join(' / ')} | ${p.packets??0} | ${r.ok&&delivered?(errors.length?'PARTIAL':'measured'):'INCOMPLETE'}; ${errors.length} errors${r.error?'; '+r.error.split('\n')[0].replaceAll('|','/'):''} |\n`;
}
md+='\n## Logs and coverage limitations\n\n';
for(const r of rows){const logs=(r.logs||[]).filter(l=>/exception|error|warning/i.test(l));const checkpoints=(r.results?.perf?.checkpoints||[]).slice(0,3);const missing=checkpoints.length<3||checkpoints.some(x=>x.renderOpportunityMs.p95===null);const late=checkpoints.some((x,i)=>Math.abs(x.at-(x.expectedAt??[5000,30000,60000][i]))>500);let driver;
  try{driver=JSON.parse(await readFile(new URL(`../../scripts/replay/drivers/${r.name}.json`,dir),'utf8'));}catch{}
  if(!r.ok||!r.results?.perf?.replay?.devices?.some(d=>d.notifications>0)||logs.length||late||missing||driver?.status&&driver.status!=='ok')md+=`- **${r.name}**: ${r.error||''}; ${driver?.status&&driver.status!=='ok'?`driver ${driver.status}: ${driver.reason||''}; `:''}${missing?'missing render-opportunity checkpoint; ':''}${late?`delayed checkpoint actual seconds ${checkpoints.map(x=>f(x.at/1000)).join('/')}; `:''}${[...new Set(logs.map(l=>l.split('\n')[0]))].slice(0,8).join('; ')}. Raw: perf/${r.file}\n`;}
await writeFile(new URL('../dt-perf-sweep.md',dir),md);
console.log(`${rows.length} pages; wrote .preview/dt-perf-sweep.md`);
