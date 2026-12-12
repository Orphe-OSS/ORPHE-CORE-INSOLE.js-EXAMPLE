import { createSkeleton } from './skeleton.js';
import { label, option, optionsFor, measure, disposer, MeshBuilder, profileGeometry, rng } from './_shared.js';
const poses = ['standing', 'seated', 'cheering', 'wave'];
const emptyConfig = Object.freeze({});
export function createCrowdBatch(THREE, count = 100, defaults = {}) {
  count = Math.max(1, Math.min(10000, Math.floor(Number(count) || 1)));
  const object = new THREE.Group(); object.name = 'character-crowd-batch';
  const rig = createSkeleton(THREE), cube = new THREE.BoxGeometry(1, 1, 1);
  const headBuilder = new MeshBuilder(THREE); headBuilder.ball(null, '#ffffff', [0,0,0], [1,1,1], 0); headBuilder.box(null, '#d4b7a0', [0,-1.15,0], [.5,.8,.6]); headBuilder.ball(null,'#39303a',[0,.58,-.08],[.98,.42,.96],0); const head = headBuilder.geometry();
  const torso=profileGeometry(THREE,[[-.5,.42,.44],[.24,.53,.5],[.5,.34,.39]],6);
  const material = new THREE.MeshLambertMaterial({ color: '#ffffff',vertexColors:true });
  const white=new Float32Array(cube.attributes.position.count*3);white.fill(1);cube.setAttribute('color',new THREE.Float32BufferAttribute(white,3));
  const random=rng(defaults.seed??1),shirtPalette=[defaults.shirt||'#22e3ff','#b6d86f','#c98783','#7597b5','#d9b76f','#9f8fc2'];
  const parts = [
    ['chest', [0, -.08, 0], [.39, .44, .23], 'shirt'], ['head', [0, .085, 0], [.13, .145, .115], 'skin'],
    ['shoulderL', [0, -.13, 0], [.10, .28, .10], 'shirt'], ['elbowL', [0, -.12, 0], [.07, .255, .075], 'skin'],
    ['shoulderR', [0, -.13, 0], [.10, .28, .10], 'shirt'], ['elbowR', [0, -.12, 0], [.07, .255, .075], 'skin'],
    ['hipL', [0, -.20, 0], [.12, .40, .13], 'trousers'], ['kneeL', [0, -.20, 0], [.09, .40, .10], 'trousers'],
    ['hipR', [0, -.20, 0], [.12, .40, .13], 'trousers'], ['kneeR', [0, -.20, 0], [.09, .40, .10], 'trousers'],
    ['footL', [0, -.045, .045], [.1, .09, .22], 'shoes'], ['footR', [0, -.045, .045], [.1, .09, .22], 'shoes'],
  ];
  const meshes = parts.map((p, i) => { const mesh = new THREE.InstancedMesh(i === 1 ? head : i === 0 ? torso : cube, material, count); mesh.name = p[0]; mesh.frustumCulled = false; object.add(mesh); return mesh; });
  const local = new THREE.Matrix4(), world = new THREE.Matrix4(), result = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const position = new THREE.Vector3(), scale = new THREE.Vector3(), color = new THREE.Color();
  const partMatrices = parts.map(p => new THREE.Matrix4().makeScale(...p[2]).setPosition(...p[1]));
  const colors = { shirt: defaults.shirt || '#22cde8', skin: defaults.skinTone || '#aa714d', trousers: defaults.trousers || '#18273e', shoes: defaults.shoes || '#e5edf4' };
  function writePose(index, name = 'standing', config = emptyConfig) {
    if (!Number.isInteger(index) || index < 0 || index >= count || !poses.includes(name)) return false;
    for (let i = 0; i < rig.bones.length; i++) rig.bones[i].rotation.set(0, 0, 0);
    rig.anchors.hips.position.set(0, name === 'seated' ? .49 : .90, 0);
    const phase = Number.isFinite(config.phase) ? config.phase : 0, wave = Math.sin(phase * Math.PI * 2);
    rig.anchors.shoulderL.rotation.z = .12; rig.anchors.shoulderR.rotation.z = -.12;
    if (name === 'seated') {
      rig.anchors.hipL.rotation.x = rig.anchors.hipR.rotation.x = -Math.PI / 2;
      rig.anchors.kneeL.rotation.x = rig.anchors.kneeR.rotation.x = Math.PI / 2;
      rig.anchors.elbowL.rotation.x = rig.anchors.elbowR.rotation.x = -.6;
    }
    if (name === 'cheering') { rig.anchors.shoulderL.rotation.set(-2.7, 0, .25); rig.anchors.shoulderR.rotation.set(-2.7, 0, -.25); rig.anchors.elbowL.rotation.x = -.35 - .2 * wave; rig.anchors.elbowR.rotation.x = -.35 + .2 * wave; }
    if (name === 'wave') { rig.anchors.shoulderL.rotation.set(-2.6, 0, .25 + .3 * wave); rig.anchors.elbowL.rotation.x = -.4; }
    rig.anchors.hips.updateMatrixWorld(true);
    position.set(config.x || 0, config.y || 0, config.z || 0); e.set(0, config.yaw || 0, 0); q.setFromEuler(e); scale.setScalar(config.scale || 1); world.compose(position, q, scale);
    for (let i = 0; i < meshes.length; i++) {
      local.multiplyMatrices(rig.anchors[parts[i][0]].matrixWorld, partMatrices[i]); result.multiplyMatrices(world, local); meshes[i].setMatrixAt(index, result);
      if (config.colors || !meshes[i].instanceColor) { color.set(config.colors?.[parts[i][3]] || colors[parts[i][3]]); meshes[i].setColorAt(index, color); meshes[i].instanceColor.needsUpdate = true; }
      meshes[i].instanceMatrix.needsUpdate = true;
    }
    return true;
  }
  // Initialise every slot, including instance colours, before exposing the batch.
  for (let i = 0; i < count; i++) writePose(i, defaults.pose || 'standing', { x: (i % 10) * .65, z: -Math.floor(i / 10) * .7, colors:{...colors,skin:defaults.varyColors===false?colors.skin:['#edc6a6','#d7a27e','#bc805b','#935d40','#633e2c'][Math.floor(random()*5)],shirt:defaults.varyColors===false?colors.shirt:shirtPalette[Math.floor(random()*shirtPalette.length)]} });
  const free = disposer(object, rig.skeleton);
  return { object, meshes, writePose, stats: measure(object), dispose: free };
}
export const descriptor = {
  id: 'character-crowd-person', kind: 'character', rig: 'none', name: label('観客', 'Crowd person'),
  summary: label('座る・立つ・応援する観客です。まとめて描画し、客席を埋められます。', 'A 208-triangle spectator with a batched instancing helper for hundreds of seats.'),
  tags: ['crowd', 'instanced', 'lightweight'], options: [
    option('pose', '姿勢', 'Pose', 'select', 'standing', { choices: poses }),
    option('shirt', '服の色', 'Shirt color', 'color', '#22cde8'), option('skinTone', '肌の色', 'Skin tone', 'color', '#aa714d'),
    option('trousers', 'ボトムの色', 'Trouser color', 'color', '#18273e'), option('shoes', '靴の色', 'Shoe color', 'color', '#e5edf4'),
    option('varyColors','服の色を混ぜる','Vary shirts','boolean',true),
    option('seed', 'シード値', 'Seed', 'seed', 1),
  ],
  create(THREE, input = {}) {
    const o = optionsFor(descriptor, input), batch = createCrowdBatch(THREE, 1, o); let name = o.pose, time = 0, speed = 1, running = true;
    const config = { phase: 0 }; batch.writePose(0, name, config);
    const update = dt => { if (running) time += Math.max(0, Number.isFinite(dt) ? dt : 0) * speed; config.phase = time / 2; batch.writePose(0, name, config); };
    return { object: batch.object, stats: batch.stats, anchors: {}, bounds: { radius: .9, height: 1.72 }, animations: poses, update,
      play(value, settings = {}) { if (!poses.includes(value)) return false; name = value; running = true; speed = Number.isFinite(settings.speed) ? Math.max(0, settings.speed) : 1; update(0); return true; },
      pose(value, amount = 0) { if (!poses.includes(value)) return false; name = value; running = false; time = amount * 2; update(0); return true; },
      setState(key, value) { if (key === 'pose' && poses.includes(value)) { name = value; update(0); return true; } return false; },
      dispose: batch.dispose,
    };
  },
};
export default descriptor;
