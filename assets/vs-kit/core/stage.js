import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export function vector(value, fallback = [0, 0, 0]) {
  if (value?.isObject3D) return value.getWorldPosition(new THREE.Vector3());
  if (Array.isArray(value)) return new THREE.Vector3(...value);
  if (value && ['x', 'y', 'z'].every(k => Number.isFinite(value[k]))) return new THREE.Vector3(value.x, value.y, value.z);
  return new THREE.Vector3(...fallback);
}
export function disposeTree(object) {
  const geometries = new Set(), materials = new Set(), textures = new Set();
  object?.traverse?.(node => {
    if (node.geometry) geometries.add(node.geometry);
    for (const m of (Array.isArray(node.material) ? node.material : [node.material])) {
      if (!m) continue;
      materials.add(m);
      for (const value of Object.values(m)) if (value?.isTexture) textures.add(value);
    }
  });
  for (const items of [textures, materials, geometries]) for (const item of items) item.dispose();
}
export function createStage({ container, animate = true, onFrame = () => {}, onError = () => {}, interactive = true, maxWidth = 1280, maxHeight = 720 } = {}) {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-label', '3D preview — arrow keys rotate, + / − zoom, Home resets');
  canvas.tabIndex = interactive ? 0 : -1;
  const attributes = { antialias: true, alpha: true, preserveDrawingBuffer: true };
  const context = canvas.getContext('webgl2', attributes) || canvas.getContext('webgl', attributes);
  if (!context) throw new Error('WebGL is unavailable');
  const renderer = new THREE.WebGLRenderer({ canvas, context, ...attributes });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.setPixelRatio(1);
  container.append(canvas);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0a0f1f');
  const camera = new THREE.PerspectiveCamera(42, 1, 0.03, 2000);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = false;
  controls.enabled = interactive;
  controls.maxPolarAngle = Math.PI * 0.95;
  const fill = new THREE.HemisphereLight(0xc9e6ff, 0x26313c, 1.5);
  const key = new THREE.DirectionalLight(0xf5fbff, 2.5); key.position.set(4, 8, 6);
  const rim = new THREE.DirectionalLight(0x22e3ff, 1.1); rim.position.set(-5, 3, -6);
  const lightRig = new THREE.Group(); lightRig.add(fill, key, rim); scene.add(lightRig);
  const helpers = new THREE.Group(); scene.add(helpers);
  const grid = new THREE.GridHelper(20, 20, 0x31566a, 0x233248); grid.position.y = -0.008; helpers.add(grid);
  const reference = new THREE.Group();
  const referenceMat = new THREE.MeshBasicMaterial({ color: 0xb6ff3c, wireframe: true });
  const torso = new THREE.Mesh(new THREE.BoxGeometry(.42, .65, .24), referenceMat); torso.position.y = 1.1;
  const head = new THREE.Mesh(new THREE.SphereGeometry(.13, 8, 6), referenceMat); head.position.y = 1.57;
  reference.add(torso, head);
  for (const x of [-.12, .12]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(.13, .78, .15), referenceMat); leg.position.set(x, .39, 0); reference.add(leg); }
  reference.visible = false; helpers.add(reference);
  const lightSample = new THREE.Group(), sampleMat = new THREE.MeshStandardMaterial({ color: '#e4e9ef', roughness: .4 });
  const sampleFloor = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, .1, 32), new THREE.MeshStandardMaterial({ color: '#485b70', roughness: .8 })); sampleFloor.position.y = -.06;
  const sampleSphere = new THREE.Mesh(new THREE.SphereGeometry(.55, 20, 14), sampleMat); sampleSphere.position.set(-.85, .55, 0);
  const sampleBody = new THREE.Mesh(new THREE.BoxGeometry(.5, 1.4, .35), sampleMat); sampleBody.position.set(.8, .7, 0);
  const sampleHead = new THREE.Mesh(new THREE.SphereGeometry(.15, 12, 8), sampleMat); sampleHead.position.set(.8, 1.55, 0);
  lightSample.add(sampleFloor, sampleSphere, sampleBody, sampleHead); lightSample.visible = false; helpers.add(lightSample);
  let instance, boundsHelper, playing = animate && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  let lightPreset = 'studio';
  let speed = 1, t = 0, previous = 0, raf = 0, alive = true, lastReport = 0, frames = 0;
  let width = 1, height = 1;
  const materialStates = new Map();
  let wire = false, faulted = false;
  function resize() {
    const rect = container.getBoundingClientRect();
    width = Math.max(1, rect.width); height = Math.max(1, rect.height);
    const scale = Math.min(1, maxWidth / width, maxHeight / height);
    renderer.setSize(Math.round(width * scale), Math.round(height * scale), false);
    canvas.style.width = '100%'; canvas.style.height = '100%';
    camera.aspect = width / height; camera.updateProjectionMatrix();
    render();
  }
  function frame(view = 'default') {
    const radius = Math.max(.025, instance?.bounds?.radius || 3);
    const height = instance?.bounds?.height || 2;
    const target = vector(null, [0, height * .42, 0]);
    const angle = Math.min(camera.fov * Math.PI / 360, Math.atan(Math.tan(camera.fov * Math.PI / 360) * camera.aspect));
    const distance = Math.max(radius, height * .6) / Math.sin(angle) * 1.12;
    const directions = { front: [0, .15, 1], side: [1, .2, .05], top: [0, 1, .001], default: instance?.object?.name?.startsWith('prop-') ? [-1, .62, -1.3] : [1, .62, 1.3] };
    const preset = instance?.anchors?.cameraDefault;
    if (view === 'default' && preset?.position && preset?.lookAt) {
      controls.target.copy(vector(preset.lookAt));
      camera.position.copy(vector(preset.position));
      if (camera.aspect < 1) camera.position.sub(controls.target).multiplyScalar(1 / camera.aspect).add(controls.target);
    } else {
      controls.target.copy(target);
      camera.position.copy(vector(directions[view] || directions.default).normalize().multiplyScalar(distance).add(target));
    }
    camera.near = Math.max(.001, radius / 2000); camera.far = Math.max(200, radius * 35, distance * 5);
    camera.updateProjectionMatrix(); controls.minDistance = Math.max(.002, radius * .015); controls.maxDistance = camera.far * .8;
    controls.update(); render();
  }
  function setWireframe(enabled) {
    wire = enabled;
    instance?.object?.traverse(node => {
      for (const material of (Array.isArray(node.material) ? node.material : [node.material])) {
        if (!material || !('wireframe' in material)) continue;
        if (!materialStates.has(material)) materialStates.set(material, material.wireframe);
        material.wireframe = enabled ? true : materialStates.get(material);
      }
    });
    render();
  }
  function clear() {
    for (const [material, value] of materialStates) material.wireframe = value;
    materialStates.clear();
    if (instance) { scene.remove(instance.object); try { instance.dispose?.(); } catch (error) { onError(error); } }
    instance = null;
    if (boundsHelper) { helpers.remove(boundsHelper); disposeTree(boundsHelper); boundsHelper = null; }
  }
  function set(next) {
    clear(); instance = next; t = 0; faulted = false;
    scene.add(instance.object);
    const prop = instance.object.name?.startsWith('prop-');
    key.position.set(prop ? -4 : 4, 8, prop ? -6 : 6);
    rim.position.set(prop ? 5 : -5, 3, prop ? 6 : -6);
    const r = Math.max(.025, instance.bounds?.radius || 3);
    grid.scale.setScalar(Math.max(.01, r * 2 / 20));
    reference.position.set(Math.min(r + .7, 8), 0, 0);
    setWireframe(wire); frame();
  }
  function render() { if (alive) renderer.render(scene, camera); }
  function tick(now) {
    if (!alive) return;
    raf = requestAnimationFrame(tick);
    const dt = previous ? Math.min((now - previous) / 1000, .05) : 0; previous = now;
    if (faulted) return;
    try {
      if (playing && !document.hidden) { t += dt * speed; instance?.update?.(dt * speed, t); }
      render(); frames++;
      if (now - lastReport > 400) { onFrame({ t, fps: frames * 1000 / (now - lastReport), triangles: renderer.info.render.triangles, drawCalls: renderer.info.render.calls }); lastReport = now; frames = 0; }
    } catch (error) { playing = false; faulted = true; onError(error); }
  }
  function rotate(dx, dy) {
    const offset = camera.position.clone().sub(controls.target);
    const spherical = new THREE.Spherical().setFromVector3(offset);
    spherical.theta += dx; spherical.phi = Math.max(.02, Math.min(Math.PI - .02, spherical.phi + dy));
    camera.position.copy(offset.setFromSpherical(spherical).add(controls.target)); controls.update(); render();
  }
  function zoom(factor) { camera.position.sub(controls.target).multiplyScalar(factor).add(controls.target); controls.update(); render(); }
  function keydown(e) {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', '+', '=', '-', 'Home'].includes(e.key)) return;
    e.preventDefault();
    if (e.key === 'Home') frame();
    else if (['+', '=', '-'].includes(e.key)) zoom(e.key === '-' ? 1.15 : .87);
    else rotate(e.key === 'ArrowLeft' ? -.12 : e.key === 'ArrowRight' ? .12 : 0, e.key === 'ArrowUp' ? -.1 : e.key === 'ArrowDown' ? .1 : 0);
  }
  canvas.addEventListener('keydown', keydown);
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); playing = false; onError(new Error('WebGL context lost. Reload this page.')); });
  controls.addEventListener('change', render);
  const observer = new ResizeObserver(resize); observer.observe(container); resize();
  if (animate) raf = requestAnimationFrame(tick);
  return {
    scene, camera, renderer, controls, helpers, canvas,
    get instance() { return instance; }, get lightPreset() { return lightPreset; }, get time() { return t; }, get playing() { return playing; },
    set, clear, frame, render, resize, rotate, zoom, setWireframe,
    setPlaying(value) { playing = !!value; previous = 0; },
    setSpeed(value) { speed = Math.max(.05, Math.min(4, Number(value) || 1)); },
    seek(value) { const next = Math.max(0, Number(value) || 0); instance?.update?.(Math.max(0, next - t), next); t = next; render(); },
    setLight(preset) {
      lightPreset = preset;
      lightRig.visible = preset !== 'asset';
      fill.intensity = preset === 'day' ? 2 : 1.5;
      key.color.set(preset === 'sunset' ? 0xffb184 : 0xf5fbff);
      key.intensity = preset === 'night' ? 1.5 : 2.5;
      scene.background?.set(preset === 'day' ? '#bed7e4' : preset === 'sunset' ? '#312033' : '#0a0f1f'); render();
    },
    setDebug(name, enabled) {
      if (name === 'environment') lightSample.visible = enabled;
      if (name === 'grid') grid.visible = enabled;
      if (name === 'reference') reference.visible = enabled;
      if (name === 'bounds') {
        if (enabled && instance && !boundsHelper) { boundsHelper = new THREE.BoxHelper(instance.object, 0xff6b8f); helpers.add(boundsHelper); }
        if (boundsHelper) boundsHelper.visible = enabled;
      }
      render();
    },
    dispose() { alive = false; cancelAnimationFrame(raf); observer.disconnect(); controls.dispose(); canvas.removeEventListener('keydown', keydown); clear(); disposeTree(helpers); renderer.dispose(); renderer.forceContextLoss(); canvas.remove(); },
  };
}
