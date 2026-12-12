import test from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { descriptors, athlete, official, rivalHologram, uniforms, hairStyles, presets, createCrowdBatch } from '../index.js';
import { jointNames, builds } from '../skeleton.js';
// Use an already available three.js module. No package install and no WebGL context.
const path=process.env.THREE_MODULE;
const THREE=path?await import(pathToFileURL(path).href):null;
const integration=(name,fn)=>test(name,{skip:!THREE&&'Set THREE_MODULE to a local three.module.js / .mjs (r160).'},fn);
function snapshot(a){let values=[];a.object.traverse(o=>{if(o.geometry)values.push(Array.from(o.geometry.attributes.position.array));});return values;}
integration('all build × presentation × kit × hair combinations fit budgets, including all accessories',()=>{
  let peak=0,count=0;
  for(const uniform of uniforms)for(const build of builds)for(const presentation of ['female','male'])for(const hair of hairStyles)for(const cap of [false,true]){
    const a=athlete.create(THREE,{uniform,build,presentation,hair,seed:1+uniforms.indexOf(uniform)*27+hairStyles.indexOf(hair),racket:true,gloves:true,cap,headband:true,wristbands:true,coreHands:true,goggles:true,tape:true,sleeve:'left'});
    let triangles=0,draws=0;a.object.traverse(o=>{if(!o.isMesh)return;triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;draws++;});
    peak=Math.max(peak,triangles);count++;assert.ok(triangles<=6000,`${uniform}/${build}/${hair}: ${triangles}`);assert.ok(draws<=12);assert.equal(a.stats.triangles,triangles);assert.equal(a.stats.drawCalls,draws);a.dispose();
  }
  console.log(`Budget sweep: ${count} variants; peak ${peak} triangles.`);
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

function setRest(a){
  for(const b of Object.values(a.anchors))if(b.isBone)b.quaternion.identity();
  a.anchors.hips.position.y=a.measurements.hipHeight;a.object.updateMatrixWorld(true);a.object.traverse(m=>m.skeleton?.update());
}
function extents(g,ids){const p=g.attributes.position,min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];for(const i of ids)for(let k=0;k<3;k++){const n=p.array[i*3+k];min[k]=Math.min(min[k],n);max[k]=Math.max(max[k],n);}return {min,max};}
// Derived from actual built vertices and bind-rest joints, not descriptor estimates.
function actualRatios(a){
  setRest(a);const g=a.object.getObjectByName('athlete-surface').geometry,parts=g.userData.parts;
  const head=extents(g,parts.head),waist=extents(g,parts.waist),hand=extents(g,parts.handL);
  const ankle=new THREE.Vector3(),shoulderL=new THREE.Vector3(),shoulderR=new THREE.Vector3(),elbow=new THREE.Vector3(),wrist=new THREE.Vector3(),hips=new THREE.Vector3();
  a.anchors.footL.getWorldPosition(ankle);a.anchors.shoulderL.getWorldPosition(shoulderL);a.anchors.shoulderR.getWorldPosition(shoulderR);a.anchors.elbowL.getWorldPosition(elbow);a.anchors.handL.getWorldPosition(wrist);a.anchors.hips.getWorldPosition(hips);
  let floor=Infinity;a.object.traverse(m=>{if(!m.isMesh||m.name==='contact-shadow')return;const p=m.geometry.attributes.position;for(let i=0;i<p.count;i++)floor=Math.min(floor,p.getY(i));});
  const H=head.max[1]-floor,shoulders=shoulderL.distanceTo(shoulderR),arm=shoulderL.distanceTo(elbow)+elbow.distanceTo(wrist)+(wrist.y-hand.min[1]);
  const neck=extents(g,parts.neckSection),base=extents(g,parts.neckBase),roof=extents(g,parts.acromionSurface),chest=extents(g,parts.chestSection);
  const left=extents(g,parts.deltoidL),right=extents(g,parts.deltoidR);
  const pointAtMaxX=ids=>ids.reduce((best,i)=>g.attributes.position.getX(i)>g.attributes.position.getX(best)?i:best,ids[0]);
  const baseId=pointAtMaxX(parts.neckBase),roofId=pointAtMaxX(parts.acromionSurface),position=g.attributes.position;
  const trapSlope=Math.atan2(position.getY(baseId)-position.getY(roofId),position.getX(roofId)-position.getX(baseId))*180/Math.PI;
  return {height:H,heads:H/(head.max[1]-head.min[1]),shoulderWaist:shoulders/(waist.max[0]-waist.min[0]),shoulderH:shoulders/H,leg:(hips.y-floor)/H,wingspan:(shoulders+2*arm)/H,
    trapSlope,neckHead:(neck.max[0]-neck.min[0])/(head.max[0]-head.min[0]),deltoidAcromion:(left.max[0]-right.min[0])/shoulders,chestWaistDepth:(chest.max[2]-chest.min[2])/(waist.max[2]-waist.min[2]),deltoidDrop:(roof.min[1]-left.max[1])/H};
}
integration('actual geometry ratios: every event physique × presentation is within its authored range',()=>{
  const ranges={sprinter:[.52,.54,1.50,1.75,1.09,1.14],distance:[.53,.54,1.50,1.75,1.06,1.11],jumper:[.535,.545,1.55,1.75,1.09,1.14],thrower:[.51,.53,1.45,1.62,1.11,1.16],swimmer:[.51,.52,1.65,1.88,1.145,1.20],gymnast:[.50,.51,1.55,1.72,1.05,1.11],fighter:[.525,.535,1.60,1.75,1.10,1.15],court:[.535,.545,1.58,1.73,1.11,1.16]};
  const rows=[];
  for(const build of builds)for(const presentation of ['male','female']){
    const a=athlete.create(THREE,{build,presentation,hair:'shaved',uniform:'sprint',number:'',coreShoes:false}),r=actualRatios(a),limits=ranges[build],within=(v,min,max,name)=>assert.ok(v>=min&&v<=max,`${build}/${presentation} ${name}: ${v} outside ${min}–${max}`);
    within(r.heads,build==='gymnast'?7.49:7.69,build==='gymnast'?7.51:8.01,'heads');within(r.leg,limits[0],limits[1],'hip/height');within(r.shoulderWaist,limits[2],limits[3],'shoulder/waist');within(r.wingspan,limits[4],limits[5],'wingspan/height');
    assert.ok(Math.abs(r.height-a.options.height)<1e-6);
    within(r.trapSlope,12.9,24.1,'trapezius slope');within(r.neckHead,.68,.87,'neck/head width');
    within(r.deltoidAcromion,1.17,1.34,'deltoid/acromion width');within(r.chestWaistDepth,1.65,1.94,'chest/waist depth');
    assert.ok(r.deltoidDrop>.025,`${build}: deltoid widest point must sit below acromion`);
    rows.push({build,presentation,H:r.height.toFixed(2),heads:r.heads.toFixed(2),'shoulder/waist':r.shoulderWaist.toFixed(3),'hip/H':r.leg.toFixed(3),'span/H':r.wingspan.toFixed(3),'trap deg':r.trapSlope.toFixed(1),'neck/head':r.neckHead.toFixed(3),'deltoid/acromion':r.deltoidAcromion.toFixed(3),'chest/waist depth':r.chestWaistDepth.toFixed(3)});a.dispose();
  }
  console.table(rows);
});
integration('surface is one watertight connected component; seam positions and weights stay coincident at 0–140°',()=>{
  for(const build of builds){const a=athlete.create(THREE,{build,uniform:'sprint',coreShoes:false}),m=a.object.getObjectByName('athlete-surface'),g=m.geometry,p=g.attributes.position,w=g.attributes.skinWeight,si=g.attributes.skinIndex;
    const keys=new Map(),groups=[],ids=[];
    for(let i=0;i<p.count;i++){const key=[p.getX(i),p.getY(i),p.getZ(i),si.getX(i),si.getY(i),si.getZ(i),si.getW(i),w.getX(i),w.getY(i),w.getZ(i),w.getW(i)].join(',');if(!keys.has(key)){keys.set(key,groups.length);groups.push([])}const id=keys.get(key);groups[id].push(i);ids.push(id);}
    const edges=new Map(),directions=new Map(),neighbors=groups.map(()=>new Set());
    for(let i=0;i<ids.length;i+=3)for(let j=0;j<3;j++){const x=ids[i+j],y=ids[i+(j+1)%3],key=x<y?`${x}/${y}`:`${y}/${x}`;edges.set(key,(edges.get(key)||0)+1);directions.set(key,(directions.get(key)||0)+(x<y?1:-1));neighbors[x].add(y);neighbors[y].add(x);}
    for(const [edge,count] of edges){assert.equal(count,2,`${build}: open or non-manifold seam ${edge}`);assert.equal(directions.get(edge),0,`${build}: reversed face at ${edge}`);}
    const seen=new Set([0]),todo=[0];while(todo.length){for(const i of neighbors[todo.pop()])if(!seen.has(i)){seen.add(i);todo.push(i)}}assert.equal(seen.size,groups.length,`${build}: detached skin island`);
    const v=new THREE.Vector3(),first=new THREE.Vector3();
    for(let angle=0;angle<=140;angle+=20){setRest(a);for(const side of ['L','R']){a.anchors['knee'+side].rotation.x=angle*Math.PI/180;a.anchors['elbow'+side].rotation.x=-angle*Math.PI/180;a.anchors['shoulder'+side].rotation.z=(side==='L'?1:-1)*angle*.003;}
      a.object.updateMatrixWorld(true);m.skeleton.update();
      for(const group of groups){m.getVertexPosition(group[0],first);assert.ok(first.toArray().every(Number.isFinite));for(const i of group){m.getVertexPosition(i,v);assert.ok(v.distanceTo(first)<1e-7,`${build} seam at ${angle}°`);}}
    }a.dispose();
  }
});
integration('sixteen presets cover every build in both presentations and legacy options remain aliases',()=>{
  assert.equal(Object.keys(presets).length,16);const combinations=new Set(Object.values(presets).map(p=>p.options.build+'/'+p.options.presentation));assert.equal(combinations.size,16);
  for(const build of builds)for(const presentation of ['male','female'])assert.ok(combinations.has(build+'/'+presentation));
  for(const [old,build] of Object.entries({slim:'distance',standard:'sprinter',power:'thrower'})){
    const a=athlete.create(THREE,{build:old,height:1.1}),b=athlete.create(THREE,{build});assert.equal(a.options.build,build);assert.ok(Math.abs(a.options.height/b.options.height-1.1)<1e-9);a.dispose();b.dispose();
  }
});
integration('official bounds are metres; hologram mirrors any athlete physique, clothes and accessories',()=>{
  const o={height:2.05,build:'court',presentation:'female',uniform:'crop',hair:'braids',coreHands:true,coreShoes:true,swimCap:true,goggles:true};
  const a=athlete.create(THREE,o),h=rivalHologram.create(THREE,o),ref=official.create(THREE);
  assert.equal(h.measurements.height,a.measurements.height);assert.equal(h.options.uniform,'crop');assert.ok(ref.bounds.height<3);assert.ok(ref.stats.triangles<6000);assert.ok(h.stats.triangles<6000);
  for(const n of jointNames)assert.deepEqual(h.anchors[n].position.toArray(),a.anchors[n].position.toArray());a.dispose();h.dispose();ref.dispose();
});

integration('camera radius includes a racket with the arm fully extended',()=>{
  for(const [build,height] of [['gymnast',.8],['sprinter',1.8],['court',2.2]]){
    const a=athlete.create(THREE,{build,height,racket:true});setRest(a);a.anchors.shoulderR.rotation.z=-Math.PI/2;a.object.updateMatrixWorld(true);a.object.traverse(m=>m.skeleton?.update());
    const v=new THREE.Vector3();let radius=0;a.object.traverse(m=>{if(!m.isSkinnedMesh)return;for(let i=0;i<m.geometry.attributes.position.count;i++){m.getVertexPosition(i,v);radius=Math.max(radius,Math.hypot(v.x,v.z));}});assert.ok(radius<=a.bounds.radius,`${build}: ${radius} > ${a.bounds.radius}`);a.dispose();
  }
});

integration('legacy height scales resolve once, including short female and gymnast builds',()=>{
  for(const build of builds)for(const presentation of ['female','male']){
    const base=athlete.create(THREE,{build,presentation});
    for(const height of [.8,1,1.2]){const a=athlete.create(THREE,{build,presentation,height});assert.ok(Math.abs(a.measurements.height-base.measurements.height*height)<1e-10);assert.equal(a.measurements.height,a.options.height);assert.ok(Math.abs(actualRatios(a).height-a.options.height)<1e-6);a.dispose();}base.dispose();
  }
});

// Clavicle vertices must respond to both chest and arm, without dragging the neck.
integration('shoulder skin distributes arm rotation locally and the neck remains a stable column',()=>{
  for(const build of builds)for(const presentation of ['male','female']){
    const a=athlete.create(THREE,{build,presentation,uniform:'sprint'}),m=a.object.getObjectByName('athlete-surface'),g=m.geometry;
    setRest(a);const ids=g.userData.parts.acromionSurface,neck=g.userData.parts.neckSection;
    const before=new Map(),v=new THREE.Vector3();for(const i of [...ids,...neck]){m.getVertexPosition(i,v);before.set(i,v.clone());}
    a.anchors.shoulderL.rotation.z=1.5;a.object.updateMatrixWorld(true);m.skeleton.update();
    let moved=0;for(const i of ids){m.getVertexPosition(i,v);if(v.distanceTo(before.get(i))>.001)moved++;}
    assert.ok(moved>0);for(const i of neck){m.getVertexPosition(i,v);assert.ok(v.distanceTo(before.get(i))<1e-7);}
    a.dispose();
  }
});
