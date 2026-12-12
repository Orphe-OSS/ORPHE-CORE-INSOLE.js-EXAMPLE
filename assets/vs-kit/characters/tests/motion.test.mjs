import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {skeleton,jointNames,jointIndex as J,newPose,ROOT,createSkeleton} from '../skeleton.js';
import {sampleMotion,animations,officialAnimations,locomotion,locomotionTargets,gaitMetrics,dimensions,loopAnimations,clipEvents,durations} from '../motion.js';
import {controller} from '../_controller.js';
import {rng,optionsFor} from '../_shared.js';
import {descriptors,presets,athlete} from '../index.js';
const near=(a,b,tolerance=1e-8,message='')=>assert.ok(Math.abs(a-b)<tolerance,`${message}: ${a} vs ${b}`);
const THREE=process.env.THREE_MODULE?await import(pathToFileURL(process.env.THREE_MODULE).href):null;
const integration=(name,fn)=>test(name,{skip:!THREE&&'Set THREE_MODULE to the existing three.js r160 module.'},fn);
function make(three=THREE){const object=new three.Group(),rig=createSkeleton(three);object.add(rig.anchors.hips);const control=controller(three,object,rig,animations);return{object,rig,...control};}

test('rig names and ordering remain compatible; proportions are read from the skeleton',()=>{
  assert.equal(jointNames.length,17);const seen=new Set();
  for(const j of skeleton){assert.ok(!seen.has(j.name));if(j.parent)assert.ok(seen.has(j.parent));seen.add(j.name);assert.ok(j.position.every(Number.isFinite));}
  near(dimensions.upperLeg,Math.hypot(...skeleton[J.kneeL].position));near(dimensions.lowerLeg,Math.hypot(...skeleton[J.footL].position));
});
test('every clip stays finite at 401 phases, parameter limits and a changed rig',()=>{
  const p=newPose(),altered={...dimensions,upperLeg:dimensions.upperLeg*.85,lowerLeg:dimensions.lowerLeg*1.15};
  for(const name of [...animations,...officialAnimations,'hover','punchPad','demonstrate','bounce','dance'])
    for(const state of [{},{cadence:0,speed:0},{cadence:300,speed:12,jumpHeight:1.4},{cadence:NaN,speed:Infinity,jumpHeight:-3},{rig:altered,leadLeg:'R',gaitBlend:true,speed:2.8}])
      for(let i=0;i<=400;i++){sampleMotion(p,name,i/400,state);assert.ok(p.every(Number.isFinite),`${name} @ ${i}`);}
});
test('loop endpoints and first derivatives meet; clips have no interior pose discontinuity',()=>{
  const a=newPose(),b=newPose(),c=newPose(),d=newPose(),epsilon=1e-6;
  for(const name of loopAnimations){
    sampleMotion(a,name,0);sampleMotion(b,name,1);sampleMotion(c,name,epsilon);sampleMotion(d,name,1-epsilon);
    for(let i=0;i<a.length;i++){near(a[i],b[i],1e-9,`${name} endpoint ${i}`);assert.ok(Math.abs((c[i]-a[i])-(b[i]-d[i]))<.001,`${name} derivative ${i}`);}
    sampleMotion(a,name,0);
    for(let k=1;k<=1000;k++){sampleMotion(b,name,k/1000);for(let i=0;i<a.length;i++)assert.ok(Math.abs(a[i]-b[i])<.12,`${name} jump @ ${k}: ${i}`);a.set(b);}
  }
});
test('stance targets cancel travel for the whole contact phase at several speeds',()=>{
  const a=new Float64Array(6),b=new Float64Array(6),m=new Float64Array(7);
  for(const name of Object.keys(locomotion))for(const speed of [.5,2,4,9])for(const cadence of [90,180,260]){
    const state={speed,cadence};gaitMetrics(m,name,state);const du=.001,dt=du*120/cadence,axis=name.startsWith('sidestep')?0:2,sign=name==='sidestepR'?-1:1;
    for(let s=0;s<2;s++)for(let q=.01;q<m[2]-.01;q+=.007){
      const phase=(q+s*.5)%1;locomotionTargets(a,name,phase,state);locomotionTargets(b,name,phase+du,state);
      near(b[s*3+axis]-a[s*3+axis]+sign*m[1]*dt,0,1e-9,`${name} contact`);near(a[s*3+1],dimensions.ankleY);
    }
    near(m[5],m[1]*120/cadence);near(m[6],m[5]*m[2]);
  }
});
test('speed blend is continuous across walk/jog/run/sprint thresholds',()=>{
  const a=newPose(),b=newPose();for(const v of [1.15,2.25,3.3,4.6]){
    sampleMotion(a,'run',.37,{gaitBlend:true,speed:v-1e-6});sampleMotion(b,'run',.37,{gaitBlend:true,speed:v+1e-6});
    for(let i=0;i<a.length;i++)assert.ok(Math.abs(a[i]-b[i])<1e-4);
  }
});
test('jump absorbs landing; hurdle lead can be mirrored; recovery starts where knockdown ends',()=>{
  const a=newPose(),b=newPose();sampleMotion(a,'jump',.85);assert.ok(a[ROOT+1]<0);assert.ok(a[J.kneeL*3]>.2);
  sampleMotion(a,'hurdle',.5,{leadLeg:'L'});sampleMotion(b,'hurdle',.5,{leadLeg:'R'});near(a[J.hipL*3],b[J.hipR*3]);
  sampleMotion(a,'knockdown',1);sampleMotion(b,'getUp',0);for(let i=0;i<a.length;i++)near(a[i],b[i]);
});
test('punch timing snaps and recoils, with the opposite hand kept in guard',()=>{
  const a=newPose(),b=newPose(),c=newPose();sampleMotion(a,'guard',0);
  for(const name of animations.filter(n=>/^(jab|straight|hook|uppercut)/.test(n))){
    sampleMotion(b,name,.32);sampleMotion(c,name,1);const other=name.endsWith('L')?'R':'L';
    near(a[J['elbow'+other]*3],b[J['elbow'+other]*3]);assert.ok(Math.abs(b[J.chest*3+1]-a[J.chest*3+1])>.05);
    for(let i=0;i<a.length;i++)near(a[i],c[i],1e-9,`${name} recoil`);assert.equal(clipEvents[name][0].phase,.32);
  }
});
test('seeds, options and bilingual descriptors remain usable',()=>{
  const a=rng(42),b=rng(42);for(let i=0;i<30;i++)assert.equal(a(),b());const o=optionsFor(athlete,{height:Infinity,build:'unknown',number:'abcdef',primary:'url(x)',seed:-1});
  assert.equal(o.height,1);assert.equal(o.number,'abc');assert.equal(o.primary,athlete.options.find(o=>o.key==='primary').default);
  assert.equal(descriptors.length,6);assert.equal(Object.keys(presets).length,12);for(const d of descriptors)assert.ok(d.name.ja&&d.name.en&&d.summary.ja&&d.summary.en);
});

integration('real bones remain finite at every sampled clip phase',()=>{
  const a=make();for(const name of animations)for(let i=0;i<=100;i++){a.pose(name,i/100);for(const b of a.rig.bones)assert.ok(b.matrixWorld.elements.every(Number.isFinite),`${name} ${i}`);}a.stop();
});
integration('world stance drift stays under 0.1 mm across cycles, scale, yaw and speed',()=>{
  let worst=0;
  for(const name of ['walk','jog','run','sprint','stampInPlace','sidestepL','sidestepR'])for(const speed of [.6,2.5,5])for(const scale of [.8,1.2]){
    const a=make(),parent=new THREE.Group();parent.position.set(3,.5,-2);parent.rotation.y=.32;parent.scale.setScalar(1.1);parent.add(a.object);a.object.scale.setScalar(scale);a.object.rotation.y=.5;
    a.setState('speed',speed);a.setState('cadence',180);a.setState('autoMove',true);a.play(name,{fade:0});
    const planted=[null,null],v=new THREE.Vector3(),steps=600,dt=2/(180/120)/steps;
    for(let i=0;i<steps;i++){
      a.update(dt);for(let s=0;s<2;s++){const phase=(a.status.phase+s*.5)%1;const contact=phase<a.status.stance-.005&&phase>.005;a.rig.anchors['foot'+(s?'R':'L')].getWorldPosition(v);
        if(contact){if(planted[s]){const drift=v.distanceTo(planted[s]);worst=Math.max(worst,drift);assert.ok(drift<1e-4,`${name} speed ${speed} scale ${scale}: ${drift}`);}else planted[s]=v.clone();}else planted[s]=null;
      }
    }a.stop();
  }
  console.log(`Maximum planted-foot world drift: ${worst.toExponential(3)} m`);
});
integration('IK reaches both limbs, clamps to actual lengths and preserves bend direction',()=>{
  const a=make(),v=new THREE.Vector3(),start=new THREE.Vector3(),middle=new THREE.Vector3(),target=new THREE.Vector3();
  for(const side of ['L','R'])for(const arm of [true,false]){
    const base=arm?'shoulder':'hip',mid=arm?'elbow':'knee',end=arm?'hand':'foot';a.rig.anchors[base+side].getWorldPosition(start);
    const reach=a.rig.anchors[mid+side].position.length()+a.rig.anchors[end+side].position.length();
    const setter=arm?a.setHandTarget:a.setFootTarget;
    target.copy(start).add(new THREE.Vector3((side==='L'?1:-1)*.15,-reach*.55,reach*.35));setter(side,target);a.rig.anchors[end+side].getWorldPosition(v);assert.ok(v.distanceTo(target)<1e-6);
    a.rig.anchors[mid+side].getWorldPosition(middle);if(!arm)assert.ok(middle.z>start.z,'knee points forward');
    target.copy(start).add(new THREE.Vector3(0,0,100));setter(side,target);a.rig.anchors[end+side].getWorldPosition(v);near(v.distanceTo(start),reach-.0001,1e-6);
    setter(side,start);a.rig.anchors[end+side].getWorldPosition(v);assert.ok(v.toArray().every(Number.isFinite));setter(side,null);
  }
  assert.equal(a.setHandTarget('L',{x:NaN,y:0,z:0}),false);assert.equal(a.setJoint('head',{x:0,y:0,z:0,w:0}),false);a.stop();
});
integration('sensor overrides and additive layers leave the other limbs animating',()=>{
  const a=make(),q=new THREE.Quaternion().setFromEuler(new THREE.Euler(.4,.1,.2)),v=new THREE.Vector3();a.play('run',{fade:0});a.setJoint('shoulderR',q);a.rig.anchors.footL.getWorldPosition(v);
  a.update(.1);assert.ok(a.rig.anchors.shoulderR.quaternion.angleTo(q)<1e-7);assert.ok(a.rig.anchors.footL.getWorldPosition(new THREE.Vector3()).distanceTo(v)>.01);
  a.setJoint('shoulderR',null);a.pose('ready',0);const base=a.rig.anchors.chest.quaternion.clone();a.setAdditive('chest',q,.5);const expected=base.multiply(new THREE.Quaternion().slerp(q,.5));assert.ok(a.rig.anchors.chest.quaternion.angleTo(expected)<1e-7);
  a.setAdditive('chest',null);a.setFootPose('L',q);assert.ok(a.rig.anchors.footL.quaternion.angleTo(q)<1e-7);a.lookAt(new THREE.Vector3(0,2,4));assert.ok(a.rig.anchors.head.quaternion.toArray().every(Number.isFinite));a.stop();
});
integration('one shots return to the previous loop; holding, events, pause and cadence zero are explicit',()=>{
  const a=make(),events=[];const off=a.on('*',e=>events.push(`${e.animation}/${e.name}`));a.play('run',{fade:0});a.update(.4);const phase=a.status.phase;
  a.play('jabL',{loop:false,fade:0});a.update(durations.jabL);assert.equal(a.status.finished,true);assert.equal(a.status.completed,'jabL');assert.ok(events.includes('jabL/contact'));a.update(0);assert.equal(a.status.animation,'run');near(a.status.phase,phase);
  a.play('knockdown',{loop:false,returnToLoop:false,fade:0});a.update(3);a.update(1);assert.equal(a.status.animation,'knockdown');assert.equal(a.status.finished,true);
  a.play('run',{fade:0});a.setState('timeScale',0);const paused=a.status.phase;a.update(1);near(a.status.phase,paused);assert.equal(a.status.effectiveSpeed,0);
  a.setState('timeScale',1);a.setState('cadence',0);a.update(1);near(a.status.phase,paused);off();a.stop();
});
integration('footstrike/contact events cross boundaries exactly once and unsubscribe',()=>{
  const a=make(),events=[];const off=a.on('*',e=>events.push(e.name));a.setState('cadence',120);a.play('run',{fade:0});for(let i=0;i<101;i++)a.update(.01);
  assert.equal(events.filter(n=>n==='footstrikeL').length,2);assert.equal(events.filter(n=>n==='footstrikeR').length,1);off();const count=events.length;a.update(2);assert.equal(events.length,count);
  a.play('jump',{loop:false,fade:0,returnToLoop:false});const flight=[];a.on('*',e=>flight.push(e.name));a.update(2);assert.deepEqual(flight,['takeoff','apex','footstrikeL','footstrikeR','finished']);a.stop();
});
integration('controller hot paths do not construct vectors, quaternions or Euler objects',()=>{
  let allocations=0;const three={...THREE};for(const key of ['Vector3','Quaternion','Euler'])three[key]=class extends THREE[key]{constructor(...args){super(...args);allocations++;}};
  const a=make(three),value={x:.1,y:.2,z:.3,w:.9},target={x:.3,y:1.2,z:.3};a.play('run',{fade:0});const before=allocations;
  for(let i=0;i<300;i++){a.setJoint('head',value);a.setHandTarget('R',target);a.setAdditive('chest',value,.2);a.update(1/60);}assert.equal(allocations,before);a.stop();
});

integration('controller measures altered limb offsets at creation and keeps supporting feet planted in punches',()=>{
  const object=new THREE.Group(),rig=createSkeleton(THREE);rig.anchors.kneeL.position.y*=.9;rig.anchors.kneeR.position.y*=.9;rig.anchors.footL.position.y*=1.1;rig.anchors.footR.position.y*=1.1;object.add(rig.anchors.hips);
  const a=controller(THREE,object,rig,animations);const v=new THREE.Vector3(),left=new THREE.Vector3(),right=new THREE.Vector3();
  for(const name of ['jabL','straightR','hookL','uppercutR','throw','swingForehand','serve']){
    a.pose(name,0);rig.anchors.footL.getWorldPosition(left);rig.anchors.footR.getWorldPosition(right);
    for(let i=0;i<=100;i++){a.pose(name,i/100);rig.anchors.footL.getWorldPosition(v);assert.ok(v.distanceTo(left)<1e-5,`${name} left support`);rig.anchors.footR.getWorldPosition(v);assert.ok(v.distanceTo(right)<1e-5,`${name} right support`);}
  }a.stop();
});
integration('additive sensor layers do not get applied twice when a clip cross-fades',()=>{
  const a=make(),q=new THREE.Quaternion().setFromEuler(new THREE.Euler(.1,.2,.1));a.setAdditive('chest',q,.7);a.setJoint('head',q,{weight:.4});
  const chest=a.rig.anchors.chest.quaternion.clone(),head=a.rig.anchors.head.quaternion.clone();a.play('run',{fade:.3});
  assert.ok(a.rig.anchors.chest.quaternion.angleTo(chest)<1e-7);assert.ok(a.rig.anchors.head.quaternion.angleTo(head)<1e-7);a.stop();
});

test('arms counter the thigh cycle across all forward gaits, including sprint recovery',()=>{
  const p=newPose();for(const name of ['walk','jog','run','sprint','stampInPlace']){
    let hip=0,shoulder=0,product=0;
    for(let i=0;i<200;i++){sampleMotion(p,name,i/200);const h=p[J.hipL*3],a=p[J.shoulderL*3];hip+=h;shoulder+=a;product+=h*a;}
    assert.ok(product/200-hip*shoulder/40000<-.02,`${name}: opposite arm/leg drive`);
  }
});
