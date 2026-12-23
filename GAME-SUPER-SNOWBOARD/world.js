// world.js — 晴れた雪山（見た目だけ）。
//
// 空・太陽、遠くの山並み、コース周りの雪面、木、ゲート、キッカーの飾り、スタート／ゴール、観客。
// ルールは sim.js にあり、このモジュールは course.js の高さ関数を読むだけで、何も書き戻さない。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PISTE_HALF, WALL, bank, noise2, fbm2, clamp, lerp, smoothstep } from './course.js';
import { drawLogo, logoAspect, hasBrand, hasShoe } from './brand.js';

export const SUN_DIR = new THREE.Vector3(-0.52, 0.40, -0.755).normalize(); // 太陽の方向（進行方向の左前・低め）
const HAZE = new THREE.Color(0.60, 0.76, 0.93);
const STRIP_HALF = 220;
const FONT = '"Bebas Neue", "Arial Narrow", Impact, sans-serif';

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function ridged(x, y, oct = 5) {
  let a = 0.5, s = 0, n = 0;
  for (let i = 0; i < oct; i++) {
    const v = 1 - Math.abs(noise2(x + i * 13.7, y - i * 7.3) * 2 - 1);
    s += a * v * v; n += a; a *= 0.5; x *= 2.07; y *= 2.07;
  }
  return s / n;
}

export function createWorld({ scene, renderer, course, quality = 'high' }) {
  const LOW = quality === 'low';
  const rng = mulberry32(20261209);
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const tex = (canvas, { srgb = true, repeat = false } = {}) => {
    const t = new THREE.CanvasTexture(canvas);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = maxAniso;
    return t;
  };
  const S0 = -150, S1 = course.finish + 300;      // 細かい雪面（ストリップ）の範囲
  const animated = [];                             // 毎フレーム動かすもの: (t, dt) => void

  scene.fog = new THREE.FogExp2(HAZE, 0.000135);

  // ---------------------------------------------------------------- lights
  const hemi = new THREE.HemisphereLight(0x86b6ff, 0xd9e6ff, 1.55);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff0d8, 4.6);
  sun.castShadow = !LOW;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -11; sun.shadow.camera.right = 11;
  sun.shadow.camera.top = 11; sun.shadow.camera.bottom = -11;
  sun.shadow.camera.near = 1; sun.shadow.camera.far = 120;
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);
  function focusShadow(p) {
    sun.target.position.copy(p);
    sun.position.copy(p).addScaledVector(SUN_DIR, 60);
    sun.target.updateMatrixWorld();
  }
  focusShadow(new THREE.Vector3(0, 0, 0));

  // ---------------------------------------------------------------- sky
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uTime: { value: 0 }, uSun: { value: SUN_DIR.clone() }, uHaze: { value: HAZE.clone() } },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() {
        vDir = position;
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vDir;
      uniform float uTime; uniform vec3 uSun; uniform vec3 uHaze;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 x) {
        vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + 11.3; a *= 0.5; } return s; }
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 zen = vec3(0.035, 0.16, 0.56);
        vec3 mid = vec3(0.12, 0.36, 0.80);
        vec3 col = mix(uHaze, mid, smoothstep(-0.02, 0.24, h));
        col = mix(col, zen, smoothstep(0.16, 0.85, h));
        float sd = max(dot(d, uSun), 0.0);
        // 太陽のまわりは白っぽく明るい
        col = mix(col, vec3(0.80, 0.90, 1.0), pow(sd, 6.0) * 0.45);
        col += vec3(1.0, 0.93, 0.80) * (pow(sd, 40.0) * 0.55 + pow(sd, 420.0) * 2.2);
        col += vec3(1.0, 0.96, 0.88) * smoothstep(0.99925, 0.99965, sd) * 34.0;
        // 高い空の薄い巻雲
        vec2 q = d.xz / (h + 0.22);
        float c1 = fbm(q * vec2(1.3, 3.2) + vec2(uTime * 0.006, 0.0));
        float c2 = fbm(q * vec2(4.0, 1.6) - vec2(0.0, uTime * 0.004) + 7.0);
        float cl = smoothstep(0.52, 0.86, c1 * 0.75 + c2 * 0.4) * smoothstep(0.03, 0.3, h) * (1.0 - smoothstep(0.55, 0.95, h));
        col = mix(col, vec3(1.0, 1.0, 1.0) * (1.05 + pow(sd, 5.0) * 0.9), cl * 0.62);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), skyMat);
  sky.frustumCulled = false; sky.renderOrder = -10;
  scene.add(sky);

  // ---------------------------------------------------------------- 遠景の地形（大きく粗いメッシュ）
  const yValley = course.baseY(course.sMax);
  function macroH(x, z, sink = true) {
    const s = -z;
    const sc = clamp(s, course.sMin, course.sMax);
    let h = course.baseY(sc);
    if (s < course.sMin) h += (course.sMin - s) * 0.03;
    const c = course.cx(sc);
    const dx = x - c, ax = Math.abs(dx);
    const d = Math.max(0, ax - PISTE_HALF);
    h += bank(Math.min(d, 900)) * (1 - 0.35 * smoothstep(500, 900, d));
    // コースをはさむ尾根
    const rf = smoothstep(140, 900, ax);
    h += rf * (ridged(x / 950 + 1.7, z / 950 + 4.2) - 0.32) * 300;
    h += (fbm2(x / 230 + 3.0, z / 230, 4) - 0.5) * 80 * smoothstep(70, 520, ax);
    // スタートの背後の山頂
    const back = smoothstep(40, 620, -s);
    h += back * (90 + 260 * ridged(x / 520 + 8.0, z / 520)) * Math.exp(-Math.pow(x / 1300, 2));
    // 谷の向こうと左右の遠い山脈
    const far = Math.max(smoothstep(course.sMax + 500, course.sMax + 3400, s), smoothstep(1900, 4600, ax));
    if (far > 0) h += far * (260 + 1500 * Math.pow(ridged(x / 2500 + 9.1, z / 2500 - 3.3, 6), 1.35));
    // コース周りの細かい雪面の下には潜らせる
    if (sink) {
      const inS = smoothstep(S0 - 60, S0, s) * (1 - smoothstep(S1, S1 + 60, s));
      h -= 14 * inS * (1 - smoothstep(STRIP_HALF - 50, STRIP_HALF - 4, ax));
    }
    return h;
  }

  {
    const NX = LOW ? 150 : 230, NZ = LOW ? 170 : 270;
    const zc = -course.sMax * 0.55, XH = 7600, ZH = 9500;
    const warp = (u) => 0.22 * u + 0.78 * u * u * u;
    const pos = new Float32Array(NX * NZ * 3);
    for (let j = 0; j < NZ; j++) {
      const z = zc + ZH * warp((j / (NZ - 1)) * 2 - 1);
      for (let i = 0; i < NX; i++) {
        const x = XH * warp((i / (NX - 1)) * 2 - 1);
        const k = (j * NX + i) * 3;
        pos[k] = x; pos[k + 1] = macroH(x, z); pos[k + 2] = z;
      }
    }
    const idx = new Uint32Array((NX - 1) * (NZ - 1) * 6);
    let q = 0;
    for (let j = 0; j < NZ - 1; j++) for (let i = 0; i < NX - 1; i++) {
      const a = j * NX + i, b = a + 1, c = a + NX, d = c + 1;
      idx[q++] = a; idx[q++] = c; idx[q++] = b; idx[q++] = b; idx[q++] = c; idx[q++] = d;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeVertexNormals();
    const nor = geo.attributes.normal.array;
    const col = new Float32Array(NX * NZ * 3);
    for (let v = 0; v < NX * NZ; v++) {
      const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2], ny = nor[v * 3 + 1];
      const s = -z, ax = Math.abs(x - course.cx(clamp(s, course.sMin, course.sMax)));
      const n1 = fbm2(x / 180 + 5.0, z / 180 + 2.0, 3), n2 = noise2(x / 37, z / 37);
      // 岩: 急な面ほど出る
      let rock = smoothstep(0.86, 0.66, ny) * (0.55 + 0.9 * n1);
      rock = clamp(rock, 0, 1);
      // 森: 低いところ・ゆるい斜面
      const tree = y < 40 - n1 * 160 ? 1 : 0;
      let forest = tree * smoothstep(0.42, 0.56, fbm2(x / 300 + 1.0, z / 300 + 9.0, 3)) * smoothstep(0.78, 0.9, ny);
      forest *= smoothstep(STRIP_HALF - 70, STRIP_HALF + 30, ax) + (s < S0 || s > S1 ? 1 : 0);
      forest = clamp(forest, 0, 1) * (0.7 + 0.3 * n2);
      let r = 0.92, g = 0.95, b = 1.0;
      const rr = 0.30 + 0.14 * n2, rg = 0.31 + 0.12 * n2, rb = 0.37 + 0.10 * n2;
      r = lerp(r, rr, rock * 0.9); g = lerp(g, rg, rock * 0.9); b = lerp(b, rb, rock * 0.9);
      r = lerp(r, 0.045, forest * 0.92); g = lerp(g, 0.115, forest * 0.92); b = lerp(b, 0.10, forest * 0.92);
      // 谷底の凍った湖
      const lake = (1 - smoothstep(yValley - 2, yValley + 9, y)) * smoothstep(course.sMax + 150, course.sMax + 500, s) * (1 - smoothstep(900, 1500, ax));
      r = lerp(r, 0.66, lake * 0.8); g = lerp(g, 0.82, lake * 0.8); b = lerp(b, 0.93, lake * 0.8);
      col[v * 3] = r; col[v * 3 + 1] = g; col[v * 3 + 2] = b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    scene.add(mesh);
  }

  // ---------------------------------------------------------------- コース周りの雪面（細かいメッシュ）
  /** 見た目の雪面の高さ。コース近くは course.height、外側は遠景の地形になめらかにつなぐ。 */
  function groundH(x, s) {
    const ax = Math.abs(x - course.cx(s));
    const w = Math.max(smoothstep(95, STRIP_HALF - 4, ax), smoothstep(S0 + 50, S0, s), smoothstep(S1 - 50, S1, s));
    if (w <= 0) return course.height(x, s);
    const m = macroH(x, -s, false);
    return w >= 1 ? m : lerp(course.height(x, s), m, w);
  }

  // 木の配置を先に決める（影の焼き込みに使う）
  const trees = [];
  {
    const cell = LOW ? 11 : 8;
    for (let s = S0 + 4; s < S1 - 4; s += cell) {
      const c = course.cx(s);
      for (let dx = -STRIP_HALF + 6; dx < STRIP_HALF - 6; dx += cell) {
        const jx = dx + (rng() - 0.5) * cell * 0.9, js = s + (rng() - 0.5) * cell * 0.9;
        const ax = Math.abs(jx);
        if (ax < WALL + 4.5) continue;
        // ゴール前は観客のために空ける。スタートの周りも少し開ける
        if (js > course.finish - 30 && js < course.finish + 75 && ax < 46) continue;
        if (js < 30 && js > -40 && ax < 40) continue;
        const clump = fbm2(jx / 70 + 11.0, js / 70 + 3.0, 3);
        const edge = 1 - smoothstep(WALL + 4, WALL + 40, ax);
        let p = smoothstep(0.36, 0.60, clump) * 0.85 + edge * 0.22;
        p *= 1 - 0.45 * smoothstep(110, STRIP_HALF, ax);
        if (js < 60) p *= 0.35 + 0.65 * smoothstep(-150, 60, js);   // 山頂近くはまばら
        if (rng() > p) continue;
        const x = c + jx;
        const hgt = (6.5 + rng() * 8.5) * (js < 80 ? 0.75 : 1);
        trees.push({ x, s: js, y: groundH(x, js), h: hgt, r: hgt * (0.19 + rng() * 0.05), rot: rng() * 6.283, tint: rng(), far: ax > 95 });
      }
    }
  }

  // 太陽の影の焼き込み（木の長い影）。雪面のシェーダーが直射光に掛ける。
  const BAKE = { x0: -STRIP_HALF - 30, x1: STRIP_HALF + 30, s0: S0, s1: S1, w: LOW ? 512 : 1024, h: LOW ? 2048 : 4096 };
  const bakeCanvas = makeCanvas(BAKE.w, BAKE.h);
  const shadowDir = new THREE.Vector2(-SUN_DIR.x, SUN_DIR.z).normalize();        // (x, s) 平面での影の向き
  const shadowLen = Math.hypot(SUN_DIR.x, SUN_DIR.z) / SUN_DIR.y;                // 高さ 1 m あたりの影の長さ
  {
    // 影の形はぼかさずに下書きへまとめて描き、最後に 1 回だけぼかして写す。
    // （木 1 本ごとに ctx.filter のぼかしを掛けると、ぼかしが数千回走って起動が極端に遅くなる）
    const ctx = bakeCanvas.getContext('2d');
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, BAKE.w, BAKE.h);
    const px = (x) => ((x - BAKE.x0) / (BAKE.x1 - BAKE.x0)) * BAKE.w;
    const py = (s) => ((s - BAKE.s0) / (BAKE.s1 - BAKE.s0)) * BAKE.h;
    const sx = BAKE.w / (BAKE.x1 - BAKE.x0), sy = BAKE.h / (BAKE.s1 - BAKE.s0);
    const raw = makeCanvas(BAKE.w, BAKE.h), rc = raw.getContext('2d');
    rc.fillStyle = '#fff'; rc.globalAlpha = 0.9;
    for (const t of trees) {
      // 円錐の影 = 根元が太く先が細い三角形。斜面が太陽に向いているぶん少し短くする
      const L = t.h * shadowLen * 0.82;
      const bx = px(t.x), by = py(t.s);
      const tx = bx + shadowDir.x * L * sx, ty = by + shadowDir.y * L * sy;
      const nx = -shadowDir.y * t.r * sx, ny = shadowDir.x * t.r * sy;
      rc.beginPath(); rc.moveTo(bx + nx, by + ny); rc.lineTo(tx, ty); rc.lineTo(bx - nx, by - ny); rc.closePath(); rc.fill();
      rc.beginPath(); rc.ellipse(bx, by, t.r * sx * 0.9, t.r * sy * 0.9, 0, 0, 6.283); rc.fill();
    }
    ctx.filter = `blur(${(0.9 * sx).toFixed(2)}px)`;
    ctx.drawImage(raw, 0, 0);
    ctx.filter = 'none';
  }
  const bakeTex = new THREE.CanvasTexture(bakeCanvas);
  bakeTex.colorSpace = THREE.NoColorSpace;
  bakeTex.anisotropy = Math.min(4, maxAniso);
  /** 追加の影（ゲート・看板など）を焼き込む。x, s はワールドの位置、w は幅、hgt は高さ。 */
  let boxRaw = null;
  function bakeBoxShadow(x, s, w, hgt, alpha = 0.75) {
    if (!boxRaw) boxRaw = makeCanvas(BAKE.w, BAKE.h);
    const ctx = boxRaw.getContext('2d');
    const sx = BAKE.w / (BAKE.x1 - BAKE.x0), sy = BAKE.h / (BAKE.s1 - BAKE.s0);
    const bx = ((x - BAKE.x0) / (BAKE.x1 - BAKE.x0)) * BAKE.w, by = ((s - BAKE.s0) / (BAKE.s1 - BAKE.s0)) * BAKE.h;
    const L = hgt * shadowLen * 0.82;
    const ox = shadowDir.x * L * sx, oy = shadowDir.y * L * sy, hw = (w / 2) * sx;
    ctx.fillStyle = '#fff'; ctx.globalAlpha = alpha;
    ctx.beginPath(); ctx.moveTo(bx - hw, by); ctx.lineTo(bx + hw, by); ctx.lineTo(bx + hw + ox, by + oy); ctx.lineTo(bx - hw + ox, by + oy); ctx.closePath(); ctx.fill();
  }
  /** 下書きにためた追加の影を、1 回のぼかしでまとめて焼き込む（コースを組み終えたあとに呼ぶ）。 */
  function flushBoxShadows() {
    if (!boxRaw) return;
    const ctx = bakeCanvas.getContext('2d');
    ctx.filter = `blur(${(0.45 * (BAKE.w / (BAKE.x1 - BAKE.x0))).toFixed(2)}px)`;
    ctx.drawImage(boxRaw, 0, 0);
    ctx.filter = 'none';
    boxRaw = null;
    bakeTex.needsUpdate = true;
  }

  // コーデュロイ（圧雪車の細い溝）の法線マップ
  function corduroyNormal() {
    const N = 256, c = makeCanvas(N, N), ctx = c.getContext('2d');
    const img = ctx.createImageData(N, N), d = img.data;
    const hgt = new Float32Array(N * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const u = x / N, v = y / N;
      let h = Math.sin(u * Math.PI * 2 * 24) * 0.5;
      h += (noise2(u * 40, v * 40) - 0.5) * 0.5 + (noise2(u * 9 + 3, v * 9) - 0.5) * 0.6;
      hgt[y * N + x] = h;
    }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const hx = hgt[y * N + ((x + 1) % N)] - hgt[y * N + ((x + N - 1) % N)];
      const hy = hgt[((y + 1) % N) * N + x] - hgt[((y + N - 1) % N) * N + x];
      const nx = -hx * 1.5, ny = -hy * 1.5, nz = 1, l = Math.hypot(nx, ny, nz), i = (y * N + x) * 4;
      d[i] = (nx / l * 0.5 + 0.5) * 255; d[i + 1] = (ny / l * 0.5 + 0.5) * 255; d[i + 2] = (nz / l * 0.5 + 0.5) * 255; d[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    const t = tex(c, { srgb: false, repeat: true });
    return t;
  }

  const snowUniforms = {
    uBake: { value: bakeTex },
    uBakeRect: { value: new THREE.Vector4(BAKE.x0, BAKE.s0, 1 / (BAKE.x1 - BAKE.x0), 1 / (BAKE.s1 - BAKE.s0)) },
    uSunW: { value: SUN_DIR.clone() },
    uTime: { value: 0 },
  };
  const snowMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, roughness: 0.9, metalness: 0, vertexColors: true,
    normalMap: corduroyNormal(), normalScale: new THREE.Vector2(0.55, 0.55),
  });
  snowMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, snowUniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aDx;\nvarying float vDx;\nvarying vec3 vWPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDx = aDx;\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', /* glsl */`#include <common>
        varying float vDx; varying vec3 vWPos;
        uniform sampler2D uBake; uniform vec4 uBakeRect; uniform vec3 uSunW; uniform float uTime;
        float sunVis; float pisteK;
        float shash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float snoise(vec2 x) {
          vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(shash(i), shash(i + vec2(1, 0)), f.x), mix(shash(i + vec2(0, 1)), shash(i + vec2(1, 1)), f.x), f.y);
        }`)
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
        pisteK = 1.0 - smoothstep(${(PISTE_HALF - 1).toFixed(1)}, ${(PISTE_HALF + 2.5).toFixed(1)}, abs(vDx));
        {
          vec2 buv = vec2((vWPos.x - uBakeRect.x) * uBakeRect.z, (-vWPos.z - uBakeRect.y) * uBakeRect.w);
          float bk = texture2D(uBake, buv).r;
          // ゆっくり流れる雲の影
          float cloud = smoothstep(0.5, 0.78, snoise(vWPos.xz * 0.0021 + vec2(uTime * 0.012, 0.0)) * 0.6 + snoise(vWPos.xz * 0.0057 - vec2(0.0, uTime * 0.009)) * 0.4);
          sunVis = (1.0 - bk * 0.93) * (1.0 - cloud * 0.16);
          // 圧雪車の往復でできる帯（明暗が交互）
          float band = (step(0.5, fract(vDx / 7.2 + 0.25)) - 0.5) * 0.055 * pisteK;
          diffuseColor.rgb *= 1.0 + band;
        }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(0.95, 0.60, pisteK);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(mix(nonPerturbedNormal, normal, mix(0.18, 1.0, pisteK)));')
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace(
        'getDirectionalLightInfo( directionalLight, directLight );',
        'getDirectionalLightInfo( directionalLight, directLight );\n\t\tdirectLight.color *= sunVis;'))
      .replace('#include <emissivemap_fragment>', /* glsl */`#include <emissivemap_fragment>
        {
          // 雪の結晶のきらめき（見る角度で瞬く）
          vec3 Vw = normalize(cameraPosition - vWPos);
          float dist = length(cameraPosition - vWPos);
          vec2 cell = floor(vWPos.xz * 26.0);
          float r = shash(cell);
          vec3 rn = normalize(vec3(shash(cell + 1.3) - 0.5, 0.55, shash(cell + 7.1) - 0.5));
          float sp = pow(max(dot(reflect(-uSunW, rn), Vw), 0.0), 60.0) * step(0.80, r);
          totalEmissiveRadiance += vec3(1.0, 0.96, 0.88) * sp * 7.0 * (1.0 - smoothstep(6.0, 38.0, dist)) * sunVis;
        }`);
  };

  let stripMesh;
  {
    const offs = [0];
    for (let x = 0; x < STRIP_HALF;) {
      const step = LOW ? (x < 24 ? 1.5 : x < 44 ? 4 : x < 100 ? 9 : 16) : (x < 26 ? 1.0 : x < 42 ? 2 : x < 82 ? 4 : x < 138 ? 7 : 12);
      x = Math.min(STRIP_HALF, x + step); offs.push(x);
    }
    const cols = [...offs.slice(1).reverse().map((v) => -v), ...offs];
    const rows = [];
    for (let s = S0; s < S1;) {
      rows.push(s);
      let step = LOW ? 3.5 : 2.5;
      for (const k of course.kickers) if (s > k.s0 - 6 && s < k.tableEnd + 6) step = s > k.lip - 2.5 && s < k.lip + 2 ? 0.3 : (LOW ? 1.0 : 0.6);
      s += step;
    }
    rows.push(S1);
    const NX = cols.length, NZ = rows.length;
    const pos = new Float32Array(NX * NZ * 3), nor = new Float32Array(NX * NZ * 3), uv = new Float32Array(NX * NZ * 2);
    const col = new Float32Array(NX * NZ * 3), adx = new Float32Array(NX * NZ);
    for (let j = 0; j < NZ; j++) {
      const s = rows[j], c = course.cx(s);
      for (let i = 0; i < NX; i++) {
        const x = c + cols[i], v = j * NX + i;
        const h = groundH(x, s);
        pos[v * 3] = x; pos[v * 3 + 1] = h; pos[v * 3 + 2] = -s;
        const e = 0.5;
        const hx = (groundH(x + e, s) - groundH(x - e, s)) / (2 * e), hs = (groundH(x, s + e) - groundH(x, s - e)) / (2 * e);
        const l = Math.hypot(hx, 1, hs);
        nor[v * 3] = -hx / l; nor[v * 3 + 1] = 1 / l; nor[v * 3 + 2] = hs / l;
        uv[v * 2] = cols[i] / 2.2; uv[v * 2 + 1] = s / 2.2;
        adx[v] = cols[i];
        const n = 0.965 + 0.05 * noise2(x / 14 + 9.0, s / 14);
        const piste = 1 - smoothstep(PISTE_HALF - 1, PISTE_HALF + 2.5, Math.abs(cols[i]));
        col[v * 3] = n * lerp(1.0, 0.955, piste); col[v * 3 + 1] = n * lerp(1.0, 0.965, piste); col[v * 3 + 2] = n * lerp(1.0, 0.985, piste);
      }
    }
    const idx = new Uint32Array((NX - 1) * (NZ - 1) * 6);
    let q = 0;
    for (let j = 0; j < NZ - 1; j++) for (let i = 0; i < NX - 1; i++) {
      const a = j * NX + i, b = a + 1, c = a + NX, d = c + 1;
      idx[q++] = a; idx[q++] = b; idx[q++] = c; idx[q++] = b; idx[q++] = d; idx[q++] = c;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aDx', new THREE.BufferAttribute(adx, 1));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    stripMesh = new THREE.Mesh(geo, snowMat);
    stripMesh.receiveShadow = true;
    stripMesh.frustumCulled = false;
    scene.add(stripMesh);
  }

  // ---------------------------------------------------------------- 木（雪をかぶった針葉樹）
  {
    function treeGeo(tiers, seg) {
      const parts = [];
      const paint = (g, r, gg, b, shade = 0) => {
        const n = g.attributes.position.count, c = new Float32Array(n * 3), p = g.attributes.position.array;
        for (let i = 0; i < n; i++) { const k = 1 - shade * (0.5 - p[i * 3 + 1]); c[i * 3] = r * k; c[i * 3 + 1] = gg * k; c[i * 3 + 2] = b * k; }
        g.setAttribute('color', new THREE.BufferAttribute(c, 3));
        return g;
      };
      const trunk = new THREE.CylinderGeometry(0.035, 0.05, 0.22, 5, 1, true).translate(0, 0.11, 0);
      parts.push(paint(trunk, 0.16, 0.10, 0.07));
      for (let i = 0; i < tiers; i++) {
        const f = i / (tiers - 1 || 1);
        const y0 = lerp(0.14, 0.66, f), hh = lerp(0.46, 0.34, f), rr = lerp(1.0, 0.36, f);
        // 緑の枝（下にのぞく）と、その上に積もった雪
        const green = new THREE.ConeGeometry(rr, hh, seg, 1, true).translate(0, y0 + hh / 2, 0);
        parts.push(paint(green, 0.035, 0.105, 0.075));
        const snow = new THREE.ConeGeometry(rr * 0.86, hh * 0.86, seg, 1, true).translate(0, y0 + hh * 0.2 + hh * 0.43, 0);
        snow.rotateY(0.4);
        parts.push(paint(snow, 0.95, 0.97, 1.0));
      }
      const g = mergeGeometries(parts.map((p) => p.toNonIndexed()));
      g.computeVertexNormals();
      return g;
    }
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, side: THREE.DoubleSide });
    const geoNear = treeGeo(LOW ? 3 : 4, LOW ? 6 : 8), geoFar = treeGeo(3, 5);
    const CH = 260;
    const buckets = new Map();
    for (const t of trees) {
      const key = `${t.far ? 'f' : 'n'}${Math.floor(t.s / CH)}`;
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(t);
    }
    const dummy = new THREE.Object3D(), c = new THREE.Color();
    for (const [key, list] of buckets) {
      const im = new THREE.InstancedMesh(key[0] === 'f' ? geoFar : geoNear, mat, list.length);
      list.forEach((t, i) => {
        dummy.position.set(t.x, t.y - 0.3, -t.s);
        dummy.rotation.set(0, t.rot, 0);
        dummy.scale.set(t.r, t.h, t.r);
        dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);
        const k = 0.8 + t.tint * 0.4;
        im.setColorAt(i, c.setRGB(k, k * (0.96 + t.tint * 0.08), k));
      });
      im.instanceMatrix.needsUpdate = true;
      im.computeBoundingSphere();
      scene.add(im);
    }
  }

  // ---------------------------------------------------------------- 雪面に沿わせる帯（ライン・模様）
  /** s0..s1、中心 xc(s)、幅 w の帯を雪面に貼る。uv.x = 横、uv.y = 進行方向。 */
  function drape(s0, s1, xc, w, { ns = 0, nx = 8, lift = 0.05 } = {}) {
    const NS = ns || Math.max(2, Math.ceil((s1 - s0) / 0.8)), NXX = nx;
    const pos = [], uv = [], idx = [];
    for (let j = 0; j <= NS; j++) {
      const s = lerp(s0, s1, j / NS), c = typeof xc === 'function' ? xc(s) : xc;
      for (let i = 0; i <= NXX; i++) {
        const x = c + (i / NXX - 0.5) * w;
        pos.push(x, course.height(x, s) + lift, -s);
        uv.push(i / NXX, j / NS);
      }
    }
    for (let j = 0; j < NS; j++) for (let i = 0; i < NXX; i++) {
      const a = j * (NXX + 1) + i, b = a + 1, c = a + NXX + 1, d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }
  const decalMat = (opts) => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, toneMapped: true, ...opts });

  // ---------------------------------------------------------------- ゲート（旗門）
  // 旗は遠くからでも「どこを通るか」が読める大きさにしてある（2026-12 実機レビュー: フラッグの位置が少しわかりにくい）。
  //   パネル 1.0 × 0.72 m → 1.4 × 1.0 m（面積は約 2 倍）、ポール 2.3 → 2.6 m。白いふちで、木の影や遠景の前でも形が出る。
  //   内側のポールの位置（通過判定の端 half のすぐ外）は変えていない。大きくしたぶんは外側へ広がる。
  //   「次に通るゲート」だけ、旗が少し明るくなり、中心の真上に小さな目印（▼）が浮く（下の nextMark）。
  const GATE_COLORS = { red: new THREE.Color(0xff2a4d), blue: new THREE.Color(0x1f7bff) };
  const GATE_CSS = { red: '#ff2a4d', blue: '#1f7bff' };
  const PANEL_W = 1.4, PANEL_H = 1.0, POLE_H = 2.6;
  const gates = [];
  const nextMark = { group: new THREE.Group(), mats: {}, gate: null, k: 0 };
  {
    const poleGeo = new THREE.CylinderGeometry(0.045, 0.045, POLE_H, 6).translate(0, POLE_H / 2, 0);
    const panelGeo = new THREE.PlaneGeometry(PANEL_W, PANEL_H, 6, 1).translate(0, POLE_H - 0.04 - PANEL_H / 2, 0);
    function panelTexture(color, dir) {
      const c = makeCanvas(256, 184), ctx = c.getContext('2d');
      ctx.fillStyle = color; ctx.fillRect(0, 0, 256, 184);
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      // 通る向きを示す矢印（ゲートの内側を指す）
      // ORPHE のロゴが入るときは、矢印を少し上に寄せて下に余白を作る（実際の旗門のスポンサー表示と同じ位置）
      const k = hasBrand ? 0.86 : 1;
      ctx.save(); ctx.translate(128, hasBrand ? 78 : 92); ctx.scale(dir * k, k);
      ctx.beginPath(); ctx.moveTo(-58, -50); ctx.lineTo(-10, -50); ctx.lineTo(40, 0); ctx.lineTo(-10, 50); ctx.lineTo(-58, 50); ctx.lineTo(-8, 0); ctx.closePath(); ctx.fill();
      ctx.restore();
      if (hasBrand) drawLogo(ctx, { part: 'full', color: '#ffffff', cx: 128, cy: 151, h: 22, alpha: 0.95 });
      // 白いふち（外側に細い濃い線）: 雪の前では色の面が、木の影や遠景の前では白いふちが見える
      ctx.lineWidth = 9; ctx.strokeStyle = 'rgba(255,255,255,0.96)'; ctx.strokeRect(7.5, 7.5, 241, 169);
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(6,18,44,0.55)'; ctx.strokeRect(1.5, 1.5, 253, 181);
      return tex(c);
    }
    /** 次のゲートの目印: 下向きの山形（▼）。ゲートの色で塗り、白いふちを付ける。 */
    function markTexture(color) {
      const c = makeCanvas(160, 128), ctx = c.getContext('2d');
      ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(22, 26); ctx.lineTo(80, 100); ctx.lineTo(138, 26); ctx.lineTo(104, 26); ctx.lineTo(80, 58); ctx.lineTo(56, 26); ctx.closePath();
      ctx.lineWidth = 22; ctx.strokeStyle = 'rgba(6,18,44,0.5)'; ctx.stroke();       // 雪の前でも形が出るよう、いちばん外に細い濃い線
      ctx.lineWidth = 16; ctx.strokeStyle = 'rgba(255,255,255,0.96)'; ctx.stroke();
      ctx.fillStyle = color; ctx.fill();
      return tex(c);
    }
    const texes = {};
    for (const name of ['red', 'blue']) for (const dir of [1, -1]) texes[name + dir] = panelTexture(name === 'red' ? '#ff2a4d' : '#1f7bff', dir);
    const lineTexC = makeCanvas(64, 16);
    {
      const ctx = lineTexC.getContext('2d');
      const g = ctx.createLinearGradient(0, 0, 0, 16);
      g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 16);
    }
    const lineTex = tex(lineTexC);
    for (const g of course.gates) {
      const group = new THREE.Group();
      const col = GATE_COLORS[g.color];
      const poleMat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.5, emissive: col, emissiveIntensity: 0.25 });
      const sides = [];
      for (const side of [-1, 1]) {
        const mx = g.x + side * (g.half + 0.05 + PANEL_W / 2);     // 内側のポールは half + 0.05 m（通れる幅のすぐ外）
        const marker = new THREE.Group();
        marker.position.set(mx, course.height(mx, g.s), -g.s);
        for (const px of [-PANEL_W / 2, PANEL_W / 2]) { const p = new THREE.Mesh(poleGeo, poleMat); p.position.x = px; p.castShadow = true; marker.add(p); }
        const pm = new THREE.MeshStandardMaterial({ map: texes[g.color + (-side)], roughness: 0.7, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: texes[g.color + (-side)], emissiveIntensity: 0.35 });
        const panel = new THREE.Mesh(panelGeo, pm);
        panel.castShadow = true;
        marker.add(panel);
        group.add(marker);
        sides.push({ marker, panel, mat: pm, kick: 0, vel: 0 });
        bakeBoxShadow(mx, g.s, PANEL_W, POLE_H - 0.1, 0.7);
      }
      // 雪面の通過ライン（通れる幅 = half × 2 を、ゲートの色の帯で示す）
      const line = new THREE.Mesh(drape(g.s - 0.9, g.s + 0.9, g.x, g.half * 2, { ns: 3, nx: 10, lift: 0.06 }),
        decalMat({ map: lineTex, color: col, opacity: 0.85 }));
      group.add(line);
      scene.add(group);
      gates.push({ def: g, group, sides, line, state: 'idle', flash: 0, next: 0 });
    }
    // 次のゲートの目印（全ゲートで 1 つを使い回す）。色ごとの板を重ねて持ち、いまのゲートの色だけ見せる
    const markGeo = new THREE.PlaneGeometry(1.5, 1.2);
    for (const name of ['red', 'blue']) {
      const m = new THREE.MeshBasicMaterial({ map: markTexture(GATE_CSS[name]), transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: 0 });
      const mesh = new THREE.Mesh(markGeo, m);
      mesh.visible = false; mesh.renderOrder = 3;
      nextMark.group.add(mesh); nextMark.mats[name] = { mesh, mat: m };
    }
    nextMark.group.visible = false;
    scene.add(nextMark.group);
  }
  function gateResult(index, passed, side = 0) {
    const g = gates[index]; if (!g) return;
    g.state = passed ? 'pass' : 'miss'; g.flash = 1;
    for (const sd of g.sides) sd.vel += passed ? 7 : 1.5;
    if (passed) g.line.material.color.set(0xb6ff3c); else { g.line.material.color.set(0x8090a8); g.line.material.opacity = 0.35; }
  }
  function resetGates() {
    for (const g of gates) {
      g.state = 'idle'; g.flash = 0; g.next = 0;
      g.line.material.color.copy(GATE_COLORS[g.def.color]); g.line.material.opacity = 0.85;
      for (const sd of g.sides) { sd.kick = 0; sd.vel = 0; sd.marker.rotation.x = 0; sd.marker.scale.setScalar(1); sd.mat.emissiveIntensity = 0.35; }
    }
    nextMark.gate = null; nextMark.k = 0; nextMark.group.visible = false;
  }
  animated.push((t, dt, riderS) => {
    // 次に通るゲート = まだ結果の出ていない最初のゲート（sim.js が通過／ミスを決めた順に進む）
    const next = gates.find((g) => g.state === 'idle') || null;
    const pulse = 0.5 + 0.5 * Math.sin(t * 5.2);
    for (const g of gates) {
      const isNext = g === next;
      if (Math.abs(g.def.s - riderS) > 260 && g.flash <= 0 && !isNext && g.next <= 0) continue;
      g.flash = Math.max(0, g.flash - dt * 1.6);
      g.next += ((isNext ? 1 : 0) - g.next) * Math.min(1, dt * 5);
      if (!isNext && g.next < 0.01) g.next = 0;
      for (let i = 0; i < 2; i++) {
        const sd = g.sides[i];
        // ばね: 通過の風圧でしなる + 風でわずかにゆれる
        sd.vel += (-sd.kick * 60 - sd.vel * 5) * dt; sd.kick += sd.vel * dt;
        sd.marker.rotation.x = -sd.kick * 0.25 + Math.sin(t * 2.3 + g.def.index + i) * 0.015;
        // 次のゲートの旗は少し明るく、わずかに大きく（ゆっくり脈を打つ）
        sd.mat.emissiveIntensity = 0.35 + g.next * (0.3 + 0.25 * pulse) + g.flash * (g.state === 'pass' ? 2.2 : 0);
        sd.marker.scale.setScalar(1 + g.next * 0.12);
      }
      if (g.state === 'idle') g.line.material.opacity = 0.85 + g.next * 0.15 * pulse;
    }
    // 目印（▼）: 次のゲートの中心の真上。遠いうちは出さず、近づくと現れる。くぐる直前に消える
    const nm = nextMark;
    if (next !== nm.gate) { nm.gate = next; nm.k = 0; }
    if (!next) { nm.group.visible = false; return; }
    const d = next.def.s - riderS;
    nm.k = Math.min(1, nm.k + dt * 3.5);
    const alpha = nm.k * (1 - smoothstep(120, 190, d)) * smoothstep(4, 14, d) * (0.86 + 0.12 * pulse);
    nm.group.visible = alpha > 0.01;
    if (!nm.group.visible) return;
    const gd = next.def;
    // 45 m より遠いあいだは、遠いほど大きくして見かけの大きさを保つ（105 m で 2.3 倍 = 幅 約 3.5 m）。近くでは幅 1.5 m のまま
    const size = lerp(0.75, 1, nm.k) * lerp(1, 2.3, clamp((d - 45) / 60, 0, 1));
    nm.group.position.set(gd.x, course.height(gd.x, gd.s) + POLE_H * 1.12 + 0.45 + 0.6 * size + Math.sin(t * 2.6) * 0.12, -gd.s);
    nm.group.scale.setScalar(size);
    for (const name of ['red', 'blue']) { const m = nm.mats[name]; m.mesh.visible = name === gd.color; m.mat.opacity = alpha; }
  });

  // ---------------------------------------------------------------- キッカーの飾り
  const kickerFx = [];
  {
    const chevC = makeCanvas(256, 256);
    {
      const ctx = chevC.getContext('2d');
      ctx.clearRect(0, 0, 256, 256);
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 26; ctx.lineJoin = 'miter';
      for (let i = 0; i < 2; i++) { const y = 70 + i * 128; ctx.beginPath(); ctx.moveTo(40, y + 50); ctx.lineTo(128, y - 30); ctx.lineTo(216, y + 50); ctx.stroke(); }
    }
    const chevTex = tex(chevC, { repeat: true });
    const flagGeo = new THREE.PlaneGeometry(0.75, 2.6, 4, 10).translate(0.42, 2.9, 0);
    // 旗（のぼり）には ORPHE のロゴを縦に入れる。地の色はこれまでと同じ（XL だけピンク）
    const flagTex = (bg) => {
      const c = makeCanvas(128, 444), ctx = c.getContext('2d');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, 128, 444);
      drawLogo(ctx, { part: 'full', color: '#ffffff', cx: 64, cy: 222, h: 50, rot: -Math.PI / 2 });
      return tex(c);
    };
    const flagTexes = hasBrand ? { XL: flagTex('#ff3d6e'), other: flagTex('#22c8ff') } : null;
    // BIG AIR の着地バーンに、青い染料で描いたループのマーク（大きな大会の着地に描かれるロゴのように）
    let landingMarkTex = null;
    if (hasBrand) {
      const c = makeCanvas(512, 288), ctx = c.getContext('2d');
      drawLogo(ctx, { part: 'mark', color: '#ffffff', cx: 256, cy: 144, h: 252 });
      landingMarkTex = tex(c);
    }
    const mastGeo = new THREE.CylinderGeometry(0.03, 0.04, 4.4, 6).translate(0, 2.2, 0);
    const mastMat = new THREE.MeshStandardMaterial({ color: 0xdfe6f2, roughness: 0.4, metalness: 0.5 });
    for (const k of course.kickers) {
      // リップの青いライン（実際のパークと同じく、踏み切り位置を色で示す）
      const lip = new THREE.Mesh(drape(k.lip - 0.75, k.lip - 0.05, k.x, k.halfW * 2 - 0.4, { ns: 2, nx: 12, lift: 0.045 }),
        decalMat({ color: 0x1470ff, opacity: 0.9 }));
      scene.add(lip);
      // ランプの矢印（踏み切りゾーン）。ホップを受け付けると色が変わる
      const zoneMat = decalMat({ map: chevTex.clone(), color: 0x22c8ff, opacity: 0.6 });
      zoneMat.map.repeat.set(1, k.ramp / 5); zoneMat.map.needsUpdate = true;
      const zone = new THREE.Mesh(drape(k.s0 - 6, k.lip - 0.9, k.x, 4.4, { nx: 6, lift: 0.05 }), zoneMat);
      scene.add(zone);
      // 両脇の旗
      const flags = [];
      for (const side of [-1, 1]) {
        const fx = k.x + side * (k.halfW + 1.9), fs = k.lip - 1.0;
        const g = new THREE.Group();
        g.position.set(fx, course.height(fx, fs), -fs);
        g.add(new THREE.Mesh(mastGeo, mastMat));
        const ft = flagTexes ? flagTexes[k.size === 'XL' ? 'XL' : 'other'] : null;
        const fm = ft
          ? new THREE.MeshStandardMaterial({ map: ft, roughness: 0.7, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: ft, emissiveIntensity: 0.25 })
          : new THREE.MeshStandardMaterial({ color: k.size === 'XL' ? 0xff3d6e : 0x22c8ff, roughness: 0.7, side: THREE.DoubleSide, emissive: k.size === 'XL' ? 0xff3d6e : 0x22c8ff, emissiveIntensity: 0.25 });
        const flag = new THREE.Mesh(flagGeo.clone(), fm);
        flag.castShadow = true;
        g.add(flag);
        scene.add(g);
        flags.push(flag);
        bakeBoxShadow(fx, fs, 0.8, 4.2, 0.6);
      }
      if (k.size === 'XL' && landingMarkTex) {
        const m0 = k.tableEnd + 19, m1 = m0 + 16;   // 着地バーンの下半分（空中から降りてくるときに正面に見える）
        scene.add(new THREE.Mesh(drape(m0, m1, k.x, 11, { nx: 10, lift: 0.05 }), decalMat({ map: landingMarkTex, color: 0x1a66ff, opacity: 0.5 })));
      }
      kickerFx.push({ k, zone, zoneMat, flags, armed: 0 });
    }
  }
  animated.push((t, dt, riderS) => {
    for (const f of kickerFx) {
      if (Math.abs(f.k.lip - riderS) > 300) continue;
      f.armed = Math.max(0, f.armed - dt * 1.2);
      f.zoneMat.map.offset.y = -t * 1.6;
      f.zoneMat.color.setRGB(lerp(0.13, 0.71, f.armed), lerp(0.78, 1.0, f.armed), lerp(1.0, 0.24, f.armed));
      f.zoneMat.opacity = 0.55 + f.armed * 0.4;
      for (let n = 0; n < f.flags.length; n++) {
        const p = f.flags[n].geometry.attributes.position, a = p.array;
        for (let i = 0; i < p.count; i++) {
          const x = a[i * 3], y = a[i * 3 + 1];
          a[i * 3 + 2] = Math.sin(t * 6.0 + y * 2.2 + n) * 0.10 * (x / 0.8);
        }
        p.needsUpdate = true;
      }
    }
  });
  function kickerArmed(index) { const f = kickerFx[index]; if (f) f.armed = 1; }

  // ---------------------------------------------------------------- 看板（コース脇）
  {
    // 5 枚に 2 枚は ORPHE のロゴ（紺地に白 / 白地に黒）。残りは大会名など。ロゴの板は文字を足さず、ロゴだけを静かに置く
    const texts = [['ORPHE', '#0b1b3a', '#ffffff'], ['SUPER VIRTUAL SNOWBOARD', '#22c8ff', '#06202e'], ['MOVE TO PLAY', '#ff3d6e', '#ffffff'], ['BLUEBIRD RUN', '#ffd34d', '#1a1405'], ['ORPHE', '#ffffff', '#0a0a0a']];
    const mats = texts.map(([txt, bg, fg]) => {
      const c = makeCanvas(1024, 160), ctx = c.getContext('2d');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, 1024, 160);
      if (txt === 'ORPHE' && hasBrand) drawLogo(ctx, { part: 'full', color: fg, cx: 512, cy: 77, h: 78 });
      else { ctx.fillStyle = fg; ctx.font = `120px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(txt, 512, 88, 960); }
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(0, 150, 1024, 10);
      const t = tex(c);
      return new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.22, side: THREE.DoubleSide });
    });
    const boardGeo = new THREE.PlaneGeometry(7.0, 1.1).translate(0, 0.85, 0);
    const legGeo = new THREE.BoxGeometry(0.06, 1.3, 0.06).translate(0, 0.45, 0);
    const legMat = new THREE.MeshStandardMaterial({ color: 0x2a3550, roughness: 0.7 });
    let n = 0;
    for (let s = 60; s < course.finish - 20; s += 46) {
      const nearK = course.kickers.some((k) => s > k.s0 - 30 && s < k.landEnd + 4);
      if (nearK) continue;
      const side = n % 2 === 0 ? -1 : 1;
      const x = course.cx(s) + side * (PISTE_HALF + 4.2);
      const g = new THREE.Group();
      g.position.set(x, course.height(x, s), -s);
      g.rotation.y = side * -0.42;      // 少し手前（登ってくる側）に向ける
      const b = new THREE.Mesh(boardGeo, mats[n % mats.length]);
      b.castShadow = true;
      g.add(b);
      for (const lx of [-3.3, 3.3]) { const l = new THREE.Mesh(legGeo, legMat); l.position.set(lx, 0, -0.04); g.add(l); }
      scene.add(g);
      bakeBoxShadow(x, s, 6.4, 1.3, 0.6);
      n++;
    }
  }

  // ---------------------------------------------------------------- スタートゲート / ゴール
  /**
   * アーチの横断幕。logo: 'end' = 文字の右に ORPHE のロゴ（スタート）、'both' = 文字の両側にロゴ（ゴール）。
   * ロゴがゆがまないよう、キャンバスの縦横比を横断幕（幅 ÷ 1.7 m）に合わせる。
   */
  function bannerTexture(text, bg0, bg1, fg, { logo = '', aspect = 5.33 } = {}) {
    if (!logo || !hasBrand) {
      const w = 1024, h = 192;
      const c = makeCanvas(w, h), ctx = c.getContext('2d');
      const g = ctx.createLinearGradient(0, 0, w, 0);
      g.addColorStop(0, bg0); g.addColorStop(1, bg1);
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = fg; ctx.font = `${Math.round(h * 0.78)}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(text, w / 2, h * 0.55, w * 0.92);
      return tex(c);
    }
    const h = 192, w = Math.min(4096, Math.round((h * aspect) / 64) * 64);
    const c = makeCanvas(w, h), ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, bg0); g.addColorStop(1, bg1);
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const lh = h * 0.34, lw = lh * logoAspect('full');
    if (logo === 'end') {
      // [ 文字 ............ | ORPHE ]
      const lx = w - h * 0.42 - lw / 2;
      drawLogo(ctx, { part: 'full', color: fg, cx: lx, cy: h * 0.5, h: lh });
      ctx.globalAlpha = 0.45; ctx.fillRect(lx - lw / 2 - h * 0.3, h * 0.26, 3, h * 0.48); ctx.globalAlpha = 1;
      const tw = lx - lw / 2 - h * 0.6 - h * 0.3;
      ctx.font = `${Math.round(h * 0.7)}px ${FONT}`;
      ctx.fillText(text, h * 0.3 + tw / 2, h * 0.55, tw);
    } else {
      // [ ORPHE ...... 文字 ...... ORPHE ]  文字はこれまでどおり横に広げる
      drawLogo(ctx, { part: 'full', color: fg, cx: h * 0.9 + lw / 2, cy: h * 0.5, h: lh });
      drawLogo(ctx, { part: 'full', color: fg, cx: w - h * 0.9 - lw / 2, cy: h * 0.5, h: lh });
      ctx.font = `${Math.round(h * 0.78)}px ${FONT}`;
      const natural = ctx.measureText(text).width, stretch = Math.min(3, (w * 0.3) / natural);
      ctx.save(); ctx.translate(w / 2, h * 0.55); ctx.scale(stretch, 1); ctx.fillText(text, 0, 0); ctx.restore();
    }
    return tex(c);
  }
  function arch(s, width, height, text, colors) {
    const x = course.cx(s);
    const g = new THREE.Group();
    const yL = course.height(x - width / 2, s), yR = course.height(x + width / 2, s), y = Math.min(yL, yR);
    g.position.set(x, y, -s);
    const tubeMat = new THREE.MeshStandardMaterial({ color: colors.tube, roughness: 0.45 });
    // 空気でふくらませたアーチ風: 太い柱 2 本と上の梁
    const pillar = new THREE.CapsuleGeometry(0.55, height, 6, 14).translate(0, height / 2 + 0.2, 0);
    for (const sx of [-1, 1]) { const p = new THREE.Mesh(pillar, tubeMat); p.position.x = (sx * width) / 2; p.castShadow = true; g.add(p); }
    const beam = new THREE.Mesh(new THREE.CapsuleGeometry(0.6, width, 6, 14).rotateZ(Math.PI / 2), tubeMat);
    beam.position.y = height + 0.55; beam.castShadow = true; g.add(beam);
    const t = bannerTexture(text, colors.bg0, colors.bg1, colors.fg, { logo: colors.logo, aspect: (width - 1.6) / 1.7 });
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(width - 1.6, 1.7),
      new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.3 }));
    banner.position.set(0, height - 0.75, 0.05); g.add(banner);
    // 裏（ふもと側）からも文字が読めるように、もう 1 枚を裏向きに貼る
    const back = banner.clone(); back.rotation.y = Math.PI; back.position.z = -0.05; g.add(back);
    scene.add(g);
    bakeBoxShadow(x - width / 2, s, 1.1, height, 0.7); bakeBoxShadow(x + width / 2, s, 1.1, height, 0.7);
    bakeBoxShadow(x, s + shadowDir.y * height * shadowLen * 0.8, width, 1.4, 0.5);
    return g;
  }
  arch(-3.5, 13, 4.6, 'SUPER VIRTUAL SNOWBOARD', { tube: 0x16233f, bg0: '#22c8ff', bg1: '#b6ff3c', fg: '#06202e', logo: 'end' });
  arch(course.finish, 30, 6.2, 'FINISH', { tube: 0xff3d6e, bg0: '#0b1b3a', bg1: '#16233f', fg: '#ffffff', logo: 'both' });
  {
    // スタートライン / ゴールのチェッカー
    const chk = makeCanvas(256, 32), ctx = chk.getContext('2d');
    for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) { ctx.fillStyle = (i + j) % 2 ? '#101624' : '#ffffff'; ctx.fillRect(i * 16, j * 16, 16, 16); }
    const ct = tex(chk);
    scene.add(new THREE.Mesh(drape(course.finish - 0.9, course.finish + 0.9, course.cx(course.finish), 28, { ns: 3, nx: 16, lift: 0.05 }), decalMat({ map: ct, opacity: 0.92 })));
    scene.add(new THREE.Mesh(drape(1.2, 1.7, course.cx(1.5), 12, { ns: 2, nx: 8, lift: 0.05 }), decalMat({ color: 0xff3d6e, opacity: 0.9 })));
  }

  // ---------------------------------------------------------------- タイトル画面の展示: ORPHE のシューズ
  // スタート台のライダーの隣に、雪を固めた展示台。黒い背板の前で、白いシューズ（ORPHE_BRAND.shoeMesh）が回転台の上をゆっくり回る。
  // 「雪山ではブーツ、ふだんは ORPHE のシューズ」— 現実の足もとを、バーチャルのゲレンデに置いておく。
  // 滑走のじゃまにならないよう、タイトル画面のあいだだけ出す（main.js が setExhibit で出し入れする）。
  // 置く場所はスタート台の上、ライダーのとなり。タイトルのカメラはスタンスで反対側に回るので、場所も 2 通り
  //（レギュラー: 画面ではライダーの左 / グーフィー: ライダーの右。ふもと側は急に下がるので置かない）。どちらもカメラの方を向ける。
  const EXHIBIT_POS = { 1: { x: 1.94, s: -0.35 }, [-1]: { x: -1.3, s: -0.45 } };
  const TITLE_CAM = { x: 6.13, s: 3.77 };            // main.js のタイトルのカメラ（ライダーから見た平均の位置。x はスタンスで反転）
  const exhibit = { group: null, turn: null, shadows: {}, k: 0, on: false, side: 1, wantSide: 1 };
  if (hasShoe) {
    const g = new THREE.Group();
    const black = new THREE.MeshStandardMaterial({ color: 0x0c0d11, roughness: 0.5, metalness: 0.15 });
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xeef4ff, roughness: 0.95 });
    const part = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
    const TOP = 0.74;                                                      // 台の上面の高さ
    part(new THREE.BoxGeometry(1.02, TOP + 0.6, 0.74), snowMat, 0, (TOP - 0.6) / 2, 0);     // 雪のブロック（下 0.6 m は雪の中）
    part(new THREE.BoxGeometry(0.94, 0.6, 0.045), black, 0, TOP + 0.3, -0.33);              // 背板（白いシューズの背景）
    part(new THREE.BoxGeometry(0.99, 0.045, 0.12), snowMat, 0, TOP + 0.62, -0.33);          // 背板の上に積もった雪
    const mound = part(new THREE.SphereGeometry(1, 18, 10), snowMat, 0, -0.02, 0.05);       // 足もとの雪
    mound.scale.set(0.9, 0.16, 0.74); mound.castShadow = false;
    // 雪のブロックの正面に、黒で ORPHE のロゴ（雪に描いたペイント）
    {
      const c = makeCanvas(1024, 256), ctx = c.getContext('2d');
      drawLogo(ctx, { part: 'full', color: '#0a0a0a', cx: 512, cy: 128, h: 150 });
      const logo = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.19),
        new THREE.MeshStandardMaterial({ map: tex(c), transparent: true, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
      logo.position.set(0, TOP - 0.33, 0.372);
      g.add(logo);
    }
    // 回転台とシューズ（左足は +X 側。少し外に開いて並べる）
    const turn = new THREE.Group();
    turn.position.set(0, TOP, 0.04);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.024, 40), new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.35, metalness: 0.4 }));
    disc.position.y = 0.012; disc.receiveShadow = true;
    turn.add(disc);
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0xf3f4f6, roughness: 0.58, metalness: 0.02 });
    for (const side of ['L', 'R']) {
      const shoe = window.ORPHE_BRAND.shoeMesh(THREE, { side, material: shoeMat });
      const sgn = side === 'L' ? 1 : -1;
      shoe.scale.setScalar(0.46);
      shoe.position.set(sgn * 0.108, 0.024, sgn * 0.015);
      shoe.rotation.y = sgn * 0.12;
      turn.add(shoe);
    }
    g.add(turn);
    g.visible = false;
    scene.add(g);
    exhibit.group = g; exhibit.turn = turn;
    exhibit.place = (side) => {
      exhibit.side = side;
      const P = EXHIBIT_POS[side], x = course.cx(0) + P.x, sPos = P.s;
      let y = Infinity;
      for (const [dx, ds] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6], [0, 0]]) y = Math.min(y, course.height(x + dx, sPos + ds));
      g.position.set(x, y + 0.04, -sPos);
      g.rotation.y = Math.atan2(side * TITLE_CAM.x - P.x, -(TITLE_CAM.s - P.s));
      for (const k of Object.keys(exhibit.shadows)) exhibit.shadows[k].visible = Number(k) === side;
    };
    if (LOW) {
      // 低品質では影を落とさないので、足もとに丸い影を敷く
      const c = makeCanvas(64, 64), ctx = c.getContext('2d'), gr = ctx.createRadialGradient(32, 32, 4, 32, 32, 31);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = gr; ctx.fillRect(0, 0, 64, 64);
      const bt = tex(c);
      for (const side of [1, -1]) {
        const x = course.cx(0) + EXHIBIT_POS[side].x + shadowDir.x * 0.55, sPos = EXHIBIT_POS[side].s + shadowDir.y * 0.55;
        const m = new THREE.Mesh(drape(sPos - 1.5, sPos + 1.5, x, 3.0, { ns: 4, nx: 4, lift: 0.045 }), decalMat({ map: bt, color: 0x1a2a55, opacity: 0 }));
        m.visible = false; scene.add(m);
        exhibit.shadows[side] = m;
      }
    }
    exhibit.place(1);
  }
  animated.push((t, dt) => {
    const g = exhibit.group; if (!g) return;
    // 置く側が変わるとき（スタンスの切り替え）は、いったん雪に沈めてから反対側に出す
    const target = exhibit.on && exhibit.side === exhibit.wantSide ? 1 : 0;
    exhibit.k += (target - exhibit.k) * Math.min(1, dt * (target ? 5 : 9));
    if (target === 0 && exhibit.k < 0.02) { exhibit.k = 0; if (exhibit.side !== exhibit.wantSide) exhibit.place(exhibit.wantSide); }
    g.visible = exhibit.k > 0.001;
    if (!g.visible) { for (const k of Object.keys(exhibit.shadows)) exhibit.shadows[k].material.opacity = 0; return; }
    const e = 1 - (1 - exhibit.k) * (1 - exhibit.k);
    g.scale.set(0.85 + 0.15 * e, e, 0.85 + 0.15 * e);
    exhibit.turn.rotation.y = t * 0.55;
    const sh = exhibit.shadows[exhibit.side]; if (sh) sh.material.opacity = 0.34 * e;
  });

  // ---------------------------------------------------------------- 観客（ゴール周り）とフェンス
  const crowd = { mesh: null, base: [], phase: [], excite: 0 };
  {
    const body = new THREE.CapsuleGeometry(0.2, 0.75, 3, 8).translate(0, 0.72, 0);
    const head = new THREE.SphereGeometry(0.15, 8, 6).translate(0, 1.42, 0);
    const paint = (g, r, gg, b) => { const n = g.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) { c[i * 3] = r; c[i * 3 + 1] = gg; c[i * 3 + 2] = b; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; };
    const geo = mergeGeometries([paint(body.toNonIndexed(), 1, 1, 1), paint(head.toNonIndexed(), 0.9, 0.72, 0.6)]);
    const list = [];
    const f = course.finish;
    for (const side of [-1, 1]) for (let row = 0; row < 3; row++) for (let s = f - 26; s < f + 62; s += 0.85) {
      if (rng() < 0.16) continue;
      const dx = side * (17.2 + row * 1.0 + rng() * 0.4), ss = s + rng() * 0.4;
      list.push({ x: course.cx(ss) + dx, s: ss, rot: side > 0 ? -1.2 : 1.2, k: 0.92 + rng() * 0.2 });
    }
    // ゴール奥の正面にも
    for (let row = 0; row < 3; row++) for (let x = -15; x <= 15; x += 0.85) {
      if (rng() < 0.15) continue;
      const ss = f + 66 + row * 1.0 + rng() * 0.4;
      list.push({ x: course.cx(ss) + x + rng() * 0.3, s: ss, rot: 0, k: 0.92 + rng() * 0.2 });
    }
    const palette = [0xff3d6e, 0x22c8ff, 0xffd34d, 0xb6ff3c, 0xffffff, 0x7a5cff, 0xff8a2e, 0x16233f, 0x2bd9a0];
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    const dummy = new THREE.Object3D(), c = new THREE.Color();
    list.forEach((p, i) => {
      const y = course.height(p.x, p.s);
      crowd.base.push({ ...p, y }); crowd.phase.push(rng() * 6.283);
      dummy.position.set(p.x, y, -p.s); dummy.rotation.set(0, p.rot + (rng() - 0.5) * 0.5, 0); dummy.scale.setScalar(p.k); dummy.updateMatrix();
      im.setMatrixAt(i, dummy.matrix);
      im.setColorAt(i, c.set(palette[Math.floor(rng() * palette.length)]));
    });
    im.castShadow = false; im.frustumCulled = false;
    scene.add(im);
    crowd.mesh = im; crowd.dummy = dummy;
    // フェンス（オレンジのネット）
    const netC = makeCanvas(64, 64), nctx = netC.getContext('2d');
    nctx.clearRect(0, 0, 64, 64); nctx.strokeStyle = '#ff7a1a'; nctx.lineWidth = 5;
    for (let i = -64; i < 128; i += 16) { nctx.beginPath(); nctx.moveTo(i, 0); nctx.lineTo(i + 64, 64); nctx.stroke(); nctx.beginPath(); nctx.moveTo(i + 64, 0); nctx.lineTo(i, 64); nctx.stroke(); }
    nctx.fillStyle = '#ff7a1a'; nctx.fillRect(0, 0, 64, 6); nctx.fillRect(0, 58, 64, 6);
    const netTex = tex(netC, { repeat: true });
    function fence(sA, sB, dxOff) {
      const pos = [], uv = [], idx = [];
      const n = Math.ceil((sB - sA) / 2);
      for (let i = 0; i <= n; i++) {
        const s = lerp(sA, sB, i / n), x = course.cx(s) + dxOff, y = course.height(x, s);
        pos.push(x, y, -s, x, y + 1.15, -s); uv.push(i * 1.6, 0, i * 1.6, 1);
        if (i < n) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx); g.computeVertexNormals();
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: netTex, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.8, emissive: 0xff7a1a, emissiveIntensity: 0.15 }));
      scene.add(m);
    }
    fence(f - 30, f + 64, -16.4); fence(f - 30, f + 64, 16.4);
    for (const k of course.kickers) { fence(k.s0 - 4, k.tableEnd, -(k.halfW + 9.5)); fence(k.s0 - 4, k.tableEnd, k.halfW + 9.5); }
  }
  animated.push((t, dt, riderS) => {
    if (riderS < course.finish - 320) return;
    crowd.excite = Math.max(0, crowd.excite - dt * 0.25);
    const d = crowd.dummy, amp = 0.05 + crowd.excite * 0.32;
    for (let i = 0; i < crowd.base.length; i++) {
      const p = crowd.base[i];
      const hop = Math.max(0, Math.sin(t * (5 + (i % 5) * 0.6) + crowd.phase[i])) * amp;
      d.position.set(p.x, p.y + hop, -p.s); d.rotation.set(0, p.rot, 0); d.scale.setScalar(p.k); d.updateMatrix();
      crowd.mesh.setMatrixAt(i, d.matrix);
    }
    crowd.mesh.instanceMatrix.needsUpdate = true;
  });

  flushBoxShadows();
  bakeTex.needsUpdate = true;

  return {
    SUN_DIR, sun, hemi, focusShadow, groundH,
    gateResult, resetGates, kickerArmed,
    cheer(v = 1) { crowd.excite = Math.max(crowd.excite, v); },
    /** タイトル画面の展示（ORPHE のシューズ）を出す／しまう。side: +1 = コースの右（レギュラー）、-1 = 左（グーフィー）。 */
    setExhibit(on, side = exhibit.wantSide) { exhibit.on = !!on; exhibit.wantSide = side < 0 ? -1 : 1; },
    update(t, dt, riderS, camPos) {
      if (camPos) sky.position.copy(camPos);       // 空はカメラについてくる
      skyMat.uniforms.uTime.value = t;
      snowUniforms.uTime.value = t;
      for (const f of animated) f(t, dt, riderS);
    },
    reset() { resetGates(); crowd.excite = 0; for (const f of kickerFx) f.armed = 0; },
  };
}
