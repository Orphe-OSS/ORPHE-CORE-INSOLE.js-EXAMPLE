import { jointNames, jointIndex, ROOT, newPose } from './skeleton.js';
import { sampleMotion, smooth, clamp, durations, locomotion, locomotionTargets, gaitMetrics, gaitFootPitch, supportTargets, supportFootPitch, measureRig, motionBuild, motionBuilds, buildAliases, clipEvents } from './motion.js';

const sides=['L','R'],straightAction=/^(jab|straight)/;
const limbJoints=[['hipL','kneeL','footL'],['hipR','kneeR','footR'],['shoulderL','elbowL','handL'],['shoulderR','elbowR','handR']];
const emptyConfig=Object.freeze({});
const noEvents=Object.freeze([]), eulerOrders=Object.freeze(['XYZ','YZX','ZXY','XZY','YXZ','ZYX']);
export function controller(THREE, object, rig, animationNames, onState = () => {}, profile = emptyConfig) {
  const pose=newPose(),from=newPose(),target=newPose(),feet=new Float64Array(6),metrics=new Float64Array(7);
  const rest=measureRig(rig.anchors),hipRest=rig.anchors.hips.position.clone();
  const state={cadence:null,speed:null,jumpHeight:null,autoMove:false,gaitBlend:false,leadLeg:'L',drive:0,scale:1,rig:rest,build:motionBuild(profile.build||rig.profile?.build||rig.measurements?.build||rig.build||object.userData.build)};
  // All hot-path storage is reserved here, including event records and IK scratch vectors.
  const overrides=jointNames.map(()=>new THREE.Quaternion()),active=new Uint8Array(jointNames.length),weights=new Float64Array(jointNames.length),additive=new Uint8Array(jointNames.length);
  const targets=Array.from({length:4},()=>new THREE.Vector3()),hasTarget=new Uint8Array(4);
  const layer=jointNames.map(()=>new THREE.Quaternion()),layerActive=new Uint8Array(jointNames.length),layerWeights=new Float64Array(jointNames.length);
  const euler=new THREE.Euler(),q=new THREE.Quaternion(),blendQ=new THREE.Quaternion(),parentQ=new THREE.Quaternion(),worldQ=new THREE.Quaternion(),identity=new THREE.Quaternion();
  const blockQ=Array.from({length:3},()=>new THREE.Quaternion());
  const fromQ=jointNames.map(()=>new THREE.Quaternion()),baseQ=jointNames.map(()=>new THREE.Quaternion());
  const a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3(),d=new THREE.Vector3(),bend=new THREE.Vector3(),aim=new THREE.Vector3(),restDirection=new THREE.Vector3();
  const move=new THREE.Vector3(),gaze=new THREE.Vector3(),footTarget=new THREE.Vector3(),worldScale=new THREE.Vector3();
  const listeners=new Map(),event={name:'',animation:'',phase:0,cycle:0};
  let hasGaze=false,animation='idle',phase=0,speed=1,timeScale=1,loop=true,fade=0,fadeTime=0,stopped=false,disposed=false;
  let staticName=null,staticAmount=0,returnToLoop=true,pendingReturn=false,firstFrame=true,revision=0;
  let previousLoop='idle',previousPhase=0,previousSpeed=1;
  const status={animation,phase,effectiveSpeed:0,cadence:0,strideLength:0,stepLength:0,stance:0,finished:false,completed:null,timeScale:1,build:state.build,legLength:rest.legLength};

  function solveLimb(side,isArm,worldTarget) {
    const names=limbJoints[(side==='L'?0:1)+(isArm?2:0)],upper=rig.anchors[names[0]],lower=rig.anchors[names[1]],end=rig.anchors[names[2]];
    object.updateWorldMatrix(true,true);upper.getWorldPosition(a);lower.getWorldPosition(b);end.getWorldPosition(c);
    const l1=a.distanceTo(b),l2=b.distanceTo(c);if(l1<1e-6||l2<1e-6)return;
    d.copy(worldTarget).sub(a);const distance=clamp(d.length(),Math.abs(l1-l2)+.0001,l1+l2-.0001);
    if(d.lengthSq()<1e-12)d.set(0,-1,0);else d.normalize();
    object.getWorldQuaternion(worldQ);
    // Knees point forward; elbows use an outward/downward pole, never an arbitrary reversed hinge.
    bend.set(isArm?(side==='L'?1:-1)*.7:0,isArm?-.6:0,isArm?-.65:1).applyQuaternion(worldQ);
    bend.addScaledVector(d,-bend.dot(d));
    if(bend.lengthSq()<1e-8){bend.set(0,1,0);bend.addScaledVector(d,-bend.dot(d));if(bend.lengthSq()<1e-8)bend.set(1,0,0);}
    bend.normalize();
    const along=(l1*l1+distance*distance-l2*l2)/(2*distance),height=Math.sqrt(Math.max(0,l1*l1-along*along));
    b.copy(a).addScaledVector(d,along).addScaledVector(bend,height);c.copy(a).addScaledVector(d,distance);
    upper.parent.getWorldQuaternion(parentQ).invert();aim.copy(b).sub(a).normalize().applyQuaternion(parentQ);restDirection.copy(lower.position).normalize();
    upper.quaternion.setFromUnitVectors(restDirection,aim);upper.updateWorldMatrix(false,true);
    upper.getWorldQuaternion(parentQ).invert();aim.copy(c).sub(b).normalize().applyQuaternion(parentQ);restDirection.copy(end.position).normalize();
    lower.quaternion.setFromUnitVectors(restDirection,aim);lower.updateWorldMatrix(false,true);
  }
  function apply() {
    for(let i=0;i<jointNames.length;i++){euler.set(pose[i*3],pose[i*3+1],pose[i*3+2]);rig.bones[i].quaternion.setFromEuler(euler);}
    rig.anchors.hips.position.set(hipRest.x+pose[ROOT],hipRest.y+pose[ROOT+1],hipRest.z+pose[ROOT+2]);
    const name=staticName||animation,mix=fade>0&&!staticName?smooth(fadeTime/fade):1;
    const at=staticName?staticAmount:phase,moving=!!locomotion[name],support=moving?3:supportTargets(feet,name,state,at);
    if(support){
      if(moving)locomotionTargets(feet,name,staticName?staticAmount:phase,state);object.updateWorldMatrix(true,true);
      for(let s=0;s<2;s++){
        const names=limbJoints[s];
        if((support&(1<<s))&&!active[jointIndex[names[0]]]&&!active[jointIndex[names[1]]]&&!hasTarget[s+2]){
          footTarget.set(rig.anchors[names[0]].position.x+feet[s*3]-(s?-rest.hipX:rest.hipX),feet[s*3+1],feet[s*3+2]);
          footTarget.applyMatrix4(object.matrixWorld);solveLimb(sides[s],false,footTarget);
          rig.anchors[names[2]].parent.getWorldQuaternion(parentQ).invert();object.getWorldQuaternion(worldQ);
          rig.anchors[names[2]].quaternion.multiplyQuaternions(parentQ,worldQ);
          if(moving)gaitMetrics(metrics,name,state);
          euler.set(moving?gaitFootPitch(name,at+s*.5,metrics[2]):supportFootPitch(name,sides[s],at),0,0);q.setFromEuler(euler);rig.anchors[names[2]].quaternion.multiply(q);
        }
      }
    }
    if(name==='crouchStart'&&at<.78){
      for(let s=0;s<2;s++){
        const names=limbJoints[s+2];
        if(active[jointIndex[names[0]]]||active[jointIndex[names[1]]]||hasTarget[s])continue;
        for(let j=0;j<3;j++)blockQ[j].copy(rig.anchors[names[j]].quaternion);
        object.updateWorldMatrix(true,true);rig.anchors[names[0]].getWorldPosition(footTarget);object.worldToLocal(footTarget);
        footTarget.y=rest.lowerArm*.07;footTarget.z+=rest.legLength*.035;
        footTarget.applyMatrix4(object.matrixWorld);solveLimb(sides[s],true,footTarget);
        rig.anchors[names[2]].parent.getWorldQuaternion(parentQ).invert();object.getWorldQuaternion(worldQ);
        rig.anchors[names[2]].quaternion.multiplyQuaternions(parentQ,worldQ);
        euler.set(-Math.PI/2,0,0);q.setFromEuler(euler);rig.anchors[names[2]].quaternion.multiply(q);
        const release=smooth((at-.64)/.14);
        for(let j=0;j<3;j++)rig.anchors[names[j]].quaternion.slerp(blockQ[j],release);
      }
    }
    if(straightAction.test(name)){
      const side=name.endsWith('L')?0:1,names=limbJoints[side+2],sign=side?-1:1;
      if(!active[jointIndex[names[0]]]&&!active[jointIndex[names[1]]]&&!hasTarget[side]){
        const hit=smooth((at-.16)/.16)*(1-smooth((at-.35)/.37));
        if(hit>0){
          for(let j=0;j<3;j++)blockQ[j].copy(rig.anchors[names[j]].quaternion);
          object.updateWorldMatrix(true,true);rig.anchors[names[0]].getWorldPosition(footTarget);object.worldToLocal(footTarget);
          const x=sign*rest.shoulderX*.3,y=rest.hipHeight+rest.shoulderY+rest.neck*.55;
          const reach=(rest.upperArm+rest.lowerArm)*.985,dx=x-footTarget.x,dy=y-footTarget.y;
          footTarget.set(x,y,footTarget.z+Math.sqrt(Math.max(.01,reach*reach-dx*dx-dy*dy)));
          footTarget.applyMatrix4(object.matrixWorld);solveLimb(sides[side],true,footTarget);
          rig.anchors[names[2]].parent.getWorldQuaternion(parentQ).invert();object.getWorldQuaternion(worldQ);
          rig.anchors[names[2]].quaternion.multiplyQuaternions(parentQ,worldQ);
          euler.set(-Math.PI/2,0,0);q.setFromEuler(euler);rig.anchors[names[2]].quaternion.multiply(q);
          // Aim at the opponent while the shoulder rotates through; sensor arms still win.
          for(let j=0;j<3;j++)rig.anchors[names[j]].quaternion.slerp(blockQ[j],1-hit);
        }
      }
    }
    if(name==='swingForehand'||name==='swingBackhand'){
      const names=limbJoints[3],sign=name==='swingForehand'?-1:1;
      if(!active[jointIndex.shoulderR]&&!active[jointIndex.elbowR]&&!hasTarget[1]){
        const hit=smooth((at-.27)/.19)*(1-smooth((at-.55)/.30));
        if(hit>0){
          for(let j=0;j<3;j++)blockQ[j].copy(rig.anchors[names[j]].quaternion);
          footTarget.set(sign*rest.shoulderX*.70,rest.hipHeight+rest.shoulderY-rest.legLength*.13,rest.legLength*.48);
          footTarget.applyMatrix4(object.matrixWorld);solveLimb('R',true,footTarget);
          rig.anchors.handR.parent.getWorldQuaternion(parentQ).invert();object.getWorldQuaternion(worldQ);
          rig.anchors.handR.quaternion.multiplyQuaternions(parentQ,worldQ);
          euler.set(0,0,sign*1.1);q.setFromEuler(euler);rig.anchors.handR.quaternion.multiply(q);
          for(let j=0;j<3;j++)rig.anchors[names[j]].quaternion.slerp(blockQ[j],1-hit);
        }
      }
    }
    // Blend actual rotations after procedural IK: a fade cannot jump at the first frame.
    if(mix<1)for(let i=0;i<jointNames.length;i++){blendQ.copy(fromQ[i]).slerp(rig.bones[i].quaternion,mix);rig.bones[i].quaternion.copy(blendQ);}
    for(let i=0;i<jointNames.length;i++){
      baseQ[i].copy(rig.bones[i].quaternion);
      if(layerActive[i]){blendQ.copy(identity).slerp(layer[i],layerWeights[i]);rig.bones[i].quaternion.multiply(blendQ);}
      if(active[i]){
        if(additive[i]){blendQ.copy(identity).slerp(overrides[i],weights[i]);rig.bones[i].quaternion.multiply(blendQ);}
        else rig.bones[i].quaternion.slerp(overrides[i],weights[i]);
      }
    }
    for(let i=0;i<4;i++)if(hasTarget[i])solveLimb(sides[i%2],i<2,targets[i]);
    if(hasGaze&&!active[jointIndex.head]){
      object.updateWorldMatrix(true,true);rig.anchors.head.getWorldPosition(a);rig.anchors.head.parent.getWorldQuaternion(parentQ).invert();
      d.copy(gaze).sub(a);if(d.lengthSq()>1e-10){d.normalize().applyQuaternion(parentQ);euler.set(clamp(-Math.asin(clamp(d.y,-1,1)),-.65,.65),clamp(Math.atan2(d.x,d.z),-.9,.9),0);rig.anchors.head.quaternion.setFromEuler(euler);}
    }
    object.updateMatrixWorld(true);rig.skeleton.update();
  }
  function emit(name,at,turn=0) {
    event.name=name;event.animation=animation;event.phase=at;event.cycle=turn;
    const specific=listeners.get(name),all=listeners.get('*');
    if(specific)for(let i=0,n=specific.length;i<n;i++)if(specific[i])specific[i](event);
    if(all)for(let i=0,n=all.length;i<n;i++)if(all[i])all[i](event);
  }
  function eventsBetween(start,end) {
    const entries=clipEvents[animation]||noEvents,version=revision;
    // Cap catch-up after a suspended tab; games do not need minutes of stale footsteps.
    const first=Math.max(Math.floor(start),Math.floor(end)-8),last=Math.floor(end);
    for(let turn=first;turn<=last;turn++)for(let i=0;i<entries.length;i++){
      const entry=entries[i],at=turn+entry.phase;
      if(at>start&&at<=end&&(loop||turn===0)){emit(entry.name,entry.phase,turn);if(version!==revision)return;}
    }
  }
  function capture() {
    from.set(pose);
    for(let i=0;i<rig.bones.length;i++)fromQ[i].copy(baseQ[i]);
  }
  function update(dt=0) {
    if(disposed)return;dt=Number.isFinite(dt)?Math.max(0,dt):0;
    if(pendingReturn&&!staticName){
      capture();animation=previousLoop;phase=previousPhase;speed=previousSpeed;loop=true;stopped=false;pendingReturn=false;fade=.18;fadeTime=0;firstFrame=false;revision++;
    }
    object.getWorldScale(worldScale);state.scale=Math.abs(worldScale.y)||1;
    const settings=locomotion[animation];if(settings)gaitMetrics(metrics,animation,state);
    const cadence=settings?metrics[0]:0,rate=settings?cadence/120:1/(durations[animation]||2),scaledDt=dt*timeScale;
    const old=phase,advance=!stopped&&!staticName?scaledDt*rate*speed:0,unwrapped=phase+advance;
    if(!staticName){phase=loop?unwrapped%1:Math.min(1,unwrapped);if(!loop&&unwrapped>=1)stopped=true;}
    sampleMotion(target,staticName||animation,staticName?staticAmount:phase,state);
    fadeTime+=scaledDt;
    const blend=fade>0&&!staticName?smooth(fadeTime/fade):1;
    pose.set(target);for(let i=ROOT;i<pose.length;i++)pose[i]=from[i]+(target[i]-from[i])*blend;
    status.animation=staticName||animation;status.phase=staticName?staticAmount:phase;status.finished=stopped;status.timeScale=timeScale;
    status.cadence=staticName||stopped?0:cadence*speed*timeScale;
    status.effectiveSpeed=settings&&!staticName&&!stopped?metrics[1]*state.scale*speed*timeScale:0;
    status.strideLength=settings?metrics[5]*state.scale:0;status.stepLength=status.strideLength/2;status.stance=settings?metrics[2]:0;
    if(state.autoMove&&settings&&!staticName&&!stopped){
      const lateral=animation==='sidestepL'?1:animation==='sidestepR'?-1:0;
      // Position is parent-local. Parent scale is accounted for by the inverse world matrix.
      move.set(lateral*status.effectiveSpeed*dt,0,lateral?0:status.effectiveSpeed*dt);object.getWorldQuaternion(worldQ);move.applyQuaternion(worldQ);
      if(object.parent){object.getWorldPosition(a);b.copy(a).add(move);object.parent.worldToLocal(a);object.parent.worldToLocal(b);move.copy(b).sub(a);}
      object.position.add(move);
    }
    apply();
    if(advance>0){
      const version=revision;eventsBetween(firstFrame?-1e-12:old,loop?unwrapped:Math.min(1,unwrapped));firstFrame=false;
      if(version===revision&&stopped){status.completed=animation;pendingReturn=returnToLoop;emit('finished',1);}
    }
  }
  function play(name,config=emptyConfig) {
    if(disposed||!animationNames.includes(name))return false;
    capture();const nextLoop=config.loop??true,keep=!!locomotion[name]&&!!locomotion[animation];
    if(loop&&!staticName){previousLoop=animation;previousPhase=phase;previousSpeed=speed;}
    if(!keep||config.restart)phase=0;
    animation=name;speed=clamp(config.speed??1,0,4);loop=nextLoop;fade=clamp(config.fade??.2,0,5);fadeTime=0;stopped=false;staticName=null;pendingReturn=false;firstFrame=true;
    returnToLoop=config.returnToLoop??true;status.completed=null;revision++;update(0);return true;
  }
  function quaternion(value,out) {
    if(!value||!Number.isFinite(value.x)||!Number.isFinite(value.y)||!Number.isFinite(value.z))return false;
    if(value.w!==undefined){if(!Number.isFinite(value.w)||Math.hypot(value.x,value.y,value.z,value.w)<1e-8)return false;out.set(value.x,value.y,value.z,value.w).normalize();}
    else {euler.set(value.x,value.y,value.z,eulerOrders.includes(value.order)?value.order:'XYZ');out.setFromEuler(euler);}
    return true;
  }
  function setJoint(name,value,config=emptyConfig) {
    const index=jointIndex[name];if(index===undefined||disposed)return false;
    if(value==null){active[index]=0;apply();return true;}
    if(!quaternion(value,q))return false;overrides[index].copy(q);active[index]=1;weights[index]=clamp(config.weight??1,0,1);additive[index]=config.additive?1:0;apply();return true;
  }
  function setTarget(side,isArm,value) {
    if(disposed||(side!=='L'&&side!=='R'))return false;const i=(side==='L'?0:1)+(isArm?0:2);
    if(value==null){hasTarget[i]=0;apply();return true;}
    if(!Number.isFinite(value.x)||!Number.isFinite(value.y)||!Number.isFinite(value.z))return false;
    targets[i].copy(value);hasTarget[i]=1;apply();return true;
  }
  update(0);
  return {
    update,play,animations:[...animationNames],status,setJoint,
    setFootPose(side,value,config){return(side==='L'||side==='R')&&setJoint(side==='L'?'footL':'footR',value,config);},
    setHandTarget(side,value){return setTarget(side,true,value);},setFootTarget(side,value){return setTarget(side,false,value);},
    setAdditive(name,value,weight=1){const i=jointIndex[name];if(i===undefined||disposed)return false;if(value==null){layerActive[i]=0;apply();return true;}if(!quaternion(value,q))return false;layer[i].copy(q);layerActive[i]=1;layerWeights[i]=clamp(weight,0,1);apply();return true;},
    lookAt(value){if(disposed)return false;if(value==null){hasGaze=false;apply();return true;}if(!Number.isFinite(value.x)||!Number.isFinite(value.y)||!Number.isFinite(value.z))return false;gaze.copy(value);hasGaze=true;apply();return true;},
    pose(name,amount=0){if(disposed||!animationNames.includes(name))return false;staticName=name;staticAmount=clamp(amount,0,1);pendingReturn=false;update(0);return true;},
    on(name,handler){if(disposed||typeof handler!=='function')return()=>{};let set=listeners.get(name);if(!set){set=[];listeners.set(name,set);}const index=set.length;set.push(handler);return()=>{set[index]=null;};},
    setState(name,value){
      if(disposed)return false;
      if(name==='cadence'||name==='speed'){state[name]=value==null?null:clamp(Number(value),0,name==='cadence'?300:12);return true;}
      if(name==='jumpHeight'){state.jumpHeight=value==null?null:clamp(Number(value),.05,1.4);return true;}
      if(name==='drive'){state.drive=clamp(Number(value),0,1);return true;}
      if(name==='build'){if(!motionBuilds.includes(value)&&!Object.prototype.hasOwnProperty.call(buildAliases,value))return false;state.build=motionBuild(value);status.build=state.build;return true;}
      if(name==='timeScale'){timeScale=clamp(Number(value),0,4);return true;}
      if(name==='autoMove'||name==='rootMotion'){state.autoMove=!!value;return true;}
      if(name==='gaitBlend'){state.gaitBlend=!!value;return true;}
      if(name==='leadLeg'){if(value!=='L'&&value!=='R')return false;state.leadLeg=value;return true;}
      return onState(name,value);
    },
    stop(){disposed=true;active.fill(0);hasTarget.fill(0);layerActive.fill(0);listeners.clear();},
  };
}
