import test from 'node:test';import assert from 'node:assert/strict';import { pathToFileURL } from 'node:url';
import {H,browser} from './harness.mjs';
const scenario={duration:1000,devices:[{id:0,kind:'core',model:'CR-2'},{id:1,kind:'core',model:'CR-3',side:'right'},{id:2,kind:'insole',firmwarePreset:'insole-test'}],timeline:[]};
test('filter/order, chooser cancellation, connect error, disconnect/reconnect and writes',async()=>{
 const c=browser({scenario}),b=c.navigator.bluetooth,r=c.__replay;
 r.injectFailure({operation:'requestDevice',name:'NotFoundError'});await assert.rejects(b.requestDevice({acceptAllDevices:true}),{name:'NotFoundError'});
 const d=await b.requestDevice({filters:[{namePrefix:'CR-2'}]});assert.equal(d.fixture.id,0);
 r.injectFailure({operation:'connect',device:0,name:'NetworkError'});await assert.rejects(d.gatt.connect(),{name:'NetworkError'});
 await d.gatt.connect();const s=await d.gatt.getPrimaryService(H.UUID.information),info=await s.getCharacteristic(H.UUID.info);
 await info.writeValue(Uint8Array.from([2,1,3]));assert.deepEqual(Array.from(r.writes[0].bytes),[2,1,3]);
 let disconnected=0;d.addEventListener('gattserverdisconnected',()=>disconnected++);r.disconnect(0);assert.equal(disconnected,1);await assert.rejects(info.readValue(),{name:'NetworkError'});await d.gatt.connect();assert.equal((await info.readValue()).getUint8(0),2);
 const ins=await b.requestDevice({filters:[{namePrefix:'INS'}]});assert.equal(ins.fixture.id,2);
 await assert.rejects(b.requestDevice({filters:[{namePrefix:'absent'}]}),{name:'NotFoundError'});
});
test('virtual Date/timers/RAF, pause, seek, done',async()=>{
 const c=browser({scenario});let n=0,frames=0;const r=c.__replay;
 c.setInterval(()=>n++,10);c.requestAnimationFrame(()=>frames++);r.play();await r.advance(100);assert.equal(n,10);assert.equal(frames,1);assert.equal(r.time,100);assert.equal(c.Date.now(),1704067200100);
 r.pause();await r.advance(100);assert.equal(r.time,100);r.seek(500);r.play();await r.advance(500);await r.done;assert.equal(r.time,1000);
});
test('actual SDK connects both CORE generations + INSOLE, switches modes and sees calibration response',{skip:!process.env.REPLAY_SDK},async()=>{
 const sdk=process.env.REPLAY_SDK,{OrpheCoreInsole}=await import(pathToFileURL(sdk+'/src/device/orphe-core-insole.ts'));
 const {coreProfile}=await import(pathToFileURL(sdk+'/src/profiles/core.ts')),{insoleProfile}=await import(pathToFileURL(sdk+'/src/profiles/insole.ts'));
 const c=browser({scenario}),samples=[0,0,0],quats=[0,0,0];const devices=[];
 for(let i=0;i<3;i++){
   const profile=i===2?insoleProfile({timeSyncSamples:1}):coreProfile({namePrefix:i===0?'CR-2':'CR-3',settleMs:0,timeSyncSamples:1});
   const ble=new OrpheCoreInsole({profile,id:i,bluetooth:c.navigator.bluetooth,storage:{getItem(){return null;},setItem(){},removeItem(){}},wait:async()=>{}});
   await ble.begin('SENSOR_VALUES');ble.on('converted_acc',()=>samples[i]++);ble.on('quat',()=>quats[i]++);devices.push(ble);
 }
 c.__replay.play();await c.__replay.advance(100);assert.deepEqual(samples,[5,20,10]);assert.deepEqual(quats,[5,20,10]);
 assert.equal(devices[2].profile.hardware_revision,'INSL1.1');assert.equal(devices[2].profile.pressure_calibrations.length,6);
 await devices[2].commands.setDataStreamingMode(3);await c.__replay.advance(100);assert.equal(samples[2],30);assert.equal(quats[2],10);
 await devices[2].commands.setDataStreamingMode(1);await c.__replay.advance(100);assert.equal(samples[2],50);assert.equal(quats[2],30);
 for(const d of devices)d.stop();
});
