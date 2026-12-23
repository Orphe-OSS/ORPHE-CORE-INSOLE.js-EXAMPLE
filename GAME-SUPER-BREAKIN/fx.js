// fx.js — ポストプロセス（ブルーム・色調・フリーズ演出）と、火花・紙吹雪・手足の光の軌跡。
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const FinalShader = {
  uniforms: {
    tDiffuse: { value: null }, uTime: { value: 0 }, uFlash: { value: 0 }, uFreeze: { value: 0 }, uHype: { value: 0 },
    uFade: { value: 0 }, uPunch: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uTint: { value: new THREE.Color(1, 1, 1) },
    uCenter: { value: new THREE.Vector2(0.5, 0.5) },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform float uTime, uFlash, uFreeze, uHype, uFade, uPunch; uniform vec2 uRes, uCenter; uniform vec3 uTint;
    varying vec2 vUv;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec2 c = vUv - uCenter;
      float r = length((vUv - 0.5) * vec2(uRes.x / uRes.y, 1.0));
      // フリーズの瞬間と技のキメで、注目点へ向かう放射ブラー
      float blur = (uPunch * 0.09 + uFreeze * 0.018) * smoothstep(0.05, 0.8, length(c * vec2(uRes.x / uRes.y, 1.0)));
      vec3 col = vec3(0.0); float tot = 0.0;
      for (int i = 0; i < 6; i++) { float t = float(i) / 5.0; float w = 1.0 - t * 0.5; col += texture2D(tDiffuse, uCenter + c * (1.0 - blur * t)).rgb * w; tot += w; }
      col /= tot;
      float ab = (0.0012 + uPunch * 0.01 + uHype * 0.0012) * r;
      col.r = mix(col.r, texture2D(tDiffuse, 0.5 + (vUv - 0.5) * (1.0 + ab)).r, 0.6);
      col.b = mix(col.b, texture2D(tDiffuse, 0.5 + (vUv - 0.5) * (1.0 - ab)).b, 0.6);
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(lum), col, 1.12 + 0.18 * uHype);
      col *= mix(vec3(0.92, 0.97, 1.1), vec3(1.06, 1.0, 0.94), smoothstep(0.0, 0.7, lum));
      // フリーズ中は周辺を落として人物を浮かせる
      float vig = 1.0 - smoothstep(0.35, 1.08, r);
      col *= mix(1.0, vig, 0.55 + 0.35 * uFreeze);
      col += uTint * uFlash;
      col *= 1.0 - uFade;
      col += (hash(vUv * uRes + fract(uTime) * 100.0) - 0.5) * 0.022 * (0.4 + lum);
      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }`,
};
const SanitizeShader = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; varying vec2 vUv;
    void main() { vec3 c = texture2D(tDiffuse, vUv).rgb; if (!(c.r >= 0.0 && c.g >= 0.0 && c.b >= 0.0)) c = vec3(0.0); gl_FragColor = vec4(min(c, vec3(40.0)), 1.0); }`,
};

export function createFx({ renderer, scene, camera, quality }) {
  const low = quality === 'low';
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: low ? 0 : 4 });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new ShaderPass(SanitizeShader));
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.62, 0.7, 0.92);
  composer.addPass(bloom);
  const finalPass = new ShaderPass(FinalShader);
  composer.addPass(finalPass);
  composer.addPass(new OutputPass());
  const U = finalPass.uniforms;
  let time = 0;

  // ---------------------------------------------------------------- sparks
  const MAX = low ? 900 : 2600;
  const sp = { pos: new Float32Array(MAX * 3), col: new Float32Array(MAX * 3), size: new Float32Array(MAX), vel: new Float32Array(MAX * 3), base: new Float32Array(MAX * 3), life: new Float32Array(MAX), max: new Float32Array(MAX), grav: new Float32Array(MAX), bsize: new Float32Array(MAX), next: 0 };
  const spGeo = new THREE.BufferGeometry();
  spGeo.setAttribute('position', new THREE.BufferAttribute(sp.pos, 3).setUsage(THREE.DynamicDrawUsage));
  spGeo.setAttribute('aColor', new THREE.BufferAttribute(sp.col, 3).setUsage(THREE.DynamicDrawUsage));
  spGeo.setAttribute('aSize', new THREE.BufferAttribute(sp.size, 1).setUsage(THREE.DynamicDrawUsage));
  const pointUniforms = { uScale: { value: 500 } };
  const sparks = new THREE.Points(spGeo, new THREE.ShaderMaterial({
    uniforms: pointUniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: /* glsl */`
      attribute float aSize; attribute vec3 aColor; uniform float uScale; varying vec3 vColor;
      void main() { vColor = aColor; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = aSize > 0.0 ? max(1.5, aSize * uScale / -mv.z) : 0.0; }`,
    fragmentShader: /* glsl */`
      varying vec3 vColor;
      void main() { float a = 1.0 - smoothstep(0.0, 0.5, length(gl_PointCoord - 0.5)); gl_FragColor = vec4(vColor * a * a, 1.0); }`,
  }));
  sparks.frustumCulled = false; sparks.renderOrder = 6; scene.add(sparks);
  const tc = new THREE.Color();
  function spark(x, y, z, vx, vy, vz, color, bright, life, size, grav) {
    const i = sp.next; sp.next = (sp.next + 1) % MAX;
    sp.pos[i * 3] = x; sp.pos[i * 3 + 1] = y; sp.pos[i * 3 + 2] = z;
    sp.vel[i * 3] = vx; sp.vel[i * 3 + 1] = vy; sp.vel[i * 3 + 2] = vz;
    tc.set(color); sp.base[i * 3] = tc.r * bright; sp.base[i * 3 + 1] = tc.g * bright; sp.base[i * 3 + 2] = tc.b * bright;
    sp.life[i] = life; sp.max[i] = life; sp.bsize[i] = size; sp.grav[i] = grav;
  }
  function updateSparks(dt) {
    for (let i = 0; i < MAX; i++) {
      if (sp.life[i] <= 0) { sp.size[i] = 0; continue; }
      sp.life[i] -= dt;
      const k = Math.max(0, sp.life[i] / sp.max[i]);
      sp.vel[i * 3 + 1] -= sp.grav[i] * dt;
      const drag = Math.exp(-dt * 1.6);
      sp.vel[i * 3] *= drag; sp.vel[i * 3 + 2] *= drag;
      sp.pos[i * 3] += sp.vel[i * 3] * dt; sp.pos[i * 3 + 1] += sp.vel[i * 3 + 1] * dt; sp.pos[i * 3 + 2] += sp.vel[i * 3 + 2] * dt;
      if (sp.pos[i * 3 + 1] < 0.02) { sp.pos[i * 3 + 1] = 0.02; sp.vel[i * 3 + 1] *= -0.35; }
      sp.col[i * 3] = sp.base[i * 3] * k; sp.col[i * 3 + 1] = sp.base[i * 3 + 1] * k; sp.col[i * 3 + 2] = sp.base[i * 3 + 2] * k;
      sp.size[i] = sp.bsize[i] * (0.4 + 0.6 * k);
    }
    spGeo.attributes.position.needsUpdate = true; spGeo.attributes.aColor.needsUpdate = true; spGeo.attributes.aSize.needsUpdate = true;
  }

  // ---------------------------------------------------------------- confetti
  const CN = low ? 160 : 520;
  const confetti = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.075, 0.045), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), CN);
  confetti.frustumCulled = false; confetti.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(confetti);
  const cf = { p: new Float32Array(CN * 3), v: new Float32Array(CN * 3), r: new Float32Array(CN * 3), life: new Float32Array(CN), live: 0 };
  const dummy = new THREE.Object3D();
  function resetConfetti() { cf.life.fill(0); cf.live = 0; for (let i = 0; i < CN; i++) { dummy.scale.setScalar(0); dummy.updateMatrix(); confetti.setMatrixAt(i, dummy.matrix); } confetti.instanceMatrix.needsUpdate = true; }
  resetConfetti();
  function emitConfetti(colors, cx = 0, cz = 0) {
    for (let i = 0; i < CN; i++) {
      cf.p[i * 3] = cx + (Math.random() - 0.5) * 9; cf.p[i * 3 + 1] = 5.5 + Math.random() * 3.5; cf.p[i * 3 + 2] = cz + (Math.random() - 0.5) * 7;
      cf.v[i * 3] = (Math.random() - 0.5) * 1.4; cf.v[i * 3 + 1] = -0.6 - Math.random() * 1.2; cf.v[i * 3 + 2] = (Math.random() - 0.5) * 1.4;
      cf.r[i * 3] = Math.random() * 6; cf.r[i * 3 + 1] = Math.random() * 6; cf.r[i * 3 + 2] = 2 + Math.random() * 6;
      cf.life[i] = 6 + Math.random() * 4;
      tc.set(colors[i % colors.length]).multiplyScalar(1.5); confetti.setColorAt(i, tc);
    }
    confetti.instanceColor.needsUpdate = true; cf.live = 10;
  }
  function updateConfetti(dt) {
    if (cf.live <= 0) return;
    cf.live -= dt;
    for (let i = 0; i < CN; i++) {
      if (cf.life[i] <= 0) continue;
      cf.life[i] -= dt;
      cf.p[i * 3] += (cf.v[i * 3] + Math.sin(time * 2 + cf.r[i * 3]) * 0.5) * dt;
      cf.p[i * 3 + 1] += cf.v[i * 3 + 1] * dt; cf.p[i * 3 + 2] += cf.v[i * 3 + 2] * dt;
      if (cf.p[i * 3 + 1] < 0.03) { cf.p[i * 3 + 1] = 0.03; cf.v[i * 3] = cf.v[i * 3 + 1] = cf.v[i * 3 + 2] = 0; cf.r[i * 3 + 2] = 0; }
      dummy.position.set(cf.p[i * 3], cf.p[i * 3 + 1], cf.p[i * 3 + 2]);
      dummy.rotation.set(cf.r[i * 3] + time * cf.r[i * 3 + 2], cf.r[i * 3 + 1] + time * cf.r[i * 3 + 2] * 0.7, 0);
      dummy.scale.setScalar(cf.life[i] > 0 ? 1 : 0); dummy.updateMatrix(); confetti.setMatrixAt(i, dummy.matrix);
    }
    confetti.instanceMatrix.needsUpdate = true;
  }

  // ---------------------------------------------------------------- trails（手先・つま先の光の帯）
  const TRAIL_N = 20;
  const trailMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3();
  function createTrail(color, width = 0.09) {
    const pos = new Float32Array(TRAIL_N * 2 * 3), col = new Float32Array(TRAIL_N * 2 * 3);
    const idx = [];
    for (let i = 0; i < TRAIL_N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(idx);
    const mesh = new THREE.Mesh(g, trailMat); mesh.frustumCulled = false; mesh.renderOrder = 5; scene.add(mesh);
    const pts = Array.from({ length: TRAIL_N }, () => new THREE.Vector3());
    const c = new THREE.Color(color);
    let inited = false, level = 0;
    return {
      mesh,
      /** p: 今の位置（ワールド）。strength 0..1（0 なら消えていく）。 */
      update(p, strength, dt) {
        level += (strength - level) * (1 - Math.exp(-dt * (strength > level ? 14 : 5)));
        if (!inited) { for (const q of pts) q.copy(p); inited = true; }
        for (let i = TRAIL_N - 1; i > 0; i--) pts[i].copy(pts[i - 1]);
        pts[0].copy(p);
        mesh.visible = level > 0.01;
        if (!mesh.visible) return;
        for (let i = 0; i < TRAIL_N; i++) {
          const a = pts[Math.max(0, i - 1)], b = pts[Math.min(TRAIL_N - 1, i + 1)];
          vA.subVectors(a, b); vB.subVectors(camera.position, pts[i]); vC.crossVectors(vA, vB);
          const l = vC.length(); if (l > 1e-6) vC.multiplyScalar(1 / l); else vC.set(0, 1, 0);
          const k = 1 - i / (TRAIL_N - 1), w = width * (0.35 + 0.65 * k);
          pos[i * 6] = pts[i].x + vC.x * w; pos[i * 6 + 1] = pts[i].y + vC.y * w; pos[i * 6 + 2] = pts[i].z + vC.z * w;
          pos[i * 6 + 3] = pts[i].x - vC.x * w; pos[i * 6 + 4] = pts[i].y - vC.y * w; pos[i * 6 + 5] = pts[i].z - vC.z * w;
          const e = k * k * level * 1.25;
          for (let j = 0; j < 2; j++) { col[i * 6 + j * 3] = c.r * e; col[i * 6 + j * 3 + 1] = c.g * e; col[i * 6 + j * 3 + 2] = c.b * e; }
        }
        g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true;
      },
      reset() { inited = false; level = 0; mesh.visible = false; },
    };
  }

  const api = {
    uniforms: U, bloom, createTrail,
    setSize(w, h, pixelRatio) {
      renderer.setPixelRatio(pixelRatio); renderer.setSize(w, h, false);
      composer.setPixelRatio(pixelRatio); composer.setSize(w, h);
      U.uRes.value.set(w * pixelRatio, h * pixelRatio);
      pointUniforms.uScale.value = (h * pixelRatio) / (2 * Math.tan((camera.fov * Math.PI) / 360));
    },
    update(dt) {
      time += dt; U.uTime.value = time;
      U.uFlash.value *= Math.exp(-dt * 7); U.uPunch.value *= Math.exp(-dt * 5);
      updateSparks(dt); updateConfetti(dt);
    },
    render() { composer.render(); },
    flash(k = 0.5, color = 0xffffff) { U.uFlash.value = Math.max(U.uFlash.value, k); U.uTint.value.set(color); },
    punch(k = 1) { U.uPunch.value = Math.max(U.uPunch.value, k); },
    /** 足元の火花（踏んだ瞬間）。 */
    stepSparks(x, y, z, color, n = 10, power = 1) {
      for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, s = (0.6 + Math.random() * 1.8) * power; spark(x, y + 0.03, z, Math.cos(a) * s, 0.6 + Math.random() * 1.8 * power, Math.sin(a) * s, color, 3.2, 0.3 + Math.random() * 0.35, 0.05, 6); }
    },
    /** 大きな火花（フリーズ・キメ）。 */
    burst(x, y, z, color, n = 80, power = 1) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, e = Math.random() * 1.2, s = (2 + Math.random() * 5) * power;
        spark(x, y, z, Math.cos(a) * Math.cos(e) * s, Math.sin(e) * s + 1, Math.sin(a) * Math.cos(e) * s, color, 4.5, 0.5 + Math.random() * 0.8, 0.07, 7);
      }
    },
    /** 回転中に散る火花。 */
    spinSparks(x, z, color, phi, n = 3) {
      for (let i = 0; i < n; i++) { const a = phi + Math.random() * 0.8, r = 0.5 + Math.random() * 0.5; spark(x + Math.cos(a) * r, 0.05, z + Math.sin(a) * r, -Math.sin(a) * 3, 0.8 + Math.random() * 1.6, Math.cos(a) * 3, color, 3.5, 0.3 + Math.random() * 0.3, 0.05, 5); }
    },
    /** 天井からの花火（勝利・ラウンド開始）。 */
    fountain(x, z, color, n = 60) {
      for (let i = 0; i < n; i++) spark(x + (Math.random() - 0.5) * 0.3, 0.1, z + (Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 1.6, 5 + Math.random() * 5, (Math.random() - 0.5) * 1.6, color, 5, 0.7 + Math.random() * 0.8, 0.08, 9);
    },
    confetti: emitConfetti,
    reset() { sp.life.fill(0); resetConfetti(); U.uFlash.value = 0; U.uPunch.value = 0; U.uFreeze.value = 0; },
  };
  return api;
}
