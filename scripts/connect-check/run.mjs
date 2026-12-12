#!/usr/bin/env node
import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { materialize } from '../replay/compare.mjs';
const root = resolve(import.meta.dirname, '../..');
const pages = ['SENSOR-DASHBOARD','TERMINAL','CORE_TIME_SYNC','LIGHT','POSE','GAME-BOXING','GAME-RHYTHM','motion-basics','hula-motion-sonifier','quaternion-validation'];
const args = process.argv.slice(2), option = (key, fallback) => args.find(x => x.startsWith(`--${key}=`))?.split('=').slice(1).join('=') || fallback;
const state = option('state','current'), tag = option('tag',state), selected = args.filter(x => !x.startsWith('--'));
const list = selected.length ? selected : pages;
const variant = option('variant','lifecycle'), model = option('model','CR-3'), kindOption = option('kind',''), mode = option('mode','');
const prefix = ['base','before'].includes(state) ? (await materialize(state === 'base' ? 'origin/develop' : 'HEAD',list)).prefix : '';
if (prefix) await copyFile(resolve(root, 'catalog.json'), resolve(root, prefix, 'catalog.json'));
const mock = await readFile(resolve(root,'scripts/replay/page-mock.js'),'utf8');
const probe = await readFile(resolve(root,'scripts/connect-check/probe.js'),'utf8');
const outDir = resolve(root,'.preview/dt-connect',tag); await mkdir(outDir,{recursive:true});
const oldSelectors = {
  'SENSOR-DASHBOARD':['#connect-btn-0','#connect-btn-1'], TERMINAL:['#connectButton'], CORE_TIME_SYNC:['button[onclick="activateNotify();"]'],
  LIGHT:['input[type=checkbox][value="0"]','input[type=checkbox][value="1"]'], POSE:['#switch_ble0','#switch_ble1'],
  'GAME-BOXING':['#connectLeft','#connectRight'], 'GAME-RHYTHM':['button[onclick="ble.begin(\'SENSOR_VALUES\');"]'],
  'motion-basics':['.top [data-connect]'], 'hula-motion-sonifier':['label[for="connect-0"]','label[for="connect-1"]'], 'quaternion-validation':['#connect0','#connect1']
};
const views = {
  'SENSOR-DASHBOARD': `Object.fromEntries([...document.querySelectorAll('.value-number')].map(e=>[e.id,e.textContent]))`,
  TERMINAL: `document.querySelector('#ar_textarea_recv').value`, CORE_TIME_SYNC:`document.querySelector('#acc').textContent`,
  LIGHT:`[...document.querySelectorAll('[id^="freq"], [id^="slider"]')].map(e=>({text:e.textContent,disabled:e.disabled}))`,
  POSE:`({stride:stride.map(v=>({x:v.x,y:v.y,z:v.z})),quat:chart_quat.map(c=>c.data.datasets[0].data.slice(-4))})`,
  'GAME-BOXING':`['leftAccel','leftGyro','rightAccel','rightGyro'].map(id=>document.getElementById(id).textContent)`,
  'GAME-RHYTHM':`({euler,playerX})`, 'motion-basics':`__motionBasics.live.frame`,
  'hula-motion-sonifier':`[...document.querySelectorAll('.sensor-value')].map(e=>e.textContent)`,
  'quaternion-validation':`document.querySelector('#liveMetrics').innerText`
};
async function run(page) {
  const insole = kindOption === 'insole' || ['hula-motion-sonifier','quaternion-validation'].includes(page);
  const kind = insole ? 'insole' : 'core';
  const count = ['TERMINAL','CORE_TIME_SYNC','GAME-RHYTHM','motion-basics'].includes(page) ? 1 : 2;
  const switches = state === 'base' ? oldSelectors[page] : Array.from({length:count},(_,i)=>`#switch_ble${i}`);
  const devices = Array.from({length:count},(_,id)=>({id,kind:option('fixture-kind',kind),model,name:option('fixture-kind',kind)==='insole'?'INS-SIM-1':model,side:id?'right':'left'}));
  const scenario = {duration:20000,devices,choices:['duplicate','edge'].includes(variant)?[0,0,1]:undefined,timeline:devices.map(d=>({at:0,device:d.id,motion:page==='quaternion-validation'?'tilt':'walk',params:page==='quaternion-validation'?{axis:'yaw',period:1.6,amplitude:.9}:{cadence:120,steps:20,phase:d.id*.5}}))};
  let url = `${prefix}${page}/index.html?lang=${option('lang','ja')}`;
  if (['SENSOR-DASHBOARD','TERMINAL'].includes(page) && !['initial','edge'].includes(variant)) url += `&slot0=${kind}&slot1=${kind}`;
  const initialUrl = url;
  const steps = [{eval:'__replay.settle()'},{eval:'__replay.advance(200)'},{eval:'__connectCheck.snapshot()',as:'load'}];
  if (variant === 'edge') {
    steps.push({eval:`document.querySelectorAll('[id^="switch_ble"]').forEach(e=>e.checked=true); window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})); true`},{eval:'__replay.advance(1200)'},{eval:'__connectCheck.snapshot()',as:'restored'});
    if (['SENSOR-DASHBOARD','TERMINAL'].includes(page)) url += `&slot0=${kind}&slot1=${kind}`;
    steps.push({goto:url},{eval:'__replay.settle()'},{eval:'__replay.advance(200)'},{eval:'__connectCheck.snapshot()',as:'reload'});
  }
  const sample = name => steps.push({eval:`__replay.until("__replay.state.devices[0].connected && __replay.log.filter(e=>e.device===0 && ['notify','disconnect','connect'].includes(e.event)).at(-1)?.event==='notify'")`}, {eval:'__connectCheck.calls = {}; __replay.pause(); __replay.seek(0); __replay.play(); true'}, {eval:'__replay.advance(800);'}, {eval:`(${views[page]})`,as:`${name}:during`}, {eval:'__replay.advance(400);'}, {eval:page==='quaternion-validation'?'__replay.pause(); __replay.advance(600)':'__replay.pause(); true'}, {eval:'__connectCheck.snapshot()',as:name},{eval:`(${views[page]})`,as:`${name}:display`});
  const click = selector => steps.push({eval:`__replay.until(${JSON.stringify('!document.querySelector('+JSON.stringify(selector)+').disabled')},{step:100})`},{eval:`document.querySelector(${JSON.stringify(selector)}).scrollIntoView({block:'center',behavior:'instant'}); true`},{click:selector},{eval:'__replay.advance(20)'},{wait:50},{eval:'__replay.advance(20)'},{eval:`__replay.until(${JSON.stringify('!document.querySelector('+JSON.stringify(selector)+').disabled')},{step:100})`});
  if(mode) {
    steps.push({eval:`(() => { const ids=${JSON.stringify(page==='SENSOR-DASHBOARD'?['char0','char1']:page==='TERMINAL'?[insole?'insoleStreamingMode':'coreNotification']:[])}; for(const id of ids) document.getElementById(id).value=${JSON.stringify(mode)}; if(!ids.length) for(const e of document.querySelectorAll('[id^="switch_ble"]')) e.setAttribute('notification', ${JSON.stringify(mode)}); return true; })()`});
    if(insole && page!=='TERMINAL' && state!=='base')steps.push({eval:`Promise.all([0,1].map(i=>getInsoleToolkitSession(i)?.setStreamingMode(${Number(mode)})))`});
  }
  if(variant === 'initial' || variant === 'unsupported') {
    steps.push({eval:`document.querySelectorAll('[id^="switch_ble"]').forEach(e=>e.checked=true); window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})); true`},{eval:'__replay.advance(1500)'},{eval:'__connectCheck.snapshot()',as:'restored'});
    // A fresh navigation has no activation. Init runs again, with the same saved device preference.
    steps.push({goto:url},{eval:'__replay.settle()'},{eval:'__replay.advance(1500)'},{eval:'__connectCheck.snapshot()',as:'reload'});
  } else {
    if (variant === 'lifecycle') {
      steps.push({eval:`__replay.injectFailure({operation:'requestDevice',name:'NotFoundError'}); true`}); click(switches[0]);
      steps.push({eval:'__connectCheck.snapshot()',as:'cancel'});
      if(state==='base') steps.push({eval:`(() => {const e=document.querySelector(${JSON.stringify(switches[0])}); if(e?.matches('input[type=checkbox]') && !__replay.state.devices.some(d=>d.connected)) e.checked=false; return true;})()`});
    }
    if(variant==='notify-failure') steps.push({eval:"__replay.injectFailure({operation:'notify',name:'NotSupportedError'}); true"});
    click(switches[0]); steps.push({eval:'__connectCheck.snapshot()',as:'attempt'}); if(['wrong-profile','notify-failure'].includes(variant)){ steps.push({eval:`(${views[page]})`,as:'attempt:display'}); } else sample('connected');
    if(count>1 && !['wrong-profile','notify-failure'].includes(variant)) {click(switches[1]);sample(['duplicate','edge'].includes(variant)?'duplicate':'pair');}
    if(variant==='formats') {
      const modes = insole ? (page==='hula-motion-sonifier' || page==='SENSOR-DASHBOARD' ? ['4'] : ['1','3','4']) : (state==='current' && ['CORE_TIME_SYNC','motion-basics'].includes(page) ? ['SENSOR_VALUES','STEP_ANALYSIS_AND_SENSOR_VALUES'] : ['SENSOR-DASHBOARD','TERMINAL','CORE_TIME_SYNC','LIGHT','POSE','motion-basics'].includes(page) ? ['STEP_ANALYSIS','SENSOR_VALUES','STEP_ANALYSIS_AND_SENSOR_VALUES'] : ['SENSOR_VALUES']);
      for (const encoding of (insole?['INS']:['CR-3','CR-2'])) for (const notification of modes) {
        if (state==='base') continue;
        click(switches[0]);
        steps.push({eval:`(() => { for(const d of __connectCheck.devices) { const mock=d.transport.device; if(mock?.fixture) {mock.fixture.model=${JSON.stringify(encoding)}; mock.name=${JSON.stringify(encoding)};} } return true; })()`});
        // reset() releases transport.device, so update the selected fixture before the next chooser too.
        steps.push({eval:`__connectCheck.nextModel=${JSON.stringify(encoding)}; true`});
        if (insole) steps.push({eval:`getInsoleToolkitSession(0).setStreamingMode(${Number(notification)})`});
        const id = page==='SENSOR-DASHBOARD'?'char0':page==='TERMINAL'?(insole?'insoleStreamingMode':'coreNotification'):null;
        if(id) steps.push({eval:`document.getElementById(${JSON.stringify(id)}).value=${JSON.stringify(notification)}; true`});
        else if(!insole) steps.push({eval:`document.querySelector('#switch_ble0').setAttribute('notification',${JSON.stringify(notification)}); true`});
        click(switches[0]);sample(`${encoding}-${notification}`);
      }
    }

    if(variant==='lifecycle' && !(state==='base'&&['CORE_TIME_SYNC','GAME-RHYTHM','quaternion-validation'].includes(page))) {
      for(let cycle=1;cycle<=2;cycle++) {
        click(switches[0]);steps.push({eval:'__connectCheck.snapshot()',as:`off${cycle}`});
        click(switches[0]);sample(`reconnected${cycle}`);
      }
    }
  }
  if (variant === 'edge') {
    steps.push({eval:"localStorage.setItem('__connectUnsupported','1'); true"},{goto:url},{eval:'__replay.settle()'},{eval:'__replay.advance(1500)'},{eval:'__connectCheck.snapshot()',as:'unsupported'});
  }
  if(state==='current' && option('shots','no')==='yes') steps.push({eval:'window.scrollTo(0,0); true'},{shot:`dt-${page}-${tag}-desktop.png`},{shot:`dt-${page}-${tag}-full.jpg`,full:true,scale:.4},{viewport:{w:390,h:844,mobile:true}},{shot:`dt-${page}-${tag}-mobile.png`},{eval:'__connectCheck.snapshot()',as:'mobile'});
  const config={clock:'virtual',seed:1,scenario};
  const initSource=`window.__REPLAY_CONFIG__=${JSON.stringify(config)};\n${mock}\n${probe}\nif(localStorage.getItem('__connectUnsupported')==='1') Object.defineProperty(navigator,'bluetooth',{configurable:true,value:undefined});\n${variant==='unsupported'?"Object.defineProperty(navigator,'bluetooth',{configurable:true,value:undefined});":''}`;
  const job={root:state==='adopt'?'ex-adopt':'ex-fix-connect',url:initialUrl,initSource,steps,viewport:{w:1440,h:900},timeoutMs:90000,maxLogs:2000};
  const r = await fetch('http://127.0.0.1:4300/run',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(job)}).then(r=>r.json());
  const name=`${page}-${variant}-${kind}-${model}${mode?'-'+mode:''}`;
  await writeFile(resolve(outDir,name+'.json'),JSON.stringify({page,state,variant,model,kind,mode,...r},null,2)+'\n');
  const summary={page,state,variant,ok:r.ok,error:r.error,counts:Object.fromEntries(Object.entries(r.results||{}).filter(([,v])=>v?.requests).map(([k,v])=>[k,{requests:v.requests.length,connected:v.replay.devices.map(d=>d.connected),handlers:v.calls,switches:v.switches,status:v.status,roles:v.devices.map(d=>d.role)}])),errors:(r.logs||[]).filter(s=>/error|exception/i.test(s))};
  console.log(JSON.stringify(summary));
}
for(const page of list) await run(page);
