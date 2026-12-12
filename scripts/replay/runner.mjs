import { readFile, writeFile, mkdir, copyFile, readdir } from 'node:fs/promises';
import { basename, dirname, join, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { executeLocal } from './transport.mjs';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const safeName = name => { if (!/^[A-Za-z0-9_][A-Za-z0-9_.-]*$/.test(name) || name.includes('..')) throw new Error('Invalid driver name: ' + name); return name; };
export async function names(args) {
  const selected = args.filter(x => !x.startsWith('--'));
  if (args.includes('--all')) return (await readdir(join(ROOT, 'scripts/replay/drivers'))).filter(f=>f.endsWith('.json')).map(f=>f.slice(0,-5)).sort();
  if (!selected.length) throw new Error('Supply an example name or --all');
  return selected.map(safeName);
}
export function resolveDriver(driver,{variant='current'}={}) {
  if(!['current','base'].includes(variant))throw new Error('Unknown driver variant: '+variant);
  // An explicit empty/false override is meaningful; never fall back by truthiness.
  const resolved=Object.fromEntries(Object.entries(driver).filter(([key])=>!key.endsWith('Base')));
  if(variant==='base')for(const [key,value] of Object.entries(driver))if(key.endsWith('Base'))resolved[key.slice(0,-4)]=value;
  return resolved;
}
export async function readDriver(name,options={}) {
  const driver=resolveDriver(JSON.parse(await readFile(join(ROOT,'scripts/replay/drivers',safeName(name)+'.json'),'utf8')),options);
  if(!driver.url || !driver.probes?.length || !driver.assertions?.length) throw new Error(name+': url, probes and driving assertions are required');
  if(driver.url.startsWith('/') || driver.url.includes('..') || /^\w+:/.test(driver.url))throw new Error('Driver URL must stay inside worktree');
  return driver;
}
export function parseArgs(args) {
  const options={},rest=[];
  for(let i=0;i<args.length;i++) {
    if(['--clock','--base','--out','--recording','--format'].includes(args[i])){const key=args[i].slice(2);if(!args[i+1]||args[i+1].startsWith('--'))throw new Error('Missing value for '+args[i]);options[key]=args[++i];}
    else if(args[i]==='--motionless')options.motionless=true;
    else rest.push(args[i]);
  }
  if(options.clock&&!['real','virtual'].includes(options.clock))throw new Error('clock must be real or virtual');
  return {options,rest};
}
function actionSteps(action, clock) {
  if(action.advance!=null)return [{eval:`__replay.advance(${Number(action.advance)})`}];
  if(action.until)return [{eval:`__replay.until(${JSON.stringify(action.until)}, ${JSON.stringify({timeout:action.timeout||20000})})`}];
  if(action.canvasClick)return [{eval:`__replay.canvasClick(${JSON.stringify(action.canvasClick)})`}];
  if(action.wait!=null&&clock==='virtual')return [{eval:`__replay.advance(${Number(action.wait)})`}];
  return [action];
}
export async function buildJob(name,driver,options={}) {
  driver=resolveDriver(driver,options);
  const clock=options.clock||driver.clock||'real';
  let scenario=typeof driver.scenario==='string'?JSON.parse(await readFile(join(ROOT,'scripts/replay/scenarios',driver.scenario),'utf8')):driver.scenario;
  if(options.recording) {const {readRecording}=await import('./recordings.mjs');scenario=await readRecording(options.recording,{format:options.format||'auto'});}
  if(!scenario)throw new Error('Missing scenario');
  scenario={...scenario,devices:scenario.devices||driver.devices};
  // Keep fixture/range/duration and faults identical; remove all motion and declared gait events.
  if(options.motionless)scenario={...scenario,frames:undefined,steps:[],timeline:(scenario.devices||[{id:0},{id:1}]).map(d=>({at:0,device:d.id,motion:'stand'}))};
  const config={clock,seed:driver.seed??1,scenario,mediaClock:!!driver.mediaClock};
  const source=await readFile(join(ROOT,'scripts/replay/page-mock.js'),'utf8');
  const steps=[{eval:'__replay.settle()'},...(driver.setup||[]).flatMap(a=>actionSteps(a,clock)),{eval:'__replay.play(); true'}];
  scenario.duration=Math.ceil(scenario.duration/20)*20;
  const points=[...new Set([0,...driver.probes.flatMap(p=>p.at||[scenario.duration]),...(driver.screenshots||[]),...(driver.actions||[]).map(a=>a.at),scenario.duration])].sort((a,b)=>a-b);
  for(const at of points) {
    if(at%20!==0)throw new Error('Probe and action times must be multiples of the 20 ms packet period');
    if(at<0||at>scenario.duration)throw new Error('Probe/action outside scenario duration');
    steps.push({eval:`__replay.to(${at})`});
    for(const a of driver.actions||[])if(a.at===at){const {at:_,...action}=a;steps.push(...actionSteps(action,clock));}
    for(const probe of driver.probes)if((probe.at||[scenario.duration]).includes(at))steps.push({eval:`(()=>{ const value=(${probe.expr}); if(value===undefined)throw new Error(${JSON.stringify('Undefined probe: '+probe.name)}); return __replay.probe(value); })()`,as:`probe:${probe.name}:${at}`});
    if((driver.screenshots||[]).includes(at))steps.push({shot:`replay/${options.tag}/${name}-${at}.png`});
  }
  for(const [i,a] of driver.assertions.entries())steps.push({eval:`!!(${a.expr})`,as:`assert:${i}`});
  steps.push({eval:'({ writes: __replay.writes, log: __replay.log, state: __replay.state })',as:'replay'});
  if(options.mobile!==false)steps.push({viewport:{w:390,h:844,mobile:true}}, {eval:'__replay.advance(40)'},{shot:`replay/${options.tag}/${name}-mobile.png`});
  return {recording:scenario.recording,root:basename(ROOT),url:(options.prefix||'')+driver.url,viewport:driver.viewport||{w:1440,h:900},waitMs:driver.waitMs??1200,timeoutMs:240000,maxLogs:10000,
    initSource:`window.__REPLAY_CONFIG__=${JSON.stringify(config)};\n${source}\n${driver.initSource||''}`,steps};
}
export function errorLines(logs=[]) { return logs.filter(l=>/^\[(exception|error|log:error)\]/.test(l)); }
export async function runDriver(name,options={}) {
  const driver=await readDriver(name,options),tag=options.tag||new Date().toISOString().replace(/[^\w-]/g,'-');
  const out=resolve(options.out||join(ROOT,'.replay-out',tag,name));await mkdir(out,{recursive:true});
  const job=await buildJob(name,driver,{...options,tag});
  let result;
  try {
    if(process.env.REPLAY_BRIDGE){const response=await fetch(process.env.REPLAY_BRIDGE.replace(/\/$/,'')+'/run',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(job),signal:AbortSignal.timeout(300000)});if(!response.ok)throw new Error('Bridge HTTP '+response.status);result=await response.json();}
    else result=await executeLocal(job,ROOT);
  } catch(e){result={ok:false,error:e.message,logs:[],results:{},shots:[]};}
  const screenshots=[];
  for(const shot of result.shots||[]) { const file=basename(shot);await copyFile(join(ROOT,shot),join(out,file));screenshots.push(file); }
  const probes=Object.fromEntries(Object.entries(result.results||{}).filter(([k])=>k.startsWith('probe:')));
  const assertionFailures=driver.assertions.filter((a,i)=>result.results?.[`assert:${i}`]!==true).map(a=>a.message||a.expr);
  const errors=errorLines(result.logs);
  const allowed=driver.knownErrors||[];
  const unexpectedErrors=errors.filter(e=>!allowed.some(s=>e.includes(s)));
  const replay=result.results?.replay;
  const unsupported=(replay?.log||[]).filter(l=>l.event==='unsupported-write'||l.event==='callback-error');
  const status=driver.status||'ok', diagnosticOk=!!result.ok&&!assertionFailures.length&&!unexpectedErrors.length&&!unsupported.length;
  const report={name,status,statusReason:driver.reason||null,motionless:!!options.motionless,diagnosticOk,clock:options.clock||driver.clock||'real',ok:status==='ok'&&diagnosticOk,
    error:result.error,probes,assertionFailures,errors,unexpectedErrors,knownErrors:allowed,unsupported,recording:job.recording,
    writes:replay?.writes||[],replay:replay?.state,log:replay?.log||[],logs:result.logs||[],screenshots,
    driverHash:createHash('sha256').update(JSON.stringify(driver)).digest('hex'),jobHash:createHash('sha256').update(JSON.stringify(job).replaceAll(tag,'RUN')).digest('hex')};
  await writeFile(join(out,'result.json'),JSON.stringify(report,null,2)+'\n');
  return {...report,out};
}
export async function runCLI(args,operation) {
  const {options,rest}=parseArgs(args),list=await names(rest);
  const tag=operation+'-'+new Date().toISOString().replace(/[^\w-]/g,'-');
  const reports=[];
  for(const name of list){process.stderr.write(name+'…\n');reports.push(await runDriver(name,{...options,tag}));}
  console.log(JSON.stringify(reports,null,2));
  if(reports.some(r=>!r.ok))process.exitCode=1;
}
