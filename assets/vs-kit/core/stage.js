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
  const backdropCanvas = document.createElement('canvas'); backdropCanvas.width = 16; backdropCanvas.height = 512;
  const backdropContext = backdropCanvas.getContext('2d'), gradient = backdropContext.createLinearGradient(0, 0, 0, 512);
  gradient.addColorStop(0, '#101b30'); gradient.addColorStop(.55, '#253d50'); gradient.addColorStop(1, '#0b1426');
  backdropContext.fillStyle = gradient; backdropContext.fillRect(0, 0, 16, 512);
  const backdrop = new THREE.CanvasTexture(backdropCanvas); backdrop.colorSpace = THREE.SRGBColorSpace;
  scene.background = backdrop;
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
  const exhibition = new THREE.Group(); scene.add(exhibition);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, .04, 64), new THREE.MeshStandardMaterial({ color: '#283d51', roughness: .65, metalness: .25 })); disc.position.y = -.035;
  const trim = new THREE.Mesh(new THREE.TorusGeometry(1, .008, 6, 80), new THREE.MeshBasicMaterial({ color: '#22e3ff' })); trim.rotation.x = Math.PI / 2; trim.position.y = -.018;
  const shadowCanvas = document.createElement('canvas'); shadowCanvas.width = shadowCanvas.height = 128;
  const shadowContext = shadowCanvas.getContext('2d'), shadowGradient = shadowContext.createRadialGradient(64,64,4,64,64,64);
  shadowGradient.addColorStop(0,'rgba(2,6,18,.85)'); shadowGradient.addColorStop(.4,'rgba(2,6,18,.45)'); shadowGradient.addColorStop(1,'rgba(2,6,18,0)');
  shadowContext.fillStyle = shadowGradient; shadowContext.fillRect(0,0,128,128);
  const shadowTexture = new THREE.CanvasTexture(shadowCanvas);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(2,2), new THREE.MeshBasicMaterial({ map: shadowTexture, transparent: true, depthWrite: false })); shadow.rotation.x = -Math.PI / 2; shadow.position.y = -.009;
  exhibition.add(disc, trim, shadow);
  const grid = new THREE.GridHelper(20, 20, 0x31566a, 0x233248); grid.position.y = -0.008; grid.visible = false; helpers.add(grid);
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
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let instance, boundsHelper, playing = animate && !reducedMotion.matches, inView = true, ticking = false;
  let lightPreset = 'studio', presentation = 'studio', turntable = false, currentView = 'default';
  let speed = 1, t = 0, previous = 0, raf = 0, alive = true, lastReport = 0, frames = 0;
  let width = 1, height = 1;
  const materialStates = new Map();
  let wire = false, faulted = false;
  function resize() {
    const rect = container.getBoundingClientRect();
    const changed = Math.abs(width-rect.width)>1 || Math.abs(height-rect.height)>1;
    width = Math.max(1, rect.width); height = Math.max(1, rect.height);
    const scale = Math.min(1, maxWidth / width, maxHeight / height);
    renderer.setSize(Math.round(width * scale), Math.round(height * scale), false);
    canvas.style.width = '100%'; canvas.style.height = '100%';
    camera.aspect = width / height; camera.updateProjectionMatrix();
    if (instance && changed && currentView !== 'custom') frame(currentView); else render();
  }
  function frame(view = 'default') {
    currentView = view;
    const portrait = camera.aspect < 1 && instance?.anchors?.cameraPortrait;
    const preset = portrait || instance?.anchors?.cameraDefault;
    // Widen the lens instead of backing through a venue wall or roof.
    camera.fov = view === 'default' && preset && !portrait && camera.aspect < 1.35
      ? Math.min(68, 2 * Math.atan(Math.tan(21 * Math.PI / 180) * 1.35 / camera.aspect) * 180 / Math.PI) : 42;
    const radius = Math.max(.025, instance?.bounds?.radius || 3);
    const height = instance?.bounds?.height || 2;
    const target = vector(null, [0, height * .42, 0]);
    const angle = Math.min(camera.fov * Math.PI / 360, Math.atan(Math.tan(camera.fov * Math.PI / 360) * camera.aspect));
    const distance = Math.max(radius, height * .6) / Math.sin(angle) * 1.12;
    const directions = { front: [0, .15, 1], side: [1, .2, .05], top: [0, 1, .001], default: instance?.object?.name?.startsWith('prop-') ? [-1, .62, -1.3] : [1, .62, 1.3] };
    if (view === 'player' && instance?.anchors?.spawn) {
      const spawn = instance.anchors.cameraPlayer?.position ? vector(instance.anchors.cameraPlayer.position) : vector(instance.anchors.spawn).add(new THREE.Vector3(0, 1.65, 0));
      camera.position.copy(spawn);
      controls.target.copy(instance.anchors.cameraPlayer?.lookAt ? vector(instance.anchors.cameraPlayer.lookAt) : spawn.clone().add(new THREE.Vector3(0, 0, 20)));
    } else if (view === 'default' && preset?.position && preset?.lookAt) {
      controls.target.copy(vector(preset.lookAt));
      camera.position.copy(vector(preset.position));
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
    const groundRadius = Math.max(.12, Math.min(r * 1.25, instance.bounds?.height > r ? instance.bounds.height * .65 : r * 1.25));
    disc.scale.set(groundRadius, 1, groundRadius); trim.scale.setScalar(groundRadius); shadow.scale.set(groundRadius * .85, groundRadius * .85, 1);
    presentation = instance.anchors?.cameraDefault ? 'venue' : 'studio';
    exhibition.visible = presentation === 'studio';
    lightRig.visible = presentation === 'studio';
    scene.background = presentation === 'studio' ? backdrop : new THREE.Color('#0a0f1f');
    lightPreset = presentation === 'studio' ? 'studio' : 'asset';
    setWireframe(wire); frame();
  }
  function render() { if (alive) renderer.render(scene, camera); }
  function tick(now) {
    if (!alive) return;
    raf = requestAnimationFrame(tick);
    const dt = previous ? Math.min((now - previous) / 1000, .05) : 0; previous = now;
    if (faulted || !inView || document.hidden) return;
    ticking = true;
    try {
      if (turntable && presentation === 'studio' && !document.hidden && !reducedMotion.matches) rotate(dt * .10, 0);
      if (playing && !document.hidden) { t += dt * speed; instance?.update?.(dt * speed, t); }
      render(); frames++;
      if (now - lastReport > 400) { onFrame({ t, fps: frames * 1000 / (now - lastReport), triangles: renderer.info.render.triangles, drawCalls: renderer.info.render.calls }); lastReport = now; frames = 0; }
    } catch (error) { playing = false; faulted = true; onError(error); }
    finally { ticking = false; }
  }
  const orbitOffset = new THREE.Vector3(), orbitSpherical = new THREE.Spherical();
  function rotate(dx, dy) {
    const offset = orbitOffset.copy(camera.position).sub(controls.target);
    const spherical = orbitSpherical.setFromVector3(offset);
    spherical.theta += dx; spherical.phi = Math.max(.02, Math.min(Math.PI - .02, spherical.phi + dy));
    camera.position.copy(offset.setFromSpherical(spherical).add(controls.target)); controls.update(); if (!ticking) render();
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
  controls.addEventListener('change', () => { if (!ticking) render(); });
  const visibility = new IntersectionObserver(entries => { inView = entries[0].isIntersecting; }); visibility.observe(container);
  const observer = new ResizeObserver(resize); observer.observe(container); resize();
  if (animate) raf = requestAnimationFrame(tick);
  return {
    scene, camera, renderer, controls, helpers, canvas, exhibition,
    get instance() { return instance; }, get lightPreset() { return lightPreset; }, get time() { return t; }, get playing() { return playing; },
    set, clear, frame, render, resize, rotate, zoom, setWireframe,
    preserveView() { currentView = 'custom'; },
    setTurntable(value) { turntable = !!value; },
    setPresentation(value) { presentation = value; exhibition.visible = value === 'studio'; scene.background = value === 'studio' ? backdrop : new THREE.Color('#0a0f1f'); },
    setPlaying(value) { playing = !!value; previous = 0; },
    setSpeed(value) { speed = Math.max(.05, Math.min(4, Number(value) || 1)); },
    seek(value) { const next = Math.max(0, Number(value) || 0); instance?.update?.(Math.max(0, next - t), next); t = next; render(); },
    setLight(preset) {
      lightPreset = preset;
      lightRig.visible = presentation !== 'venue' && preset !== 'asset';
      fill.intensity = preset === 'day' ? 2 : 1.5;
      key.color.set(preset === 'sunset' ? 0xffb184 : 0xf5fbff);
      key.intensity = preset === 'night' ? 1.5 : 2.5;
      if (scene.background?.isColor) scene.background.set(preset === 'day' ? '#bed7e4' : preset === 'sunset' ? '#312033' : '#0a0f1f'); render();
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
    dispose() { alive = false; cancelAnimationFrame(raf); observer.disconnect(); visibility.disconnect(); controls.dispose(); canvas.removeEventListener('keydown', keydown); clear(); disposeTree(helpers); disposeTree(exhibition); backdrop.dispose(); renderer.dispose(); renderer.forceContextLoss(); canvas.remove(); },
  };
}
