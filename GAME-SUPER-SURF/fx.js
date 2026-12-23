// fx.js — ポストプロセス（ブルーム・光芒・レンズの水滴）と、しぶき・霧のパーティクル、ボードの航跡。
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { facePoint } from './wavemath.js';

const FinalShader = {
  uniforms: {
    tDiffuse: { value: null }, uTime: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) },
    uSpeed: { value: 0 }, uFlash: { value: 0 }, uFade: { value: 0 },
    uSunPos: { value: new THREE.Vector2(0.5, 0.5) }, uSunVis: { value: 0 },
    uTube: { value: 0 }, uUnder: { value: 0 }, uDrops: { value: 0 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform float uTime, uSpeed, uFlash, uFade, uSunVis, uTube, uUnder, uDrops;
    uniform vec2 uRes, uSunPos;
    varying vec2 vUv;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec2 uv = vUv;
      float asp = uRes.x / uRes.y;
      // レンズについた水滴（しぶきを浴びたあと）
      float dropHi = 0.0;
      if (uDrops > 0.01) {
        for (int k = 0; k < 2; k++) {
          float sc = k == 0 ? 7.0 : 13.0;
          vec2 g = vec2(uv.x * asp, uv.y + uTime * 0.012 * float(k + 1)) * sc;
          vec2 id = floor(g), f = fract(g) - 0.5;
          float h = hash(id + float(k) * 17.0);
          vec2 o = (vec2(hash(id + 3.1), hash(id + 7.7)) - 0.5) * 0.5;
          float r = 0.1 + 0.22 * hash(id + 1.3);
          float dd = length(f - o);
          float on = step(1.0 - uDrops * 0.42, h) * smoothstep(r, r * 0.6, dd);
          uv -= (f - o) * on * 0.05;
          dropHi += on * smoothstep(r * 0.55, r * 0.2, length(f - o - vec2(-0.3, 0.3) * r)) * 0.24;
        }
      }
      vec2 c = uv - 0.5;
      float r = length(c * vec2(asp, 1.0));
      // 速いときは周辺が流れる
      float blur = uSpeed * uSpeed * 0.04 * smoothstep(0.15, 0.9, r);
      vec3 col = vec3(0.0); float tot = 0.0;
      for (int i = 0; i < 6; i++) {
        float t = float(i) / 5.0, w = 1.0 - t * 0.5;
        col += texture2D(tDiffuse, 0.5 + c * (1.0 - blur * t)).rgb * w; tot += w;
      }
      col /= tot;
      float ab = (0.0009 + uSpeed * 0.001) * r;
      col.r = mix(col.r, texture2D(tDiffuse, 0.5 + c * (1.0 + ab)).r, 0.6);
      col.b = mix(col.b, texture2D(tDiffuse, 0.5 + c * (1.0 - ab)).b, 0.6);
      #ifdef RAYS
      // 夕日の光芒: 太陽に向かって明るい部分をたどる
      if (uSunVis > 0.01) {
        vec2 dir = (uSunPos - uv) / float(RAYS) * 0.85;
        vec2 p = uv; float ill = 1.0; vec3 rays = vec3(0.0);
        float jit = hash(vUv * uRes + fract(uTime) * 61.0);
        p += dir * jit;
        for (int i = 0; i < RAYS; i++) {
          p += dir;
          vec3 s = texture2D(tDiffuse, p).rgb;
          float l = max(s.r, max(s.g, s.b));
          rays += s * smoothstep(1.4, 5.0, l) * ill;
          ill *= 0.955;
        }
        col += rays * (0.62 / float(RAYS)) * uSunVis * vec3(1.0, 0.8, 0.6);
      }
      #endif
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(lum), col, 1.12);
      col *= mix(vec3(0.95, 0.97, 1.08), vec3(1.06, 1.0, 0.94), smoothstep(0.0, 0.7, lum));
      // 水の中（ワイプアウト）
      col = mix(col, col * vec3(0.25, 0.7, 0.75) + vec3(0.0, 0.05, 0.07), uUnder);
      float vig = 1.0 - smoothstep(0.35, 1.1, r);
      col *= mix(1.0, vig, 0.5 + uTube * 0.3 + uSpeed * 0.1);
      col += vec3(dropHi) * (0.4 + lum);
      col += vec3(uFlash) * vec3(1.0, 0.95, 0.85);
      col *= 1.0 - uFade;
      col += (hash(vUv * uRes + fract(uTime) * 100.0) - 0.5) * 0.018 * (0.4 + lum);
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
      gl_FragColor = vec4(min(c, vec3(40.0)), 1.0);
    }`,
};

export function createFx({ renderer, scene, camera, low }) {
  let time = 0;
  let composer = null, U = null;
  if (!low) {
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    composer = new EffectComposer(renderer, rt);
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(new ShaderPass(SanitizeShader));
    composer.addPass(new UnrealBloomPass(new THREE.Vector2(4, 4), 0.42, 0.72, 1.05));
    const fs = { ...FinalShader, defines: { RAYS: 22 } };
    const finalPass = new ShaderPass(fs);
    composer.addPass(finalPass);
    composer.addPass(new OutputPass());
    U = finalPass.uniforms;
  }
  const state = { speed: 0, flash: 0, fade: 0, tube: 0, under: 0, drops: 0, rays: 1 };

  // ---------------------------------------------------------------- しぶき（加算の小さな粒）
  const MAX = low ? 1400 : 5200;
  const sp = {
    pos: new Float32Array(MAX * 3), col: new Float32Array(MAX * 3), size: new Float32Array(MAX),
    vel: new Float32Array(MAX * 3), base: new Float32Array(MAX * 3),
    life: new Float32Array(MAX), max: new Float32Array(MAX), drag: new Float32Array(MAX), grav: new Float32Array(MAX),
    bsize: new Float32Array(MAX), next: 0,
  };
  const spGeo = new THREE.BufferGeometry();
  spGeo.setAttribute('position', new THREE.BufferAttribute(sp.pos, 3).setUsage(THREE.DynamicDrawUsage));
  spGeo.setAttribute('aColor', new THREE.BufferAttribute(sp.col, 3).setUsage(THREE.DynamicDrawUsage));
  spGeo.setAttribute('aSize', new THREE.BufferAttribute(sp.size, 1).setUsage(THREE.DynamicDrawUsage));
  const pointUniforms = { uScale: { value: 500 } };
  const sprays = new THREE.Points(spGeo, new THREE.ShaderMaterial({
    uniforms: pointUniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: /* glsl */`
      attribute float aSize; attribute vec3 aColor; uniform float uScale; varying vec3 vColor;
      void main() {
        vColor = aColor;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = aSize > 0.0 ? clamp(aSize * uScale / -mv.z, 1.5, 64.0) : 0.0;
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vColor;
      void main() {
        float a = 1.0 - smoothstep(0.0, 0.5, length(gl_PointCoord - 0.5));
        gl_FragColor = vec4(vColor * a * a, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  sprays.frustumCulled = false; sprays.renderOrder = 6;
  scene.add(sprays);
  /** 風（波の枠から見た空気の流れ）。しぶきは時間がたつとこの速度に寄っていく。 */
  const wind = { x: -6, y: 0, z: -2.5 };
  function spray(x, y, z, vx, vy, vz, bright, life, size, drag = 0.6, grav = 9.8, warm = 0.5) {
    const i = sp.next; sp.next = (sp.next + 1) % MAX;
    sp.pos[i * 3] = x; sp.pos[i * 3 + 1] = y; sp.pos[i * 3 + 2] = z;
    sp.vel[i * 3] = vx; sp.vel[i * 3 + 1] = vy; sp.vel[i * 3 + 2] = vz;
    sp.base[i * 3] = bright * (0.85 + 0.25 * warm); sp.base[i * 3 + 1] = bright * (0.8 + 0.05 * warm); sp.base[i * 3 + 2] = bright * (0.9 - 0.35 * warm);
    sp.life[i] = life; sp.max[i] = life; sp.bsize[i] = size; sp.drag[i] = drag; sp.grav[i] = grav;
  }
  function updateSprays(dt) {
    for (let i = 0; i < MAX; i++) {
      if (sp.life[i] <= 0) { if (sp.size[i] !== 0) sp.size[i] = 0; continue; }
      sp.life[i] -= dt;
      const j = i * 3, k = Math.min(1, sp.drag[i] * dt);
      sp.vel[j] += (wind.x - sp.vel[j]) * k;
      sp.vel[j + 1] += (wind.y - sp.vel[j + 1]) * k * 0.4 - sp.grav[i] * dt;
      sp.vel[j + 2] += (wind.z - sp.vel[j + 2]) * k;
      sp.pos[j] += sp.vel[j] * dt; sp.pos[j + 1] += sp.vel[j + 1] * dt; sp.pos[j + 2] += sp.vel[j + 2] * dt;
      const f = Math.max(0, sp.life[i] / sp.max[i]);
      const a = Math.min(1, f * 2.2) * Math.min(1, (1 - f) * 12 + 0.25);
      sp.col[j] = sp.base[j] * a; sp.col[j + 1] = sp.base[j + 1] * a; sp.col[j + 2] = sp.base[j + 2] * a;
      sp.size[i] = sp.life[i] > 0 ? sp.bsize[i] * (0.6 + 0.4 * f) : 0;
    }
    spGeo.attributes.position.needsUpdate = true;
    spGeo.attributes.aColor.needsUpdate = true;
    spGeo.attributes.aSize.needsUpdate = true;
  }

  // ---------------------------------------------------------------- 霧・泡の煙（アルファ合成の大きな粒）
  const MN = low ? 260 : 900;
  const mi = {
    pos: new Float32Array(MN * 3), vel: new Float32Array(MN * 3), par: new Float32Array(MN * 4),   // par: size, alpha, life01, seed
    life: new Float32Array(MN), max: new Float32Array(MN), bsize: new Float32Array(MN), grow: new Float32Array(MN), balpha: new Float32Array(MN), next: 0,
  };
  const miGeo = new THREE.BufferGeometry();
  miGeo.setAttribute('position', new THREE.BufferAttribute(mi.pos, 3).setUsage(THREE.DynamicDrawUsage));
  miGeo.setAttribute('aPar', new THREE.BufferAttribute(mi.par, 4).setUsage(THREE.DynamicDrawUsage));
  const mistUniforms = { uScale: pointUniforms.uScale, uSunDir: { value: new THREE.Vector3(1, 0.1, -0.2).normalize() }, uTube: { value: 0 } };
  const mist = new THREE.Points(miGeo, new THREE.ShaderMaterial({
    uniforms: mistUniforms, transparent: true, depthWrite: false, fog: false,
    vertexShader: /* glsl */`
      attribute vec4 aPar; uniform float uScale; uniform vec3 uSunDir; varying float vA; varying float vSeed; varying float vBack;
      void main() {
        vA = aPar.y; vSeed = aPar.w;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vec3 vd = normalize((cameraPosition - position));
        vBack = pow(max(dot(-vd, uSunDir), 0.0), 2.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = aPar.x > 0.0 ? clamp(aPar.x * uScale / -mv.z, 2.0, 420.0) : 0.0;
      }`,
    fragmentShader: /* glsl */`
      varying float vA; varying float vSeed; varying float vBack; uniform float uTube;
      void main() {
        vec2 p = gl_PointCoord - 0.5;
        float r = length(p);
        float a = (1.0 - smoothstep(0.12, 0.5, r));
        a *= 0.75 + 0.25 * sin(p.x * 17.0 + vSeed * 40.0) * sin(p.y * 13.0 + vSeed * 23.0);
        vec3 lit = mix(vec3(0.52, 0.48, 0.66), vec3(1.25, 0.92, 0.7), clamp(0.45 + p.y * -0.9 + vBack * 0.8, 0.0, 1.0));
        lit += vec3(1.3, 0.6, 0.2) * vBack * 0.9;
        lit *= mix(1.0, 0.55, uTube);
        gl_FragColor = vec4(lit, a * vA);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  mist.frustumCulled = false; mist.renderOrder = 5;
  scene.add(mist);
  function puff(x, y, z, vx, vy, vz, size, life, alpha = 0.5, grow = 1.2) {
    const i = mi.next; mi.next = (mi.next + 1) % MN;
    mi.pos[i * 3] = x; mi.pos[i * 3 + 1] = y; mi.pos[i * 3 + 2] = z;
    mi.vel[i * 3] = vx; mi.vel[i * 3 + 1] = vy; mi.vel[i * 3 + 2] = vz;
    mi.life[i] = life; mi.max[i] = life; mi.bsize[i] = size; mi.grow[i] = grow; mi.balpha[i] = alpha; mi.par[i * 4 + 3] = Math.random();
  }
  function updateMist(dt) {
    for (let i = 0; i < MN; i++) {
      if (mi.life[i] <= 0) { if (mi.par[i * 4] !== 0) mi.par[i * 4] = 0; continue; }
      mi.life[i] -= dt;
      const j = i * 3, k = Math.min(1, 1.1 * dt);
      mi.vel[j] += (wind.x - mi.vel[j]) * k;
      mi.vel[j + 1] += (0.3 - mi.vel[j + 1]) * k - 2.2 * dt;
      mi.vel[j + 2] += (wind.z - mi.vel[j + 2]) * k;
      mi.pos[j] += mi.vel[j] * dt; mi.pos[j + 1] = Math.max(0.15, mi.pos[j + 1] + mi.vel[j + 1] * dt); mi.pos[j + 2] += mi.vel[j + 2] * dt;
      const f = Math.max(0, mi.life[i] / mi.max[i]);
      mi.par[i * 4] = mi.life[i] > 0 ? mi.bsize[i] * (1 + (1 - f) * mi.grow[i]) : 0;
      mi.par[i * 4 + 1] = mi.balpha[i] * Math.min(1, f * 1.6) * Math.min(1, (1 - f) * 8);
    }
    miGeo.attributes.position.needsUpdate = true;
    miGeo.attributes.aPar.needsUpdate = true;
  }

  // ---------------------------------------------------------------- ボードの航跡（フェイスに残る白い線）
  const TN = low ? 50 : 90;
  const trail = [];   // { x, u, age, w }
  const trGeo = new THREE.BufferGeometry();
  const trPos = new Float32Array(TN * 2 * 3), trA = new Float32Array(TN * 2 * 2);
  trGeo.setAttribute('position', new THREE.BufferAttribute(trPos, 3).setUsage(THREE.DynamicDrawUsage));
  trGeo.setAttribute('aUA', new THREE.BufferAttribute(trA, 2).setUsage(THREE.DynamicDrawUsage));
  const trIdx = [];
  for (let i = 0; i < TN - 1; i++) { const a = i * 2; trIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  trGeo.setIndex(trIdx);
  const trailMesh = new THREE.Mesh(trGeo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: 'attribute vec2 aUA; varying vec2 vUA; void main(){ vUA = aUA; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */`
      varying vec2 vUA;
      void main() {
        float e = 1.0 - abs(vUA.x * 2.0 - 1.0);
        float a = e * e * vUA.y;
        gl_FragColor = vec4(vec3(1.15, 1.0, 0.86), a * 0.42);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  trailMesh.frustumCulled = false; trailMesh.renderOrder = 3;
  scene.add(trailMesh);
  let trailAcc = 0;
  const _f = {};
  /** 航跡に 1 点足す（x, u はフェイス上の位置、w は幅、theta は進む向き）。 */
  function trailPush(x, u, w, theta = 0) {
    trail.unshift({ x, u, age: 0, w, px: -Math.sin(theta), pu: Math.cos(theta) });
    if (trail.length > TN) trail.pop();
  }
  /** vx … 波の枠から見た水面の x 方向の流れ（= -ピールの速さ）、vu … フェイスを登る流れ（u/秒） */
  function updateTrail(dt, S, vx, vu) {
    let n = 0;
    for (let i = 0; i < trail.length && n < TN; i++) {
      const p = trail[i];
      p.age += dt; p.x += vx * dt; p.u += vu * dt;
      const life = 1 - p.age / 1.15;
      if (life <= 0 || p.u > 1.08) { trail.length = i; break; }
      // 折れ線に見えないよう、前後 2 点ずつとならして角を丸める
      let sx = p.x * 3, su = p.u * 3, sw = 3;
      for (let k = 1; k <= 2; k++) {
        const wk = 3 - k, q0 = trail[i - k], q1 = trail[i + k];
        if (q0) { sx += q0.x * wk; su += q0.u * wk; sw += wk; }
        if (q1) { sx += (q1.x + vx * dt) * wk; su += (q1.u + vu * dt) * wk; sw += wk; }
      }
      sx /= sw; su /= sw;
      const f = facePoint(sx, su, S, _f);
      // 面の法線（z-y 平面で登る向きを 90° 回す）
      const nz = f.ty, ny = -f.tz;
      const w = p.w * (0.6 + p.age * 0.9);
      const j = n * 6;
      const wx = p.px * w, wu = p.pu * w;
      trPos[j] = sx - wx; trPos[j + 1] = f.y + ny * 0.04 - f.ty * wu; trPos[j + 2] = f.z + nz * 0.04 - f.tz * wu;
      trPos[j + 3] = sx + wx; trPos[j + 4] = f.y + ny * 0.04 + f.ty * wu; trPos[j + 5] = f.z + nz * 0.04 + f.tz * wu;
      const a = Math.min(1, life * 1.4) * Math.min(1, p.age * 6 + 0.2) * (p.u > 0.95 ? Math.max(0, (1.08 - p.u) / 0.13) : 1);
      trA[n * 4] = 0; trA[n * 4 + 1] = a; trA[n * 4 + 2] = 1; trA[n * 4 + 3] = a;
      n++;
    }
    trGeo.setDrawRange(0, Math.max(0, (n - 1) * 6));
    trGeo.attributes.position.needsUpdate = true;
    trGeo.attributes.aUA.needsUpdate = true;
  }
  function clearTrail() { trail.length = 0; trGeo.setDrawRange(0, 0); }

  const _v = new THREE.Vector3();
  return {
    state, wind, spray, puff, trailPush, updateTrail, clearTrail,
    get composer() { return composer; },
    setSize(w, h, pr) {
      renderer.setPixelRatio(pr);
      renderer.setSize(w, h, false);
      if (composer) { composer.setPixelRatio(pr); composer.setSize(w, h); U.uRes.value.set(w * pr, h * pr); }
    },
    update(dt) {
      time += dt;
      updateSprays(dt); updateMist(dt);
      mistUniforms.uTube.value = state.tube;
    },
    setSun(dir) { mistUniforms.uSunDir.value.copy(dir); },
    render(sunDir) {
      pointUniforms.uScale.value = (renderer.domElement.height) / (2 * Math.tan((camera.fov * Math.PI) / 360));
      if (!composer) { renderer.render(scene, camera); return; }
      U.uTime.value = time; U.uSpeed.value = state.speed; U.uFlash.value = state.flash; U.uFade.value = state.fade;
      U.uTube.value = state.tube; U.uUnder.value = state.under; U.uDrops.value = state.drops;
      // 太陽の画面上の位置（光芒の中心）
      _v.copy(camera.position).addScaledVector(sunDir, 1000).project(camera);
      const front = _v.z < 1 ? 1 : 0;
      const sx = _v.x * 0.5 + 0.5, sy = _v.y * 0.5 + 0.5;
      const edge = Math.max(Math.abs(_v.x), Math.abs(_v.y));
      U.uSunPos.value.set(sx, sy);
      U.uSunVis.value = front * Math.max(0, Math.min(1, (1.5 - edge) / 0.5)) * (1 - state.under) * state.rays;
      composer.render();
    },
  };
}
