// figures.js — 選手（コードで組んだ関節つきの人形）とその姿勢。
//
//   人形は -z を向いて立つ（キッカーがゴールを向く向き）。左 = -x、右 = +x。添字 0 = 左、1 = 右。
//   関節の向き:
//     hip / shoulder の rotation.x > 0 で手足が前（-z）へ振れる
//     knee の rotation.x < 0 ですねが後ろへ曲がる、elbow の rotation.x > 0 で前腕が上がる
//     rotation.z は生の値（左の手足を外へ開くのは負、右は正）
//     torsoX > 0 で上体が後ろへ反る
import * as THREE from 'three';
import { createShoe, createShoeMaterial, logoTexture, SHOE_ANKLE } from './brand.js';

export const HIP_Y = 0.92;
const THIGH = 0.45, SHIN = 0.43, UPPER = 0.29, FORE = 0.27;
const SHOE_LEN = 0.3, SHOE_DROP = 0.082;      // ORPHE のシューズの長さ [m] と、足首の関節から靴底までの高さ
// もとの人形は足首の関節が地面の高さにあり、スパイクは芝に埋まって見えない。シューズを履かせた人形は、靴底が芝に乗るように体ごと少し上げる
const SHOE_LIFT = 0.086;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
/** (dx, dz) の方を向く rotation.y */
export const faceDir = (dx, dz) => Math.atan2(-dx, -dz);

// ---------------------------------------------------------------- poses
export function newPose() {
  return {
    hipsY: HIP_Y, hipsRx: 0, hipsRy: 0, hipsRz: 0, torsoX: 0, torsoY: 0, torsoZ: 0, headX: 0, headY: 0,
    leg: [0, 0, 0, 0, 0, 0, 0, 0],   // [hipX, hipZ, knee, ankle] ×（左, 右）
    arm: [0, 0, 0, 0, 0, 0],         // [shoulderX, shoulderZ, elbow] ×（左, 右）
  };
}
const SCALARS = ['hipsY', 'hipsRx', 'hipsRy', 'hipsRz', 'torsoX', 'torsoY', 'torsoZ', 'headX', 'headY'];
export function lerpPose(out, a, b, t) {
  for (const k of SCALARS) out[k] = lerp(a[k], b[k], t);
  for (let i = 0; i < 8; i++) out.leg[i] = lerp(a.leg[i], b.leg[i], t);
  for (let i = 0; i < 6; i++) out.arm[i] = lerp(a.arm[i], b.arm[i], t);
  return out;
}
export function copyPose(out, a) { return lerpPose(out, a, a, 0); }
/** 左右を入れ替える（左足で蹴るときなど）。 */
export function mirrorPose(P) {
  for (let i = 0; i < 4; i++) { const t = P.leg[i]; P.leg[i] = P.leg[i + 4]; P.leg[i + 4] = t; }
  for (let i = 0; i < 3; i++) { const t = P.arm[i]; P.arm[i] = P.arm[i + 3]; P.arm[i + 3] = t; }
  P.leg[1] = -P.leg[1]; P.leg[5] = -P.leg[5]; P.arm[1] = -P.arm[1]; P.arm[4] = -P.arm[4];
  P.hipsRy = -P.hipsRy; P.hipsRz = -P.hipsRz; P.torsoY = -P.torsoY; P.torsoZ = -P.torsoZ; P.headY = -P.headY;
  return P;
}
// 短い書き方: { y, rx, ry, rz, tx, ty, tz, hx, hy, L:[4], R:[4], aL:[3], aR:[3] }
function mk(o) {
  const P = newPose();
  if (o.y !== undefined) P.hipsY = o.y;
  P.hipsRx = o.rx || 0; P.hipsRy = o.ry || 0; P.hipsRz = o.rz || 0;
  P.torsoX = o.tx || 0; P.torsoY = o.ty || 0; P.torsoZ = o.tz || 0; P.headX = o.hx || 0; P.headY = o.hy || 0;
  if (o.L) for (let i = 0; i < 4; i++) P.leg[i] = o.L[i];
  if (o.R) for (let i = 0; i < 4; i++) P.leg[4 + i] = o.R[i];
  if (o.aL) for (let i = 0; i < 3; i++) P.arm[i] = o.aL[i];
  if (o.aR) for (let i = 0; i < 3; i++) P.arm[3 + i] = o.aR[i];
  return P;
}
function sampleKeys(P, keys, u) {
  if (u <= keys[0][0]) return copyPose(P, keys[0][1]);
  for (let i = 1; i < keys.length; i++) {
    if (u <= keys[i][0]) {
      const a = keys[i - 1], b = keys[i];
      return lerpPose(P, a[1], b[1], smooth((u - a[0]) / (b[0] - a[0])));
    }
  }
  return copyPose(P, keys[keys.length - 1][1]);
}

const _tmpA = newPose(), _tmpB = newPose();

/** 蹴る前の構え。軽く弾みながら待つ。 */
export function poseReady(P, t, tense = 0) {
  const b = Math.sin(t * 3.1), b2 = Math.sin(t * 1.3);
  P.hipsY = HIP_Y - 0.035 - 0.012 * b - 0.04 * tense; P.hipsRx = 0; P.hipsRy = 0.05 * b2; P.hipsRz = 0.02 * b2;
  P.torsoX = -0.1 - 0.12 * tense; P.torsoY = -0.04 * b2; P.torsoZ = -0.02 * b2; P.headX = 0.05; P.headY = 0;
  P.leg[0] = 0.22 + 0.2 * tense; P.leg[1] = -0.07; P.leg[2] = -0.36 - 0.03 * b - 0.3 * tense; P.leg[3] = 0.14 + 0.1 * tense;
  P.leg[4] = 0.16 + 0.2 * tense; P.leg[5] = 0.07; P.leg[6] = -0.3 + 0.03 * b - 0.3 * tense; P.leg[7] = 0.14 + 0.1 * tense;
  P.arm[0] = 0.12 + 0.05 * b; P.arm[1] = -0.2; P.arm[2] = 0.45 + 0.2 * tense;
  P.arm[3] = 0.08 - 0.05 * b; P.arm[4] = 0.2; P.arm[5] = 0.45 + 0.2 * tense;
  return P;
}
/** 走る。phi は 1 歩で π 進む。k = 力の入り方 0..1。 */
export function poseRun(P, phi, k, lean = 0.14) {
  for (let s = 0; s < 2; s++) {
    const p = phi + s * Math.PI;
    const o = s * 4;
    P.leg[o] = (0.2 + 0.85 * Math.sin(p)) * k;
    P.leg[o + 1] = 0;
    P.leg[o + 2] = -(0.12 + (0.2 + 1.5 * Math.pow(Math.max(0, Math.cos(p + 0.45)), 1.4)) * k);
    P.leg[o + 3] = (0.12 - 0.5 * Math.max(0, -Math.sin(p))) * k;
    const q = p + Math.PI;
    const a = s * 3;
    P.arm[a] = lerp(0.0, 0.05 + 0.85 * Math.sin(q), k);
    P.arm[a + 1] = (s === 0 ? -1 : 1) * 0.1;
    P.arm[a + 2] = lerp(0.3, 1.35 + 0.35 * Math.sin(q), k);
  }
  P.torsoX = -lean; P.torsoY = 0.16 * k * Math.sin(phi); P.torsoZ = 0;
  P.hipsRx = 0; P.hipsRy = -0.12 * k * Math.sin(phi); P.hipsRz = 0;
  P.hipsY = HIP_Y - 0.035 * k + 0.04 * k * Math.cos(2 * phi + 0.5);
  P.headX = lean * 0.6; P.headY = 0;
  return P;
}
// 右足で蹴る。u: 0 構え → 0.3 振りかぶり → 0.44 インパクト → 0.62 振り抜き → 1 着地
const KICK = [
  [0.0, mk({ y: 0.89, tx: -0.12, L: [0.3, -0.06, -0.4, 0.12], R: [-0.2, 0.05, -0.45, 0], aL: [0.3, -0.3, 0.5], aR: [-0.2, 0.3, 0.5] })],
  [0.3, mk({ y: 0.86, ry: -0.38, tx: -0.04, ty: -0.28, tz: -0.1, hx: -0.12, L: [0.5, -0.1, -0.55, 0.18], R: [-1.05, 0.14, -1.8, -0.3], aL: [1.0, -1.2, 0.3], aR: [-1.0, 0.6, 0.35] })],
  [0.44, mk({ y: 0.87, ry: 0.22, tx: 0.1, ty: 0.3, tz: -0.06, hx: -0.22, L: [0.12, -0.1, -0.28, 0.1], R: [0.62, 0.04, -0.1, -0.6], aL: [-0.3, -1.05, 0.3], aR: [0.55, 0.5, 0.5] })],
  [0.62, mk({ y: 1.0, ry: 0.42, tx: 0.18, ty: 0.42, hx: -0.15, L: [-0.25, -0.06, -0.12, -0.4], R: [1.5, -0.12, -0.3, -0.35], aL: [-0.75, -0.85, 0.4], aR: [1.0, 0.42, 0.7] })],
  [1.0, mk({ y: 0.9, tx: -0.06, L: [0.3, -0.06, -0.35, 0.12], R: [0.12, 0.06, -0.55, 0.1], aL: [0.1, -0.25, 0.45], aR: [0.2, 0.25, 0.45] })],
];
export const KICK_IMPACT_U = 0.44;
/** キック。u = 0..1、foot = 0（左）/ 1（右）。 */
export function poseKick(P, u, foot = 1) {
  sampleKeys(P, KICK, u);
  if (foot === 0) mirrorPose(P);
  return P;
}
/** 両手を上げて跳ねる（ゴール！）。 */
export function poseCelebrate(P, t) {
  const j = Math.abs(Math.sin(t * 5.2));
  const sw = Math.sin(t * 10.4);
  P.hipsY = HIP_Y - 0.06 + 0.26 * j; P.hipsRx = 0; P.hipsRy = 0.12 * Math.sin(t * 2.6); P.hipsRz = 0;
  P.torsoX = 0.12; P.torsoY = 0; P.torsoZ = 0.05 * sw; P.headX = 0.25; P.headY = 0;
  const kn = 0.55 * (1 - j);
  P.leg[0] = 0.25 + kn * 0.6; P.leg[1] = -0.14; P.leg[2] = -0.2 - kn * 1.3; P.leg[3] = 0.1 - 0.5 * j;
  P.leg[4] = 0.25 + kn * 0.6; P.leg[5] = 0.14; P.leg[6] = -0.2 - kn * 1.3; P.leg[7] = 0.1 - 0.5 * j;
  P.arm[0] = 2.75 + 0.15 * sw; P.arm[1] = -0.45; P.arm[2] = 0.25 + 0.3 * (1 - j);
  P.arm[3] = 2.75 - 0.15 * sw; P.arm[4] = 0.45; P.arm[5] = 0.25 + 0.3 * (1 - j);
  return P;
}
const FIST = mk({ y: 0.84, tx: -0.2, ty: 0.25, hx: 0.1, L: [0.55, -0.12, -0.8, 0.25], R: [0.1, 0.12, -0.5, 0.2], aL: [0.3, -0.35, 1.0], aR: [1.3, 0.25, 2.1] });
/** こぶしを握るガッツポーズ（セーブしたとき・CPU が決めたとき）。 */
export function poseFist(P, t) {
  copyPose(P, FIST);
  const p = Math.sin(t * 9) * Math.exp(-t * 1.2);
  P.arm[3] += 0.25 * p; P.arm[5] += 0.3 * p; P.hipsY += 0.02 * p;
  return P;
}
const HEAD_IN_HANDS = mk({ y: 0.9, tx: -0.22, hx: -0.5, L: [0.2, -0.1, -0.3, 0.1], R: [0.12, 0.1, -0.25, 0.1], aL: [2.5, -0.55, 2.25], aR: [2.5, 0.55, 2.25] });
/** 頭をかかえる（外した・止められた）。 */
export function poseDejected(P, t) {
  copyPose(P, HEAD_IN_HANDS);
  const s = Math.sin(t * 1.7);
  P.torsoX += 0.05 * s; P.hipsRy = 0.1 * s; P.torsoZ = 0.04 * s;
  return P;
}
/** キーパーの構え。sway = 左右のステップ（-1..1）、tense = 蹴られる直前の沈み込み。 */
export function poseKeeperReady(P, t, tense = 0, wave = 0) {
  const b = Math.abs(Math.sin(t * 4.2));
  P.hipsY = 0.8 - 0.07 * tense + 0.03 * b; P.hipsRx = 0; P.hipsRy = 0; P.hipsRz = 0;
  P.torsoX = -0.3 - 0.08 * tense; P.torsoY = 0; P.torsoZ = 0; P.headX = 0.25; P.headY = 0;
  const kn = 0.62 + 0.25 * tense - 0.1 * b;
  P.leg[0] = 0.5 + 0.1 * tense; P.leg[1] = -0.3; P.leg[2] = -kn * 1.45; P.leg[3] = 0.42;
  P.leg[4] = 0.5 + 0.1 * tense; P.leg[5] = 0.3; P.leg[6] = -kn * 1.45; P.leg[7] = 0.42;
  const w = wave * Math.sin(t * 6.5);
  P.arm[0] = 0.55 + 0.3 * w; P.arm[1] = -1.0 - 0.3 * wave - 0.25 * w; P.arm[2] = 0.55 - 0.3 * wave;
  P.arm[3] = 0.55 - 0.3 * w; P.arm[4] = 1.0 + 0.3 * wave - 0.25 * w; P.arm[5] = 0.55 - 0.3 * wave;
  return P;
}
/** 壁の選手。jumpU = 0..1（跳んでいる間）。 */
export function poseWall(P, t, jump = 0, seed = 0) {
  const s = Math.sin(t * 1.9 + seed * 5.1);
  P.hipsY = HIP_Y - 0.02; P.hipsRx = 0; P.hipsRy = 0.05 * s; P.hipsRz = 0;
  P.torsoX = -0.06 - 0.1 * jump; P.torsoY = 0.04 * s; P.torsoZ = 0; P.headX = 0.1 + 0.25 * jump; P.headY = 0;
  P.leg[0] = 0.08; P.leg[1] = -0.04; P.leg[2] = -0.14 + 0.1 * jump; P.leg[3] = 0.06 - 0.5 * jump;
  P.leg[4] = 0.08; P.leg[5] = 0.04; P.leg[6] = -0.14 + 0.1 * jump; P.leg[7] = 0.06 - 0.5 * jump;
  // 両手は体の前で組む
  P.arm[0] = 0.3; P.arm[1] = 0.22; P.arm[2] = 0.5;
  P.arm[3] = 0.3; P.arm[4] = -0.22; P.arm[5] = 0.5;
  return P;
}

// ---------------------------------------------------------------- figure
const geoCache = new Map();
const cached = (key, make) => { if (!geoCache.has(key)) geoCache.set(key, make()); return geoCache.get(key); };
const limbGeo = (rTop, rBot, len) => cached(`l${rTop}:${rBot}:${len}`, () => new THREE.CylinderGeometry(rTop, rBot, len, 12, 1).translate(0, -len / 2, 0));
const ballGeo = (r) => cached(`b${r}`, () => new THREE.SphereGeometry(r, 16, 12));
const boxGeo = (w, h, d) => cached(`x${w}:${h}:${d}`, () => new THREE.BoxGeometry(w, h, d));
const capGeo = (r, len) => cached(`c${r}:${len}`, () => new THREE.CapsuleGeometry(r, len, 6, 14));

function numberTexture(text, fg, bg) {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = fg; ctx.font = '118px "Bebas Neue", "Arial Narrow", Impact, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, 64, 70);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const css = (hex) => '#' + new THREE.Color(hex).getHexString();
const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _down = new THREE.Vector3(0, -1, 0);

export class Figure {
  /**
   * top / shorts / socks / boots / hair / skin: 色。number: 背番号。gloves: キーパーグローブの色（なければ素手）。
   * trim: 袖と肩の差し色。
   * orpheShoes: true で、スパイクの代わりに ORPHE のシューズ CG を履かせる（左右あり。足首の動きについていく）。
   *   データが読み込めていないときは、ふつうのスパイクのまま。
   */
  constructor({ skin = 0xd9a47f, top = 0x18c8f0, trim = 0x0a1a4a, shorts = 0x0a1a4a, socks = 0xf2f5fa, boots = 0x111318, hair = 0x1c1410, number = '', numberColor = 0xffffff, gloves = null, longSleeve = false, orpheShoes = false } = {}) {
    const mat = (color, roughness = 0.62) => new THREE.MeshStandardMaterial({ color, roughness });
    const mSkin = mat(skin, 0.55), mTop = mat(top, 0.72), mTrim = mat(trim, 0.72), mShorts = mat(shorts, 0.72), mSocks = mat(socks, 0.75), mBoots = mat(boots, 0.35), mHair = mat(hair, 0.9);
    const mGlove = gloves !== null ? mat(gloves, 0.5) : null;
    const add = (parent, geo, material, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => {
      const m = new THREE.Mesh(geo, material);
      m.position.set(x, y, z); m.scale.set(sx, sy, sz);
      m.castShadow = true;
      parent.add(m);
      return m;
    };
    this.group = new THREE.Group();      // 位置と、体ごとの傾き（キーパーの横っ飛び）
    this.root = new THREE.Group();       // 向き
    this.group.add(this.root);
    this.hips = new THREE.Group();
    this.root.add(this.hips);
    add(this.hips, ballGeo(0.13), mShorts, 0, -0.01, 0, 1.28, 0.86, 0.95);
    this.torso = new THREE.Group();
    this.hips.add(this.torso);
    add(this.torso, capGeo(0.128, 0.26), mTop, 0, 0.275, 0, 1.24, 1, 0.76);
    add(this.torso, ballGeo(0.07), mTrim, -0.19, 0.5, 0, 1.0, 0.8, 1.0);
    add(this.torso, ballGeo(0.07), mTrim, 0.19, 0.5, 0, 1.0, 0.8, 1.0);
    add(this.torso, limbGeo(0.046, 0.054, 0.1), mSkin, 0, 0.61, 0);
    if (number) {
      const nm = new THREE.Mesh(cached('num', () => new THREE.PlaneGeometry(0.2, 0.2)),
        new THREE.MeshStandardMaterial({ map: numberTexture(number, css(numberColor), css(top)), roughness: 0.75 }));
      nm.position.set(0, 0.33, 0.099);      // 背中（+z 側）
      this.torso.add(nm);
    }
    this.head = new THREE.Group();
    this.head.position.y = 0.6;
    this.torso.add(this.head);
    add(this.head, ballGeo(0.105), mSkin, 0, 0.115, 0, 0.94, 1.12, 1.0);
    add(this.head, ballGeo(0.109), mHair, 0, 0.14, 0.022, 0.96, 1.02, 1.0);
    this.shoulder = []; this.elbow = []; this.hand = [];
    this.hip = []; this.knee = []; this.ankle = [];
    this.shoes = [];                     // ORPHE のシューズ（履いていなければ空）
    this.shoeMaterial = orpheShoes ? createShoeMaterial() : null;
    for (let s = 0; s < 2; s++) {
      const sx = s === 0 ? -1 : 1;
      const sh = new THREE.Group();
      sh.position.set(sx * 0.2, 0.5, 0);
      this.torso.add(sh);
      // 袖（半袖は上腕の半分まで）
      if (longSleeve) add(sh, limbGeo(0.05, 0.04, UPPER), mTop);
      else { add(sh, limbGeo(0.042, 0.036, UPPER), mSkin); add(sh, limbGeo(0.054, 0.05, 0.15), mTop); }
      const el = new THREE.Group();
      el.position.y = -UPPER;
      sh.add(el);
      add(el, ballGeo(0.038), longSleeve ? mTop : mSkin);
      add(el, limbGeo(0.037, 0.03, FORE), longSleeve ? mTop : mSkin);
      const hand = new THREE.Group();
      hand.position.y = -FORE;
      el.add(hand);
      if (mGlove) {
        add(hand, boxGeo(0.105, 0.15, 0.055), mGlove, 0, -0.065, 0);
        add(hand, boxGeo(0.03, 0.07, 0.045), mGlove, sx * 0.062, -0.04, -0.01);
        add(hand, limbGeo(0.04, 0.04, 0.05), mTrim, 0, 0.02, 0);
      } else add(hand, ballGeo(0.04), mSkin, 0, -0.035, 0, 0.9, 1.25, 0.7);
      this.shoulder.push(sh); this.elbow.push(el); this.hand.push(hand);

      const hp = new THREE.Group();
      hp.position.set(sx * 0.1, -0.03, 0);
      this.hips.add(hp);
      add(hp, limbGeo(0.07, 0.05, THIGH), mSkin);
      add(hp, limbGeo(0.086, 0.079, 0.23), mShorts);
      const kn = new THREE.Group();
      kn.position.y = -THIGH;
      hp.add(kn);
      add(kn, ballGeo(0.05), mSkin);
      add(kn, limbGeo(0.052, 0.036, SHIN), mSocks);         // ソックス（すね当て込みで少し太い）
      const an = new THREE.Group();
      an.position.y = -SHIN;
      kn.add(an);
      // 足: ORPHE のシューズ（つま先を -z へ向け、足首の穴を足首の関節に合わせる）か、ふつうのスパイク
      const shoe = orpheShoes ? createShoe(s === 0 ? 'L' : 'R', { length: SHOE_LEN, material: this.shoeMaterial }) : null;
      if (shoe) {
        shoe.rotation.y = Math.PI;
        shoe.position.set(sx * SHOE_ANKLE.x * SHOE_LEN, -SHOE_DROP, SHOE_ANKLE.z * SHOE_LEN);
        an.add(shoe);
        this.shoes.push(shoe);
      } else {
        add(an, capGeo(0.04, 0.15), mBoots, 0, -0.035, -0.065).rotation.x = Math.PI / 2;
        add(an, boxGeo(0.07, 0.015, 0.2), mTrim, 0, -0.072, -0.06);
      }
      this.hip.push(hp); this.knee.push(kn); this.ankle.push(an);
    }
    this.pose = newPose();
    this.armLock = [false, false];
    this.lift = this.shoes.length === 2 ? SHOE_LIFT : 0;
  }
  apply(P) {
    this.hips.position.y = P.hipsY + this.lift;
    this.hips.rotation.set(P.hipsRx, P.hipsRy, P.hipsRz);
    this.torso.rotation.set(P.torsoX, P.torsoY, P.torsoZ);
    this.head.rotation.set(P.headX, P.headY, 0);
    for (let s = 0; s < 2; s++) {
      const o = s * 4;
      this.hip[s].rotation.set(P.leg[o], 0, P.leg[o + 1]);
      this.knee[s].rotation.x = P.leg[o + 2];
      this.ankle[s].rotation.x = P.leg[o + 3];
      const a = s * 3;
      if (!this.armLock[s]) this.shoulder[s].rotation.set(P.arm[a], 0, P.arm[a + 1]);
      this.elbow[s].rotation.x = P.arm[a + 2];
    }
  }
  /** 腕 s を torso の座標系で dir の向きへ伸ばす（キーパーが手を伸ばすとき）。 */
  pointArm(s, dir, bend = 0.1) {
    this.armLock[s] = true;
    _q.setFromUnitVectors(_down, _v.copy(dir).normalize());
    this.shoulder[s].quaternion.copy(_q);
    this.elbow[s].rotation.x = bend;
  }
  releaseArms() { this.armLock[0] = this.armLock[1] = false; }
  /** シューズのソールの光り方（0 = 消灯）。color は [r, g, b]（省略で前のまま）。ORPHE のシューズを履いていなければ何もしない。 */
  setShoeGlow(k, color) {
    if (!this.shoeMaterial) return;
    this.shoeMaterial.userData.glowK.value = k;
    if (color) this.shoeMaterial.userData.glow.setRGB(color[0], color[1], color[2]);
  }
  setVisible(v) { this.group.visible = v; }
  place(x, y, z, yaw) { this.group.position.set(x, y, z); this.group.rotation.set(0, 0, 0); this.root.rotation.y = yaw; }
  /** 足先（足 s）のワールド座標。 */
  footWorld(s, out) { return this.ankle[s].getWorldPosition(out); }
  handWorld(s, out) { return this.hand[s].getWorldPosition(out); }
}

// ---------------------------------------------------------------- keeper (sim の 2D 姿勢 → 人形)
const _kd = new THREE.Vector3();
const _kpA = newPose(), _kpB = newPose(), _kpOut = newPose();
const DIVE = mk({ y: 0, tx: 0.05, hx: 0.2, L: [0.1, -0.12, -0.25, -0.5], R: [0.35, 0.2, -0.85, -0.4], aL: [3.0, -0.15, 0.1], aR: [3.0, 0.15, 0.1] });
/**
 * fig をキーパーとして描く。pose = sim.keeperPose() の結果、t = アニメ用の時計。
 * opts: { tense, wave, sway }。キーパーは +z（キッカー側）を向く。
 */
export function applyKeeper(fig, pose, t, opts = {}) {
  const e = pose.e;
  const P = _kpOut;
  poseKeeperReady(_kpA, t, opts.tense || 0, opts.wave || 0);
  if (e <= 0) {
    fig.releaseArms();
    fig.place(pose.cx + (opts.sway || 0), 0, pose.z, Math.PI);
    fig.apply(_kpA);
    return;
  }
  // 体の軸（腰→手）へ体ごと傾ける。飛び始めは急に倒さない
  const tiltFull = Math.atan2(-pose.ax, pose.ay);
  const fallen = pose.fall || 0;
  const side = pose.dir || (pose.ax >= 0 ? 1 : -1);
  let tilt = tiltFull * smooth(Math.min(1, e * 1.5));
  if (pose.dir !== 0) tilt = lerp(tilt, -side * Math.PI * 0.5, smooth(fallen));
  copyPose(_kpB, DIVE);
  // 飛ぶ側の脚で踏み切り、反対の脚を引きつける
  if (side < 0) mirrorPose(_kpB);
  _kpB.hipsRy = -side * 0.35;
  lerpPose(P, _kpA, _kpB, smooth(Math.min(1, e * 1.8)));
  const k = smooth(Math.min(1, e * 1.8));
  P.hipsY = lerp(_kpA.hipsY, 0, k);
  // 腰の位置: sim の腰。手が届く長さに合わせて少し寄せる
  const reach = Math.hypot(pose.hx - pose.cx, pose.hy - pose.cy);
  const ARM_REACH = 1.12;
  const push = Math.max(0, reach - ARM_REACH);
  const gx = pose.cx + pose.ax * push, gy = pose.cy + pose.ay * push;
  fig.group.position.set(gx, lerp(0, Math.max(0.2, gy), k), pose.z);
  fig.group.rotation.set(0, 0, tilt);
  fig.root.rotation.y = Math.PI;
  fig.apply(P);
  // 両手を手の位置へ向ける（torso の座標系で）。group の傾きと root の向きを戻して計算する
  const shY = 0.5;
  const ct = Math.cos(-tilt), st = Math.sin(-tilt);
  for (let s = 0; s < 2; s++) {
    const sx = s === 0 ? -1 : 1;
    // ワールドでの腰→手
    const wx = pose.hx - fig.group.position.x, wy = pose.hy - fig.group.position.y;
    // 傾きを戻す
    let lx = wx * ct - wy * st, ly = wx * st + wy * ct;
    // root は y 軸まわりに π → x と z が反転
    lx = -lx;
    _kd.set(lx - sx * 0.2 + sx * 0.07, ly - shY - P.hipsY, -0.16);
    const d = _kd.length();
    const bend = clamp((0.62 - d) * 3.2, 0.08, 1.7);
    if (k > 0.25) fig.pointArm(s, _kd, bend); else fig.armLock[s] = false;
  }
}

// ---------------------------------------------------------------- first-person gloves
export function createGloves({ color = 0xf4f8ff, accent = 0x18c8f0, sleeve = 0xb6ff3c } = {}) {
  const group = new THREE.Group();
  const mGlove = new THREE.MeshStandardMaterial({ color, roughness: 0.5 });
  const mAccent = new THREE.MeshStandardMaterial({ color: accent, roughness: 0.5 });
  const mCuff = new THREE.MeshStandardMaterial({ color: 0x0a1020, roughness: 0.6 });
  const mSleeve = new THREE.MeshStandardMaterial({ color: sleeve, roughness: 0.75 });
  const markTex = logoTexture({ part: 'mark', color: '#0a0a0a', width: 256, padding: 0.04 });
  const mMark = markTex ? new THREE.MeshStandardMaterial({ map: markTex, transparent: true, alphaTest: 0.35, roughness: 0.5 }) : null;
  const markGeo = new THREE.PlaneGeometry(0.066, (0.066 * 192) / 352);
  const hands = [];
  for (let s = 0; s < 2; s++) {
    const sx = s === 0 ? -1 : 1;
    const hand = new THREE.Group();
    // 手のひらは +z（キッカー側）を向く。指は +y
    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.13, 0.05), mGlove);
    palm.castShadow = true;
    hand.add(palm);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.09, 0.012), mAccent);
    back.position.set(0, 0, -0.03);
    hand.add(back);
    // 手の甲に ORPHE のループのマーク（一人称で自分の目に入る面）
    if (mMark) {
      const mark = new THREE.Mesh(markGeo, mMark);
      mark.position.set(0, 0.004, -0.0368);
      mark.rotation.y = Math.PI;
      hand.add(mark);
    }
    for (let f = 0; f < 4; f++) {
      const fg = new THREE.Mesh(capGeo(0.0155, 0.07), mGlove);
      fg.position.set((f - 1.5) * 0.031, 0.105 + (f === 1 || f === 2 ? 0.012 : 0), 0.006);
      fg.rotation.z = -(f - 1.5) * 0.07;
      fg.rotation.x = 0.12;
      fg.castShadow = true;
      hand.add(fg);
    }
    const thumb = new THREE.Mesh(capGeo(0.018, 0.055), mGlove);
    thumb.position.set(-sx * 0.078, 0.02, 0.012);
    thumb.rotation.z = sx * 0.75;
    hand.add(thumb);
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.05, 0.06, 12), mCuff);
    cuff.position.y = -0.095;
    hand.add(cuff);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1, 12).translate(0, -0.5, 0), mSleeve);
    arm.castShadow = true;
    group.add(hand, arm);
    hands.push({ hand, arm, pos: new THREE.Vector3(), sx });
  }
  const _s = new THREE.Vector3(), _d = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _m = new THREE.Matrix4(), _z = new THREE.Vector3(), _x = new THREE.Vector3();
  const api = {
    group, hands,
    armThickness: 1,            // 袖の太さの倍率（一人称で画面をふさぐときに細くする）
    /**
     * head: 頭（カメラ）の位置、targetL / targetR: 両手の位置（ワールド）、up: 指先の向き。
     */
    update(head, targetL, targetR, fingerDir, k = 1) {
      const tg = [targetL, targetR];
      for (let s = 0; s < 2; s++) {
        const h = hands[s];
        h.pos.lerp(tg[s], k);
        h.hand.position.copy(h.pos);
        // 指先 = fingerDir、手のひら = +z
        _d.copy(fingerDir).normalize();
        _z.set(0, 0, 1).addScaledVector(_d, -_d.z).normalize();
        _x.crossVectors(_d, _z).normalize();
        _m.makeBasis(_x, _d, _z);
        h.hand.quaternion.setFromRotationMatrix(_m);
        // 腕: 肩（頭の下・少し外）から手首へ
        _s.set(head.x + h.sx * 0.21, head.y - 0.3, head.z - 0.12);
        const wrist = _z.copy(h.pos).addScaledVector(_d, -0.1);
        const len = _s.distanceTo(wrist);
        h.arm.position.copy(wrist);
        h.arm.scale.set(api.armThickness, len, api.armThickness);
        h.arm.quaternion.setFromUnitVectors(_up, _x.copy(wrist).sub(_s).normalize());
      }
    },
    snap(targetL, targetR) { hands[0].pos.copy(targetL); hands[1].pos.copy(targetR); },
  };
  return api;
}
