import { createLegacySkeleton as createSkeleton, legacyMeasurements as measurements } from './skeleton.js';
import { controller } from './_controller.js';
import { label, option, optionsFor, MeshBuilder, meshFrom, measure, disposer, rimMaterial, contactShadow } from './_shared.js';
export const descriptor = {
  id: 'character-robot', kind: 'character', rig: 'full', name: label('トレーニング・ドローン', 'Training drone'),
  summary: label('光る顔とミットを備えた練習相手です。未来の会場に使えます。', 'A friendly floating training partner with a luminous visor and boxing pads.'),
  tags: ['robot', 'drone', 'training', 'futuristic'], options: [
    option('primary', '外装の色', 'Shell color', 'color', '#dce9e8'), option('secondary', 'フレームの色', 'Frame color', 'color', '#182b43'),
    option('accent', '光の色', 'Light color', 'color', '#22e3ff'), option('pads', 'ミット', 'Pads', 'boolean', true),
    option('height', '大きさ', 'Scale', 'range', 1, { min: .7, max: 1.3, step: .05 }), option('seed', 'シード値', 'Seed', 'seed', 1),
  ],
  create(THREE, input = {}) {
    const o = optionsFor(descriptor, input), rig = createSkeleton(THREE, 1.35), object = new THREE.Group(); object.name = descriptor.id;
    object.add(rig.anchors.hips); object.updateMatrixWorld(true);
    const b = new MeshBuilder(THREE, rig), glow = new MeshBuilder(THREE, rig), dark = new MeshBuilder(THREE, rig);
    // A rounded visor above a compact hover keel is the drone's one recognisable motif.
    b.loft('head',o.primary,[[-.12,.18,.14],[-.08,.27,.18],[.10,.28,.18],[.17,.22,.15],[.19,.12,.10]]);
    dark.ball('head',o.secondary,[0,.025,.159],[.249,.119,.07],2);
    for(const sign of [-1,1]) {
      glow.ball('head',o.accent,[sign*.095,.045,.222],[.035,.049,.014]);
      glow.box('head','#b6ff3c',[sign*.095,.067,.234],[.035,.007,.003]);
      b.tube('head',o.primary,[sign*.275,.02,0],.065,.065,.045,[0,0,Math.PI/2],12);
      glow.tube('head',o.accent,[sign*.301,.02,0],.039,.039,.006,[0,0,Math.PI/2],12);
    }
    glow.loft('head',o.accent,[[0,.035,.003],[-.008,.027,.003]], [0,-.048,.227],[1,1,1]);
    dark.tube('neck',o.secondary,[0,0,0],.085,.09,.12);
    b.loft('chest',o.primary,[[-.22,.13,.10],[-.13,.21,.15],[.04,.24,.15],[.10,.17,.11]]);
    dark.ball('chest',o.secondary,[0,-.05,.132],[.13,.095,.033]);
    glow.add(new THREE.TorusGeometry(.053,.011,5,20),'chest',o.accent,[0,-.04,.165]);
    glow.box('chest','#b6ff3c',[0,-.04,.178],[.018,.036,.008]);
    dark.loft('spine',o.secondary,[[-.17,.04,.04],[-.11,.10,.09],[.01,.14,.10]]);
    glow.add(new THREE.TorusGeometry(.095,.016,6,24),'spine',o.accent,[0,-.11,0],[1,1,1],[Math.PI/2,0,0]);
    for(const side of ['L','R']) {
      const sign=side==='L'?1:-1, shoulder='shoulder'+side,elbow='elbow'+side,hand='hand'+side;
      b.loft(shoulder,o.primary,[[.045,.045,.056],[0,.09,.085],[-.13,.065,.06],[-measurements.upperArm,.046,.048]]);
      dark.tube(elbow,o.secondary,[0,0,0],.049,.049,.085,[0,0,Math.PI/2],10);
      b.loft(elbow,o.primary,[[.015,.049,.049],[-.07,.075,.07],[-.20,.061,.06],[-measurements.forearm,.039,.041]]);
      glow.box(elbow,o.accent,[0,-.11,.071],[.027,.11,.008]);
      dark.ball(hand,o.secondary,[0,-.035,.01],[.065,.075,.06]);
      if(o.pads) {
        dark.ball(hand,o.secondary,[0,-.04,.066],[.13,.165,.062]);
        b.ball(hand,o.primary,[0,-.04,.104],[.107,.142,.031]);
        glow.add(new THREE.TorusGeometry(.073,.012,6,20),hand,o.accent,[0,-.035,.135],[1,1.32,1]);
        glow.box(hand,o.accent,[0,-.035,.142],[.034,.018,.006]);
      }
      b.loft('hips',o.primary,[[.12,.032,.045],[.18,.067,.094],[.24,.045,.06]],[sign*.19,0,-.05]);
      glow.add(new THREE.TorusGeometry(.037,.008,5,16),'hips',o.accent,[sign*.19,.12,-.05],[1,1,1],[Math.PI/2,0,0]);
    }
    object.add(meshFrom(THREE,b,rimMaterial(THREE,{vertexColors:true,roughness:.3,metalness:.28}),rig));
    object.add(meshFrom(THREE,dark,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.35,metalness:.5}),rig));
    object.add(meshFrom(THREE,glow,new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false}),rig));
    object.add(contactShadow(THREE,.55,.2));
    const control=controller(THREE,object,rig,['idle','hover','point','cheer','punchPad','demonstrate']);
    const setState=control.setState; control.setState=(name,value)=>{
      if(name==='demonstrate'&&value&&typeof value==='object'){for(const joint of Object.keys(value))control.setJoint(joint,value[joint]);return true;}return setState(name,value);
    };
    object.scale.setScalar(o.height); control.play('hover'); const free=disposer(object,rig.skeleton);
    return {object,...control,anchors:rig.anchors,bounds:{radius:1.1*o.height,height:1.85*o.height},stats:measure(object),dispose(){control.stop();free();}};
  },
};
export default descriptor;
