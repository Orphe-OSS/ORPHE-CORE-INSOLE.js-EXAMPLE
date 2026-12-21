import * as THREE from 'three';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
// Resolve from this module so exported pages run on staging and on GitHub Pages.
export const publicKitURL = new URL('../', import.meta.url).href;
const safeJSON = value => JSON.stringify(value, null, 2).replaceAll('<', '\\u003c').replaceAll('\u2028', '\\u2028').replaceAll('\u2029', '\\u2029');
export function download(blob, filename) {
  const url = URL.createObjectURL(blob), link = document.createElement('a');
  link.href = url; link.download = filename; link.click(); setTimeout(() => URL.revokeObjectURL(url), 10000);
}
// r160 does not preserve every instancing feature in glTF. Expand on a private
// hierarchy so all seats, crowd and per-instance colors survive the snapshot.
export async function toGLB(object) {
  const temporaryMaterials = new Set();
  const matrix = new THREE.Matrix4(), color = new THREE.Color();
  function copy(node) {
    const children = [...node.children];
    if (node.isDirectionalLight || node.isSpotLight) {
      node.target.updateWorldMatrix(true, false);
      node.lookAt(node.target.getWorldPosition(new THREE.Vector3()));
    }
    if (!node.visible || node.isHelper || (node.isLight && !node.isDirectionalLight && !node.isPointLight && !node.isSpotLight)) return null;
    let cloned;
    if (node.isInstancedMesh) {
      cloned = new THREE.Group();
      cloned.position.copy(node.position); cloned.quaternion.copy(node.quaternion); cloned.scale.copy(node.scale);
      for (let i = 0; i < node.count; i++) {
        let material = node.material;
        if (node.instanceColor) {
          node.getColorAt(i, color);
          const materials = (Array.isArray(material) ? material : [material]).map(source => {
            const m = source.clone(); m.color?.multiply(color); temporaryMaterials.add(m); return m;
          }); material = Array.isArray(material) ? materials : materials[0];
        }
        const mesh = new THREE.Mesh(node.geometry, material);
        node.getMatrixAt(i, matrix); mesh.applyMatrix4(matrix); cloned.add(mesh);
      }
    } else { cloned = node; cloned.children = []; }
    cloned.name = node.name;
    // Anchor metadata can reference Object3Ds; the exported scene uses transforms.
    cloned.userData = {};
    for (const child of children) { const c = copy(child); if (c) cloned.add(c); }
    if (node.isDirectionalLight || node.isSpotLight) {
      cloned.target = new THREE.Object3D(); cloned.target.position.set(0, 0, -1); cloned.add(cloned.target);
    }
    return cloned;
  }
  const clonedHierarchy = cloneSkeleton(object); clonedHierarchy.updateMatrixWorld(true);
  const root = copy(clonedHierarchy);
  const materialCopies = new Map();
  root.traverse(node => {
    if (!node.material) return;
    const converted = (Array.isArray(node.material) ? node.material : [node.material]).map(source => {
      if (!source.isMeshLambertMaterial && !source.isPointsMaterial) return source;
      if (materialCopies.has(source)) return materialCopies.get(source);
      const parameters = {};
      for (const key of ['color','map','emissive','emissiveMap','transparent','opacity','alphaTest','side','vertexColors','depthWrite']) if (source[key] !== undefined) parameters[key] = source[key];
      const material = source.isPointsMaterial ? new THREE.MeshBasicMaterial(parameters) : new THREE.MeshStandardMaterial({ ...parameters, roughness: 1 });
      temporaryMaterials.add(material); materialCopies.set(source, material); return material;
    });
    node.material = Array.isArray(node.material) ? converted : converted[0];
  });
  try {
    const result = await new GLTFExporter().parseAsync(root, { binary: true, onlyVisible: true, maxTextureSize: 1024 });
    return new Blob([result], { type: 'model/gltf-binary' });
  } finally { for (const material of temporaryMaterials) material.dispose(); }
}
export async function snapshot(stage, { transparent = false } = {}) {
  const background = stage.scene.background, exhibitionVisible = stage.exhibition?.visible;
  if (transparent && stage.exhibition) stage.exhibition.visible = false;
  const hidden = [];
  stage.scene.traverse(node => {
    if (transparent && (node.name === 'env-sky' || (node.isMesh && node.material && (Array.isArray(node.material) ? node.material : [node.material]).some(m => m.side === THREE.BackSide)))) {
      hidden.push([node, node.visible]); node.visible = false;
    }
  });
  try {
    if (transparent) stage.scene.background = null;
    stage.render();
    return await new Promise((resolve, reject) => stage.canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('PNG snapshot failed')), 'image/png'));
  } finally { stage.scene.background = background; if (stage.exhibition) stage.exhibition.visible = exhibitionVisible; for (const [node, visible] of hidden) node.visible = visible; stage.render(); }
}
export function assetSnippet(descriptor, options, file) {
  const url = file.startsWith('fixtures/') ? new URL(`../../ASSET-KIT/${file}`, publicKitURL).href : new URL(file, publicKitURL).href;
  return `import * as THREE from 'three';\nimport asset from ${JSON.stringify(url)};\n\nconst instance = asset.create(THREE, ${safeJSON(options)});\nscene.add(instance.object);\n// In your render loop: instance.update?.(dt, elapsedSeconds);\n// At teardown: scene.remove(instance.object); instance.dispose();`;
}
export function sceneHTML(items, { sensor = false, lang = 'ja', time = 'night', playing = true, view = null } = {}) {
  const sdk = sensor ? '\n<script src="https://cdn.jsdelivr.net/gh/Orphe-OSS/ORPHE-CORE-INSOLE.js@v0.6.0/dist/browser/orphe-core-insole.js"></script>' : '';
  const imports = items.map((item, i) => {
    const url = item.file.startsWith('fixtures/') ? new URL(`../../ASSET-KIT/${item.file}`, publicKitURL).href : new URL(item.file, publicKitURL).href;
    return `import asset${i} from ${JSON.stringify(url)};`;
  }).join('\n');
  const configs = items.map(({ id, options, position, rotation, animation, states, role }) => ({ id, options, position, rotation, animation, states, role }));
  const connection = sensor ? `
// API source: motion-basics/ outro; SDK URL: GAME-SUPER-START/index.html.
const latest = [{ acc: null, gyro: null }, { acc: null, gyro: null }];
const sdk = window.OrpheCoreInsoleJS;
const { OrpheCoreInsole, coreProfile } = sdk || {};
const cores = sdk ? latest.map((sample, id) => {
  const core = new OrpheCoreInsole({ profile: coreProfile(), id });
  core.on('converted_acc', a => { sample.acc = a; }); // G
  core.on('converted_gyro', g => { sample.gyro = g; }); // degrees/second
  return core;
}) : [];
if (!sdk) {
  document.getElementById('status').textContent = 'SDK could not load / SDKを読み込めませんでした。接続を確認して再読み込みしてください。';
  document.getElementById('connect0').disabled = document.getElementById('connect1').disabled = true;
}
for (let i = 0; i < cores.length; i++) {
  const button = document.getElementById('connect' + i);
  button.disabled = !navigator.bluetooth;
  button.onclick = async () => {
    button.disabled = true;
    try {
      const connected = await cores[i].begin('SENSOR_VALUES');
      if (connected === false) throw new Error('Connection was not completed');
      document.getElementById('status').textContent = 'Connected / 接続しました';
    } catch (error) {
      document.getElementById('status').textContent = 'Connection cancelled or failed / 接続を完了できませんでした';
    } finally { button.disabled = false; }
  };
}
if (sdk && !navigator.bluetooth) document.getElementById('status').textContent = 'Use Chrome / Edge on desktop or Android, or Bluefy on iOS. このブラウザではセンサー接続を使えません。';
// TODO(owner): calibrate the sensor mounting, axes, neutral pose and game input.
// Do not treat acceleration as a joint angle. Keep per-limb overrides separate
// from the run cycle. See the selected character module for setJoint()/release.
function applySensorInput() {
  // Use latest[0] and latest[1] to implement your calibrated input mapping here.
}
` : '';
  return `<!doctype html>
<html lang="${lang}">
<meta charset="utf-8">
<meta name="robots" content="noindex">
<link rel="icon" href="${new URL('../../ASSET-KIT/icon.svg', publicKitURL).href}">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>ORPHE · Virtual sport starter</title>
<style>html,body{margin:0;background:#04060f;color:#f4f7ff;font:16px system-ui}#stage{height:85vh;min-height:320px}button{min-height:44px;padding:10px 18px;margin:6px;background:#22e3ff;color:#04060f;border:0}button:focus-visible{outline:3px solid #b6ff3c}#status{padding:8px 16px}canvas{display:block}canvas:focus-visible{outline:3px solid #22e3ff;outline-offset:-3px}</style>
<script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js","three/addons/":"https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/"}}</script>${sdk}
<script src="https://cdn.jsdelivr.net/gh/Orphe-OSS/ORPHE-CORE-INSOLE.js@v0.6.0/dist/browser/orphe-core-insole-site.min.js" data-page="asset-kit" defer></script>
<div id="stage"></div>
<button id="play">再生 / Play</button>${sensor ? '\n<button id="connect0">ORPHE CORE 1 接続 / Connect</button>\n<button id="connect1">ORPHE CORE 2 接続 / Connect</button>' : ''}
<p id="status" role="status">localhost または HTTPS で開いてください。 / Serve on localhost or HTTPS.</p>
<script type="module">
import * as THREE from 'three';
import { createStage } from '${publicKitURL}core/stage.js';
${imports}
const configs = ${safeJSON(configs)};
const descriptors = [${items.map((_, i) => `asset${i}`).join(', ')}];
const instances = [];
let stage;
try {
  stage = createStage({ container: document.getElementById('stage'), onError: error => { document.getElementById('status').textContent = error.message; } });
  const object = new THREE.Group();
  for (let i = 0; i < configs.length; i++) {
    const config = configs[i], instance = descriptors[i].create(THREE, config.options);
    instance.object.position.fromArray(config.position || [0, 0, 0]);
    instance.object.rotation.y = config.rotation || 0;
    if (config.animation) instance.play?.(config.animation);
    for (const [name, value] of Object.entries(config.states || {})) instance.setState?.(name, value);
    object.add(instance.object); instances.push(instance);
  }
  const venue = instances.find((_, i) => descriptors[i].kind === 'venue');
  if (venue && configs.some(config => config.id === 'env-sky' && config.role === 'sky')) venue.object.traverse(node => { if (node.name === 'env-sky') node.visible = false; });
  const combined = {
    object, anchors: venue?.anchors || {}, bounds: venue?.bounds || (instances.length === 1 ? instances[0].bounds : { radius: 5, height: 3 }),
    update(dt, t) { for (const instance of instances) instance.update?.(dt, t); ${sensor ? 'applySensorInput();' : ''} },
    dispose() { for (const instance of instances) instance.dispose(); },
  };
  stage.set(combined); stage.setLight(venue ? 'asset' : '${time}');
  stage.camera.far = Math.max(stage.camera.far, ...instances.map(instance => (instance.bounds?.radius || 1) * 3));
  const view = ${safeJSON(view)};
  if (view) {
    stage.camera.position.fromArray(view.position); stage.controls.target.fromArray(view.target);
    stage.camera.near = view.near; stage.camera.far = view.far;
    stage.renderer.toneMappingExposure = view.exposure;
    stage.controls.update();
  }
  stage.camera.updateProjectionMatrix();
  stage.setDebug('grid', view?.grid ?? false); stage.setDebug('reference', view?.reference ?? false);
  stage.setPlaying(${playing} && !matchMedia('(prefers-reduced-motion: reduce)').matches);
  document.getElementById('play').onclick = () => stage.setPlaying(!stage.playing);
  window.addEventListener('pagehide', () => stage.dispose(), { once: true });
} catch (error) {
  for (const instance of instances) instance.dispose?.();
  document.getElementById('status').textContent = '3D preview unavailable / 3D表示を開始できませんでした: ' + error.message;
}
${connection}
</script>
</html>`;
}
