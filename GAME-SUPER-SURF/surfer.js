// surfer.js — サーファーとボード（コードで作るモデル）。
//
// ボードの座標: +x がノーズ（進む向き）、+y が上、+z が右のレール（岸側）。
// サーファーは波を向いて立つ（グーフィー＝右足が前。カメラは岸側の後ろから背中を見る）。
// レギュラー（左足が前）は、体だけを左右に反転して作る（Surfer.setMirror）。波はレフトのままなので、
// レギュラーは波に背を向けるバックサイドになる。姿勢の関数は、どちらのスタンスでも「体から見た」つま先側／かかと側で書く。
// 姿勢は「骨盤の位置と向き・足首と手の目標位置」で表し、脚と腕は 2 関節の IK で解く。
// こうしておくと、しゃがむ・傾く・パドルする・板をつかむ、を目標位置の補間だけで作れる。
import * as THREE from 'three';
import { stickerTexture } from './brand.js';

const lerp = (a, b, t) => a + (b - a) * t;
const THIGH = 0.45, SHIN = 0.45, UPPER = 0.3, FORE = 0.27, TORSO = 0.5, SH_W = 0.19, HIP_W = 0.1;

// ---------------------------------------------------------------- ボード
const BOARD_L = 1.92;
function boardHalfWidth(s) {   // s: 0 = テール, 1 = ノーズ
  const t = 0.07 + 0.93 * s;
  return 0.25 * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(t, 0.86))), 0.6) * (s < 0.04 ? 0.6 + 10 * s : 1);
}
function boardRocker(s) { const k = 2 * s - 1; return 0.075 * k * k * (k > 0 ? 1.7 : 0.7); }
function boardThick(s) { return 0.032 * (0.45 + 0.55 * Math.sin(Math.PI * Math.min(1, s * 1.05 + 0.02))); }

/**
 * ボードの面（top = デッキ / そうでなければボトム）に沿わせた帯。ロゴのステッカーを貼る。
 * x0 → x1 がテクスチャの左 → 右。デッキは岸側（+z）から見て、ボトムは下から見て、字が正しく読める向き。
 */
function boardSticker(tex, x0, x1, halfW, top) {
  const N = 10, pos = [], uv = [], idx = [], sgn = top ? 1 : -1;
  for (let i = 0; i <= N; i++) {
    const t = i / N, x = lerp(x0, x1, t), s = x / BOARD_L + 0.5;
    const y = boardRocker(s) + sgn * (boardThick(s) + 0.003);
    pos.push(x, y, -halfW, x, y, halfW);
    uv.push(t, top ? 1 : 0, t, top ? 0 : 1);
  }
  for (let i = 0; i < N; i++) {
    const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
    if (top) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    map: tex, transparent: true, roughness: 0.35, metalness: 0.05, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  }));
  mesh.renderOrder = 1;
  return mesh;
}

function makeBoard() {
  const g = new THREE.Group();
  const NS = 30, ring = [[0, 1], [0.62, 0.92], [0.93, 0.45], [1, 0], [0.9, -0.5], [0.55, -0.95], [0, -1]];
  const RN = ring.length * 2 - 2;
  const pos = [], col = [];
  const deck = new THREE.Color(0xf4f2ea), rail = new THREE.Color(0x22e3ff), bottom = new THREE.Color(0xff5a4d), stripe = new THREE.Color(0x0c1626);
  for (let i = 0; i <= NS; i++) {
    const s = i / NS, x = (s - 0.5) * BOARD_L, hw = boardHalfWidth(s), y0 = boardRocker(s);
    const th = 0.032 * (0.45 + 0.55 * Math.sin(Math.PI * Math.min(1, s * 1.05 + 0.02)));
    for (let k = 0; k < RN; k++) {
      const m = k < ring.length ? ring[k] : ring[RN - k];
      const side = k < ring.length ? 1 : -1;
      pos.push(x, y0 + m[1] * th, side * m[0] * hw);
      let c;
      if (m[1] > 0.8) c = (Math.abs(m[0]) < 0.14 || (s > 0.62 && s < 0.7)) ? stripe : deck;
      else if (m[1] > -0.6) c = rail;
      else c = bottom;
      col.push(c.r, c.g, c.b);
    }
  }
  const idx = [];
  for (let i = 0; i < NS; i++) for (let k = 0; k < RN; k++) {
    const a = i * RN + k, b = i * RN + (k + 1) % RN, c = a + RN, d = b + RN;
    idx.push(a, b, c, b, d, c);   // 表が外を向く順
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const body = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.05 }));
  g.add(body);
  // レールに沿って光る線（「バーチャル」の目印。ブルームでにじむ）
  const lp = [];
  for (const side of [1, -1]) for (let i = 1; i < NS; i++) {
    const s0 = i / NS, s1 = (i + 1) / NS;
    const p = (s) => [(s - 0.5) * BOARD_L, boardRocker(s) + 0.012, side * (boardHalfWidth(s) + 0.004)];
    const a = p(s0), b = p(s1);
    lp.push(a[0], a[1] - 0.012, a[2], b[0], b[1] - 0.012, b[2], a[0], a[1] + 0.012, a[2], b[0], b[1] - 0.012, b[2], b[0], b[1] + 0.012, b[2], a[0], a[1] + 0.012, a[2]);
  }
  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
  const glow = new THREE.Mesh(lg, new THREE.MeshBasicMaterial({ color: new THREE.Color(0.25, 1.9, 2.3), side: THREE.DoubleSide, fog: false }));
  g.add(glow);
  // フィン 3 枚
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0); finShape.lineTo(0.13, 0); finShape.quadraticCurveTo(0.06, -0.07, -0.05, -0.14); finShape.quadraticCurveTo(-0.01, -0.05, 0, 0);
  const finGeo = new THREE.ShapeGeometry(finShape);
  const finMat = new THREE.MeshStandardMaterial({ color: 0x10202e, roughness: 0.4, side: THREE.DoubleSide });
  for (const [fx, fz, cant] of [[-0.78, 0, 0], [-0.62, 0.17, 0.12], [-0.62, -0.17, -0.12]]) {
    const f = new THREE.Mesh(finGeo, finMat);
    f.position.set(fx, boardRocker((fx / BOARD_L) + 0.5) - 0.025, fz); f.rotation.x = cant;
    g.add(f);
  }
  // ORPHE のステッカー（サーファーのボードにスポンサーのロゴが貼ってあるのと同じ）。共通部品が無ければ貼らない
  //   デッキ: ノーズに、紺の台紙に白のロゴ / ボトム: 中央に大きく白のロゴ（エアーやワイプアウトで板が返ると見える）
  const deckTex = stickerTexture({ part: 'full', color: '#ffffff', bg: '#0c1626', width: 512, height: 128, padding: 0.17, radius: 0.9 });
  if (deckTex) g.add(boardSticker(deckTex, 0.4, 0.86, 0.0575, true));
  const bottomTex = stickerTexture({ part: 'full', color: '#ffffff', width: 1024, height: 176, padding: 0 });
  if (bottomTex) g.add(boardSticker(bottomTex, -0.42, 0.6, 0.0876, false));
  return g;
}

// ---------------------------------------------------------------- 姿勢
export function newPose() {
  return {
    pelvis: new THREE.Vector3(0, 0.8, 0), yaw: Math.PI, pitch: 0, roll: 0,
    bend: 0, twist: 0, sroll: 0, headYaw: 0, headPitch: 0,
    footL: new THREE.Vector3(-0.42, 0.07, 0), footR: new THREE.Vector3(0.3, 0.07, 0),
    handL: new THREE.Vector3(-0.5, 1.0, -0.3), handR: new THREE.Vector3(0.5, 1.0, -0.3),
    kneeOut: 0.25, elbowDown: 0.7,
  };
}
const SCALARS = ['yaw', 'pitch', 'roll', 'bend', 'twist', 'sroll', 'headYaw', 'headPitch', 'kneeOut', 'elbowDown'];
const VECS = ['pelvis', 'footL', 'footR', 'handL', 'handR'];
export function blendPose(out, a, b, t) {
  for (const k of SCALARS) out[k] = lerp(a[k], b[k], t);
  for (const k of VECS) out[k].lerpVectors(a[k], b[k], t);
  return out;
}
export function copyPose(out, a) { return blendPose(out, a, a, 0); }

/** ライディングの構え。L: 傾き（+ = つま先側＝波側 / - = かかと側）、c: しゃがみ 0..1、ext: 伸び上がり 0..1 */
export function poseRide(P, L, c, ext = 0, t = 0) {
  const toe = Math.max(0, L), heel = Math.max(0, -L);
  const y = 0.74 - 0.3 * c - 0.1 * toe - 0.06 * heel + 0.12 * ext + Math.sin(t * 2.3) * 0.008;
  P.pelvis.set(-0.07, y, -0.2 * toe + 0.24 * heel);
  P.yaw = Math.PI - 0.95 + 0.15 * heel;
  P.pitch = 0.3 + 0.42 * c + 0.25 * toe - 0.05 * heel - 0.2 * ext;
  P.roll = 0.12 * L;
  P.bend = 0.2 + 0.3 * c + 0.12 * toe - 0.1 * ext;
  P.twist = -0.35 - 0.2 * heel + 0.1 * toe;
  P.sroll = 0.1 * L;
  P.headYaw = -0.55; P.headPitch = -0.3 - 0.25 * c;
  P.footL.set(-0.44, 0.075, 0.0); P.footR.set(0.3, 0.07, -0.01);
  // 前の手（右）は進行方向へ、後ろの手（左）はバランス。つま先側に倒すと後ろの手が波に触れる
  P.handR.set(0.5 + 0.08 * ext, y + 0.3 + 0.35 * ext - 0.1 * toe, -0.3 - 0.25 * toe + 0.3 * heel);
  P.handL.set(-0.52 - 0.1 * heel, y + 0.16 + 0.4 * ext - 0.42 * toe + 0.12 * heel, -0.34 - 0.5 * toe + 0.45 * heel);
  P.kneeOut = 0.3 + 0.2 * c; P.elbowDown = 0.6;
  return P;
}
/**
 * チューブの中: 深くしゃがみ、後ろの手で壁をなぞる。L: 波の壁へ寄る向きの傾き（+ = 壁側）。
 * back = true はバックサイド（レギュラー。壁は背中側）: 後ろの手で岸側のレールをつかみ、前の手で背中側の壁をなぞる。
 */
export function poseTube(P, L, t = 0, back = false) {
  const wall = L * 0.5 + 0.25;
  poseRide(P, back ? -wall : wall, 1, 0, t);
  P.pelvis.y = 0.42 + Math.sin(t * 3.1) * 0.01;
  if (back) {
    P.handL.set(-0.2, 0.13, -0.3);
    P.handR.set(0.34, 0.6, 0.8);
  } else {
    P.handL.set(-0.42, 0.62, -0.86);
    P.handR.set(0.52, 0.48, -0.36);
  }
  P.headPitch = -0.55;
  return P;
}
/** エアー: ひざをたたんで、後ろの手でレールをつかむ */
export function poseAir(P, k) {
  poseRide(P, 0.15, 0.85, 0);
  P.pelvis.set(-0.05, 0.47, -0.08);
  P.handL.set(-0.12, 0.1, -0.27);
  P.handR.set(0.42, 1.05 + 0.1 * k, -0.42);
  P.pitch = 0.75; P.bend = 0.45; P.headPitch = -0.6;
  return P;
}
/** 乗りきったあとのガッツポーズ */
export function poseClaim(P, t) {
  poseRide(P, 0, 0.1, 0.6, t);
  P.handL.set(-0.45, 1.75, -0.2); P.handR.set(0.4, 1.8 + Math.sin(t * 9) * 0.05, -0.15);
  P.pitch = 0.05; P.bend = -0.05; P.headPitch = 0.1; P.elbowDown = 0.2;
  return P;
}
/**
 * うつぶせでパドル。sL / sR は左右の腕のストロークの進み具合（0..1、1 で終わり）。
 * 足踏みの左 = 左腕。体を左右に反転しているとき（レギュラー）は、呼ぶ側が sL と sR を入れ替えて渡す。
 */
export function posePaddle(P, sL, sR, t = 0, lift = 0) {
  P.pelvis.set(-0.3, 0.15 + boardRocker(0.34), 0);
  P.yaw = Math.PI / 2; P.pitch = Math.PI / 2 - 0.1 - 0.12 * lift; P.roll = 0;
  P.bend = -0.34 - 0.1 * lift; P.twist = (stroke(sL).reach - stroke(sR).reach) * 0.1; P.sroll = 0;
  P.headYaw = 0; P.headPitch = -0.75;
  P.footL.set(-1.2, 0.16, -0.09); P.footR.set(-1.2, 0.16, 0.09);
  const a = stroke(sL), b = stroke(sR);
  P.handL.set(0.28 + a.x, 0.1 + a.y, -0.34); P.handR.set(0.28 + b.x, 0.1 + b.y, 0.34);
  P.kneeOut = 0; P.elbowDown = -0.2;
  return P;
}
function stroke(s) {
  // 前に伸ばす → 水に入れる → 後ろへかく → 水から抜いて戻す
  if (s >= 1) return { x: 0.36, y: 0.03, reach: 0 };
  const a = s * Math.PI * 2;
  return { x: 0.12 + 0.4 * Math.cos(a), y: -0.14 - 0.24 * Math.sin(a), reach: Math.cos(a) };
}
/** テイクオフ（腹ばい → 立つ）。k: 0..1 */
export function posePopup(P, k, tmpA, tmpB) {
  posePaddle(tmpA, 1, 1, 0, 1);
  tmpA.handL.set(0.1, 0.1, -0.22); tmpA.handR.set(0.1, 0.1, 0.22);
  poseRide(tmpB, 0, 0.8, 0);
  const e = k * k * (3 - 2 * k);
  blendPose(P, tmpA, tmpB, e);
  P.pelvis.y += Math.sin(Math.PI * k) * 0.12;
  return P;
}
/** ラインナップで板にまたがって座る（タイトル画面） */
export function poseSit(P, t = 0) {
  P.pelvis.set(-0.25, 0.14, 0);
  P.yaw = Math.PI / 2; P.pitch = 0.12; P.roll = 0; P.bend = 0.1; P.twist = 0.25 + Math.sin(t * 0.5) * 0.15; P.sroll = 0;
  P.headYaw = 0.5 + Math.sin(t * 0.4) * 0.3; P.headPitch = -0.05;
  P.footL.set(0.05, -0.62, -0.34); P.footR.set(0.05, -0.62, 0.34);
  P.handL.set(0.2, 0.1, -0.16); P.handR.set(0.2, 0.1, 0.16);
  P.kneeOut = 0.9; P.elbowDown = 0.9;
  return P;
}

// ---------------------------------------------------------------- 体
const geoCache = new Map();
function limbGeo(r0, r1) {
  const key = `${r0}:${r1}`;
  if (!geoCache.has(key)) geoCache.set(key, new THREE.CylinderGeometry(r1, r0, 1, 10, 1).translate(0, 0.5, 0));
  return geoCache.get(key);
}
const UP = new THREE.Vector3(0, 1, 0);
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3();
const _q = new THREE.Quaternion(), _e = new THREE.Euler();

function setLimb(mesh, from, to) {
  _a.subVectors(to, from);
  const len = _a.length() || 1e-4;
  mesh.position.copy(from);
  mesh.quaternion.setFromUnitVectors(UP, _a.divideScalar(len));
  mesh.scale.set(1, len, 1);
}
/** 2 関節の IK。root から target へ、長さ a・b、hint の向きに関節を曲げる。mid に関節の位置を入れる。 */
function solveIK(root, target, a, b, hint, mid) {
  _b.subVectors(target, root);
  let d = _b.length();
  const max = (a + b) * 0.999;
  if (d > max) { _b.multiplyScalar(max / d); d = max; target.copy(root).add(_b); }
  d = Math.max(d, Math.abs(a - b) + 1e-3);
  const dir = _b.normalize();
  const cosA = (a * a + d * d - b * b) / (2 * a * d);
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  _c.copy(hint).addScaledVector(dir, -hint.dot(dir));
  if (_c.lengthSq() < 1e-6) _c.set(0, 0, 1).addScaledVector(dir, -dir.z);
  _c.normalize();
  mid.copy(root).addScaledVector(dir, a * cosA).addScaledVector(_c, a * sinA);
}

export class Surfer {
  constructor() {
    this.root = new THREE.Group();          // ボード（波の上での位置と向き）
    this.board = makeBoard();
    this.root.add(this.board);
    this.figure = new THREE.Group();        // 体（ボードの座標で動く）
    this.root.add(this.figure);
    this.pose = newPose();
    this.target = newPose();
    this._tmpA = newPose(); this._tmpB = newPose();

    const suit = new THREE.MeshStandardMaterial({ color: 0x0b1424, roughness: 0.55, metalness: 0.1 });
    const jersey = new THREE.MeshStandardMaterial({ color: 0xb6ff3c, roughness: 0.6, emissive: 0x334a08, emissiveIntensity: 0.9 });
    const skin = new THREE.MeshStandardMaterial({ color: 0xc98a62, roughness: 0.7 });
    const hair = new THREE.MeshStandardMaterial({ color: 0x1a120e, roughness: 0.9 });
    const accent = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.25, 1.6, 2.0), fog: false });
    const mk = (geo, mat) => { const m = new THREE.Mesh(geo, mat); this.figure.add(m); return m; };
    const ball = (r, mat) => mk(new THREE.SphereGeometry(r, 12, 9), mat);
    this.m = {
      thighL: mk(limbGeo(0.082, 0.058), suit), thighR: mk(limbGeo(0.082, 0.058), suit),
      shinL: mk(limbGeo(0.056, 0.04), suit), shinR: mk(limbGeo(0.056, 0.04), suit),
      kneeL: ball(0.06, suit), kneeR: ball(0.06, suit),
      footL: mk(new THREE.BoxGeometry(0.09, 0.055, 0.24), skin), footR: mk(new THREE.BoxGeometry(0.09, 0.055, 0.24), skin),
      upperL: mk(limbGeo(0.05, 0.04), jersey), upperR: mk(limbGeo(0.05, 0.04), jersey),
      foreL: mk(limbGeo(0.04, 0.03), skin), foreR: mk(limbGeo(0.04, 0.03), skin),
      elbowL: ball(0.042, jersey), elbowR: ball(0.042, jersey),
      handL: ball(0.045, skin), handR: ball(0.045, skin),
      shL: ball(0.062, jersey), shR: ball(0.062, jersey),
      hips: mk(new THREE.SphereGeometry(1, 14, 10), suit),
      belly: mk(limbGeo(0.13, 0.15), jersey),
      chest: mk(new THREE.SphereGeometry(1, 14, 10), jersey),
      neck: mk(limbGeo(0.045, 0.04), skin),
      head: ball(0.108, skin),
      hair: mk(new THREE.SphereGeometry(0.114, 12, 9, 0, Math.PI * 2, 0, Math.PI * 0.55), hair),
      band: mk(limbGeo(0.058, 0.042), accent), band2: mk(limbGeo(0.058, 0.042), accent),
    };
    this.m.hips.scale.set(0.15, 0.115, 0.11);
    this.m.chest.scale.set(0.19, 0.17, 0.115);
    // 大会ジャージの背中に、ORPHE のループのマーク（胸の球の背中側に沿わせた小さな面。-Z が背中）
    const markTex = stickerTexture({ part: 'mark', color: '#0b1424', width: 256, height: 150, padding: 0.1 });
    this.markTex = markTex;
    this.mirror = false;
    if (markTex) {
      markTex.wrapS = THREE.RepeatWrapping;      // 体を左右に反転したとき、マークだけ元の向きに戻すため（setMirror）
      const patch = new THREE.Mesh(
        new THREE.SphereGeometry(1.02, 10, 8, Math.PI * 1.5 - 0.6, 1.2, Math.PI / 2 - 0.52, 0.8),
        new THREE.MeshStandardMaterial({ map: markTex, transparent: true, roughness: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
      );
      patch.renderOrder = 1;
      this.m.chest.add(patch);
    }
    this.pelvisObj = new THREE.Object3D(); this.chestObj = new THREE.Object3D();
    this.strokeL = 1; this.strokeR = 1;
    this.solve();
  }

  /**
   * 体を左右に反転する（true = レギュラー＝左足が前。ボードはそのまま）。
   * 反転はボードの長い軸をふくむ面で行うので、前の足は前のまま、体の向きだけが波側 → 岸側に変わる。
   * ジャージの背中のマークは裏返しにならないよう、テクスチャを左右に戻す。
   */
  setMirror(on) {
    on = !!on;
    if (on === this.mirror) return;
    this.mirror = on;
    this.figure.scale.z = on ? -1 : 1;
    if (this.markTex) { this.markTex.repeat.x = on ? -1 : 1; this.markTex.offset.x = on ? 1 : 0; }
    // またがる・腹ばいの姿勢は左右対称なので、ひねりと顔の向きだけ返せば、切り替えた瞬間に見た目が飛ばない
    for (const P of [this.pose, this.target]) { P.twist = -P.twist; P.headYaw = -P.headYaw; P.roll = -P.roll; P.sroll = -P.sroll; }
  }

  /** いまの pose から各パーツの位置と向きを決める。 */
  solve() {
    const P = this.pose, m = this.m;
    const pel = this.pelvisObj, ch = this.chestObj;
    pel.position.copy(P.pelvis);
    pel.quaternion.setFromEuler(_e.set(P.pitch, P.yaw, P.roll, 'YXZ'));
    // 胸: 骨盤から背骨ぶん上、ひねり・前かがみを足す
    ch.quaternion.copy(pel.quaternion).multiply(_q.setFromEuler(_e.set(P.bend, P.twist, P.sroll, 'YXZ')));
    const spineUp = _d.set(0, 1, 0).applyQuaternion(pel.quaternion);
    const chestUp = new THREE.Vector3(0, 1, 0).applyQuaternion(ch.quaternion);
    const mid = P.pelvis.clone().addScaledVector(spineUp, TORSO * 0.42);
    const neck = mid.clone().addScaledVector(chestUp, TORSO * 0.6);
    ch.position.copy(mid);
    m.hips.position.copy(P.pelvis); m.hips.quaternion.copy(pel.quaternion);
    setLimb(m.belly, P.pelvis, mid.clone().addScaledVector(chestUp, 0.1));
    m.belly.quaternion.copy(pel.quaternion).slerp(ch.quaternion, 0.5);
    m.belly.scale.set(1, m.belly.scale.y, 0.72);
    m.chest.position.copy(mid).addScaledVector(chestUp, TORSO * 0.3); m.chest.quaternion.copy(ch.quaternion);
    const headQ = ch.quaternion.clone().multiply(_q.setFromEuler(_e.set(P.headPitch, P.headYaw, 0, 'YXZ')));
    const headUp = new THREE.Vector3(0, 1, 0).applyQuaternion(headQ);
    setLimb(m.neck, neck, neck.clone().addScaledVector(headUp, 0.1));
    m.head.position.copy(neck).addScaledVector(headUp, 0.17); m.head.quaternion.copy(headQ);
    m.hair.position.copy(m.head.position).addScaledVector(headUp, 0.012); m.hair.quaternion.copy(headQ).multiply(_q.setFromEuler(_e.set(-0.35, 0, 0)));

    const face = new THREE.Vector3(0, 0, 1).applyQuaternion(pel.quaternion);
    const left = new THREE.Vector3(1, 0, 0).applyQuaternion(pel.quaternion);
    const cLeft = new THREE.Vector3(1, 0, 0).applyQuaternion(ch.quaternion);
    const cFace = new THREE.Vector3(0, 0, 1).applyQuaternion(ch.quaternion);
    const hint = new THREE.Vector3(), knee = new THREE.Vector3(), elbow = new THREE.Vector3(), hipP = new THREE.Vector3(), shP = new THREE.Vector3(), tgt = new THREE.Vector3();
    for (const s of [1, -1]) {   // 1 = 左, -1 = 右
      const L = s === 1;
      // 脚
      hipP.copy(P.pelvis).addScaledVector(left, s * HIP_W).addScaledVector(spineUp, -0.03);
      tgt.copy(L ? P.footL : P.footR);
      hint.copy(face).addScaledVector(left, s * P.kneeOut).addScaledVector(UP, 0.25);
      solveIK(hipP, tgt, THIGH, SHIN, hint, knee);
      setLimb(L ? m.thighL : m.thighR, hipP, knee);
      setLimb(L ? m.shinL : m.shinR, knee, tgt);
      (L ? m.kneeL : m.kneeR).position.copy(knee);
      const foot = L ? m.footL : m.footR;
      // 足先はすねの向きに合わせて少し寝かせる。つま先は体の向き
      _a.subVectors(knee, tgt).normalize();
      const toeDir = _b.copy(face).addScaledVector(_a, -face.dot(_a)).normalize();
      foot.position.copy(tgt).addScaledVector(toeDir, 0.06).addScaledVector(_a, -0.03);
      _c.crossVectors(_a, toeDir).normalize();
      foot.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(_c, _a, toeDir));
      // 腕
      shP.copy(neck).addScaledVector(cLeft, s * SH_W).addScaledVector(chestUp, -0.06);
      tgt.copy(L ? P.handL : P.handR);
      hint.copy(UP).multiplyScalar(-P.elbowDown).addScaledVector(cLeft, s * 0.6).addScaledVector(cFace, -0.35);
      solveIK(shP, tgt, UPPER, FORE, hint, elbow);
      setLimb(L ? m.upperL : m.upperR, shP, elbow);
      setLimb(L ? m.foreL : m.foreR, elbow, tgt);
      (L ? m.elbowL : m.elbowR).position.copy(elbow);
      (L ? m.handL : m.handR).position.copy(tgt);
      (L ? m.shL : m.shR).position.copy(shP);
      // 足首の光るバンド
      const band = L ? m.band : m.band2;
      _a.subVectors(knee, L ? P.footL : P.footR).normalize();
      band.position.copy(L ? P.footL : P.footR).addScaledVector(_a, 0.09);
      band.quaternion.setFromUnitVectors(UP, _a); band.scale.set(1, 0.045, 1);
    }
  }

  /** target に向かって pose を寄せる（rate が大きいほど速い）。 */
  step(dt, rate = 10) {
    blendPose(this.pose, this.pose, this.target, 1 - Math.exp(-rate * dt));
    this.solve();
  }
  snap() { copyPose(this.pose, this.target); this.solve(); }
}
