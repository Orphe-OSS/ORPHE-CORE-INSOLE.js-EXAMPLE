// world.js — the street: a back street of a Japanese city at blue hour, stepping downhill.
//
// Presentation only. The rules (sim.js) never read anything back from here; everything is placed
// from the course description (course.js). The street runs toward -z (world z = -s).
// Almost all of the static scenery is merged into a handful of meshes (one per material).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ROAD_HALF, STEP_H, STEP_D, KICKER_H } from './course.js';
import { drawLogo } from './brand.js';

const SIDE_W = 2.6;                         // sidewalk width
const WALL_X = ROAD_HALF + SIDE_W;          // building line
const CURB_H = 0.15;
const FOG_COLOR = new THREE.Color(0x151033);
const JP = '"Hiragino Sans", "Hiragino Kaku Gothic ProN", "Noto Sans JP", "Yu Gothic UI", Meiryo, "IPAGothic", sans-serif';
const DISPLAY = '"Bebas Neue", "Arial Narrow", Impact, sans-serif';

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const c255 = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);
function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

// ---------------------------------------------------------------- a small mesh builder
// Quads with explicit UVs and vertex colours, collected per material and turned into one mesh.
class Batch {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.i = []; }
  /** p0..p3 counter-clockwise seen from the front. uv = [u0, v0, u1, v1]. */
  quad(p0, p1, p2, p3, uv = [0, 0, 1, 1], col = [1, 1, 1]) {
    const b = this.p.length / 3;
    const ax = p1[0] - p0[0], ay = p1[1] - p0[1], az = p1[2] - p0[2];
    const bx = p3[0] - p0[0], by = p3[1] - p0[1], bz = p3[2] - p0[2];
    let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    this.p.push(...p0, ...p1, ...p2, ...p3);
    for (let k = 0; k < 4; k++) { this.n.push(nx, ny, nz); this.c.push(col[0], col[1], col[2]); }
    this.uv.push(uv[0], uv[1], uv[2], uv[1], uv[2], uv[3], uv[0], uv[3]);
    this.i.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  /** Axis-aligned box; faces: string of the faces to make out of 'xXyYzZ' (lower = minus side). uvm = metres per texture repeat. */
  box(x0, y0, z0, x1, y1, z1, { faces = 'xXYzZ', uvm = 1, col = [1, 1, 1], uo = 0, vo = 0 } = {}) {
    const U = (a) => a / uvm + uo, V = (a) => a / uvm + vo;
    if (faces.includes('X')) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [U(-z1), V(y0), U(-z0), V(y1)], col);
    if (faces.includes('x')) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [U(z0), V(y0), U(z1), V(y1)], col);
    if (faces.includes('Z')) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [U(x0), V(y0), U(x1), V(y1)], col);
    if (faces.includes('z')) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [U(-x1), V(y0), U(-x0), V(y1)], col);
    if (faces.includes('Y')) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [U(x0), V(-z1), U(x1), V(-z0)], col);
    if (faces.includes('y')) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [U(x0), V(z0), U(x1), V(z1)], col);
  }
  get empty() { return this.i.length === 0; }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i);
    return g;
  }
  mesh(material, { cast = false, receive = false, order = 0 } = {}) {
    const m = new THREE.Mesh(this.geometry(), material);
    m.castShadow = cast; m.receiveShadow = receive; m.renderOrder = order;
    m.matrixAutoUpdate = false;
    return m;
  }
}
/** Give a three.js geometry a flat vertex colour (so round things can be merged into one mesh). */
function tinted(geo, hex, matrix) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  const c = new THREE.Color(hex);
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (matrix) g.applyMatrix4(matrix);
  return g;
}
const M = new THREE.Matrix4();
const at = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));

export function createWorld({ scene, renderer, course, quality = 'high' }) {
  const rng = mulberry32(20261209);
  const R = (a, b) => a + (b - a) * rng();
  const pick = (arr) => arr[Math.floor(rng() * arr.length)];
  const low = quality === 'low';
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const Y = (s) => course.stepY(s);
  const group = new THREE.Group();
  scene.add(group);

  function tex(canvas, { srgb = true, repeat = true, aniso = maxAniso } = {}) {
    const t = new THREE.CanvasTexture(canvas);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = aniso;
    return t;
  }

  scene.fog = new THREE.FogExp2(FOG_COLOR, 0.0058);

  // ---------------------------------------------------------------- lights
  const hemi = new THREE.HemisphereLight(0x6f7dff, 0x3b2a3a, 0.75);
  scene.add(hemi);
  // cool key from behind the camera: lights the skater's back and throws the shadow forward
  const KEY_DIR = new THREE.Vector3(-0.42, 0.78, 0.46).normalize();
  const key = new THREE.DirectionalLight(0xc9d6ff, 1.9);
  if (!low) {
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    const sc = key.shadow.camera;
    sc.left = -13; sc.right = 13; sc.top = 16; sc.bottom = -12; sc.near = 1; sc.far = 90;
    key.shadow.bias = -0.0006; key.shadow.normalBias = 0.03;
  }
  scene.add(key, key.target);
  // warm afterglow from the far end of the street: the glossy streak down the asphalt, rim light on everything
  const glow = new THREE.DirectionalLight(0xff8d4d, 1.5);
  scene.add(glow, glow.target);
  // one moving point light stands in for whichever street lamp is nearest
  const lampLight = new THREE.PointLight(0xffd9a0, 0, 16, 1.6);
  scene.add(lampLight);

  function focus(s, x, y) {
    key.target.position.set(x * 0.5, y, -s - 6);
    key.position.copy(key.target.position).addScaledVector(KEY_DIR, 45);
    key.target.updateMatrixWorld();
    glow.target.position.set(0, y, -s);
    glow.position.set(0.6, y + 5.5, -s - 30);
    glow.target.updateMatrixWorld();
  }
  focus(0, 0, 0);

  // ---------------------------------------------------------------- sky
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() { vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`,
    fragmentShader: /* glsl */`
      varying vec3 vDir; uniform float uTime;
      float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float noise(vec3 x) {
        vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
      }
      float fbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * noise(p); p *= 2.03; a *= 0.5; } return s; }
      void main() {
        vec3 d = normalize(vDir);
        float h = max(d.y, 0.0);
        // blue hour: navy overhead, violet in between, a band of orange where the sun went down (ahead, -z)
        vec3 zen = vec3(0.012, 0.02, 0.085);
        vec3 mid = vec3(0.07, 0.055, 0.24);
        vec3 hor = vec3(0.27, 0.11, 0.30);
        vec3 col = mix(hor, mid, smoothstep(0.0, 0.25, h));
        col = mix(col, zen, smoothstep(0.2, 0.9, h));
        vec2 hd = normalize(d.xz + 1e-5);
        float west = max(0.0, -hd.y);
        col += vec3(1.0, 0.42, 0.13) * pow(west, 3.0) * exp(-h * 7.5) * 1.15;
        col += vec3(1.0, 0.72, 0.35) * pow(west, 14.0) * exp(-h * 16.0) * 0.9;
        col += vec3(0.75, 0.2, 0.5) * pow(west, 1.4) * exp(-h * 3.6) * 0.34;
        // city haze
        col += vec3(0.11, 0.07, 0.17) * exp(-h * 6.0);
        // clouds lit from below by the afterglow
        float cl = fbm(vec3(d.xz / (h + 0.16) * 1.3, 2.0) + vec3(uTime * 0.005, 0.0, 0.0));
        cl = smoothstep(0.46, 0.82, cl) * smoothstep(0.015, 0.2, h) * (1.0 - smoothstep(0.45, 0.95, h));
        col = mix(col, col * 0.55 + mix(vec3(0.07, 0.06, 0.16), vec3(0.9, 0.36, 0.3), pow(west, 1.6) * exp(-h * 3.0)) * 0.6, cl * 0.75);
        // stars
        vec3 p = d * 170.0; vec3 ip = floor(p); vec3 fp = fract(p) - 0.5;
        float r = hash(ip);
        float tw = 0.65 + 0.35 * sin(uTime * (1.5 + r * 4.0) + r * 60.0);
        float star = step(0.9962, r) * (1.0 - smoothstep(0.0, 0.42, length(fp))) * tw;
        col += vec3(0.8, 0.88, 1.0) * star * smoothstep(0.12, 0.45, h) * (1.0 - cl) * 1.5;
        // a thin moon, high on the right
        vec3 md = normalize(vec3(0.5, 0.62, -0.6));
        float mdot = dot(d, md);
        float disc = smoothstep(0.99935, 0.9996, mdot);
        float cut = smoothstep(0.9993, 0.99965, dot(d, normalize(md + vec3(0.012, 0.006, 0.0))));
        col += vec3(1.0, 0.96, 0.88) * max(0.0, disc - cut) * 2.6;
        col += vec3(0.5, 0.55, 0.85) * pow(max(mdot, 0.0), 300.0) * 0.35;
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), skyMat);
  sky.frustumCulled = false; sky.renderOrder = -10;
  scene.add(sky);

  // far skyline: a ring of silhouettes with lit windows that travels with the camera
  const skyline = (() => {
    const W = 2048, H = 256;
    const c = makeCanvas(W, H), ctx = c.getContext('2d');
    ctx.clearRect(0, 0, W, H);
    for (let layer = 0; layer < 2; layer++) {
      let x = 0;
      while (x < W) {
        const w = 14 + rng() * 44, tall = rng() < 0.12;
        const h = (layer === 0 ? 40 : 22) + rng() * (tall ? 170 : 70) * (layer === 0 ? 1 : 0.6);
        ctx.fillStyle = layer === 0 ? 'rgb(22,18,48)' : 'rgb(11,10,28)';
        ctx.fillRect(x, H - h, w, h);
        const lit = layer === 0 ? 0.16 : 0.3;
        for (let wy = H - h + 4; wy < H - 4; wy += 5) {
          for (let wx = x + 3; wx < x + w - 3; wx += 4) {
            if (rng() < lit) {
              const warm = rng() < 0.7;
              ctx.fillStyle = warm ? `rgba(255,${190 + rng() * 50 | 0},${110 + rng() * 60 | 0},${0.5 + rng() * 0.5})` : `rgba(170,215,255,${0.4 + rng() * 0.5})`;
              ctx.fillRect(wx, wy, 2, 2.4);
            }
          }
        }
        x += w + (rng() < 0.25 ? rng() * 10 : 0);
      }
    }
    const t = tex(c, { aniso: 2 });
    t.repeat.set(3, 1);
    const m = new THREE.Mesh(
      new THREE.CylinderGeometry(620, 620, 130, 48, 1, true),
      new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.BackSide, fog: false, depthWrite: false, color: new THREE.Color(1.5, 1.5, 1.5) }),
    );
    m.renderOrder = -9; m.frustumCulled = false;
    scene.add(m);
    return m;
  })();

  // ---------------------------------------------------------------- textures
  function asphaltCanvases() {
    const S = low ? 256 : 512;
    const c = makeCanvas(S, S), ctx = c.getContext('2d');
    const rc = makeCanvas(S, S), rctx = rc.getContext('2d');
    const img = ctx.createImageData(S, S), d = img.data;
    const rimg = rctx.createImageData(S, S), rd = rimg.data;
    // smooth blobs: where the street is wet
    const blobs = [];
    for (let i = 0; i < 22; i++) blobs.push([rng() * S, rng() * S, (0.05 + rng() * 0.12) * S, rng() < 0.6 ? 1 : 0.5]);
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const i = (y * S + x) * 4;
        let n = (rng() - 0.5) * 26;
        const r = rng();
        if (r < 0.05) n += 30 * rng(); else if (r < 0.1) n -= 20 * rng();
        let wet = 0;
        for (const b of blobs) {
          let dx = Math.abs(x - b[0]), dy = Math.abs(y - b[1]);
          dx = Math.min(dx, S - dx); dy = Math.min(dy, S - dy);
          const q = 1 - (dx * dx + dy * dy * 0.45) / (b[2] * b[2]);
          if (q > 0) wet = Math.max(wet, q * q * (3 - 2 * q) * b[3]);
        }
        const dark = 1 - wet * 0.2;
        d[i] = c255((36 + n) * dark); d[i + 1] = c255((38 + n) * dark); d[i + 2] = c255((47 + n * 1.05) * dark); d[i + 3] = 255;
        const rough = c255(178 + (rng() - 0.5) * 50 - wet * 128);
        rd[i] = rd[i + 1] = rd[i + 2] = rough; rd[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    rctx.putImageData(rimg, 0, 0);
    // cracks and a patched repair
    ctx.strokeStyle = 'rgba(8,8,12,0.75)'; ctx.lineWidth = 1.2;
    for (let k = 0; k < 7; k++) {
      let x = rng() * S, y = rng() * S;
      ctx.beginPath(); ctx.moveTo(x, y);
      for (let j = 0; j < 18; j++) { x += (rng() - 0.5) * 26; y += rng() * 20; ctx.lineTo(x, y); }
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(20,20,26,0.45)'; ctx.fillRect(S * 0.12, S * 0.55, S * 0.3, S * 0.2);
    return [c, rc];
  }
  function paverCanvas() {
    const S = 256, c = makeCanvas(S, S), ctx = c.getContext('2d');
    ctx.fillStyle = '#2a2a33'; ctx.fillRect(0, 0, S, S);
    const n = 4, t = S / n;
    for (let y = 0; y < n; y++) for (let x = 0; x < n * 2; x++) {
      const v = 58 + rng() * 22;
      ctx.fillStyle = `rgb(${v},${v + 1},${v + 9})`;
      ctx.fillRect(x * t / 2 + (y % 2 ? t / 4 : 0) + 1.5, y * t + 1.5, t / 2 - 3, t - 3);
    }
    const img = ctx.getImageData(0, 0, S, S), d = img.data;
    for (let i = 0; i < d.length; i += 4) { const k = (rng() - 0.5) * 16; d[i] = c255(d[i] + k); d[i + 1] = c255(d[i + 1] + k); d[i + 2] = c255(d[i + 2] + k); }
    ctx.putImageData(img, 0, 0);
    return c;
  }
  function concreteCanvas() {
    const S = 256, c = makeCanvas(S, S), ctx = c.getContext('2d');
    const img = ctx.createImageData(S, S), d = img.data;
    for (let i = 0; i < S * S; i++) {
      let n = (rng() - 0.5) * 22; if (rng() < 0.04) n -= 26 * rng();
      d[i * 4] = c255(118 + n); d[i * 4 + 1] = c255(118 + n); d[i * 4 + 2] = c255(128 + n); d[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    ctx.fillStyle = 'rgba(30,30,40,0.25)';
    for (let k = 0; k < 9; k++) ctx.fillRect(rng() * S, 0, 2 + rng() * 5, S);
    return c;
  }

  // Facades: one tile = 19.2 m x 19.2 m (6 floors x 8 bays). Albedo + a low-res map of the lit windows.
  const FTILE = 19.2;
  function facadeCanvases(kind) {
    const S = low ? 512 : 1024, E = 256;
    const c = makeCanvas(S, S), ctx = c.getContext('2d');
    const e = makeCanvas(E, E), ectx = e.getContext('2d');
    ectx.fillStyle = '#000'; ectx.fillRect(0, 0, E, E);
    const pal = {
      concrete: ['#4a4c5c', '#3a3c4a', '#17181f'],
      tile: ['#5a3f3a', '#4a332f', '#1a1414'],
      glass: ['#1b2740', '#22304c', '#0d1422'],
      metal: ['#2d3340', '#252a35', '#12151c'],
      plaster: ['#6a6772', '#55535e', '#1b1b22'],
    }[kind];
    ctx.fillStyle = pal[0]; ctx.fillRect(0, 0, S, S);
    // surface pattern
    const img = ctx.getImageData(0, 0, S, S), d = img.data;
    for (let i = 0; i < d.length; i += 4) { const k = (rng() - 0.5) * 12; d[i] = c255(d[i] + k); d[i + 1] = c255(d[i + 1] + k); d[i + 2] = c255(d[i + 2] + k); }
    ctx.putImageData(img, 0, 0);
    if (kind === 'tile') { ctx.strokeStyle = 'rgba(0,0,0,0.22)'; ctx.lineWidth = 1; for (let y = 0; y < S; y += S / 96) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(S, y); ctx.stroke(); } }
    if (kind === 'metal') { ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 1; for (let x = 0; x < S; x += S / 64) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, S); ctx.stroke(); } }
    const floors = 6, bays = 8, fh = S / floors, bw = S / bays;
    for (let f = 0; f < floors; f++) {
      for (let b = 0; b < bays; b++) {
        const x = b * bw, y = f * fh;
        let wx, wy, ww, wh;
        if (kind === 'glass') { wx = x + 2; wy = y + 3; ww = bw - 4; wh = fh - 6; }
        else if (kind === 'plaster') { wx = x + bw * 0.14; wy = y + fh * 0.2; ww = bw * 0.72; wh = fh * 0.62; }
        else if (kind === 'metal') { if ((b + f) % 3 === 0) continue; wx = x + bw * 0.25; wy = y + fh * 0.28; ww = bw * 0.5; wh = fh * 0.36; }
        else { wx = x + bw * 0.2; wy = y + fh * 0.24; ww = bw * 0.6; wh = fh * 0.5; }
        // frame + dark glass with a hint of sky
        ctx.fillStyle = pal[2]; ctx.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);
        const g = ctx.createLinearGradient(0, wy, 0, wy + wh);
        g.addColorStop(0, kind === 'glass' ? '#2b3c66' : '#1c2540'); g.addColorStop(1, '#0c101c');
        ctx.fillStyle = g; ctx.fillRect(wx, wy, ww, wh);
        if (kind !== 'glass') { ctx.fillStyle = pal[2]; ctx.fillRect(wx + ww / 2 - 1, wy, 2, wh); }
        const litP = kind === 'glass' ? 0.22 : kind === 'metal' ? 0.2 : 0.36;
        if (rng() < litP) {
          const warm = rng() < (kind === 'glass' ? 0.35 : 0.75);
          const col = warm ? [255, 196 + rng() * 40, 120 + rng() * 50] : [190, 225, 255];
          const k = 0.55 + rng() * 0.45;
          ctx.fillStyle = `rgba(${col[0] | 0},${col[1] | 0},${col[2] | 0},${0.85 * k})`;
          ctx.fillRect(wx, wy, ww, wh);
          // a curtain or a blind in some
          if (rng() < 0.5) { ctx.fillStyle = 'rgba(40,20,10,0.35)'; ctx.fillRect(wx, wy, ww * (0.2 + rng() * 0.4), wh); }
          ectx.fillStyle = `rgb(${col[0] * k | 0},${col[1] * k | 0},${col[2] * k | 0})`;
          const q = E / S;
          ectx.fillRect(wx * q, wy * q, ww * q, wh * q);
        }
        if (kind === 'plaster' || kind === 'concrete') {
          // balcony rail / sill
          ctx.fillStyle = kind === 'plaster' ? '#8a8894' : '#2c2e3a';
          ctx.fillRect(x + 2, wy + wh + fh * 0.04, bw - 4, fh * 0.09);
        }
        if (kind === 'tile' && rng() < 0.3) { ctx.fillStyle = '#8f949c'; ctx.fillRect(wx + ww * 0.55, wy + wh + 3, ww * 0.4, fh * 0.12); }   // air conditioner
      }
      // floor line
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(0, f * fh, S, 2);
      if (kind === 'plaster') {
        // open corridor light strip
        ctx.fillStyle = 'rgba(255,236,190,0.16)'; ctx.fillRect(0, f * fh + fh * 0.9, S, fh * 0.05);
      }
    }
    // rain streaks
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    for (let k = 0; k < 40; k++) ctx.fillRect(rng() * S, rng() * S, 1 + rng() * 2, 20 + rng() * 120);
    return [c, e];
  }

  // Signs: one atlas. 32 tall signs (projecting from the walls, read top to bottom) and 16 wide ones.
  const SIGN_V = [
    'ラーメン', '居酒屋', 'カラオケ', '古着屋', '珈琲', 'レコード', '銭湯', '焼鳥', '寿司', 'くすり', '古本', 'ホテル',
    'スナック', '酒', 'ゲーム', '楽器', 'カレー', '餃子', 'スケート', 'サウナ', '花', '写真館', '劇場', '喫茶',
    'LIVE', 'BAR', 'CAFE', 'SKATE', 'ORPHE', 'CORE', '24H', 'OPEN',
  ];
  const SIGN_H = [
    'SKATE SHOP', 'らーめん 夜鳴き', 'RECORDS', 'ORPHE CORE', 'VINTAGE 古着', 'COFFEE & BAR', '大衆酒場', 'ARCADE',
    'LIVE HOUSE', 'NOODLE STAND', 'MOVE TO PLAY', 'お好み焼', 'BOOKS 古本', 'SUPER VIRTUAL', '銭湯 ゆ', 'CURRY',
  ];
  const NEON = ['#ff3d6e', '#22e3ff', '#b6ff3c', '#ffd34d', '#ff8a2a', '#c77dff', '#ffffff', '#4dffb8'];
  const signCells = { v: [], h: [] };
  function signAtlas() {
    const S = 2048, c = makeCanvas(S, S), ctx = c.getContext('2d');
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, S, S);
    const panel = (x, y, w, h, text, vertical) => {
      const neon = rng() < 0.45;
      const col = pick(NEON);
      const pad = 8;
      if (neon) {
        ctx.fillStyle = '#07070f'; ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
        ctx.strokeStyle = col; ctx.lineWidth = 5; ctx.shadowColor = col; ctx.shadowBlur = 16;
        ctx.strokeRect(x + pad, y + pad, w - pad * 2, h - pad * 2);
        ctx.strokeRect(x + pad, y + pad, w - pad * 2, h - pad * 2);
      } else {
        const bg = pick(['#f4f0e2', '#ffd94a', '#e8352e', '#1f7ae0', '#12a05a', '#f4f0e2', '#ff8a2a', '#141414']);
        const g = ctx.createLinearGradient(x, y, x + w, y + h);
        g.addColorStop(0, bg); g.addColorStop(1, bg);
        ctx.fillStyle = g; ctx.fillRect(x + 3, y + 3, w - 6, h - 6);
        ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 3; ctx.shadowBlur = 0; ctx.strokeRect(x + 5, y + 5, w - 10, h - 10);
        ctx._ink = ['#f4f0e2', '#ffd94a'].includes(bg) ? pick(['#101010', '#c8201c', '#12306e']) : '#ffffff';
      }
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const chars = [...text];
      const latin = /^[\x20-\x7e]+$/.test(text);
      const face = latin ? DISPLAY : JP;
      const weight = latin ? '400' : '900';
      if (text === 'ORPHE' || text === 'ORPHE CORE') {
        // the ORPHE logo itself (shared artwork) instead of lettering: neon tube or painted, like the other signs
        const ink = neon ? '#ffffff' : ctx._ink, glow = neon ? col : null;
        if (vertical) drawLogo(ctx, x + w / 2, y + h / 2, h - pad * 7, { part: 'full', color: ink, glow, rotate: Math.PI / 2 });
        else {
          const lw = 262, size = 66, gap = 26;
          ctx.font = `400 ${size}px ${DISPLAY}`;
          const tw = ctx.measureText('CORE').width, x0 = x + (w - (lw + gap + tw)) / 2;
          drawLogo(ctx, x0 + lw / 2, y + h / 2, lw, { part: 'full', color: ink, glow });
          ctx.textAlign = 'left';
          const cy = y + h / 2 + size * 0.05;
          if (neon) { ctx.shadowColor = col; ctx.shadowBlur = 20; ctx.fillStyle = col; ctx.fillText('CORE', x0 + lw + gap, cy); ctx.shadowBlur = 6; ctx.fillStyle = '#ffffff'; ctx.globalAlpha = 0.85; ctx.fillText('CORE', x0 + lw + gap, cy); ctx.globalAlpha = 1; }
          else { ctx.shadowBlur = 0; ctx.fillStyle = ink; ctx.fillText('CORE', x0 + lw + gap, cy); }
          ctx.textAlign = 'center';
        }
      } else if (vertical) {
        const n = chars.length;
        const size = Math.min(w - pad * 3.4, (h - pad * 4) / n) * (latin ? 1.12 : 0.96);
        ctx.font = `${weight} ${size}px ${face}`;
        const stepY = (h - pad * 4) / n;
        chars.forEach((ch, i) => {
          const cx = x + w / 2, cy = y + pad * 2 + stepY * (i + 0.5) + (latin ? size * 0.04 : 0);
          if (neon) { ctx.shadowColor = col; ctx.shadowBlur = 18; ctx.fillStyle = col; ctx.fillText(ch, cx, cy); ctx.shadowBlur = 6; ctx.fillStyle = '#ffffff'; ctx.globalAlpha = 0.85; ctx.fillText(ch, cx, cy); ctx.globalAlpha = 1; }
          else { ctx.shadowBlur = 0; ctx.fillStyle = ctx._ink; ctx.fillText(ch, cx, cy); }
        });
      } else {
        let size = h - pad * 5;
        ctx.font = `${weight} ${size}px ${face}`;
        const tw = ctx.measureText(text).width;
        if (tw > w - pad * 5) { size *= (w - pad * 5) / tw; ctx.font = `${weight} ${size}px ${face}`; }
        const cx = x + w / 2, cy = y + h / 2 + (latin ? size * 0.05 : 0);
        if (neon) { ctx.shadowColor = col; ctx.shadowBlur = 20; ctx.fillStyle = col; ctx.fillText(text, cx, cy); ctx.shadowBlur = 6; ctx.fillStyle = '#ffffff'; ctx.globalAlpha = 0.85; ctx.fillText(text, cx, cy); ctx.globalAlpha = 1; }
        else { ctx.shadowBlur = 0; ctx.fillStyle = ctx._ink; ctx.fillText(text, cx, cy); }
      }
      ctx.shadowBlur = 0;
      return { neon, col };
    };
    // tall: 16 x 2, each 128 x 512
    SIGN_V.forEach((t, i) => {
      const x = (i % 16) * 128, y = Math.floor(i / 16) * 512;
      const info = panel(x, y, 128, 512, t, true);
      signCells.v.push({ uv: [x / S, 1 - (y + 512) / S, (x + 128) / S, 1 - y / S], ...info });
    });
    // wide: 4 x 4, each 512 x 256 (drawn 512 x 192, centred)
    SIGN_H.forEach((t, i) => {
      const x = (i % 4) * 512, y = 1024 + Math.floor(i / 4) * 256;
      const info = panel(x, y, 512, 192, t, false);
      signCells.h.push({ uv: [x / S, 1 - (y + 192) / S, (x + 512) / S, 1 - y / S], ...info });
    });
    return c;
  }

  // Shop fronts: 8 designs, 512 x 512 each = 6.4 m x 3.4 m.
  function shopAtlas() {
    const W = 2048, H = 1024, c = makeCanvas(W, H), ctx = c.getContext('2d');
    for (let i = 0; i < 8; i++) {
      const x = (i % 4) * 512, y = Math.floor(i / 4) * 512;
      const wall = pick(['#1a1820', '#231c1a', '#14181f', '#201a24']);
      ctx.fillStyle = wall; ctx.fillRect(x, y, 512, 512);
      const shut = i === 3 || i === 6;
      if (shut) {
        // closed shutter with paint on it
        ctx.fillStyle = '#3a3d46'; ctx.fillRect(x + 30, y + 90, 452, 400);
        ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 2;
        for (let yy = y + 100; yy < y + 490; yy += 12) { ctx.beginPath(); ctx.moveTo(x + 30, yy); ctx.lineTo(x + 482, yy); ctx.stroke(); }
        ctx.font = `900 120px ${DISPLAY}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = pick(['rgba(255,61,110,0.55)', 'rgba(34,227,255,0.5)', 'rgba(182,255,60,0.5)']);
        const word = pick(['SK8', 'MOVE', 'ORPHE', 'PLAY']);
        if (word === 'ORPHE') drawLogo(ctx, x + 256, y + 300, 330, { part: 'full', color: ctx.fillStyle, rotate: -0.12 });
        else { ctx.save(); ctx.translate(x + 256, y + 300); ctx.rotate(-0.12); ctx.fillText(word, 0, 0); ctx.restore(); }
        // a tag in the corner: the ORPHE loop mark in white spray (outline first, like a quick throw-up)
        if (i === 6) {
          drawLogo(ctx, x + 388, y + 432, 132, { part: 'mark', color: 'rgba(244,240,230,0.2)', rotate: -0.08 });
          drawLogo(ctx, x + 388, y + 432, 132, { part: 'mark', color: 'rgba(244,240,230,0.85)', rotate: -0.08, outline: 9 });
        }
      } else {
        // glass front with a warm interior
        const warm = pick([[255, 190, 110], [255, 214, 150], [255, 150, 90], [200, 230, 255], [255, 120, 150]]);
        const g = ctx.createLinearGradient(0, y + 90, 0, y + 490);
        g.addColorStop(0, `rgb(${warm[0]},${warm[1]},${warm[2]})`);
        g.addColorStop(1, `rgb(${warm[0] * 0.5 | 0},${warm[1] * 0.42 | 0},${warm[2] * 0.4 | 0})`);
        ctx.fillStyle = g; ctx.fillRect(x + 26, y + 92, 460, 398);
        // shelves, bottles, people as silhouettes
        ctx.fillStyle = 'rgba(40,20,10,0.55)';
        for (let k = 0; k < 3; k++) ctx.fillRect(x + 40, y + 150 + k * 70, 300, 6);
        for (let k = 0; k < 26; k++) { const bx = x + 46 + rng() * 285, by = y + 150 + Math.floor(rng() * 3) * 70; ctx.fillRect(bx, by - 14 - rng() * 22, 7 + rng() * 6, 14 + rng() * 22); }
        ctx.fillStyle = 'rgba(20,10,10,0.75)';
        for (let k = 0; k < 3; k++) { const px = x + 80 + rng() * 300, ph = 150 + rng() * 40; ctx.beginPath(); ctx.arc(px, y + 490 - ph, 20, 0, 7); ctx.fill(); ctx.fillRect(px - 26, y + 490 - ph + 16, 52, ph); }
        // mullions and the door
        ctx.fillStyle = '#0d0d12';
        ctx.fillRect(x + 20, y + 86, 472, 8); ctx.fillRect(x + 20, y + 86, 8, 410); ctx.fillRect(x + 484, y + 86, 8, 410);
        ctx.fillRect(x + 352, y + 92, 7, 400); ctx.fillRect(x + 20, y + 488, 472, 24);
        if (i % 2 === 0) {
          // noren curtain
          const nc = pick(['#1b2d6b', '#8a1c1c', '#f0ece0', '#143d2c']);
          for (let k = 0; k < 4; k++) { ctx.fillStyle = nc; ctx.fillRect(x + 364 + k * 30, y + 96, 27, 120); }
          ctx.fillStyle = nc === '#f0ece0' ? '#111' : '#f4f0e2'; ctx.font = `900 30px ${JP}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          [...pick(['酒処', '麺処', '湯', '珈琲'])].forEach((ch, k, a) => ctx.fillText(ch, x + 424 - (a.length - 1) * 30 + k * 60, y + 150));
        }
      }
      // awning
      const ac = pick(['#c8302a', '#1f5fb0', '#1d7a4c', '#d9a21b', '#7a3db0', '#22262e']);
      ctx.fillStyle = ac; ctx.fillRect(x + 8, y + 40, 496, 50);
      ctx.fillStyle = 'rgba(255,255,255,0.16)'; for (let k = 0; k < 8; k++) ctx.fillRect(x + 8 + k * 62, y + 40, 31, 50);
      ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(x + 8, y + 88, 496, 5);
      ctx.fillStyle = '#0c0c10'; ctx.fillRect(x, y, 512, 38);
    }
    return c;
  }

  // Road paint: [u0, v0, u1, v1] cells in a 1024 x 1024 atlas.
  const PAINT = {};
  function paintAtlas() {
    const S = 1024, c = makeCanvas(S, S), ctx = c.getContext('2d');
    ctx.clearRect(0, 0, S, S);
    const cell = (name, x, y, w, h, draw) => { ctx.save(); ctx.translate(x, y); draw(w, h); ctx.restore(); PAINT[name] = [x / S, 1 - (y + h) / S, (x + w) / S, 1 - y / S]; };
    cell('white', 0, 0, 64, 64, (w, h) => { ctx.fillStyle = '#e9e7df'; ctx.fillRect(0, 0, w, h); });
    cell('yellow', 64, 0, 64, 64, (w, h) => { ctx.fillStyle = '#e0b83c'; ctx.fillRect(0, 0, w, h); });
    cell('checker', 128, 0, 128, 64, (w, h) => { for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) { ctx.fillStyle = (i + j) % 2 ? '#e9e7df' : '#111'; ctx.fillRect(i * 16, j * 16, 16, 16); } });
    cell('stop', 0, 64, 256, 640, (w, h) => {
      ctx.fillStyle = '#e9e7df'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `900 190px ${JP}`;
      [...'止まれ'].forEach((ch, i) => { ctx.save(); ctx.translate(w / 2, 110 + i * 210); ctx.scale(1, 1.05); ctx.fillText(ch, 0, 0); ctx.restore(); });
    });
    cell('arrow', 256, 64, 192, 640, (w, h) => {
      ctx.fillStyle = '#e9e7df';
      ctx.beginPath(); ctx.moveTo(w / 2, 10); ctx.lineTo(w - 12, 250); ctx.lineTo(w / 2 + 28, 250); ctx.lineTo(w / 2 + 28, h - 10); ctx.lineTo(w / 2 - 28, h - 10); ctx.lineTo(w / 2 - 28, 250); ctx.lineTo(12, 250); ctx.closePath(); ctx.fill();
    });
    cell('chev', 448, 64, 256, 256, (w, h) => {
      ctx.strokeStyle = '#b6ff3c'; ctx.lineWidth = 34; ctx.lineJoin = 'miter';
      for (let k = 0; k < 2; k++) { ctx.beginPath(); ctx.moveTo(26, 120 + k * 110); ctx.lineTo(w / 2, 30 + k * 110); ctx.lineTo(w - 26, 120 + k * 110); ctx.stroke(); }
    });
    cell('ollie', 448, 320, 512, 192, (w, h) => {
      ctx.fillStyle = '#b6ff3c'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `400 190px ${DISPLAY}`;
      ctx.fillText('OLLIE', w / 2, h / 2 + 10);
    });
    cell('skate', 448, 512, 512, 192, (w, h) => {
      ctx.fillStyle = '#e9e7df'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `400 170px ${DISPLAY}`;
      ctx.fillText('SK8 LANE', w / 2, h / 2 + 10);
    });
    cell('finish', 0, 704, 1024, 192, (w, h) => {
      ctx.fillStyle = '#e9e7df'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `400 200px ${DISPLAY}`;
      ctx.fillText('F I N I S H', w / 2, h / 2 + 12);
    });
    // the ORPHE loop mark as a stencil (start box and the run-out after the finish)
    cell('orphe', 704, 72, 320, 240, (w, h) => { drawLogo(ctx, w / 2, h / 2, w - 16, { part: 'mark', color: '#e9e7df' }); });
    // wear: knock little holes into everything
    ctx.globalCompositeOperation = 'destination-out';
    for (let k = 0; k < 5200; k++) { ctx.fillStyle = `rgba(0,0,0,${0.3 + rng() * 0.6})`; ctx.fillRect(rng() * S, rng() * S, 1 + rng() * 4, 1 + rng() * 3); }
    ctx.globalCompositeOperation = 'source-over';
    return c;
  }

  function glowCanvas() {
    const S = 128, c = makeCanvas(S, S), ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.42)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
    return c;
  }

  const [asphC, asphR] = asphaltCanvases();
  const asphaltMat = new THREE.MeshStandardMaterial({ map: tex(asphC), roughnessMap: tex(asphR, { srgb: false }), roughness: 1, metalness: 0.0, vertexColors: true });
  const paverMat = new THREE.MeshStandardMaterial({ map: tex(paverCanvas()), roughness: 0.82, vertexColors: true });
  const concreteMat = new THREE.MeshStandardMaterial({ map: tex(concreteCanvas()), roughness: 0.78, vertexColors: true });
  const paintTex = tex(paintAtlas(), { repeat: false });
  const paintMat = new THREE.MeshStandardMaterial({ map: paintTex, transparent: true, roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false, vertexColors: true });
  const signTex = tex(signAtlas(), { repeat: false });
  const signMat = new THREE.MeshBasicMaterial({ map: signTex, color: new THREE.Color(2.1, 2.1, 2.1), side: THREE.DoubleSide, vertexColors: true });
  const shopMat = new THREE.MeshBasicMaterial({ map: tex(shopAtlas(), { repeat: false }), color: new THREE.Color(1.25, 1.25, 1.25), vertexColors: true });
  const glowTex = tex(glowCanvas(), { repeat: false, aniso: 1 });
  const decalMat = new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const plainMat = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.1, vertexColors: true });       // poles, frames, props
  const metalMat = new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.75, vertexColors: true });
  const emitMat = new THREE.MeshBasicMaterial({ vertexColors: true });                                           // anything that is its own light

  const B = {
    road: new Batch(), walk: new Batch(), conc: new Batch(), paint: new Batch(), sign: new Batch(), shop: new Batch(),
    decal: new Batch(), plain: new Batch(), emit: new Batch(),
  };
  const round = { plain: [], metal: [], emit: [] };   // three.js geometries, vertex-coloured
  const lampSpots = [];                               // street lamps, for the moving point light

  /** A soft pool / streak of light on the ground. */
  function pool(x, s, w, l, col, y = null) {
    const yy = (y ?? Y(s)) + 0.012, z = -s;
    B.decal.quad([x - w / 2, yy, z + l / 2], [x + w / 2, yy, z + l / 2], [x + w / 2, yy, z - l / 2], [x - w / 2, yy, z - l / 2], [0, 0, 1, 1], col);
  }

  // ---------------------------------------------------------------- street: asphalt, sidewalks, paint
  for (const f of course.flats) {
    const z0 = -f.s0, z1 = -f.s1, y = f.y;
    B.road.quad([-ROAD_HALF, y, z0], [ROAD_HALF, y, z0], [ROAD_HALF, y, z1], [-ROAD_HALF, y, z1], [-ROAD_HALF / 6, f.s0 / 6, ROAD_HALF / 6, f.s1 / 6]);
    for (const side of [-1, 1]) {
      const xa = side * ROAD_HALF, xb = side * WALL_X;
      const x0 = Math.min(xa, xb), x1 = Math.max(xa, xb);
      B.walk.box(x0, y - 0.2, z1, x1, y + CURB_H, z0, { faces: side > 0 ? 'xY' : 'XY', uvm: 1.6 });
      // kerb stone: a lighter strip along the edge
      const kx0 = side > 0 ? xa : xa - 0.16, kx1 = side > 0 ? xa + 0.16 : xa;
      B.conc.box(kx0, y - 0.05, z1, kx1, y + CURB_H + 0.004, z0, { faces: side > 0 ? 'xY' : 'XY', uvm: 2, col: [0.85, 0.85, 0.9] });
      // tactile paving strip
      const tx = side * (ROAD_HALF + 0.75);
      B.paint.quad([tx - 0.15, y + CURB_H + 0.006, z0], [tx + 0.15, y + CURB_H + 0.006, z0], [tx + 0.15, y + CURB_H + 0.006, z1], [tx - 0.15, y + CURB_H + 0.006, z1], PAINT.yellow, [0.75, 0.7, 0.5]);
      // edge line
      const ex = side * (ROAD_HALF - 0.35);
      B.paint.quad([ex - 0.07, y + 0.006, z0], [ex + 0.07, y + 0.006, z0], [ex + 0.07, y + 0.006, z1], [ex - 0.07, y + 0.006, z1], PAINT.white, [0.8, 0.8, 0.8]);
    }
  }
  const flatAt = (s) => course.flats.find((f) => s >= f.s0 && s <= f.s1);
  function paint(name, x, s, w, l, col = [0.85, 0.85, 0.85], rot = false) {
    const f = flatAt(s - l / 2) && flatAt(s + l / 2);
    if (!f) return;
    const y = Y(s) + 0.007, z = -s;
    // texture's top (v1) is toward the far end of the street so the rider reads it the right way up
    if (!rot) B.paint.quad([x - w / 2, y, z + l / 2], [x + w / 2, y, z + l / 2], [x + w / 2, y, z - l / 2], [x - w / 2, y, z - l / 2], PAINT[name], col);
    else B.paint.quad([x - w / 2, y, z - l / 2], [x - w / 2, y, z + l / 2], [x + w / 2, y, z + l / 2], [x + w / 2, y, z - l / 2], PAINT[name], col);
  }
  const blocked = (s, pad = 2) => course.obstacles.some((o) => s > o.s0 - pad - 6 && s < (o.s1 ?? o.s0) + pad + (o.gap ? 8 : 0));
  // centre dashes (not through the obstacles)
  for (let s = -30; s < course.len + 80; s += 7) if (!blocked(s + 1.5)) paint('yellow', 0, s + 1.5, 0.14, 3, [0.8, 0.75, 0.6]);
  // zebra crossings with 止まれ before them
  const crossings = course.short ? [18, 126] : [20, 172, 322, 462];
  for (const cs of crossings) {
    for (let x = -ROAD_HALF + 0.7; x < ROAD_HALF - 0.5; x += 0.95) paint('white', x, cs, 0.48, 3.4, [0.82, 0.82, 0.82]);
    paint('stop', -2.3, cs - 7.5, 1.5, 4.4, [0.8, 0.8, 0.8]);
    paint('arrow', 2.3, cs + 8, 1.0, 4.2, [0.75, 0.75, 0.75]);
  }
  // start line, finish line
  paint('checker', 0, 0.3, ROAD_HALF * 2, 0.9, [1, 1, 1], false);
  paint('checker', 0, course.len, ROAD_HALF * 2, 1.4, [1.2, 1.2, 1.2], false);
  paint('finish', 0, course.len - 5.5, 7.2, 1.9, [1.1, 1.1, 1.1]);
  paint('skate', 0, 12, 4.6, 1.6, [0.7, 0.7, 0.7]);
  // ORPHE's loop mark on the asphalt: in front of the start gate (stretched along the street like any road marking,
  // so it reads from the rider's low camera), and where the run ends (the result camera circles it)
  paint('orphe', 0, 5.4, 2.6, 3.0, [0.55, 0.55, 0.55]);
  paint('orphe', 0, course.len + 9, 4.2, 3.7, [0.8, 0.8, 0.8]);

  // ---------------------------------------------------------------- stairs
  for (const st of course.stairs) {
    for (let i = 0; i < st.steps; i++) {
      const za = -(st.s0 + i * STEP_D), zb = -(st.s0 + (i + 1) * STEP_D);
      const top = st.yTop - (i + 1) * STEP_H;
      // riser (faces the camera coming down? no: faces away, so it is the tread and nosing that read) + tread
      B.conc.box(-WALL_X, st.yBottom - 0.3, zb, WALL_X, top, za, { faces: 'YZ', uvm: 2.2, col: i % 2 ? [0.74, 0.74, 0.8] : [0.84, 0.84, 0.9] });
      // yellow nosing so the edge of every step shows from above
      const y = top + 0.004;
      B.paint.quad([-WALL_X, y, za], [WALL_X, y, za], [WALL_X, y, za - 0.06], [-WALL_X, y, za - 0.06], PAINT.yellow, [0.9, 0.8, 0.35]);
    }
    // the top edge: a bright line and chevrons that say "pop here"
    const y = st.yTop + 0.008;
    B.paint.quad([-ROAD_HALF, y, -st.s0 + 0.5], [ROAD_HALF, y, -st.s0 + 0.5], [ROAD_HALF, y, -st.s0 + 0.32], [-ROAD_HALF, y, -st.s0 + 0.32], PAINT.yellow, [1.3, 1.2, 0.5]);
    for (const cx of [-2.6, 0, 2.6]) if (st.railX === null || Math.abs(cx - st.railX) > 1.2) paint('chev', cx, st.s0 - 2.6, 1.5, 1.9, [0.9, 1.1, 0.45]);
    // handrail
    if (st.rail) {
      const r = st.rail, x = r.x;
      const pts = [[r.s0 - 0.25, st.yTop + r.h], [st.s1, st.yBottom + r.h], [r.s1, st.yBottom + r.h]];
      for (let k = 0; k < 2; k++) {
        const [sa, ya] = pts[k], [sb, yb] = pts[k + 1];
        const len = Math.hypot(sb - sa, yb - ya), ang = Math.atan2(ya - yb, sb - sa);
        const tube = new THREE.CylinderGeometry(0.045, 0.045, len, 10);
        round.metal.push(tinted(tube, 0xffc933, at(x, (ya + yb) / 2, -(sa + sb) / 2, Math.PI / 2 - ang, 0, 0)));
      }
      // posts
      const posts = [r.s0 - 0.2, st.s0 + st.run * 0.5, st.s1, st.s1 + 2.3, r.s1 - 0.05];
      for (const ps of posts) {
        const top = r.top(Math.max(ps, r.s0)) - 0.03, ground = Y(ps + 0.01);
        round.metal.push(tinted(new THREE.CylinderGeometry(0.035, 0.035, top - ground, 8), 0xd9a520, at(x, (top + ground) / 2, -ps)));
      }
      pool(x, st.s1 + 1.5, 1.8, 9, [0.35, 0.26, 0.05], st.yBottom);
    }
  }

  // ---------------------------------------------------------------- buildings
  const FKINDS = ['concrete', 'tile', 'glass', 'metal', 'plaster'];
  const facadeBatches = FKINDS.map(() => new Batch());
  const roofBatch = new Batch();
  const facadeMats = FKINDS.map((k) => {
    const [c, e] = facadeCanvases(k);
    return new THREE.MeshStandardMaterial({
      map: tex(c), emissiveMap: tex(e, { aniso: 2 }), emissive: new THREE.Color(1, 1, 1), emissiveIntensity: 1.5,
      roughness: k === 'glass' ? 0.35 : 0.85, metalness: k === 'glass' ? 0.4 : 0.0, vertexColors: true,
    });
  });
  const aviation = [];     // blinking red lights on the tall roofs
  for (const side of [-1, 1]) {
    let s = -44 + R(0, 6);
    const end = course.len + 88;
    while (s < end) {
      const w = R(9, 19), sEnd = Math.min(end, s + w);
      const tower = rng() < 0.14;
      const h = tower ? R(30, 46) : R(8, 23);
      const set = R(0, 0.7);
      const base = Math.min(Y(s), Y(sEnd)) - 0.3;
      const yb = Math.max(Y(s), Y(sEnd)) + CURB_H;       // street level at its door
      const xf = side * (WALL_X + set), xbk = side * (WALL_X + set + 15);
      const x0 = Math.min(xf, xbk), x1 = Math.max(xf, xbk);
      const kind = Math.floor(rng() * FKINDS.length);
      const tintv = R(0.78, 1.08);
      const col = [tintv, tintv, tintv * R(0.98, 1.06)];
      const uo = Math.floor(rng() * 8) / 8, vo = Math.floor(rng() * 6) / 6;
      facadeBatches[kind].box(x0, base, -sEnd, x1, yb + h, -s, { faces: side > 0 ? 'xzZ' : 'XzZ', uvm: FTILE, col, uo, vo: vo - yb / FTILE });
      roofBatch.box(x0, yb + h - 0.01, -sEnd, x1, yb + h, -s, { faces: 'Y', col: [0.05, 0.05, 0.08] });
      // parapet + things on the roof
      roofBatch.box(side > 0 ? xf : xf - 0.3, yb + h, -sEnd, side > 0 ? xf + 0.3 : xf, yb + h + 0.9, -s, { faces: 'xXYzZ', col: [0.1, 0.1, 0.14] });
      if (rng() < 0.6) { const bw = R(2, 4), bs = R(s + 1, sEnd - 4); roofBatch.box(xf + side * 2, yb + h, -bs - bw, xf + side * (2 + bw), yb + h + R(1.6, 3), -bs, { faces: 'xXYzZ', col: [0.09, 0.09, 0.13] }); }
      if (tower) aviation.push([xf + side * 1.5, yb + h + 1.4, -(s + w / 2)]);

      // shops along the ground floor
      let q = s + 0.3;
      while (q < sEnd - 3) {
        const sw = Math.min(R(5.2, 7), sEnd - 0.3 - q);
        if (sw < 3) break;
        const cell = Math.floor(rng() * 8);
        const u0 = (cell % 4) * 0.25, v1 = 1 - Math.floor(cell / 4) * 0.5;
        const uv = [u0, v1 - 0.5, u0 + 0.25, v1];
        const x = xf - side * 0.07, y0 = yb, y1 = yb + 3.4;
        const k = R(0.75, 1.1);
        if (side > 0) B.shop.quad([x, y0, -(q + sw)], [x, y0, -q], [x, y1, -q], [x, y1, -(q + sw)], uv, [k, k, k]);
        else B.shop.quad([x, y0, -q], [x, y0, -(q + sw)], [x, y1, -(q + sw)], [x, y1, -q], uv, [k, k, k]);
        // warm light spilling across the sidewalk and a little onto the road
        if (cell !== 3 && cell !== 6) pool(side * (ROAD_HALF + 0.6), q + sw / 2, 5.5, sw * 1.5, [0.2 * k, 0.12 * k, 0.05 * k], Y(q + sw / 2) + CURB_H);
        // a wide sign over the door
        if (rng() < 0.7) {
          const sc = pick(signCells.h), sl = Math.min(sw - 0.6, R(3, 4.6)), sh = sl * 0.3, ss = q + (sw - sl) / 2, sy = y1 + 0.15;
          const sx = xf - side * 0.18;
          if (side > 0) B.sign.quad([sx, sy, -(ss + sl)], [sx, sy, -ss], [sx, sy + sh, -ss], [sx, sy + sh, -(ss + sl)], sc.uv, [1, 1, 1]);
          else B.sign.quad([sx, sy, -ss], [sx, sy, -(ss + sl)], [sx, sy + sh, -(ss + sl)], [sx, sy + sh, -ss], sc.uv, [1, 1, 1]);
        }
        q += sw + 0.25;
      }
      // tall signs sticking out over the sidewalk: these face the rider
      const nSigns = tower ? 3 : rng() < 0.85 ? (rng() < 0.4 ? 2 : 1) : 0;
      for (let k = 0; k < nSigns; k++) {
        const sc = pick(signCells.v);
        const sh = R(3.2, 5.6), sw2 = sh / 4, sy = yb + R(4.2, Math.max(4.4, Math.min(h - sh - 0.5, 9)));
        const ss = R(s + 1, sEnd - 1);
        const xa = xf - side * 0.25, xb2 = xa - side * sw2;
        const xl = Math.min(xa, xb2), xr = Math.max(xa, xb2);
        B.sign.quad([xl, sy, -ss], [xr, sy, -ss], [xr, sy + sh, -ss], [xl, sy + sh, -ss], sc.uv, [1, 1, 1]);
        // frame and bracket
        B.plain.box(xl - 0.05, sy - 0.05, -ss - 0.14, xr + 0.05, sy + sh + 0.05, -ss - 0.02, { faces: 'xXyYz', col: [0.05, 0.05, 0.07] });
        // its colour on the wet street
        const cc = new THREE.Color(sc.neon ? sc.col : '#ffd9a0');
        pool(side * (ROAD_HALF - 1.3), ss - 3, 2.6, 15, [cc.r * 0.16, cc.g * 0.16, cc.b * 0.16]);
      }
      s = sEnd + (rng() < 0.2 ? R(1.5, 3) : R(0, 0.4));
    }
  }

  // ---------------------------------------------------------------- street furniture
  // utility poles with their wires (left), street lamps (right), vending machines
  const wires = [];
  const sag = (a, b, n, depth, out) => {
    for (let i = 0; i < n; i++) {
      const t0 = i / n, t1 = (i + 1) / n;
      const p = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - depth * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
      out.push(...p(t0), ...p(t1));
    }
  };
  let prevPole = null;
  for (let s = -36; s < course.len + 84; s += 31) {
    const onStairs = course.stairs.some((q) => s > q.s0 - 1 && s < q.s1 + 1);
    const ps = onStairs ? s + 6 : s;
    const x = -(ROAD_HALF + 0.5), y = Y(ps) + CURB_H, h = 9.2;
    round.plain.push(tinted(new THREE.CylinderGeometry(0.13, 0.17, h, 8), 0x5c5a60, at(x, y + h / 2, -ps)));
    B.plain.box(x - 1.0, y + h - 1.0, -ps - 0.06, x + 1.0, y + h - 0.88, -ps + 0.06, { faces: 'xXyYzZ', col: [0.3, 0.3, 0.33] });
    B.plain.box(x - 0.8, y + h - 1.9, -ps - 0.06, x + 0.8, y + h - 1.8, -ps + 0.06, { faces: 'xXyYzZ', col: [0.3, 0.3, 0.33] });
    if (rng() < 0.6) round.plain.push(tinted(new THREE.CylinderGeometry(0.3, 0.3, 0.75, 10), 0x7a7d84, at(x + 0.42, y + h - 2.6, -ps)));
    const tops = [[x - 0.9, y + h - 0.9, -ps], [x, y + h - 0.9, -ps], [x + 0.9, y + h - 0.9, -ps], [x - 0.7, y + h - 1.8, -ps], [x + 0.7, y + h - 1.8, -ps]];
    if (prevPole) for (let k = 0; k < tops.length; k++) sag(prevPole[k], tops[k], 8, 0.55 + k * 0.05, wires);
    // a drop line across the street to a building
    if (rng() < 0.7) sag(tops[2], [WALL_X + 0.4, y + R(5, 8), -ps - R(-6, 6)], 8, 0.9, wires);
    prevPole = tops;
  }
  for (let s = -20, i = 0; s < course.len + 84; s += 31, i++) {
    const onStairs = course.stairs.some((q) => s > q.s0 - 2 && s < q.s1 + 2);
    const ps = onStairs ? s + 7 : s;
    const x = ROAD_HALF + 0.45, y = Y(ps) + CURB_H, h = 6.6;
    round.plain.push(tinted(new THREE.CylinderGeometry(0.07, 0.1, h, 8), 0x2a2d36, at(x, y + h / 2, -ps)));
    B.plain.box(x - 2.0, y + h - 0.08, -ps - 0.05, x + 0.05, y + h + 0.02, -ps + 0.05, { faces: 'xXyYzZ', col: [0.16, 0.17, 0.2] });
    B.plain.box(x - 2.5, y + h - 0.16, -ps - 0.16, x - 1.7, y + h + 0.03, -ps + 0.16, { faces: 'xXYzZ', col: [0.16, 0.17, 0.2] });
    B.emit.box(x - 2.45, y + h - 0.2, -ps - 0.13, x - 1.75, y + h - 0.16, -ps + 0.13, { faces: 'y', col: [9, 7.2, 4.6] });
    B.emit.box(x - 2.45, y + h - 0.2, -ps - 0.13, x - 1.75, y + h - 0.15, -ps + 0.13, { faces: 'zZxX', col: [5, 4, 2.6] });
    pool(x - 2.1, ps, 9.5, 11, [0.34, 0.25, 0.13], Y(ps));
    pool(x - 2.1, ps + 5, 2.4, 20, [0.17, 0.12, 0.06], Y(ps));
    lampSpots.push({ s: ps, x: x - 2.1, y: y + h - 0.6 });
  }
  // vending machines: a white box of light against the wall
  for (let s = -8, i = 0; s < course.len + 70; s += R(26, 44), i++) {
    if (course.stairs.some((q) => s > q.s0 - 3 && s < q.s1 + 3)) continue;
    const side = i % 2 ? 1 : -1;
    const x = side * (WALL_X - 0.55), y = Y(s) + CURB_H;
    const body = pick([[0.85, 0.87, 0.9], [0.75, 0.1, 0.1], [0.1, 0.25, 0.7]]);
    B.plain.box(x - 0.36, y, -s - 0.55, x + 0.36, y + 1.85, -s + 0.55, { faces: 'xXYzZ', col: body });
    const fx = x - side * 0.37;
    const lit = [2.4, 2.5, 2.6];
    if (side > 0) B.emit.quad([fx, y + 0.75, -s - 0.47], [fx, y + 0.75, -s + 0.47], [fx, y + 1.72, -s + 0.47], [fx, y + 1.72, -s - 0.47], [0, 0, 1, 1], lit);
    else B.emit.quad([fx, y + 0.75, -s + 0.47], [fx, y + 0.75, -s - 0.47], [fx, y + 1.72, -s - 0.47], [fx, y + 1.72, -s + 0.47], [0, 0, 1, 1], lit);
    // rows of drinks as dark dots in front of the light
    for (let r2 = 0; r2 < 3; r2++) for (let c2 = 0; c2 < 7; c2++) {
      const zz = -s - 0.4 + c2 * 0.133, yy = y + 0.86 + r2 * 0.29;
      const dc = pick([[0.9, 0.1, 0.1], [0.1, 0.5, 0.9], [0.95, 0.7, 0.1], [0.1, 0.7, 0.3], [0.9, 0.9, 0.9]]);
      B.plain.box(fx - side * 0.012 - 0.004, yy, zz - 0.04, fx - side * 0.012 + 0.004, yy + 0.2, zz + 0.04, { faces: side > 0 ? 'x' : 'X', col: dc });
    }
    pool(x - side * 1.5, s, 3.6, 3.2, [0.16, 0.18, 0.22], y);
  }
  // strings of paper lanterns across the street
  const lanternList = [];
  for (let s = 8, i = 0; s < course.len + 60; s += i % 3 === 2 ? 30 : 15.5, i++) {
    if (course.stairs.some((q) => s > q.s0 - 2 && s < q.s1 + 4)) continue;
    const y = Y(s) + 6.6, n = 9;
    const a = [-WALL_X - 0.2, y + 0.6, -s], b = [WALL_X + 0.2, y + 0.6, -s];
    sag(a, b, 12, 1.5, wires);
    const scheme = i % 4;   // 0,2: red & white, 1: all warm, 3: ORPHE cyan & lime
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n;
      const lx = a[0] + (b[0] - a[0]) * t, ly = y + 0.6 - 1.5 * 4 * t * (1 - t) - 0.3;
      const col = scheme === 1 ? [3.2, 1.9, 0.8] : scheme === 3 ? (k % 2 ? [0.4, 2.6, 3.2] : [2.0, 3.2, 0.6]) : (k % 2 ? [3.4, 0.7, 0.35] : [3.2, 2.6, 1.9]);
      lanternList.push({ x: lx, y: ly, z: -s, col, phase: rng() * 6 });
    }
    const pc = scheme === 3 ? [0.05, 0.14, 0.12] : [0.17, 0.08, 0.035];
    pool(0, s + 1, 10, 13, pc);
  }

  // ---------------------------------------------------------------- obstacles
  const dyn = { barriers: [], blinkers: [], kickerGlow: [] };
  // barricades: A-frames with a striped board and an amber lamp
  function stripeCanvas() {
    const c = makeCanvas(256, 64), ctx = c.getContext('2d');
    ctx.fillStyle = '#f2efe6'; ctx.fillRect(0, 0, 256, 64);
    ctx.fillStyle = '#ff5a1f';
    for (let x = -64; x < 256; x += 64) { ctx.beginPath(); ctx.moveTo(x, 64); ctx.lineTo(x + 32, 64); ctx.lineTo(x + 96, 0); ctx.lineTo(x + 64, 0); ctx.closePath(); ctx.fill(); }
    return c;
  }
  const stripeMat = new THREE.MeshStandardMaterial({ map: tex(stripeCanvas()), roughness: 0.5, emissive: new THREE.Color(0xffffff), emissiveMap: null, emissiveIntensity: 0 });
  stripeMat.emissiveMap = stripeMat.map; stripeMat.emissiveIntensity = 0.5;
  const legMat = new THREE.MeshStandardMaterial({ color: 0xff7a1a, roughness: 0.6 });
  const amberMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 3.2, 0.4) });
  const amberOff = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 0.25, 0.03) });
  function addBarrier(ob) {
    const g = new THREE.Group();
    const y = Y(ob.s);
    g.position.set(0, y, -ob.s);
    const unit = 1.5, n = Math.max(1, Math.round((ob.x1 - ob.x0) / unit));
    const w = (ob.x1 - ob.x0) / n;
    const units = [];
    for (let i = 0; i < n; i++) {
      const u = new THREE.Group();
      u.position.x = ob.x0 + (i + 0.5) * w;
      const board = new THREE.Mesh(new THREE.BoxGeometry(w - 0.12, 0.2, 0.035), stripeMat);
      board.position.y = ob.h - 0.1; board.castShadow = true;
      const board2 = new THREE.Mesh(new THREE.BoxGeometry(w - 0.12, 0.12, 0.03), stripeMat);
      board2.position.y = 0.2;
      u.add(board, board2);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.045, ob.h + 0.06, 0.045), legMat);
        leg.position.set(sx * (w / 2 - 0.14), ob.h / 2, sz * 0.13);
        leg.rotation.x = -sz * 0.22;
        leg.castShadow = true;
        u.add(leg);
      }
      if (i % 2 === 0 || i === n - 1) {
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), amberMat);
        lamp.position.set(i === n - 1 ? w / 2 - 0.16 : -w / 2 + 0.16, ob.h + 0.1, 0);
        u.add(lamp);
        dyn.blinkers.push({ mesh: lamp, phase: i * 0.5 + ob.s });
      }
      g.add(u);
      units.push(u);
    }
    group.add(g);
    pool(0, ob.s + 0.6, ob.x1 - ob.x0 + 1, 3.2, [0.3, 0.13, 0.015], y);
    // "OLLIE" on the road, once, before the very first one
    if (ob === course.obstacles.find((o) => o.type === 'barrier')) { paint('ollie', 0, ob.s - 9.5, 4.4, 1.6, [0.9, 1.15, 0.4]); paint('chev', 0, ob.s - 6.2, 1.7, 2.0, [0.9, 1.15, 0.4]); }
    else for (const cx of [-2.4, 0, 2.4]) paint('chev', cx, ob.s - 5.5, 1.3, 1.6, [0.8, 1.0, 0.4]);
    dyn.barriers.push({ ob, g, units, fall: 0, hitX: 0 });
  }
  function addRail(ob) {
    const y = Y(ob.s0), L = ob.s1 - ob.s0, zc = -(ob.s0 + ob.s1) / 2;
    if (ob.kind === 'rail') {
      const colr = ob.style === 'slide' ? 0xff3d6e : 0xffc933;
      const tube = new THREE.CylinderGeometry(0.045, 0.045, L, 10);
      round.metal.push(tinted(tube, colr, at(ob.x, y + ob.h - 0.045, zc, Math.PI / 2, 0, 0)));
      // the ends curve down to the ground
      for (const e of [0, 1]) {
        const se = e ? ob.s1 : ob.s0, dirz = e ? -1 : 1;
        round.metal.push(tinted(new THREE.CylinderGeometry(0.045, 0.045, 0.62, 8), colr, at(ob.x, y + ob.h / 2 - 0.05, -se + dirz * 0.2 * -1, dirz * -0.62, 0, 0)));
      }
      for (let q = ob.s0 + 1.2; q < ob.s1 - 0.6; q += 2.4) {
        round.metal.push(tinted(new THREE.CylinderGeometry(0.03, 0.03, ob.h - 0.06, 8), 0x8a8f98, at(ob.x, y + (ob.h - 0.06) / 2, -q)));
        B.plain.box(ob.x - 0.14, y, -q - 0.1, ob.x + 0.14, y + 0.02, -q + 0.1, { faces: 'xXYzZ', col: [0.3, 0.3, 0.34] });
      }
      const c = new THREE.Color(colr);
      pool(ob.x, (ob.s0 + ob.s1) / 2, 1.5, L + 3, [c.r * 0.3, c.g * 0.3, c.b * 0.3], y);
      for (const dx of [-0.75, 0.75]) paint('chev', ob.x + dx * 0, ob.s0 - 4.6 + dx, 1.3, 1.6, [0.8, 1.0, 0.4]);
    } else {
      // ledge: a long stone bench with a steel edge and a strip of light under the lip
      const hw = 0.3;
      B.conc.box(ob.x - hw, y, -ob.s1, ob.x + hw, y + ob.h - 0.05, -ob.s0, { faces: 'xXzZ', uvm: 1.4, col: [1.05, 1.05, 1.1] });
      B.conc.box(ob.x - hw - 0.03, y + ob.h - 0.05, -ob.s1 - 0.03, ob.x + hw + 0.03, y + ob.h, -ob.s0 + 0.03, { faces: 'xXYzZ', uvm: 1.4, col: [1.2, 1.2, 1.26] });
      for (const sx of [-1, 1]) {
        const ex = ob.x + sx * (hw + 0.03);
        round.metal.push(tinted(new THREE.BoxGeometry(0.035, 0.035, L + 0.06), 0xc9ced6, at(ex, y + ob.h - 0.005, zc)));
        // light strip
        B.emit.box(ex - 0.012, y + ob.h - 0.1, -ob.s1, ex + 0.012, y + ob.h - 0.07, -ob.s0, { faces: sx > 0 ? 'X' : 'x', col: [0.3, 2.6, 3.0] });
      }
      pool(ob.x, (ob.s0 + ob.s1) / 2, 2.6, L + 2, [0.04, 0.2, 0.25], y);
    }
  }
  function plyCanvas() {
    const c = makeCanvas(512, 512), ctx = c.getContext('2d');
    ctx.scale(2, 2);
    ctx.fillStyle = '#8a6a44'; ctx.fillRect(0, 0, 256, 256);
    for (let k = 0; k < 160; k++) { ctx.strokeStyle = `rgba(${40 + rng() * 40 | 0},${25 + rng() * 25 | 0},10,${0.1 + rng() * 0.25})`; ctx.lineWidth = 1 + rng() * 2; ctx.beginPath(); const x = rng() * 256; ctx.moveTo(x, 0); ctx.bezierCurveTo(x + rng() * 20 - 10, 80, x + rng() * 20 - 10, 170, x + rng() * 16 - 8, 256); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 3; ctx.strokeRect(0, 0, 128, 256); ctx.strokeRect(128, 0, 128, 256);
    ctx.strokeStyle = '#b6ff3c'; ctx.lineWidth = 16;
    for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(60, 230 - k * 62); ctx.lineTo(128, 180 - k * 62); ctx.lineTo(196, 230 - k * 62); ctx.stroke(); }
    // ORPHE logo stencilled across the top of the ramp (the last thing the rider sees before take-off)
    drawLogo(ctx, 128, 27, 150, { part: 'full', color: 'rgba(244,240,230,0.92)' });
    return c;
  }
  const plyMat = new THREE.MeshStandardMaterial({ map: tex(plyCanvas()), roughness: 0.65, emissiveMap: null });
  const carBodyMat = new THREE.MeshStandardMaterial({ color: 0xf2b21a, roughness: 0.3, metalness: 0.35 });
  const carDarkMat = new THREE.MeshStandardMaterial({ color: 0x111319, roughness: 0.25, metalness: 0.5 });
  const tyreMat = new THREE.MeshStandardMaterial({ color: 0x0c0c0e, roughness: 0.9 });
  const coneMat = new THREE.MeshStandardMaterial({ color: 0xff5a1f, roughness: 0.55, emissive: 0x551800 });
  const coneBand = new THREE.MeshStandardMaterial({ color: 0xf4f0e6, roughness: 0.5, emissive: 0x555555 });
  function addKicker(k) {
    const y = Y(k.s0), L = k.s1 - k.s0, w = k.halfW;
    // wedge
    const g = new THREE.BufferGeometry();
    const x0 = k.x - w, x1 = k.x + w, z0 = -k.s0, z1 = -k.s1, h = KICKER_H;
    const P = [
      // slope (top)
      x0, y, z0, x1, y, z0, x1, y + h, z1, x0, y + h, z1,
      // back
      x1, y, z1, x0, y, z1, x0, y + h, z1, x1, y + h, z1,
      // left side (triangle as a degenerate quad)
      x0, y, z1, x0, y, z0, x0, y + h, z1, x0, y + h, z1,
      // right side
      x1, y, z0, x1, y, z1, x1, y + h, z1, x1, y + h, z1,
    ];
    const UV = [0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 0.3, 0, 0.3, 0, 0, 1, 0, 0, 0.3, 0, 0.3, 0, 0, 1, 0, 1, 0.3, 1, 0.3];
    const I = [];
    for (let q = 0; q < 4; q++) I.push(q * 4, q * 4 + 1, q * 4 + 2, q * 4, q * 4 + 2, q * 4 + 3);
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
    g.setIndex(I); g.computeVertexNormals();
    const m = new THREE.Mesh(g, plyMat);
    m.castShadow = true; m.receiveShadow = true;
    group.add(m);
    // neon edges up both sides of the slope and along the lip
    const len = Math.hypot(L, h), ang = Math.atan2(h, L);
    for (const sx of [-1, 1]) round.emit.push(tinted(new THREE.BoxGeometry(0.05, 0.05, len), new THREE.Color(1.6, 3.2, 0.5).getHex(), at(k.x + sx * w, y + h / 2 + 0.02, (z0 + z1) / 2, ang, 0, 0)));
    B.emit.box(x0, y + h - 0.01, z1 - 0.03, x1, y + h + 0.04, z1 + 0.03, { faces: 'YzZ', col: [1.6, 3.2, 0.5] });
    pool(k.x, k.s0 + L / 2, w * 2 + 2.4, L + 3, [0.09, 0.2, 0.03], y);
    paint('chev', k.x, k.s0 - 3.4, 1.8, 2.2, [0.9, 1.15, 0.4]);
    // the gap
    const gp = k.gap;
    if (gp.kind === 'cones') {
      const cone = new THREE.ConeGeometry(0.16, 0.6, 12).translate(0, 0.32, 0);
      const band = new THREE.CylinderGeometry(0.085, 0.115, 0.12, 12).translate(0, 0.36, 0);
      const base = new THREE.BoxGeometry(0.36, 0.035, 0.36).translate(0, 0.018, 0);
      const n = 12;
      const cones = new THREE.InstancedMesh(mergeGeometries([cone, base]), coneMat, n);
      const bands = new THREE.InstancedMesh(band, coneBand, n);
      const d = new THREE.Object3D();
      for (let i = 0; i < n; i++) {
        const row = i % 3, colm = Math.floor(i / 3);
        d.position.set(gp.x - gp.halfW + 0.35 + colm * ((gp.halfW * 2 - 0.7) / 3), y, -(gp.s0 + 0.35 + row * 0.65) - (colm % 2) * 0.2);
        d.updateMatrix();
        cones.setMatrixAt(i, d.matrix); bands.setMatrixAt(i, d.matrix);
      }
      cones.castShadow = true;
      group.add(cones, bands);
    } else {
      group.add(makeCar(gp.x, y, -(gp.s0 + gp.s1) / 2));
      pool(gp.x + 3.3, gp.s0 + 0.8, 4.5, 2.2, [0.5, 0.45, 0.32], y);      // headlights on the road
      pool(gp.x - 2.9, gp.s0 + 0.8, 2.4, 1.6, [0.4, 0.03, 0.02], y);     // tail lights
    }
  }
  /** A small taxi parked across the street: nose toward +x, 3.5 m long. */
  function makeCar(x, y, z) {
    const car = new THREE.Group();
    car.position.set(x, y, z);
    const prof = new THREE.Shape();
    const pts = [[-1.75, 0.3], [-1.75, 0.78], [-1.6, 0.86], [-1.12, 0.9], [-0.78, 1.34], [0.5, 1.36], [0.98, 0.94], [1.6, 0.84], [1.75, 0.7], [1.75, 0.3]];
    prof.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) prof.lineTo(pts[i][0], pts[i][1]);
    prof.closePath();
    const body = new THREE.Mesh(new THREE.ExtrudeGeometry(prof, { depth: 1.5, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 }).translate(0, 0, -0.75), carBodyMat);
    body.castShadow = true;
    car.add(body);
    // windows: one dark strip each side, the screens front and back
    const win = new THREE.Shape();
    const wp = [[-1.02, 0.94], [-0.74, 1.27], [0.46, 1.29], [0.86, 0.96]];
    win.moveTo(wp[0][0], wp[0][1]); for (let i = 1; i < wp.length; i++) win.lineTo(wp[i][0], wp[i][1]); win.closePath();
    const glass = new THREE.Mesh(new THREE.ExtrudeGeometry(win, { depth: 1.62, bevelEnabled: false }).translate(0, 0, -0.81), carDarkMat);
    car.add(glass);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.1, 1.615), carDarkMat);
    stripe.position.set(0, 0.62, 0);
    car.add(stripe);
    for (const wx of [-1.12, 1.1]) for (const wz of [-0.72, 0.72]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.2, 16), tyreMat);
      wheel.rotation.x = Math.PI / 2; wheel.position.set(wx, 0.3, wz); wheel.castShadow = true;
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.21, 10), new THREE.MeshStandardMaterial({ color: 0x9aa0a8, metalness: 0.8, roughness: 0.3 }));
      hub.rotation.x = Math.PI / 2; hub.position.copy(wheel.position);
      car.add(wheel, hub);
    }
    const head = new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 6.6, 5.2) });
    const tail = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 0.25, 0.15) });
    for (const wz of [-0.5, 0.5]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, 0.3), head); hl.position.set(1.78, 0.66, wz);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.1, 0.32), tail); tl.position.set(-1.78, 0.7, wz);
      car.add(hl, tl);
    }
    // roof lamp
    const roof = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.2), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 3.4, 1.4) }));
    roof.position.set(-0.1, 1.46, 0);
    car.add(roof);
    return car;
  }

  for (const ob of course.obstacles) {
    if (ob.type === 'barrier') addBarrier(ob);
    else if (ob.type === 'rail' && ob.kind !== 'handrail') addRail(ob);
    else if (ob.type === 'kicker') addKicker(ob);
  }

  // ---------------------------------------------------------------- gates
  function bannerCanvas(text, sub, colA, colB) {
    const c = makeCanvas(1024, 128), ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 1024, 0);
    g.addColorStop(0, '#05060f'); g.addColorStop(0.5, '#0b1030'); g.addColorStop(1, '#05060f');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 1024, 128);
    const gr = ctx.createLinearGradient(160, 0, 860, 0); gr.addColorStop(0, colA); gr.addColorStop(1, colB);
    ctx.fillStyle = gr; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `400 104px ${DISPLAY}`;
    ctx.fillText(text, 512, 62);
    // ORPHE at both ends of the truss, like the presenter of the contest: the full logo if there is room, else the loop mark
    const room = (1024 - ctx.measureText(text).width) / 2;
    if (room > 250) for (const cx of [room / 2 + 6, 1024 - room / 2 - 6]) drawLogo(ctx, cx, 56, Math.min(230, room - 70), { part: 'full', color: '#ffffff' });
    else if (room > 70) for (const cx of [room / 2 - 2, 1024 - room / 2 + 2]) drawLogo(ctx, cx, 52, Math.min(92, room - 26), { part: 'mark', color: '#ffffff' });
    ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.font = `400 26px ${DISPLAY}`;
    if (sub) { ctx.textAlign = 'left'; ctx.fillText(sub, 18, 106); ctx.textAlign = 'right'; ctx.fillText(sub, 1006, 106); }
    ctx.fillStyle = gr; ctx.fillRect(0, 0, 1024, 6); ctx.fillRect(0, 122, 1024, 6);
    return c;
  }
  function addGate(s, text, sub, colA, colB) {
    const y = Y(s), z = -s, hx = ROAD_HALF + 0.6, top = 6.3;
    for (const sx of [-1, 1]) {
      // truss tower: four thin legs and rungs
      for (const dx of [-0.22, 0.22]) for (const dz of [-0.22, 0.22]) round.metal.push(tinted(new THREE.CylinderGeometry(0.035, 0.035, top, 6), 0x9aa3b2, at(sx * hx + dx, y + top / 2, z + dz)));
      for (let q = 0.5; q < top; q += 0.7) B.plain.box(sx * hx - 0.24, y + q, z - 0.24, sx * hx + 0.24, y + q + 0.04, z + 0.24, { faces: 'xXyYzZ', col: [0.5, 0.52, 0.58] });
      // light bars up the tower
      B.emit.box(sx * hx - sx * 0.3 - 0.03, y + 0.6, z + 0.25, sx * hx - sx * 0.3 + 0.03, y + top - 0.4, z + 0.3, { faces: 'Z', col: sx > 0 ? [0.5, 3.0, 3.4] : [2.2, 3.4, 0.6] });
    }
    const m = new THREE.Mesh(new THREE.PlaneGeometry(hx * 2 + 0.6, 1.5), new THREE.MeshBasicMaterial({ map: tex(bannerCanvas(text, sub, colA, colB), { repeat: false }), color: new THREE.Color(1.9, 1.9, 1.9) }));
    m.position.set(0, y + top - 0.35, z + 0.26);
    group.add(m);
    B.plain.box(-hx - 0.3, y + top - 1.15, z - 0.25, hx + 0.3, y + top + 0.45, z + 0.24, { faces: 'xXyYz', col: [0.06, 0.06, 0.09] });
    pool(0, s - 1.5, 9, 7, [0.07, 0.2, 0.22], y);
  }
  addGate(0, 'SUPER VIRTUAL SKATE', 'ORPHE CORE  ·  STREET RUN', '#22e3ff', '#b6ff3c');
  addGate(course.len, 'FINISH', 'SUPER VIRTUAL SKATE', '#ffd34d', '#ff3d6e');

  // the end of the street: a wall of a building with a giant screen
  const screen = (() => {
    const c = makeCanvas(1024, 512), ctx = c.getContext('2d');
    const t = tex(c, { repeat: false });
    const s = course.len + 86, y = Y(s);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(22, 11), new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(1.5, 1.5, 1.5), fog: false }));
    m.position.set(0, y + 9, -s + 0.3);
    group.add(m);
    facadeBatches[2].box(-WALL_X - 16, y - 1, -s - 14, WALL_X + 16, y + 44, -s, { faces: 'Z', uvm: FTILE, col: [0.8, 0.8, 0.9] });
    B.plain.box(-11.5, y + 3.2, -s, 11.5, y + 14.8, -s + 0.25, { faces: 'xXyYZ', col: [0.04, 0.04, 0.06] });
    function draw(lines) {
      const g = ctx.createLinearGradient(0, 0, 1024, 512);
      g.addColorStop(0, '#070a1e'); g.addColorStop(1, '#1a0a2a');
      ctx.fillStyle = g; ctx.fillRect(0, 0, 1024, 512);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const gr = ctx.createLinearGradient(200, 0, 824, 0); gr.addColorStop(0, '#22e3ff'); gr.addColorStop(1, '#b6ff3c');
      ctx.fillStyle = gr; ctx.font = `400 ${lines.big.length > 8 ? 170 : 250}px ${DISPLAY}`;
      ctx.fillText(lines.big, 512, 250);
      ctx.fillStyle = '#ffffff'; ctx.font = `400 64px ${DISPLAY}`;
      if (lines.top.startsWith('ORPHE ')) {
        // the word ORPHE in the top line is the logo itself
        const rest = lines.top.slice(6), lw = 250, gap = 22, tw = ctx.measureText(rest).width, x0 = 512 - (lw + gap + tw) / 2;
        drawLogo(ctx, x0 + lw / 2, 66, lw, { part: 'full', color: '#ffffff' });
        ctx.textAlign = 'left'; ctx.fillText(rest, x0 + lw + gap, 70); ctx.textAlign = 'center';
      } else {
        ctx.fillText(lines.top, 512, 70);
        drawLogo(ctx, 902, 462, 170, { part: 'full', color: 'rgba(255,255,255,0.92)' });      // broadcast-style bug in the corner
      }
      ctx.fillStyle = '#ffd34d'; ctx.fillText(lines.bottom, 512, 440);
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      for (let yy = 0; yy < 512; yy += 4) ctx.fillRect(0, yy, 1024, 1.4);
      t.needsUpdate = true;
    }
    draw({ top: 'ORPHE CORE  ·  MOVE TO PLAY', big: 'STREET RUN', bottom: 'SUPER VIRTUAL SKATE' });
    return { draw };
  })();

  // ---------------------------------------------------------------- build the merged meshes
  const add = (m) => { m.updateMatrix(); group.add(m); return m; };
  add(B.road.mesh(asphaltMat, { receive: true }));
  add(B.walk.mesh(paverMat, { receive: true }));
  add(B.conc.mesh(concreteMat, { receive: true, cast: true }));
  add(B.paint.mesh(paintMat, { order: 1 }));
  add(B.shop.mesh(shopMat));
  add(B.sign.mesh(signMat));
  add(B.plain.mesh(plainMat, { cast: false }));
  add(B.emit.mesh(emitMat));
  add(roofBatch.mesh(new THREE.MeshBasicMaterial({ vertexColors: true })));
  facadeBatches.forEach((b, i) => { if (!b.empty) add(b.mesh(facadeMats[i])); });
  add(B.decal.mesh(decalMat, { order: 2 }));
  if (round.plain.length) add(new THREE.Mesh(mergeGeometries(round.plain), plainMat));
  if (round.metal.length) { const m = add(new THREE.Mesh(mergeGeometries(round.metal), new THREE.MeshStandardMaterial({ roughness: 0.32, metalness: 0.55, vertexColors: true, emissive: 0x332a10, emissiveIntensity: 0.6 }))); m.castShadow = true; }
  if (round.emit.length) add(new THREE.Mesh(mergeGeometries(round.emit), emitMat));
  {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3));
    add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x06060c, transparent: true, opacity: 0.9 })));
  }

  // lanterns: instanced, each with its own colour
  const lanterns = (() => {
    const geo = new THREE.SphereGeometry(1, 12, 10);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const im = new THREE.InstancedMesh(geo, mat, lanternList.length);
    const d = new THREE.Object3D(), col = new THREE.Color();
    lanternList.forEach((l, i) => {
      d.position.set(l.x, l.y, l.z); d.scale.set(0.24, 0.31, 0.24); d.updateMatrix();
      im.setMatrixAt(i, d.matrix);
      im.setColorAt(i, col.setRGB(l.col[0], l.col[1], l.col[2]));
    });
    im.frustumCulled = false;
    group.add(im);
    // caps
    const cap = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 8), new THREE.MeshBasicMaterial({ color: 0x08080c }), lanternList.length * 2);
    lanternList.forEach((l, i) => {
      for (const k of [0, 1]) { d.position.set(l.x, l.y + (k ? 0.3 : -0.3), l.z); d.scale.set(1, 1, 1); d.updateMatrix(); cap.setMatrixAt(i * 2 + k, d.matrix); }
    });
    cap.frustumCulled = false;
    group.add(cap);
    return im;
  })();

  // red lights on the tall roofs and far away
  const beacons = (() => {
    const pos = [];
    for (const a of aviation) pos.push(...a);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const m = new THREE.Points(g, new THREE.PointsMaterial({ color: new THREE.Color(6, 0.3, 0.2), size: 0.9, sizeAttenuation: true, fog: false }));
    m.frustumCulled = false;
    group.add(m);
    return m;
  })();

  // ---------------------------------------------------------------- spectators
  const crowd = (() => {
    const spots = [];
    const watch = course.obstacles.filter((o) => o.type !== 'rail' || o.kind === 'rail');
    for (const ob of watch) {
      const n = low ? 6 : ob.type === 'kicker' || ob.type === 'stairs' ? 16 : 9;
      for (let i = 0; i < n; i++) {
        const side = rng() < 0.5 ? -1 : 1;
        const s = ob.s0 + R(-5, 12);
        if (course.stairs.some((q) => s > q.s0 - 0.6 && s < q.s1 + 0.6)) continue;
        spots.push({ x: side * R(ROAD_HALF + 0.35, WALL_X - 0.9), s, y: Y(s) + CURB_H, h: R(0.9, 1.08), phase: rng() * 6.28, col: new THREE.Color().setHSL(rng(), R(0.3, 0.75), R(0.3, 0.6)), side, amp: 0 });
      }
    }
    // a bigger group at the finish
    for (let i = 0; i < (low ? 14 : 40); i++) {
      const side = i % 2 ? -1 : 1, s = course.len + R(-6, 22);
      spots.push({ x: side * R(ROAD_HALF + 0.3, WALL_X - 0.8), s, y: Y(s) + CURB_H, h: R(0.9, 1.08), phase: rng() * 6.28, col: new THREE.Color().setHSL(rng(), R(0.3, 0.75), R(0.3, 0.6)), side, amp: 0 });
    }
    const n = spots.length;
    const bodyGeo = mergeGeometries([
      new THREE.CapsuleGeometry(0.17, 0.5, 4, 8).translate(0, 1.05, 0),
      new THREE.CylinderGeometry(0.15, 0.13, 0.8, 8).translate(0, 0.4, 0),
    ]);
    const bodies = new THREE.InstancedMesh(bodyGeo, new THREE.MeshStandardMaterial({ roughness: 0.8 }), n);
    const heads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.115, 10, 8), new THREE.MeshStandardMaterial({ color: 0xd9a47f, roughness: 0.6 }), n);
    const arms = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.045, 0.5, 3, 6).translate(0, 0.3, 0), new THREE.MeshStandardMaterial({ roughness: 0.8 }), n * 2);
    const skin = [0xe0b090, 0xc98f6a, 0x8d5a3c, 0xf0c8a8];
    const d = new THREE.Object3D();
    spots.forEach((p, i) => { bodies.setColorAt(i, p.col); heads.setColorAt(i, new THREE.Color(pick(skin))); arms.setColorAt(i * 2, p.col); arms.setColorAt(i * 2 + 1, p.col); });
    for (const m of [bodies, heads, arms]) { m.frustumCulled = false; m.castShadow = false; group.add(m); }
    function place(i, lift, cheer) {
      const p = spots[i];
      d.rotation.set(0, p.side > 0 ? -Math.PI / 2 - 0.5 : Math.PI / 2 + 0.5, 0);
      d.position.set(p.x, p.y + lift, -p.s); d.scale.setScalar(p.h); d.updateMatrix();
      bodies.setMatrixAt(i, d.matrix);
      d.position.y = p.y + lift + 1.62 * p.h; d.updateMatrix();
      heads.setMatrixAt(i, d.matrix);
      for (const k of [0, 1]) {
        const sx = k ? 1 : -1;
        d.position.set(p.x, p.y + lift + 1.36 * p.h, -p.s + sx * 0.2 * p.h);
        // arms hang at the sides and go up into a V as the cheering grows (angle measured from straight up)
        const r = Math.min(1, Math.max(0, (cheer - 0.3) / 0.6)), e = r * r * (3 - 2 * r);
        d.rotation.set(sx * ((Math.PI - 0.12) * (1 - e) + 0.5 * e), 0, (p.side > 0 ? 1 : -1) * 0.3 * e);
        d.scale.setScalar(p.h); d.updateMatrix();
        arms.setMatrixAt(i * 2 + k, d.matrix);
      }
    }
    for (let i = 0; i < n; i++) place(i, 0, 0);
    let excite = 0;
    return {
      spots,
      update(t, dt, playerS) {
        excite = Math.max(0, excite - dt * 0.5);
        let dirty = false;
        for (let i = 0; i < n; i++) {
          const p = spots[i];
          const near = Math.abs(p.s - playerS - 6) < 34;
          const target = near ? 0.35 + excite * 0.65 : 0;
          if (p.amp === 0 && target === 0) continue;
          p.amp += (target - p.amp) * Math.min(1, dt * 4);
          if (p.amp < 0.01 && target === 0) p.amp = 0;
          const j = Math.max(0, Math.sin(t * (6 + (i % 5) * 0.6) + p.phase)) * 0.16 * p.amp;
          place(i, j, p.amp);
          dirty = true;
        }
        if (dirty) { bodies.instanceMatrix.needsUpdate = true; heads.instanceMatrix.needsUpdate = true; arms.instanceMatrix.needsUpdate = true; }
      },
      cheer(v = 1) { excite = Math.min(1.5, excite + v); },
    };
  })();

  // ---------------------------------------------------------------- tokens
  const tokens = (() => {
    const n = course.tokens.length;
    const geo = new THREE.TorusGeometry(0.27, 0.055, 8, 20);
    const im = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 2.6, 0.45) }), Math.max(1, n));
    im.frustumCulled = false;
    group.add(im);
    const d = new THREE.Object3D();
    const state = course.tokens.map(() => ({ gone: 0 }));
    function set(i, t) {
      const k = course.tokens[i], stt = state[i];
      d.position.set(k.x, k.y + Math.sin(t * 2.4 + i) * 0.06, -k.s);
      d.rotation.set(0, t * 2.2 + i * 0.7, 0);
      d.scale.setScalar(stt.gone > 0 ? Math.max(0, 1 - stt.gone * 5) : 1);
      d.updateMatrix();
      im.setMatrixAt(i, d.matrix);
    }
    for (let i = 0; i < n; i++) set(i, 0);
    return {
      update(t, dt, playerS) {
        for (let i = 0; i < n; i++) {
          const ds = course.tokens[i].s - playerS;
          if (ds < -12 || ds > 110) continue;
          if (state[i].gone > 0) { if (state[i].gone > 0.3) continue; state[i].gone += dt; }
          set(i, t);
        }
        im.instanceMatrix.needsUpdate = true;
      },
      take(i) { state[i].gone = 0.0001; },
      reset() { state.forEach((s2) => { s2.gone = 0; }); for (let i = 0; i < n; i++) set(i, 0); im.instanceMatrix.needsUpdate = true; },
    };
  })();

  // ---------------------------------------------------------------- per-frame
  let time = 0;
  const lampTarget = new THREE.Vector3();
  function update(dt, playerS, playerX, playerY, camera) {
    time += dt;
    skyMat.uniforms.uTime.value = time;
    sky.position.copy(camera.position);
    skyline.position.set(camera.position.x, camera.position.y * 0.6 + 34, camera.position.z);
    focus(playerS, playerX, playerY);
    // the nearest street lamp becomes a real light for a moment
    let best = null, bd = 1e9;
    for (const l of lampSpots) { const dd = Math.abs(l.s - playerS - 2); if (dd < bd) { bd = dd; best = l; } }
    if (best) {
      lampTarget.set(best.x, best.y, -best.s);
      lampLight.position.lerp(lampTarget, bd < 16 ? 1 : 0.2);
      lampLight.intensity = 34 * Math.max(0, 1 - bd / 15);
    }
    for (const b of dyn.blinkers) b.mesh.material = Math.sin(time * 6 + b.phase) > 0 ? amberMat : amberOff;
    for (const b of dyn.barriers) {
      if (b.fall > 0 && b.fall < 1) {
        b.fall = Math.min(1, b.fall + dt * 3.2);
        b.units.forEach((u) => {
          const near = Math.max(0, 1 - Math.abs(u.position.x - b.hitX) / 2.6);
          const e = b.fall * b.fall;
          u.rotation.x = -e * 1.45 * near;
          u.position.z = -e * 0.5 * near;
          u.rotation.z = e * (u.position.x > b.hitX ? -0.25 : 0.25) * near;
        });
      }
    }
    beacons.material.opacity = 1;
    beacons.visible = Math.sin(time * 2.2) > -0.3;
    tokens.update(time, dt, playerS);
    crowd.update(time, dt, playerS);
  }

  return {
    group, update, focus, tokens, crowd, screen,
    knockBarrier(ob, x) { const b = dyn.barriers.find((q) => q.ob === ob); if (b && b.fall === 0) { b.fall = 0.001; b.hitX = x; } },
    reset() {
      tokens.reset();
      for (const b of dyn.barriers) { b.fall = 0; b.units.forEach((u) => { u.rotation.set(0, 0, 0); u.position.z = 0; }); }
      screen.draw({ top: 'ORPHE CORE  ·  MOVE TO PLAY', big: 'STREET RUN', bottom: 'SUPER VIRTUAL SKATE' });
    },
    lampSpots,
  };
}
