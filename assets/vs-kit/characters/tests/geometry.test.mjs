import test from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { descriptors, athlete, uniforms, hairStyles, createCrowdBatch } from '../index.js';
import { jointNames } from '../skeleton.js';
// Use an already available three.js module. No package install and no WebGL context.
const path=process.env.THREE_MODULE;
const THREE=path?await import(pathToFileURL(path).href):null;
const integration=(name,fn)=>test(name,{skip:!THREE&&'Set THREE_MODULE to a local three.module.js / .mjs (r160).'},fn);
function snapshot(a){let values=[];a.object.traverse(o=>{if(o.geometry)values.push(Array.from(o.geometry.attributes.position.array));});return values;}
integration('all 135 uniform × build × hair combinations fit budgets, with accessories both capped and uncapped',()=>{
  for(const uniform of uniforms)for(const build of ['slim','standard','power'])for(const hair of hairStyles)for(const cap of [false,true]){
    const a=athlete.create(THREE,{uniform,build,hair,seed:1+uniforms.indexOf(uniform)*27+hairStyles.indexOf(hair),racket:true,gloves:true,cap,headband:true,wristbands:true,coreHands:true});
    let triangles=0,draws=0;a.object.traverse(o=>{if(!o.isMesh)return;triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;draws++;});
    assert.ok(triangles<=6000,`${uniform}/${build}/${hair}: ${triangles}`);assert.ok(draws<=12);assert.equal(a.stats.triangles,triangles);assert.equal(a.stats.drawCalls,draws);a.dispose();
  }
});
integration('same seed has identical geometry; curly hair varies with its seed',()=>{
  const a=athlete.create(THREE,{hair:'curly',seed:4}),b=athlete.create(THREE,{hair:'curly',seed:4}),c=athlete.create(THREE,{hair:'curly',seed:9});
  assert.deepEqual(snapshot(a),snapshot(b));assert.notDeepEqual(snapshot(a),snapshot(c));a.dispose();b.dispose();c.dispose();
});
integration('every listed animation updates real bones without NaN; required anchors exist',()=>{
  for(const d of descriptors){const a=d.create(THREE);if(d.rig==='full')for(const name of jointNames)assert.ok(a.anchors[name],name);
    assert.ok(a.stats.triangles<=(d.id==='character-crowd-person'?300:6000));assert.ok(a.stats.drawCalls<=12);
    for(const name of a.animations){assert.equal(a.play(name,{fade:.2}),true);for(let i=0;i<30;i++){a.update(.033);a.object.traverse(o=>assert.ok(o.matrixWorld.elements.every(Number.isFinite),`${d.id}/${name}`));}}
    a.dispose();}
});
integration('hand and foot IK reach targets, clamp unreachable targets and reject invalid inputs',()=>{
  const a=athlete.create(THREE),v=new THREE.Vector3(),target=new THREE.Vector3(.36,1.1,.3);
  a.setHandTarget('L',target);a.anchors.handL.getWorldPosition(v);assert.ok(v.distanceTo(target)<1e-6);
  a.setHandTarget('L',new THREE.Vector3(100,100,100));assert.ok(a.anchors.handL.quaternion.toArray().every(Number.isFinite));
  a.setHandTarget('L',null);a.setFootTarget('R',new THREE.Vector3(-.1,.2,.1));a.anchors.footR.getWorldPosition(v);assert.ok(v.distanceTo(new THREE.Vector3(-.1,.2,.1))<1e-6);
  assert.equal(a.setFootPose('L',{x:0,y:0,z:0,w:0}),false);assert.equal(a.setHandTarget('L',{x:NaN,y:0,z:0}),false);
  const q=new THREE.Quaternion().setFromEuler(new THREE.Euler(.4,.1,0));a.setJoint('shoulderR',q);a.play('run');for(let i=0;i<20;i++)a.update(.02);assert.ok(a.anchors.shoulderR.quaternion.angleTo(q)<1e-6);
  a.setJoint('shoulderR',null);a.update(.02);assert.ok(a.anchors.shoulderR.quaternion.angleTo(q)>.1);a.dispose();
});
integration('stance stays fixed in world space with pelvis sway, rotation, scale and translation',()=>{
  for(const height of [.8,1,1.2]){const a=athlete.create(THREE,{height});a.object.position.set(2,.5,3);a.object.rotation.y=.35;a.play('run',{fade:0});a.setState('autoMove',true);a.setState('cadence',180);a.setState('speed',3.3);const first=new THREE.Vector3(),v=new THREE.Vector3();
    a.update(0);a.anchors.footL.getWorldPosition(first);for(let i=0;i<25;i++){a.update(1/240);a.anchors.footL.getWorldPosition(v);assert.ok(v.distanceTo(first)<1e-5,`${height}: ${v.distanceTo(first)}`);}a.dispose();}
});
integration('disposal frees every geometry, material, texture and skeleton exactly once',()=>{
  for(const d of descriptors){const a=d.create(THREE);const resources=new Set();a.object.traverse(o=>{if(o.geometry)resources.add(o.geometry);if(o.material)for(const m of Array.isArray(o.material)?o.material:[o.material]){resources.add(m);for(const v of Object.values(m))if(v?.isTexture)resources.add(v);}if(o.skeleton){if(!o.skeleton.boneTexture)o.skeleton.computeBoneTexture();resources.add(o.skeleton.boneTexture);}});
    const counts=new Map();for(const r of resources){counts.set(r,0);r.addEventListener('dispose',()=>counts.set(r,counts.get(r)+1));}a.dispose();a.dispose();assert.equal(a.object.children.length,0);for(const n of counts.values())assert.equal(n,1,d.id);
  }
});
integration('500 spectators use 12 instanced draws and the pose writer updates one slot',()=>{
  const batch=createCrowdBatch(THREE,500);assert.ok(batch.stats.triangles<=300*500);assert.equal(batch.stats.triangles,208*500);assert.equal(batch.stats.drawCalls,12);
  const before=new THREE.Matrix4(),after=new THREE.Matrix4();batch.meshes[2].getMatrixAt(7,before);batch.writePose(7,'wave',{x:1,y:2,z:3,phase:.3});batch.meshes[2].getMatrixAt(7,after);assert.notDeepEqual(before.elements,after.elements);assert.equal(batch.writePose(500,'wave'),false);batch.dispose();
});
integration('play starts a cross-fade without a joint jump; one-shots finish and cadence zero holds phase',()=>{
  const a=athlete.create(THREE);
  for(const name of ['run','idle','hurdle','sprint']){
    const before=jointNames.map(n=>a.anchors[n].quaternion.clone());a.play(name,{fade:.25});
    for(let i=0;i<jointNames.length;i++)assert.ok(a.anchors[jointNames[i]].quaternion.angleTo(before[i])<1e-6,`${name}/${jointNames[i]}`);
    for(let i=0;i<20;i++)a.update(.03);
  }
  a.play('jump',{loop:false});a.update(3);assert.equal(a.status.finished,true);assert.equal(a.status.phase,1);
  a.play('run',{fade:0});a.setState('cadence',0);const phase=a.status.phase;a.update(1);assert.equal(a.status.phase,phase);a.dispose();
});

integration('rig metadata, finite buffers and normalized skin weights survive 0–140 degree bends',()=>{
  for(const d of descriptors) assert.equal(d.rig,d.id==='character-crowd-person'?'none':'full');
  for(const uniform of uniforms){
    const a=athlete.create(THREE,{uniform,build:'power',coreHands:true});
    for(let degrees=0;degrees<=140;degrees+=20){
      for(const side of ['L','R']){a.setJoint('elbow'+side,new THREE.Euler(-degrees*Math.PI/180,0,0));a.setJoint('knee'+side,new THREE.Euler(degrees*Math.PI/180,0,0));}
      a.update(0);a.object.updateMatrixWorld(true);
      a.object.traverse(m=>{if(!m.isSkinnedMesh)return; const p=m.geometry.attributes.position,w=m.geometry.attributes.skinWeight,v=new THREE.Vector3();
        for(let i=0;i<p.count;i+=7){assert.ok(Math.abs(w.getX(i)+w.getY(i)+w.getZ(i)+w.getW(i)-1)<1e-6);m.getVertexPosition(i,v);assert.ok(v.toArray().every(Number.isFinite));assert.ok(v.length()<4);}
      });
    }a.dispose();
  }
});
integration('crowd colours are seeded, variable, and retained when only a pose changes',()=>{
  const a=createCrowdBatch(THREE,12,{seed:12}),b=createCrowdBatch(THREE,12,{seed:12});
  assert.deepEqual(a.meshes[0].instanceColor.array,b.meshes[0].instanceColor.array);
  const original=Array.from(a.meshes[0].instanceColor.array);assert.ok(new Set(original).size>3);
  a.writePose(3,'cheering',{phase:.2});assert.deepEqual(Array.from(a.meshes[0].instanceColor.array),original);a.dispose();b.dispose();
});
