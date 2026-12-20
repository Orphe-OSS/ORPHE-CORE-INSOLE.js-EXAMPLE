/**
 * motion-ext.js — SUPER VIRTUAL SURF だけで使う検出の追加分。共通の super-motion.js は編集しない。
 *
 * 1. softHop … 両足の stomp が短い時間にそろったのに、共通層の hop（2.6 G）が出なかったとき、hop として流す。
 *    やわらかく跳んだ着地（2.2〜2.6 G）を取りこぼさないため。パドル（交互の足踏み）と区別するのはゲーム側
 *    （パドル中は hop を無視し、テイクオフの受付中とライディング中だけ使う）。
 *    タイトルとリザルトでは softHop を止め、共通層が両足のかかと落としを判定する。
 * 2. activity … 足ごとの「最近の動きの大きさ」（接続パネルのランプ用）。
 *
 * 共通層に入れる候補: softHop（hop のしきい値を 2 段にする）、lean() のつま先側／かかと側の感度を別々にする係数。
 */
(function (root) {
  'use strict';
  const SM = root.SuperMotion;
  if (!SM) return;
  const ext = {
    softHop: true,          // false の間は softHop を出さない（タイトルとリザルト。上の 1. を参照）
    softHopPairMs: 170,     // 両足の stomp がこの時間内にそろえば hop とみなす
    pendingHop: null,
    softHopCooldownMs: 320,
    toeFull: 0.72,          // lean().forward がこの値で「つま先側いっぱい」（約 18°）
    heelFull: 0.5,          // lean().forward が -この値で「かかと側いっぱい」（約 12.5°。つま先は上げにくいので小さめ）
    deadzone: 0.06,
  };
  const lastStomp = [-1e9, -1e9];
  let lastHop = -1e9;
  SM.on('sensorReset', () => { lastStomp.fill(-1e9); lastHop = -1e9; ext.pendingHop = null; });
  SM.on('hop', (e) => { lastHop = e.t; ext.pendingHop = null; lastStomp.fill(-1e9); });
  SM.on('stomp', (e) => {
    if (e.source !== 'sensor') return;
    if (e.paired || !ext.softHop) { lastStomp.fill(-1e9); return; }
    lastStomp[e.foot] = e.t;
    const other = lastStomp[1 - e.foot];
    if (Math.abs(e.t - other) < ext.softHopPairMs && e.t - lastHop > ext.softHopCooldownMs) {
      lastStomp.fill(-1e9);
      ext.pendingHop = { foot: e.foot, t: Math.max(e.t, other), both: true, soft: true, g: e.g, source: 'sensor' };
    }
  });
  // 衝撃が次の 2 点で強まれば通常の hop が候補を消す。左右の計測が進んだときだけ補完する。
  SM.on('accSample', ({ g }) => {
    const hop = ext.pendingHop;
    // この点自体の通常 hop は accSample の直後に届く。
    if (!hop || g > SM.th.hopG || !SM.feet.every((f) => f.sampleAt > hop.t + 40)) return;
    ext.pendingHop = null;
    if (ext.softHop) SM.emit('hop', hop);
  });
  /** lean().forward を、つま先側・かかと側で別々の感度にして -1..1 に直す。 */
  ext.shape = function (forward) {
    const d = ext.deadzone;
    if (forward > d) return Math.min(1, (forward - d) / (ext.toeFull - d));
    if (forward < -d) return Math.max(-1, (forward + d) / (ext.heelFull - d));
    return 0;
  };
  root.SurfMotionExt = ext;
})(typeof window !== 'undefined' ? window : globalThis);
