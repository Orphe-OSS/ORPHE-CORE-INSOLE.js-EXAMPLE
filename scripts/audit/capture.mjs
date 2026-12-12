#!/usr/bin/env node
// Capture baseline pages without a device. Keep console failures as evidence, not a pass claim.
import { writeFileSync, readFileSync, existsSync } from 'node:fs';
import { EXAMPLES } from './examples.mjs';
const selected = process.argv.slice(2);
const output = 'scripts/audit/screenshots.json';
const results = selected.length && existsSync(output) ? JSON.parse(readFileSync(output, 'utf8')) : {};
for (const example of selected.length ? selected : EXAMPLES) {
  if (!EXAMPLES.includes(example)) throw new Error(`Unknown example: ${example}`);
  const prefix = `audit-${example}`;
  const measure = `({width:innerWidth,scrollWidth:document.documentElement.scrollWidth,height:document.documentElement.scrollHeight,title:document.title,lang:document.documentElement.lang,bluetooth:!!navigator.bluetooth,smallControls:[...document.querySelectorAll('button,input,select,a')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&r.height&&r.height<44}).length,canvas:[...document.querySelectorAll('canvas')].map(e=>({id:e.id,width:e.width,height:e.height,displayWidth:e.getBoundingClientRect().width})),text:document.body.innerText.slice(0,5000)})`;
  const request={root:'ex-guard',url:`${example}/index.html`,viewport:{w:1440,h:900},timeoutMs:90000,steps:[{wait:2000},{eval:measure,as:'desktop'},{shot:`${prefix}-desktop.png`},{shot:`${prefix}-full.jpg`,full:true,scale:0.5},{viewport:{w:390,h:844,mobile:true}},{wait:500},{eval:measure,as:'mobile'},{shot:`${prefix}-mobile.png`}]};
  async function run(extra={}) {
    const response=await fetch('http://127.0.0.1:4300/run',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({...request,...extra}),signal:AbortSignal.timeout(100000)});
    if(!response.ok) throw new Error(`Render bridge HTTP ${response.status}`);
    return response.json();
  }
  results[example]=await run();
  if(example==='POSE' && !results[example].ok) {
    // A camera-denial alert blocks evaluation. Keep that failure and label the diagnostic retry.
    const firstAttempt=results[example];
    results[example]={...await run({initSource:'window.alert = message => console.warn("Suppressed camera alert for diagnostic capture:", message);'}),firstAttempt,captureNote:'Blocking camera alert suppressed by initSource only for screenshot capture; no page source modified.'};
  }
  writeFileSync(output, JSON.stringify(results, null, 2)+'\n');
  console.log(example, JSON.stringify({ok:results[example].ok,error:results[example].error,logs:results[example].logs}));
}
