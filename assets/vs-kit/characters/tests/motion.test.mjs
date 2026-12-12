import test from 'node:test';
import assert from 'node:assert/strict';
import { skeleton, jointNames, newPose, ROOT } from '../skeleton.js';
import { sampleMotion, animations, officialAnimations, locomotion, locomotionTargets } from '../motion.js';
import { rng, optionsFor } from '../_shared.js';
import { descriptors, presets, athlete } from '../index.js';

test('rig has every required joint, unique names, and parents precede children', () => {
  const required = ['hips','spine','chest','neck','head','shoulderL','shoulderR','elbowL','elbowR','handL','handR','hipL','hipR','kneeL','kneeR','footL','footR'];
  assert.deepEqual([...jointNames].sort(), required.sort()); const seen = new Set();
  for (const j of skeleton) { assert.ok(!seen.has(j.name)); if(j.parent) assert.ok(seen.has(j.parent)); seen.add(j.name); assert.ok(j.position.every(Number.isFinite)); }
});
test('all sports, official, robot and mascot poses are finite at 101 phases', () => {
  const p=newPose();
  for(const name of [...animations,...officialAnimations,'hover','punchPad','demonstrate','bounce','dance']) for(const state of [{},{cadence:0,speed:0},{cadence:300,speed:12,jumpHeight:1.4},{cadence:NaN,speed:Infinity,jumpHeight:-3}]) {
    for(let i=0;i<=100;i++){sampleMotion(p,name,i/100,state);assert.ok(p.every(Number.isFinite),`${name} at ${i}`);}
  }
});
test('cyclic animations meet at their endpoints',()=>{
  const a=newPose(),b=newPose();
  for(const name of ['idle','ready','walk','jog','run','sprint','stampInPlace','sidestepL','sidestepR','guard','cheer','victory','wave','tired','bounce','dance','hover']){
    sampleMotion(a,name,0);sampleMotion(b,name,1);for(let i=0;i<a.length;i++)assert.ok(Math.abs(a[i]-b[i])<1e-10,`${name}:${i}`);
  }
});
test('contact stroke exactly cancels forward movement at the effective speed',()=>{
  const a=new Float64Array(6),b=new Float64Array(6);
  for(const [name,[cadence,speed,stance]] of Object.entries(locomotion)){
    const dt=.02,du=dt*cadence/120;locomotionTargets(a,name,.04,{cadence,speed});locomotionTargets(b,name,.04+du,{cadence,speed});
    const effective=Math.min(speed,(name.startsWith('sidestep')?.32:1.05)/(120/cadence*stance));const axis=name.startsWith('sidestep')?0:2,sign=name==='sidestepR'?-1:1;assert.ok(Math.abs(b[axis]-a[axis]+sign*effective*dt)<1e-10);assert.equal(a[1],.09);assert.equal(b[1],.09);
  }
});
test('jump lands in a bent, grounded pose after flight',()=>{
  const p=newPose();sampleMotion(p,'jump',.85);assert.ok(p[ROOT+1]<0);assert.ok(p[jointNames.indexOf('kneeL')*3]>.2);
});
test('seeds reproduce sequences and option input is bounded',()=>{
  const a=rng(42),b=rng(42),c=rng(43);const aa=Array.from({length:30},a);assert.deepEqual(aa,Array.from({length:30},b));assert.notDeepEqual(aa,Array.from({length:30},c));
  const o=optionsFor(athlete,{height:Infinity,build:'unknown',number:'abcdef',primary:'url(x)',seed:-1});assert.equal(o.height,1);assert.equal(o.build,'standard');assert.equal(o.number,'abc');assert.equal(o.primary,'#22cde8');assert.equal(o.seed,0);
});
test('six bilingual descriptors and twelve immediately usable presets',()=>{
  assert.equal(descriptors.length,6);assert.equal(new Set(descriptors.map(d=>d.id)).size,6);assert.equal(Object.keys(presets).length,12);
  for(const d of descriptors){assert.equal(d.kind,'character');assert.ok(d.name.ja&&d.name.en&&d.summary.ja&&d.summary.en);for(const o of d.options)assert.ok(o.label.ja&&o.label.en);}
});
