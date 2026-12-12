// A shared, right-handed rig. +Z is forward; L is the character's own left (+X).
export const skeleton = Object.freeze([
  ['hips', null, 0, .90, 0], ['spine', 'hips', 0, .13, 0],
  ['chest', 'spine', 0, .22, 0], ['neck', 'chest', 0, .16, 0],
  ['head', 'neck', 0, .04, 0],
  ['shoulderL', 'chest', .22, .105, 0], ['elbowL', 'shoulderL', 0, -.275, 0], ['handL', 'elbowL', 0, -.255, 0],
  ['shoulderR', 'chest', -.22, .105, 0], ['elbowR', 'shoulderR', 0, -.275, 0], ['handR', 'elbowR', 0, -.255, 0],
  ['hipL', 'hips', .095, 0, 0], ['kneeL', 'hipL', 0, -.405, 0], ['footL', 'kneeL', 0, -.405, 0],
  ['hipR', 'hips', -.095, 0, 0], ['kneeR', 'hipR', 0, -.405, 0], ['footR', 'kneeR', 0, -.405, 0],
].map(([name, parent, x, y, z]) => Object.freeze({ name, parent, position: Object.freeze([x, y, z]) })));
// Model measurements are exported here so motion never needs a second set of limb lengths.
const lengthOf = name => Math.abs(skeleton.find(j => j.name === name).position[1]);
export const measurements = Object.freeze({ upperArm: lengthOf('elbowL'), forearm: lengthOf('handL'), thigh: lengthOf('kneeL'), shin: lengthOf('footL'), sole: .09, headHeight: .30 });
export const jointNames = Object.freeze(skeleton.map(j => j.name));
export const jointIndex = Object.freeze(Object.fromEntries(jointNames.map((name, i) => [name, i])));
export const POSE_SIZE = jointNames.length * 3 + 3;
export const ROOT = jointNames.length * 3;
export function newPose() { return new Float64Array(POSE_SIZE); }
export function createSkeleton(THREE, width = 1) {
  const anchors = {}, bones = [];
  for (const joint of skeleton) {
    const bone = new THREE.Bone(); bone.name = joint.name;
    bone.position.set(joint.position[0] * width, joint.position[1], joint.position[2]);
    anchors[joint.name] = bone; bones.push(bone);
    if (joint.parent) anchors[joint.parent].add(bone);
  }
  anchors.hips.updateMatrixWorld(true);
  return { anchors, bones, skeleton: new THREE.Skeleton(bones) };
}
