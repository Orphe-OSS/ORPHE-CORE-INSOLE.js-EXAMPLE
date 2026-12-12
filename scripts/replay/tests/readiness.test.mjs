import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {ROOT,buildJob,errorLines} from '../runner.mjs';
import {comparableWrites} from '../comparison.mjs';
import {browser} from './harness.mjs';

test('native readiness does not advance either clock or start sensor playback',async()=>{
 const c=browser();c.document.readyState='complete';
 await c.__replay.settle({quietMs:1});
 assert.equal(c.__replay.clockTime,0);assert.equal(c.__replay.time,0);assert.equal(c.__replay.state.startedAt,null);
 c.__replay.play();assert.equal(c.__replay.state.startedAt,0);
});

test('extra deferred scripts + fetch preserve SDK writes, sensor phase and probes',{skip:!process.env.REPLAY_BRIDGE,timeout:180000},async()=>{
 const results=[];
 for(const variant of ['base','extra']){
  const driver={url:`scripts/replay/tests/fixtures/readiness-${variant}.html`,clock:'virtual',devices:[{id:0,kind:'core',model:'CR-3'}],
   scenario:{duration:2000,timeline:[{at:0,device:0,motion:'tilt',params:{axis:'pitch',amplitude:.6,period:1.4}}]},
   setup:[{click:'#connect'},{advance:1000},{click:'#start'}],
   probes:[{name:'behavior',expr:'({state:readinessState,startedAt:__replay.state.startedAt,clock:__replay.clockTime,time:__replay.time})',at:[1000,2000]}],
   assertions:[{expr:'readinessState.samples===400 && readinessState.energy>400',message:'Real SDK sensor callbacks must drive this fixture'}],screenshots:[2000]};
  const job=await buildJob('readiness-'+variant,driver,{tag:'readiness-fixture'});
  if(variant==='extra')job.steps.splice(1,0,{eval:'Promise.all([window.readinessCatalog,window.readinessGuide]).then(values=>values.every(v=>v.title==="Synthetic replay fixture"))',as:'fixture-fetches'});
  const response=await fetch(process.env.REPLAY_BRIDGE+'/run',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(job),signal:AbortSignal.timeout(180000)});
  assert.equal(response.ok,true);const r=await response.json();results.push(r);
  assert.equal(r.ok,true,r.error);if(variant==='extra')assert.equal(r.results['fixture-fetches'],true);assert.deepEqual(errorLines(r.logs),[]);assert.equal(r.results['assert:0'],true);
 }
 const [a,b]=results,probes=r=>Object.fromEntries(Object.entries(r.results).filter(([key])=>key.startsWith('probe:')));
 assert.deepEqual(probes(a),probes(b));
 assert.equal(a.results['probe:behavior:1000'].startedAt,1000);
 assert.deepEqual(comparableWrites(a.results.replay.writes),comparableWrites(b.results.replay.writes));
 assert.deepEqual(a.results.replay.writes,b.results.replay.writes); // Startup barrier makes even raw clock bytes equal here.
 const out=join(ROOT,'.replay-out/readiness-fixture');await mkdir(out,{recursive:true});
 await writeFile(join(out,'results.json'),JSON.stringify({base:a,extra:b},null,2)+'\n');
});
