import test from 'node:test';
import assert from 'node:assert/strict';
import { safeName, parseArgs, buildJob, resolveDriver } from '../runner.mjs';
import { compareResults } from '../comparison.mjs';

test('any top-level Base twin overrides only the base job, including falsy values',async()=>{
  const driver={url:'LIGHT/index.html',urlBase:'VISUALIZE/index.html',clock:'virtual',seed:42,seedBase:0,
    scenario:{duration:20},setup:[{click:'#switch_ble0'}],setupBase:[{click:'#old-connect'}],
    probes:[{name:'value',expr:'newValue'}],probesBase:[{name:'value',expr:'oldValue'}],
    assertions:[{expr:'newValue > 0'}],assertionsBase:[{expr:'oldValue > 0'}],
    screenshots:[20],screenshotsBase:[],mediaClock:true,mediaClockBase:false,initSource:'newSource',initSourceBase:''};
  const original=JSON.stringify(driver),base=resolveDriver(driver,{variant:'base'}),current=resolveDriver(driver);
  assert.equal(base.seed,0);assert.equal(base.mediaClock,false);assert.equal(base.initSource,'');
  assert.deepEqual(base.screenshots,[]);assert.equal(current.seed,42);assert.equal(current.url,driver.url);
  assert.equal(base.clock,driver.clock);assert.ok(Object.keys(base).every(k=>!k.endsWith('Base')));
  const job=await buildJob('LIGHT',driver,{variant:'base',tag:'test',mobile:false});
  assert.equal(job.url,driver.urlBase);assert.ok(job.steps.some(s=>s.click==='#old-connect'));
  assert.ok(job.steps.some(s=>s.eval?.includes('(oldValue)')));assert.ok(job.steps.some(s=>s.eval==='!!(oldValue > 0)'));
  assert.ok(!job.steps.some(s=>s.shot));assert.equal(JSON.stringify(driver),original);
  assert.deepEqual(resolveDriver(current,{variant:'base'}),current);
  assert.throws(()=>resolveDriver(driver,{variant:'unknown'}));
});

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
