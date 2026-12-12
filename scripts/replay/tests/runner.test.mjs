import test from 'node:test';
import assert from 'node:assert/strict';
import { safeName, parseArgs, buildJob } from '../runner.mjs';
import { compareResults } from '../comparison.mjs';

test('dotted example names are supported without path traversal',()=>{
  assert.equal(safeName('p5.ORPHE.FSR_visualise_0327_submit'),'p5.ORPHE.FSR_visualise_0327_submit');
  for(const name of ['../LIGHT','x/../LIGHT','/LIGHT','..','x..y','x\\y','.hidden'])assert.throws(()=>safeName(name));
});
test('motionless control keeps duration/fixtures but removes motion and step events',async()=>{
  const driver={url:'LIGHT/index.html',clock:'virtual',devices:[{id:0,kind:'core'}],scenario:{duration:2000,frames:[{t:0}],steps:[{at:100,device:0}],timeline:[{at:0,device:0,motion:'run'}]},probes:[{name:'state',expr:'__replay.state'}],assertions:[],setup:[{canvasClick:{selector:'canvas',x:.5,y:.85}}]};
  const {options,rest}=parseArgs(['LIGHT','--motionless']);assert.equal(options.motionless,true);assert.deepEqual(rest,['LIGHT']);
  const job=await buildJob('LIGHT',driver,{...options,tag:'test'});
  const config=JSON.parse(job.initSource.split('\n')[0].slice('window.__REPLAY_CONFIG__='.length,-1));
  assert.equal(config.scenario.duration,2000);assert.deepEqual(config.scenario.devices,driver.devices);
  assert.deepEqual(config.scenario.timeline,[{at:0,device:0,motion:'stand'}]);assert.deepEqual(config.scenario.steps,[]);assert.equal(config.scenario.frames,undefined);
  assert.equal(job.steps[0].eval,'__replay.settle()');
  assert.match(job.steps[1].eval,/__replay.canvasClick/);
});
test('partial and blocked diagnostic matches never pass the comparison gate',()=>{
  const run={ok:true,probes:{'probe:x:0':1},writes:[],errors:[]};
  for(const status of ['partial','blocked']){
    const result=compareResults(run,run,{status,reason:'Missing camera',probes:[]},{exact:true});
    assert.equal(result.equal,false);assert.equal(result.firstDifference.kind,'incomplete-driver');
  }
});

test('canvas menu gesture scales coordinates and reaches DOM listeners only',async()=>{
  const {browser}=await import('./harness.mjs');
  const c=browser(),events=[];
  c.MouseEvent=class {constructor(type,options){this.type=type;Object.assign(this,options);}};
  c.document.querySelector=selector=>selector==='#game'?{getContext(){},scrollIntoView(){},getBoundingClientRect(){return {left:10,top:30,width:200,height:300};},dispatchEvent(e){events.push(e);}}:null;
  assert.equal(c.__replay.canvasClick({selector:'#game',x:.5,y:.85}),true);
  assert.deepEqual(events.map(e=>e.type),['mousemove','mousedown','mouseup','click']);
  assert.equal(events[1].clientX,110);assert.equal(events[1].clientY,285);assert.equal(events[1].buttons,1);
  assert.throws(()=>c.__replay.canvasClick({selector:'#game',x:2,y:0}));
  assert.throws(()=>c.__replay.canvasClick({selector:'#missing',x:.5,y:.5}));
});
