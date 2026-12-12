import test from 'node:test';import assert from 'node:assert/strict';
import {parseCSV,adaptRecording} from '../recordings.mjs';
test('CSV quotes, CRLF, comments and empty fields',()=>{assert.deepEqual(parseCSV('# meta\r\na,b\r\n"x,y","a""b"\r\n'),[{a:'x,y',b:'a"b'}]);assert.throws(()=>parseCSV('a\n"b'));});
test('sample-data seconds and G/dps preserved; Newton pressure never becomes ADC',()=>{
 const r=adaptRecording('timestamp,accX,accY,accZ,gyroX,gyroY,gyroZ,quatW,quatX,quatY,quatZ,press1,press2,press3,press4,press5,press6\n100,0,0,1,0,0,0,1,0,0,0,10,20,30,40,50,60\n100.01,0,0,1,0,0,0,1,0,0,0,10,20,30,40,50,60');
 assert.equal(r.frames[0][0].t,0);assert.ok(Math.abs(r.frames[0][1].t-10)<1e-8);assert.equal(r.frames[0][0].press,undefined);assert.ok(r.recording.limitations.some(l=>l.includes('N, not ADC')));
});
test('sports JSON only retains sensor data; lab CSV keeps ADC and device clocks',()=>{
 const r=adaptRecording({sampleColumns:['t_ms','ax_G','ay_G','az_G','gx_dps','gy_dps','gz_dps'],samples:[[10,0,0,1,2,3,4]],meta:{participant:'PRIVATE'}});
 assert.equal(r.frames[0][0].acc.z,1);assert.equal(JSON.stringify(r).includes('PRIVATE'),false);
 const lab=adaptRecording('device_id,elapsed_ms,acc_x_g,acc_y_g,acc_z_g,press_1_adc,press_2_adc,press_3_adc,press_4_adc,press_5_adc,press_6_adc\n2,100,0,0,1,1,2,3,4,5,6');assert.deepEqual(lab.frames[0][0].press,[1,2,3,4,5,6]);
});
test('reject unrecognized metadata-only exports and multi-session clocks',()=>{assert.throws(()=>adaptRecording({devices:[]}));assert.throws(()=>adaptRecording({runs:[]}));});

test('SDK pair adapter uses documented sync offsets, not per-file origins',async()=>{
 const {mkdtemp,writeFile,rm}=await import('node:fs/promises'),{tmpdir}=await import('node:os'),{join}=await import('node:path');
 const {readRecording}=await import('../recordings.mjs');
 const dir=await mkdtemp(join(tmpdir(),'orphe-replay-test-'));
 try{
  await Promise.all([
   writeFile(join(dir,'sensor-left.csv'),'timestamp,accX,accY,accZ\n100,0,0,1\n100.1,0,0,1'),
   writeFile(join(dir,'sensor-right.csv'),'timestamp,accX,accY,accZ\n100.05,0,0,1\n100.15,0,0,1'),
   writeFile(join(dir,'trial.json'),JSON.stringify({sync:{tZeroUnix:100,rightOffsetMs:50},participant:'PRIVATE'}))]);
  const r=await readRecording(dir);assert.equal(r.devices.length,2);assert.ok(Math.abs(r.frames[0][0].t-r.frames[1][0].t)<1e-6);assert.ok(Math.abs(r.frames[0][1].t-r.frames[1][1].t)<1e-6);assert.equal(JSON.stringify(r).includes('PRIVATE'),false);
 }finally{await rm(dir,{recursive:true,force:true});}
});
test('boxing hand columns, quaternion-only raw CSV and hurdle packet keys',()=>{
 const b=adaptRecording({samples:{columns:['t','ax','ay','az','gx','gy','gz','qw','qx','qy','qz'],L:[[100,0,0,1,0,0,0,1,0,0,0]],R:[[120,0,0,1,0,0,0,1,0,0,0]]}});
 assert.equal(b.frames[1][0].t,20);assert.equal(b.frames[0][0].quat.w,1);
 const q=adaptRecording('\uFEFF# raw\ntime_s,player,quat_w,quat_x,quat_y,quat_z\n1.0,1,1,0,0,0\n1.01,1,1,0,0,0');assert.equal(q.frames[0][0].quat.w,1);
 const h=adaptRecording({streams:{acc:[[0,0,0,0,1,1000,0,0],[0,0,0,0,2,1005,0,1]],gyro:[[0,0,1,2,3,1000,0,0],[0,0,4,5,6,1005,0,1]]}});assert.equal(h.frames[0].length,2);assert.equal(h.frames[0][1].acc.z,2);assert.equal(h.frames[0][1].gyro.x,4);
});
