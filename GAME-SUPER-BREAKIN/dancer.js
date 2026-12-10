// dancer.js — 関節を持つローポリのダンサーと、ブレイキンの技（すべてコードで作る手続きモーション）。
//
// 姿勢（pose）は「骨盤の位置と向き・胸と頭の向き・両手両足の先の位置」で表し、
// 腕と脚は 2 関節の IK で解く。手や足を床に置く技（フットワーク・フレア・フリーズ）で
// 手足が床から浮いたり滑ったりしないようにするため。
//
// 座標の約束: ダンサーは +Z を向いて立つ。左半身が +X、右半身が -X。床は y = 0。
//   limb[0] 左手 / limb[1] 右手 / limb[2] 左足（足首）/ limb[3] 右足（足首）
//   space: 0 = ルート（床に対して固定） / 1 = 骨盤に対して / 2 = 胸に対して
import * as THREE from 'three';

const V3 = THREE.Vector3;
const Q = THREE.Quaternion;
export const DEG = Math.PI / 180;

export const DIM = {
  SOLE: 0.085, SHIN: 0.43, THIGH: 0.43, HIP_X: 0.1, HIP_Y: -0.05,
  WAIST: 0.14, SHOULDER_X: 0.2, SHOULDER_Y: 0.34, NECK: 0.42, HEAD: 0.13,
  UPPER: 0.27, FORE: 0.27,
};
export const LH = 0, RH = 1, LF = 2, RF = 3;
export const ROOT = 0, PEL = 1, CH = 2;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const sstep = (a, b, x) => smooth((x - a) / (b - a));

// ---------------------------------------------------------------- pose
export function makePose() {
  return {
    hip: new V3(0, 0.96, 0), hipQ: new Q(), chestQ: new Q(), headQ: new Q(),
    limb: [0, 1, 2, 3].map(() => ({ p: new V3(), pole: new V3(0, 0, 1), space: 0, flat: 0, yaw: 0 })),
  };
}
export function copyPose(d, s) {
  d.hip.copy(s.hip); d.hipQ.copy(s.hipQ); d.chestQ.copy(s.chestQ); d.headQ.copy(s.headQ);
  for (let i = 0; i < 4; i++) {
    const a = d.limb[i], b = s.limb[i];
    a.p.copy(b.p); a.pole.copy(b.pole); a.space = b.space; a.flat = b.flat; a.yaw = b.yaw;
  }
  return d;
}
const _e = new THREE.Euler();
/** 度で指定。回す順は ヨー(y) → ピッチ(x) → ロール(z)。x+ は前かがみ、y+ は左肩が後ろ、z+ は右へ倒れる。 */
function eul(q, rx, ry, rz) { return q.setFromEuler(_e.set(rx * DEG, ry * DEG, rz * DEG, 'YXZ')); }
function setLimb(P, i, x, y, z, space, px, py, pz, flat = 0, yaw = 0) {
  const L = P.limb[i];
  L.p.set(x, y, z); L.pole.set(px, py, pz); L.space = space; L.flat = flat; L.yaw = yaw;
}
const _cq = new Q(), _co = new V3();
/** 手足の先をすべてルート座標に直す（何度呼んでもよい）。 */
export function resolvePose(P) {
  _cq.copy(P.hipQ).multiply(P.chestQ);
  _co.set(0, DIM.WAIST, 0).applyQuaternion(P.hipQ).add(P.hip);
  for (const L of P.limb) {
    if (L.space === PEL) { L.p.applyQuaternion(P.hipQ).add(P.hip); L.pole.applyQuaternion(P.hipQ); }
    else if (L.space === CH) { L.p.applyQuaternion(_cq).add(_co); L.pole.applyQuaternion(_cq); }
    L.space = ROOT;
  }
  return P;
}
/** out = A と B の間（どちらも resolvePose 済み）。 */
export function blendPose(out, A, B, w) {
  out.hip.lerpVectors(A.hip, B.hip, w);
  out.hipQ.slerpQuaternions(A.hipQ, B.hipQ, w);
  out.chestQ.slerpQuaternions(A.chestQ, B.chestQ, w);
  out.headQ.slerpQuaternions(A.headQ, B.headQ, w);
  for (let i = 0; i < 4; i++) {
    const o = out.limb[i], a = A.limb[i], b = B.limb[i];
    o.p.lerpVectors(a.p, b.p, w);
    o.pole.lerpVectors(a.pole, b.pole, w);
    o.flat = lerp(a.flat, b.flat, w);
    // 足の向きは近い回りで補間する
    let dy = b.yaw - a.yaw; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI;
    o.yaw = a.yaw + dy * w;
    o.space = ROOT;
  }
  return out;
}
/** 左右を入れ替える。 */
export function mirrorPose(P) {
  P.hip.x = -P.hip.x;
  for (const q of [P.hipQ, P.chestQ, P.headQ]) { q.y = -q.y; q.z = -q.z; }
  for (const [a, b] of [[0, 1], [2, 3]]) {
    const A = P.limb[a], B = P.limb[b];
    const t = { p: A.p.clone(), pole: A.pole.clone(), space: A.space, flat: A.flat, yaw: A.yaw };
    A.p.copy(B.p); A.pole.copy(B.pole); A.space = B.space; A.flat = B.flat; A.yaw = B.yaw;
    B.p.copy(t.p); B.pole.copy(t.pole); B.space = t.space; B.flat = t.flat; B.yaw = t.yaw;
    for (const L of [A, B]) { L.p.x = -L.p.x; L.pole.x = -L.pole.x; L.yaw = -L.yaw; }
  }
  return P;
}
const _yq = new Q(), _Y = new V3(0, 1, 0), _X = new V3(1, 0, 0);
/** 姿勢全体を鉛直軸まわりに回す（ルート座標の手足もいっしょに回る）。 */
export function spinPose(P, angle) {
  _yq.setFromAxisAngle(_Y, angle);
  P.hip.applyQuaternion(_yq);
  P.hipQ.premultiply(_yq);
  for (const L of P.limb) if (L.space === ROOT) { L.p.applyQuaternion(_yq); L.pole.applyQuaternion(_yq); L.yaw += angle; }
  return P;
}
/** 胸に対する点をルート座標に直す（姿勢の関数の中で使う）。 */
function chestPoint(P, x, y, z, out) {
  _cq.copy(P.hipQ).multiply(P.chestQ);
  _co.set(0, DIM.WAIST, 0).applyQuaternion(P.hipQ).add(P.hip);
  return out.set(x, y, z).applyQuaternion(_cq).add(_co);
}
/** 骨盤に対する脚の向き（外転 ab・屈曲 fl、度）から足首の位置を決める。 */
function legDir(P, i, ab, fl, len, px = 0, py = 0, pz = 1) {
  const side = i === LF ? 1 : -1;
  const a = ab * DEG, f = fl * DEG;
  setLimb(P, i, side * (DIM.HIP_X + Math.sin(a) * len), DIM.HIP_Y - Math.cos(a) * Math.cos(f) * len, Math.cos(a) * Math.sin(f) * len, PEL, px * side, py, pz, 0, 0);
}

// ---------------------------------------------------------------- poses (stand / toprock)
const S = DIM.SOLE;
/** 立ってビートに乗る。bounce 0..1（ひざの沈み）、sway -1..1。 */
export function poseStand(P, bounce = 0, sway = 0, yaw = 0) {
  P.hip.set(sway * 0.04, 0.955 - 0.06 * bounce, 0);
  eul(P.hipQ, 2, yaw, sway * 3);
  eul(P.chestQ, 5 + 6 * bounce, -yaw * 0.5, -sway * 5);
  eul(P.headQ, -3 + 10 * bounce, 0, sway * 3);
  setLimb(P, LF, 0.14, S, 0, ROOT, 0.25, 0, 1, 1, 12 * DEG);
  setLimb(P, RF, -0.14, S, 0, ROOT, -0.25, 0, 1, 1, -12 * DEG);
  setLimb(P, LH, 0.27 + 0.03 * sway, -0.13 + 0.05 * bounce, 0.11, CH, 0.6, -0.2, -1);
  setLimb(P, RH, -0.27 + 0.03 * sway, -0.13 + 0.05 * bounce, 0.11, CH, -0.6, -0.2, -1);
  return P;
}
/** 腕を組んで待つ（B ボーイスタンス）。 */
export function poseBStance(P, bounce = 0) {
  P.hip.set(0.03, 0.95 - 0.035 * bounce, -0.02);
  eul(P.hipQ, -4, 0, 3); eul(P.chestQ, -7, 0, -3); eul(P.headQ, 5 + 9 * bounce, 0, 4);
  setLimb(P, LF, 0.2, S, 0.06, ROOT, 0.4, 0, 1, 1, 25 * DEG);
  setLimb(P, RF, -0.16, S, -0.04, ROOT, -0.2, 0, 1, 1, -15 * DEG);
  setLimb(P, LH, -0.1, 0.14, 0.18, CH, 0.8, -0.6, 0.1);
  setLimb(P, RH, 0.1, 0.1, 0.2, CH, -0.8, -0.6, 0.1);
  return P;
}
/** あおる・盛り上がる（片腕を上げて跳ねる）。k は腕の上がり 0..1。 */
export function poseCheer(P, bounce = 0, k = 1, both = 0) {
  poseStand(P, bounce, 0, 0);
  P.hip.y += 0.05 * k * (1 - bounce);
  setLimb(P, RH, -0.3, 0.34 + 0.34 * k, 0.16, CH, -1, -0.4, -0.3);
  if (both) setLimb(P, LH, 0.3, 0.34 + 0.34 * k, 0.16, CH, 1, -0.4, -0.3);
  eul(P.headQ, -10 * k, 0, 0);
  return P;
}
/** うなだれる（負けたとき）。 */
export function poseSlump(P, bounce = 0) {
  poseStand(P, 0.5 + 0.2 * bounce, 0, 0);
  eul(P.chestQ, 22, 0, 0); eul(P.headQ, 32, 0, 0);
  setLimb(P, LH, 0.16, 0.56, 0.12, CH, 1, 0.2, 0.2);
  setLimb(P, RH, -0.16, 0.56, 0.12, CH, -1, 0.2, 0.2);
  return P;
}
export const TOPROCK_NAMES = ['INDIAN STEP', 'SIDE ROCK', 'KICK STEP', 'CROSS STEP'];
/** トップロックの 1 歩（左足で踏んだ形。右足は mirrorPose する）。 */
function stepPoseLeft(P, variant) {
  if (variant === 0) {            // INDIAN STEP: 前へ交差して踏む
    P.hip.set(-0.03, 0.88, 0.12);
    eul(P.hipQ, 4, -24, 0); eul(P.chestQ, -6, 40, 0); eul(P.headQ, 4, -14, 0);
    setLimb(P, LF, -0.08, S, 0.36, ROOT, 0.1, 0, 1, 1, -20 * DEG);
    setLimb(P, RF, -0.17, S + 0.05, -0.12, ROOT, -0.3, 0, 1, 0.45, -10 * DEG);
    setLimb(P, RH, -0.02, 0.16, 0.36, CH, -0.7, -0.5, -0.3);
    setLimb(P, LH, 0.36, -0.08, -0.22, CH, 0.5, -0.2, -1);
  } else if (variant === 1) {     // SIDE ROCK: 横へ大きく踏み出す
    P.hip.set(0.22, 0.86, 0.02);
    eul(P.hipQ, 6, 12, -6); eul(P.chestQ, 6, 18, -10); eul(P.headQ, 0, -20, 6);
    setLimb(P, LF, 0.56, S, 0.06, ROOT, 0.6, 0, 1, 1, 35 * DEG);
    setLimb(P, RF, -0.16, S + 0.03, -0.02, ROOT, -0.2, 0, 1, 0.7, -5 * DEG);
    setLimb(P, LH, 0.5, 0.3, 0.12, CH, 0.3, -1, -0.4);
    setLimb(P, RH, 0.05, 0.22, 0.34, CH, -0.6, -0.7, -0.2);
  } else if (variant === 2) {     // KICK STEP: 前へ蹴り出す
    P.hip.set(0, 1.0, -0.1);
    eul(P.hipQ, -12, 0, 0); eul(P.chestQ, -10, -15, 0); eul(P.headQ, 10, 0, 0);
    setLimb(P, LF, 0.1, 0.62, 0.72, ROOT, 0.1, 1, 0.3, 0, 0);
    setLimb(P, RF, -0.08, S + 0.06, -0.06, ROOT, -0.2, 0, 1, 0.5, -8 * DEG);
    setLimb(P, LH, 0.42, 0.02, -0.2, CH, 0.5, -0.3, -1);
    setLimb(P, RH, -0.3, 0.3, 0.3, CH, -0.8, -0.5, 0);
  } else if (variant === 3) {     // CROSS STEP: 後ろへ交差して沈む
    P.hip.set(-0.06, 0.84, -0.06);
    eul(P.hipQ, 8, 28, 0); eul(P.chestQ, 8, -44, 0); eul(P.headQ, -4, 16, 0);
    setLimb(P, LF, -0.24, S + 0.04, -0.34, ROOT, 0.5, 0, 1, 0.5, 30 * DEG);
    setLimb(P, RF, -0.1, S, 0.08, ROOT, -0.4, 0, 1, 1, -25 * DEG);
    setLimb(P, LH, 0.02, 0.02, 0.36, CH, 0.6, -0.6, -0.2);
    setLimb(P, RH, -0.44, 0.22, -0.12, CH, -0.4, -0.6, -1);
  } else {                        // HIGH KICK: 高く蹴り上げる（キックのアクセント）
    P.hip.set(0, 1.02, -0.14);
    eul(P.hipQ, -20, 0, 0); eul(P.chestQ, -14, 0, 0); eul(P.headQ, 16, 0, 0);
    setLimb(P, LF, 0.12, 1.16, 0.62, ROOT, 0.1, 1, 0.2, 0, 0);
    setLimb(P, RF, -0.06, S + 0.08, -0.08, ROOT, -0.2, 0, 1, 0.4, -8 * DEG);
    setLimb(P, LH, 0.5, 0.2, -0.16, CH, 0.3, -1, -0.5);
    setLimb(P, RH, -0.5, 0.2, -0.16, CH, -0.3, -1, -0.5);
  }
  return P;
}
const _pa = makePose(), _pb = makePose();
/** トップロック。k は「踏んだ形」の濃さ 0..1（踏んだ瞬間 1、そのあと立ち姿へ戻る）。 */
export function poseToprock(P, variant, foot, k, bounce = 0, sway = 0) {
  poseStand(_pa, bounce, sway, 0);
  stepPoseLeft(_pb, variant);
  if (foot === 1) mirrorPose(_pb);
  resolvePose(_pa); resolvePose(_pb);
  blendPose(P, _pa, _pb, k);
  // 戻るとき、踏んだ足は床をすらずに少し浮かせて戻す
  const i = foot === 1 ? RF : LF;
  P.limb[i].p.y += 0.07 * Math.sin(Math.PI * clamp(k, 0, 1)) * (k < 0.999 ? 1 : 0);
  return P;
}

// ---------------------------------------------------------------- poses (footwork)
const _ax = new V3(), _tq = new Q(), _tv = new V3(), _tv2 = new V3();
/**
 * シックスステップ。s は歩数（小数で途中の形）。両手を床の中心に置き、骨盤と足が
 * そのまわりを 1 歩 60° ずつ回る。体はいつも手のほうへ傾く（前はうつぶせ、後ろは仰向けの支持）。
 */
export function poseSixStep(P, s) {
  const k = Math.floor(s), u = s - k, ue = smooth(u);
  const a = (180 + s * 60) * DEG;
  const ca = Math.cos(a), sa = Math.sin(a);
  const hop = Math.sin(Math.PI * u);
  P.hip.set(sa * 0.36, 0.33 - 0.06 * ca + 0.045 * hop, ca * 0.36);
  _ax.set(-ca, 0, sa);                        // この軸で回すと背骨が中心へ倒れる
  P.hipQ.setFromAxisAngle(_ax, 60 * DEG);
  P.chestQ.setFromAxisAngle(_ax, 12 * DEG);
  P.headQ.setFromAxisAngle(_ax, -42 * DEG);
  // 足: 動く足は前の足を追い越して 120° 先へ、残る足は内側へ引く
  const aK = (180 + k * 60) * DEG;
  const mv = ((k + 1) & 1) ? RF : LF, st = (k & 1) ? RF : LF;
  const angS = aK + 28 * DEG, rS = lerp(0.9, 0.68, ue);
  const angM = lerp(aK - 32 * DEG, aK + 88 * DEG, ue), rM = lerp(0.68, 0.9, ue) + 0.1 * hop;
  _tv.set(0, 0, 1).applyQuaternion(P.hipQ);   // ひざはお腹の向きへ曲げる
  const flat = lerp(0.3, 1, (1 + ca) / 2);
  setLimb(P, st, Math.sin(angS) * rS, S + 0.02 * (1 - flat), Math.cos(angS) * rS, ROOT, _tv.x + sa * 0.3, _tv.y + 0.4, _tv.z + ca * 0.3, flat, angS);
  setLimb(P, mv, Math.sin(angM) * rM, S + 0.22 * hop, Math.cos(angM) * rM, ROOT, _tv.x + sa * 0.3, _tv.y + 0.4, _tv.z + ca * 0.3, flat * (1 - hop), angM);
  // 手: 体が寄っている側の手は浮かせて、脚を通す
  const wL = sstep(0.35, 0.8, sa), wR = sstep(0.35, 0.8, -sa);
  chestPoint(P, 0.34, 0.1, 0.3, _tv2);
  setLimb(P, LH, lerp(0.21, _tv2.x, wL), lerp(0.055, _tv2.y, wL), lerp(0, _tv2.z, wL), ROOT, 1, 0.4, -0.5);
  chestPoint(P, -0.34, 0.1, 0.3, _tv2);
  setLimb(P, RH, lerp(-0.21, _tv2.x, wR), lerp(0.055, _tv2.y, wR), lerp(0, _tv2.z, wR), ROOT, -1, 0.4, -0.5);
  return P;
}

// ---------------------------------------------------------------- poses (power moves)
const _q1 = new Q(), _q2 = new Q(), _q3 = new Q();
/** ウインドミル。phi は回った角度（ラジアン）。肩と背中で転がり、開いた脚が大きく円を描く。 */
export function poseWindmill(P, phi) {
  const e = 32 * DEG;
  _q1.setFromAxisAngle(_Y, phi); _q2.setFromAxisAngle(_X, -(Math.PI / 2 + e)); _q3.setFromAxisAngle(_Y, phi);
  P.hipQ.copy(_q1).multiply(_q2).multiply(_q3);
  P.hip.set(0, 0.44, 0).applyQuaternion(P.hipQ).negate();
  P.hip.y += 0.2 + 0.03 * Math.abs(Math.sin(phi));
  eul(P.chestQ, 14, 0, 0); eul(P.headQ, 26, 0, 0);
  const sc = 7 * Math.sin(2 * phi);
  legDir(P, LF, 52 + sc, 20, 0.84);
  legDir(P, RF, 52 - sc, 20, 0.84);
  setLimb(P, LH, 0.15, 0.1, 0.24, CH, 1, -0.5, 0);
  setLimb(P, RH, -0.27, 0.64, 0.16, CH, -1, 0, -0.5);
  return P;
}
/** フレア（トーマス）。両手で体を支え、開いた脚が体のまわりを回る。回ってくる側の手を離す。 */
export function poseFlare(P, phi) {
  const cp = Math.cos(phi), sp = Math.sin(phi);
  const e = (-4 - 24 * cp) * DEG;             // 前では腰が肩より低く、後ろでは高い
  _q1.setFromAxisAngle(_Y, phi); _q2.setFromAxisAngle(_X, -(Math.PI / 2 + e)); _q3.setFromAxisAngle(_Y, -phi);
  P.hipQ.copy(_q1).multiply(_q2).multiply(_q3);
  P.hip.set(0, 0.48, 0).applyQuaternion(P.hipQ).negate();
  P.hip.x += -sp * 0.05; P.hip.y += 0.58 + 0.07 * sp * sp; P.hip.z += -cp * 0.05;
  eul(P.chestQ, 8, 0, 0);
  P.headQ.setFromAxisAngle(_X, (-30 - 30 * cp) * DEG);
  const fl = 12 + 38 * cp;
  // 横を通るときは体が横向きになる。下になる脚を閉じて床をかすめさせる
  legDir(P, LF, 52 - 40 * Math.max(0, -sp), fl, 0.84);
  legDir(P, RF, 52 - 40 * Math.max(0, sp), fl, 0.84);
  const wL = sstep(0.45, 0.85, sp), wR = sstep(0.45, 0.85, -sp);
  chestPoint(P, 0.4, 0.22, 0.24, _tv2);
  setLimb(P, LH, lerp(0.23, _tv2.x, wL), lerp(0.06, _tv2.y, wL), lerp(0, _tv2.z, wL), ROOT, 1, 0.2, -0.6);
  chestPoint(P, -0.4, 0.22, 0.24, _tv2);
  setLimb(P, RH, lerp(-0.23, _tv2.x, wR), lerp(0.06, _tv2.y, wR), lerp(0, _tv2.z, wR), ROOT, -1, 0.2, -0.6);
  return P;
}
/** ヘッドスピン。free 0..1 で手を床から離して広げる。 */
export function poseHeadspin(P, phi, free = 1) {
  _q1.setFromAxisAngle(_Y, phi); _q2.setFromAxisAngle(_X, Math.PI + 0.05 * Math.sin(phi * 0.5));
  P.hipQ.copy(_q1).multiply(_q2);
  P.hip.set(0.02 * Math.sin(phi * 0.7), 0.815, 0.02 * Math.cos(phi * 0.7));
  eul(P.chestQ, 0, 0, 0); eul(P.headQ, 0, 0, 0);
  const split = 0.5 * Math.sin(phi * 0.25);
  legDir(P, LF, 50, 34 * split + 6, 0.8);
  legDir(P, RF, 50, -34 * split + 6, 0.8);
  setLimb(P, LH, lerp(0.3, 0.56, free), lerp(0.62, 0.28, free), lerp(0.18, 0.06, free), CH, 0.3, -1, -0.4);
  setLimb(P, RH, -lerp(0.3, 0.56, free), lerp(0.62, 0.28, free), lerp(0.18, 0.06, free), CH, -0.3, -1, -0.4);
  return P;
}

// ---------------------------------------------------------------- poses (freezes)
export const FREEZE_NAMES = ['BABY FREEZE', 'ONE-HAND FREEZE', 'HEAD FREEZE'];
/** フリーズ（止めの形）。0 ベビーフリーズ / 1 片手倒立 / 2 三点倒立の開脚。wob は小さなゆらぎ。 */
export function poseFreeze(P, type, wob = 0) {
  if (type === 0) {
    P.hip.set(0.14, 0.425, 0);
    eul(P.hipQ, 12, 0, 115 + wob); eul(P.chestQ, 10, 0, -12); eul(P.headQ, 0, 0, -20);
    setLimb(P, RH, -0.1, 0.055, 0.12, ROOT, 0.5, 0.5, -0.3);
    setLimb(P, LH, -0.42, 0.055, 0.3, ROOT, 0, 1, 0.3);
    setLimb(P, LF, 0.7, 1.05 + wob * 0.004, 0.1, ROOT, 0, 0.3, 1);
    setLimb(P, RF, 0.52, 0.42, 0.38, ROOT, 0.2, -0.2, 1);
  } else if (type === 1) {
    P.hip.set(0, 1.08, 0);
    eul(P.hipQ, 6, 18, 168 + wob); eul(P.chestQ, 4, 0, 0); eul(P.headQ, -32, 0, 0);
    setLimb(P, RH, 0.1, 0.06, 0.02, ROOT, 1, 0, -0.3);
    setLimb(P, LH, 0.46, 0.16, 0.12, CH, 0, -0.3, -1);
    legDir(P, LF, 14, 38 + wob, 0.84);
    legDir(P, RF, 12, -62, 0.5);
  } else {
    P.hip.set(0, 0.81, -0.02);
    eul(P.hipQ, -4, 14, 180 + wob); eul(P.chestQ, 0, 0, 0); eul(P.headQ, 0, 0, 0);
    setLimb(P, LH, -0.3, 0.06, 0.24, ROOT, -1, 0.3, 0.2);
    setLimb(P, RH, 0.3, 0.06, 0.24, ROOT, 1, 0.3, 0.2);
    legDir(P, LF, 74, 8 + wob, 0.84);
    legDir(P, RF, 58, -12, 0.6);
  }
  return P;
}
/** フリーズに入る前の、抱え込んだジャンプ。 */
export function poseTuck(P) {
  P.hip.set(0, 1.12, 0);
  eul(P.hipQ, 14, 0, 0); eul(P.chestQ, 18, 0, 0); eul(P.headQ, 10, 0, 0);
  setLimb(P, LF, 0.14, 0.52, 0.16, ROOT, 0.3, 0.2, 1, 0, 0);
  setLimb(P, RF, -0.14, 0.5, 0.12, ROOT, -0.3, 0.2, 1, 0, 0);
  setLimb(P, LH, 0.4, 0.4, 0.2, CH, 1, -0.5, -0.5);
  setLimb(P, RH, -0.4, 0.4, 0.2, CH, -1, -0.5, -0.5);
  return P;
}

// ---------------------------------------------------------------- poses (DJ / judges)
export function poseDJ(P, bounce = 0, scratch = 0, hype = 0) {
  P.hip.set(0, 0.93 - 0.03 * bounce, 0);
  eul(P.hipQ, 6, 0, 0); eul(P.chestQ, 14 + 5 * bounce, 0, 0); eul(P.headQ, -4 + 12 * bounce, 0, 0);
  setLimb(P, LF, 0.17, S, 0, ROOT, 0.2, 0, 1, 1, 10 * DEG);
  setLimb(P, RF, -0.17, S, 0, ROOT, -0.2, 0, 1, 1, -10 * DEG);
  setLimb(P, LH, 0.34 + 0.05 * scratch, 1.0, 0.42 + 0.04 * scratch, ROOT, 1, -0.3, -0.6);
  if (hype > 0.5) setLimb(P, RH, -0.3, 0.72, 0.1, CH, -1, -0.4, -0.3);
  else setLimb(P, RH, -0.3, 1.0, 0.4, ROOT, -1, -0.3, -0.6);
  return P;
}
/** ジャッジ（椅子に座る）。point: 0 = 机に手を置く / +1 = 自分の左を指す / -1 = 右を指す。 */
export function poseJudge(P, bounce = 0, point = 0, k = 0) {
  P.hip.set(0, 0.54, 0);
  eul(P.hipQ, -4, 0, 0); eul(P.chestQ, 10 + 3 * bounce, 0, 0); eul(P.headQ, -4 + 6 * bounce, -18 * point * k, 0);
  setLimb(P, LF, 0.14, S, 0.4, ROOT, 0.1, 1, 0.6, 1, 6 * DEG);
  setLimb(P, RF, -0.14, S, 0.4, ROOT, -0.1, 1, 0.6, 1, -6 * DEG);
  setLimb(P, LH, 0.2, 0.84, 0.36, ROOT, 1, -0.4, -0.3);
  setLimb(P, RH, -0.2, 0.84, 0.36, ROOT, -1, -0.4, -0.3);
  if (point > 0) { chestPoint(P, 0.5, 0.42, 0.12, _tv2); P.limb[LH].p.lerp(_tv2, k); }
  if (point < 0) { chestPoint(P, -0.5, 0.42, 0.12, _tv2); P.limb[RH].p.lerp(_tv2, k); }
  return P;
}

// ---------------------------------------------------------------- IK
const _v = new V3(), _dir = new V3(), _n = new V3(), _u = new V3(), _z = new V3(), _y = new V3(), _x = new V3();
const _m = new THREE.Matrix4(), _qw = new Q(), _qi = new Q(), _qb = new Q();
/**
 * 2 関節の IK。upper は付け根の関節（Group）、lower はひじ／ひざの関節。骨は -Y に伸びる。
 * pole はひじ／ひざを向けたい方向。先は pole と反対側へ折れる。outQ に下の骨の向き（ルート座標）を返す。
 */
function solveLimb(upper, lower, parentQ, Sx, T, pole, a, b, outQ) {
  _v.subVectors(T, Sx);
  let d = _v.length();
  if (d < 1e-5) { _v.set(0, -1, 0); d = 1e-5; }
  _dir.copy(_v).divideScalar(d);
  const dd = clamp(d, Math.abs(a - b) + 0.02, (a + b) * 0.999);
  const A = Math.acos(clamp((a * a + dd * dd - b * b) / (2 * a * dd), -1, 1));
  const bend = Math.PI - Math.acos(clamp((a * a + b * b - dd * dd) / (2 * a * b), -1, 1));
  _n.copy(pole).addScaledVector(_dir, -pole.dot(_dir));
  if (_n.lengthSq() < 1e-6) { _n.set(_dir.y, -_dir.x, 0); if (_n.lengthSq() < 1e-6) _n.set(1, 0, 0); }
  _n.normalize();
  _u.copy(_dir).multiplyScalar(Math.cos(A)).addScaledVector(_n, Math.sin(A));
  _z.copy(_n).addScaledVector(_u, -_n.dot(_u)).normalize();
  _y.copy(_u).negate();
  _x.crossVectors(_y, _z);
  _m.makeBasis(_x, _y, _z);
  _qw.setFromRotationMatrix(_m);
  upper.quaternion.copy(_qi.copy(parentQ).invert()).multiply(_qw);
  _qb.setFromAxisAngle(_X, bend);
  lower.quaternion.copy(_qb);
  outQ.copy(_qw).multiply(_qb);
}

// ---------------------------------------------------------------- figure
const geoCache = new Map();
function geo(key, make) { if (!geoCache.has(key)) geoCache.set(key, make()); return geoCache.get(key); }
const capsule = (r, len) => geo(`c${r}:${len}`, () => new THREE.CapsuleGeometry(r, Math.max(0.01, len - 2 * r), 4, 10).translate(0, -len / 2, 0));
const ball = (r) => geo(`b${r}`, () => new THREE.SphereGeometry(r, 16, 12));
const box = (w, h, d) => geo(`x${w}:${h}:${d}`, () => new THREE.BoxGeometry(w, h, d));
const cyl = (rt, rb, h) => geo(`y${rt}:${rb}:${h}`, () => new THREE.CylinderGeometry(rt, rb, h, 14));

// ---------------------------------------------------------------- ORPHE のシューズ
// 踊り手の足には、共通部品（../assets/js/orphe-brand.js）の ORPHE のシューズ CG を履かせる。
// 元のメッシュは部品ごとに離れた殻（アッパー・ひも・ミッドソール・アウトソール）でできているので、
// つながり方と高さで 3 つに分け、アウトソール（靴底）だけを光る素材にする。
// フットワークやフリーズで靴底が見えたときに、ダンサーの色で光る。
const BRAND = (typeof window !== 'undefined' && window.ORPHE_BRAND && window.ORPHE_SHOE_DATA) ? window.ORPHE_BRAND : null;
export const SHOE = { LEN: 0.36, ANKLE_Z: 0.26 };     // 靴の長さ [m] / 足首の位置（かかと寄り。靴の中心から長さの何割うしろか）
const shoeCache = {};
function orpheShoeParts(side) {
  if (shoeCache[side]) return shoeCache[side];
  const src = BRAND.shoeGeometry(THREE, side);          // 共有キャッシュの形。書き換えない
  const pos = src.getAttribute('position'), idx = src.getIndex().array, n = pos.count;
  const par = new Int32Array(n); for (let i = 0; i < n; i++) par[i] = i;
  const find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
  for (let i = 0; i < idx.length; i += 3) { const a = find(idx[i]); par[find(idx[i + 1])] = a; par[find(idx[i + 2])] = a; }
  // 殻ごとの高さの範囲と前後の範囲
  const box = new Map();
  for (let i = 0; i < n; i++) {
    const r = find(i), y = pos.getY(i), z = pos.getZ(i), x = pos.getX(i);
    let b = box.get(r); if (!b) { b = { y0: 9, y1: -9, z0: 9, z1: -9, x0: 9, x1: -9 }; box.set(r, b); }
    b.y0 = Math.min(b.y0, y); b.y1 = Math.max(b.y1, y); b.z0 = Math.min(b.z0, z); b.z1 = Math.max(b.z1, z); b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x);
  }
  const kind = (b) => {
    if (b.y1 >= 0.17) return 0;                                       // アッパー・ひも・履き口
    if (b.y1 < 0.085) return 2;                                       // アウトソール（接地面）
    if (b.x1 - b.x0 < 0.1 && b.z1 - b.z0 < 0.4 && b.y0 > 0.03) return 2;   // 土踏まず横の小さなパーツ（センサーの位置の目印）
    return 1;                                                         // ミッドソール
  };
  const out = [[], [], []];
  for (let i = 0; i < idx.length; i += 3) out[kind(box.get(find(idx[i])))].push(idx[i], idx[i + 1], idx[i + 2]);
  const mk = (arr) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', pos); g.setAttribute('normal', src.getAttribute('normal'));
    g.setIndex(arr); g.boundingSphere = src.boundingSphere || (src.computeBoundingSphere(), src.boundingSphere);
    return g;
  };
  return (shoeCache[side] = { upper: mk(out[0]), mid: mk(out[1]), sole: mk(out[2]) });
}

export const LOOKS = {
  player: { skin: 0xdba27c, top: 0xd6dae4, pants: 0x14161e, shoe: 0xe4e7ee, glow: 0x22e3ff, stripe: 0xb6ff3c, hat: 'cap', hatColor: 0x22e3ff, hair: 0x1a1412 },
  rival: { skin: 0x8c5b3d, top: 0x1b1c24, pants: 0xb5152f, shoe: 0x121318, glow: 0xff7a2a, stripe: 0xffffff, hat: 'beanie', hatColor: 0xff3d6e, hair: 0x0c0a09 },
  dj: { skin: 0xc58c62, top: 0x5b2bd6, pants: 0x191a22, shoe: 0xe8e8ee, glow: 0xffd34d, stripe: 0x5b2bd6, hat: 'phones', hatColor: 0x111114, hair: 0x15100d },
  judgeA: { skin: 0xe0b08c, top: 0x2a2e3a, pants: 0x101116, shoe: 0xdddddd, glow: 0xffffff, stripe: 0x2a2e3a, hat: 'cap', hatColor: 0x14161c, hair: 0x221a14 },
  judgeB: { skin: 0x74492f, top: 0xd9a21b, pants: 0x1b1d26, shoe: 0xffffff, glow: 0xffffff, stripe: 0x1b1d26, hat: 'none', hatColor: 0, hair: 0x0b0908 },
  judgeC: { skin: 0xcf9a74, top: 0x127a5a, pants: 0x16171d, shoe: 0x222222, glow: 0xffffff, stripe: 0x16171d, hat: 'beanie', hatColor: 0xeeeeee, hair: 0x1a1412 },
};

export class Dancer {
  constructor(look = LOOKS.player, { glow = 2.6, shadow = true, orpheShoe = false } = {}) {
    const L = look;
    const std = (color, roughness = 0.78) => new THREE.MeshStandardMaterial({ color, roughness, metalness: 0 });
    const lit = (color, k = glow) => { const m = new THREE.MeshBasicMaterial({ color }); m.color.multiplyScalar(k); return m; };
    const mSkin = std(L.skin, 0.6), mTop = std(L.top, 0.85), mPants = std(L.pants, 0.9), mShoe = std(L.shoe, 0.5);
    const mGlow = lit(L.glow), mStripe = lit(L.stripe, glow * 0.55), mHat = std(L.hatColor, 0.8), mHair = std(L.hair, 0.95), mDark = std(0x08090c, 0.25);
    this.glowMat = mGlow; this.glowBase = mGlow.color.clone();
    const add = (parent, g, m, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => {
      const o = new THREE.Mesh(g, m);
      o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.castShadow = shadow;
      parent.add(o); return o;
    };
    const grp = (parent, x = 0, y = 0, z = 0) => { const o = new THREE.Group(); o.position.set(x, y, z); parent.add(o); return o; };
    const D = DIM;
    this.root = new THREE.Group();
    this.pelvis = grp(this.root);
    add(this.pelvis, ball(0.15), mPants, 0, -0.02, 0, 1.12, 0.82, 0.92);
    this.chest = grp(this.pelvis, 0, D.WAIST, 0);
    add(this.chest, geo('torso', () => new THREE.CapsuleGeometry(0.15, 0.2, 6, 16)), mTop, 0, 0.17, 0, 1.22, 1, 0.8);
    add(this.chest, cyl(0.172, 0.18, 0.09), mTop, 0, -0.04, 0, 1.08, 1, 0.82);
    add(this.chest, ball(0.12), mTop, 0, 0.38, -0.1, 1.25, 0.75, 0.8);          // フード
    add(this.chest, cyl(0.048, 0.055, 0.1), mSkin, 0, 0.42, 0);
    const emblem = add(this.chest, geo('emblem', () => new THREE.TorusGeometry(0.045, 0.011, 6, 20)), mGlow, 0, 0.24, 0.125);
    emblem.castShadow = false;
    this.head = grp(this.chest, 0, D.NECK, 0);
    add(this.head, ball(0.115), mSkin, 0, D.HEAD, 0.005, 0.94, 1.06, 1);
    add(this.head, box(0.2, 0.042, 0.05), mDark, 0, D.HEAD + 0.015, 0.088);     // サングラス
    if (L.hat === 'cap') {
      add(this.head, geo('cap', () => new THREE.SphereGeometry(0.121, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.55)), mHat, 0, D.HEAD + 0.012, 0, 0.98, 1, 1.04);
      add(this.head, box(0.15, 0.014, 0.12), mHat, 0, D.HEAD + 0.035, -0.16);  // つばは後ろ向き
    } else if (L.hat === 'beanie') {
      add(this.head, geo('beanie', () => new THREE.SphereGeometry(0.125, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.5)), mHat, 0, D.HEAD + 0.02, 0, 1, 1.15, 1.04);
      add(this.head, geo('rim', () => new THREE.TorusGeometry(0.115, 0.022, 6, 20).rotateX(Math.PI / 2)), mHat, 0, D.HEAD + 0.03, 0.002);
    } else {
      add(this.head, geo('hair', () => new THREE.SphereGeometry(0.121, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.5)), mHair, 0, D.HEAD + 0.01, -0.006);
      if (L.hat === 'phones') {
        add(this.head, geo('band', () => new THREE.TorusGeometry(0.125, 0.014, 6, 20, Math.PI)), mHat, 0, D.HEAD + 0.01, 0);
        add(this.head, cyl(0.05, 0.05, 0.04), mHat, 0.12, D.HEAD, 0).rotation.z = Math.PI / 2;
        add(this.head, cyl(0.05, 0.05, 0.04), mHat, -0.12, D.HEAD, 0).rotation.z = Math.PI / 2;
      }
    }
    this.arm = []; this.leg = []; this.foot = []; this.hand = []; this.shoe = [];
    const mMid = std(L.mid ?? 0xf1f3f7, 0.6), mSock = std(L.sock ?? L.pants, 0.9);
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? 1 : -1;
      const upper = grp(this.chest, side * D.SHOULDER_X, D.SHOULDER_Y, 0);
      add(upper, ball(0.07), mTop);
      add(upper, capsule(0.06, D.UPPER + 0.04), mTop, 0, 0.03, 0);
      const lower = grp(upper, 0, -D.UPPER, 0);
      add(lower, capsule(0.054, D.FORE + 0.02), mTop, 0, 0.02, 0);
      const hand = grp(lower, 0, -D.FORE, 0);
      add(hand, box(0.075, 0.1, 0.035), mSkin, 0, -0.045, 0);
      const cuff = add(hand, cyl(0.05, 0.05, 0.022), mGlow, 0, 0.012, 0); cuff.castShadow = false;
      this.arm.push({ upper, lower }); this.hand.push(hand);
    }
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? 1 : -1;
      const upper = grp(this.pelvis, side * D.HIP_X, D.HIP_Y, 0);
      add(upper, capsule(0.092, D.THIGH + 0.08), mPants, 0, 0.05, 0);
      const lower = grp(upper, 0, -D.THIGH, 0);
      add(lower, capsule(0.08, D.SHIN + 0.02), mPants, 0, 0.04, 0);
      const stripe = add(lower, box(0.012, D.SHIN * 0.8, 0.03), mStripe, side * 0.079, -D.SHIN * 0.45, 0); stripe.castShadow = false;
      const foot = grp(lower, 0, -D.SHIN, 0);
      let shoe = null;
      if (orpheShoe && BRAND) {
        try {
          // ORPHE のシューズ。左半身が +X なので i = 0 が左足。靴底を床（足首から SOLE 下）に合わせる
          const parts = orpheShoeParts(i === 0 ? 'L' : 'R');
          shoe = grp(foot, 0, -D.SOLE, SHOE.ANKLE_Z * SHOE.LEN);
          shoe.scale.setScalar(SHOE.LEN); shoe.name = 'orphe-shoe-' + (i === 0 ? 'L' : 'R');
          add(shoe, parts.upper, mShoe);
          add(shoe, parts.mid, mMid);
          add(shoe, parts.sole, mGlow).castShadow = false;
          add(foot, cyl(0.04, 0.043, 0.11), mSock, 0, -0.012, -0.004);        // 履き口から見える靴下
        } catch (e) { console.warn('[BREAKIN] ORPHE シューズを作れませんでした（箱の靴で代用）', e); if (shoe) foot.remove(shoe); shoe = null; }
      }
      if (!shoe) {
        add(foot, cyl(0.062, 0.066, 0.07), mShoe, 0, -0.005, 0);
        add(foot, box(0.105, 0.062, 0.2), mShoe, 0, -0.037, 0.055);
        add(foot, ball(0.056), mShoe, 0, -0.04, 0.155, 0.94, 0.62, 1.1);
        const sole = add(foot, box(0.118, 0.03, 0.3), mGlow, 0, -0.07, 0.05); sole.castShadow = false;
      }
      this.leg.push({ upper, lower }); this.foot.push(foot); this.shoe.push(shoe);
    }
    this.pose = makePose(); poseStand(this.pose); resolvePose(this.pose);
    this.snap = makePose(); copyPose(this.snap, this.pose);
    this.target = makePose(); copyPose(this.target, this.pose);
    this.fade = 1; this.fadeDur = 0.1; this.fadeBack = 0;
    this.tips = [new V3(), new V3(), new V3(), new V3()];   // 手先・つま先のワールド座標（軌跡用）
    this._solve(this.pose);
  }
  /** いまの形から次の形へ、dur 秒でつなぐ。back > 0 で少し行き過ぎてから戻る（キメの感じ）。 */
  kick(dur = 0.12, back = 0) { copyPose(this.snap, this.pose); this.fade = 0; this.fadeDur = Math.max(0.001, dur); this.fadeBack = back; }
  /** this.target に書いた姿勢へ寄せて、関節に反映する。 */
  apply(dt) {
    resolvePose(this.target);
    if (this.fade < 1) {
      this.fade = Math.min(1, this.fade + dt / this.fadeDur);
      const t = this.fade, c = this.fadeBack;
      const w = c > 0 ? 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2) : 1 - Math.pow(1 - t, 3);
      blendPose(this.pose, this.snap, this.target, w);
    } else copyPose(this.pose, this.target);
    this._solve(this.pose);
  }
  _solve(P) {
    const D = DIM;
    this.pelvis.position.copy(P.hip); this.pelvis.quaternion.copy(P.hipQ);
    this.chest.quaternion.copy(P.chestQ); this.head.quaternion.copy(P.headQ);
    const cq = _cq.copy(P.hipQ).multiply(P.chestQ);
    const co = _co.set(0, D.WAIST, 0).applyQuaternion(P.hipQ).add(P.hip);
    const lowQ = this._lowQ || (this._lowQ = new Q());
    const sv = this._sv || (this._sv = new V3());
    const f = this._f || (this._f = new V3());
    const fq = this._fq || (this._fq = new Q());
    const pq = this._pq || (this._pq = new Q().setFromAxisAngle(_X, 30 * DEG));
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? 1 : -1, L = P.limb[i];
      sv.set(side * D.SHOULDER_X, D.SHOULDER_Y, 0).applyQuaternion(cq).add(co);
      solveLimb(this.arm[i].upper, this.arm[i].lower, cq, sv, L.p, L.pole, D.UPPER, D.FORE, lowQ);
      // 床に置いた手は、手のひらを床に付ける
      const w = sstep(0.16, 0.07, L.p.y);
      const hand = this.hand[i];
      if (w > 0.001) {
        f.subVectors(L.p, sv); f.y = 0;
        if (f.lengthSq() < 1e-4) f.set(0, 0, 1); f.normalize();
        _y.copy(f).negate(); _z.set(0, 1, 0); _x.crossVectors(_y, _z).normalize(); _z.crossVectors(_x, _y);
        _m.makeBasis(_x, _y, _z); fq.setFromRotationMatrix(_m);
        fq.premultiply(_qi.copy(lowQ).invert());
        hand.quaternion.identity().slerp(fq, w);
      } else hand.quaternion.identity();
    }
    f.set(0, 0, 1).applyQuaternion(P.hipQ);
    const bodyYaw = Math.atan2(f.x, f.z);
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? 1 : -1, L = P.limb[2 + i];
      sv.set(side * D.HIP_X, D.HIP_Y, 0).applyQuaternion(P.hipQ).add(P.hip);
      solveLimb(this.leg[i].upper, this.leg[i].lower, P.hipQ, sv, L.p, L.pole, D.THIGH, D.SHIN, lowQ);
      const foot = this.foot[i];
      if (L.flat > 0.001) {
        fq.setFromAxisAngle(_Y, L.yaw).premultiply(_qi.copy(lowQ).invert());
        foot.quaternion.copy(pq).slerp(fq, clamp(L.flat, 0, 1));
      } else foot.quaternion.copy(pq);
    }
    this.bodyYaw = bodyYaw;
  }
  /** 手先（0,1）・つま先（2,3）のワールド座標を tips に入れる。 */
  // 実際の足の傾きを、画面のシューズだけに重ねる（脚の IK には触らない）。
  // pitch は SuperMotion と同じ向き: マイナス = つま先が上がる（かかとを支点）/ プラス = かかとが上がる（つま先を支点。靴は曲がらないので床に潜らない側で回す）
  setShoeTilt(i, pitch) {
    const s = this.shoe[i]; if (!s) return;
    const a = Math.max(-0.5, Math.min(0.3, pitch || 0)), L = SHOE.LEN;
    const pz = a < 0 ? -0.42 * L : 0.46 * L;
    s.rotation.x = a;
    s.position.set(0, -DIM.SOLE + pz * Math.sin(a), SHOE.ANKLE_Z * L + pz * (1 - Math.cos(a)));
  }

  updateTips() {
    this.root.updateMatrixWorld(true);
    for (let i = 0; i < 2; i++) {
      this.hand[i].localToWorld(this.tips[i].set(0, -0.06, 0));
      this.foot[i].localToWorld(this.tips[2 + i].set(0, -0.05, this.shoe[i] ? 0.2 : 0.12));
    }
    return this.tips;
  }
  /** 靴とエンブレムの光の強さ（1 = ふつう）。 */
  setGlow(k) { this.glowMat.color.copy(this.glowBase).multiplyScalar(k); }
}
