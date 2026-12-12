import { createSkeleton } from './skeleton.js';
import { controller } from './_controller.js';
import { label, option, optionsFor, MeshBuilder, meshFrom, measure, disposer } from './_shared.js';
export const descriptor = {
  id: 'character-robot', kind: 'character', name: label('トレーニング・ドローン', 'Training drone'),
  summary: label('光る目印とミットを備えた練習相手です。未来の会場に使えます。', 'An original floating training partner with luminous cues and boxing pads.'),
  tags: ['robot', 'drone', 'training', 'futuristic'], options: [
    option('primary', '外装の色', 'Shell color', 'color', '#e0e9f3'), option('secondary', 'フレームの色', 'Frame color', 'color', '#18273e'),
    option('accent', '光の色', 'Light color', 'color', '#22e3ff'), option('pads', 'ミット', 'Pads', 'boolean', true),
    option('height', '大きさ', 'Scale', 'range', 1, { min: .7, max: 1.3, step: .05 }), option('seed', 'シード値', 'Seed', 'seed', 1),
  ],
  create(THREE, input = {}) {
    const o = optionsFor(descriptor, input), rig = createSkeleton(THREE, 1.8), object = new THREE.Group(); object.name = descriptor.id;
    object.add(rig.anchors.hips); object.updateMatrixWorld(true);
    const b = new MeshBuilder(THREE, rig), glow = new MeshBuilder(THREE, rig);
    b.ball('chest', o.primary, [0, -.02, 0], [.32, .19, .24]);
    b.ball('chest', o.secondary, [0, .015, .19], [.23, .075, .068]);
    for (const x of [-.13, 0, .13]) glow.box('chest', o.accent, [x, .02, .253], [.055, .022, .013]);
    b.tube('spine', o.secondary, [0, .02, 0], .18, .10, .20);
    glow.add(new THREE.TorusGeometry(.105, .015, 6, 20), 'spine', o.accent, [0, -.08, 0], [1,1,1], [Math.PI/2,0,0]);
    for (const side of ['L','R']) {
      b.ball('shoulder'+side, o.secondary, [0,0,0], [.07,.07,.07]);
      b.tube('shoulder'+side, o.primary, [0,-.13,0], .037,.032,.25);
      b.ball('elbow'+side, o.accent, [0,0,0], [.045,.045,.045]);
      b.tube('elbow'+side, o.secondary, [0,-.12,0], .028,.028,.24);
      b.ball('hand'+side, o.primary, [0,-.02,0], [.065,.08,.065]);
      if (o.pads) {
        b.ball('hand'+side, o.secondary, [0,-.02,.055], [.115,.145,.06]);
        glow.add(new THREE.TorusGeometry(.07,.012,6,16), 'hand'+side, o.accent, [0,-.02,.114],[1,1.3,1]);
      }
      const x=side==='L'?.24:-.24;
      b.add(new THREE.TorusGeometry(.1,.018,6,16),'hips',o.primary,[x,.15,-.09],[1,1,1],[Math.PI/2,0,0]);
      glow.box('hips',o.accent,[x,.15,-.09],[.16,.01,.025]);
    }
    object.add(meshFrom(THREE,b,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.45,metalness:.3}),rig));
    object.add(meshFrom(THREE,glow,new THREE.MeshStandardMaterial({vertexColors:true,emissive:o.accent,emissiveIntensity:.8}),rig));
    const control=controller(THREE,object,rig,['idle','hover','point','cheer','punchPad','demonstrate']);
    const setState=control.setState; control.setState=(name,value)=>{
      if(name==='demonstrate'&&value&&typeof value==='object'){for(const joint of Object.keys(value))control.setJoint(joint,value[joint]);return true;}return setState(name,value);
    };
    object.scale.setScalar(o.height); control.play('hover');
    const free=disposer(object,rig.skeleton);
    return {object,...control,anchors:rig.anchors,bounds:{radius:1.1*o.height,height:1.8*o.height},stats:measure(object),dispose(){control.stop();free();}};
  },
};
export default descriptor;
