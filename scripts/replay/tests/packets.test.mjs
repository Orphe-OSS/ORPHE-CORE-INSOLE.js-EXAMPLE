import test from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { H } from './harness.mjs';
const rest=H.frame('stand',0),time=new Date(2024,0,1,12,34,56,789);
const data=(extra={})=>H.sensorPacket({time,serial:258,frames:[rest,rest,rest,rest],...extra});
test('CORE golden header/frame offsets match SDK core-profile.test.ts packet50 fixture',()=>{
  const d=data();assert.equal(d.byteLength,104);assert.equal(d.getUint16(1),258);assert.deepEqual([d.getUint8(3),d.getUint8(4),d.getUint8(5),d.getUint16(6)],[12,34,56,789]);
  assert.equal(d.getInt16(71),16384);assert.equal(d.getInt16(89),2048);assert.deepEqual([d.getUint8(28),d.getUint8(49),d.getUint8(70)],[5,10,15]);
});
test('CR-2 Q14 and signed int8 encode stationary gravity',()=>{const d=data({model:'CR-2'});assert.equal(d.getUint8(0),40);assert.equal(d.getInt16(1),16384);assert.equal(d.getInt8(16),8);});
const sdk=process.env.REPLAY_SDK;
test('round-trip through SDK v0.5.0 own CORE + INSOLE decoders (test-only checkout)',{skip:!sdk&&'Set REPLAY_SDK to a v0.5.0 source checkout'},async()=>{
  const core=await import(pathToFileURL(sdk+'/src/profiles/core.ts'));
  const ins=await import(pathToFileURL(sdk+'/src/profiles/insole.ts'));
  const opt={accRange:16,gyroRange:2000,now:()=>time};
  const frames=Array.from({length:4},(_,i)=>H.frame('tilt',i*5,{axis:'roll'}));
  for(const model of ['CR-2','CR-3']){
    const decoded=core.parseCoreSensorValues(data({model,frames}),opt);assert.equal(decoded.length,model==='CR-3'?4:1);
    for(const [i,f] of decoded.entries()){const expected=model==='CR-2'?frames.at(-1):frames[i];for(const axis of ['x','y','z'])assert.ok(Math.abs(f.converted_acc[axis]-expected.acc[axis])<(model==='CR-2'?.14:.001));}
    if(model==='CR-3')assert.deepEqual(decoded.map(f=>time.getTime()-f.timestamp),[15,10,5,0]);
  }
  for(const mode of [1,3,4]){
    const d=data({kind:'insole',mode,frames});const decoded=ins.parseInsoleSensorValues(d,opt).samples;assert.equal(decoded.length,mode===4?2:4);
    for(const f of decoded){assert.ok(Math.abs(Math.hypot(f.converted_acc.x,f.converted_acc.y,f.converted_acc.z)-1)<.001);if(mode!==1)assert.deepEqual(f.press.values,Array.from(rest.press));}
  }
  const d=H.stepPacket(2,4,rest,{pronation:12});assert.equal(core.decodeCoreStepAnalysis(d).pronation.y,12);
});

test('legacy and merged INSOLE step packets plus CORE motion use SDK decoders',{skip:!sdk},async()=>{
 const {decodeGaitPacket}=await import(pathToFileURL(sdk+'/src/gait/packet.ts'));
 const {decodeCoreStepAnalysis}=await import(pathToFileURL(sdk+'/src/profiles/core.ts'));
 const f=H.frame('tilt',300,{axis:'roll'});
 const m=decodeCoreStepAnalysis(H.stepPacket(4,2,f,{delta:{x:.125,y:0,z:-.25}}));
 assert.equal(m.delta.x,.125);assert.equal(m.delta.z,-.25);assert.ok(Math.abs(m.quat.x-f.quat.x)<.001);
 assert.equal(decodeGaitPacket(H.stepPacket(0,5,f,{direction:4})).stride_direction,'outside');
 const merged=decodeGaitPacket(H.mergedStepPacket(5,f,{pronation:15,direction:4}));assert.equal(merged.step_number,5);assert.equal(merged.pronation_y,15);assert.equal(merged.stride_direction,'outside');
});
