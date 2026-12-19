// fx.js — 画面の仕上げ（ブルーム・スピード感のあるブラー・ビネット）と、粒の演出（火花・土ぼこり・紙吹雪・光の軌跡）。
//
// 見た目だけを担当する。ルール（sim.js）からは何も読まず、main.js が出来事に合わせて呼ぶ。
//   quality 'high' … HDR のレンダーターゲット → ブルーム → 仕上げシェーダー → トーンマッピング
//   quality 'low'  … ポストプロセスなしで直接描く（ソフトウェア描画での確認用）
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

// NaN や極端に明るい画素がブルームで画面全体に広がるのを防ぐ
const SanitizeShader = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      if (!(c.r >= 0.0) || !(c.g >= 0.0) || !(c.b >= 0.0)) c.rgb = vec3(0.0);
      gl_FragColor = vec4(min(c.rgb, vec3(24.0)), 1.0);
    }`,
};

// 仕上げ: 進行方向に向かう放射ブラー（速いほど強い）、色ずれ、ビネット、粒子ノイズ、転倒時の赤み
const FinalShader = {
  uniforms: {
    tDiffuse: { value: null },
    uSpeed: { value: 0 },        // 0..1
    uCenter: { value: new THREE.Vector2(0.5, 0.45) },
    uTime: { value: 0 },
    uHit: { value: 0 },          // 転倒の瞬間に 1 → 0
    uFlash: { value: 0 },        // 大技の着地で 1 → 0
    uVignette: { value: 0.9 },
  },
  vertexShader: /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform float uSpeed, uTime, uHit, uFlash, uVignette; uniform vec2 uCenter;
    varying vec2 vUv;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec2 d = vUv - uCenter;
      float r = length(d);
      float amt = uSpeed * smoothstep(0.3, 0.95, r) * 0.045 + uHit * 0.05;
      vec3 col = vec3(0.0);
      float jitter = hash(vUv * 913.0 + uTime) - 0.5;
      for (int i = 0; i < 6; i++) {
        float t = (float(i) + jitter) / 6.0;
        col += texture2D(tDiffuse, vUv - d * amt * t).rgb;
      }
      col /= 6.0;
      // 色ずれ（画面の端だけ）
      float ca = (0.0006 + uHit * 0.012) * smoothstep(0.3, 0.9, r);
      col.r = mix(col.r, texture2D(tDiffuse, vUv - d * (amt * 0.5 + ca)).r, 0.6);
      col.b = mix(col.b, texture2D(tDiffuse, vUv - d * (amt * 0.5 - ca)).b, 0.6);
      // ビネット
      float v = smoothstep(1.05, 0.28, r * (1.0 + uSpeed * 0.12));
      col *= mix(1.0, v, uVignette);
      col = mix(col, col * vec3(1.5, 0.45, 0.5), uHit * smoothstep(0.1, 0.8, r));
      col += vec3(0.55, 0.75, 0.9) * uFlash * 0.35;
      col += (hash(vUv * 611.0 + uTime * 1.7) - 0.5) * 0.012;
      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }`,
};

function softDot() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/** 粒のプール。位置・速度は CPU で動かし、色と大きさは頂点属性で渡す。 */
function makeParticles(scene, n, { additive, tex }) {
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 4), size = new Float32Array(n);
  const vel = new Float32Array(n * 3), life = new Float32Array(n), max = new Float32Array(n), grav = new Float32Array(n), drag = new Float32Array(n), base = new Float32Array(n * 4), grow = new Float32Array(n), floorY = new Float32Array(n);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aColor', new THREE.BufferAttribute(col, 4));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uMap: { value: tex }, uScale: { value: 500 } },
    vertexShader: /* glsl */`
      attribute vec4 aColor; attribute float aSize; uniform float uScale; varying vec4 vColor;
      void main() {
        vColor = aColor;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * uScale / max(0.1, -mv.z);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D uMap; varying vec4 vColor;
      void main() { float a = texture2D(uMap, gl_PointCoord).a * vColor.a; if (a < 0.004) discard; gl_FragColor = vec4(vColor.rgb * a, a); }`,
    transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: additive ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false; points.renderOrder = 6;
  scene.add(points);
  let head = 0;
  function spawn(x, y, z, vx, vy, vz, r, g, b, a, sz, lifeS, gravity = 0, dragK = 0, growK = 0, floor = -1e9) {
    const i = head; head = (head + 1) % n;
    pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    vel[i * 3] = vx; vel[i * 3 + 1] = vy; vel[i * 3 + 2] = vz;
    base[i * 4] = r; base[i * 4 + 1] = g; base[i * 4 + 2] = b; base[i * 4 + 3] = a;
    size[i] = sz; life[i] = lifeS; max[i] = lifeS; grav[i] = gravity; drag[i] = dragK; grow[i] = growK; floorY[i] = floor;
  }
  function update(dt) {
    for (let i = 0; i < n; i++) {
      if (life[i] <= 0) { if (col[i * 4 + 3] !== 0) col[i * 4 + 3] = 0; continue; }
      life[i] -= dt;
      const k = Math.max(0, 1 - drag[i] * dt);
      vel[i * 3] *= k; vel[i * 3 + 2] *= k;
      vel[i * 3 + 1] = vel[i * 3 + 1] * k - grav[i] * dt;
      pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
      if (pos[i * 3 + 1] < floorY[i]) { pos[i * 3 + 1] = floorY[i]; vel[i * 3 + 1] *= -0.35; vel[i * 3] *= 0.6; vel[i * 3 + 2] *= 0.6; }
      size[i] += grow[i] * dt;
      const f = Math.max(0, life[i] / max[i]);
      col[i * 4] = base[i * 4]; col[i * 4 + 1] = base[i * 4 + 1]; col[i * 4 + 2] = base[i * 4 + 2];
      col[i * 4 + 3] = base[i * 4 + 3] * Math.min(1, f * 2.2);
    }
    geo.attributes.position.needsUpdate = true; geo.attributes.aColor.needsUpdate = true; geo.attributes.aSize.needsUpdate = true;
  }
  function clear() { life.fill(0); col.fill(0); geo.attributes.aColor.needsUpdate = true; }
  return { spawn, update, clear, mat };
}

/** 板の後ろに残る光の帯。長さは時間（LIFE 秒）で決まるので、フレームレートが変わっても同じ長さになる。 */
function makeTrail(scene, n = 36) {
  const LIFE = 0.42, STEP = 0.14;
  const pos = new Float32Array(n * 2 * 3), col = new Float32Array(n * 2 * 4);
  const idx = [];
  for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aColor', new THREE.BufferAttribute(col, 4));
  geo.setIndex(idx);
  const mat = new THREE.ShaderMaterial({
    vertexShader: /* glsl */`attribute vec4 aColor; varying vec4 vColor; void main() { vColor = aColor; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`varying vec4 vColor; void main() { gl_FragColor = vec4(vColor.rgb * vColor.a, 1.0); }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false; mesh.renderOrder = 5;
  scene.add(mesh);
  const pts = [];   // 新しい順: { l, r, a, heat, age }
  function update(dt, l, r, strength, heat) {
    for (const p of pts) p.age += dt;
    while (pts.length && pts[pts.length - 1].age > LIFE) pts.pop();
    // 先頭はいつも板の位置。STEP 進むごとに点を置いていく
    if (pts.length < 2 || pts[1].l.distanceToSquared(l) > STEP * STEP) {
      pts.unshift({ l: l.clone(), r: r.clone(), a: strength, heat, age: 0 });
      if (pts.length > n) pts.pop();
    }
    pts[0].l.copy(l); pts[0].r.copy(r); pts[0].a = strength; pts[0].heat = heat; pts[0].age = 0;
    for (let i = 0; i < n; i++) {
      const p = pts[Math.min(i, pts.length - 1)];
      const f = i < pts.length ? Math.max(0, 1 - p.age / LIFE) : 0;
      pos.set([p.l.x, p.l.y, p.l.z, p.r.x, p.r.y, p.r.z], i * 6);
      // 通常はシアン、コンボが熱いほどライム → ゴールド
      const h = p.heat;
      const rr = 0.12 + 0.95 * h, gg = 0.75 + 0.35 * h, bb = 1.1 * (1 - h) + 0.1;
      const a = p.a * f * f * 0.5;
      col.set([rr, gg, bb, a, rr, gg, bb, a], i * 8);
    }
    geo.attributes.position.needsUpdate = true; geo.attributes.aColor.needsUpdate = true;
  }
  return { update, clear() { pts.length = 0; col.fill(0); geo.attributes.aColor.needsUpdate = true; } };
}

export function createFx({ renderer, scene, camera, quality = 'high' }) {
  const low = quality === 'low';
  let composer = null, finalPass = null, bloom = null;
  if (!low) {
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    composer = new EffectComposer(renderer, rt);
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(new ShaderPass(SanitizeShader));
    bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.3, 0.5, 1.12);
    composer.addPass(bloom);
    finalPass = new ShaderPass(FinalShader);
    composer.addPass(finalPass);
    composer.addPass(new OutputPass());
  }
  const U = finalPass ? finalPass.uniforms : FinalShader.uniforms;

  const dot = softDot();
  const glow = makeParticles(scene, low ? 260 : 900, { additive: true, tex: dot });
  const dust = makeParticles(scene, low ? 80 : 260, { additive: false, tex: dot });
  const trail = makeTrail(scene);
  const R = (a, b) => a + Math.random() * (b - a);

  function setSize(w, h, pixelRatio) {
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(w, h, false);
    if (composer) { composer.setPixelRatio(pixelRatio); composer.setSize(w, h); }
    glow.mat.uniforms.uScale.value = h * pixelRatio * 0.9;
    dust.mat.uniforms.uScale.value = h * pixelRatio * 0.9;
  }

  let hit = 0, flash = 0, time = 0;
  function update(dt, speed01) {
    time += dt;
    hit = Math.max(0, hit - dt * 2.4);
    flash = Math.max(0, flash - dt * 3.5);
    U.uSpeed.value += (speed01 - U.uSpeed.value) * Math.min(1, dt * 4);
    U.uHit.value = hit; U.uFlash.value = flash; U.uTime.value = time % 100;
    glow.update(dt); dust.update(dt);
  }
  function render() { if (composer) composer.render(); else renderer.render(scene, camera); }

  return {
    setSize, update, render, uniforms: U,
    hit(v = 1) { hit = Math.max(hit, v); },
    flash(v = 1) { flash = Math.max(flash, v); },
    /** グラインドの火花: 金属とトラックがこすれる点から後ろへ飛ぶ。 */
    sparks(p, speed, n = 3) {
      for (let i = 0; i < n; i++) {
        const hot = Math.random();
        glow.spawn(p.x + R(-0.05, 0.05), p.y + R(0, 0.04), p.z + R(-0.25, 0.25),
          R(-1.8, 1.8), R(0.6, 3.2), speed * R(0.15, 0.6) + R(0, 1.5),
          3.2, 1.3 + hot * 1.4, 0.25 + hot * 0.5, 1, R(0.035, 0.075), R(0.25, 0.6), 9, 0.6, -0.04, p.y - 0.45);
      }
    },
    /** 着地・プッシュ・転倒の土ぼこり。 */
    dust(p, n = 8, strength = 1) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, s = R(0.4, 1.8) * strength;
        dust.spawn(p.x + Math.cos(a) * 0.15, p.y + 0.05, p.z + Math.sin(a) * 0.2,
          Math.cos(a) * s, R(0.15, 0.6) * strength, Math.sin(a) * s * 0.7 + 1.2,
          0.5, 0.47, 0.6, 0.11 * Math.min(1.4, strength), R(0.1, 0.2), R(0.35, 0.7), -0.2, 2.6, 0.45);
      }
    },
    /** リングを取ったとき・技を決めたときの光のはじけ。 */
    burst(p, rgb, n = 12, power = 1) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, e = R(-0.6, 1.0), s = R(1.5, 4.5) * power;
        glow.spawn(p.x, p.y, p.z, Math.cos(a) * s, e * s + 1.2, Math.sin(a) * s * 0.6 - 2,
          rgb[0], rgb[1], rgb[2], 1, R(0.05, 0.11), R(0.3, 0.7), 4, 1.5, -0.05);
      }
    },
    /** ゴールの紙吹雪。 */
    confetti(p, n = 120) {
      const pal = [[0.3, 2.4, 2.8], [1.9, 2.8, 0.5], [3.0, 2.1, 0.5], [3.0, 0.5, 1.0], [2.4, 2.4, 2.6]];
      for (let i = 0; i < n; i++) {
        const c = pal[i % pal.length];
        glow.spawn(p.x + R(-4.5, 4.5), p.y + R(3.5, 6.5), p.z + R(-9, 3), R(-1.5, 1.5), R(-0.5, 2.5), R(-1.5, 1.5),
          c[0], c[1], c[2], 1, R(0.06, 0.12), R(2.2, 4.5), 1.6, 0.8, 0, p.y + 0.03);
      }
    },
    trail(dt, l, r, strength, heat) { trail.update(dt, l, r, strength, heat); },
    reset() { glow.clear(); dust.clear(); trail.clear(); hit = 0; flash = 0; },
  };
}
