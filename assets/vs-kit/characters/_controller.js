import { jointNames, ROOT, newPose } from './skeleton.js';
import { sampleMotion, smooth, clamp, durations, locomotion, locomotionTargets } from './motion.js';

export function controller(THREE, object, rig, animationNames, onState = () => {}) {
  const pose = newPose(), from = newPose(), target = newPose();
  const state = { cadence: null, speed: null, jumpHeight: .45, autoMove: false };
  const overrides = new Array(jointNames.length).fill(null), targets = new Array(4).fill(null);
  const limbJoints = [ ['hipL','kneeL','footL'], ['hipR','kneeR','footR'] ];
  const armJoints = [ ['shoulderL','elbowL','handL'], ['shoulderR','elbowR','handR'] ];
  const fromFeet = new Float64Array(6);
  const euler = new THREE.Euler(), q = new THREE.Quaternion(), fadeQ = new THREE.Quaternion(), parentQ = new THREE.Quaternion(), worldQ = new THREE.Quaternion();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), d = new THREE.Vector3(), bend = new THREE.Vector3(), aim = new THREE.Vector3(), down = new THREE.Vector3(0, -1, 0);
  const move = new THREE.Vector3(), gaze = new THREE.Vector3(), footTarget = new THREE.Vector3(); const feet = new Float64Array(6); const sides = ['L', 'R']; let hasGaze = false;
  let animation = 'idle', phase = 0, speed = 1, loop = true, fade = 0, fadeTime = 0, stopped = false, disposed = false;
  let staticName = null, staticAmount = 0;
  const status = { animation, phase, effectiveSpeed: 0, cadence: 0, finished: false };
  function solveLimb(side, isArm, worldTarget) {
    const names = (isArm ? armJoints : limbJoints)[side === 'L' ? 0 : 1];
    const upper = rig.anchors[names[0]], lower = rig.anchors[names[1]], end = rig.anchors[names[2]];
    object.updateMatrixWorld(true); upper.getWorldPosition(a); lower.getWorldPosition(b); end.getWorldPosition(c);
    const l1 = a.distanceTo(b), l2 = b.distanceTo(c);
    if (l1 < 1e-6 || l2 < 1e-6) return;
    d.copy(worldTarget).sub(a); const length = clamp(d.length(), Math.abs(l1 - l2) + .0001, l1 + l2 - .0001); d.normalize();
    if (d.lengthSq() < .1) d.set(0, -1, 0);
    object.getWorldQuaternion(worldQ);
    bend.set(isArm ? (side === 'L' ? 1 : -1) * .6 : 0, isArm ? -.5 : 0, isArm ? -.8 : 1).applyQuaternion(worldQ);
    bend.addScaledVector(d, -bend.dot(d)); if (bend.lengthSq() < .0001) bend.set(1, 0, 0).addScaledVector(d, -d.x); bend.normalize();
    const along = (l1 * l1 + length * length - l2 * l2) / (2 * length), height = Math.sqrt(Math.max(0, l1 * l1 - along * along));
    b.copy(a).addScaledVector(d, along).addScaledVector(bend, height);
    c.copy(a).addScaledVector(d, length);
    upper.parent.getWorldQuaternion(parentQ).invert(); aim.copy(b).sub(a).normalize().applyQuaternion(parentQ);
    upper.quaternion.setFromUnitVectors(down, aim); upper.updateWorldMatrix(false, true);
    upper.getWorldQuaternion(parentQ).invert(); aim.copy(c).sub(b).normalize().applyQuaternion(parentQ);
    lower.quaternion.setFromUnitVectors(down, aim); lower.updateWorldMatrix(false, true);
  }
  function apply() {
    for (let i = 0; i < jointNames.length; i++) { euler.set(pose[i * 3], pose[i * 3 + 1], pose[i * 3 + 2]); rig.bones[i].quaternion.setFromEuler(euler); }
    rig.anchors.hips.position.set(pose[ROOT], .90 + pose[ROOT + 1], pose[ROOT + 2]);
    const activeName = staticName || animation;
    if (locomotion[activeName]) {
      locomotionTargets(feet, activeName, staticName ? staticAmount : phase, state);
      object.updateMatrixWorld(true);
      for (let s = 0; s < 2; s++) {
        const side = sides[s];
        const names = limbJoints[s];
        if (!overrides[jointNames.indexOf(names[0])] && !overrides[jointNames.indexOf(names[1])] && !targets[s+2]) {
          footTarget.set(rig.anchors[names[0]].position.x + feet[s*3] - (s ? -.095 : .095), feet[s*3+1], feet[s*3+2]);
          if (fadeTime < fade && !staticName) { const mix = smooth(fadeTime / fade); footTarget.set(fromFeet[s*3] + (footTarget.x-fromFeet[s*3])*mix, fromFeet[s*3+1] + (footTarget.y-fromFeet[s*3+1])*mix, fromFeet[s*3+2] + (footTarget.z-fromFeet[s*3+2])*mix); }
          footTarget.applyMatrix4(object.matrixWorld);
          solveLimb(side, false, footTarget);
          rig.anchors[names[2]].parent.getWorldQuaternion(parentQ).invert(); object.getWorldQuaternion(worldQ);
          rig.anchors[names[2]].quaternion.multiplyQuaternions(parentQ, worldQ);
          if (fadeTime < fade && !staticName) {
            const mix = smooth(fadeTime / fade);
            for (let j = 0; j < 3; j++) {
              const index = jointNames.indexOf(names[j]) * 3, bone = rig.anchors[names[j]];
              euler.set(from[index], from[index+1], from[index+2]); fadeQ.setFromEuler(euler).slerp(bone.quaternion, mix); bone.quaternion.copy(fadeQ);
            }
          }
        }
      }
    }
    for (let i = 0; i < overrides.length; i++) if (overrides[i]) rig.bones[i].quaternion.copy(overrides[i]);
    for (let i = 0; i < 4; i++) if (targets[i]) solveLimb(sides[i%2], i<2, targets[i]);
    if (hasGaze && !overrides[4]) {
      object.updateMatrixWorld(true); rig.anchors.head.getWorldPosition(a); rig.anchors.head.parent.getWorldQuaternion(parentQ).invert();
      d.copy(gaze).sub(a).normalize().applyQuaternion(parentQ);
      euler.set(clamp(-Math.asin(clamp(d.y, -1, 1)), -.65, .65), clamp(Math.atan2(d.x, d.z), -.9, .9), 0); rig.anchors.head.quaternion.setFromEuler(euler);
    }
    object.updateMatrixWorld(true); rig.skeleton.update();
  }
  function update(dt = 0) {
    if (disposed) return;
    dt = Number.isFinite(dt) ? Math.max(0, dt) : 0;
    state.scale = Math.abs(object.scale.y) || 1;
    const settings = locomotion[animation];
    const cadence = state.cadence ?? settings?.[0] ?? 0;
    let rate = settings ? cadence / 120 : 1 / (durations[animation] || 2);
    if (!stopped && !staticName) phase += dt * rate * speed;
    if (loop) phase %= 1; else if (phase >= 1) { phase = 1; stopped = true; }
    sampleMotion(target, staticName || animation, staticName ? staticAmount : phase, state);
    if (fadeTime < fade && !staticName) { fadeTime += dt; const mix = smooth(fadeTime / fade); for (let i = 0; i < pose.length; i++) pose[i] = from[i] + (target[i] - from[i]) * mix; }
    else pose.set(target);
    status.animation = staticName || animation; status.phase = staticName ? staticAmount : phase; status.finished = stopped; status.cadence = cadence * speed;
    status.effectiveSpeed = settings && cadence > 0 ? Math.min(state.speed ?? settings[1], (animation.startsWith('sidestep') ? .32 : 1.05) * state.scale / (120 / cadence * settings[2])) * speed : 0;
    if (state.autoMove && settings && !staticName && !stopped) {
      const lateral = animation === 'sidestepL' ? 1 : animation === 'sidestepR' ? -1 : 0;
      move.set(lateral * status.effectiveSpeed * dt, 0, lateral ? 0 : status.effectiveSpeed * dt).applyQuaternion(object.quaternion); object.position.add(move);
    }
    apply();
  }
  function play(name, config = {}) {
    if (!animationNames.includes(name)) return false;
    object.updateMatrixWorld(true);
    for (let s=0;s<2;s++) { rig.anchors[limbJoints[s][2]].getWorldPosition(footTarget); object.worldToLocal(footTarget); footTarget.toArray(fromFeet,s*3); }
    from.set(pose);
    for (let i=0;i<rig.bones.length;i++) { const r=rig.bones[i].rotation; from[i*3]=r.x; from[i*3+1]=r.y; from[i*3+2]=r.z; }
    const keepPhase = !!locomotion[name] && !!locomotion[animation];
    animation = name; if (!keepPhase || config.restart) phase = 0;
    speed = clamp(config.speed ?? 1, 0, 4); loop = config.loop ?? true; fade = clamp(config.fade ?? .2, 0, 5); fadeTime = 0; stopped = false; staticName = null;
    update(0); return true;
  }
  function setJoint(name, value) {
    const index=jointNames.indexOf(name); if(index<0)return false;
    if (value == null) { overrides[index]=null; return true; }
    if (!Number.isFinite(value.x) || !Number.isFinite(value.y) || !Number.isFinite(value.z) || (value.w !== undefined && (!Number.isFinite(value.w) || Math.hypot(value.x, value.y, value.z, value.w) < 1e-8))) return false;
    if (value.w !== undefined) q.set(value.x, value.y, value.z, value.w).normalize(); else { euler.set(value.x, value.y, value.z, value.order || 'XYZ'); q.setFromEuler(euler); }
    if (!overrides[index]) overrides[index]=new THREE.Quaternion(); overrides[index].copy(q); apply(); return true;
  }
  function setTarget(side, isArm, value) {
    if (side !== 'L' && side !== 'R') return false; const key = (side === 'L' ? 0 : 1) + (isArm ? 0 : 2);
    if (value == null) { targets[key]=null; return true; }
    if (!Number.isFinite(value.x) || !Number.isFinite(value.y) || !Number.isFinite(value.z)) return false;
    if (!targets[key]) targets[key]=new THREE.Vector3(); targets[key].copy(value); apply(); return true;
  }
  update(0);
  return {
    update, play, animations: [...animationNames], status, setJoint,
    setFootPose(side, value) { return (side === 'L' || side === 'R') && setJoint(side === 'L' ? 'footL' : 'footR', value); },
    setHandTarget(side, value) { return setTarget(side, true, value); },
    setFootTarget(side, value) { return setTarget(side, false, value); },
    lookAt(value) { if (!value) { hasGaze = false; return true; } if (!Number.isFinite(value.x) || !Number.isFinite(value.y) || !Number.isFinite(value.z)) return false; gaze.copy(value); hasGaze = true; apply(); return true; },
    pose(name, amount = 0) { if (!animationNames.includes(name)) return false; staticName = name; staticAmount = clamp(amount, 0, 1); update(0); return true; },
    setState(name, value) {
      if (name === 'cadence' || name === 'speed') { state[name] = value == null ? null : clamp(Number(value), 0, name === 'cadence' ? 300 : 12); return true; }
      if (name === 'jumpHeight') { state.jumpHeight = clamp(Number(value), .05, 1.4); return true; }
      if (name === 'autoMove') { state.autoMove = !!value; return true; }
      return onState(name, value);
    },
    stop() { disposed = true; overrides.fill(null); targets.fill(null); },
  };
}
