import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { basename, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { handMotion } from './hand-motion.mjs';
const root=resolve(import.meta.dirname,'../..');
const [name='GAME-BOXING',state='renewal',duration='60000']=process.argv.slice(2);
const ms=Number(duration);
if(!Number.isFinite(ms)||ms<=0)throw new Error('Duration must be positive milliseconds.');
const tag=process.env.PERF_TAG||state;
const catalog=JSON.parse(await readFile(`${root}/catalog.json`,'utf8')).entries.find(e=>e.path===name+'/');
const prefix=state==='develop'?'.preview/perf-develop/':state==='before'?'.preview/perf-before/':'';
const bridgeRoot=state==='final'?'ex-adopt':basename(root);
let driver;
try{driver=JSON.parse(await readFile(`${root}/scripts/replay/drivers/${name}.json`,'utf8'));}catch{driver={url:`${name}/index.html`,devices:Array.from({length:Math.max(2,catalog?.device_count||2)},(_,id)=>({id,kind:catalog?.device==='insole'||name==='insole-core-combo'&&id<2?'insole':'core'})),setup:[{eval:`(async()=>{const all=[...document.querySelectorAll('input[id^="switch_ble"],input[id^="switch_insole"],input[id^="switch_core"]')];const switches=all.filter(el=>el.getClientRects().length);for(const el of switches){if(!el.checked&&!el.disabled){el.click();await new Promise(r=>setTimeout(r,1000));}}const start=document.querySelector('#start-btn,#btnStart');if(start&&!start.disabled)start.click();return switches.map(e=>e.id);})()`,as:'autoSetup'}]};}
let scenario=typeof driver.scenario==='string'?JSON.parse(await readFile(`${root}/scripts/replay/scenarios/${driver.scenario}`,'utf8')):driver.scenario;
scenario=structuredClone(scenario||{timeline:[{at:0,device:0,motion:'shake',params:{hz:3,distance:.035}},{at:0,device:1,motion:'shake',params:{hz:3,distance:.035,phase:.5}}]});
// Repeat the existing fixture in real time; no invented hardware measurements.
const originalDuration=scenario.duration||ms;
if(scenario.frames)for(const [id,frames] of Object.entries(scenario.frames))scenario.frames[id]=Array.from({length:Math.ceil(ms/originalDuration)},(_,i)=>frames.map(f=>({...f,t:f.t+i*originalDuration}))).flat();
scenario.duration=ms;
if(process.env.PERF_INPUT==='hand')scenario=handMotion(ms);
if(process.env.PERF_INPUT==='stand')scenario={duration:ms,timeline:[{device:0,at:0,motion:'stand'},{device:1,at:0,motion:'stand'}]};
scenario.duration=ms;
scenario.devices=(driver.devices||[{id:0},{id:1}]).map((d,i)=>({...d,model:d.kind==='insole'?d.model:i===0?'CR-3':'CR-2'}));
const ids=new Set(scenario.devices.map(d=>String(d.id)));
scenario.timeline=(scenario.timeline||[]).filter(e=>ids.has(String(e.device)));
const source=await readFile(`${root}/scripts/replay/page-mock.js`,'utf8');
const probe=await readFile(`${root}/scripts/perf/probe.js`,'utf8');
const setup=(state==='develop'?(driver.setupBase||driver.setup):driver.setup)||[];
if(name==='GAME-SUPER-BOXING'&&process.env.PERF_MATCH==='1')setup.push(
  {eval:'__replay.play(); true'},{wait:500},
  {click:'[data-act="start"]'},{wait:200},{click:'[data-act="calibSkip"]'},{wait:300},
  {click:'[data-act="connected"]'},{wait:200},{click:'[data-act="fight"][data-arg="kai"]'},
  {waitFor:'!!window.__svb?.match',timeout:30000},{eval:'document.activeElement.blur()'},
  {key:'Enter'},{wait:500},{eval:'__replay.pause(); __replay.seek(0); true'}
);
const primary=process.env.PERF_PRIMARY==='1'?[{eval:`(async()=>{for(let id=0;id<2;id++){const c=new OrpheCoreInsoleJS.OrpheCoreInsole({id,profile:OrpheCoreInsoleJS.coreProfile()});await c.begin('STEP_ANALYSIS_AND_SENSOR_VALUES',{useSharedBridge:true,forceDeviceSelection:true});}return true;})()`}]:[];
const patch=process.env.PERF_PATCH==='1'?[{eval:`(()=>{const p=OrpheCoreInsoleJS.BleSharedBridge.prototype,original=p.handleMessage;p.handleMessage=function(msg){if(msg?.deviceId===this.deviceId&&msg.type==='batch'&&msg.batch){const target=__perf.instances.find(r=>r.id===this.deviceId&&r.core.sharedBridgeRole==='secondary');if(target){target.core.emitter.emit('BRIDGE',[msg.batch]);return;}}return original.call(this,msg);};return true;})()`}]:[];
const steps=[{eval:'__replay.settle()'},{eval:'({sdkNamespace:!!window.OrpheCoreInsoleJS,toolkitSlots:window.cores?.length??0,location:location.pathname})',as:'environment'},...patch,...primary,...setup.map(s=>s.advance!=null?{wait:s.advance}:s.canvasClick?{eval:`__replay.canvasClick(${JSON.stringify(s.canvasClick)})`}:s.until?{waitFor:s.until,timeout:s.timeout||30000}:s),{eval:`__perf.start(${ms}); __replay.play(); true`}];
// Short evaluations avoid the bridge's per-evaluation timeout on a busy renderer.
for(let at=5000;at<ms;at+=5000){
  steps.push({eval:`__replay.to(${at})`});
}
steps.push({eval:`__replay.to(${ms})`});
steps.push({eval:'__perf.finish()',as:'perf'},{shot:`perf/${tag}-${name}.png`},{viewport:{w:390,h:844,mobile:true}},{wait:100},{shot:`perf/${tag}-${name}-mobile.png`});
if(driver.probes?.length)steps.push({eval:`(()=>{try{return (${driver.probes[0].expr});}catch(error){return {error:error.message};}})()`,as:'pageProbe'});
if(name==='GAME-SUPER-BOXING')steps.push({eval:'({sdkNamespace:!!window.OrpheCoreInsoleJS,screen:window.__svb?.screens.current,match:!!window.__svb?.match,playing:window.__svb?.match?.playing,buttons:[...document.querySelectorAll("button[data-act]")].map(b=>({act:b.dataset.act,arg:b.dataset.arg,text:b.textContent.trim().slice(0,60)}))})',as:'boxingState'});
// Record and dismiss native dialogs; never submit a ranking name during a load test.
const dialogs=`window.__perfDialogs=[];window.alert=m=>__perfDialogs.push({kind:'alert',message:String(m)});window.confirm=m=>{__perfDialogs.push({kind:'confirm',message:String(m)});return false;};window.prompt=m=>{__perfDialogs.push({kind:'prompt',message:String(m)});return null;};`;
steps.push({eval:'window.__perfDialogs',as:'dialogs'});
const job={root:bridgeRoot,url:prefix+driver.url,viewport:{w:1440,h:900},timeoutMs:240000,maxLogs:1000,initSource:`window.__REPLAY_CONFIG__=${JSON.stringify({clock:'real',seed:42,scenario})};\n${source}\n${probe}\n${dialogs}\n${driver.initSource||''}`,steps};
const response=await fetch('http://127.0.0.1:4300/run',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(job),signal:AbortSignal.timeout(300000)});
const result=await response.json();
await mkdir(`${root}/.preview/perf`,{recursive:true});
await writeFile(`${root}/.preview/perf/${tag}-${name}.json`,JSON.stringify({name,state,tag,probeHash:createHash('sha256').update(probe).digest('hex'),inputHash:createHash('sha256').update(JSON.stringify(scenario)).digest('hex'),sourceDuration:originalDuration,devices:scenario.devices,...result},null,2)+'\n');
console.log(JSON.stringify({name,state,ok:result.ok,error:result.error,perf:result.results?.perf,logs:result.logs},null,2));
const delivered=result.results?.perf?.replay?.devices?.some(d=>d.notifications>0);
if(!result.ok||!delivered||(result.logs||[]).some(l=>/^\[(exception|error|log:error)\]/.test(l)))process.exitCode=1;
