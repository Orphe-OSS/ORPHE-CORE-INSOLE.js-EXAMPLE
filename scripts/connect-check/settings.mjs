#!/usr/bin/env node
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
const root=resolve(import.meta.dirname,'../..');
process.chdir(root);
await mkdir('.preview',{recursive:true});
const mock=await readFile('scripts/replay/page-mock.js','utf8');
for(const page of ['CORE_TIME_SYNC','motion-basics']){
 const job={root:'ex-fix-connect',url:`${page}/index.html?lang=ja`,viewport:{w:1440,h:900},initSource:`window.__REPLAY_CONFIG__={clock:'virtual',devices:[{id:0,name:'CR-3',kind:'core'}]};\n${mock}`,steps:[
 {eval:'__replay.settle()'},{eval:'__replay.advance(200)'},{click:'#switch_ble0'},
 {eval:`__replay.until("__replay.log.some(e=>e.event==='notify')")`},
 {eval:`document.querySelector('#icon_settings0').scrollIntoView({behavior:'instant',block:'center'});true`},{click:'#icon_settings0'},{eval:'__replay.advance(500)'},{wait:600},
 {eval:`({options:[...document.querySelector('#select_notify0').options].map(e=>e.value),selected:document.querySelector('#select_notify0').value,modal:document.querySelector('#settings_modal0').getBoundingClientRect().toJSON()})`,as:'settings'},
 {shot:`dt-${page}-settings-desktop.png`},{viewport:{w:390,h:844,mobile:true}},{shot:`dt-${page}-settings-mobile.png`}
 ]};
 const r=await fetch('http://127.0.0.1:4300/run',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(job)}).then(r=>r.json());await writeFile(`.preview/dt-${page}-settings.json`,JSON.stringify(r,null,2));const options=r.results?.settings?.options;
 const passed=r.ok && JSON.stringify(options)===JSON.stringify(['SENSOR_VALUES','STEP_ANALYSIS_AND_SENSOR_VALUES']) && !(r.logs||[]).some(log=>/\[error\]|\[exception\]/.test(log));
 console.log(JSON.stringify({page,passed,ok:r.ok,error:r.error,settings:r.results?.settings,logs:r.logs}));
 if(!passed)process.exitCode=1;
}
