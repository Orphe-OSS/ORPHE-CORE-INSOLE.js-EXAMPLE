// world.js — 夜のサッカースタジアム（見た目だけ。ルールは sim.js / main.js）。
//
//   ゴールライン z = 0、ゴール中心 x = 0。ピッチは +z、ホームのゴール裏（サポーター席）は -z。
//   サポーター席は屋根のない大きな 1 層スタンドで、その上に大型ビジョンと 2 本の照明塔。
//   両サイドと反対側のゴール裏は屋根つきの 2 層スタンド。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GOAL, BOARD_Z, BOARD_H, FK_PANELS, mulberry32 } from './sim.js';
import { drawLogo } from './brand.js';

const PITCH_L = 105, PITCH_HW = 34;
const SP = { cx: 0, cz: PITCH_L / 2, hx: 43, hz: 61.5, rc: 22 };   // スタンド最前列（角丸の長方形）
const FOG_COLOR = new THREE.Color(0x0a1020);
const FOG_DENSITY = 0.0032;
const FONT = '"Bebas Neue", "Arial Narrow", Impact, sans-serif';

const clamp255 = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);
function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function flat(geo) { geo.rotateX(-Math.PI / 2); return geo; }

export function createWorld({ scene, renderer, quality = 'high' }) {
  const LOW = quality === 'low';
  const rng = mulberry32(20261209);
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  function tex(canvas, { srgb = true, repeat = false, aniso = maxAniso } = {}) {
    const t = new THREE.CanvasTexture(canvas);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = aniso;
    return t;
  }
  scene.fog = new THREE.FogExp2(FOG_COLOR, FOG_DENSITY);

  // ================================================================== lights
  scene.add(new THREE.HemisphereLight(0x9db4ff, 0x1c3a22, 0.55));
  // ゴール裏の 2 本の照明塔: 選手の影がカメラ側へ V 字に伸びる
  const TOWERS = [[-30, 31, -43], [30, 31, -43], [-52, 34, 118], [52, 34, 118]];
  const keyLights = [];
  for (let i = 0; i < 2; i++) {
    const l = new THREE.DirectionalLight(0xfff3e2, 1.55);
    l.castShadow = !LOW;
    l.shadow.mapSize.set(2048, 2048);
    l.shadow.camera.left = -15; l.shadow.camera.right = 15;
    l.shadow.camera.top = 20; l.shadow.camera.bottom = -20;
    l.shadow.camera.near = 10; l.shadow.camera.far = 150;
    l.shadow.bias = -0.0004; l.shadow.normalBias = 0.03;
    scene.add(l, l.target);
    keyLights.push({ light: l, dir: new THREE.Vector3(TOWERS[i][0] * 0.9, TOWERS[i][1], TOWERS[i][2] - 12).normalize() });
  }
  function focusShadow(x, z) {
    for (const k of keyLights) {
      k.light.target.position.set(x, 0, z);
      k.light.position.copy(k.light.target.position).addScaledVector(k.dir, 75);
      k.light.target.updateMatrixWorld();
    }
  }
  focusShadow(0, 8);
  // 反対側と両サイドからの補助光（影なし）: カメラから見た背中・横顔が黒くつぶれない
  const back = new THREE.DirectionalLight(0xd6e4ff, 1.25);
  back.position.set(8, 34, 120); back.target.position.set(0, 0, 10);
  scene.add(back, back.target);
  for (const sx of [-1, 1]) {
    const side = new THREE.DirectionalLight(0xe6edff, 0.62);
    side.position.set(sx * 70, 36, 30); side.target.position.set(0, 0, 8);
    scene.add(side, side.target);
  }

  // ================================================================== sky
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uTime: { value: 0 }, uGlow: { value: 0 } },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() { vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`,
    fragmentShader: /* glsl */`
      varying vec3 vDir; uniform float uTime, uGlow;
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
        vec3 zen = vec3(0.004, 0.010, 0.034);
        vec3 mid = vec3(0.016, 0.034, 0.090);
        vec3 hor = vec3(0.050, 0.085, 0.150);
        vec3 col = mix(hor, mid, smoothstep(0.0, 0.24, h));
        col = mix(col, zen, smoothstep(0.2, 0.9, h));
        // 街あかりと、スタジアムの照明が空に抜けるもや
        vec2 hd = normalize(d.xz + 1e-5);
        float city = max(0.0, hd.y);
        col += vec3(0.75, 0.38, 0.16) * pow(city, 3.0) * exp(-h * 9.0) * 0.35;
        col += vec3(0.10, 0.16, 0.26) * exp(-h * 4.2) * (1.0 + uGlow * 0.6);
        float cl = fbm(vec3(d.xz / (h + 0.2) * 1.5, 2.0) + vec3(uTime * 0.005, 0.0, uTime * 0.002));
        cl = smoothstep(0.46, 0.86, cl) * smoothstep(0.02, 0.22, h) * (1.0 - smoothstep(0.55, 0.95, h));
        col += cl * vec3(0.07, 0.10, 0.17) * (0.7 + uGlow * 0.5);
        vec3 p = d * 180.0; vec3 ip = floor(p); vec3 fp = fract(p) - 0.5;
        float r = hash(ip);
        float tw = 0.6 + 0.4 * sin(uTime * (1.4 + r * 4.0) + r * 60.0);
        float star = step(0.9968, r) * (1.0 - smoothstep(0.0, 0.42, length(fp))) * tw;
        col += vec3(0.8, 0.88, 1.0) * star * smoothstep(0.1, 0.4, h) * (1.0 - cl) * 1.4;
        vec3 md = normalize(vec3(-0.38, 0.46, 0.8));
        float mdot = dot(d, md);
        col += vec3(1.0, 0.96, 0.88) * smoothstep(0.99962, 0.99975, mdot) * 2.0;
        col += vec3(0.45, 0.55, 0.8) * pow(max(mdot, 0.0), 380.0) * 0.45;
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), skyMat);
  sky.frustumCulled = false; sky.renderOrder = -10;
  scene.add(sky);

  // ================================================================== textures
  function grainCanvas(base, amp, size = 256) {
    const c = makeCanvas(size, size);
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(size, size);
    const d = img.data;
    for (let i = 0; i < size * size; i++) {
      let n = (rng() - 0.5) * amp;
      if (rng() < 0.05) n -= amp * rng();
      d[i * 4] = clamp255(base[0] + n); d[i * 4 + 1] = clamp255(base[1] + n * 0.9); d[i * 4 + 2] = clamp255(base[2] + n * 0.8); d[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }
  function grassCanvas(size = 512) {
    // 細かい葉の縦すじと、色むら
    const c = makeCanvas(size, size);
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(size, size);
    const d = img.data;
    const low = new Float32Array(32 * 32);
    for (let i = 0; i < low.length; i++) low[i] = rng();
    const lowAt = (x, y) => {
      const fx = (x / size) * 32, fy = (y / size) * 32;
      const x0 = Math.floor(fx) & 31, y0 = Math.floor(fy) & 31, x1 = (x0 + 1) & 31, y1 = (y0 + 1) & 31;
      const tx = fx - Math.floor(fx), ty = fy - Math.floor(fy);
      return (low[y0 * 32 + x0] * (1 - tx) + low[y0 * 32 + x1] * tx) * (1 - ty) + (low[y1 * 32 + x0] * (1 - tx) + low[y1 * 32 + x1] * tx) * ty;
    };
    const col = new Float32Array(size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (y % 6 === 0) col[x] = rng();
        const blade = (col[x] - 0.5) * 30 + (rng() - 0.5) * 26;
        const patch = (lowAt(x, y) - 0.5) * 24;
        const i = (y * size + x) * 4;
        d[i] = clamp255(42 + blade * 0.45 + patch * 0.5);
        d[i + 1] = clamp255(128 + blade + patch);
        d[i + 2] = clamp255(50 + blade * 0.35 + patch * 0.3);
        d[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }
  function normalCanvas(size = 256, strength = 2.4) {
    const h = new Float32Array(size * size);
    for (let i = 0; i < h.length; i++) h[i] = rng();
    const at = (x, y) => h[((y + size) % size) * size + ((x + size) % size)];
    const c = makeCanvas(size, size);
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(size, size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const dx = (at(x - 1, y) - at(x + 1, y)) * strength, dy = (at(x, y - 1) - at(x, y + 1)) * strength;
      const l = Math.hypot(dx, dy, 1);
      const i = (y * size + x) * 4;
      img.data[i] = (dx / l * 0.5 + 0.5) * 255; img.data[i + 1] = (dy / l * 0.5 + 0.5) * 255; img.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }
  const grainNormal = tex(normalCanvas(), { srgb: false, repeat: true });

  // ================================================================== pitch
  // 芝: 細部はテクスチャ、刈り目の市松と白線はシェーダーでワールド座標から描く（どの距離でもくっきり）
  const pitchUniforms = { uWear: { value: 1 } };
  {
    const grassTex = tex(grassCanvas(), { repeat: true });
    const W = 100, L = 136;
    const geo = flat(new THREE.PlaneGeometry(W, L, 1, 1));
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * W / 3.2, uv.getY(i) * L / 3.2);
    const mat = new THREE.MeshStandardMaterial({
      map: grassTex, normalMap: grainNormal, normalScale: new THREE.Vector2(0.45, 0.45), roughness: 0.78, metalness: 0,
    });
    grainNormal.repeat.set(1, 1);
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, pitchUniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', /* glsl */`#include <common>
          varying vec3 vWPos;
          float lineD(float d, float w) { float aa = fwidth(d) * 1.2 + 0.0005; return 1.0 - smoothstep(w - aa, w + aa, abs(d)); }
          float boxD(vec2 p, vec2 c, vec2 h) { vec2 q = abs(p - c) - h; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0); }
        `)
        .replace('#include <map_fragment>', /* glsl */`#include <map_fragment>
          {
            vec2 p = vWPos.xz;
            float zz = min(p.y, ${PITCH_L.toFixed(1)} - p.y);            // 両ゴールで同じ線
            vec2 q = vec2(p.x, zz);
            float inPitch = step(abs(p.x), ${PITCH_HW.toFixed(1)}) * step(0.0, zz);
            // 刈り目: 5.5 m の市松。ゴール前は帯が横に走る
            float bz = floor(p.y / 5.5), bx = floor((p.x + 34.0) / 5.667);
            float checker = mod(bz + bx, 2.0);
            float mow = mix(0.80, 1.10, checker);
            float outer = smoothstep(${(PITCH_HW + 1.0).toFixed(1)}, ${(PITCH_HW + 4.0).toFixed(1)}, abs(p.x)) + smoothstep(-1.5, -4.5, zz);
            diffuseColor.rgb *= mix(mow, 0.74, clamp(outer, 0.0, 1.0));
            // ゴール前とペナルティスポットのまわりは少しすり減っている
            float wear = exp(-dot(q - vec2(0.0, 1.6), q - vec2(0.0, 1.6)) / 9.0) * 0.16 + exp(-dot(q - vec2(0.0, 11.0), q - vec2(0.0, 11.0)) / 1.2) * 0.10;
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.20, 0.25, 0.10), wear);
            // 白線（幅 12 cm）
            float w = 0.06;
            float ln = lineD(boxD(p, vec2(0.0, ${(PITCH_L / 2).toFixed(2)}), vec2(${PITCH_HW.toFixed(1)}, ${(PITCH_L / 2).toFixed(2)})), w);
            ln = max(ln, lineD(p.y - ${(PITCH_L / 2).toFixed(2)}, w) * inPitch);
            float dc = length(p - vec2(0.0, ${(PITCH_L / 2).toFixed(2)}));
            ln = max(ln, lineD(dc - 9.15, w));
            ln = max(ln, 1.0 - smoothstep(0.16, 0.2, dc));
            ln = max(ln, lineD(boxD(q, vec2(0.0, 8.25), vec2(20.16, 8.25)), w) * step(0.0, zz));
            ln = max(ln, lineD(boxD(q, vec2(0.0, 2.75), vec2(9.16, 2.75)), w) * step(0.0, zz));
            float dp = length(q - vec2(0.0, 11.0));
            ln = max(ln, 1.0 - smoothstep(0.10, 0.14, dp));
            ln = max(ln, lineD(dp - 9.15, w) * step(16.5, zz));
            float dk = length(vec2(abs(p.x) - ${PITCH_HW.toFixed(1)}, zz));
            ln = max(ln, lineD(dk - 1.0, w) * inPitch);
            ln *= step(abs(p.x), ${(PITCH_HW + 0.07).toFixed(2)}) * step(-0.07, zz);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.88, 0.84), ln * 0.93);
          }`);
    };
    const pitch = new THREE.Mesh(geo, mat);
    pitch.position.set(0, 0, PITCH_L / 2);
    pitch.receiveShadow = true;
    scene.add(pitch);
    // ピッチの外周（スタンドの壁まで）: 濃紺の舗装
    const apronTex = tex(grainCanvas([22, 30, 52], 16), { repeat: true });
    apronTex.repeat.set(40, 50);
    const apron = new THREE.Mesh(flat(new THREE.PlaneGeometry(190, 240)), new THREE.MeshStandardMaterial({ map: apronTex, roughness: 0.85 }));
    apron.position.set(0, -0.04, PITCH_L / 2);
    apron.receiveShadow = true;
    scene.add(apron);
  }

  // ================================================================== stands
  // 最前列の折れ線（ホーム側ゴール裏の中央から一周）。seg は 1..9、kop = ホーム側（屋根なし）。
  const basePts = [];
  const segRanges = {};
  {
    const { cx, cz, hx, hz, rc } = SP;
    const x0 = cx - hx, x1 = cx + hx, z0 = cz - hz, z1 = cz + hz;
    const H = Math.PI / 2;
    const segs = [
      { id: 1, a: [0, z0], b: [x1 - rc, z0], n: [0, -1] },
      { id: 2, c: [x1 - rc, z0 + rc], a0: -H, a1: 0 },
      { id: 3, a: [x1, z0 + rc], b: [x1, z1 - rc], n: [1, 0] },
      { id: 4, c: [x1 - rc, z1 - rc], a0: 0, a1: H },
      { id: 5, a: [x1 - rc, z1], b: [x0 + rc, z1], n: [0, 1] },
      { id: 6, c: [x0 + rc, z1 - rc], a0: H, a1: 2 * H },
      { id: 7, a: [x0, z1 - rc], b: [x0, z0 + rc], n: [-1, 0] },
      { id: 8, c: [x0 + rc, z0 + rc], a0: 2 * H, a1: 3 * H },
      { id: 9, a: [x0 + rc, z0], b: [0, z0], n: [0, -1] },
    ];
    let acc = 0;
    for (const s of segs) {
      const start = basePts.length;
      if (s.c) {
        const n = 18, L = rc * (s.a1 - s.a0);
        for (let i = 0; i <= n; i++) {
          const a = s.a0 + (s.a1 - s.a0) * (i / n);
          basePts.push({ x: s.c[0] + Math.cos(a) * rc, z: s.c[1] + Math.sin(a) * rc, nx: Math.cos(a), nz: Math.sin(a), d: acc + L * (i / n), seg: s.id, curve: true });
        }
        acc += L;
      } else {
        const L = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]);
        const n = Math.max(2, Math.round(L / 12));
        for (let i = 0; i <= n; i++) {
          const t = i / n;
          basePts.push({ x: s.a[0] + (s.b[0] - s.a[0]) * t, z: s.a[1] + (s.b[1] - s.a[1]) * t, nx: s.n[0], nz: s.n[1], d: acc + L * t, seg: s.id, curve: false });
        }
        acc += L;
      }
      segRanges[s.id] = [start, basePts.length - 1];
    }
  }
  const perimeter = basePts[basePts.length - 1].d;
  /** 最前列の折れ線を外へ off・高さ y で掃いた帯。i0..i1 の範囲だけ作れる。 */
  function ribbon(offA, yA, offB, yB, { uScale = 0.25, vA = 0, vB = 1, i0 = 0, i1 = basePts.length - 1 } = {}) {
    const pos = [], uv = [], idx = [];
    for (let i = i0; i <= i1; i++) {
      const p = basePts[i];
      pos.push(p.x + p.nx * offA, yA, p.z + p.nz * offA, p.x + p.nx * offB, yB, p.z + p.nz * offB);
      uv.push(p.d * uScale, vA, p.d * uScale, vB);
      if (i < i1) { const a = (i - i0) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }
  const ROW_D = 0.8;
  const LOWER = { off0: 0.4, y0: 2.3, rows: 26, rise: 0.42 };
  const KOP = { off0: LOWER.off0 + LOWER.rows * ROW_D, y0: LOWER.y0 + LOWER.rows * LOWER.rise, rows: 10, rise: 0.46 };
  const UPPER = { off0: LOWER.off0 + LOWER.rows * ROW_D + 2.4, y0: LOWER.y0 + LOWER.rows * LOWER.rise + 3.4, rows: 18, rise: 0.6 };
  const tierEnd = (t) => ({ off: t.off0 + t.rows * ROW_D, y: t.y0 + t.rows * t.rise });
  const ROOF = { offIn: 12, yIn: 35.5, offOut: 41, yOut: 31.5 };
  const upI0 = segRanges[3][0], upI1 = segRanges[7][1];          // 2 層目・屋根があるのは両サイドと反対側
  const kopA = [segRanges[1][0], segRanges[2][1]], kopB = [segRanges[8][0], segRanges[9][1]];
  {
    const seatC = makeCanvas(64, 64);
    const sctx = seatC.getContext('2d');
    sctx.fillStyle = '#0c1020'; sctx.fillRect(0, 0, 64, 64);
    sctx.fillStyle = '#17264a';
    for (let i = 0; i < 4; i++) sctx.fillRect(i * 16 + 2, 16, 12, 36);
    const seatTex = tex(seatC, { repeat: true, aniso: 4 });
    const seatMat = new THREE.MeshLambertMaterial({ map: seatTex, side: THREE.DoubleSide });
    const concrete = new THREE.MeshLambertMaterial({ color: 0x141a2a, side: THREE.DoubleSide });
    const dark = new THREE.MeshLambertMaterial({ color: 0x070a13, side: THREE.DoubleSide });
    const lo = tierEnd(LOWER), ko = tierEnd(KOP), up = tierEnd(UPPER);
    const add = (g, m) => scene.add(new THREE.Mesh(g, m));
    add(ribbon(LOWER.off0, LOWER.y0, lo.off, lo.y, { uScale: 0.5, vB: LOWER.rows }), seatMat);
    add(ribbon(0, -0.1, 0, LOWER.y0), concrete);                              // 最前列の壁
    add(ribbon(0, LOWER.y0, LOWER.off0, LOWER.y0), concrete);
    for (const [i0, i1] of [kopA, kopB]) {
      add(ribbon(KOP.off0, KOP.y0, ko.off, ko.y, { uScale: 0.5, vB: KOP.rows, i0, i1 }), seatMat);
      add(ribbon(ko.off, ko.y, ko.off, ko.y + 1.3, { i0, i1 }), concrete);     // 最上段の手すり壁
      add(ribbon(ko.off + 0.02, ko.y + 1.3, ko.off + 0.02, -0.1, { i0, i1 }), dark);
    }
    const o = { i0: upI0, i1: upI1 };
    add(ribbon(lo.off, lo.y, lo.off + 2.4, lo.y, o), concrete);                // コンコース
    add(ribbon(lo.off + 2.4, lo.y, lo.off + 2.4, UPPER.y0 + 0.2, o), dark);
    add(ribbon(UPPER.off0, UPPER.y0, up.off, up.y, { uScale: 0.5, vB: UPPER.rows, ...o }), seatMat);
    add(ribbon(up.off, up.y, up.off, ROOF.yOut, o), dark);
    add(ribbon(ROOF.offIn, ROOF.yIn, ROOF.offOut, ROOF.yOut, o), new THREE.MeshLambertMaterial({ color: 0x0f1422, side: THREE.DoubleSide }));
    add(ribbon(ROOF.offIn, ROOF.yIn + 0.9, ROOF.offOut, ROOF.yOut + 2.4, o), dark);
    add(ribbon(ROOF.offIn, ROOF.yIn - 0.2, ROOF.offIn, ROOF.yIn + 0.9, o), dark);
    // 2 層目の端（サポーター席との境）をふさぐ壁
    for (const i of [upI0, upI1]) {
      const p = basePts[i];
      const s = new THREE.Shape();
      s.moveTo(lo.off, lo.y); s.lineTo(up.off, lo.y); s.lineTo(up.off, ROOF.yOut); s.lineTo(ROOF.offOut, ROOF.yOut + 2.4);
      s.lineTo(ROOF.offIn, ROOF.yIn + 0.9); s.lineTo(ROOF.offIn, ROOF.yIn - 0.2); s.lineTo(up.off - 1, up.y + 1.2); s.lineTo(UPPER.off0, UPPER.y0); s.lineTo(lo.off + 2.4, UPPER.y0); s.lineTo(lo.off + 2.4, lo.y);
      const m = new THREE.Mesh(new THREE.ShapeGeometry(s), dark);
      // Shape の x = 外向きの距離、y = 高さ
      m.position.set(p.x, 0, p.z);
      m.rotation.y = Math.atan2(-p.nz, p.nx);
      scene.add(m);
    }
    // 屋根の縁の照明の帯
    add(ribbon(ROOF.offIn + 0.5, ROOF.yIn - 0.35, ROOF.offIn + 1.6, ROOF.yIn - 0.5, o),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 2.0, 2.3), side: THREE.DoubleSide, fog: false }));
  }

  // ================================================================== LED boards
  const ledCanvas = makeCanvas(2048, 128);
  const ledTex = tex(ledCanvas, { repeat: true });
  const goalLedCanvas = makeCanvas(1024, 128);
  const goalLedTex = tex(goalLedCanvas, { repeat: true });
  function drawLed() {
    const ctx = ledCanvas.getContext('2d');
    const W = ledCanvas.width, H = ledCanvas.height, cell = W / 4;
    ctx.fillStyle = '#02040a'; ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const panels = [
      (x) => {
        const g = ctx.createLinearGradient(x, 0, x + cell, 0);
        g.addColorStop(0, '#12dcff'); g.addColorStop(1, '#b6ff3c');
        ctx.fillStyle = g; ctx.fillRect(x, 0, cell, H);
        ctx.fillStyle = '#04101c'; ctx.font = `92px ${FONT}`;
        ctx.fillText('SUPER VIRTUAL SOCCER', x + cell / 2, H / 2 + 6, cell - 30);
      },
      (x) => {
        ctx.fillStyle = '#060a18'; ctx.fillRect(x, 0, cell, H);
        // ORPHE のロゴ（マーク＋文字、白の単色）。共通部品が読めなければ、元の文字の看板にする
        if (drawLogo(ctx, { part: 'full', cx: x + cell / 2, cy: H / 2, h: 66, maxW: cell - 110, color: '#ffffff' })) return;
        ctx.fillStyle = '#ffffff'; ctx.font = `104px ${FONT}`;
        ctx.fillText('ORPHE', x + cell * 0.27, H / 2 + 6);
        ctx.fillStyle = '#22e3ff'; ctx.font = `60px ${FONT}`;
        ctx.fillText('CORE  ·  MOVE TO PLAY', x + cell * 0.68, H / 2 + 6, cell * 0.56);
      },
      (x) => {
        const g = ctx.createLinearGradient(x, 0, x + cell, 0);
        g.addColorStop(0, '#2a0b3e'); g.addColorStop(1, '#5a0c38');
        ctx.fillStyle = g; ctx.fillRect(x, 0, cell, H);
        ctx.fillStyle = '#ffd34d'; ctx.font = `100px ${FONT}`;
        ctx.fillText('PK FINAL', x + cell * 0.3, H / 2 + 6);
        ctx.fillStyle = '#ffffff'; ctx.font = `56px ${FONT}`;
        ctx.fillText('KICK WITH YOUR OWN FEET', x + cell * 0.72, H / 2 + 6, cell * 0.5);
      },
      (x) => {
        ctx.fillStyle = '#04121a'; ctx.fillRect(x, 0, cell, H);
        ctx.strokeStyle = '#22e3ff'; ctx.lineWidth = 6;
        for (let i = 0; i < 9; i++) { ctx.beginPath(); ctx.moveTo(x + 30 + i * 22, H - 18); ctx.lineTo(x + 58 + i * 22, 18); ctx.stroke(); }
        ctx.fillStyle = '#b6ff3c'; ctx.font = `96px ${FONT}`;
        ctx.fillText('VIRTUAL SPORTS', x + cell * 0.63, H / 2 + 6, cell * 0.66);
      },
    ];
    panels.forEach((p, i) => p(i * cell));
    ledTex.needsUpdate = true;
    const g2 = goalLedCanvas.getContext('2d');
    const W2 = goalLedCanvas.width;
    const gg = g2.createLinearGradient(0, 0, W2, 0);
    gg.addColorStop(0, '#ffd34d'); gg.addColorStop(0.5, '#ffffff'); gg.addColorStop(1, '#ffd34d');
    g2.fillStyle = gg; g2.fillRect(0, 0, W2, H);
    g2.fillStyle = '#14060a'; g2.font = `126px ${FONT}`; g2.textAlign = 'center'; g2.textBaseline = 'middle';
    g2.fillText('GOAL!', W2 * 0.25, H / 2 + 8); g2.fillText('GOAL!', W2 * 0.75, H / 2 + 8);
    goalLedTex.needsUpdate = true;
  }
  const ledGain = new THREE.Color(1.5, 1.5, 1.5);
  const ledMat = new THREE.MeshBasicMaterial({ map: ledTex, color: ledGain, side: THREE.DoubleSide });
  {
    // 1 層目と 2 層目のあいだの帯（内側から読めるように u を負に）
    const lo = tierEnd(LOWER);
    scene.add(new THREE.Mesh(ribbon(lo.off + 2.35, lo.y + 0.35, lo.off + 2.35, lo.y + 2.0, { uScale: -1 / 46, i0: upI0, i1: upI1 }), ledMat));
    // ピッチを囲む看板
    const boardMat = new THREE.MeshLambertMaterial({ color: 0x06080f });
    const mk = (cx, cz, len, rotY) => {
      const g = new THREE.PlaneGeometry(len, BOARD_H);
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * len / 15.2);
      const m = new THREE.Mesh(g, ledMat);
      m.position.set(cx, BOARD_H / 2 + 0.03, cz); m.rotation.y = rotY;
      scene.add(m);
      const b = new THREE.Mesh(new THREE.BoxGeometry(len, BOARD_H + 0.06, 0.16), boardMat);
      b.position.copy(m.position); b.rotation.y = rotY;
      b.translateZ(-0.1);
      b.castShadow = true;
      scene.add(b);
    };
    mk(0, BOARD_Z, 76, 0);                                  // ホーム側ゴール裏
    mk(0, PITCH_L - BOARD_Z, 76, Math.PI);                  // 反対側
    mk(-39.2, PITCH_L / 2, PITCH_L + 6, Math.PI / 2);
    mk(39.2, PITCH_L / 2, PITCH_L + 6, -Math.PI / 2);
  }

  // ================================================================== crowd
  function crowdAtlas() {
    // R = 服、G = 肌、B = 髪。2 コマ: ふつう／両手を上げる
    const c = makeCanvas(256, 128);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 256, 128);
    ctx.globalCompositeOperation = 'lighter';
    const person = (ox, armsUp) => {
      ctx.fillStyle = '#ff0000';
      ctx.beginPath();
      ctx.moveTo(ox + 20, 128); ctx.lineTo(ox + 20, 86);
      ctx.quadraticCurveTo(ox + 22, 60, ox + 46, 57); ctx.lineTo(ox + 82, 57);
      ctx.quadraticCurveTo(ox + 106, 60, ox + 108, 86); ctx.lineTo(ox + 108, 128);
      ctx.closePath(); ctx.fill();
      if (armsUp) {
        ctx.strokeStyle = '#ff0000'; ctx.lineWidth = 17; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(ox + 30, 74); ctx.lineTo(ox + 13, 26); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(ox + 98, 74); ctx.lineTo(ox + 115, 26); ctx.stroke();
        ctx.fillStyle = '#00ff00';
        ctx.beginPath(); ctx.arc(ox + 12, 17, 10, 0, 7); ctx.fill();
        ctx.beginPath(); ctx.arc(ox + 116, 17, 10, 0, 7); ctx.fill();
      }
      ctx.fillStyle = '#00ff00';
      ctx.beginPath(); ctx.arc(ox + 64, 37, 22, 0, 7); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#0000ff';
      ctx.beginPath(); ctx.arc(ox + 64, 31, 23, Math.PI * 1.02, Math.PI * 1.98); ctx.closePath(); ctx.fill();
      ctx.globalCompositeOperation = 'lighter';
    };
    person(0, false); person(128, true);
    const t = new THREE.CanvasTexture(c);
    t.anisotropy = 4;
    return t;
  }
  const crowdUniforms = {
    uAtlas: { value: crowdAtlas() },
    uTime: { value: 0 }, uExcite: { value: 0.2 }, uWavePos: { value: 0 }, uWaveAmp: { value: 0 },
    uKop: { value: 0.25 }, uFlash: { value: 0 },
    uFogColor: { value: FOG_COLOR }, uFogDensity: { value: FOG_DENSITY },
  };
  const flashSeeds = [];
  const flagSeats = [];
  {
    const seat = [], rnd = [], shirt = [], skin = [];
    const toCol = (c) => new THREE.Color().setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace);
    const palette = [
      [0.92, 0.92, 0.9], [0.86, 0.1, 0.12], [0.1, 0.25, 0.75], [0.05, 0.07, 0.16], [0.95, 0.78, 0.1],
      [0.08, 0.08, 0.09], [0.1, 0.5, 0.25], [0.45, 0.47, 0.5], [0.9, 0.4, 0.6], [0.95, 0.5, 0.1], [0.1, 0.75, 0.85],
    ].map(toCol);
    // ホームのサポーター: シアン・紺・白・ライム
    const home = [[0.06, 0.78, 0.95], [0.06, 0.78, 0.95], [0.05, 0.1, 0.32], [0.94, 0.96, 1.0], [0.62, 0.95, 0.2], [0.05, 0.1, 0.32]].map(toCol);
    // 反対側ゴール裏のアウェイ席: 赤と白
    const away = [[0.88, 0.1, 0.14], [0.88, 0.1, 0.14], [0.95, 0.95, 0.95], [0.5, 0.04, 0.08]].map(toCol);
    const skins = [[0.96, 0.8, 0.68], [0.85, 0.64, 0.5], [0.62, 0.43, 0.32], [0.4, 0.27, 0.2], [0.98, 0.86, 0.76]].map(toCol);
    const spacing = LOW ? 0.95 : 0.6;
    const addRow = (off, y, shade, onlyKop, upper) => {
      for (let i = 0; i < basePts.length - 1; i++) {
        const a = basePts[i], b = basePts[i + 1];
        if (a.seg !== b.seg) continue;
        const kop = a.seg <= 2 || a.seg >= 8;
        if (onlyKop && !kop) continue;
        if (upper && (i < upI0 || i >= upI1)) continue;
        const ax = a.x + a.nx * off, az = a.z + a.nz * off, bx = b.x + b.nx * off, bz = b.z + b.nz * off;
        const L = Math.hypot(bx - ax, bz - az);
        const n = Math.max(1, Math.round(L / spacing));
        for (let j = 0; j < n; j++) {
          if (rng() < 0.05) continue;
          const t = (j + 0.5) / n;
          const x = ax + (bx - ax) * t, z = az + (bz - az) * t;
          const sPer = (a.d + (b.d - a.d) * t) / perimeter;
          const isHome = a.seg === 1 || a.seg === 9 || (kop && rng() < 0.75);
          const isAway = a.seg === 5 && Math.abs(x) < 16 && !upper;
          let col;
          if (isHome) col = rng() < 0.86 ? home[Math.floor(rng() * home.length)] : palette[Math.floor(rng() * palette.length)];
          else if (isAway) col = rng() < 0.8 ? away[Math.floor(rng() * away.length)] : palette[Math.floor(rng() * palette.length)];
          else {
            const block = Math.floor(sPer * 110 + off * 0.11);
            col = rng() < 0.4 ? palette[(block * 7 + 3) % palette.length] : palette[Math.floor(rng() * palette.length)];
          }
          const sk = skins[Math.floor(rng() * skins.length)];
          seat.push(x + (rng() - 0.5) * 0.12, y, z + (rng() - 0.5) * 0.12);
          rnd.push(rng(), (0.9 + rng() * 0.22) * (LOW ? 1.35 : 1), sPer, shade * (0.8 + rng() * 0.3) * (isHome ? 1.0 : 0.92) + (isHome ? 2 : 0));
          shirt.push(col.r, col.g, col.b);
          skin.push(sk.r, sk.g, sk.b);
          if (rng() < 0.08) flashSeeds.push(x, y + 1.0, z, rng());
          if (isHome && (a.seg === 1 || a.seg === 9) && Math.abs(x) < 26 && rng() < 0.012) flagSeats.push(x, y, z);
        }
      }
    };
    const rowsOf = (t, shadeA, shadeB, onlyKop, upper) => {
      for (let r = 0; r < t.rows; r++) addRow(t.off0 + (r + 0.45) * ROW_D, t.y0 + r * t.rise + 0.06, shadeA + (shadeB - shadeA) * (r / (t.rows - 1)), onlyKop, upper);
    };
    rowsOf(LOWER, 1.0, 0.86, false, false);
    rowsOf(KOP, 0.86, 0.74, true, false);
    rowsOf(UPPER, 0.78, 0.5, false, true);
    const quad = new THREE.PlaneGeometry(1, 1);
    quad.translate(0, 0.5, 0);
    const g = new THREE.InstancedBufferGeometry();
    g.index = quad.index;
    g.setAttribute('position', quad.attributes.position);
    g.setAttribute('uv', quad.attributes.uv);
    g.setAttribute('aSeat', new THREE.InstancedBufferAttribute(new Float32Array(seat), 3));
    g.setAttribute('aRnd', new THREE.InstancedBufferAttribute(new Float32Array(rnd), 4));
    g.setAttribute('aShirt', new THREE.InstancedBufferAttribute(new Float32Array(shirt), 3));
    g.setAttribute('aSkin', new THREE.InstancedBufferAttribute(new Float32Array(skin), 3));
    g.instanceCount = seat.length / 3;
    const mat = new THREE.ShaderMaterial({
      uniforms: crowdUniforms,
      vertexShader: /* glsl */`
        attribute vec3 aSeat; attribute vec4 aRnd; attribute vec3 aShirt; attribute vec3 aSkin;
        uniform float uTime, uExcite, uWavePos, uWaveAmp, uKop, uFogDensity;
        varying vec2 vUv; varying vec3 vShirt; varying vec3 vSkin; varying float vBright; varying float vFog; varying float vArms;
        void main() {
          float ph = aRnd.x;
          float home = step(1.5, aRnd.w);
          float bright = aRnd.w - home * 2.0;
          float act = smoothstep(ph * 0.85, ph * 0.85 + 0.2, uExcite);
          float hop = act * abs(sin(uTime * (4.5 + ph * 3.0) + ph * 40.0));
          // サポーター席は声をそろえて跳ねる
          float pogo = home * uKop * abs(sin(uTime * 5.2 + aSeat.x * 0.02)) * (0.6 + 0.4 * ph);
          float dw = abs(fract(aRnd.z - uWavePos + 0.5) - 0.5);
          float wave = uWaveAmp * (1.0 - smoothstep(0.0, 0.035, dw));
          float lift = max(max(hop * 0.2, pogo * 0.24), wave * 0.5);
          float clap = step(0.35, sin(uTime * (1.6 + ph * 2.0) + ph * 17.0));
          vArms = step(0.5, max(wave, max(act * clap, home * uKop * step(0.55, ph) * step(0.0, sin(uTime * 5.2 + aSeat.x * 0.02)))));
          vec3 base = aSeat + vec3(0.0, lift, 0.0);
          vec3 toCam = cameraPosition - base;
          vec3 right = normalize(vec3(toCam.z, 0.0, -toCam.x));
          vec3 wp = base + right * (position.x * 0.66 * aRnd.y) + vec3(0.0, position.y * 1.08 * aRnd.y, 0.0);
          vec4 mv = viewMatrix * vec4(wp, 1.0);
          gl_Position = projectionMatrix * mv;
          vUv = uv; vShirt = aShirt; vSkin = aSkin; vBright = bright;
          float d = length(mv.xyz);
          vFog = 1.0 - exp(-uFogDensity * uFogDensity * d * d);
        }`,
      fragmentShader: /* glsl */`
        uniform sampler2D uAtlas; uniform vec3 uFogColor; uniform float uFlash;
        varying vec2 vUv; varying vec3 vShirt; varying vec3 vSkin; varying float vBright; varying float vFog; varying float vArms;
        void main() {
          vec4 m = texture2D(uAtlas, vec2(vUv.x * 0.5 + vArms * 0.5, vUv.y));
          float cover = m.r + m.g + m.b;
          if (cover < 0.42) discard;
          vec3 col = (vShirt * m.r + vSkin * m.g + vec3(0.03, 0.025, 0.02) * m.b) / cover;
          col *= vBright * (0.66 + uFlash * 0.5);
          gl_FragColor = vec4(mix(col, uFogColor, vFog), 1.0);
        }`,
    });
    const crowd = new THREE.Mesh(g, mat);
    crowd.frustumCulled = false;
    scene.add(crowd);
  }
  // 観客席のカメラのフラッシュ
  const flashUniforms = { uTime: { value: 0 }, uDensity: { value: 0.012 }, uSize: { value: 1 } };
  {
    const n = flashSeeds.length / 4;
    const pos = new Float32Array(n * 3), ph = new Float32Array(n);
    for (let i = 0; i < n; i++) { pos[i * 3] = flashSeeds[i * 4]; pos[i * 3 + 1] = flashSeeds[i * 4 + 1]; pos[i * 3 + 2] = flashSeeds[i * 4 + 2]; ph[i] = flashSeeds[i * 4 + 3]; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));
    const pts = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: flashUniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */`
        attribute float aPhase; uniform float uTime, uDensity, uSize; varying float vI;
        float hash(float n) { return fract(sin(n) * 43758.5453123); }
        void main() {
          float tt = uTime * 2.3 + aPhase * 97.0;
          float r = hash(floor(tt) * 12.9898 + aPhase * 4321.0);
          vI = step(1.0 - uDensity, r) * exp(-fract(tt) * 8.0);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = vI > 0.02 ? clamp(uSize * 900.0 / -mv.z, 3.0, 46.0) * (0.55 + vI) : 0.0;
        }`,
      fragmentShader: /* glsl */`
        varying float vI;
        void main() {
          vec2 c = gl_PointCoord - 0.5;
          float core = 1.0 - smoothstep(0.0, 0.5, length(c)); core *= core * core;
          float streak = max(0.0, 1.0 - abs(c.y) * 16.0) * (1.0 - smoothstep(0.05, 0.5, abs(c.x)));
          gl_FragColor = vec4(vec3(0.82, 0.9, 1.0) * (core * 5.0 + streak * 1.6) * vI, 1.0);
        }`,
    }));
    pts.frustumCulled = false;
    scene.add(pts);
  }
  // サポーター席の大旗
  const flagUniforms = { uTime: { value: 0 }, uEnergy: { value: 0.4 }, uFogColor: { value: FOG_COLOR }, uFogDensity: { value: FOG_DENSITY } };
  {
    const n = Math.min(LOW ? 9 : 16, Math.floor(flagSeats.length / 3));
    const quad = new THREE.PlaneGeometry(1, 1, 10, 5);
    quad.translate(0.5, 0.5, 0);
    const g = new THREE.InstancedBufferGeometry();
    g.index = quad.index;
    g.setAttribute('position', quad.attributes.position);
    g.setAttribute('uv', quad.attributes.uv);
    const base = [], prm = [], c1 = [], c2 = [];
    const cols = [[0.06, 0.8, 1.0], [0.03, 0.07, 0.3], [0.95, 0.97, 1.0], [0.65, 1.0, 0.2]];
    const step = Math.max(1, Math.floor(flagSeats.length / 3 / Math.max(1, n)));
    for (let i = 0; i < n; i++) {
      const k = i * step * 3;
      base.push(flagSeats[k], flagSeats[k + 1] + 1.0, flagSeats[k + 2]);
      prm.push(rng() * 6.28, 2.6 + rng() * 1.6, 0.8 + rng() * 0.5, Math.floor(rng() * 3));
      const a = cols[Math.floor(rng() * cols.length)];
      let b = cols[Math.floor(rng() * cols.length)];
      if (b === a) b = cols[(cols.indexOf(a) + 1) % cols.length];
      c1.push(...a); c2.push(...b);
    }
    g.setAttribute('aBase', new THREE.InstancedBufferAttribute(new Float32Array(base), 3));
    g.setAttribute('aPrm', new THREE.InstancedBufferAttribute(new Float32Array(prm), 4));
    g.setAttribute('aC1', new THREE.InstancedBufferAttribute(new Float32Array(c1), 3));
    g.setAttribute('aC2', new THREE.InstancedBufferAttribute(new Float32Array(c2), 3));
    g.instanceCount = n;
    const flags = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: flagUniforms, side: THREE.DoubleSide,
      vertexShader: /* glsl */`
        attribute vec3 aBase; attribute vec4 aPrm; attribute vec3 aC1; attribute vec3 aC2;
        uniform float uTime, uEnergy, uFogDensity;
        varying vec2 vUv; varying vec3 vC1; varying vec3 vC2; varying float vStyle; varying float vFog; varying float vShade;
        void main() {
          float ph = aPrm.x; float size = aPrm.y;
          // 竿を左右に大きく振る
          float swing = sin(uTime * (1.5 + aPrm.z) * (0.6 + uEnergy) + ph) * (0.35 + 0.5 * uEnergy);
          float poleH = 2.6;
          vec3 pole = vec3(sin(swing), cos(swing), 0.0);
          // 布: 竿の先から横へ。振りに遅れてなびく
          float lag = sin(uTime * (1.5 + aPrm.z) * (0.6 + uEnergy) + ph - 0.9 - uv.x * 1.3);
          float ripple = sin(uv.x * 9.0 - uTime * 7.0 + ph) * 0.07 * uv.x;
          vec3 cloth = vec3(uv.x * size * (0.85 + 0.15 * cos(swing)) * sign(cos(ph)), (uv.y - 0.5) * size * 0.62 - uv.x * 0.25 - lag * uv.x * 0.5, ripple * size + lag * uv.x * 0.6);
          vec3 wp = aBase + pole * (poleH + size * 0.31) + cloth;
          vec4 mv = viewMatrix * vec4(wp, 1.0);
          gl_Position = projectionMatrix * mv;
          vUv = uv; vC1 = aC1; vC2 = aC2; vStyle = aPrm.w;
          vShade = 0.8 + ripple * 2.5 + lag * 0.12;
          float d = length(mv.xyz);
          vFog = 1.0 - exp(-uFogDensity * uFogDensity * d * d);
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uFogColor;
        varying vec2 vUv; varying vec3 vC1; varying vec3 vC2; varying float vStyle; varying float vFog; varying float vShade;
        void main() {
          float m;
          if (vStyle < 0.5) m = step(0.5, fract(vUv.y * 2.5));                 // 横じま
          else if (vStyle < 1.5) m = step(0.5, vUv.x * 0.6 + vUv.y * 0.5);     // 斜めに二分
          else m = step(0.22, length(vUv - 0.5) * 0.9) ;                       // 丸
          vec3 col = mix(vC1, vC2, m) * vShade;
          gl_FragColor = vec4(mix(col, uFogColor, vFog), 1.0);
        }`,
    }));
    flags.frustumCulled = false;
    scene.add(flags);
  }

  // ================================================================== floodlights
  function glowTexture() {
    const c = makeCanvas(256, 256);
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.08, 'rgba(255,255,255,0.9)');
    g.addColorStop(0.25, 'rgba(200,220,255,0.28)'); g.addColorStop(0.6, 'rgba(160,190,255,0.06)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 256);
    ctx.globalCompositeOperation = 'lighter';
    for (const [w, h, a] of [[252, 5, 0.55], [5, 180, 0.3]]) {
      const lg = ctx.createRadialGradient(128, 128, 0, 128, 128, Math.max(w, h) / 2);
      lg.addColorStop(0, `rgba(255,255,255,${a})`); lg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = lg; ctx.fillRect(128 - w / 2, 128 - h / 2, w, h);
    }
    return tex(c, { aniso: 1 });
  }
  const glowTex = glowTexture();
  const lampMat = new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(2.4, 2.5, 2.9), blending: THREE.AdditiveBlending, depthWrite: false, fog: false, transparent: true });
  const lamps = [];
  {
    // 屋根の縁（両サイドと反対側）
    for (let i = upI0; i < upI1; i++) {
      const a = basePts[i], b = basePts[i + 1];
      if (a.seg !== b.seg) continue;
      const L = Math.hypot(b.x - a.x, b.z - a.z);
      const n = Math.max(1, Math.round(L / 20));
      for (let j = 0; j < n; j++) {
        const t = (j + 0.5) / n;
        const nx = a.nx + (b.nx - a.nx) * t, nz = a.nz + (b.nz - a.nz) * t;
        const sp = new THREE.Sprite(lampMat);
        sp.position.set(a.x + (b.x - a.x) * t + nx * (ROOF.offIn + 1.4), ROOF.yIn - 1.1, a.z + (b.z - a.z) * t + nz * (ROOF.offIn + 1.4));
        sp.scale.setScalar(10);
        scene.add(sp); lamps.push(sp);
      }
    }
    // 照明塔（四隅）: 鉄塔と、ランプを並べた灯具
    const lampC = makeCanvas(128, 96);
    const lctx = lampC.getContext('2d');
    lctx.fillStyle = '#05070c'; lctx.fillRect(0, 0, 128, 96);
    for (let y = 0; y < 5; y++) for (let x = 0; x < 7; x++) {
      const gx = 12 + x * 17.3, gy = 12 + y * 18;
      const gr = lctx.createRadialGradient(gx, gy, 0, gx, gy, 8);
      gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.5, '#e8f1ff'); gr.addColorStop(1, 'rgba(120,150,220,0)');
      lctx.fillStyle = gr; lctx.fillRect(gx - 8, gy - 8, 16, 16);
    }
    const lampTex = tex(lampC, { aniso: 4 });
    const towerMat = new THREE.MeshLambertMaterial({ color: 0x0a0d16 });
    const bigGlow = new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(3.4, 3.5, 4.0), blending: THREE.AdditiveBlending, depthWrite: false, fog: false, transparent: true });
    for (const [x, y, z] of TOWERS) {
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.9, y, 8), towerMat);
      mast.position.set(x, y / 2, z);
      scene.add(mast);
      const head = new THREE.Group();
      head.position.set(x, y + 1.5, z);
      head.lookAt(0, 0, z < 0 ? 12 : PITCH_L - 12);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(9.6, 7.0, 0.5), towerMat);
      frame.position.z = -0.3;
      const face = new THREE.Mesh(new THREE.PlaneGeometry(9, 6.4), new THREE.MeshBasicMaterial({ map: lampTex, color: new THREE.Color(3.2, 3.3, 3.8), fog: false }));
      head.add(frame, face);
      scene.add(head);
      const sp = new THREE.Sprite(bigGlow);
      sp.position.set(x, y + 1.5, z).add(new THREE.Vector3(-x, -y, (z < 0 ? 12 : PITCH_L - 12) - z).normalize().multiplyScalar(1.2));
      sp.scale.setScalar(30);
      scene.add(sp); lamps.push(sp);
    }
  }
  // 照明のもや（光の筋）
  {
    const beamMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
      uniforms: { uColor: { value: new THREE.Color(0.55, 0.66, 0.95) } },
      vertexShader: /* glsl */`
        varying vec3 vN; varying vec3 vV; varying float vH;
        void main() {
          vH = uv.y;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vN = normalize(mat3(modelMatrix) * normal);
          vV = normalize(cameraPosition - wp.xyz);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uColor; varying vec3 vN; varying vec3 vV; varying float vH;
        void main() {
          float rim = pow(abs(dot(normalize(vN), normalize(vV))), 2.2);
          float a = rim * pow(clamp(vH, 0.0, 1.0), 1.5) * 0.06;
          gl_FragColor = vec4(uColor * a, 1.0);
        }`,
    });
    const beams = [
      [TOWERS[0], [-8, 14]], [TOWERS[0], [6, 4]], [TOWERS[1], [8, 14]], [TOWERS[1], [-6, 4]],
      [TOWERS[2], [-10, 80]], [TOWERS[3], [10, 80]],
    ];
    for (const [src, to2] of beams) {
      const from = new THREE.Vector3(src[0], src[1] + 1.5, src[2]);
      const to = new THREE.Vector3(to2[0], 0, to2[1]);
      const len = from.distanceTo(to);
      const cone = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 17, len, 24, 1, true), beamMat);
      cone.position.copy(from).add(to).multiplyScalar(0.5);
      cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), from.clone().sub(to).normalize());
      cone.renderOrder = 5;
      scene.add(cone);
    }
  }

  // ================================================================== big screen（サポーター席の上）
  const jumbo = { canvas: makeCanvas(1024, 400), last: '' };
  jumbo.tex = tex(jumbo.canvas, { aniso: 8 });
  {
    const ko = tierEnd(KOP);
    const W = 23, H = 9;
    const z = SP.cz - SP.hz - ko.off - 1.2;
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: jumbo.tex, color: new THREE.Color(1.5, 1.5, 1.5), fog: false }));
    screen.position.set(0, ko.y + 2.2 + H / 2, z);
    scene.add(screen);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(W + 1.2, H + 1.2, 1.0), new THREE.MeshLambertMaterial({ color: 0x05070c }));
    frame.position.copy(screen.position); frame.position.z -= 0.6;
    scene.add(frame);
    for (const sx of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.8, ko.y + 3, 0.8), new THREE.MeshLambertMaterial({ color: 0x05070c }));
      leg.position.set(sx * (W / 2 - 2), (ko.y + 3) / 2, z - 0.8);
      scene.add(leg);
    }
  }
  /**
   * s = { title } | { you, cpu, pipsYou:[1,0,-1..], pipsCpu:[..], line, sub, color }
   * pips: 1 = ゴール、0 = 失敗、-1 = まだ
   */
  function drawJumbo(s) {
    const key = JSON.stringify(s);
    if (jumbo.last === key) return;
    jumbo.last = key;
    const c = jumbo.canvas, ctx = c.getContext('2d');
    const W = c.width, H = c.height;
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#050a18'); bg.addColorStop(1, '#02040a');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    const bar = ctx.createLinearGradient(0, 0, W, 0);
    bar.addColorStop(0, '#12dcff'); bar.addColorStop(1, '#b6ff3c');
    ctx.fillStyle = bar; ctx.fillRect(0, 0, W, 10);
    ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
    if (s.title) {
      ctx.fillStyle = '#ffffff'; ctx.font = `150px ${FONT}`;
      ctx.fillText('SUPER VIRTUAL SOCCER', W / 2, 150, W - 60);
      ctx.fillStyle = '#22e3ff'; ctx.font = `66px ${FONT}`;
      ctx.fillText(s.title, W / 2, 290, W - 60);
      jumbo.tex.needsUpdate = true;
      return;
    }
    if (s.big) {
      ctx.fillStyle = s.color || '#ffd34d'; ctx.font = `270px ${FONT}`;
      ctx.fillText(s.big, W / 2, 190, W - 50);
      if (s.sub) { ctx.fillStyle = '#ffffff'; ctx.font = `64px ${FONT}`; ctx.fillText(s.sub, W / 2, 344, W - 60); }
      jumbo.tex.needsUpdate = true;
      return;
    }
    // スコア
    ctx.font = `64px ${FONT}`;
    ctx.fillStyle = '#22e3ff'; ctx.fillText(s.nameYou || 'YOU', W * 0.2, 62);
    ctx.fillStyle = '#ff5a6e'; ctx.fillText(s.nameCpu || 'CPU', W * 0.8, 62);
    ctx.fillStyle = '#9fb4d8'; ctx.font = `48px ${FONT}`;
    ctx.fillText(s.line || '', W / 2, 62, W * 0.34);
    ctx.fillStyle = '#ffffff'; ctx.font = `250px ${FONT}`;
    ctx.fillText(String(s.you ?? 0), W * 0.3, 206);
    ctx.fillText(String(s.cpu ?? 0), W * 0.7, 206);
    ctx.fillStyle = '#5b6b8c'; ctx.font = `150px ${FONT}`;
    ctx.fillText('-', W / 2, 196);
    const pips = (list, cx, col) => {
      const n = list.length, gap = 54;
      list.forEach((v, i) => {
        const x = cx + (i - (n - 1) / 2) * gap;
        ctx.beginPath(); ctx.arc(x, 344, 19, 0, 7);
        if (v === 1) { ctx.fillStyle = col; ctx.fill(); }
        else if (v === 0) { ctx.strokeStyle = '#ff3d6e'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(x - 14, 330); ctx.lineTo(x + 14, 358); ctx.moveTo(x + 14, 330); ctx.lineTo(x - 14, 358); ctx.stroke(); }
        else { ctx.strokeStyle = '#3a486a'; ctx.lineWidth = 5; ctx.stroke(); }
      });
    };
    if (s.pipsYou) pips(s.pipsYou, W * 0.27, '#22e3ff');
    if (s.pipsCpu) pips(s.pipsCpu, W * 0.73, '#ff5a6e');
    jumbo.tex.needsUpdate = true;
  }

  // ================================================================== goals + net
  const frameMat = new THREE.MeshStandardMaterial({ color: 0xf4f6fa, roughness: 0.35, metalness: 0.1 });
  const stayMat = new THREE.MeshStandardMaterial({ color: 0x9aa3b4, roughness: 0.5, metalness: 0.4 });
  function netTexture() {
    // 六角の網目（タイルがつながるように描く）
    const a = 22, w = Math.round(Math.sqrt(3) * a), h = 3 * a;
    const c = makeCanvas(w * 2, h * 2);
    const ctx = c.getContext('2d');
    ctx.scale(2, 2);
    ctx.strokeStyle = 'rgba(255,255,255,1)'; ctx.lineWidth = 2.1; ctx.lineJoin = 'round';
    const hex = (cx, cy) => {
      ctx.beginPath();
      for (let k = 0; k <= 6; k++) { const an = Math.PI / 6 + (Math.PI / 3) * k; const x = cx + Math.cos(an) * a, y = cy + Math.sin(an) * a; if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
      ctx.stroke();
    };
    for (const [cx, cy] of [[0, 0], [w, 0], [w / 2, 1.5 * a], [0, 3 * a], [w, 3 * a], [-w / 2, 1.5 * a], [w * 1.5, 1.5 * a]]) hex(cx, cy);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = maxAniso;
    t.colorSpace = THREE.SRGBColorSpace;
    return { tex: t, cellW: 0.21, cellH: 0.21 * (3 / Math.sqrt(3)) };
  }
  const netTex = netTexture();
  const netMat = new THREE.MeshBasicMaterial({ map: netTex.tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, color: new THREE.Color(1.05, 1.08, 1.14), opacity: 0.95 });

  function buildGoalFrame(group) {
    const PR = GOAL.postR;
    const tube = (ax, ay, az, bx, by, bz, r, mat) => {
      const a = new THREE.Vector3(ax, ay, az), b = new THREE.Vector3(bx, by, bz);
      const len = a.distanceTo(b);
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 14), mat);
      m.position.copy(a).add(b).multiplyScalar(0.5);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize());
      m.castShadow = true; m.receiveShadow = true;
      group.add(m);
    };
    const X = GOAL.halfW + PR, Y = GOAL.h + PR;
    tube(-X, 0, 0, -X, Y, 0, PR, frameMat); tube(X, 0, 0, X, Y, 0, PR, frameMat);
    tube(-X - PR, Y, 0, X + PR, Y, 0, PR, frameMat);
    for (const s of [-1, 1]) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(PR, 12, 8), frameMat);
      m.position.set(s * X, Y, 0); group.add(m);
      tube(s * X, Y, 0, s * X, Y, -GOAL.topDepth, 0.025, stayMat);
      tube(s * X, Y, -GOAL.topDepth, s * X, 0, -GOAL.botDepth, 0.025, stayMat);
      tube(s * X, 0.03, 0, s * X, 0.03, -GOAL.botDepth, 0.03, stayMat);
    }
    tube(-X, Y, -GOAL.topDepth, X, Y, -GOAL.topDepth, 0.025, stayMat);
    tube(-X, 0.03, -GOAL.botDepth, X, 0.03, -GOAL.botDepth, 0.03, stayMat);
  }
  /** ネットの 1 面。p(a, b) = 静止位置、n = 外向き法線。格子の変位 u を波動方程式で動かす。 */
  function makePanel(nu, nv, pfn, normal, group) {
    const count = nu * nv;
    const pos0 = new Float32Array(count * 3), uvs = new Float32Array(count * 2);
    let lenU = 0, lenV = 0;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const p = pfn(i / (nu - 1), j / (nv - 1));
      const k = (j * nu + i) * 3;
      pos0[k] = p[0]; pos0[k + 1] = p[1]; pos0[k + 2] = p[2];
    }
    // UV は実寸に合わせる（網目の大きさをそろえる）
    const P = (i, j) => { const k = (j * nu + i) * 3; return [pos0[k], pos0[k + 1], pos0[k + 2]]; };
    const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    lenU = dist(P(0, nv - 1), P(nu - 1, nv - 1)); lenV = dist(P(0, 0), P(0, nv - 1));
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const k = (j * nu + i) * 2;
      // 台形の面は上の辺に合わせて u を取る
      const rowLen = dist(P(0, j), P(nu - 1, j));
      uvs[k] = ((i / (nu - 1)) * rowLen) / netTex.cellW; uvs[k + 1] = ((j / (nv - 1)) * lenV) / netTex.cellH;
    }
    const idx = [];
    for (let j = 0; j < nv - 1; j++) for (let i = 0; i < nu - 1; i++) {
      const a = j * nu + i;
      idx.push(a, a + 1, a + nu, a + 1, a + nu + 1, a + nu);
    }
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(pos0);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    const mesh = new THREE.Mesh(geo, netMat);
    mesh.renderOrder = 3;
    mesh.frustumCulled = false;
    group.add(mesh);
    return { nu, nv, pos0, pos, geo, n: normal, u: new Float32Array(count), v: new Float32Array(count), active: 0, h: lenU / (nu - 1) };
  }
  function buildNet(group) {
    const hw = GOAL.halfW, H = GOAL.h, td = GOAL.topDepth, bd = GOAL.botDepth;
    const nl = Math.hypot(H, bd - td);
    const panels = {
      back: makePanel(38, 15, (a, b) => [-hw + 2 * hw * a, H * b, -(bd + (td - bd) * b)], [0, (bd - td) / nl, -H / nl], group),
      top: makePanel(38, 6, (a, b) => [-hw + 2 * hw * a, H, -td * (1 - b)], [0, 1, 0], group),
      left: makePanel(10, 15, (a, b) => [-hw, H * b, -(bd + (td - bd) * b) * (1 - a)], [-1, 0, 0], group),
      right: makePanel(10, 15, (a, b) => [hw, H * b, -(bd + (td - bd) * b) * (1 - a)], [1, 0, 0], group),
    };
    return panels;
  }
  const goalGroup = new THREE.Group();
  scene.add(goalGroup);
  buildGoalFrame(goalGroup);
  const netPanels = buildNet(goalGroup);
  {
    // 反対側のゴール（動かないネット）
    const far = new THREE.Group();
    far.position.z = PITCH_L; far.rotation.y = Math.PI;
    buildGoalFrame(far); buildNet(far);
    scene.add(far);
  }
  const NET_C2 = 46, NET_KS = 26, NET_DAMP = 3.4;
  const net = {
    panels: netPanels,
    reset() { for (const p of Object.values(netPanels)) { p.u.fill(0); p.v.fill(0); p.active = 1; } },
    /** ボール（中心 x,y,z・速度 vx..）で網を押す。inGoal = ゴールの内側から押している。 */
    push(b, r, inGoal) {
      for (const p of Object.values(netPanels)) {
        const n = p.n;
        let best = -1, bestD = 1e9;
        // いちばん近い格子点を探し、そのまわりを押す
        for (let k = 0; k < p.u.length; k++) {
          const dx = b.x - p.pos0[k * 3], dy = b.y - p.pos0[k * 3 + 1], dz = b.z - p.pos0[k * 3 + 2];
          const s = dx * n[0] + dy * n[1] + dz * n[2];
          const t2 = dx * dx + dy * dy + dz * dz - s * s;
          if (t2 < bestD) { bestD = t2; best = k; }
        }
        if (best < 0 || bestD > 0.6 * 0.6) continue;
        const R = 0.85;
        for (let k = 0; k < p.u.length; k++) {
          const i = k % p.nu, j = (k / p.nu) | 0;
          if (i === 0 || j === 0 || i === p.nu - 1 || j === p.nv - 1) continue;
          const dx = b.x - p.pos0[k * 3], dy = b.y - p.pos0[k * 3 + 1], dz = b.z - p.pos0[k * 3 + 2];
          const s = dx * n[0] + dy * n[1] + dz * n[2];
          const t2 = dx * dx + dy * dy + dz * dz - s * s;
          if (t2 > R * R) continue;
          const w = Math.exp(-t2 / (0.34 * 0.34));
          const vn = b.vx * n[0] + b.vy * n[1] + b.vz * n[2];
          if (inGoal) {
            const want = (s + r) * w;
            if (want > p.u[k]) { p.u[k] = Math.min(1.3, want); p.v[k] = Math.max(p.v[k], vn * w); p.active = 1.5; }
          } else {
            const want = (s - r) * w;
            if (s > 0 && want < p.u[k] && s < r + 0.3) { p.u[k] = Math.max(-0.8, want); p.v[k] = Math.min(p.v[k], vn * w); p.active = 1.5; }
          }
        }
      }
    },
    update(dt) {
      for (const p of Object.values(netPanels)) {
        if (p.active <= 0) continue;
        const { nu, nv, u, v } = p;
        const steps = Math.max(1, Math.ceil(dt / (1 / 150)));
        const h = dt / steps;
        const c2 = NET_C2 / (p.h * p.h);
        let energy = 0;
        for (let s = 0; s < steps; s++) {
          for (let j = 1; j < nv - 1; j++) for (let i = 1; i < nu - 1; i++) {
            const k = j * nu + i;
            const lap = u[k - 1] + u[k + 1] + u[k - nu] + u[k + nu] - 4 * u[k];
            v[k] += (c2 * lap - NET_KS * u[k] - NET_DAMP * v[k]) * h;
          }
          for (let j = 1; j < nv - 1; j++) for (let i = 1; i < nu - 1; i++) { const k = j * nu + i; u[k] += v[k] * h; }
        }
        for (let k = 0; k < u.length; k++) {
          energy += Math.abs(u[k]) + Math.abs(v[k]) * 0.1;
          p.pos[k * 3] = p.pos0[k * 3] + p.n[0] * u[k];
          p.pos[k * 3 + 1] = p.pos0[k * 3 + 1] + p.n[1] * u[k] - Math.abs(u[k]) * 0.12;
          p.pos[k * 3 + 2] = p.pos0[k * 3 + 2] + p.n[2] * u[k];
        }
        p.geo.attributes.position.needsUpdate = true;
        if (energy < 0.02) p.active -= dt; else p.active = Math.max(p.active, 0.5);
      }
    },
  };

  // ================================================================== フリーキックの的（四隅のパネル）
  const panelGroup = new THREE.Group();
  scene.add(panelGroup);
  const fkPanels = FK_PANELS.map((def) => {
    const uniforms = { uTime: { value: 0 }, uAlpha: { value: 0 }, uHit: { value: 0 } };
    const m = new THREE.Mesh(new THREE.PlaneGeometry(def.w, def.h), new THREE.ShaderMaterial({
      uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */`
        uniform float uTime, uAlpha, uHit; varying vec2 vUv;
        void main() {
          vec2 c = abs(vUv - 0.5) * 2.0;
          float edge = max(c.x, c.y);
          float frame = smoothstep(0.82, 0.9, edge) * (1.0 - smoothstep(0.96, 1.0, edge));
          float ring = 1.0 - smoothstep(0.0, 0.05, abs(length((vUv - 0.5) * vec2(1.5, 1.0)) - 0.3));
          float dotc = 1.0 - smoothstep(0.05, 0.08, length((vUv - 0.5) * vec2(1.5, 1.0)));
          float fill = 0.10 + 0.05 * sin(uTime * 3.0 + vUv.y * 12.0);
          vec3 col = mix(vec3(1.0, 0.82, 0.25), vec3(1.0), uHit);
          float a = (frame * 1.3 + ring * 0.8 + dotc + fill) * uAlpha * (1.0 + uHit * 5.0);
          gl_FragColor = vec4(col * a, 1.0);
        }`,
    }));
    m.position.set(def.x, def.y, -0.02);
    m.renderOrder = 4;
    m.visible = false;
    panelGroup.add(m);
    return { def, mesh: m, uniforms, alive: false, hit: 0, target: 0 };
  });

  // ================================================================== API
  const state = { time: 0, excite: 0.2, exciteTarget: 0.2, flash: 0.012, flashTarget: 0.012, wave: -1, ledPulse: 0, ledGoal: 0, kop: 0.25, kopTarget: 0.25, glow: 0 };
  drawLed();
  drawJumbo({ title: 'PK FINAL  ·  MOVE TO PLAY' });
  return {
    lamps, net, focusShadow, drawJumbo,
    redrawText() { drawLed(); jumbo.last = ''; },
    /** 観客の盛り上がり 0..1、フラッシュの密度、サポーター席の跳ね方 0..1 */
    setExcitement(target, flashTarget, kop) {
      state.exciteTarget = target;
      if (flashTarget !== undefined) state.flashTarget = flashTarget;
      if (kop !== undefined) state.kopTarget = kop;
    },
    /** 一瞬の盛り上がり（そのあと target に戻っていく） */
    kick(amount, flash = 0) { state.excite = Math.min(1, state.excite + amount); state.flash = Math.min(0.6, state.flash + flash); state.kop = Math.min(1, state.kop + amount); },
    startWave() { if (state.wave < 0) state.wave = 0; },
    pulseLed(v = 1) { state.ledPulse = v; },
    /** 看板を seconds 秒 "GOAL!" にする */
    goalBoards(seconds = 4) { state.ledGoal = seconds; ledMat.map = goalLedTex; ledMat.needsUpdate = true; },
    setPanels(alive) {
      fkPanels.forEach((p, i) => { p.alive = !!(alive && alive[i]); p.target = p.alive ? 1 : 0; if (p.alive) { p.mesh.visible = true; p.hit = 0; } });
    },
    breakPanel(id) { const p = fkPanels[id]; if (p) { p.hit = 1; p.alive = false; p.target = 0; } },
    update(dt) {
      state.time += dt;
      const t = state.time;
      state.excite += (state.exciteTarget - state.excite) * Math.min(1, dt * 1.4);
      state.flash += (state.flashTarget - state.flash) * Math.min(1, dt * 1.1);
      state.kop += (state.kopTarget - state.kop) * Math.min(1, dt * 1.2);
      crowdUniforms.uTime.value = t;
      crowdUniforms.uExcite.value = state.excite;
      crowdUniforms.uKop.value = state.kop;
      if (state.wave >= 0) {
        state.wave += dt / 9;
        crowdUniforms.uWavePos.value = state.wave % 1;
        crowdUniforms.uWaveAmp.value = Math.min(1, state.wave * 8) * Math.min(1, (2 - state.wave) * 8);
        if (state.wave >= 2) { state.wave = -1; crowdUniforms.uWaveAmp.value = 0; }
      }
      crowdUniforms.uFlash.value = Math.min(1, state.flash * 2.5);
      flashUniforms.uTime.value = t;
      flashUniforms.uDensity.value = state.flash;
      flagUniforms.uTime.value = t;
      flagUniforms.uEnergy.value = 0.25 + state.kop * 0.9;
      skyMat.uniforms.uTime.value = t;
      state.glow += (state.excite - state.glow) * Math.min(1, dt);
      skyMat.uniforms.uGlow.value = state.glow;
      state.ledPulse = Math.max(0, state.ledPulse - dt * 1.4);
      if (state.ledGoal > 0) {
        state.ledGoal -= dt;
        goalLedTex.offset.x = (t * 0.5) % 1;
        ledGain.setScalar(1.6 + 1.6 * Math.abs(Math.sin(t * 9)));
        if (state.ledGoal <= 0) { ledMat.map = ledTex; ledMat.needsUpdate = true; }
      } else {
        ledTex.offset.x = (t * 0.016) % 1;
        ledGain.setScalar(1.5 + state.ledPulse * 2.2);
      }
      for (const p of fkPanels) {
        if (!p.mesh.visible) continue;
        p.uniforms.uTime.value = t;
        p.hit = Math.max(0, p.hit - dt * 2.2);
        p.uniforms.uHit.value = p.hit;
        const a = p.uniforms.uAlpha.value;
        const target = Math.max(p.target, p.hit);
        p.uniforms.uAlpha.value = a + (target - a) * Math.min(1, dt * 6);
        p.mesh.scale.setScalar(1 + p.hit * 0.5);
        if (p.target === 0 && p.hit <= 0 && p.uniforms.uAlpha.value < 0.01) p.mesh.visible = false;
      }
      net.update(dt);
    },
    preRender(camera) {
      sky.position.copy(camera.position);
      sky.scale.setScalar(camera.far * 0.09);
      flashUniforms.uSize.value = renderer.getPixelRatio();
    },
  };
}
