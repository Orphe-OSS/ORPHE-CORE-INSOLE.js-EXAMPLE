// showcase.js — タイトル画面の「展示」: ORPHE のシューズとデッキ。
//
// 右上の接続パネルの下の空きに、ゆっくり揺れるデッキ（裏の柄に ORPHE のロゴ）と、ループのマークの上に立つ左右のシューズを置く。
// カメラの子として同じ 3D シーンに置くので、街と同じ光・同じブルームで描かれる（画面の決まった位置に出る）。
//
// 「リアルとバーチャルを行き来する」: このシューズは実際の足とつながっている。
//   - ORPHE CORE をつなぐと、その足の傾き（SuperMotion.feet[i].euler の pitch / roll）どおりに左右のシューズが傾く。
//   - キーボードでは ← → の傾き（SuperMotion.lean() の仮想の値）で両足が傾く。
//   - 足踏み／ジャンプ（↑ や実際の動き）で、その足のシューズが小さく跳ねてソールが光る。
// 見た目だけを担当し、ルールには何も返さない。
import * as THREE from 'three';
import { buildBoard } from './skater.js';
import { makeShoe, makeSoleMaterial, makeUpperMaterial, logoTexture, logoAspect, hasShoe } from './brand.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const DECK_Y = 0.43;                              // 展示のデッキの高さ（ローカル）

export function createShowcase({ camera, low = false }) {
  if (!hasShoe()) return null;                 // 共通部品がなければ展示は出さない
  const root = new THREE.Group();              // カメラの子。位置と大きさは毎フレーム、画面の空きに合わせる
  root.visible = false;
  camera.add(root);
  const tilt = new THREE.Group();              // 床が少し見える角度に起こす
  tilt.rotation.x = 0.36;
  root.add(tilt);
  const turn = new THREE.Group();              // ゆっくり左右に振る
  tilt.add(turn);

  // ---- 床: ループのマーク（2 つの輪に左右の足が 1 つずつ立つ）
  const MARK_W = 1.16;
  const markMat = new THREE.MeshBasicMaterial({
    map: logoTexture({ part: 'mark', width: 512, pad: 0.04 }), color: new THREE.Color(1.25, 1.25, 1.25),
    transparent: true, opacity: 0.92, depthWrite: false, side: THREE.DoubleSide, fog: false,
  });
  const mark = new THREE.Mesh(new THREE.PlaneGeometry(MARK_W, MARK_W / logoAspect('mark')), markMat);
  mark.rotation.x = -Math.PI / 2;
  mark.position.y = 0.002;
  turn.add(mark);

  // ---- シューズ（展示なので実寸より大きめ。デッキ 0.8 m に対して 0.5）
  const LEN = 0.5;
  const soleMats = [0, 1].map(() => makeSoleMaterial({ intensity: 0.3 }));
  const upperMat = makeUpperMaterial({ emissive: 0xcfd8ff, intensity: 0.2 });   // 夜の街でも形が読めるよう、ほんの少しだけ持ち上げる
  const feet = [0, 1].map((i) => {
    // i = 0: 左足（CORE 01）/ 1: 右足（CORE 02）。履いている人がこちらを向いている並び（左足が画面の右）
    const pivot = new THREE.Group();           // かかとを支点に傾ける
    const mesh = makeShoe(i === 0 ? 'L' : 'R', { upper: upperMat, sole: soleMats[i], cast: false });
    mesh.scale.setScalar(LEN);
    pivot.add(mesh);
    const holder = new THREE.Group();          // 置き場所と向き
    holder.position.set(i === 0 ? 0.29 : -0.27, 0, i === 0 ? 0.0 : 0.05);
    holder.rotation.y = i === 0 ? -0.55 : -0.95;
    holder.add(pivot);
    turn.add(holder);
    return { pivot, pitch: 0, roll: 0, hop: 0, flash: 0 };
  });

  // ---- デッキ: 後ろに斜めに浮かせ、裏の柄（ロゴ）をこちらに向ける
  const { board } = buildBoard({ low: true });
  const deckHold = new THREE.Group();
  deckHold.position.set(0, DECK_Y, -0.3);
  deckHold.scale.setScalar(1.25);
  board.rotation.set(-Math.PI / 2, 0, 0);         // 裏（柄）を手前に、長辺を立てる（ノーズが下）
  board.position.set(0, 0, 0.105);                // 板の厚みの中心を軸に
  const deckSpin = new THREE.Group();
  deckSpin.rotation.z = -1.32;                     // 右上がりの斜め（ロゴが左から右へ読める向き）
  deckSpin.add(board);
  deckHold.add(deckSpin);
  turn.add(deckHold);
  board.traverse((o) => { o.castShadow = false; o.receiveShadow = false; });

  // ---- 画面のどこに置くか（接続パネルの下の空き）
  const dock = document.getElementById('core-dock');
  const cap = document.getElementById('showcase-cap');
  const box = { cx: 0, cy: 0, w: 0, h: 0, ok: false };
  let layoutT = 1;
  function layout() {
    const W = window.innerWidth, H = window.innerHeight;
    box.ok = false;
    if (!dock || W <= 900) return;                // 狭い画面ではパネルが下に回るので出さない
    const r = dock.getBoundingClientRect();
    if (r.width < 10) return;
    const capH = cap ? cap.offsetHeight : 0;
    const top = r.bottom + 4, bottom = H - capH - Math.max(12, H * 0.018);
    const h = bottom - top;
    if (h < H * 0.2) return;                      // 空きが足りない
    box.w = r.width * 1.12; box.h = h;
    box.cx = r.right - box.w / 2; box.cy = top + h * 0.5;
    box.ok = true;
    if (cap) { cap.style.left = `${Math.round(r.left)}px`; cap.style.width = `${Math.round(r.width)}px`; cap.style.top = `${Math.round(bottom + 2)}px`; }
  }

  let t = 0, shown = 0, lastStomp = [0, 0];
  const DIST = 2.4;                               // カメラからの距離 [m]
  const SIZE_W = 1.26, SIZE_H = 1.02;             // 展示の大きさ（ローカル。見た目の幅と高さ）

  /**
   * s: { on（タイトルを表示中）, lean（-1..1 の仮想の傾き）, feet: SuperMotion.feet, live: [bool, bool] }
   */
  function update(dt, s) {
    t += dt;
    layoutT += dt;
    if (layoutT > 0.4) { layoutT = 0; layout(); }
    const want = s.on && box.ok ? 1 : 0;
    shown += (want - shown) * Math.min(1, dt * (want ? 3 : 9));
    const vis = shown > 0.02;
    root.visible = vis;
    if (cap) cap.classList.toggle('on', want === 1);
    if (!vis) return;

    // 画面上の空き（px）→ カメラの前 DIST m の位置と大きさ
    const W = window.innerWidth, H = window.innerHeight;
    const halfH = Math.tan((camera.fov * Math.PI) / 360) * DIST, pxToM = (halfH * 2) / H;
    const k = Math.min((box.w * pxToM) / SIZE_W, (box.h * pxToM) / SIZE_H);
    const ease = 1 - Math.pow(1 - shown, 3);
    root.scale.setScalar(k * (0.7 + 0.3 * ease));
    root.position.set((box.cx - W / 2) * pxToM, -(box.cy - H / 2) * pxToM - 0.2 * k - (1 - ease) * 0.25, -DIST);
    markMat.opacity = 0.92 * ease;

    turn.rotation.y = Math.sin(t * 0.45) * 0.34;
    deckHold.position.y = DECK_Y + Math.sin(t * 1.1) * 0.012;
    deckSpin.rotation.y = Math.sin(t * 0.45 + 0.8) * 0.18;

    for (let i = 0; i < 2; i++) {
      const f = feet[i], src = s.feet ? s.feet[i] : null;
      let pitch, roll;
      if (s.live && s.live[i] && src) {
        // 実際の足: pitch マイナス = つま先が上がる（共通層の約束）
        pitch = clamp(src.euler.pitch, -0.9, 0.9);
        roll = clamp(src.euler.roll, -0.6, 0.6);
      } else {
        // キーボード: ← → の傾き（つま先側 + でかかとが上がる）。何もなければ静かに呼吸する
        pitch = clamp(s.lean || 0, -1, 1) * 0.34 + Math.sin(t * 1.3 + i * 2.1) * 0.02;
        roll = 0;
      }
      const a = Math.min(1, dt * 12);
      f.pitch += (pitch - f.pitch) * a; f.roll += (roll - f.roll) * a;
      f.hop = Math.max(0, f.hop - dt * 2.6); f.flash = Math.max(0, f.flash - dt * 3.2);
      // かかとが上がる（pitch +）ときはつま先を支点に、つま先が上がる（pitch −）ときはかかとを支点に回す
      const heelUp = f.pitch > 0;
      f.pivot.position.set(0, Math.sin(f.hop * Math.PI) * 0.09, heelUp ? LEN * 0.36 : -LEN * 0.4);
      f.pivot.children[0].position.set(0, 0, heelUp ? -LEN * 0.36 : LEN * 0.4);
      f.pivot.rotation.set(f.pitch, 0, f.roll);
      soleMats[i].emissiveIntensity = 0.3 + f.flash * 2.4;
    }
  }

  return {
    root,
    update,
    /** その足のシューズを小さく跳ねさせて光らせる（足踏み・ジャンプ）。foot: 0 = 左, 1 = 右, 省略で両足 */
    kick(foot) {
      const now = performance.now();
      for (let i = 0; i < 2; i++) {
        if (foot != null && foot !== i) continue;
        if (now - lastStomp[i] < 120) continue;
        lastStomp[i] = now; feet[i].hop = 1; feet[i].flash = 1;
      }
    },
  };
}
