// world.js — 夜の倉庫のサイファー（円形のダンスフロア・観客・DJ ブース・LED ウォール・ジャッジ席・照明）。
// 画像ファイルは使わず、形はすべてコードで、模様は canvas に描いて作る。
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { Dancer, LOOKS, poseDJ, poseJudge } from './dancer.js';

export const THEMES = {
  neutral: [0x7a4dff, 0x22e3ff, 0xffd34d],
  you: [0x22e3ff, 0xb6ff3c, 0xe8fbff],
  rival: [0xff3d6e, 0xff7a2a, 0xffe8ee],
  gold: [0xffd34d, 0xfff1b0, 0xff9a2a],
};
const FONT = '"Bebas Neue", "Arial Narrow", Impact, sans-serif';
// ORPHE のロゴ・ループのマーク（共通部品 ../assets/js/orphe-brand.js）。読み込めていなければ文字で代用する
const BRAND = (typeof window !== 'undefined' && window.ORPHE_BRAND) || null;
/** フロア中央のループのマークの大きさ [m]（横幅）。床のシェーダーの「光る範囲」と合わせる。 */
const LOOP_W = 2.0;
const css = (hex) => '#' + hex.toString(16).padStart(6, '0');
const rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function mkCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function tex(canvas, repeat) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}

// ---------------------------------------------------------------- painted textures
/** レンガ壁にグラフィティ。pieces = [{text, x, y, size, c1, c2, rot}] */
function wallTexture(w, h, pieces, glows) {
  const c = mkCanvas(w, h), g = c.getContext('2d');
  g.fillStyle = '#0f1014'; g.fillRect(0, 0, w, h);
  const bh = 22, bw = 58;
  for (let row = 0; row * bh < h; row++) {
    const off = (row % 2) * bw * 0.5;
    for (let x = -bw; x < w + bw; x += bw) {
      const v = 22 + Math.random() * 16;
      g.fillStyle = `rgb(${v + 14 + Math.random() * 10},${v},${v + 2})`;
      g.fillRect(x + off + 1.5, row * bh + 1.5, bw - 3, bh - 3);
    }
  }
  // 腰から下は塗装、上部はすす
  const gr = g.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, 'rgba(0,0,0,0.75)'); gr.addColorStop(0.35, 'rgba(0,0,0,0.15)'); gr.addColorStop(0.78, 'rgba(0,0,0,0.1)'); gr.addColorStop(1, 'rgba(0,0,0,0.6)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(16,20,34,0.82)'; g.fillRect(0, h * 0.84, w, h * 0.16);
  g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(0, h * 0.84 - 3, w, 3);
  for (const p of pieces) {
    g.save();
    g.translate(p.x * w, p.y * h); g.rotate((p.rot || 0) * Math.PI / 180); g.transform(1, 0, -0.18, 1, 0, 0);
    g.font = `${p.size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    // スプレーのにじみ
    g.shadowColor = css(p.c1); g.shadowBlur = p.size * 0.4; g.fillStyle = css(p.c1); g.globalAlpha = 0.35; g.fillText(p.text, 0, 0);
    g.shadowBlur = 0; g.globalAlpha = 1;
    // 立体の影 → 外枠 → 塗り
    g.fillStyle = '#05060a'; for (let i = 10; i > 0; i -= 2) g.fillText(p.text, i, i);
    g.lineWidth = p.size * 0.16; g.strokeStyle = '#06070b'; g.strokeText(p.text, 0, 0);
    g.lineWidth = p.size * 0.07; g.strokeStyle = '#f4f6ff'; g.strokeText(p.text, 0, 0);
    const fg = g.createLinearGradient(0, -p.size / 2, 0, p.size / 2);
    fg.addColorStop(0, css(p.c2)); fg.addColorStop(1, css(p.c1));
    g.fillStyle = fg; g.fillText(p.text, 0, 0);
    // ハイライトとたれ
    g.globalAlpha = 0.55; g.fillStyle = '#ffffff';
    const tw = g.measureText(p.text).width;
    for (let i = 0; i < 5; i++) g.fillRect(-tw / 2 + Math.random() * tw, -p.size * 0.32, p.size * 0.1, p.size * 0.035);
    g.globalAlpha = 0.9; g.fillStyle = css(p.c1);
    for (let i = 0; i < 7; i++) { const dx = -tw / 2 + Math.random() * tw; g.fillRect(dx, p.size * 0.3, 3, p.size * (0.15 + Math.random() * 0.5)); }
    g.restore();
  }
  // 星・矢印・しぶき
  for (let i = 0; i < 26; i++) {
    g.fillStyle = css(pick([0x22e3ff, 0xff3d6e, 0xb6ff3c, 0xffd34d, 0xffffff])); g.globalAlpha = 0.5 + Math.random() * 0.4;
    const x = Math.random() * w, y = h * (0.25 + Math.random() * 0.6), r = 2 + Math.random() * 6;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  g.globalAlpha = 1;
  // 下からのカラーライト（焼き込み）
  g.globalCompositeOperation = 'lighter';
  for (const gl of glows || []) {
    const rg = g.createRadialGradient(gl.x * w, h * 1.02, 0, gl.x * w, h * 1.02, gl.r * h);
    rg.addColorStop(0, css(gl.c) + 'aa'); rg.addColorStop(1, css(gl.c) + '00');
    g.fillStyle = rg; g.fillRect(0, 0, w, h);
  }
  g.globalCompositeOperation = 'source-over';
  return tex(c);
}
/** ネオン管の文字（加算合成の板に貼る）。 */
function neonTexture(text, color, w = 512, h = 160, size = 120) {
  const c = mkCanvas(w, h), g = c.getContext('2d');
  g.font = `${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  g.shadowColor = css(color); g.strokeStyle = css(color);
  for (const [blur, lw, a] of [[40, 10, 0.55], [18, 7, 0.8], [6, 5, 1]]) { g.shadowBlur = blur; g.lineWidth = lw; g.globalAlpha = a; g.strokeText(text, w / 2, h / 2 + 6); }
  g.shadowBlur = 0; g.lineWidth = 2.2; g.strokeStyle = '#ffffff'; g.globalAlpha = 0.95; g.strokeText(text, w / 2, h / 2 + 6);
  return tex(c);
}
/** ORPHE のロゴの電飾サイン（白く面で光る。加算合成の板に貼る）。DJ ブースの正面に使う。 */
function logoSignTexture(w = 1024, h = 324) {
  const c = mkCanvas(w, h), g = c.getContext('2d'), t = tex(c);
  BRAND.logoCanvas({ part: 'full', color: '#ffffff', width: Math.round(w * 0.8), padding: 0 }).then((src) => {
    const x = (w - src.width) / 2, y = (h - src.height) / 2;
    g.shadowColor = '#ffffff';
    for (const [blur, a] of [[44, 0.45], [16, 0.7]]) { g.shadowBlur = blur; g.globalAlpha = a; g.drawImage(src, x, y); }
    g.shadowBlur = 0; g.globalAlpha = 1; g.drawImage(src, x, y);
    t.needsUpdate = true;
  });
  return t;
}
/** ダンスフロアの円に描くペイント（円周の文字と中央のマーク）。 */
function matTexture() {
  const S = 1024, c = mkCanvas(S, S), g = c.getContext('2d');
  g.translate(S / 2, S / 2);
  const m = S / 7;                                   // 1 m あたりの px
  g.strokeStyle = 'rgba(244,247,255,0.85)'; g.lineWidth = 5;
  g.beginPath(); g.arc(0, 0, 2.62 * m, 0, Math.PI * 2); g.stroke();
  g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 2.05 * m, 0, Math.PI * 2); g.stroke();
  g.font = `${0.4 * m}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(244,247,255,0.9)';
  const txt = "SUPER VIRTUAL BREAKIN'  ★  ORPHE CORE  ★  MOVE TO PLAY  ★  ";
  const R = 2.33 * m;
  for (let i = 0; i < txt.length; i++) {
    const a = (i / txt.length) * Math.PI * 2;
    g.save(); g.rotate(a); g.translate(0, -R); g.fillText(txt[i], 0, 0); g.restore();
  }
  if (BRAND) {
    // 中央: ORPHE のループのマーク（2 つの輪）を白いペイントで。ダンサーはこの輪の手前の縁に立つ
    const k = (LOOP_W * m) / 352;
    g.save(); g.translate(-176 * k, -96 * k); g.scale(k, k);
    g.fillStyle = 'rgba(128,136,152,0.95)';           // 真上のスポットで白く飛ばないよう、ほかの線より暗い白で塗る
    for (const p of BRAND.markPath2D()) g.fill(p);
    g.restore();
  } else {
    // 中央: 足あとのようなマーク
    g.strokeStyle = 'rgba(34,227,255,0.9)'; g.lineWidth = 7;
    g.beginPath(); g.arc(0, 0, 0.62 * m, 0, Math.PI * 2); g.stroke();
    g.fillStyle = 'rgba(34,227,255,0.9)'; g.font = `${0.62 * m}px ${FONT}`;
    g.fillText('SVB', 0, 0.035 * m);
  }
  for (let i = 0; i < 24; i++) { g.save(); g.rotate(i / 24 * Math.PI * 2); g.fillStyle = i % 2 ? 'rgba(182,255,60,0.85)' : 'rgba(244,247,255,0.7)'; g.fillRect(-3, -1.98 * m, 6, 0.22 * m); g.restore(); }
  const t = tex(c); t.flipY = false; return t;
}
function vinylTexture() {
  const c = mkCanvas(128, 128), g = c.getContext('2d');
  g.fillStyle = '#08080a'; g.beginPath(); g.arc(64, 64, 63, 0, 7); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.09)';
  for (let r = 24; r < 62; r += 3) { g.beginPath(); g.arc(64, 64, r, 0, 7); g.stroke(); }
  g.fillStyle = '#ff3d6e'; g.beginPath(); g.arc(64, 64, 20, 0, 7); g.fill();
  g.fillStyle = '#ffd34d'; g.fillRect(60, 46, 8, 14);
  g.fillStyle = '#000'; g.beginPath(); g.arc(64, 64, 3, 0, 7); g.fill();
  return tex(c);
}
function bannerTexture(lines, color) {
  const c = mkCanvas(256, 768), g = c.getContext('2d');
  g.fillStyle = '#0a0c14'; g.fillRect(0, 0, 256, 768);
  g.fillStyle = css(color); g.fillRect(0, 0, 256, 14); g.fillRect(0, 754, 256, 14);
  g.save(); g.translate(128, 384); g.rotate(-Math.PI / 2);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `150px ${FONT}`; g.fillStyle = '#f4f7ff'; g.fillText(lines[0], 0, -30);
  g.font = `64px ${FONT}`; g.fillStyle = css(color); g.fillText(lines[1], 0, 76);
  g.restore();
  return tex(c);
}

// ---------------------------------------------------------------- shaders
const FloorShader = {
  name: 'CypherFloor',
  uniforms: {
    color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: new THREE.Matrix4() },
    uMat: { value: null }, uTime: { value: 0 }, uBeat: { value: 0 }, uHype: { value: 0 }, uReflect: { value: 1 },
    uColA: { value: new THREE.Color() }, uColB: { value: new THREE.Color() },
    uRipple: { value: [] }, uRippleCol: { value: [] }, uBlob: { value: [] }, uSpot: { value: new THREE.Vector4(0, 0, 2.4, 1) },
    uLoop: { value: 0 },
  },
  vertexShader: /* glsl */`
    uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vWorld;
    void main() {
      vUv = textureMatrix * vec4(position, 1.0);
      vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform sampler2D uMat;
    uniform float uTime, uBeat, uHype, uReflect, uLoop;
    uniform vec3 uColA, uColB;
    uniform vec4 uRipple[6]; uniform vec3 uRippleCol[6]; uniform vec4 uBlob[3]; uniform vec4 uSpot;
    varying vec4 vUv; varying vec3 vWorld;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
    float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * noise(p); p *= 2.03; a *= 0.5; } return s; }
    void main() {
      vec2 p = vWorld.xz;
      float r = length(p);
      float n = fbm(p * 0.8 + 3.1), n2 = fbm(p * 6.0 + 7.3);
      vec3 base = vec3(0.05, 0.052, 0.062) * (0.65 + 0.7 * n2);
      float wet = smoothstep(0.4, 0.6, n);
      vec2 g = abs(fract(p / 3.2) - 0.5);
      base *= 1.0 - 0.4 * smoothstep(0.49, 0.5, max(g.x, g.y));
      float mat = 1.0 - smoothstep(3.06, 3.1, r);
      vec2 q = p / 0.6; float chk = mod(floor(q.x) + floor(q.y), 2.0);
      vec3 lino = mix(vec3(0.02, 0.021, 0.028), vec3(0.042, 0.044, 0.056), chk);
      base = mix(base, lino, mat);
      vec4 dec = texture2D(uMat, p / 7.0 + 0.5);
      base = mix(base, dec.rgb * 0.5, dec.a * mat * 0.85);
      float gloss = mix(0.12 + 0.55 * wet, 0.62, mat);
      vec2 dist = (vec2(noise(p * 13.0), noise(p * 13.0 + 3.7)) - 0.5) * mix(0.035, 0.004, mat);
      vec4 uvp = vUv; uvp.xy += dist * uvp.w;
      vec3 refl = texture2DProj(tDiffuse, uvp).rgb;
      vec3 V = normalize(cameraPosition - vWorld);
      float fres = 0.22 + 0.78 * pow(1.0 - max(V.y, 0.0), 3.0);
      float sp = uSpot.w * (1.0 - smoothstep(uSpot.z * 0.5, uSpot.z, length(p - uSpot.xy)));
      vec3 lit = base * (0.5 + 7.0 * sp);
      lit += base * uColA * 2.6 * smoothstep(10.0, 2.0, length(p - vec2(-5.5, -3.0)));
      lit += base * uColB * 2.6 * smoothstep(10.0, 2.0, length(p - vec2(5.5, -3.0)));
      // 中央のループのマーク（ORPHE）。面が広いので、スポットの真下でも白飛びしない明るさで頭打ちにする（uLoop = マークの半幅。0 なら何もしない）
      float lm = dec.a * mat * step(0.001, uLoop) * (1.0 - smoothstep(uLoop, uLoop + 0.08, r));
      lit = mix(lit, min(lit, vec3(0.4)), lm);
      vec3 col = lit + refl * gloss * fres * uReflect;
      for (int i = 0; i < 3; i++) {
        float d = length(p - uBlob[i].xy) / max(uBlob[i].z, 0.001);
        col *= 1.0 - uBlob[i].w * (1.0 - smoothstep(0.15, 1.0, d));
      }
      float ang = atan(p.x, p.y);
      float ring = smoothstep(0.05, 0.0, abs(r - 3.1));
      float seg = step(0.5, fract(ang / 6.2831853 * 48.0 + uTime * 0.25));
      vec3 ringCol = mix(uColA, uColB, 0.5 + 0.5 * sin(ang * 2.0 + uTime));
      col += ringCol * ring * (0.9 + 3.0 * uBeat) * (0.5 + 0.5 * seg);
      // マークはビートに合わせて白くほのかに光る
      col += vec3(0.82, 0.9, 1.0) * lm * (0.015 + 0.1 * uBeat + 0.05 * uHype * uBeat);
      float pr = (1.0 - uBeat) * 3.1;
      col += ringCol * smoothstep(0.1, 0.0, abs(r - pr)) * uBeat * (0.35 + 0.5 * uHype) * mat;
      for (int i = 0; i < 6; i++) {
        float age = uRipple[i].z;
        if (age < 0.0 || age > 1.1) continue;
        float rr = length(p - uRipple[i].xy);
        float rad = age * (1.6 + 2.2 * uRipple[i].w);
        float w = smoothstep(0.14, 0.0, abs(rr - rad));
        float core = smoothstep(0.42, 0.0, rr) * smoothstep(0.3, 0.0, age);
        col += uRippleCol[i] * (w * (1.0 - age / 1.1) * 1.5 + core * 2.2) * uRipple[i].w;
      }
      float fog = 1.0 - exp(-0.0009 * dot(p, p));
      col = mix(col, vec3(0.012, 0.014, 0.03), clamp(fog, 0.0, 1.0));
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};
const BeamShader = {
  uniforms: { uColor: { value: new THREE.Color() }, uInt: { value: 1 } },
  vertexShader: /* glsl */`
    varying float vLen; varying vec3 vN; varying vec3 vV;
    void main() {
      vLen = uv.y; vec4 mv = modelViewMatrix * vec4(position, 1.0);
      vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: /* glsl */`
    uniform vec3 uColor; uniform float uInt; varying float vLen; varying vec3 vN; varying vec3 vV;
    void main() {
      float e = pow(abs(dot(normalize(vN), normalize(vV))), 2.2);
      float f = 0.1 + 0.9 * pow(vLen, 2.0);
      gl_FragColor = vec4(uColor * e * f * uInt, 1.0);
    }`,
};

// ---------------------------------------------------------------- world
export function createWorld({ scene, quality }) {
  const low = quality === 'low';
  scene.background = new THREE.Color(0x04050b);
  scene.fog = new THREE.FogExp2(0x070818, 0.03);

  const colA = new THREE.Color(THEMES.neutral[0]), colB = new THREE.Color(THEMES.neutral[1]), colC = new THREE.Color(THEMES.neutral[2]);
  const tgtA = colA.clone(), tgtB = colB.clone(), tgtC = colC.clone();
  const state = { beat: 0, hype: 0, time: 0, mode: 'sweep', focus: new THREE.Vector3(), strobe: 0, dim: 0 };

  // ---- lights
  const hemi = new THREE.HemisphereLight(0x7f8cff, 0x1a1028, 0.55); scene.add(hemi);
  const key = new THREE.SpotLight(0xfff0dc, 5.2, 0, 0.36, 0.55, 0);
  key.position.set(0.5, 8.2, 6.5); scene.add(key, key.target);
  if (!low) { key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.camera.near = 3; key.shadow.camera.far = 16; key.shadow.bias = -0.0004; key.shadow.radius = 4; }
  const rimL = new THREE.SpotLight(colA, 7, 0, 0.6, 0.7, 0); rimL.position.set(-6, 6.2, -5.5); scene.add(rimL, rimL.target);
  const rimR = new THREE.SpotLight(colB, 7, 0, 0.6, 0.7, 0); rimR.position.set(6, 6.2, -5.5); scene.add(rimR, rimR.target);
  const front = new THREE.DirectionalLight(0xbfd0ff, 0.5); front.position.set(-2, 3, 8); scene.add(front);
  const wallLight = new THREE.PointLight(colC, 30, 18, 1.6); wallLight.position.set(0, 3.2, -7.2); scene.add(wallLight);

  // ---- floor
  const matTex = matTexture();
  const black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); black.needsUpdate = true;
  const floorGeo = new THREE.PlaneGeometry(60, 60);
  let floor;
  if (low) {
    floor = new THREE.Mesh(floorGeo, new THREE.ShaderMaterial({ uniforms: THREE.UniformsUtils.clone(FloorShader.uniforms), vertexShader: FloorShader.vertexShader, fragmentShader: FloorShader.fragmentShader }));
    floor.material.uniforms.tDiffuse.value = black; floor.material.uniforms.uReflect.value = 0;
  } else {
    floor = new Reflector(floorGeo, { textureWidth: 1024, textureHeight: 576, clipBias: 0.003, shader: FloorShader, multisample: 0 });
  }
  floor.rotation.x = -Math.PI / 2;
  const FU = floor.material.uniforms;
  FU.uMat.value = matTex; FU.uColA.value = colA; FU.uColB.value = colB;
  FU.uLoop.value = BRAND ? LOOP_W / 2 + 0.02 : 0;
  FU.uRipple.value = Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, -1, 0));
  FU.uRippleCol.value = Array.from({ length: 6 }, () => new THREE.Color());
  FU.uBlob.value = Array.from({ length: 3 }, () => new THREE.Vector4(0, 0, 1, 0));
  scene.add(floor);
  let rippleNext = 0;
  if (!low) {
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.ShadowMaterial({ opacity: 0.55 }));
    sh.rotation.x = -Math.PI / 2; sh.position.y = 0.004; sh.receiveShadow = true; scene.add(sh);
  }

  // ---- building shell
  const std = (color, roughness = 0.9, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness: 0, ...extra });
  const addBox = (w, h, d, m, x, y, z, parent = scene) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); parent.add(o); return o; };
  const wallMat = (t) => new THREE.MeshStandardMaterial({ map: t, roughness: 0.95, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.34 });
  const backTex = wallTexture(2048, 768, [
    { text: 'BREAKIN', x: 0.16, y: 0.56, size: 190, c1: 0x22e3ff, c2: 0xb6ff3c, rot: -4 },
    { text: 'CYPHER', x: 0.85, y: 0.55, size: 170, c1: 0xff3d6e, c2: 0xffd34d, rot: 3 },
    { text: 'MOVE', x: 0.5, y: 0.2, size: 90, c1: 0x7a4dff, c2: 0x22e3ff, rot: -2 },
  ], [{ x: 0.12, r: 0.9, c: 0x22e3ff }, { x: 0.88, r: 0.9, c: 0xff3d6e }, { x: 0.5, r: 0.6, c: 0x7a4dff }]);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(30, 11), wallMat(backTex)); back.position.set(0, 5.5, -11.5); scene.add(back);
  const sideTexL = wallTexture(2048, 768, [
    { text: 'ORPHE', x: 0.3, y: 0.55, size: 200, c1: 0xb6ff3c, c2: 0xffffff, rot: -3 },
    { text: 'FRESH', x: 0.74, y: 0.58, size: 150, c1: 0xffd34d, c2: 0xff7a2a, rot: 4 },
  ], [{ x: 0.3, r: 0.8, c: 0x22e3ff }, { x: 0.75, r: 0.7, c: 0x7a4dff }]);
  const sideTexR = wallTexture(2048, 768, [
    { text: 'CORE', x: 0.28, y: 0.56, size: 210, c1: 0xff3d6e, c2: 0xff7a2a, rot: 3 },
    { text: 'FLOW', x: 0.72, y: 0.57, size: 170, c1: 0x22e3ff, c2: 0x7a4dff, rot: -4 },
  ], [{ x: 0.7, r: 0.8, c: 0xff3d6e }, { x: 0.25, r: 0.7, c: 0xff7a2a }]);
  const sideL = new THREE.Mesh(new THREE.PlaneGeometry(26, 11), wallMat(sideTexL)); sideL.rotation.y = Math.PI / 2; sideL.position.set(-13.5, 5.5, 0); scene.add(sideL);
  const sideR = new THREE.Mesh(new THREE.PlaneGeometry(26, 11), wallMat(sideTexR)); sideR.rotation.y = -Math.PI / 2; sideR.position.set(13.5, 5.5, 0); scene.add(sideR);
  const dark = std(0x0b0c12, 0.8), steel = std(0x1a1c24, 0.55, { metalness: 0.6 });
  addBox(30, 0.4, 26, dark, 0, 11.2, 0);                       // 天井
  for (let i = 0; i < 5; i++) addBox(30, 0.5, 0.35, steel, 0, 10.6, -10 + i * 4.6);   // 梁
  for (const x of [-13.2, 13.2]) for (let i = 0; i < 4; i++) addBox(0.5, 11, 0.5, steel, x, 5.5, -9 + i * 6);

  // ---- neon / banners
  const neons = [];
  const addNeon = (text, color, w, h, x, y, z, ry = 0, size = 120) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: neonTexture(text, color, 512, 160, size), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    m.material.color.setScalar(2.2); m.position.set(x, y, z); m.rotation.y = ry; scene.add(m); neons.push({ m, base: 2.2, flick: Math.random() * 10 });
    return m;
  };
  addNeon('MOVE TO PLAY', 0xb6ff3c, 5.2, 1.6, -8.6, 7.6, -11.3, 0, 96);
  addNeon('ORPHE CORE', 0xff3d6e, 5.2, 1.6, 8.6, 7.6, -11.3, 0, 104);
  addNeon('B-BOY ★ B-GIRL', 0x22e3ff, 5.6, 1.7, -13.3, 6.4, -4.5, Math.PI / 2, 92);
  addNeon('NO SLEEP', 0xffd34d, 4.6, 1.5, 13.3, 6.4, -4.5, -Math.PI / 2, 110);
  for (const [x, col, lines] of [[-11.2, 0x22e3ff, ['SUPER VIRTUAL', "BREAKIN' BATTLE"]], [11.2, 0xff3d6e, ['SUPER VIRTUAL', "BREAKIN' BATTLE"]]]) {
    const b = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 4.5), new THREE.MeshStandardMaterial({ map: bannerTexture(lines, col), roughness: 0.9, emissive: 0xffffff, emissiveIntensity: 0.25, emissiveMap: bannerTexture(lines, col) }));
    b.position.set(x, 4.9, -11.2); scene.add(b);
  }

  // ---- DJ stage, LED wall, speakers
  const stage = new THREE.Group(); scene.add(stage);
  addBox(8.6, 0.9, 3.0, std(0x101117, 0.7), 0, 0.45, -8.9, stage);
  const stripMat = new THREE.MeshBasicMaterial({ color: 0xffffff }); stripMat.color.copy(colA).multiplyScalar(2);
  const strips = [];
  for (let i = 0; i < 3; i++) strips.push(addBox(8.6, 0.05, 0.02, stripMat, 0, 0.2 + i * 0.25, -7.39, stage));
  addBox(3.0, 0.1, 1.0, std(0x16171e, 0.5), 0, 1.86, -8.5, stage);
  addBox(2.9, 0.92, 0.06, std(0x0c0d12, 0.6), 0, 1.38, -8.02, stage);
  if (BRAND) {
    // DJ ブースの正面: ORPHE のロゴの電飾サイン（白の単色）
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.76), new THREE.MeshBasicMaterial({ map: logoSignTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    sign.material.color.setScalar(1.5); sign.position.set(0, 1.4, -7.98); sign.name = 'orphe-logo-sign'; scene.add(sign);
    neons.push({ m: sign, base: 1.5, flick: 4.2 });
  } else addNeon('DJ SOLE', 0xffd34d, 2.4, 0.76, 0, 1.38, -7.98, 0, 120);
  const vinylTex = vinylTexture();
  const platters = [];
  for (const x of [-0.85, 0.85]) {
    addBox(0.82, 0.08, 0.82, std(0x22242c, 0.4, { metalness: 0.5 }), x, 1.95, -8.5, stage);
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.02, 28), [std(0x08080a, 0.3), new THREE.MeshStandardMaterial({ map: vinylTex, roughness: 0.35 }), std(0x08080a)]);
    p.position.set(x, 2.0, -8.5); stage.add(p); platters.push(p);
  }
  addBox(0.52, 0.1, 0.7, std(0x1a1b22, 0.4), 0, 1.96, -8.5, stage);
  const knobMat = new THREE.MeshBasicMaterial({ color: 0xffffff }); knobMat.color.setRGB(0.4, 2.4, 2.6);
  for (let i = 0; i < 6; i++) addBox(0.04, 0.03, 0.04, knobMat, -0.15 + (i % 3) * 0.15, 2.03, -8.66 + Math.floor(i / 3) * 0.26, stage);
  const dj = new Dancer(LOOKS.dj, { glow: 2, shadow: false }); dj.root.position.set(0, 0.9, -9.1); stage.add(dj.root);

  // LED ウォール（毎フレームではなく間引いて canvas を描き直す）
  const scrCanvas = mkCanvas(768, 320), scrCtx = scrCanvas.getContext('2d');
  const scrTex = tex(scrCanvas);
  const scrMat = new THREE.MeshBasicMaterial({ map: scrTex, fog: false }); scrMat.color.setScalar(1.7);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(9.2, 3.83), scrMat); scr.position.set(0, 5.05, -11.1); scene.add(scr);
  addBox(9.6, 4.23, 0.2, std(0x07080c, 0.6), 0, 5.05, -11.25);
  for (const x of [-4.9, 4.9]) addBox(0.16, 7.2, 0.16, steel, x, 3.6, -11.2);
  const screen = { mode: 'title', title: "BREAKIN'", sub: 'SUPER VIRTUAL', top: 'ORPHE CORE', pop: 0, t: 0, acc: 0 };
  // LED ウォールの上段: 「ORPHE CORE」と出すところ（タイトル）は、文字ではなく ORPHE のロゴを映す
  let scrLogo = null;
  if (BRAND) BRAND.logoCanvas({ part: 'full', color: '#eef3ff', width: 512, padding: 0 }).then((c) => { scrLogo = c; });

  const cones = [];
  const coneMat = std(0x0d0e12, 0.35);
  for (const sx of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      addBox(1.5, 1.25, 1.1, std(0x0c0d11, 0.75), sx * 5.6, 0.63 + k * 1.27, -9.3, stage);
      for (const dx of [-0.36, 0.36]) {
        const c = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.2, 0.1, 20), coneMat);
        c.rotation.x = Math.PI / 2; c.position.set(sx * 5.6 + dx, 0.63 + k * 1.27, -8.72); stage.add(c);
        const ringM = new THREE.MeshBasicMaterial({ color: 0xffffff });
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.018, 6, 28), ringM); ring.position.copy(c.position); ring.position.z += 0.05; stage.add(ring);
        cones.push({ c, ring, ringM, sx });
      }
    }
  }

  // ---- truss + moving heads + beams
  const truss = new THREE.Group(); scene.add(truss);
  addBox(14, 0.28, 0.28, steel, 0, 7.0, -4.6, truss);
  addBox(0.28, 0.28, 10, steel, -7, 7.0, 0.4, truss);
  addBox(0.28, 0.28, 10, steel, 7, 7.0, 0.4, truss);
  for (const x of [-7, 7]) addBox(0.2, 4.2, 0.2, steel, x, 9.1, -4.6, truss);
  const beams = [];
  const BEAM_LEN = 10;
  const beamGeo = new THREE.ConeGeometry(1.0, BEAM_LEN, 24, 1, true).translate(0, -BEAM_LEN / 2, 0);
  const poolGeo = new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2);
  const lampPos = [[-5.2, 6.75, -4.6], [-1.8, 6.75, -4.6], [1.8, 6.75, -4.6], [5.2, 6.75, -4.6], [-7, 6.75, -1.4], [7, 6.75, -1.4], [-7, 6.75, 2.6], [7, 6.75, 2.6]];
  for (let i = 0; i < (low ? 6 : 8); i++) {
    const [x, y, z] = lampPos[i];
    const head = addBox(0.34, 0.34, 0.34, std(0x101116, 0.4), x, y, z, truss);
    const lensM = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), lensM); lens.position.set(x, y - 0.16, z); truss.add(lens);
    const m = new THREE.ShaderMaterial({ uniforms: THREE.UniformsUtils.clone(BeamShader.uniforms), vertexShader: BeamShader.vertexShader, fragmentShader: BeamShader.fragmentShader, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const cone = new THREE.Mesh(beamGeo, m); cone.position.set(x, y - 0.16, z); cone.frustumCulled = false; cone.renderOrder = 4; scene.add(cone);
    const poolM = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const pool = new THREE.Mesh(poolGeo, poolM); pool.position.y = 0.012; pool.renderOrder = 2; scene.add(pool);
    beams.push({ head, lens, lensM, cone, m, pool, poolM, pos: new THREE.Vector3(x, y - 0.16, z), tgt: new THREE.Vector3(), cur: new THREE.Vector3(0, 0, 0), col: new THREE.Color(), i });
  }

  // ---- string lights
  {
    const bulbs = [];
    const strings = [[[-13, 8.2, -8], [13, 8.0, -2]], [[-13, 8.4, 0], [13, 8.6, -9]], [[-13, 7.8, -11], [0, 8.8, -11.2]], [[0, 8.8, -11.2], [13, 7.8, -11]]];
    for (const [a, b] of strings) for (let i = 1; i < 16; i++) {
      const t = i / 16; bulbs.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(Math.PI * t) * 1.0, a[2] + (b[2] - a[2]) * t]);
    }
    const bm = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }); bm.color.setRGB(3.2, 2.3, 1.2);
    const inst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.045, 8, 6), bm, bulbs.length);
    const d = new THREE.Object3D();
    bulbs.forEach((p, i) => { d.position.set(p[0], p[1], p[2]); d.updateMatrix(); inst.setMatrixAt(i, d.matrix); });
    scene.add(inst);
  }

  // ---- judges
  const judgeGroup = new THREE.Group(); judgeGroup.position.set(0, 0, -5.3); scene.add(judgeGroup);
  addBox(4.4, 0.05, 0.8, std(0x15161d, 0.5), 0, 0.8, 0, judgeGroup);
  addBox(4.4, 0.78, 0.05, std(0x090a0f, 0.8), 0, 0.39, 0.38, judgeGroup);
  const judges = [];
  const jLooks = [LOOKS.judgeA, LOOKS.judgeB, LOOKS.judgeC];
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 1.4;
    const d = new Dancer(jLooks[i], { glow: 1, shadow: false }); d.root.position.set(x, 0, -0.42); judgeGroup.add(d.root);
    addBox(0.5, 0.5, 0.5, std(0x0c0d12, 0.8), x, 0.25, -0.46, judgeGroup);
    const pc = mkCanvas(256, 112), pt = tex(pc);
    const pm = new THREE.MeshBasicMaterial({ map: pt, fog: false }); pm.color.setScalar(1.5);
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.525), pm); panel.position.set(x, 0.42, 0.41); judgeGroup.add(panel);
    judges.push({ d, pc, pt, pm, label: '', vote: 0, k: 0, shown: null });
  }
  const drawPanel = (j, label, vote) => {
    const g = j.pc.getContext('2d'), W = 256, H = 112;
    g.fillStyle = vote === 0 ? '#0a0c14' : vote > 0 ? '#0a3a44' : '#4a0f22'; g.fillRect(0, 0, W, H);
    g.strokeStyle = vote === 0 ? '#3a4258' : vote > 0 ? '#22e3ff' : '#ff3d6e'; g.lineWidth = 6; g.strokeRect(3, 3, W - 6, H - 6);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (vote === 0) { g.fillStyle = '#9fb0d0'; g.font = `52px ${FONT}`; g.fillText(label, W / 2, H / 2 + 4); }
    else {
      g.fillStyle = '#9fb0d0'; g.font = `26px ${FONT}`; g.fillText(label, W / 2, 24);
      g.fillStyle = vote > 0 ? '#22e3ff' : '#ff3d6e'; g.font = `74px ${FONT}`; g.fillText(vote > 0 ? 'YOU' : 'RIVAL', W / 2, 70);
    }
    j.pt.needsUpdate = true;
  };
  ['TECHNIQUE', 'VARIETY', 'SHOW'].forEach((l, i) => { judges[i].label = l; drawPanel(judges[i], l, 0); });

  // ---- crowd (instanced)
  const people = [];
  const cloth = [0x1b1c24, 0x2a2e3a, 0x7a1f2e, 0x1f4d7a, 0x3a3a3a, 0x8a6a1b, 0x1f6d55, 0x5b2bd6, 0xd9d9df, 0xb5152f, 0x22445a, 0xe07a1a];
  const skins = [0xe0b08c, 0xc58c62, 0x8c5b3d, 0x74492f, 0xdba27c, 0xf0c8a0];
  const rows = low ? 3 : 4;
  for (const side of [-1, 1]) {
    for (let r = 0; r < rows; r++) {
      const rad = 4.25 + r * 0.82, n = Math.floor(rad * 1.42 / 0.6);
      for (let i = 0; i < n; i++) {
        const th = (46 + (i + rnd(-0.25, 0.25) + (r % 2) * 0.5) / n * 82) * Math.PI / 180;
        const rr = rad + rnd(-0.12, 0.12);
        people.push({ x: side * Math.sin(th) * rr, z: Math.cos(th) * rr, y: r * 0.16 + (r > 1 ? 0.1 : 0), row: r });
      }
    }
  }
  for (const side of [-1, 1]) for (let i = 0; i < (low ? 5 : 9); i++) people.push({ x: side * rnd(2.9, 4.8), z: rnd(-7.0, -6.3), y: 0.05, row: 2 });
  const N = people.length;
  const cm = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 });
  const mk = (g) => { const m = new THREE.InstancedMesh(g, cm, N); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; scene.add(m); return m; };
  const cLegs = mk(new THREE.BoxGeometry(0.3, 0.84, 0.2).translate(0, 0.42, 0));
  const cTorso = mk(new THREE.CapsuleGeometry(0.17, 0.34, 4, 10).scale(1.15, 1, 0.75).translate(0, 1.12, 0));
  const cHead = mk(new THREE.SphereGeometry(0.115, 12, 9).translate(0, 1.6, 0));
  const armGeo = new THREE.CapsuleGeometry(0.05, 0.5, 3, 8).translate(0, -0.27, 0);
  const cArmL = mk(armGeo), cArmR = mk(armGeo);
  const phoneM = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }); phoneM.color.setRGB(2.4, 2.8, 3.4);
  const cPhone = new THREE.InstancedMesh(new THREE.BoxGeometry(0.07, 0.12, 0.012), phoneM, N); cPhone.frustumCulled = false; cPhone.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(cPhone);
  const tmpC = new THREE.Color();
  people.forEach((p, i) => {
    p.face = Math.atan2(-p.x, -p.z); p.ph = rnd(0.12); p.amp = rnd(0.6, 1.3); p.h = rnd(0.9, 1.08);
    p.arm = Math.random(); p.phone = Math.random() < 0.22; p.wave = rnd(Math.PI * 2);
    const top = tmpC.setHex(pick(cloth)).clone();
    cTorso.setColorAt(i, top); cArmL.setColorAt(i, top); cArmR.setColorAt(i, top);
    cLegs.setColorAt(i, tmpC.setHex(pick([0x14161e, 0x1b1d26, 0x22262f, 0x2b3550, 0x3a2f28])));
    cHead.setColorAt(i, tmpC.setHex(pick(skins)));
  });
  for (const m of [cLegs, cTorso, cHead, cArmL, cArmR]) m.instanceColor.needsUpdate = true;
  // 後ろの列が立つ台
  for (const side of [-1, 1]) for (let r = 2; r < rows; r++) {
    const rad = 4.25 + r * 0.82;
    for (let i = 0; i < 6; i++) { const th = (52 + i * 14) * Math.PI / 180; const b = addBox(1.3, r * 0.16 + 0.1, 0.9, std(0x2a2016, 0.95), side * Math.sin(th) * rad, (r * 0.16 + 0.1) / 2, Math.cos(th) * rad); b.rotation.y = side * th; }
  }
  const mBody = new THREE.Matrix4(), mArm = new THREE.Matrix4(), mT = new THREE.Matrix4(), mR = new THREE.Matrix4(), mS = new THREE.Matrix4();
  const qY = new THREE.Quaternion(), qX = new THREE.Quaternion(), vP = new THREE.Vector3(), vS = new THREE.Vector3(), AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0), AZ = new THREE.Vector3(0, 0, 1);
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  function updateCrowd(beatF, hype, time) {
    for (let i = 0; i < N; i++) {
      const p = people[i];
      const b = Math.abs(Math.sin(Math.PI * (beatF + p.ph)));
      const jump = Math.pow(b, 1.6) * (0.035 + 0.16 * hype * hype) * p.amp;
      qY.setFromAxisAngle(AY, p.face + Math.sin(time * 0.7 + p.wave) * 0.12);
      vP.set(p.x, p.y + jump, p.z); vS.set(1, p.h, 1);
      mBody.compose(vP, qY, vS);
      cLegs.setMatrixAt(i, mBody); cTorso.setMatrixAt(i, mBody); cHead.setMatrixAt(i, mBody);
      // 腕: 盛り上がるほど上がる。人によって上げやすさが違う
      const up = clamp((hype * 1.5 + p.arm - 0.85) * 2.2, 0, 1);
      for (let s = 0; s < 2; s++) {
        const sx = s === 0 ? 0.25 : -0.25;
        const lift = up * (2.6 + 0.35 * Math.sin(Math.PI * 2 * beatF + p.wave + s)) + 0.12 * b;
        const a = (s === 1 || p.arm > 0.45) ? lift : lift * 0.25;
        qX.setFromAxisAngle(AX, -a);
        mT.makeTranslation(sx, 1.36, 0); mR.makeRotationFromQuaternion(qX);
        mArm.copy(mBody).multiply(mT).multiply(mR);
        (s === 0 ? cArmL : cArmR).setMatrixAt(i, mArm);
        if (s === 1) {
          if (p.phone && (up > 0.3 || p.arm > 0.9)) { mT.makeTranslation(0, -0.58, 0.02); mArm.multiply(mT); cPhone.setMatrixAt(i, mArm); }
          else cPhone.setMatrixAt(i, hidden);
        }
      }
    }
    for (const m of [cLegs, cTorso, cHead, cArmL, cArmR, cPhone]) m.instanceMatrix.needsUpdate = true;
  }

  // ---- props
  for (const [x, z, s] of [[-9.5, -9.6, 1.2], [-8.2, -9.9, 0.9], [9.4, -9.7, 1.1], [10.4, -8.6, 0.8], [-10.8, -6.8, 0.9]]) addBox(s, s, s, std(0x3a2c1c, 0.95), x, s / 2, z).rotation.y = rnd(1);
  for (const [x, z] of [[-11.5, -9.6], [11.8, -6.5], [-11.9, -2.5]]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.95, 16), std(0x16324a, 0.6, { metalness: 0.4 })); b.position.set(x, 0.475, z); scene.add(b); }

  // ---- dust
  {
    const M = low ? 160 : 420, pos = new Float32Array(M * 3);
    for (let i = 0; i < M; i++) { pos[i * 3] = rnd(-9, 9); pos[i * 3 + 1] = rnd(0.3, 7); pos[i * 3 + 2] = rnd(-10, 5); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pm = new THREE.PointsMaterial({ color: 0x9fb0d0, size: 0.035, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
    const pts = new THREE.Points(g, pm); pts.frustumCulled = false; scene.add(pts);
    state.dust = pts;
  }

  // ---- LED wall drawing
  const eq = new Float32Array(28);
  function drawScreen(dt) {
    const g = scrCtx, W = 768, H = 320, s = screen;
    const a = '#' + colA.getHexString(THREE.SRGBColorSpace), b = '#' + colB.getHexString(THREE.SRGBColorSpace);
    g.fillStyle = '#04050a'; g.fillRect(0, 0, W, H);
    g.save(); g.globalAlpha = 0.2 + 0.3 * state.beat; g.fillStyle = a;
    const off = (state.time * 90) % 96;
    for (let x = -H - 96; x < W + 96; x += 96) { g.beginPath(); g.moveTo(x + off, H); g.lineTo(x + off + 40, H); g.lineTo(x + off + 40 + H * 0.7, 0); g.lineTo(x + off + H * 0.7, 0); g.fill(); }
    g.restore();
    const n = eq.length, bw = W / n;
    for (let i = 0; i < n; i++) {
      const tgt = (0.25 + 0.75 * Math.abs(Math.sin(i * 1.7 + state.time * (3 + (i % 5))))) * (0.25 + 0.75 * state.beat) * (0.5 + 0.5 * state.hype + 0.2);
      eq[i] += (tgt - eq[i]) * 0.5;
      g.fillStyle = i % 2 ? a : b; g.globalAlpha = 0.85;
      const h = eq[i] * H * 0.36; g.fillRect(i * bw + 3, H - h, bw - 6, h);
    }
    g.globalAlpha = 1;
    g.fillStyle = 'rgba(4,5,10,0.55)'; g.fillRect(0, 54, W, 172);
    g.fillStyle = a; g.fillRect(0, 54, W, 4); g.fillStyle = b; g.fillRect(0, 222, W, 4);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (scrLogo && s.top === 'ORPHE CORE') { const lw = 176, lh = lw * scrLogo.height / scrLogo.width; g.drawImage(scrLogo, (W - lw) / 2, 28 - lh / 2, lw, lh); }
    else { g.font = `34px ${FONT}`; g.fillStyle = '#c9d6f0'; g.fillText(s.top, W / 2, 30); }
    const sc = 1 + 0.35 * s.pop;
    g.save(); g.translate(W / 2, 132); g.scale(sc, sc);
    let size = 138; g.font = `${size}px ${FONT}`;
    const tw = g.measureText(s.title).width; if (tw > W * 0.9) { size *= W * 0.9 / tw; g.font = `${size}px ${FONT}`; }
    g.shadowColor = a; g.shadowBlur = 24; g.fillStyle = '#ffffff'; g.fillText(s.title, 0, 6);
    g.restore();
    g.font = `40px ${FONT}`; g.fillStyle = b; g.fillText(s.sub, W / 2, 200);
    scrTex.needsUpdate = true;
  }

  // ---- per-frame
  const tmpV = new THREE.Vector3(), tmpQ = new THREE.Quaternion(), DOWN = new THREE.Vector3(0, -1, 0), white = new THREE.Color(0xffffff);
  const sightEnd = new THREE.Vector3(), sightDir = new THREE.Vector3();
  const sD1 = new THREE.Vector3(), sD2 = new THREE.Vector3(), sR = new THREE.Vector3(), sC1 = new THREE.Vector3(), sC2 = new THREE.Vector3(), sHit = { d: 0, t: 0 };
  /** 線分 p1-q1 と p2-q2 の最短距離 d と、そのときの p2-q2 上の位置 t（0..1）。 */
  function segSeg(p1, q1, p2, q2) {
    sD1.subVectors(q1, p1); sD2.subVectors(q2, p2); sR.subVectors(p1, p2);
    const a = sD1.dot(sD1), e = sD2.dot(sD2), f = sD2.dot(sR), EPS = 1e-8;
    let u = 0, t = 0;
    if (a > EPS && e > EPS) {
      const c = sD1.dot(sR), bb = sD1.dot(sD2), den = a * e - bb * bb;
      u = den > EPS ? clamp((bb * f - c * e) / den, 0, 1) : 0;
      t = (bb * u + f) / e;
      if (t < 0) { t = 0; u = clamp(-c / a, 0, 1); } else if (t > 1) { t = 1; u = clamp((bb - c) / a, 0, 1); }
    } else if (e > EPS) t = clamp(f / e, 0, 1);
    else if (a > EPS) u = clamp(-sD1.dot(sR) / a, 0, 1);
    sC1.copy(p1).addScaledVector(sD1, u); sC2.copy(p2).addScaledVector(sD2, t);
    sHit.d = sC1.distanceTo(sC2); sHit.t = t; return sHit;
  }
  const api = {
    judges, dj, key, screen, state, people,
    setTheme(name) { const t = THEMES[name] || THEMES.neutral; tgtA.setHex(t[0]); tgtB.setHex(t[1]); tgtC.setHex(t[2]); },
    /** 床の波紋。strength 0..1 */
    ripple(x, z, color, strength = 1) {
      const i = rippleNext++ % 6;
      FU.uRipple.value[i].set(x, z, 0, strength); FU.uRippleCol.value[i].set(color);
    },
    /** 足元の丸い影。i = 0,1,2 */
    blob(i, x, z, radius, strength) { FU.uBlob.value[i].set(x, z, radius, strength); },
    setScreen(patch) { Object.assign(screen, patch); if (patch.title) screen.pop = 1; },
    setJudge(i, vote) { judges[i].vote = vote; drawPanel(judges[i], judges[i].label, vote); },
    resetJudges() { judges.forEach((j, i) => { j.vote = 0; j.k = 0; drawPanel(j, j.label, 0); }); },
    /**
     * s: { time, beatF（曲頭からの拍。小数）, hype 0..1, mode 'sweep'|'focus'|'power'|'freeze'|'judge',
     *      focus: Vector3（注目するダンサーの位置）, flash 0..1 }
     */
    update(dt, s) {
      state.time = s.time; state.hype = s.hype; state.mode = s.mode;
      const bp = s.beatF - Math.floor(s.beatF);
      state.beat = s.playing ? Math.exp(-bp * 4.2) : 0.25 + 0.15 * Math.sin(s.time * 2);
      const kL = 1 - Math.exp(-dt * 4);
      colA.lerp(tgtA, kL); colB.lerp(tgtB, kL); colC.lerp(tgtC, kL);
      FU.uTime.value = s.time; FU.uBeat.value = state.beat; FU.uHype.value = s.hype;
      for (const r of FU.uRipple.value) if (r.z >= 0) { r.z += dt; if (r.z > 1.2) r.z = -1; }
      // ライト
      state.focus.lerp(s.focus, 1 - Math.exp(-dt * 6));
      key.target.position.set(state.focus.x, 0.6, state.focus.z);
      key.intensity = (s.mode === 'freeze' ? 4.3 : 5.0) * (1 - 0.6 * (s.dim || 0));
      FU.uSpot.value.set(state.focus.x, state.focus.z, 2.3, 0.75 * (1 - 0.6 * (s.dim || 0)));
      rimL.color.copy(colA); rimR.color.copy(colB);
      rimL.intensity = rimR.intensity = 4 + 3 * state.beat + 2 * s.hype;
      rimL.target.position.set(state.focus.x, 0.8, state.focus.z); rimR.target.position.copy(rimL.target.position);
      wallLight.color.copy(colC); wallLight.intensity = 18 + 26 * state.beat;
      hemi.intensity = 0.5 + 0.15 * s.hype;
      stripMat.color.copy(colA).multiplyScalar(1.2 + 2.4 * state.beat);
      for (const c of cones) { const k = 1 + 0.12 * state.beat; c.c.scale.set(k, 1, k); c.ringM.color.copy(c.sx < 0 ? colA : colB).multiplyScalar(0.8 + 2.6 * state.beat); }
      for (const n of neons) { const f = Math.sin(s.time * 31 + n.flick) > 0.985 ? 0.4 : 1; n.m.material.color.setScalar(n.base * f * (0.85 + 0.25 * state.beat)); }
      for (const p of platters) p.rotation.y -= dt * 3.5;
      // ムービングヘッド
      const nb = beams.length;
      for (const b of beams) {
        const i = b.i, ph = i / nb * Math.PI * 2;
        let inten = 0.5 + 0.5 * state.beat;
        if (s.mode === 'sweep') {
          const a = s.time * 0.35 + ph, R = 3.2 + 1.6 * Math.sin(s.time * 0.27 + i);
          b.tgt.set(Math.cos(a) * R, 0, Math.sin(a) * R - 0.5);
          b.col.copy(i % 2 ? colA : colB); inten *= 0.8;
        } else if (s.mode === 'focus') {
          if (i % 2 === 0) { const a = s.time * 0.9 + ph; b.tgt.set(s.focus.x + Math.cos(a) * 1.5, 0, s.focus.z + Math.sin(a) * 1.5); }
          else { const a = Math.sin(s.time * 0.5 + i) * 0.9; b.tgt.set((i % 4 === 1 ? -1 : 1) * (4.6 + Math.sin(s.time * 0.7 + i)), 0, a * 3 - 0.5); }
          b.col.copy(i % 3 === 0 ? colC : i % 2 ? colA : colB);
        } else if (s.mode === 'power') {
          const a = s.time * 3.2 * (i % 2 ? 1 : -1) + ph, R = 2.1 + 0.8 * Math.sin(s.time * 2 + i);
          b.tgt.set(s.focus.x + Math.cos(a) * R, 0, s.focus.z + Math.sin(a) * R);
          b.col.copy(i % 2 ? colA : colB); inten = 0.4 + 0.65 * (Math.floor(s.beatF * 2 + i) % 2);
        } else if (s.mode === 'freeze') {
          // ダンサーの後ろに扇形に立てる（上から重ねると白く飛んで姿が見えなくなる）
          b.tgt.set(s.focus.x + Math.cos(ph) * 1.5, 0, s.focus.z - 0.55 - Math.abs(Math.sin(ph)) * 1.1);
          b.col.copy(white).lerp(i % 2 ? colA : colB, 0.45); inten = 0.9;
        } else {                                  // judge: ジャッジ席を照らす
          b.tgt.set((i % 3 - 1) * 1.4 + Math.sin(s.time * 2 + i) * 0.4, 0, -5.2 + Math.cos(s.time * 1.7 + i) * 0.3);
          b.col.copy(white).lerp(colC, 0.5); inten = 0.7 + 0.5 * Math.sin(s.time * 12 + i);
        }
        b.cur.lerp(b.tgt, 1 - Math.exp(-dt * (s.mode === 'freeze' ? 14 : 5)));
        tmpV.subVectors(b.cur, b.pos);
        const len = tmpV.length(); tmpV.divideScalar(len);
        tmpQ.setFromUnitVectors(DOWN, tmpV); b.cone.quaternion.copy(tmpQ);
        const spread = s.mode === 'freeze' ? 0.5 : s.mode === 'power' ? 0.62 : 0.9;
        b.cone.scale.set(spread * len / BEAM_LEN, len / BEAM_LEN, spread * len / BEAM_LEN);
        inten *= (1 - 0.75 * (s.dim || 0)) * (0.75 + 0.5 * s.hype);
        // カメラからダンサーへの視線を光の筒が横切るときは弱める（加算の光が重なると画面全体が白くかすむ）
        if (s.cam) {
          sightEnd.set(state.focus.x, 0.7, state.focus.z); sightDir.subVectors(s.cam, sightEnd).normalize(); sightEnd.addScaledVector(sightDir, 0.35);
          const hit = segSeg(s.cam, sightEnd, b.pos, b.cur);
          const rAt = Math.max(0.18, spread * len / BEAM_LEN * hit.t);
          const g = clamp((hit.d / rAt - 0.55) / 1.0, 0, 1);
          inten *= 0.2 + 0.8 * g * g * (3 - 2 * g);
        }
        b.m.uniforms.uColor.value.copy(b.col); b.m.uniforms.uInt.value = 0.62 * inten;
        b.lensM.color.copy(b.col).multiplyScalar(3 * inten + 0.4);
        b.pool.position.x = b.cur.x; b.pool.position.z = b.cur.z; b.pool.scale.setScalar(spread * len / BEAM_LEN * 1.05);
        b.poolM.color.copy(b.col).multiplyScalar(0.085 * inten);
      }
      // 観客・DJ・ジャッジ
      updateCrowd(s.playing ? s.beatF : s.time * 0.8, s.hype, s.time);
      const bounce = s.playing ? Math.exp(-bp * 3) : 0.3 + 0.3 * Math.sin(s.time * 3);
      poseDJ(dj.target, bounce, Math.sin(s.beatF * Math.PI * 4), s.hype); dj.apply(dt);
      judges.forEach((j, i) => {
        j.k += ((j.vote !== 0 ? 1 : 0) - j.k) * (1 - Math.exp(-dt * 9));
        // ジャッジはカメラの方を向いて座る。プレイヤー側（画面の左＝ -X）はジャッジ自身の右手側
        poseJudge(j.d.target, bounce * 0.5 * (1 + (i % 2)), j.vote > 0 ? -1 : j.vote < 0 ? 1 : 0, j.k); j.d.apply(dt);
      });
      if (state.dust) { state.dust.rotation.y += dt * 0.01; state.dust.position.y = Math.sin(s.time * 0.2) * 0.2; }
      // LED ウォール
      screen.pop = Math.max(0, screen.pop - dt * 4);
      screen.acc += dt;
      if (screen.acc > (low ? 0.2 : 0.045)) { screen.acc = 0; drawScreen(dt); }
    },
  };
  api.setTheme('neutral');
  return api;
}
