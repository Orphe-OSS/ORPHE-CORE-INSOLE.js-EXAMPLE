import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EXAMPLES } from './examples.mjs';
import { analyzeJS } from './javascript.mjs';
const read=name=>JSON.parse(readFileSync(new URL(name,import.meta.url),'utf8'));
test('all 29 examples occur once in lanes and once in input groups',()=>{
 const x=read('overrides.json');
 for(const list of [x.lanes.flatMap(l=>l.examples),x.groups.flatMap(g=>g.examples),Object.keys(x.examples)]) assert.deepEqual([...list].sort(),[...EXAMPLES].sort());
 assert.equal(x.lanes.length,5);assert.ok(x.lanes.every(l=>l.examples.length>=5 && l.examples.length<=6));
 assert.equal(x.worstUI.length,10);
});
test('manual corrections include source evidence and reasons',()=>{
 for(const [name,e] of Object.entries(read('overrides.json').examples)) {
   for(const field of ['summary','input','devices','connect','probes','end','fallback','reason']) assert.ok(e[field]?.length,name+' '+field);
   assert.ok(e.evidence.length,name);assert.ok(e.ui.length,name);
 }
});
test('lexical call extraction ignores comments and strings',()=>{
 const a=analyzeJS(`// ble.on('fake',()=>{});\nconst s="ble.on('fake2')";\nble.on('acc', (a)=>draw(a));\nble.onEvent('onConnect',f);`,'a.js');
 assert.deepEqual(a.calls.filter(c=>c.method==='on').map(c=>c.arg),['acc']);
 assert.deepEqual(a.calls.filter(c=>c.method==='onEvent').map(c=>c.arg),['onConnect']);
 assert.equal(a.calls.find(c=>c.method==='on').line,3);
});
test('nested templates do not invent SDK subscriptions',()=>{
 const a=analyzeJS('const text = `x ${`ble.on("fake")`} y`;\nble.on("euler", f);','a.js');
 assert.deepEqual(a.calls.filter(c=>c.method==='on').map(c=>c.arg),['euler']);
});
test('generated inventory has all files, source locations, screenshots and explicit unresolved DOM records',()=>{
 const x=read('inventory.json');assert.equal(x.examples.length,29);
 for(const e of x.examples) {assert.ok(e.files.length);assert.ok(e.pages.length);assert.ok(e.capture.shots.some(s=>s.endsWith('-desktop.png')),e.example);assert.ok(e.capture.shots.some(s=>s.endsWith('-mobile.png')),e.example);assert.ok(Array.isArray(e.domContract.dynamic));}
});
test('SDK subscriptions keep inline onclick modes and auxiliary test pages distinguishable',()=>{
 const x=read('inventory.json');const rhythm=x.examples.find(e=>e.example==='GAME-RHYTHM');
 assert.ok(rhythm.sdk.dataModes.includes('SENSOR_VALUES'));
 const ddr=x.examples.find(e=>e.example==='GAME-DDR');assert.deepEqual(ddr.sdk.dataModes,['STEP_ANALYSIS']);
});
test('declarations include comma-separated state and destructured SDK globals',()=>{
 const a=analyzeJS('let leftScore=0, rightScore=0; const { OrpheCoreInsole, coreProfile } = OrpheCoreInsoleJS;','a.js');
 for(const name of ['leftScore','rightScore','OrpheCoreInsole','coreProfile']) assert.ok(a.declarations.some(d=>d.name===name),name);
 assert.ok(a.identifierReferences.some(d=>d.name==='OrpheCoreInsoleJS'));
});
