// fx.js — ポストプロセス（ブルーム・レンズフレア・スピードのぼかし）と粒子（雪煙・きらめき・紙吹雪）、シュプール。
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const FinalShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 }, uSpeed: { value: 0 }, uFlash: { value: 0 }, uFade: { value: 0 }, uAir: { value: 0 }, uHit: { value: 0 },
    uRes: { value: new THREE.Vector2(1, 1) }, uSun: { value: new THREE.Vector2(0.3, 0.8) }, uSunVis: { value: 0 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform float uTime, uSpeed, uFlash, uFade, uAir, uHit, uSunVis;
    uniform vec2 uRes, uSun;
    varying vec2 vUv;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec2 c = vUv - 0.5;
      vec2 asp = vec2(uRes.x / uRes.y, 1.0);
      float r = length(c * asp);
      // 放射状のぼかし: 画面の中心（進む先）はくっきり、周辺が流れる
      float blur = (uSpeed * uSpeed * 0.050 + uHit * 0.03) * smoothstep(0.12, 0.9, r);
      vec3 col = vec3(0.0); float tot = 0.0;
      for (int i = 0; i < 7; i++) {
        float t = float(i) / 6.0;
        float w = 1.0 - t * 0.55;
        col += texture2D(tDiffuse, 0.5 + c * (1.0 - blur * t)).rgb * w;
        tot += w;
      }
      col /= tot;
      float ab = (0.0006 + uSpeed * 0.0009 + uHit * 0.008) * r;
      col.r = mix(col.r, texture2D(tDiffuse, 0.5 + c * (1.0 + ab)).r, 0.6);
      col.b = mix(col.b, texture2D(tDiffuse, 0.5 + c * (1.0 - ab)).b, 0.6);

      // レンズフレア（太陽が画面に入っているとき）
      if (uSunVis > 0.001) {
        vec2 p = c * asp, sp = (uSun - 0.5) * asp;
        vec2 dv = p - sp; float d = length(dv);
        vec3 fl = vec3(1.0, 0.93, 0.78) * 0.30 * exp(-d * d * 7.0);
        fl += vec3(1.0, 0.86, 0.62) * 0.16 / (1.0 + pow(abs(dv.y) * 46.0, 2.0)) * exp(-pow(abs(dv.x) * 1.15, 2.0));
        float ang = atan(dv.y, dv.x);
        fl += vec3(1.0, 0.95, 0.85) * 0.10 * pow(abs(cos(ang * 3.0 + 0.35)), 60.0) * exp(-d * 2.2);
        // ゴースト: 太陽と画面中心を結ぶ線の上
        vec2 g1 = sp * -0.38, g2 = sp * -0.78, g3 = sp * 0.46, g4 = sp * -1.25;
        fl += vec3(0.35, 0.85, 1.0) * 0.07 * smoothstep(0.070, 0.055, length(p - g1));
        fl += vec3(1.0, 0.55, 0.30) * 0.05 * smoothstep(0.125, 0.105, length(p - g2)) * smoothstep(0.07, 0.12, length(p - g2) + 0.03);
        fl += vec3(0.75, 1.0, 0.55) * 0.045 * smoothstep(0.035, 0.026, length(p - g3));
        fl += vec3(0.55, 0.65, 1.0) * 0.05 * smoothstep(0.21, 0.19, length(p - g4)) * smoothstep(0.15, 0.2, length(p - g4));
        col += fl * uSunVis;
      }

      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(lum), col, 1.14 + uAir * 0.08);
      // 影は少し青く、明るいところは少し暖かく
      col *= mix(vec3(0.93, 0.98, 1.08), vec3(1.04, 1.0, 0.96), smoothstep(0.1, 0.9, lum));
      float vig = 1.0 - smoothstep(0.45, 1.15, r);
      col *= mix(1.0, vig, 0.34 + uSpeed * 0.16);
      col += vec3(0.9, 0.05, 0.1) * uHit * smoothstep(0.38, 1.0, r) * 0.5;
      col += vec3(uFlash);
      col *= 1.0 - uFade;
      col += (hash(vUv * uRes + fract(uTime) * 100.0) - 0.5) * 0.012 * (0.4 + lum);
      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }`,
};

const SanitizeShader = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; varying vec2 vUv;
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      if (!(c.r >= 0.0 && c.g >= 0.0 && c.b >= 0.0)) c = vec3(0.0);
      gl_FragColor = vec4(min(c, vec3(48.0)), 1.0);
    }`,
};

export function createFx({ renderer, scene, camera, course, sunDir, quality = 'high' }) {
  const LOW = quality === 'low';
  let time = 0;

  // ---------------------------------------------------------------- post
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: LOW ? 0 : 4 });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  if (!LOW) {
    composer.addPass(new ShaderPass(SanitizeShader));
    composer.addPass(new UnrealBloomPass(new THREE.Vector2(4, 4), 0.34, 0.72, 1.45));
  }
  const finalPass = new ShaderPass(FinalShader);
  composer.addPass(finalPass);
  composer.addPass(new OutputPass());
  const U = finalPass.uniforms;
  const pointUniforms = { uScale: { value: 500 } };
  const sunWorld = new THREE.Vector3(), sunNdc = new THREE.Vector3(), camDir = new THREE.Vector3();

  // ---------------------------------------------------------------- 雪煙（やわらかい白い粒。加算ではなく通常の合成）
  const MAX = LOW ? 1400 : 3600;
  const sp = {
    pos: new Float32Array(MAX * 3), vel: new Float32Array(MAX * 3),
    size: new Float32Array(MAX), alpha: new Float32Array(MAX), shade: new Float32Array(MAX),
    life: new Float32Array(MAX), max: new Float32Array(MAX), s0: new Float32Array(MAX), s1: new Float32Array(MAX),
    a0: new Float32Array(MAX), grav: new Float32Array(MAX), drag: new Float32Array(MAX), next: 0,
  };
  const spGeo = new THREE.BufferGeometry();
  spGeo.setAttribute('position', new THREE.BufferAttribute(sp.pos, 3).setUsage(THREE.DynamicDrawUsage));
  spGeo.setAttribute('aSize', new THREE.BufferAttribute(sp.size, 1).setUsage(THREE.DynamicDrawUsage));
  spGeo.setAttribute('aAlpha', new THREE.BufferAttribute(sp.alpha, 1).setUsage(THREE.DynamicDrawUsage));
  spGeo.setAttribute('aShade', new THREE.BufferAttribute(sp.shade, 1));
  const spray = new THREE.Points(spGeo, new THREE.ShaderMaterial({
    uniforms: pointUniforms, transparent: true, depthWrite: false, fog: false,
    vertexShader: /* glsl */`
      attribute float aSize, aAlpha, aShade; uniform float uScale; varying float vAlpha, vShade;
      void main() {
        vAlpha = aAlpha; vShade = aShade;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = aAlpha > 0.0 ? clamp(aSize * uScale / -mv.z, 1.0, 420.0) : 0.0;
      }`,
    fragmentShader: /* glsl */`
      varying float vAlpha, vShade;
      void main() {
        vec2 q = gl_PointCoord - 0.5;
        float d = length(q);
        float a = (1.0 - smoothstep(0.12, 0.5, d)) * vAlpha;
        if (a < 0.004) discard;
        // 上は日なたの白、下は影の青
        vec3 lit = vec3(1.30, 1.27, 1.22), shd = vec3(0.50, 0.62, 0.86);
        vec3 col = mix(shd, lit, clamp(vShade + (0.5 - gl_PointCoord.y) * 0.9, 0.0, 1.0));
        gl_FragColor = vec4(col, a);
      }`,
  }));
  spray.frustumCulled = false; spray.renderOrder = 5;
  scene.add(spray);
  function puff(x, y, z, vx, vy, vz, life, s0, s1, alpha, grav = 3.5, drag = 1.6, shade = 0.6) {
    const i = sp.next; sp.next = (sp.next + 1) % MAX;
    sp.pos[i * 3] = x; sp.pos[i * 3 + 1] = y; sp.pos[i * 3 + 2] = z;
    sp.vel[i * 3] = vx; sp.vel[i * 3 + 1] = vy; sp.vel[i * 3 + 2] = vz;
    sp.life[i] = life; sp.max[i] = life; sp.s0[i] = s0; sp.s1[i] = s1; sp.a0[i] = alpha; sp.grav[i] = grav; sp.drag[i] = drag;
    sp.shade[i] = shade;
    spGeo.attributes.aShade.needsUpdate = true;
  }
  function updateSpray(dt) {
    for (let i = 0; i < MAX; i++) {
      if (sp.life[i] <= 0) { if (sp.alpha[i] !== 0) sp.alpha[i] = 0; continue; }
      sp.life[i] -= dt;
      const k = Math.max(0, sp.life[i] / sp.max[i]);
      const dr = Math.exp(-sp.drag[i] * dt);
      sp.vel[i * 3] *= dr; sp.vel[i * 3 + 1] = sp.vel[i * 3 + 1] * dr - sp.grav[i] * dt; sp.vel[i * 3 + 2] *= dr;
      sp.pos[i * 3] += sp.vel[i * 3] * dt; sp.pos[i * 3 + 1] += sp.vel[i * 3 + 1] * dt; sp.pos[i * 3 + 2] += sp.vel[i * 3 + 2] * dt;
      // 雪面より下には潜らない
      const g = course.height(sp.pos[i * 3], -sp.pos[i * 3 + 2]) + 0.05;
      if (sp.pos[i * 3 + 1] < g) { sp.pos[i * 3 + 1] = g; sp.vel[i * 3 + 1] = 0; }
      sp.size[i] = sp.s0[i] + (sp.s1[i] - sp.s0[i]) * (1 - k);
      sp.alpha[i] = sp.a0[i] * Math.min(1, k * 2.2) * Math.min(1, (1 - k) * 12);
    }
    spGeo.attributes.position.needsUpdate = true;
    spGeo.attributes.aSize.needsUpdate = true;
    spGeo.attributes.aAlpha.needsUpdate = true;
  }

  // ---------------------------------------------------------------- きらめき（加算。雪の結晶・ダイヤモンドダスト・火花）
  const GN = LOW ? 500 : 1500;
  const gl = {
    pos: new Float32Array(GN * 3), vel: new Float32Array(GN * 3), col: new Float32Array(GN * 3), base: new Float32Array(GN * 3),
    size: new Float32Array(GN), bsize: new Float32Array(GN), life: new Float32Array(GN), max: new Float32Array(GN), tw: new Float32Array(GN),
    grav: new Float32Array(GN), next: 0,
  };
  const glGeo = new THREE.BufferGeometry();
  glGeo.setAttribute('position', new THREE.BufferAttribute(gl.pos, 3).setUsage(THREE.DynamicDrawUsage));
  glGeo.setAttribute('aColor', new THREE.BufferAttribute(gl.col, 3).setUsage(THREE.DynamicDrawUsage));
  glGeo.setAttribute('aSize', new THREE.BufferAttribute(gl.size, 1).setUsage(THREE.DynamicDrawUsage));
  const glints = new THREE.Points(glGeo, new THREE.ShaderMaterial({
    uniforms: pointUniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: /* glsl */`
      attribute float aSize; attribute vec3 aColor; uniform float uScale; varying vec3 vColor;
      void main() {
        vColor = aColor;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = aSize > 0.0 ? max(1.5, aSize * uScale / -mv.z) : 0.0;
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vColor;
      void main() {
        vec2 q = abs(gl_PointCoord - 0.5);
        float a = max(0.0, 1.0 - (q.x + q.y) * 2.4);          // ひし形
        a = a * a + 0.6 * max(0.0, 1.0 - max(q.x * 9.0 + q.y * 1.6, q.y * 9.0 + q.x * 1.6));   // 十字の光条
        gl_FragColor = vec4(vColor * a, 1.0);
      }`,
  }));
  glints.frustumCulled = false; glints.renderOrder = 6;
  scene.add(glints);
  function glint(x, y, z, vx, vy, vz, r, g, b, life, size, grav = 2, tw = 1) {
    const i = gl.next; gl.next = (gl.next + 1) % GN;
    gl.pos[i * 3] = x; gl.pos[i * 3 + 1] = y; gl.pos[i * 3 + 2] = z;
    gl.vel[i * 3] = vx; gl.vel[i * 3 + 1] = vy; gl.vel[i * 3 + 2] = vz;
    gl.base[i * 3] = r; gl.base[i * 3 + 1] = g; gl.base[i * 3 + 2] = b;
    gl.life[i] = life; gl.max[i] = life; gl.bsize[i] = size; gl.grav[i] = grav; gl.tw[i] = tw;
  }
  function updateGlints(dt, t) {
    for (let i = 0; i < GN; i++) {
      if (gl.life[i] <= 0) { if (gl.size[i] !== 0) gl.size[i] = 0; continue; }
      gl.life[i] -= dt;
      const k = Math.max(0, gl.life[i] / gl.max[i]);
      gl.vel[i * 3 + 1] -= gl.grav[i] * dt;
      gl.pos[i * 3] += gl.vel[i * 3] * dt; gl.pos[i * 3 + 1] += gl.vel[i * 3 + 1] * dt; gl.pos[i * 3 + 2] += gl.vel[i * 3 + 2] * dt;
      const tw = gl.tw[i] > 0 ? 0.35 + 0.65 * Math.max(0, Math.sin(t * (9 + (i % 7) * 2.3) + i)) : 1;
      const f = Math.min(1, k * 3) * Math.min(1, (1 - k) * 8) * tw;
      gl.col[i * 3] = gl.base[i * 3] * f; gl.col[i * 3 + 1] = gl.base[i * 3 + 1] * f; gl.col[i * 3 + 2] = gl.base[i * 3 + 2] * f;
      gl.size[i] = gl.bsize[i];
    }
    glGeo.attributes.position.needsUpdate = true;
    glGeo.attributes.aColor.needsUpdate = true;
    glGeo.attributes.aSize.needsUpdate = true;
  }

  // ---------------------------------------------------------------- 紙吹雪（ゴール）
  const CN = LOW ? 300 : 900;
  const cf = { pos: new Float32Array(CN * 3), vel: new Float32Array(CN * 3), col: new Float32Array(CN * 3), size: new Float32Array(CN), life: new Float32Array(CN), ph: new Float32Array(CN), next: 0, live: 0 };
  const cfGeo = new THREE.BufferGeometry();
  cfGeo.setAttribute('position', new THREE.BufferAttribute(cf.pos, 3).setUsage(THREE.DynamicDrawUsage));
  cfGeo.setAttribute('aColor', new THREE.BufferAttribute(cf.col, 3));
  cfGeo.setAttribute('aSize', new THREE.BufferAttribute(cf.size, 1).setUsage(THREE.DynamicDrawUsage));
  const confetti = new THREE.Points(cfGeo, new THREE.ShaderMaterial({
    uniforms: pointUniforms, transparent: false, depthWrite: true, fog: false,
    vertexShader: /* glsl */`
      attribute float aSize; attribute vec3 aColor; uniform float uScale; varying vec3 vColor;
      void main() {
        vColor = aColor;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = aSize > 0.0 ? max(2.0, abs(aSize) * uScale / -mv.z) : 0.0;
      }`,
    fragmentShader: 'varying vec3 vColor; void main() { vec2 q = abs(gl_PointCoord - 0.5); if (q.y > 0.3) discard; gl_FragColor = vec4(vColor, 1.0); }',
  }));
  confetti.frustumCulled = false; confetti.visible = false;
  scene.add(confetti);
  const CF_COLORS = [[1.6, 0.25, 0.45], [0.15, 0.95, 1.6], [1.7, 1.25, 0.25], [0.8, 1.7, 0.25], [1.6, 1.6, 1.6], [0.6, 0.4, 1.7]];
  function emitConfetti(x, y, z, n = 200, spread = 9) {
    confetti.visible = true; cf.live = 8;
    for (let j = 0; j < n; j++) {
      const i = cf.next; cf.next = (cf.next + 1) % CN;
      cf.pos[i * 3] = x + (Math.random() - 0.5) * 2; cf.pos[i * 3 + 1] = y; cf.pos[i * 3 + 2] = z + (Math.random() - 0.5) * 2;
      const a = Math.random() * 6.283, v = Math.random() * spread;
      cf.vel[i * 3] = Math.cos(a) * v; cf.vel[i * 3 + 1] = 6 + Math.random() * 9; cf.vel[i * 3 + 2] = Math.sin(a) * v;
      const c = CF_COLORS[Math.floor(Math.random() * CF_COLORS.length)];
      cf.col[i * 3] = c[0]; cf.col[i * 3 + 1] = c[1]; cf.col[i * 3 + 2] = c[2];
      cf.life[i] = 4 + Math.random() * 3; cf.ph[i] = Math.random() * 6.283;
    }
    cfGeo.attributes.aColor.needsUpdate = true;
  }
  function updateConfetti(dt, t) {
    if (cf.live <= 0) { confetti.visible = false; return; }
    cf.live -= dt;
    for (let i = 0; i < CN; i++) {
      if (cf.life[i] <= 0) { cf.size[i] = 0; continue; }
      cf.life[i] -= dt;
      cf.vel[i * 3] *= Math.exp(-1.2 * dt); cf.vel[i * 3 + 2] *= Math.exp(-1.2 * dt);
      cf.vel[i * 3 + 1] = Math.max(-2.2, cf.vel[i * 3 + 1] - 9 * dt);
      cf.pos[i * 3] += (cf.vel[i * 3] + Math.sin(t * 3 + cf.ph[i]) * 1.2) * dt;
      cf.pos[i * 3 + 1] += cf.vel[i * 3 + 1] * dt;
      cf.pos[i * 3 + 2] += cf.vel[i * 3 + 2] * dt;
      cf.size[i] = 0.16 * (0.35 + 0.65 * Math.abs(Math.sin(t * 7 + cf.ph[i])));   // ひらひら
    }
    cfGeo.attributes.position.needsUpdate = true; cfGeo.attributes.aSize.needsUpdate = true;
  }

  // ---------------------------------------------------------------- シュプール（板が雪に刻む跡）
  const TN = LOW ? 260 : 620;
  const tr = { pos: new Float32Array(TN * 4 * 3), uv: new Float32Array(TN * 4 * 2), birth: new Float32Array(TN * 4), a: new Float32Array(TN * 4), next: 0, has: false, lx: 0, ls: 0, lw: 0, la: 0 };
  const trGeo = new THREE.BufferGeometry();
  trGeo.setAttribute('position', new THREE.BufferAttribute(tr.pos, 3).setUsage(THREE.DynamicDrawUsage));
  trGeo.setAttribute('uv', new THREE.BufferAttribute(tr.uv, 2));
  trGeo.setAttribute('aBirth', new THREE.BufferAttribute(tr.birth, 1).setUsage(THREE.DynamicDrawUsage));
  trGeo.setAttribute('aAlpha', new THREE.BufferAttribute(tr.a, 1).setUsage(THREE.DynamicDrawUsage));
  {
    const idx = new Uint16Array(TN * 6);
    for (let i = 0; i < TN; i++) { const v = i * 4; idx.set([v, v + 1, v + 2, v + 1, v + 3, v + 2], i * 6); tr.uv.set([0, 0, 1, 0, 0, 1, 1, 1], i * 8); }
    trGeo.setIndex(new THREE.BufferAttribute(idx, 1));
  }
  const trailU = { uTime: { value: 0 }, uMaxAge: { value: 22 } };
  const trail = new THREE.Mesh(trGeo, new THREE.ShaderMaterial({
    uniforms: trailU, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide, fog: false,
    vertexShader: /* glsl */`
      attribute float aBirth, aAlpha; uniform float uTime, uMaxAge; varying vec2 vUv; varying float vA;
      void main() {
        vUv = uv;
        float age = uTime - aBirth;
        vA = aAlpha * (1.0 - smoothstep(uMaxAge * 0.55, uMaxAge, age));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */`
      varying vec2 vUv; varying float vA;
      void main() {
        float x = abs(vUv.x - 0.5) * 2.0;
        // 溝の底は影の青、両縁は削れて盛り上がった雪が光る
        float groove = 1.0 - smoothstep(0.35, 0.8, x);
        float rim = smoothstep(0.62, 0.82, x) * (1.0 - smoothstep(0.86, 1.0, x));
        vec3 col = mix(vec3(0.42, 0.56, 0.86), vec3(1.5, 1.48, 1.42), rim);
        float a = (groove * 0.62 + rim * 0.5) * vA;
        gl_FragColor = vec4(col, a);
      }`,
  }));
  trail.frustumCulled = false; trail.renderOrder = 2;
  scene.add(trail);
  /** 板の位置を 1 点足す。width = 跡の幅、alpha = 濃さ（0 で途切れ）。 */
  function trailPoint(x, s, width, alpha) {
    if (alpha <= 0.001) { tr.has = false; return; }
    if (!tr.has) { tr.has = true; tr.lx = x; tr.ls = s; tr.lw = width; tr.la = alpha; tr.lnx = 1; tr.lnz = 0; return; }
    const dx = x - tr.lx, ds = s - tr.ls, d = Math.hypot(dx, ds);
    if (d < 0.45) return;
    const nx = ds / d, ns = -dx / d;       // 進行方向に直角（x, s 平面）
    const i = tr.next; tr.next = (tr.next + 1) % TN;
    const o = i * 12;
    const put = (k, px, ps) => { tr.pos[o + k * 3] = px; tr.pos[o + k * 3 + 1] = course.height(px, ps) + 0.04; tr.pos[o + k * 3 + 2] = -ps; };
    const pnx = tr.pnx ?? nx, pns = tr.pns ?? ns;
    put(0, tr.lx - pnx * tr.lw / 2, tr.ls - pns * tr.lw / 2); put(1, tr.lx + pnx * tr.lw / 2, tr.ls + pns * tr.lw / 2);
    put(2, x - nx * width / 2, s - ns * width / 2); put(3, x + nx * width / 2, s + ns * width / 2);
    tr.birth[i * 4] = tr.birth[i * 4 + 1] = time - 0.02; tr.birth[i * 4 + 2] = tr.birth[i * 4 + 3] = time;
    tr.a[i * 4] = tr.a[i * 4 + 1] = tr.la; tr.a[i * 4 + 2] = tr.a[i * 4 + 3] = alpha;
    tr.lx = x; tr.ls = s; tr.lw = width; tr.la = alpha; tr.pnx = nx; tr.pns = ns;
    trGeo.attributes.position.needsUpdate = true; trGeo.attributes.aBirth.needsUpdate = true; trGeo.attributes.aAlpha.needsUpdate = true;
  }
  function trailBreak() { tr.has = false; tr.pnx = undefined; tr.pns = undefined; }

  // ---------------------------------------------------------------- まとめ
  const rnd = (a = 1) => (Math.random() - 0.5) * 2 * a;
  const api = {
    composer, uniforms: U,
    setSize(w, h, pixelRatio) {
      renderer.setPixelRatio(pixelRatio);
      renderer.setSize(w, h, false);
      composer.setPixelRatio(pixelRatio);
      composer.setSize(w, h);
      U.uRes.value.set(w * pixelRatio, h * pixelRatio);
    },
    render() {
      U.uTime.value = time;
      pointUniforms.uScale.value = (renderer.domElement.height) / (2 * Math.tan((camera.fov * Math.PI) / 360));
      // 太陽の画面上の位置（フレア用）
      sunWorld.copy(camera.position).addScaledVector(sunDir, 1000);
      sunNdc.copy(sunWorld).project(camera);
      camera.getWorldDirection(camDir);
      const facing = camDir.dot(sunDir);
      const inside = Math.max(0, 1 - Math.max(Math.abs(sunNdc.x), Math.abs(sunNdc.y)) * 0.72);
      U.uSunVis.value = facing > 0 ? Math.min(1, inside * 2.2) * Math.min(1, facing * 3) : 0;
      U.uSun.value.set(sunNdc.x * 0.5 + 0.5, sunNdc.y * 0.5 + 0.5);
      composer.render();
    },
    update(dt) {
      time += dt;
      trailU.uTime.value = time;
      updateSpray(dt); updateGlints(dt, time); updateConfetti(dt, time);
    },
    puff, glint, trailPoint, trailBreak, confetti: emitConfetti,
    /** エッジから上がる雪煙。pos = 板の位置、dir = 進行方向（単位）、side = 雪が飛ぶ側（±1）、amount 0..1 */
    carveSpray(pos, dirX, dirZ, side, amount, speed) {
      const n = Math.min(10, Math.ceil(amount * (LOW ? 3 : 7)));
      const px = -dirZ * side, pz = dirX * side;      // 進行方向に直角
      for (let i = 0; i < n; i++) {
        const back = Math.random() * 0.9 - 0.2;
        const out = 1.5 + Math.random() * 4.5 * amount;
        puff(pos.x - dirX * back + px * 0.2, pos.y + 0.08, pos.z - dirZ * back + pz * 0.2,
          dirX * speed * (0.25 + Math.random() * 0.3) + px * out + rnd(0.6), 1.0 + Math.random() * 3.2 * amount, dirZ * speed * (0.25 + Math.random() * 0.3) + pz * out + rnd(0.6),
          0.5 + Math.random() * 0.7, 0.22, 1.0 + amount * 1.6 + Math.random() * 0.8, 0.26 + amount * 0.3, 4.5, 2.2, 0.45 + Math.random() * 0.5);
      }
      if (Math.random() < amount * 0.8) {
        glint(pos.x + px * 0.4 + rnd(0.3), pos.y + 0.3 + Math.random() * 0.6, pos.z + pz * 0.4 + rnd(0.3),
          dirX * speed * 0.5 + px * 3 + rnd(1.5), 1.5 + Math.random() * 3, dirZ * speed * 0.5 + pz * 3 + rnd(1.5), 3.0, 2.9, 2.6, 0.5 + Math.random() * 0.5, 0.05, 5, 1);
      }
    },
    /** まっすぐ滑っているときの薄い雪煙（板の後ろ）。 */
    wake(pos, dirX, dirZ, speed) {
      puff(pos.x - dirX * 0.8 + rnd(0.15), pos.y + 0.05, pos.z - dirZ * 0.8 + rnd(0.15),
        dirX * speed * 0.3 + rnd(0.5), 0.5 + Math.random() * 0.8, dirZ * speed * 0.3 + rnd(0.5), 0.45 + Math.random() * 0.4, 0.2, 0.9, 0.16, 2.5, 2.4, 0.5);
    },
    /** 着地・踏み切り・転倒の雪しぶき。power 0..1 */
    burst(pos, dirX, dirZ, speed, power = 1) {
      const n = Math.round((LOW ? 26 : 70) * (0.4 + power));
      for (let i = 0; i < n; i++) {
        const a = Math.random() * 6.283, v = (1.5 + Math.random() * 6) * (0.5 + power * 0.8);
        puff(pos.x + Math.cos(a) * 0.4, pos.y + 0.1, pos.z + Math.sin(a) * 0.4,
          dirX * speed * 0.45 + Math.cos(a) * v, 1.2 + Math.random() * 5 * power, dirZ * speed * 0.45 + Math.sin(a) * v,
          0.7 + Math.random() * 0.9, 0.3, 1.6 + Math.random() * 1.8 * (0.5 + power), 0.5, 5, 1.8, 0.4 + Math.random() * 0.55);
      }
      for (let i = 0; i < (LOW ? 8 : 26) * power; i++) {
        const a = Math.random() * 6.283, v = 2 + Math.random() * 7;
        glint(pos.x, pos.y + 0.2, pos.z, dirX * speed * 0.5 + Math.cos(a) * v, 2 + Math.random() * 6, dirZ * speed * 0.5 + Math.sin(a) * v, 3.2, 3.0, 2.6, 0.5 + Math.random() * 0.7, 0.06, 7, 1);
      }
    },
    /** ゲート通過の光。 */
    gateBurst(x, y, z, r, g, b, perfect) {
      const n = (LOW ? 14 : 36) * (perfect ? 1.6 : 1);
      for (let i = 0; i < n; i++) {
        const a = Math.random() * 6.283, v = 2 + Math.random() * 6;
        glint(x + rnd(1.5), y + 0.5 + Math.random() * 1.8, z, Math.cos(a) * v, 1 + Math.random() * 5, -6 - Math.random() * 10, r * 3, g * 3, b * 3, 0.5 + Math.random() * 0.5, 0.07 + Math.random() * 0.05, 4, 1);
      }
    },
    /** カメラのまわりに漂う氷の結晶（ダイヤモンドダスト）。毎フレーム少しずつ足す。 */
    dust(cam, dirX, dirZ, speed) {
      const n = LOW ? 1 : 3;
      for (let i = 0; i < n; i++) {
        const d = 6 + Math.random() * 26;
        glint(cam.x + dirX * d + rnd(9), cam.y + rnd(3.2) - 0.4, cam.z + dirZ * d + rnd(9), rnd(0.3), -0.25, rnd(0.3), 1.7, 1.75, 1.9, 0.9 + Math.random() * 1.2, 0.022 + Math.random() * 0.022, 0.1, 1);
      }
    },
    reset() {
      sp.life.fill(0); gl.life.fill(0); cf.life.fill(0); cf.live = 0.01; tr.a.fill(0); trGeo.attributes.aAlpha.needsUpdate = true; trailBreak();
    },
  };
  return api;
}
