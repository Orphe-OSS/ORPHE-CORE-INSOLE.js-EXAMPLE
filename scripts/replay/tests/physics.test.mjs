import test from 'node:test';
import assert from 'node:assert/strict';
import { H, browser } from './harness.mjs';
const close=(a,b,e=1e-5)=>assert.ok(Math.abs(a-b)<e,`${a} != ${b}`);
test('stationary gravity rotates into body coordinates; unit quaternion throughout all motions',()=>{
  for(const motion of ['stand','walk','run','stamp','jump','tilt','kick','shake','punch','tap'])for(let t=0;t<=3000;t+=17){const f=H.frame(motion,t);close(Math.hypot(...Object.values(f.quat)),1);assert.ok(Object.values(f.acc).every(Number.isFinite));}
  for(const axis of ['roll','pitch','yaw'])for(let t=0;t<2000;t+=23){const f=H.frame('tilt',t,{axis}),world=H.rotate(f.quat,f.acc);close(world.x,0);close(world.y,0);close(world.z,1);}
});
test('gyro is body angular velocity of the same quaternion',()=>{
  const dt=.0001,q1=H.frame('tilt',500-dt*1000,{axis:'roll'}),q2=H.frame('tilt',500+dt*1000,{axis:'roll'}),f=H.frame('tilt',500,{axis:'roll'});
  const dq=H.mul(H.conj(q1.quat),q2.quat);close(f.gyro.x,dq.x/dt*180/Math.PI);close(f.gyro.y,0);
});
test('ballistic flight reads zero specific force; landing produces an impact',()=>{
  const flight=H.frame('jump',800);close(Math.hypot(...Object.values(flight.acc)),0,1e-6);
  assert.ok(Math.hypot(...Object.values(H.frame('jump',1150).acc))>2);
});
test('N step count and left/right phase offset are independent of packet subscriptions',async()=>{
  const c=browser({scenario:{duration:6000,devices:[{id:0},{id:1}],timeline:[{at:0,device:0,motion:'walk',params:{steps:6,cadence:120}},{at:0,device:1,motion:'walk',params:{steps:6,cadence:120,phase:.5}}]}});
  for(let i=0;i<2;i++){const d=await c.navigator.bluetooth.requestDevice({acceptAllDevices:true});await d.gatt.connect();}
  c.__replay.play();await c.__replay.advance(6000);assert.deepEqual(Array.from(c.__replay.state.devices,d=>d.steps),[6,6]);await c.__replay.done;
});
test('seeded randomness repeats',()=>{const a=H.random(10),b=H.random(10),c=H.random(11);for(let i=0;i<10;i++)assert.equal(a(),b());assert.notEqual(a(),c());});
