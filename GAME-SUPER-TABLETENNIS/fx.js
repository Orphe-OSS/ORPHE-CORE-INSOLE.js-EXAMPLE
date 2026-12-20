// fx.js — ポストプロセス（ブルーム・スマッシュの放射ブラー・縁をなめらかにする SMAA）、ボール、軌跡、インパクトの輪と火花、
//         タイミングの輪、バウンドの跡、スイングの残像、紙吹雪。
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { BALL_R, TABLE, SURF } from './sim.js';

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const SanitizeShader = {
  uniforms: { tDiffuse: { value: null } }, vertexShader: VS,
  fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
    void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb; if (!(c.r >= 0.0 && c.g >= 0.0 && c.b >= 0.0)) c = vec3(0.0); gl_FragColor = vec4(min(c, vec3(48.0)), 1.0); }`,
};
const FinalShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uPunch: { value: 0 }, uSlow: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uCenter: { value: new THREE.Vector2(0.5, 0.5) } },
  vertexShader: VS,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform float uTime, uPunch, uSlow; uniform vec2 uRes, uCenter; varying vec2 vUv;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec2 c = vUv - uCenter;
      float r = length((vUv - 0.5) * vec2(uRes.x / uRes.y, 1.0));
      // スマッシュの瞬間: ボールのまわりだけくっきり、外が流れる
      float blur = (uPunch * 0.085 + uSlow * 0.01) * smoothstep(0.04, 0.8, length(c * vec2(uRes.x / uRes.y, 1.0)));
      vec3 col = vec3(0.0); float tot = 0.0;
      for (int i = 0; i < 7; i++) {
        float t = float(i) / 6.0; float w = 1.0 - t * 0.55;
        col += texture2D(tDiffuse, uCenter + c * (1.0 - blur * t)).rgb * w; tot += w;
      }
      col /= tot;
      float ab = (0.0008 + uPunch * 0.01 + uSlow * 0.0014) * r;
      col.r = mix(col.r, texture2D(tDiffuse, uCenter + c * (1.0 + ab)).r, 0.6);
      col.b = mix(col.b, texture2D(tDiffuse, uCenter + c * (1.0 - ab)).b, 0.6);
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(lum), col, 1.1);
      col *= mix(vec3(0.93, 0.98, 1.09), vec3(1.05, 1.0, 0.95), smoothstep(0.0, 0.6, lum));
      float vig = 1.0 - smoothstep(0.38, 1.12, r);
      col *= mix(1.0, vig, 0.5 + uSlow * 0.25);
      col += (hash(vUv * uRes + fract(uTime) * 100.0) - 0.5) * 0.018 * (0.4 + lum);
      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }`,
};

function tex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const glowTex = () => tex(128, 128, (g, w) => {
  const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,0.55)'); r.addColorStop(0.6, 'rgba(255,255,255,0.1)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, w, w);
});
const ringTex = () => tex(256, 256, (g, w) => {
  g.clearRect(0, 0, w, w);
  const r = g.createRadialGradient(w / 2, w / 2, w * 0.3, w / 2, w / 2, w * 0.5);
  r.addColorStop(0, 'rgba(255,255,255,0)'); r.addColorStop(0.62, 'rgba(255,255,255,0.0)'); r.addColorStop(0.8, 'rgba(255,255,255,1)'); r.addColorStop(0.9, 'rgba(255,255,255,0.35)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, w, w);
});
const shadowTex = () => tex(64, 64, (g, w) => {
  const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
  r.addColorStop(0, 'rgba(0,0,0,0.85)'); r.addColorStop(0.5, 'rgba(0,0,0,0.45)'); r.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = r; g.fillRect(0, 0, w, w);
});

export const KIND_COLOR = {
  drive: new THREE.Color(1.0, 0.62, 0.12), cut: new THREE.Color(0.2, 0.75, 1.0), flat: new THREE.Color(0.9, 0.95, 1.0),
  smash: new THREE.Color(1.0, 0.28, 0.1), pop: new THREE.Color(0.75, 0.8, 0.95), serve: new THREE.Color(0.7, 1.0, 0.5),
};

/** aa = 'smaa'（既定）| 'off' | 'msaa'（確認用。low のときは使わない） */
export function createFx({ renderer, scene, camera, low = false, aa = 'smaa' }) {
  const api = {};
  const _c1 = new THREE.Color();
  let time = 0;
  const post = { punch: 0, slow: 0, center: new THREE.Vector2(0.5, 0.5) };

  // ---------------------------------------------------------------- post
  // 縁のギザギザは、仕上がった画像に SMAA をかけて取る（OutputPass のあと = 画面に出る色になってから）。
  // 描き先の MSAA（samples）は使わない: 実機（Mac の Chrome）で床に黒い点線（「割れ線」）が出て、samples を 0 にすると消えた。
  // 原因は world.js の光の筋とみている（MSAA は三角形のふちで補間した値を範囲の外まで伸ばすので、pow(負の値) が NaN になる GPU では
  // 黒い点になる。NaN が出る形にして再現した。実機の GPU では未確認）。SMAA は画像にかけるだけなので、これを起こさない。
  // 大きさは composer.setSize が画素の比率ごと合わせる。
  let composer = null, finalU = null, smaa = null;
  if (!low) {
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: aa === 'msaa' ? 4 : 0 });
    composer = new EffectComposer(renderer, rt);
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(new ShaderPass(SanitizeShader));
    composer.addPass(new UnrealBloomPass(new THREE.Vector2(4, 4), 0.55, 0.62, 0.98));
    const fin = new ShaderPass(FinalShader);
    composer.addPass(fin);
    composer.addPass(new OutputPass());
    if (aa === 'smaa') { smaa = new SMAAPass(4, 4); composer.addPass(smaa); }
    finalU = fin.uniforms;
  }

  // ---------------------------------------------------------------- ball
  const gTex = glowTex(), rTex = ringTex();
  const ballMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, emissive: 0xfff4e0, emissiveIntensity: 0.55 });
  const ball = new THREE.Mesh(new THREE.SphereGeometry(BALL_R, low ? 12 : 20, low ? 8 : 14), ballMat);
  ball.castShadow = true;
  scene.add(ball);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: gTex, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, color: new THREE.Color(1, 0.95, 0.85), opacity: 0.55 }));
  glow.renderOrder = 6;                       // 選手の体に隠れても、光だけは透けて見える
  glow.scale.setScalar(BALL_R * 7); scene.add(glow);
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: shadowTex(), transparent: true, depthWrite: false, opacity: 0.6, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
  blob.rotation.x = -Math.PI / 2; blob.renderOrder = 2; scene.add(blob);
  const ballState = { color: new THREE.Color(1, 1, 1), heat: 0, visible: true };

  // 軌跡（カメラを向く帯）
  const TN = 30;
  const trailPos = new Float32Array(TN * 2 * 3), trailCol = new Float32Array(TN * 2 * 4);
  const tIdx = [];
  for (let i = 0; i < TN - 1; i++) tIdx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  const tGeo = new THREE.BufferGeometry();
  tGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
  tGeo.setAttribute('color', new THREE.BufferAttribute(trailCol, 4));
  tGeo.setIndex(tIdx);
  const trail = new THREE.Mesh(tGeo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  trail.frustumCulled = false; scene.add(trail);
  const tPts = []; for (let i = 0; i < TN; i++) tPts.push(new THREE.Vector3());
  let tLen = 0;
  const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _u = new THREE.Vector3();
  function trailReset(p) { for (const q of tPts) q.copy(p); tLen = 0; }
  function trailUpdate(p, width) {
    for (let i = TN - 1; i > 0; i--) tPts[i].copy(tPts[i - 1]);
    tPts[0].copy(p); tLen = Math.min(TN, tLen + 1);
    const c = ballState.color;
    for (let i = 0; i < TN; i++) {
      const a = tPts[i], b = tPts[Math.min(TN - 1, i + 1)], pa = tPts[Math.max(0, i - 1)];
      _v.subVectors(pa, b);
      _w.subVectors(camera.position, a);
      _u.crossVectors(_v, _w);
      const L = _u.length();
      if (L > 1e-6) _u.multiplyScalar(1 / L); else _u.set(0, 1, 0);
      const k = 1 - i / (TN - 1);
      const wdt = width * (0.25 + 0.75 * k);
      trailPos.set([a.x + _u.x * wdt, a.y + _u.y * wdt, a.z + _u.z * wdt, a.x - _u.x * wdt, a.y - _u.y * wdt, a.z - _u.z * wdt], i * 6);
      const al = i < tLen ? k * k * 0.75 : 0;
      trailCol.set([c.r, c.g, c.b, al, c.r, c.g, c.b, al], i * 8);
    }
    tGeo.attributes.position.needsUpdate = true; tGeo.attributes.color.needsUpdate = true;
  }

  // ---------------------------------------------------------------- impact rings（カメラを向く輪）
  const rings = [];
  for (let i = 0; i < 8; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: rTex, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, opacity: 0 }));
    s.visible = false; s.renderOrder = 6; scene.add(s);
    rings.push({ s, t: 1, dur: 0.3, from: 0.1, to: 1 });
  }
  let ringI = 0;
  function ring(p, color, from = 0.08, to = 0.7, dur = 0.28) {
    const r = rings[ringI++ % rings.length];
    r.s.position.copy(p); r.s.material.color.copy(color); r.t = 0; r.dur = dur; r.from = from; r.to = to; r.s.visible = true;
  }
  // 台の上のバウンドの跡（平らな輪）
  const marks = [];
  for (let i = 0; i < 8; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: rTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    m.rotation.x = -Math.PI / 2; m.visible = false; m.renderOrder = 3; scene.add(m);
    marks.push({ m, t: 1, dur: 0.45, size: 0.3 });
  }
  let markI = 0;
  function mark(x, y, z, color, size = 0.3, dur = 0.45) {
    const k = marks[markI++ % marks.length];
    k.m.position.set(x, y + 0.004, z); k.m.material.color.copy(color); k.t = 0; k.size = size; k.dur = dur; k.m.visible = true;
  }

  // ---------------------------------------------------------------- sparks
  const SN = low ? 160 : 420;
  const sp = { pos: new Float32Array(SN * 3), vel: new Float32Array(SN * 3), col: new Float32Array(SN * 3), life: new Float32Array(SN), size: new Float32Array(SN), i: 0 };
  const sGeo = new THREE.BufferGeometry();
  sGeo.setAttribute('position', new THREE.BufferAttribute(sp.pos, 3));
  sGeo.setAttribute('color', new THREE.BufferAttribute(sp.col, 3));
  sGeo.setAttribute('aLife', new THREE.BufferAttribute(sp.life, 1));
  sGeo.setAttribute('aSize', new THREE.BufferAttribute(sp.size, 1));
  const pU = { uScale: { value: 600 }, uMap: { value: gTex } };
  const sparks = new THREE.Points(sGeo, new THREE.ShaderMaterial({
    uniforms: pU, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    vertexShader: 'attribute float aLife; attribute float aSize; attribute vec3 color; uniform float uScale; varying vec3 vC; varying float vL; void main(){ vC = color; vL = aLife; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = aSize * uScale * clamp(aLife * 2.0, 0.0, 1.0) / -mv.z; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform sampler2D uMap; varying vec3 vC; varying float vL; void main(){ if (vL <= 0.0) discard; float a = texture2D(uMap, gl_PointCoord).a; gl_FragColor = vec4(vC * 2.2 * a, a * min(1.0, vL * 3.0)); }',
  }));
  sparks.frustumCulled = false; scene.add(sparks);
  function burst(p, dir, color, n = 14, speed = 2.2, spread = 0.9) {
    for (let k = 0; k < n; k++) {
      const i = sp.i++ % SN;
      sp.pos.set([p.x, p.y, p.z], i * 3);
      const rx = (Math.random() - 0.5) * 2, ry = (Math.random() - 0.5) * 2, rz = (Math.random() - 0.5) * 2;
      const s = speed * (0.35 + Math.random() * 0.9);
      sp.vel.set([(dir.x + rx * spread) * s, (dir.y + ry * spread) * s + 0.5, (dir.z + rz * spread) * s], i * 3);
      const w = 0.5 + Math.random() * 0.5;
      sp.col.set([color.r * w + (1 - w), color.g * w + (1 - w), color.b * w + (1 - w)], i * 3);
      sp.life[i] = 0.25 + Math.random() * 0.4; sp.size[i] = 0.03 + Math.random() * 0.045;
    }
  }
  function updateSparks(dt) {
    for (let i = 0; i < SN; i++) {
      if (sp.life[i] <= 0) continue;
      sp.life[i] -= dt;
      sp.vel[i * 3 + 1] -= 6.5 * dt;
      const d = Math.exp(-2.4 * dt);
      sp.vel[i * 3] *= d; sp.vel[i * 3 + 2] *= d;
      sp.pos[i * 3] += sp.vel[i * 3] * dt; sp.pos[i * 3 + 1] += sp.vel[i * 3 + 1] * dt; sp.pos[i * 3 + 2] += sp.vel[i * 3 + 2] * dt;
    }
    sGeo.attributes.position.needsUpdate = true; sGeo.attributes.aLife.needsUpdate = true; sGeo.attributes.color.needsUpdate = true; sGeo.attributes.aSize.needsUpdate = true;
  }

  // ---------------------------------------------------------------- swoosh（ラケットの残像）
  const WN = 14;
  const swooshes = [];
  for (let k = 0; k < 3; k++) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(WN * 2 * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(WN * 2 * 4), 4));
    const idx = []; for (let i = 0; i < WN - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, opacity: 0 }));
    m.frustumCulled = false; m.visible = false; scene.add(m);
    swooshes.push({ m, t: 1, dur: 0.22 });
  }
  let swI = 0;
  /** p0 → p1（インパクト）→ p2 を通る弧。width = 帯の幅 */
  function swoosh(p0, p1, p2, color, width = 0.15) {
    const s = swooshes[swI++ % swooshes.length];
    const pos = s.m.geometry.attributes.position.array, col = s.m.geometry.attributes.color.array;
    const c1 = _v.copy(p1).multiplyScalar(2).addScaledVector(p0, -0.5).addScaledVector(p2, -0.5);   // p1 を通る 2 次ベジェの制御点
    for (let i = 0; i < WN; i++) {
      const u = i / (WN - 1), a = (1 - u) * (1 - u), b = 2 * u * (1 - u), c = u * u;
      const x = p0.x * a + c1.x * b + p2.x * c, y = p0.y * a + c1.y * b + p2.y * c, z = p0.z * a + c1.z * b + p2.z * c;
      const w = width * Math.sin(u * Math.PI) ** 0.6;
      pos.set([x, y + w, z, x, y - w, z], i * 6);
      const al = Math.sin(u * Math.PI) * (0.25 + 0.75 * u);
      col.set([color.r, color.g, color.b, al, color.r, color.g, color.b, al * 0.4], i * 8);
    }
    s.m.geometry.attributes.position.needsUpdate = true; s.m.geometry.attributes.color.needsUpdate = true;
    s.t = 0; s.m.visible = true;
  }

  // ---------------------------------------------------------------- タイミングの輪（打点に向かって縮む）
  const guide = new THREE.Group(); guide.visible = false; scene.add(guide);
  const gOuter = new THREE.Mesh(new THREE.RingGeometry(0.87, 1.0, 56), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, side: THREE.DoubleSide }));
  const gInner = new THREE.Mesh(new THREE.RingGeometry(0.7, 1.0, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, side: THREE.DoubleSide, opacity: 0.5 }));
  // 明るい台やコートの上でも輪が読めるよう、暗い縁取りを下に敷く
  const gBack = new THREE.Mesh(new THREE.RingGeometry(0.83, 1.04, 56), new THREE.MeshBasicMaterial({ color: 0x02040a, transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, opacity: 0.4 }));
  gOuter.renderOrder = 7; gInner.renderOrder = 7; gBack.renderOrder = 6;
  guide.add(gBack, gOuter, gInner);
  const spot = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: rTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  spot.rotation.x = -Math.PI / 2; spot.visible = false; spot.renderOrder = 3; scene.add(spot);
  const cA = new THREE.Color(0.25, 0.9, 1.0), cB = new THREE.Color(1.0, 0.85, 0.25), cC = new THREE.Color(1.0, 0.3, 0.2), cHot = new THREE.Color(1.0, 0.45, 0.1);

  // ---------------------------------------------------------------- confetti
  const CN = low ? 110 : 320;
  const cf = { mesh: null, p: [], live: false };
  {
    const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.05, 0.085), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), CN);
    const pal = [0x22e3ff, 0xb6ff3c, 0xffd34d, 0xff3d6e, 0xffffff];
    const c = new THREE.Color();
    for (let i = 0; i < CN; i++) { m.setColorAt(i, c.setHex(pal[i % pal.length]).multiplyScalar(1.3)); cf.p.push({ x: 0, y: -10, z: 0, vx: 0, vy: 0, vz: 0, r: Math.random() * 6, rs: 3 + Math.random() * 8 }); }
    m.visible = false; m.frustumCulled = false; scene.add(m); cf.mesh = m;
  }
  const dummy = new THREE.Object3D();
  function confetti(cx, cz) {
    cf.live = true; cf.mesh.visible = true;
    for (const p of cf.p) { p.x = cx + (Math.random() - 0.5) * 5; p.y = 4 + Math.random() * 3.5; p.z = cz + (Math.random() - 0.5) * 5; p.vx = (Math.random() - 0.5) * 0.8; p.vy = -0.6 - Math.random() * 0.9; p.vz = (Math.random() - 0.5) * 0.8; }
  }
  function updateConfetti(dt) {
    if (!cf.live) return;
    let any = false;
    for (let i = 0; i < CN; i++) {
      const p = cf.p[i];
      if (p.y > 0.02) { any = true; p.x += (p.vx + Math.sin(time * 2 + p.r) * 0.3) * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.r += p.rs * dt; }
      dummy.position.set(p.x, Math.max(0.02, p.y), p.z); dummy.rotation.set(p.r, p.r * 0.7, p.r * 1.3); dummy.updateMatrix();
      cf.mesh.setMatrixAt(i, dummy.matrix);
    }
    cf.mesh.instanceMatrix.needsUpdate = true;
    if (!any) cf.live = false;
  }

  // ---------------------------------------------------------------- API
  Object.assign(api, {
    post, ball, ballState, ring, mark, burst, swoosh, confetti, trailReset,
    hideConfetti() { cf.live = false; cf.mesh.visible = false; },
    /** 画面確認用: SMAA を入り切りして見くらべる */
    setAA(on) { if (smaa) smaa.enabled = !!on; },
    setSize(w, h, pixelRatio) {
      renderer.setPixelRatio(pixelRatio);
      renderer.setSize(w, h, false);
      if (composer) { composer.setPixelRatio(pixelRatio); composer.setSize(w, h); finalU.uRes.value.set(w * pixelRatio, h * pixelRatio); }
      api._h = h * pixelRatio;
    },
    /** ボールの見た目を物理の状態に合わせる。b = sim のボール、show = 表示するか */
    syncBall(b, show, dt) {
      ball.visible = glow.visible = show;
      trail.visible = show;
      if (!show) { blob.visible = false; return; }
      ball.position.set(b.x, b.y, b.z);
      ball.rotation.x += b.wx * dt * 0.2; ball.rotation.z += b.wz * dt * 0.2; ball.rotation.y += b.wy * dt * 0.2;
      glow.position.copy(ball.position);
      const sp2 = Math.hypot(b.vx, b.vy, b.vz);
      ballState.heat += ((ballState.hot ? 1 : 0) - ballState.heat) * Math.min(1, dt * 8);
      const gs = BALL_R * (6.5 + Math.min(6, sp2 * 0.35) + ballState.heat * 5);
      glow.scale.setScalar(gs);
      glow.material.color.copy(ballState.color).lerp(_c1.set(1, 0.95, 0.85), 0.45);
      glow.material.opacity = 0.42 + ballState.heat * 0.4;
      ballMat.emissive.copy(ballState.color).lerp(_c1.set(1, 0.96, 0.9), 0.6);
      ballMat.emissiveIntensity = 0.55 + ballState.heat * 1.4;
      // 影（台の上なら台に、外なら床に）
      const over = Math.abs(b.x) < TABLE.W / 2 && Math.abs(b.z) < TABLE.L / 2 && b.y > TABLE.H;
      const gy = over ? TABLE.H : 0, hgt = Math.max(0, b.y - gy - BALL_R);
      blob.visible = true;
      blob.position.set(b.x + hgt * 0.12, gy + 0.003, b.z + hgt * 0.1);
      const bs = BALL_R * (3.2 + hgt * 5.5);
      blob.scale.set(bs, bs, 1);
      blob.material.opacity = 0.62 / (1 + hgt * 2.6);
      trailUpdate(ball.position, BALL_R * (0.85 + ballState.heat * 0.9));
    },
    /**
     * タイミングの輪。pos = 打点、u = 残り時間 / 見せ始める時間（1 → 0 で縮む）、q = 'far'|'good'|'perfect'|'late'
     */
    setGuide(pos, u, q, hot, bouncePos, alpha = 1) {
      if (!pos) { guide.visible = false; spot.visible = false; return; }
      guide.visible = true;
      guide.position.copy(pos);
      guide.quaternion.copy(camera.quaternion);
      const base = 0.088;
      gInner.scale.setScalar(base);
      gOuter.scale.setScalar(base * (1.12 + Math.max(0, u) * 3.3));
      gBack.scale.copy(gOuter.scale);
      const col = q === 'perfect' ? cB : q === 'late' ? cC : hot ? cHot : cA;
      gOuter.material.color.copy(col); gInner.material.color.copy(col);
      gOuter.material.opacity = alpha * (q === 'perfect' ? 1 : 0.8) * (u > 0.98 ? 0.4 : 1);
      gInner.material.opacity = alpha * (q === 'perfect' ? 0.95 : 0.4);
      gBack.material.opacity = alpha * (u > 0.98 ? 0.15 : 0.42);
      if (bouncePos) {
        spot.visible = true; spot.position.set(bouncePos.x, SURF - BALL_R + 0.004, bouncePos.z);
        spot.scale.setScalar(0.16 + 0.03 * Math.sin(time * 14)); spot.material.color.copy(col); spot.material.opacity = 0.55 * alpha;
      } else spot.visible = false;
    },
    update(dt, realDt) {
      time += realDt;
      post.punch = Math.max(0, post.punch - realDt * 3.2);
      for (const r of rings) {
        if (!r.s.visible) continue;
        r.t += realDt / r.dur;
        if (r.t >= 1) { r.s.visible = false; continue; }
        const e = 1 - Math.pow(1 - r.t, 3);
        r.s.scale.setScalar(r.from + (r.to - r.from) * e);
        r.s.material.opacity = (1 - r.t) * (1 - r.t);
      }
      for (const k of marks) {
        if (!k.m.visible) continue;
        k.t += dt / k.dur;
        if (k.t >= 1) { k.m.visible = false; continue; }
        const e = 1 - Math.pow(1 - k.t, 2);
        k.m.scale.setScalar(k.size * (0.25 + 0.75 * e));
        k.m.material.opacity = (1 - k.t) * 0.9;
      }
      for (const s of swooshes) {
        if (!s.m.visible) continue;
        s.t += realDt / s.dur;
        if (s.t >= 1) { s.m.visible = false; continue; }
        s.m.material.opacity = (1 - s.t) * 0.85;
      }
      updateSparks(dt);
      updateConfetti(dt);
    },
    render() {
      pU.uScale.value = (api._h || 720) / (2 * Math.tan((camera.fov * Math.PI) / 360));
      if (composer) {
        finalU.uTime.value = time; finalU.uPunch.value = post.punch; finalU.uSlow.value = post.slow; finalU.uCenter.value.copy(post.center);
        composer.render();
      } else renderer.render(scene, camera);
    },
    reset() { sp.life.fill(0); for (const r of rings) r.s.visible = false; for (const k of marks) k.m.visible = false; ballState.hot = false; },
  });
  return api;
}
