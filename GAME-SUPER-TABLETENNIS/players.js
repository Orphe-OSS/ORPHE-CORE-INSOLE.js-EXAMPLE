// players.js — 選手（自分と CPU）。関節の位置を毎フレーム計算し、円柱と球をつないで体を作る。
//   腕と脚は 2 本の骨の IK。ラケットを持つ手は「ボールの位置」まで正確に届く（当たった絵になる）。
//   足には ORPHE のシューズ CG（共通部品 ORPHE_BRAND）。データが無ければ箱の靴で代用する。
//   ローカル座標: 選手は +Z を向く。左 = +X、右 = −X（右利き。ラケットは右手）。
import * as THREE from 'three';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const easeOut = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
const UP = V3(0, 1, 0);
const _a = V3(), _b = V3(), _c = V3(), _d = V3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion();

const DIM = { thigh: 0.43, shin: 0.43, upper: 0.29, fore: 0.27, spine: 0.5, hipW: 0.1, shW: 0.2, ankle: 0.085, shoe: 0.275 };
const SHOE_ANKLE = { x: 0.012, y: 0.3, z: -0.26 };       // シューズのモデル（長さ 1）での足首の位置

/** 2 本の骨の IK。a = 付け根、t = 先の目標、pole = 関節が曲がる向き。mid と end を返す。 */
function ik2(a, t, l1, l2, pole, mid, end) {
  _a.subVectors(t, a);
  let L = _a.length();
  const maxL = l1 + l2 - 0.004, minL = Math.abs(l1 - l2) + 0.02;
  if (L > maxL) { _a.multiplyScalar(maxL / L); L = maxL; } else if (L < minL) { if (L < 1e-5) _a.set(0, -1, 0); _a.multiplyScalar(minL / Math.max(L, 1e-5)); L = minL; }
  const dir = _b.copy(_a).normalize();
  const cosA = clamp((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1), sinA = Math.sqrt(1 - cosA * cosA);
  _c.copy(pole).addScaledVector(dir, -pole.dot(dir));
  if (_c.lengthSq() < 1e-6) _c.set(0, 0, 1).addScaledVector(dir, -dir.z);
  _c.normalize();
  mid.copy(a).addScaledVector(dir, l1 * cosA).addScaledVector(_c, l1 * sinA);
  end.copy(a).add(_a);
}

function shoeMaterial(accent) {
  const m = new THREE.MeshStandardMaterial({ color: 0xf3f4f6, roughness: 0.5, metalness: 0.03, side: THREE.DoubleSide });
  const u = { uSole: { value: new THREE.Color(accent) }, uOut: { value: new THREE.Color(0x101218) } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vShoeP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvShoeP = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vShoeP;\nuniform vec3 uSole;\nuniform vec3 uOut;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float soleTop = 0.083 + 0.032 * smoothstep(0.05, 0.5, -vShoeP.z) + 0.03 * smoothstep(0.25, 0.5, vShoeP.z);
        float sole = 1.0 - smoothstep(soleTop - 0.006, soleTop + 0.006, vShoeP.y);
        float outTop = 0.02 + 0.05 * smoothstep(0.28, 0.5, vShoeP.z);
        float outS = 1.0 - smoothstep(outTop - 0.004, outTop + 0.004, vShoeP.y);
        diffuseColor.rgb = mix(mix(diffuseColor.rgb, uSole, sole * 0.85), uOut, outS);`);
  };
  return m;
}

export class Figure {
  /**
   * facing: +1 = +z を向く（CPU）/ −1 = −z を向く（自分）
   * kit: { shirt, shorts, accent, skin, hair, visor }
   */
  constructor({ facing = 1, kit, low = false, fadeable = false }) {
    this.facing = facing;
    this.group = new THREE.Group();
    this.group.rotation.y = facing > 0 ? 0 : Math.PI;
    this.mats = [];
    const mk = (color, opt = {}) => {
      const m = new THREE.MeshStandardMaterial({ color, roughness: 0.62, metalness: 0.04, ...opt });
      if (fadeable) m.alphaHash = true;
      this.mats.push(m);
      return m;
    };
    const M = this.M = {
      skin: mk(kit.skin, { roughness: 0.55 }), shirt: mk(kit.shirt, { roughness: 0.7 }), shorts: mk(kit.shorts, { roughness: 0.75 }),
      accent: mk(kit.accent, { roughness: 0.5 }), hair: mk(kit.hair, { roughness: 0.4 }), sock: mk(0xf1f3f7, { roughness: 0.8 }),
      visor: mk(0x05070c, { roughness: 0.15, metalness: 0.6, emissive: new THREE.Color(kit.visor), emissiveIntensity: 1.6 }),
      wood: mk(0xb98a55, { roughness: 0.6 }), rubberA: mk(0xd9202c, { roughness: 0.75 }), rubberB: mk(0x0c0c10, { roughness: 0.75 }),
    };
    const seg = low ? 8 : 14;
    const brand0 = typeof window !== 'undefined' ? window.ORPHE_BRAND : null;
    const cyl = (r1, r2, mat) => { const g = new THREE.CylinderGeometry(r2, r1, 1, seg, 1); g.translate(0, 0.5, 0); const m = new THREE.Mesh(g, mat); m.castShadow = true; this.group.add(m); return m; };
    const ball = (r, mat) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.max(6, seg - 4)), mat); m.castShadow = true; this.group.add(m); return m; };
    const P = this.P = {};
    for (const s of ['L', 'R']) {
      P['thigh' + s] = cyl(0.078, 0.056, M.skin); P['short' + s] = cyl(0.092, 0.076, M.shorts);
      P['knee' + s] = ball(0.057, M.skin); P['shin' + s] = cyl(0.055, 0.04, M.skin); P['sock' + s] = cyl(0.044, 0.046, M.sock);
      P['sh' + s] = ball(0.062, M.shirt); P['upper' + s] = cyl(0.047, 0.04, M.skin); P['sleeve' + s] = cyl(0.058, 0.05, M.shirt);
      P['elbow' + s] = ball(0.041, M.skin); P['fore' + s] = cyl(0.04, 0.032, M.skin); P['hand' + s] = ball(0.045, M.skin);
      P['band' + s] = cyl(0.037, 0.037, M.accent);
    }
    // 胴（前後に薄い）・腰
    const tg = new THREE.CylinderGeometry(0.175, 0.135, 1, seg + 4, 1); tg.translate(0, 0.5, 0);
    P.torso = new THREE.Mesh(tg, M.shirt); P.torso.castShadow = true; this.group.add(P.torso);
    P.stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.178, 0.17, 0.09, seg + 4, 1, true), M.accent); this.group.add(P.stripe);
    P.pelvis = ball(0.15, M.shorts);
    P.yoke = ball(0.1, M.shirt);
    // ウェアのロゴ（ORPHE のループのマーク）: 自分は背中、CPU は胸
    P.logo = null;
    if (brand0 && brand0.logoTexture) {
      const lm = new THREE.MeshBasicMaterial({ map: brand0.logoTexture(THREE, { part: 'mark', color: '#ffffff', width: 256, padding: 0.06 }), transparent: true, depthWrite: false, opacity: 0.92 });
      if (fadeable) lm.alphaHash = false;
      P.logo = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.15 * 192 / 352), lm);
      P.logo.renderOrder = 2; this.group.add(P.logo); this.logoMat = lm;
    }
    P.neck = cyl(0.045, 0.042, M.skin);
    // 頭: 球＋髪＋バイザー（顔は描かない。光るバイザーが目印）
    P.head = new THREE.Group(); this.group.add(P.head);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.105, seg + 4, seg), M.skin); skull.scale.set(0.95, 1.1, 1.02); skull.castShadow = true; P.head.add(skull);
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.112, seg + 4, seg, 0, Math.PI * 2, 0, Math.PI * 0.56), M.hair); hair.position.set(0, 0.012, -0.012); hair.rotation.x = -0.28; hair.castShadow = true; P.head.add(hair);
    const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.104, 0.104, 0.05, seg + 6, 1, true, -1.15, 2.3), M.visor); visor.position.set(0, 0.015, 0.006); P.head.add(visor);
    M.visor.side = THREE.DoubleSide;
    // ラケット（+Y が柄から先端、+Z がフォア面の法線）
    const R = this.racket = new THREE.Group(); this.group.add(R);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.1, 0.022), M.wood); handle.position.y = 0.0; handle.castShadow = true; R.add(handle);
    const bladeG = new THREE.CylinderGeometry(0.078, 0.078, 0.012, low ? 16 : 28); bladeG.rotateX(Math.PI / 2);
    const blade = new THREE.Mesh(bladeG, [M.wood, M.rubberA, M.rubberB]); blade.scale.set(1, 1.07, 1); blade.position.y = 0.125; blade.castShadow = true; R.add(blade);
    this.bladeOffset = 0.125;
    // シューズ
    this.shoes = [];
    const brand = typeof window !== 'undefined' ? window.ORPHE_BRAND : null;
    const sm = shoeMaterial(kit.accent);
    if (fadeable) sm.alphaHash = true;
    this.mats.push(sm);
    for (const s of ['L', 'R']) {
      const pivot = new THREE.Group(); this.group.add(pivot);
      let mesh = null;
      if (brand && window.ORPHE_SHOE_DATA) { try { mesh = brand.shoeMesh(THREE, { side: s, material: sm }); } catch (e) { mesh = null; } }
      if (mesh) { mesh.scale.setScalar(DIM.shoe); mesh.position.set(-SHOE_ANKLE.x * DIM.shoe, 0, -SHOE_ANKLE.z * DIM.shoe); }
      else { mesh = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.27), sm); mesh.position.set(0, 0.04, 0.06); mesh.castShadow = true; }
      pivot.add(mesh);
      this.shoes.push(pivot);
    }

    // ---- 状態
    this.pos = V3(0, 0, 0);                    // 立ち位置（世界座標の x, z）
    this.vel = V3();
    this.ready = 1;                            // 0 = 立って休む / 1 = 構える
    this.prep = 0; this.prepSide = 'fh'; this.prepLift = 0;   // テイクバックの深さ
    this.swing = null;                         // { t, side, lift, power, contact(local), whiff }
    this.emote = 'none'; this.emoteT = 0;
    this.emoteTurn = 0;                        // 喜ぶとき、体をどちらへ向けるか（−1 = 右手の側 … +1 = 左手の側。カメラのいる側）
    this.serve = 0; this.toss = 0;             // 0..1（ボールを持つ手・トスの腕）
    this.look = V3(0, 1, 3);                   // 見る先（世界座標）
    this.fade = 1;
    this.t = Math.random() * 10;
    this.wig = [0, 0, 0];                      // 実際の手の動き（センサー）でラケットが少し揺れる
    // 足（世界座標で接地）
    this.feet = [
      { p: V3(0.21, 0, 0.04), from: V3(), to: V3(), u: 1, lift: 0 },
      { p: V3(-0.21, 0, -0.05), from: V3(), to: V3(), u: 1, lift: 0 },
    ];
    this._feetInit = false;
    // なめらかにする値
    this.s = { twist: 0, lean: 0.2, side: 0, hipY: 0.84, hipX: 0, hipZ: 0, headPitch: 0 };
    this.J = { hip: V3(), neck: V3(), head: V3(), shL: V3(), shR: V3(), elL: V3(), elR: V3(), haL: V3(), haR: V3(), hipL: V3(), hipR: V3(), knL: V3(), knR: V3(), anL: V3(), anR: V3() };
    this.handR = V3(-0.3, 1.02, 0.34); this.handL = V3(0.24, 0.98, 0.3);
    this.rH = V3(0, 1, 0); this.rN = V3(0, 0, 1);
    this._tw = V3(); this._tl = V3();
  }

  toLocal(w, out) { return out.set((w.x - this.pos.x) * this.facing, w.y, (w.z - this.pos.z) * this.facing); }
  toWorld(l, out) { return out.set(this.pos.x + l.x * this.facing, l.y, this.pos.z + l.z * this.facing); }
  /** ラケットの面の中心（世界座標） */
  racketWorld(out) { _a.copy(this.handR).addScaledVector(this.rH, this.bladeOffset); return this.toWorld(_a, out); }
  /** ボールを乗せる手のひら（世界座標） */
  palmWorld(out) { _a.copy(this.handL); _a.y += 0.06; return this.toWorld(_a, out); }

  /** 打つ。world = ボールの位置。side: 'fh' | 'bh'、lift −1..1、power 0..1、aim −1..1（自分から見て右が +） */
  strike({ world, side = 'fh', lift = 0, power = 0.6, aim = 0, whiff = false }) {
    const c = V3();
    if (world) this.toLocal(world, c); else c.set(side === 'fh' ? -0.5 : 0.12, 1.0, 0.42);
    // 腕の届く範囲に収める
    c.x = clamp(c.x, -0.95, 0.75); c.y = clamp(c.y, 0.45, 1.95); c.z = clamp(c.z, 0.05, 0.85);
    this.swing = { t: 0, side, lift, power, contact: c, whiff, aim: aim * this.facing };
    this.prep = 0;
  }
  setEmote(name) { if (this.emote !== name) { this.emote = name; this.emoteT = 0; } }

  update(dt, moveTarget) {
    this.t += dt;
    const S = this.s, J = this.J, f = this.facing;
    // ---- 立ち位置
    if (moveTarget) {
      const px = this.pos.x, pz = this.pos.z;
      this.pos.x = moveTarget.x; this.pos.z = moveTarget.z;
      if (dt > 0) this.vel.set((this.pos.x - px) / dt, 0, (this.pos.z - pz) / dt);
    }
    this.group.position.set(this.pos.x, 0, this.pos.z);
    const speed = Math.hypot(this.vel.x, this.vel.z);

    // ---- 足運び（世界座標で接地。離れたら小さく素早くステップ）
    const stance = this.emote === 'none' ? 0.23 + 0.03 * this.ready : 0.16;
    const want = [V3(stance, 0, 0.07), V3(-stance, 0, -0.06)];
    if (this.swing && !this.swing.whiff && this.swing.t < 0.5) { if (this.swing.side === 'fh') want[0].z += 0.1; else want[1].z += 0.08; }
    for (let i = 0; i < 2; i++) {
      this.toWorld(want[i], want[i]); want[i].y = 0;
      const ft = this.feet[i];
      if (!this._feetInit) { ft.p.copy(want[i]); ft.u = 1; }
      if (ft.u < 1) {
        ft.u = Math.min(1, ft.u + dt / 0.13);
        ft.to.copy(want[i]).addScaledVector(this.vel, 0.06);
        ft.p.lerpVectors(ft.from, ft.to, smooth(ft.u));
        ft.lift = Math.sin(ft.u * Math.PI) * 0.06;
      } else {
        ft.lift = 0;
        const d = Math.hypot(ft.p.x - want[i].x, ft.p.z - want[i].z);
        const other = this.feet[1 - i];
        if (d > 0.5) { ft.p.copy(want[i]); }
        else if (d > (speed > 0.4 ? 0.1 : 0.16) && other.u >= 1) { ft.from.copy(ft.p); ft.u = 0; }
      }
    }
    this._feetInit = true;

    // ---- スイングの進行と、手の目標
    const sw = this.swing;
    let twistT = 0, leanT = 0.16 + 0.2 * this.ready, sideT = 0, hipYT = 0.93 - 0.11 * this.ready, hipXT = 0, hipZT = 0;
    const hr = this._tw, hl = this._tl;                      // 右手・左手の目標（ローカル）
    const lift = sw ? sw.lift : this.prepLift;
    const bob = Math.sin(this.t * 5.2) * 0.012 * this.ready;
    hr.set(-0.3, 1.0 + bob, 0.36); hl.set(0.25, 0.97 + bob, 0.3);
    const rh = V3(-0.2, 0.8, 0.55), rn = V3(0.25, 0.05, 1);   // ラケット: 柄の向き・面の法線
    const fhBack = () => { hr.set(-0.6, 0.94 - 0.22 * lift, -0.02); rh.set(-0.8, -0.1 - 0.35 * lift, -0.5); rn.set(0.4, -0.25 * lift, 1); };
    const bhBack = () => { hr.set(0.2, 0.96 - 0.16 * lift, 0.2); rh.set(0.85, 0.15 - 0.3 * lift, 0.1); rn.set(-0.3, -0.2 * lift, 1); };
    if (!sw) {
      const p = smooth(this.prep);
      if (p > 0.001) {
        const r0 = hr.clone(), h0 = rh.clone(), n0 = rn.clone();
        if (this.prepSide === 'fh') { fhBack(); twistT = -0.75 * p; hipXT = -0.05 * p; hl.set(0.3, 1.08, 0.42); }
        else { bhBack(); twistT = 0.5 * p; hipXT = 0.03 * p; hl.set(0.34, 0.9, 0.16); }
        hr.lerpVectors(r0, hr, p); rh.lerpVectors(h0, rh, p); rn.lerpVectors(n0, rn, p);
        hipYT -= 0.04 * p * (1 + 0.6 * Math.max(0, lift));
        leanT += 0.08 * p;
      }
    } else {
      sw.t += dt;
      const T1 = 0.3, T2 = 0.62;
      const fh = sw.side === 'fh';
      // インパクトの姿勢
      const cH = fh ? V3(-0.93, 0.12 + 0.2 * Math.max(0, sw.contact.y - 1.25), 0.3) : V3(0.72, 0.22, 0.6);
      cH.normalize();
      const cN = V3(sw.aim * 0.5, -0.32 * sw.lift, 1);
      const cP = sw.contact.clone().addScaledVector(cH, -this.bladeOffset);
      // フォロースルーの終点
      const fP = fh ? V3(0.2 + 0.1 * sw.power, 1.3 + 0.28 * sw.lift + 0.1 * sw.power, 0.42) : V3(-0.6, 1.14 + 0.24 * sw.lift, 0.36);
      if (sw.contact.y > 1.3) { fP.y = fh ? 0.95 : 0.9; fP.z = 0.55; }      // スマッシュは上から叩きつける
      const fH = fh ? V3(0.55, 0.75, 0.3) : V3(-0.6, 0.7, 0.4);
      const fN = fh ? V3(0.7, -0.3 * sw.lift, 0.6) : V3(-0.6, -0.2 * sw.lift, 0.7);
      if (sw.t < T1) {
        const u = easeOut(sw.t / T1);
        const mid = cP.clone().lerp(fP, 0.5); mid.z += 0.22; mid.y += 0.05 * sw.lift;
        // 2 次ベジェ: インパクト → 前へ押し出す → 振り抜き
        hr.set(0, 0, 0).addScaledVector(cP, (1 - u) * (1 - u)).addScaledVector(mid, 2 * u * (1 - u)).addScaledVector(fP, u * u);
        rh.lerpVectors(cH, fH, u); rn.lerpVectors(cN, fN, u);
        twistT = fh ? -0.1 + 0.75 * u : 0.15 - 0.5 * u;
        hipXT = fh ? 0.06 * u : -0.03 * u; hipZT = 0.06 * (1 - u);
        leanT += 0.1 * (1 - u); hipYT += 0.03 * u * Math.max(0, sw.lift) - 0.03 * (1 - u);
        hl.set(fh ? 0.3 : 0.36, 0.92, fh ? 0.12 : 0.1);
      } else if (sw.t < T2) {
        const u = smooth((sw.t - T1) / (T2 - T1));
        const r0 = hr.clone(), h0 = rh.clone(), n0 = rn.clone();
        hr.lerpVectors(fP, r0, u); rh.lerpVectors(fH, h0, u); rn.lerpVectors(fN, n0, u);
        twistT = (fh ? 0.65 : -0.35) * (1 - u);
      } else this.swing = null;
    }
    // サーブ: ボールを乗せた手を前に出す → トスで上げる
    if (this.serve > 0.001 || this.toss > 0.001) {
      const s = smooth(this.serve), t = Math.sin(clamp(this.toss, 0, 1) * Math.PI);
      hl.lerp(_a.set(-0.1, 1.0 + 0.34 * t, 0.46), Math.max(s, t));
      if (!sw) { hr.lerp(_a.set(-0.5, 0.98, 0.06), s * 0.8); twistT += -0.35 * s; }
    }
    // 喜ぶ・うなだれる
    if (this.emote !== 'none') {
      this.emoteT += dt;
      const e = smooth(this.emoteT / 0.3);
      if (this.emote === 'win') {
        const pump = Math.sin(this.emoteT * 11) * 0.05 * Math.exp(-this.emoteT * 0.8);
        hr.lerp(_a.set(-0.34, 1.62 + pump, 0.2), e); rh.lerp(_a.set(-0.1, 1, 0.1), e); rn.lerp(_a.set(0.4, 0, 1), e);
        hl.lerp(_a.set(0.36, 1.2 + pump * 0.6, 0.26), e);
        hipYT = 0.93 + Math.abs(Math.sin(this.emoteT * 5.5)) * 0.07 * Math.exp(-this.emoteT * 0.7); leanT = -0.06;
        twistT = 0.62 * this.emoteTurn * e;               // カメラのほうへ胸を向ける
      } else {
        hr.lerp(_a.set(-0.3, 0.72, 0.12), e); rh.lerp(_a.set(-0.1, -1, 0.25), e);
        hl.lerp(_a.set(0.3, 0.74, 0.1), e);
        hipYT = 0.92; leanT = 0.24; S.headPitch += (0.5 - S.headPitch) * Math.min(1, dt * 6);
      }
    }
    if (this.emote !== 'lose') S.headPitch += (0 - S.headPitch) * Math.min(1, dt * 6);
    // 手はすぐ動かす（インパクトは 1 フレームで届く）。体はなめらかに
    const hk = sw ? 1 : 1 - Math.exp(-16 * dt);
    this.handR.lerp(hr, hk); this.handL.lerp(hl, 1 - Math.exp(-14 * dt));
    this.rH.lerp(rh.normalize(), sw ? 1 : 1 - Math.exp(-14 * dt)).normalize();
    this.rN.lerp(rn.normalize(), sw ? 1 : 1 - Math.exp(-14 * dt)).normalize();
    const kb = 1 - Math.exp(-(sw ? 26 : 11) * dt);
    S.twist += (twistT - S.twist) * kb; S.lean += (leanT - S.lean) * kb; S.side += (sideT - S.side) * kb;
    S.hipX += (hipXT - S.hipX) * kb; S.hipZ += (hipZT - S.hipZ) * kb;

    // ---- 関節
    // 足首（ローカル）
    const an = [J.anL, J.anR];
    let maxD = 0;
    for (let i = 0; i < 2; i++) {
      const ft = this.feet[i];
      this.toLocal(ft.p, an[i]); an[i].y = DIM.ankle + ft.lift;
      maxD = Math.max(maxD, Math.hypot(an[i].x - S.hipX - (i === 0 ? DIM.hipW : -DIM.hipW), an[i].z - S.hipZ));
    }
    // 足が離れているほど腰を落とす（脚が届くように）
    const reach = DIM.thigh + DIM.shin - 0.02;
    hipYT = Math.min(hipYT, DIM.ankle + Math.sqrt(Math.max(0.09, reach * reach - maxD * maxD)) - 0.01);
    S.hipY += (hipYT - S.hipY) * (1 - Math.exp(-14 * dt));
    J.hip.set(S.hipX, S.hipY + bob * 0.6, S.hipZ);
    // 胴の向き: ひねり（Y）→ 前傾（X）→ 横の傾き（Z）
    const qT = this._qT || (this._qT = new THREE.Quaternion());
    qT.setFromEuler(new THREE.Euler(S.lean, S.twist, S.side, 'YXZ'));
    const qP = this._qP || (this._qP = new THREE.Quaternion());
    qP.setFromEuler(new THREE.Euler(0, S.twist * 0.45, 0));
    J.neck.set(0, DIM.spine, 0).applyQuaternion(qT).add(J.hip);
    J.shL.set(DIM.shW, -0.035, 0).applyQuaternion(qT).add(J.neck);
    J.shR.set(-DIM.shW, -0.035, 0).applyQuaternion(qT).add(J.neck);
    J.hipL.set(DIM.hipW, -0.03, 0).applyQuaternion(qP).add(J.hip);
    J.hipR.set(-DIM.hipW, -0.03, 0).applyQuaternion(qP).add(J.hip);
    // 腕
    ik2(J.shR, this.handR, DIM.upper, DIM.fore, _d.set(-0.55, -0.75, -0.45), J.elR, J.haR);
    ik2(J.shL, this.handL, DIM.upper, DIM.fore, _d.set(0.55, -0.75, -0.45), J.elL, J.haL);
    // 脚（ひざは前・やや外）
    ik2(J.hipL, J.anL, DIM.thigh, DIM.shin, _d.set(0.22, 0.1, 1), J.knL, _c);
    ik2(J.hipR, J.anR, DIM.thigh, DIM.shin, _d.set(-0.22, 0.1, 1), J.knR, _c);

    // ---- メッシュを関節に合わせる
    const P = this.P;
    const link = (mesh, a, b, f0 = 0, f1 = 1) => {
      _a.subVectors(b, a);
      const L = _a.length();
      _b.copy(_a).normalize();
      mesh.position.copy(a).addScaledVector(_a, f0);
      mesh.quaternion.setFromUnitVectors(UP, _b);
      mesh.scale.set(1, Math.max(0.001, L * (f1 - f0)), 1);
    };
    link(P.thighL, J.hipL, J.knL); link(P.thighR, J.hipR, J.knR);
    link(P.shortL, J.hipL, J.knL, -0.05, 0.55); link(P.shortR, J.hipR, J.knR, -0.05, 0.55);
    link(P.shinL, J.knL, J.anL); link(P.shinR, J.knR, J.anR);
    link(P.sockL, J.knL, J.anL, 0.72, 1.02); link(P.sockR, J.knR, J.anR, 0.72, 1.02);
    P.kneeL.position.copy(J.knL); P.kneeR.position.copy(J.knR);
    link(P.upperL, J.shL, J.elL); link(P.upperR, J.shR, J.elR);
    link(P.sleeveL, J.shL, J.elL, 0, 0.5); link(P.sleeveR, J.shR, J.elR, 0, 0.5);
    link(P.foreL, J.elL, J.haL); link(P.foreR, J.elR, J.haR);
    link(P.bandL, J.elL, J.haL, 0.78, 0.9); link(P.bandR, J.elR, J.haR, 0.78, 0.9);
    P.elbowL.position.copy(J.elL); P.elbowR.position.copy(J.elR);
    P.shL.position.copy(J.shL); P.shR.position.copy(J.shR);
    P.handL.position.copy(J.haL); P.handR.position.copy(J.haR);
    // 胴: 腰 → 首。前後に薄くする
    _a.subVectors(J.neck, J.hip);
    P.torso.position.copy(J.hip).addScaledVector(_a, -0.02);
    P.torso.quaternion.copy(qT); P.torso.scale.set(1, _a.length() * 1.03, 0.66);
    P.stripe.position.copy(J.hip).addScaledVector(_a, 0.8); P.stripe.quaternion.copy(qT); P.stripe.scale.set(1, 1, 0.66);
    P.pelvis.position.copy(J.hip); P.pelvis.position.y -= 0.02; P.pelvis.quaternion.copy(qP); P.pelvis.scale.set(1.02, 0.78, 0.8);
    P.yoke.position.copy(J.neck).addScaledVector(_a, -0.035); P.yoke.quaternion.copy(qT); P.yoke.scale.set(1.86, 0.62, 1.12);
    if (P.logo) {
      const back = f < 0;                       // 自分（カメラに背を向ける）は背中に
      P.logo.position.set(0, DIM.spine * 0.7, back ? -0.118 : 0.117).applyQuaternion(qT).add(J.hip);
      P.logo.quaternion.copy(qT); if (back) P.logo.quaternion.multiply(_q.setFromAxisAngle(UP, Math.PI));
      this.logoMat.opacity = 0.92 * clamp((this.fade - 0.5) * 2, 0, 1);
    }
    // 首と頭（ボールを見る）
    _b.set(0, 1, 0).applyQuaternion(qT);
    J.head.copy(J.neck).addScaledVector(_b, 0.17);
    link(P.neck, J.neck, J.head, -0.15, 0.6);
    this.toLocal(this.look, _c).sub(J.head);
    const yaw = clamp(Math.atan2(_c.x, Math.max(0.2, _c.z)), -0.9, 0.9);
    const pitch = clamp(-Math.atan2(_c.y, Math.hypot(_c.x, _c.z)), -0.5, 0.6) + S.headPitch;
    P.head.position.copy(J.head);
    P.head.quaternion.setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'));
    // ラケット
    const X = _a.crossVectors(this.rH, this.rN);
    if (X.lengthSq() < 1e-6) X.set(1, 0, 0);
    X.normalize();
    const Z = _b.crossVectors(X, this.rH).normalize();
    _m.makeBasis(X, this.rH, Z);
    this.racket.quaternion.setFromRotationMatrix(_m);
    if (this.wig[0] || this.wig[1] || this.wig[2]) {
      _q.setFromEuler(new THREE.Euler(clamp(this.wig[0], -0.7, 0.7), clamp(this.wig[1], -0.7, 0.7), clamp(this.wig[2], -0.7, 0.7)));
      this.racket.quaternion.multiply(_q);
    }
    this.racket.position.copy(J.haR);
    // シューズ: 足首の真下に置き、つま先を体の向き（少し外）へ
    for (let i = 0; i < 2; i++) {
      const ft = this.feet[i], piv = this.shoes[i];
      piv.position.set(an[i].x, ft.lift, an[i].z);
      piv.rotation.set(ft.lift * 2.2, (i === 0 ? 0.22 : -0.22) + S.twist * 0.2, 0, 'YXZ');
    }
    // 透け具合（ボールが体の後ろに隠れるとき）
    for (const m of this.mats) if (m.alphaHash) m.opacity = this.fade;
  }
}

export const KITS = {
  you: { shirt: 0x13b8e0, shorts: 0x0b1326, accent: 0xb6ff3c, skin: 0xe9b995, hair: 0x15171f, visor: 0x22e3ff },
  cpu: [
    { shirt: 0xff4d7a, shorts: 0x1a0d18, accent: 0xffd34d, skin: 0xd9a27c, hair: 0x2a1a10, visor: 0xff3d6e },   // easy
    { shirt: 0xff7a2a, shorts: 0x14101c, accent: 0xffffff, skin: 0xc98f68, hair: 0x0e0e12, visor: 0xffb03c },   // normal
    { shirt: 0x7a4dff, shorts: 0x0c0a18, accent: 0xff3d6e, skin: 0xf0c9a8, hair: 0xe8e8f0, visor: 0xc23dff },   // hard
  ],
};
