#!/usr/bin/env node
// Inspect the existing devtest UI with each new checklist, without saving a device result.
import { readFileSync, writeFileSync } from 'node:fs';
const names='GAME-HURDLE-VS GAME-SPRINT-100M-VS CORETOOLKIT-STARTER MOVEYOURFEET GAME-PINGPONG GAME-BOXING GAME-DDR ORPHE-PIANO SENSOR-CALIBRATION LIGHT CORE_TIME_SYNC POSE OH1 p5.ORPHE.FSR_visualise_0327_submit'.split(' ');
const result={};
const inspect=`({page:document.querySelector('#devtest .dt-head b')?.textContent,rows:document.querySelectorAll('#devtest [data-ref="manual"] .row').length,manual:document.querySelector('#devtest [data-ref="manual"]')?.textContent,visible:document.querySelector('#devtest')?.getBoundingClientRect().width})`;
for(const name of names) {
 const initSource=(name==='POSE' ? "window.alert = function(message) { console.warn('Audit suppressed blocking alert:', message); };" : '')+(name.startsWith('p5.') ? "window.name='ORPHE-CORE';" : '');
 const steps=[{wait:1200},{eval:`new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='../scripts/devtest/overlay.js';script.onload=()=>resolve(true);script.onerror=()=>reject(new Error('overlay load failed'));document.head.appendChild(script);})`,as:'loaded'},{wait:600},{eval:inspect,as:'desktop'},{shot:`overlay-${name}-desktop.png`},{viewport:{w:390,h:844,mobile:true}},{wait:200},{eval:inspect,as:'mobile'},{shot:`overlay-${name}-mobile.png`}];
 const data=await (await fetch('http://127.0.0.1:4300/run',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({root:'ex-guard',url:`${name}/index.html`,viewport:{w:1440,h:900},initSource,steps})})).json();
 result[name]={...data,note:'No physical devices; no devtest save; '+(initSource || 'no page initialization override')};
 writeFileSync('scripts/audit/overlay-runs.json',JSON.stringify(result,null,2)+'\n');
 console.log(name,JSON.stringify({ok:data.ok,results:data.results,logs:data.logs}));
}
