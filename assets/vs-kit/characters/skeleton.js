// Right-handed, metres, +Z forward; L is the athlete's own left (+X).
// These are authored design proportions from the brief, not biometric measurements.
export const builds = Object.freeze(['sprinter','distance','jumper','thrower','swimmer','gymnast','fighter','court']);
export const buildAliases = Object.freeze({ slim:'distance', standard:'sprinter', power:'thrower' });
// height M/F, shoulder M/F, waist M/F, hip M/F, leg, thigh share, arm, forearm, girth, depth
const shapes = {
  sprinter: [[1.80,1.70],[.258,.240],[.156,.151],[.184,.199],.530,.501,.177,.149,1.08,1.04],
  distance: [[1.76,1.63],[.235,.220],[.140,.138],[.171,.184],.535,.485,.173,.148,.76,.84],
  jumper:   [[1.94,1.83],[.246,.230],[.146,.142],[.179,.193],.540,.490,.181,.151,.86,.90],
  thrower:  [[1.96,1.83],[.285,.264],[.184,.178],[.207,.218],.520,.505,.177,.149,1.31,1.29],
  swimmer:  [[1.91,1.78],[.278,.255],[.151,.146],[.170,.183],.515,.495,.186,.157,.98,1.03],
  gymnast:  [[1.64,1.54],[.263,.243],[.158,.150],[.181,.195],.505,.510,.168,.143,1.13,1.00],
  fighter:  [[1.80,1.68],[.253,.235],[.149,.144],[.175,.189],.530,.500,.179,.153,.94,.94],
  court:    [[2.03,1.91],[.251,.234],[.150,.145],[.177,.192],.540,.490,.186,.155,.91,.92],
};
export function proportions(options = {}) {
  const build=buildAliases[options.build]|| (builds.includes(options.build)?options.build:'sprinter');
  const female=options.presentation==='female', f=female?1:0, v=shapes[build];
  let height=Number(options.height), legacyScale=height>=.8&&height<=1.2;
  if(!Number.isFinite(height)||height===0)height=v[0][f];
  else if(legacyScale)height*=v[0][f];
  else height=Math.max(1.45,Math.min(2.2,height));
  const H=height, muscle=Math.max(0,Math.min(1,Number.isFinite(options.muscle)?options.muscle:.65));
  const hipHeight=v[4]*H, sole=.04*H, legLength=hipHeight-sole;
  return Object.freeze({build,presentation:female?'female':'male',height:H,muscle,legacyScale,
    shoulderWidth:v[1][f]*H,waistWidth:v[2][f]*H,hipWidth:v[3][f]*H,
    hipX:(v[3][f]*.29)*H,hipHeight,sole,thigh:legLength*v[5],shin:legLength*(1-v[5]),
    upperArm:v[6]*H,forearm:v[7]*H,hand:(build==='gymnast'?.102:.105)*H,
    headHeight:(build==='gymnast'?1/7.5:.127)*H,shoulderY:(build==='swimmer'?.823:.815)*H,
    girth:v[8]*(female?.93:1)*(.91+.14*muscle),depth:v[9]*(female?.94:1),
    footLength:.15*H,neckRadius:({distance:.031,jumper:.032,thrower:.038,swimmer:.033,gymnast:.035,fighter:.036,court:.032}[build]||.033)*H,
    trapSlope:({distance:13,jumper:18,thrower:24,swimmer:17,gymnast:22,fighter:24,court:18}[build]||20),
  });
}
function describe(p) {
  const H=p.height, spineY=.61*H, chestY=.747*H, neckY=.839*H, headY=H-p.headHeight;
  return [
    ['hips',null,0,p.hipHeight,0],['spine','hips',0,spineY-p.hipHeight,0],
    ['chest','spine',0,chestY-spineY,0],['neck','chest',0,neckY-chestY,-.006*H],
    ['head','neck',0,headY-neckY,.006*H],
    ...['L','R'].flatMap(s=>{const sign=s==='L'?1:-1;return [
      ['shoulder'+s,'chest',sign*p.shoulderWidth/2,p.shoulderY-chestY,-.008*H],
      ['elbow'+s,'shoulder'+s,0,-p.upperArm,0],['hand'+s,'elbow'+s,0,-p.forearm,0]];}),
    ...['L','R'].flatMap(s=>{const sign=s==='L'?1:-1;return [
      ['hip'+s,'hips',sign*p.hipX,0,0],['knee'+s,'hip'+s,0,-p.thigh,0],['foot'+s,'knee'+s,0,-p.shin,0]];}),
  ].map(([name,parent,x,y,z])=>Object.freeze({name,parent,position:Object.freeze([x,y,z])}));
}
export const skeleton=Object.freeze(describe(proportions()));
const defaultProportions=proportions();
export const measurements=Object.freeze(Object.fromEntries(['upperArm','forearm','thigh','shin','sole','headHeight'].map(k=>[k,defaultProportions[k]])));
export const jointNames=Object.freeze(skeleton.map(j=>j.name));
export const jointIndex=Object.freeze(Object.fromEntries(jointNames.map((n,i)=>[n,i])));
export const POSE_SIZE=jointNames.length*3+3, ROOT=jointNames.length*3;
export function newPose(){return new Float64Array(POSE_SIZE);}
function instantiate(THREE,description,width=1){
  const anchors={},bones=[];
  for(const joint of description){const bone=new THREE.Bone();bone.name=joint.name;bone.position.set(joint.position[0]*width,joint.position[1],joint.position[2]);anchors[joint.name]=bone;bones.push(bone);if(joint.parent)anchors[joint.parent].add(bone);}
  anchors.hips.updateMatrixWorld(true);return {anchors,bones,skeleton:new THREE.Skeleton(bones)};
}
export function createSkeleton(THREE, options={}, resolved=null){
  // Reuse resolved dimensions so a legacy height multiplier is interpreted only once.
  const p=resolved||proportions(typeof options==='number'?{}:options),rig=instantiate(THREE,describe(p),typeof options==='number'?options:1);rig.measurements=p;return rig;
}
// Toy/supporting characters retain their authored dimensions without changing their art.
const legacy = [
  ['hips',null,0,.90,0],['spine','hips',0,.13,0],['chest','spine',0,.22,0],['neck','chest',0,.16,0],['head','neck',0,.04,0],
  ...['L','R'].flatMap(s=>[['shoulder'+s,'chest',(s==='L'?1:-1)*.22,.105,0],['elbow'+s,'shoulder'+s,0,-.275,0],['hand'+s,'elbow'+s,0,-.255,0]]),
  ...['L','R'].flatMap(s=>[['hip'+s,'hips',(s==='L'?1:-1)*.095,0,0],['knee'+s,'hip'+s,0,-.405,0],['foot'+s,'knee'+s,0,-.405,0]]),
].map(([name,parent,x,y,z])=>({name,parent,position:[x,y,z]}));
export const legacyMeasurements=Object.freeze({upperArm:.275,forearm:.255,thigh:.405,shin:.405,sole:.09,headHeight:.30});
export function createLegacySkeleton(THREE,width=1){return instantiate(THREE,legacy,width);}
