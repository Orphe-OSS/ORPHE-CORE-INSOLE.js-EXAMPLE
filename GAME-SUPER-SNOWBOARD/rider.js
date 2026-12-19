// rider.js — スノーボーダー（手続きで作った人形）とポーズ。
//
// 板の中心が原点。体は「体の座標」で組む: +x = つま先（胸）の向き、-z = 前足の向き、+y = 上。
// レギュラー（左足が前）は体の座標がそのまま板の座標、グーフィー（右足が前）は体ごと 180° 回す。
// 脚と腕は 2 関節の IK で、腰・肩の位置と足・手の目標から毎フレーム求める（板をどう傾けても脚がつながる）。
import * as THREE from 'three';
import { drawLogo, hasBrand } from './brand.js';

const THIGH = 0.43, SHIN = 0.42, UPPER = 0.28, FORE = 0.26;
const STANCE = 0.27;       // 板の中心から各ビンディングまで
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const V = () => new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0), DOWN = new THREE.Vector3(0, -1, 0);

/**
 * 板の柄。デッキ（上）: ビンディングのあいだに ORPHE の文字、ノーズとテールにループのマーク。
 * ソール（下）: SUPER VIRTUAL の文字の両側にループのマーク（空中で板の裏が見えたときに読める）。
 */
function boardTexture(top) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 1024;
  const ctx = c.getContext('2d');
  if (top) {
    const g = ctx.createLinearGradient(0, 0, 0, 1024);
    g.addColorStop(0, '#22e3ff'); g.addColorStop(0.55, '#7af07a'); g.addColorStop(1, '#b6ff3c');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 1024);
    const ink = 'rgba(6,20,40,0.92)';
    if (hasBrand) {
      drawLogo(ctx, { part: 'word', color: ink, cx: 128, cy: 512, h: 88, rot: -Math.PI / 2 });
      drawLogo(ctx, { part: 'mark', color: ink, cx: 128, cy: 84, h: 78 });
      drawLogo(ctx, { part: 'mark', color: ink, cx: 128, cy: 940, h: 78 });
    } else {
      ctx.fillStyle = ink;
      ctx.save(); ctx.translate(128, 512); ctx.rotate(-Math.PI / 2);
      ctx.font = '150px "Bebas Neue", "Arial Narrow", Impact, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('ORPHE', 0, 8);
      ctx.restore();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fillRect(0, 150, 256, 10); ctx.fillRect(0, 864, 256, 10);
  } else {
    ctx.fillStyle = '#0b1220'; ctx.fillRect(0, 0, 256, 1024);
    ctx.fillStyle = '#ff3d6e';
    ctx.save(); ctx.translate(128, 512); ctx.rotate(Math.PI / 2);
    ctx.font = '170px "Bebas Neue", "Arial Narrow", Impact, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('SUPER VIRTUAL', 0, 10, hasBrand ? 540 : 900);
    ctx.restore();
    if (hasBrand) {
      drawLogo(ctx, { part: 'mark', color: '#ffffff', cx: 128, cy: 150, h: 104, alpha: 0.95 });
      drawLogo(ctx, { part: 'mark', color: '#ffffff', cx: 128, cy: 874, h: 104, alpha: 0.95 });
    }
    ctx.fillStyle = '#22e3ff'; ctx.fillRect(0, 0, 256, 60); ctx.fillStyle = '#b6ff3c'; ctx.fillRect(0, 964, 256, 60);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

function boardGeometries() {
  // 上から見た輪郭（ツインチップ）を押し出し、ノーズとテールを反らせる
  const L = 0.78, W = 0.135, R = 0.135;
  const shape = new THREE.Shape();
  shape.moveTo(-W, -L + R);
  shape.absarc(0, -L + R, R, Math.PI, 0, false);
  shape.lineTo(W * 0.93, 0); shape.lineTo(W, L - R);
  shape.absarc(0, L - R, R, 0, Math.PI, false);
  shape.lineTo(-W * 0.93, 0); shape.lineTo(-W, -L + R);
  const bend = (g, y0) => {
    // shape は (x, y) 平面: y → 板の長手（z）、押し出し（z）→ 厚み（y）
    g.rotateX(Math.PI / 2);
    const p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      const k = Math.max(0, Math.abs(z) - 0.50);
      p.setY(i, p.getY(i) + y0 + k * k * 1.1);
      uv.setXY(i, x / (2 * W) + 0.5, z / (2 * L) + 0.5);
    }
    g.computeVertexNormals();
    return g;
  };
  const deck = bend(new THREE.ExtrudeGeometry(shape, { depth: 0.014, bevelEnabled: false, curveSegments: 10, steps: 1 }), 0.014);
  const sole = bend(new THREE.ShapeGeometry(shape, 10), -0.002);   // 下向きの面（ソールの柄）
  return { deck, sole };
}

export function createRider({ jacket = 0xff3d6e, pants = 0x16233f, lowQuality = false } = {}) {
  const root = new THREE.Group();          // 板の中心（雪面の位置）
  const align = new THREE.Group();         // 雪面の傾きに合わせる
  const heading = new THREE.Group();       // 進行方向 + 回転
  const body = new THREE.Group();          // スタンス（レギュラー / グーフィー）
  const tumble = new THREE.Group();        // 転倒
  root.add(align); align.add(heading); heading.add(tumble); tumble.add(body);

  const mat = (color, roughness = 0.7, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });
  const mJacket = mat(jacket, 0.72), mPants = mat(pants, 0.8), mBoot = mat(0x10131a, 0.55), mGlove = mat(0x14171f, 0.6);
  const mHelmet = mat(0xf4f6fa, 0.3), mSkin = mat(0xe2b08c, 0.6), mStripe = mat(0x22e3ff, 0.5, { emissive: 0x22e3ff, emissiveIntensity: 0.25 });
  const mLens = mat(0xffb020, 0.18, { metalness: 0.6, emissive: 0xff7a10, emissiveIntensity: 0.9 });
  const mBinding = mat(0x1b2030, 0.5);
  const seg = lowQuality ? 8 : 12;
  const add = (parent, geo, material, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z); m.castShadow = true;
    parent.add(m);
    return m;
  };
  /** 原点から -Y に伸びる手足の部品。 */
  const limb = (r0, r1, len) => new THREE.CylinderGeometry(r0, r1, len, seg, 1).translate(0, -len / 2, 0);

  // ---- 板・ビンディング・ブーツ（板と一緒に傾く）
  const boardRoll = new THREE.Group();
  body.add(boardRoll);
  const boardMats = [
    new THREE.MeshStandardMaterial({ map: boardTexture(true), roughness: 0.35 }),
    mat(0x0b1220, 0.4),
  ];
  const boardGeo = boardGeometries();
  const board = new THREE.Mesh(boardGeo.deck, boardMats);
  board.castShadow = true;
  boardRoll.add(board);
  boardRoll.add(new THREE.Mesh(boardGeo.sole, new THREE.MeshStandardMaterial({ map: boardTexture(false), roughness: 0.3, side: THREE.DoubleSide })));
  const boots = [];
  for (const sgn of [-1, 1]) {
    const g = new THREE.Group();
    g.position.set(0, 0.014, sgn * STANCE);
    g.rotation.y = sgn * -0.21;       // ダックスタンス
    add(g, new THREE.BoxGeometry(0.30, 0.03, 0.14), mBinding, 0, 0.015, 0);
    add(g, new THREE.BoxGeometry(0.05, 0.16, 0.13), mBinding, -0.12, 0.10, 0);      // ハイバック
    add(g, new THREE.BoxGeometry(0.29, 0.10, 0.115), mBoot, 0.012, 0.08, 0);        // 足
    add(g, new THREE.CylinderGeometry(0.058, 0.066, 0.18, seg), mBoot, -0.075, 0.19, 0);  // 足首
    boardRoll.add(g);
    boots.push(g);
  }

  // ---- 体
  const hipsMesh = add(body, new THREE.SphereGeometry(0.135, seg, 8), mPants);
  hipsMesh.scale.set(0.95, 0.85, 1.3);
  const torso = new THREE.Group();
  body.add(torso);
  const chestGeo = new THREE.CapsuleGeometry(0.135, 0.27, 4, seg);
  const chest = add(torso, chestGeo, mJacket, 0, 0.27, 0);
  chest.scale.set(0.86, 1, 1.38);
  const hem = add(torso, new THREE.CylinderGeometry(0.145, 0.16, 0.16, seg), mJacket, 0, 0.06, 0);
  hem.scale.set(0.9, 1, 1.32);
  const stripe = add(torso, new THREE.CylinderGeometry(0.141, 0.141, 0.05, seg), mStripe, 0, 0.33, 0);
  stripe.scale.set(0.9, 1, 1.42);
  add(torso, new THREE.CylinderGeometry(0.05, 0.06, 0.08, 8), mSkin, 0.01, 0.55, 0);
  // フード
  const hood = add(torso, new THREE.SphereGeometry(0.1, 8, 6), mJacket, -0.085, 0.5, 0);
  hood.scale.set(0.8, 0.9, 1.3);
  const head = new THREE.Group();
  head.position.set(0.015, 0.67, 0);
  torso.add(head);
  const helmet = add(head, new THREE.SphereGeometry(0.128, 14, 10), mHelmet);
  helmet.scale.set(1.05, 1.0, 0.98);
  add(head, new THREE.SphereGeometry(0.1, 10, 8), mSkin, 0.035, -0.045, 0).scale.set(0.9, 0.95, 0.85);
  // ゴーグル（顔の前の帯）とヘルメットのライン
  const lens = add(head, new THREE.SphereGeometry(0.118, 12, 6, -Math.PI * 0.42 + Math.PI / 2, Math.PI * 0.84, Math.PI * 0.36, Math.PI * 0.2), mLens);
  lens.rotation.y = -Math.PI / 2; lens.scale.set(1.0, 1.0, 1.0); lens.position.set(0.018, -0.005, 0);
  const band = add(head, new THREE.TorusGeometry(0.129, 0.012, 6, 20), mStripe, 0, 0.0, 0);
  band.rotation.x = Math.PI / 2;

  const bones = {
    thigh: [add(body, limb(0.082, 0.064, THIGH), mPants), add(body, limb(0.082, 0.064, THIGH), mPants)],
    shin: [add(body, limb(0.066, 0.06, SHIN), mPants), add(body, limb(0.066, 0.06, SHIN), mPants)],
    knee: [add(body, new THREE.SphereGeometry(0.068, 8, 6), mPants), add(body, new THREE.SphereGeometry(0.068, 8, 6), mPants)],
    upper: [add(body, limb(0.058, 0.048, UPPER), mJacket), add(body, limb(0.058, 0.048, UPPER), mJacket)],
    fore: [add(body, limb(0.05, 0.042, FORE), mJacket), add(body, limb(0.05, 0.042, FORE), mJacket)],
    shoulder: [add(body, new THREE.SphereGeometry(0.066, 8, 6), mJacket), add(body, new THREE.SphereGeometry(0.066, 8, 6), mJacket)],
    elbow: [add(body, new THREE.SphereGeometry(0.05, 8, 6), mJacket), add(body, new THREE.SphereGeometry(0.05, 8, 6), mJacket)],
    hand: [add(body, new THREE.SphereGeometry(0.055, 8, 6), mGlove), add(body, new THREE.SphereGeometry(0.055, 8, 6), mGlove)],
  };

  // 影（低品質のとき用の丸い影。高品質ではシャドウマップ）
  const blob = new THREE.Mesh(
    new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x1a2a55, transparent: true, opacity: 0.35, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
  blob.visible = false;

  // ---- IK
  const _a = V(), _b = V(), _c = V(), _d = V(), _q = new THREE.Quaternion();
  function placeBone(mesh, from, to) {
    mesh.position.copy(from);
    _a.subVectors(to, from).normalize();
    mesh.quaternion.setFromUnitVectors(DOWN, _a);
  }
  /** 2 関節 IK。root → target、長さ l1, l2、pole は関節を張り出す向き。関節の位置を out に入れる。 */
  function solve2(rootP, target, l1, l2, pole, out) {
    _a.subVectors(target, rootP);
    let d = _a.length();
    const maxD = (l1 + l2) * 0.999;
    if (d > maxD) { _a.multiplyScalar(maxD / d); d = maxD; target.copy(rootP).add(_a); }
    _a.normalize();
    const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
    const hgt = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    // pole から軸方向の成分を除いたものが張り出す向き
    _b.copy(pole).addScaledVector(_a, -pole.dot(_a));
    if (_b.lengthSq() < 1e-6) _b.set(1, 0, 0);
    _b.normalize();
    out.copy(rootP).addScaledVector(_a, x).addScaledVector(_b, hgt);
    return out;
  }

  // ポーズの状態（なめらかに追従させる値）
  const P = {
    toe: 0, crouch: 0.25, air: 0, tuck: 0, grabToe: 0, grabHeel: 0, grabNose: 0, grabTail: 0,
    spin: 0, celebrate: 0, crash: 0, idle: 1, speedK: 0, wind: 0,
  };
  const hips = V(), neck = V(), tAxis = V(), knee = V(), elbowP = V();
  const hipJ = [V(), V()], ankle = [V(), V()], shoulderJ = [V(), V()], hand = [V(), V()], pole = V();
  const qT = new THREE.Quaternion(), qTwist = new THREE.Quaternion(), qLean = new THREE.Quaternion();
  let time = 0, tumbleA = 0;

  /**
   * target: { toe, crouch, air, tuck, grab: null|'toe'|'heel'|'nose'|'tail', spinRate, celebrate, crash, idle, speed }
   * toe は体の座標（+ = つま先側のエッジ）。
   */
  function pose(target, dt) {
    time += dt;
    const k = (rate) => 1 - Math.exp(-dt * rate);
    P.toe += (target.toe - P.toe) * k(14);
    P.crouch += (target.crouch - P.crouch) * k(12);
    P.air += ((target.air ? 1 : 0) - P.air) * k(9);
    P.tuck += ((target.tuck || 0) - P.tuck) * k(8);
    P.grabToe += ((target.grab === 'toe' ? 1 : 0) - P.grabToe) * k(13);
    P.grabHeel += ((target.grab === 'heel' ? 1 : 0) - P.grabHeel) * k(13);
    P.grabNose += ((target.grab === 'nose' ? 1 : 0) - P.grabNose) * k(13);
    P.grabTail += ((target.grab === 'tail' ? 1 : 0) - P.grabTail) * k(13);
    P.spin += (clamp((target.spinRate || 0) / 620, -1, 1) - P.spin) * k(10);
    P.celebrate += ((target.celebrate ? 1 : 0) - P.celebrate) * k(5);
    P.crash += ((target.crash ? 1 : 0) - P.crash) * k(target.crash ? 14 : 4);
    P.idle += ((target.idle ? 1 : 0) - P.idle) * k(4);
    P.speedK += (clamp((target.speed || 0) / 24, 0, 1) - P.speedK) * k(3);

    const grab = Math.max(P.grabToe, P.grabHeel, P.grabNose, P.grabTail);
    const toe = P.toe * (1 - P.air * 0.6);
    const breathe = Math.sin(time * 1.8) * 0.006 * P.idle;
    const chatter = Math.sin(time * 31) * 0.004 * P.speedK * (1 - P.air);

    // 板の傾き（エッジ）。グラブ中は板をつかむ手の側に少しひねる（スタイル）
    const roll = -toe * 0.66 + P.air * (P.grabToe * -0.38 + P.grabHeel * 0.38);
    const pitchB = P.air * (P.grabNose * 0.30 - P.grabTail * 0.30) + P.tuck * 0.02;
    boardRoll.rotation.set(pitchB, 0, roll);
    boardRoll.position.y = Math.abs(Math.sin(roll)) * 0.115 * (1 - P.air);

    // 腰
    const crouch = clamp(P.crouch + Math.abs(toe) * 0.22 + P.tuck * 0.25, 0, 1);
    let H = lerp(0.83, 0.56, crouch) - P.air * (0.10 + grab * 0.14) + breathe + chatter;
    H = lerp(H, 0.42, P.crash * 0.8);
    const lean = toe > 0 ? toe * 0.46 : toe * 0.30;
    hips.set(Math.sin(lean) * H + (toe < 0 ? toe * 0.13 : toe * 0.02) - 0.02, Math.cos(lean) * H + boardRoll.position.y, -0.03 * P.tuck);
    hipsMesh.position.copy(hips);

    // 胴: つま先側へ前かがみ + 進行方向へひねる
    const flex = 0.30 + crouch * 0.42 + (toe < 0 ? -toe * 0.34 : -toe * 0.10) + P.air * 0.10 + grab * 0.22 - P.celebrate * 0.2;
    const tl = flex + lean * 0.35;
    tAxis.set(Math.sin(tl), Math.cos(tl), -0.05 * P.tuck).normalize();
    qLean.setFromUnitVectors(UP, tAxis);
    const twist = 0.50 + P.spin * 0.7 + P.tuck * 0.25 - P.celebrate * 0.3 + Math.sin(time * 0.9) * 0.04 * P.idle;
    qTwist.setFromAxisAngle(UP, twist);
    qT.copy(qLean).multiply(qTwist);
    torso.position.copy(hips);
    torso.quaternion.copy(qT);
    head.rotation.set(0, 0.72 + P.spin * 0.5 - P.celebrate * 0.5, -0.12 - crouch * 0.18 - P.tuck * 0.1);
    neck.set(0, 0.5, 0).applyQuaternion(qT).add(hips);

    for (let i = 0; i < 2; i++) {
      const sgn = i === 0 ? -1 : 1;       // 0 = 前足・前の手（-z）
      // ---- 脚
      hipJ[i].set(0, -0.03, sgn * 0.1).applyQuaternion(qTwist).add(hips);
      ankle[i].set(-0.075, 0.30, sgn * STANCE);
      _d.copy(ankle[i]).applyEuler(boardRoll.rotation); _d.y += boardRoll.position.y; ankle[i].copy(_d);
      pole.set(1, 0.15, sgn * 0.55);
      solve2(hipJ[i], ankle[i], THIGH, SHIN, pole, knee);
      placeBone(bones.thigh[i], hipJ[i], knee);
      placeBone(bones.shin[i], knee, ankle[i]);
      bones.knee[i].position.copy(knee);

      // ---- 腕
      shoulderJ[i].set(0, 0.46, sgn * 0.215).applyQuaternion(qT).add(hips);
      bones.shoulder[i].position.copy(shoulderJ[i]);
      const h = hand[i];
      // 滑走中: 前の手は進行方向へ、後ろの手は後ろへ。ターンで上下する
      h.set(0.16 + Math.max(0, -toe) * 0.20, -0.30 + (i === 0 ? toe * 0.10 : -toe * 0.16) + crouch * 0.05, sgn * (0.30 + crouch * 0.06));
      if (toe > 0 && i === 1) h.y -= toe * 0.12;
      if (i === 0) h.z -= 0.06 + P.tuck * 0.08;
      h.x += Math.sin(time * 2.1 + i) * 0.01;
      // 空中: 腕を広げる。回転中は回る向きに振る
      _c.set(0.10 + P.spin * sgn * 0.22, 0.02 + i * 0.06, sgn * 0.46);
      h.lerp(_c, P.air * (1 - grab * 0.5));
      // ゴール: 両手を上げる
      _c.set(0.12, 0.42 + Math.sin(time * 9 + i * 1.3) * 0.05, sgn * 0.30);
      h.lerp(_c, P.celebrate);
      // 転倒: 手をつく
      _c.set(0.30, -0.25, sgn * 0.35); h.lerp(_c, P.crash);
      h.applyQuaternion(qLean).add(shoulderJ[i]);
      // グラブ: 手を板へ
      const gw = i === 1 ? Math.max(P.grabToe, P.grabTail) : Math.max(P.grabHeel, P.grabNose);
      if (gw > 0.001) {
        if (i === 1) _c.set(P.grabToe >= P.grabTail ? 0.15 : 0, 0.03, P.grabToe >= P.grabTail ? 0.03 : 0.72);
        else _c.set(P.grabHeel >= P.grabNose ? -0.15 : 0, 0.03, P.grabHeel >= P.grabNose ? -0.05 : -0.72);
        _c.applyEuler(boardRoll.rotation); _c.y += boardRoll.position.y;
        h.lerp(_c, gw);
      }
      pole.set(-0.25, -0.5, sgn * 0.8);
      solve2(shoulderJ[i], h, UPPER, FORE, pole, elbowP);
      placeBone(bones.upper[i], shoulderJ[i], elbowP);
      placeBone(bones.fore[i], elbowP, h);
      bones.elbow[i].position.copy(elbowP);
      bones.hand[i].position.copy(h);
    }
  }

  /**
   * 位置と向きを置く。
   *   pos: 板の中心、normal: 雪面の法線（空中は進行に合わせた向き）、psi: 進行方向、rot: 回転 [deg]、
   *   goofy: true で右足前、crashT: 転倒の進み（0 = していない）
   */
  function place({ pos, normal, psi, rot, goofy, crash, dt }) {
    root.position.copy(pos);
    _q.setFromUnitVectors(UP, normal);
    align.quaternion.slerp(_q, 1 - Math.exp(-dt * 14));
    heading.rotation.y = -psi - (rot * Math.PI) / 180;
    body.rotation.y = goofy ? Math.PI : 0;
    // 転倒: 進行方向に前転しながら滑る
    if (crash > 0) tumbleA += dt * 9 * Math.min(1, crash * 1.4); else tumbleA += (Math.round(tumbleA / (Math.PI * 2)) * Math.PI * 2 - tumbleA) * Math.min(1, dt * 10);
    tumble.rotation.x = -tumbleA;
    tumble.position.y = Math.abs(Math.sin(tumbleA)) * 0.55;
  }

  return { root, body, blob, pose, place, P, STANCE };
}
