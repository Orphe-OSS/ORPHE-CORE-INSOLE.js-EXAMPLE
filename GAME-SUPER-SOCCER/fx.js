// fx.js — ポストプロセス（HDR ブルーム・キックの放射ブラー）、ボール、軌跡、火花、紙吹雪、狙いのマーカー。
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { BALL_R } from './sim.js';

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const SanitizeShader = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: VS,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; varying vec2 vUv;
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      if (!(c.r >= 0.0 && c.g >= 0.0 && c.b >= 0.0)) c = vec3(0.0);
      gl_FragColor = vec4(min(c, vec3(48.0)), 1.0);
    }`,
};
const FinalShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uKick: { value: 0 }, uSlow: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uCenter: { value: new THREE.Vector2(0.5, 0.5) } },
  vertexShader: VS,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform float uTime, uKick, uSlow; uniform vec2 uRes, uCenter; varying vec2 vUv;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec2 c = vUv - uCenter;
      float r = length((vUv - 0.5) * vec2(uRes.x / uRes.y, 1.0));
      // キックの瞬間: 狙った先だけくっきり、まわりが流れる
      float blur = (uKick * 0.09 + uSlow * 0.012) * smoothstep(0.05, 0.8, r);
      vec3 col = vec3(0.0); float tot = 0.0;
      for (int i = 0; i < 7; i++) {
        float t = float(i) / 6.0; float w = 1.0 - t * 0.55;
        col += texture2D(tDiffuse, uCenter + c * (1.0 - blur * t)).rgb * w; tot += w;
      }
      col /= tot;
      float ab = (0.0009 + uKick * 0.011 + uSlow * 0.0016) * r;
      col.r = mix(col.r, texture2D(tDiffuse, uCenter + c * (1.0 + ab)).r, 0.6);
      col.b = mix(col.b, texture2D(tDiffuse, uCenter + c * (1.0 - ab)).b, 0.6);
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(lum), col, 1.12);
      col *= mix(vec3(0.94, 0.98, 1.08), vec3(1.05, 1.0, 0.95), smoothstep(0.0, 0.6, lum));
      float vig = 1.0 - smoothstep(0.35, 1.1, r);
      col *= mix(1.0, vig, 0.5 + uSlow * 0.3);
      col += (hash(vUv * uRes + fract(uTime) * 100.0) - 0.5) * 0.02 * (0.4 + lum);
      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }`,
};

// ボールの柄: 切頂二十面体（五角形 12 + 六角形 20）の中心を使った球面ボロノイ
function ballPatternGLSL() {
  const phi = (1 + Math.sqrt(5)) / 2;
  const raw = [];
  for (const a of [-1, 1]) for (const b of [-1, 1]) raw.push([0, a, b * phi], [a, b * phi, 0], [b * phi, 0, a]);
  const verts = raw.map((v) => new THREE.Vector3(...v).normalize());
  const faces = [];
  for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) for (let k = j + 1; k < 12; k++) {
    if (verts[i].dot(verts[j]) > 0.4 && verts[j].dot(verts[k]) > 0.4 && verts[i].dot(verts[k]) > 0.4) {
      faces.push(new THREE.Vector3().add(verts[i]).add(verts[j]).add(verts[k]).normalize());
    }
  }
  const all = [...verts, ...faces];
  const list = all.map((v) => `vec3(${v.x.toFixed(5)}, ${v.y.toFixed(5)}, ${v.z.toFixed(5)})`).join(', ');
  return /* glsl */`
    const vec3 BALL_C[32] = vec3[32](${list});
    vec3 ballPattern(vec3 p) {
      float best = -2.0, second = -2.0; int bi = 0;
      for (int i = 0; i < 32; i++) {
        float d = dot(p, BALL_C[i]) - (i < 12 ? 0.0246 : 0.0);
        if (d > best) { second = best; best = d; bi = i; } else if (d > second) { second = d; }
      }
      float seam = smoothstep(0.0015, 0.011, best - second);
      vec3 col = bi < 12 ? vec3(0.02, 0.05, 0.16) : vec3(1.0);
      // 六角形の一部に差し色（回転が見えやすい）
      if (bi >= 12 && (bi == 14 || bi == 19 || bi == 25 || bi == 30)) col = vec3(0.1, 0.85, 1.0);
      return mix(vec3(0.22, 0.24, 0.3), col, seam);
    }`;
}

export function createFx({ renderer, scene, camera, low = false }) {
  const api = {};
  let time = 0;

  // ---------------------------------------------------------------- post
  let composer = null, finalU = null;
  if (!low) {
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    composer = new EffectComposer(renderer, rt);
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(new ShaderPass(SanitizeShader));
    composer.addPass(new UnrealBloomPass(new THREE.Vector2(4, 4), 0.5, 0.6, 1.05));
    const fin = new ShaderPass(FinalShader);
    composer.addPass(fin);
    composer.addPass(new OutputPass());
    finalU = fin.uniforms;
  }
  const post = { kick: 0, slow: 0 };

  // ---------------------------------------------------------------- ball
  const ballMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.36, metalness: 0.0, emissive: 0xffffff, emissiveIntensity: 0.06 });
  ballMat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObj;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObj;\n' + ballPatternGLSL())
      .replace('#include <color_fragment>', '#include <color_fragment>\nvec3 bp = ballPattern(normalize(vObj)); diffuseColor.rgb *= bp;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= bp;');
  };
  const ballMesh = new THREE.Mesh(new THREE.SphereGeometry(BALL_R, 40, 28), ballMat);
  ballMesh.castShadow = true;
  scene.add(ballMesh);
  // 地面の丸い影（影なしの低品質でも接地感が出る）
  const blobTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
    g.addColorStop(0, 'rgba(0,0,0,0.85)'); g.addColorStop(0.5, 'rgba(0,0,0,0.42)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, opacity: 0.7 }));
  blob.renderOrder = 1;
  scene.add(blob);
  // スーパーショットの光
  const glowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(3, 1.4, 0.4), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
  glow.visible = false;
  scene.add(glow);

  const _ax = new THREE.Vector3(), _dq = new THREE.Quaternion();
  const ball = {
    mesh: ballMesh, fire: 0,
    /** sim のボール b を映す。dt は回転の積分用（スローならスローの dt）。 */
    sync(b, dt) {
      ballMesh.position.set(b.x, b.y, b.z);
      const w = Math.hypot(b.wx, b.wy, b.wz);
      if (w > 1e-4 && dt > 0) {
        _ax.set(b.wx / w, b.wy / w, b.wz / w);
        ballMesh.quaternion.premultiply(_dq.setFromAxisAngle(_ax, w * dt));
      }
      const h = Math.max(0, b.y - BALL_R);
      const s = 0.34 + h * 0.2;
      blob.position.set(b.x, 0.013, b.z);
      blob.scale.set(s, 1, s);
      blob.material.opacity = 0.72 / (1 + h * 1.3);
      blob.visible = b.z > -9;
      glow.visible = ball.fire > 0.02;
      if (glow.visible) { glow.position.copy(ballMesh.position); glow.scale.setScalar(0.55 + ball.fire * 0.5); glow.material.opacity = ball.fire * 0.8; }
    },
    setVisible(v) { ballMesh.visible = v; blob.visible = v; if (!v) glow.visible = false; },
  };
  api.ball = ball;

  // ---------------------------------------------------------------- trail（カメラを向くリボン）
  const TN = 34;
  const tPos = new Float32Array(TN * 2 * 3), tAlpha = new Float32Array(TN * 2);
  const tGeo = new THREE.BufferGeometry();
  tGeo.setAttribute('position', new THREE.BufferAttribute(tPos, 3).setUsage(THREE.DynamicDrawUsage));
  tGeo.setAttribute('aAlpha', new THREE.BufferAttribute(tAlpha, 1).setUsage(THREE.DynamicDrawUsage));
  {
    const idx = [];
    for (let i = 0; i < TN - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    tGeo.setIndex(idx);
  }
  const trailU = { uColor: { value: new THREE.Color(0.5, 0.9, 1.2) }, uGain: { value: 1 } };
  const trailMesh = new THREE.Mesh(tGeo, new THREE.ShaderMaterial({
    uniforms: trailU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    vertexShader: 'attribute float aAlpha; varying float vA; void main(){ vA = aAlpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 uColor; uniform float uGain; varying float vA; void main(){ gl_FragColor = vec4(uColor * vA * uGain, 1.0); }',
  }));
  trailMesh.frustumCulled = false; trailMesh.renderOrder = 5;
  scene.add(trailMesh);
  const hist = [];
  const TRAIL_LIFE = 0.26;
  let trailClock = 0;
  const _d = new THREE.Vector3(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
  const trail = {
    reset() { hist.length = 0; tAlpha.fill(0); tGeo.attributes.aAlpha.needsUpdate = true; },
    push(x, y, z) {
      const last = hist[0];
      if (last && Math.hypot(last.p.x - x, last.p.y - y, last.p.z - z) < 0.05) return;
      hist.unshift({ p: new THREE.Vector3(x, y, z), t: trailClock });
      if (hist.length > TN) hist.pop();
    },
    /** 毎フレーム。dt は演出の時間（スロー中は遅く進む）。古い点から消えていく。 */
    update(cam, width, dt) {
      trailClock += dt;
      while (hist.length && trailClock - hist[hist.length - 1].t > TRAIL_LIFE) hist.pop();
      const n = hist.length;
      for (let i = 0; i < TN; i++) {
        const k = i * 6;
        if (n < 2 || i >= n) { tAlpha[i * 2] = tAlpha[i * 2 + 1] = 0; if (n >= 1) { const q = hist[n - 1].p; tPos[k] = tPos[k + 3] = q.x; tPos[k + 1] = tPos[k + 4] = q.y; tPos[k + 2] = tPos[k + 5] = q.z; } continue; }
        const p = hist[i].p;
        const age = clamp01((trailClock - hist[i].t) / TRAIL_LIFE);
        _d.copy(hist[Math.max(i - 1, 0)].p).sub(hist[Math.min(i + 1, n - 1)].p);
        _v.copy(cam.position).sub(p);
        _s.crossVectors(_d, _v);
        const sl = _s.length();
        if (sl < 1e-6) _s.set(0, 0, 0); else _s.multiplyScalar((width * (1 - age * 0.7)) / sl);
        tPos[k] = p.x + _s.x; tPos[k + 1] = p.y + _s.y; tPos[k + 2] = p.z + _s.z;
        tPos[k + 3] = p.x - _s.x; tPos[k + 4] = p.y - _s.y; tPos[k + 5] = p.z - _s.z;
        // カメラに近い点は薄く（一人称でボールが向かってくるとき、帯が画面を覆わないように）
        const near = clamp01((_v.length() - 0.8) / 2.2);
        const a = Math.pow(1 - age, 1.4) * near * (i === 0 ? 0.6 : 1);
        tAlpha[i * 2] = tAlpha[i * 2 + 1] = a;
      }
      tGeo.attributes.position.needsUpdate = true;
      tGeo.attributes.aAlpha.needsUpdate = true;
    },
    setColor(r, g, b, gain = 1) { trailU.uColor.value.setRGB(r, g, b); trailU.uGain.value = gain; },
  };
  api.trail = trail;

  // ---------------------------------------------------------------- sparks
  const PN = 2600;
  const sp = {
    pos: new Float32Array(PN * 3), col: new Float32Array(PN * 3), size: new Float32Array(PN),
    vel: new Float32Array(PN * 3), life: new Float32Array(PN), max: new Float32Array(PN), base: new Float32Array(PN),
    grav: new Float32Array(PN), drag: new Float32Array(PN), next: 0,
  };
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(sp.pos, 3).setUsage(THREE.DynamicDrawUsage));
  pGeo.setAttribute('aColor', new THREE.BufferAttribute(sp.col, 3).setUsage(THREE.DynamicDrawUsage));
  pGeo.setAttribute('aSize', new THREE.BufferAttribute(sp.size, 1).setUsage(THREE.DynamicDrawUsage));
  const pU = { uScale: { value: 600 } };
  const points = new THREE.Points(pGeo, new THREE.ShaderMaterial({
    uniforms: pU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: /* glsl */`
      attribute vec3 aColor; attribute float aSize; uniform float uScale; varying vec3 vC;
      void main() { vC = aColor; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aSize * uScale / max(0.1, -mv.z); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */`
      varying vec3 vC;
      void main() { float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d); gl_FragColor = vec4(vC * a * a * 2.2, 1.0); }`,
  }));
  points.frustumCulled = false; points.renderOrder = 6;
  scene.add(points);
  function spark(x, y, z, vx, vy, vz, r, g, b, size, life, grav = 9.8, drag = 0.6) {
    const i = sp.next; sp.next = (sp.next + 1) % PN;
    sp.pos[i * 3] = x; sp.pos[i * 3 + 1] = y; sp.pos[i * 3 + 2] = z;
    sp.vel[i * 3] = vx; sp.vel[i * 3 + 1] = vy; sp.vel[i * 3 + 2] = vz;
    sp.col[i * 3] = r; sp.col[i * 3 + 1] = g; sp.col[i * 3 + 2] = b;
    sp.base[i] = size; sp.life[i] = sp.max[i] = life; sp.grav[i] = grav; sp.drag[i] = drag;
  }
  function updateSparks(dt) {
    for (let i = 0; i < PN; i++) {
      if (sp.life[i] <= 0) { if (sp.size[i] !== 0) sp.size[i] = 0; continue; }
      sp.life[i] -= dt;
      const k = Math.max(0, 1 - sp.drag[i] * dt);
      const a = i * 3;
      sp.vel[a] *= k; sp.vel[a + 1] = sp.vel[a + 1] * k - sp.grav[i] * dt; sp.vel[a + 2] *= k;
      sp.pos[a] += sp.vel[a] * dt; sp.pos[a + 1] += sp.vel[a + 1] * dt; sp.pos[a + 2] += sp.vel[a + 2] * dt;
      if (sp.pos[a + 1] < 0.02 && sp.vel[a + 1] < 0) { sp.pos[a + 1] = 0.02; sp.vel[a + 1] *= -0.3; sp.vel[a] *= 0.6; sp.vel[a + 2] *= 0.6; }
      const u = Math.max(0, sp.life[i] / sp.max[i]);
      sp.size[i] = sp.base[i] * Math.sqrt(u);
    }
    pGeo.attributes.position.needsUpdate = true;
    pGeo.attributes.aColor.needsUpdate = true;
    pGeo.attributes.aSize.needsUpdate = true;
  }
  const R = () => Math.random();
  /** 球状に散る火花。dir = 偏らせる向き（任意）、bias = その強さ。 */
  function burst(x, y, z, n, speed, [r, g, b], { size = 0.16, life = 0.7, grav = 9.8, drag = 0.8, dir = null, bias = 0, up = 0 } = {}) {
    for (let i = 0; i < n; i++) {
      const th = R() * Math.PI * 2, c = R() * 2 - 1, s = Math.sqrt(1 - c * c);
      const v = speed * (0.35 + R() * 0.65);
      let vx = s * Math.cos(th) * v, vy = c * v + up * R(), vz = s * Math.sin(th) * v;
      if (dir) { vx += dir.x * bias * R(); vy += dir.y * bias * R(); vz += dir.z * bias * R(); }
      const m = 0.6 + R() * 0.6;
      spark(x, y, z, vx, vy, vz, r * m, g * m, b * m, size * (0.6 + R() * 0.8), life * (0.5 + R() * 0.7), grav, drag);
    }
  }
  api.burst = burst;
  api.spark = spark;
  const FW = [[1.6, 0.9, 0.3], [0.3, 1.3, 1.7], [1.0, 1.7, 0.4], [1.7, 0.4, 0.7], [1.6, 1.6, 1.6]];
  const shells = [];
  api.firework = (x, y, z) => { shells.push({ x, y: y - 18, z, ty: y, color: FW[Math.floor(R() * FW.length)] }); };
  function updateShells(dt) {
    for (let i = shells.length - 1; i >= 0; i--) {
      const s = shells[i];
      s.y += 34 * dt;
      spark(s.x, s.y, s.z, (R() - 0.5), -2, (R() - 0.5), 1.5, 1.2, 0.8, 0.5, 0.35, 2, 1);
      if (s.y >= s.ty) {
        burst(s.x, s.y, s.z, 150, 15, s.color, { size: 0.95, life: 1.9, grav: 3.2, drag: 1.3 });
        burst(s.x, s.y, s.z, 40, 6, [1.8, 1.8, 1.8], { size: 0.7, life: 0.9, grav: 2, drag: 1.5 });
        shells.splice(i, 1);
        if (api.onFirework) api.onFirework(s);
      }
    }
  }

  // ---------------------------------------------------------------- confetti
  const CN = low ? 260 : 620;
  const cf = { pos: new Float32Array(CN * 3), vel: new Float32Array(CN * 3), rot: new Float32Array(CN * 3), spin: new Float32Array(CN * 3), life: new Float32Array(CN), next: 0, live: 0 };
  const confetti = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.11, 0.065), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, fog: false }), CN);
  confetti.frustumCulled = false;
  confetti.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const dummy = new THREE.Object3D();
  const CCOL = [0x22e3ff, 0xb6ff3c, 0xffd34d, 0xffffff, 0xff3d6e, 0x18c8f0];
  {
    const c = new THREE.Color();
    for (let i = 0; i < CN; i++) {
      c.setHex(CCOL[i % CCOL.length]).multiplyScalar(1.5);
      confetti.setColorAt(i, c);
      dummy.scale.setScalar(0); dummy.updateMatrix(); confetti.setMatrixAt(i, dummy.matrix);
    }
  }
  scene.add(confetti);
  api.confetti = (x, y, z, n, vx, vy, vz, spread = 4) => {
    for (let k = 0; k < n; k++) {
      const i = cf.next; cf.next = (cf.next + 1) % CN;
      cf.pos[i * 3] = x + (R() - 0.5) * 0.6; cf.pos[i * 3 + 1] = y + R() * 0.4; cf.pos[i * 3 + 2] = z + (R() - 0.5) * 0.6;
      cf.vel[i * 3] = vx + (R() - 0.5) * spread; cf.vel[i * 3 + 1] = vy * (0.55 + R() * 0.6); cf.vel[i * 3 + 2] = vz + (R() - 0.5) * spread;
      cf.rot[i * 3] = R() * 6; cf.rot[i * 3 + 1] = R() * 6; cf.rot[i * 3 + 2] = R() * 6;
      cf.spin[i * 3] = (R() - 0.5) * 14; cf.spin[i * 3 + 1] = (R() - 0.5) * 14; cf.spin[i * 3 + 2] = (R() - 0.5) * 8;
      cf.life[i] = 4.5 + R() * 2.5;
    }
    cf.live = 8;
  };
  function updateConfetti(dt) {
    if (cf.live <= 0) return;
    cf.live -= dt;
    for (let i = 0; i < CN; i++) {
      if (cf.life[i] <= 0) continue;
      cf.life[i] -= dt;
      const a = i * 3;
      const k = Math.max(0, 1 - 1.6 * dt);
      cf.vel[a] *= k; cf.vel[a + 2] *= k;
      cf.vel[a + 1] = Math.max(-1.5, cf.vel[a + 1] - 6.5 * dt);
      cf.vel[a] += Math.sin(time * 3 + i) * 1.2 * dt;
      cf.pos[a] += cf.vel[a] * dt; cf.pos[a + 1] += cf.vel[a + 1] * dt; cf.pos[a + 2] += cf.vel[a + 2] * dt;
      cf.rot[a] += cf.spin[a] * dt; cf.rot[a + 1] += cf.spin[a + 1] * dt; cf.rot[a + 2] += cf.spin[a + 2] * dt;
      const dead = cf.life[i] <= 0 || cf.pos[a + 1] < 0.02;
      if (dead) { cf.life[i] = 0; dummy.scale.setScalar(0); }
      else { dummy.scale.setScalar(1); dummy.position.set(cf.pos[a], cf.pos[a + 1], cf.pos[a + 2]); dummy.rotation.set(cf.rot[a], cf.rot[a + 1], cf.rot[a + 2]); }
      dummy.updateMatrix();
      confetti.setMatrixAt(i, dummy.matrix);
    }
    confetti.instanceMatrix.needsUpdate = true;
  }

  // ---------------------------------------------------------------- 狙いのマーカー（ゴール面）
  const reticle = new THREE.Group();
  {
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 2.2, 2.6), transparent: true, opacity: 0.9, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.345, 40), mat);
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.05, 16), mat);
    reticle.add(ring, dot);
    for (let i = 0; i < 4; i++) {
      const tick = new THREE.Mesh(new THREE.PlaneGeometry(0.035, 0.16), mat);
      const a = (i * Math.PI) / 2;
      tick.position.set(Math.sin(a) * 0.43, Math.cos(a) * 0.43, 0); tick.rotation.z = -a;
      reticle.add(tick);
    }
    reticle.renderOrder = 8; reticle.visible = false;
    reticle.userData.mat = mat;
  }
  scene.add(reticle);
  api.reticle = {
    set(x, y, visible, charge = 0) {
      reticle.visible = visible;
      if (!visible) return;
      reticle.position.set(x, y, 0.06);
      const s = 1 + 0.06 * Math.sin(time * 6) - charge * 0.35;
      reticle.scale.setScalar(s);
      reticle.rotation.z = time * 0.6;
      reticle.userData.mat.color.setRGB(0.5 + charge * 2.2, 2.2 - charge * 0.6, 2.6 - charge * 2.2);
    },
  };

  // ---------------------------------------------------------------- API
  Object.assign(api, {
    post,
    setSize(w, h, pixelRatio) {
      renderer.setPixelRatio(pixelRatio);
      renderer.setSize(w, h, false);
      if (composer) { composer.setPixelRatio(pixelRatio); composer.setSize(w, h); finalU.uRes.value.set(w * pixelRatio, h * pixelRatio); }
      pU.uScale.value = (h * pixelRatio) / (2 * Math.tan((camera.fov * Math.PI) / 360));
      api._h = h * pixelRatio;
    },
    /** dt は演出用の時間（スロー中はスローの dt）。 */
    update(dt, realDt) {
      time += realDt;
      post.kick = Math.max(0, post.kick - realDt * 2.6);
      ball.fire = Math.max(0, ball.fire - realDt * 0.0);
      updateShells(dt);
      updateSparks(dt);
      updateConfetti(dt);
    },
    render() {
      pU.uScale.value = (api._h || 720) / (2 * Math.tan((camera.fov * Math.PI) / 360));
      if (composer) {
        finalU.uTime.value = time; finalU.uKick.value = post.kick; finalU.uSlow.value = post.slow;
        composer.render();
      } else renderer.render(scene, camera);
    },
    reset() {
      sp.life.fill(0); cf.life.fill(0); cf.live = 0.1; shells.length = 0;
      trail.reset(); ball.fire = 0;
    },
  });
  return api;
}
