// motion-ext.js — 共通入力層 super-motion.js に無い、サッカー用の値を SuperMotion.feet[i] の生データから求める。
//
//   kick イベントが持っているのは power / aim（振り終わりのヨー）/ loft だけなので、ここで補う:
//     roll      振りのあいだの足首のひねり（インサイド = +、アウトサイド = − にそろえる）→ カーブ
//     aimStart  振り始める直前（0.45〜0.2 秒前）の足の向き → 狙い（蹴る瞬間は足先が大きく回るため）
//     still     いま両足が静止しているか → ゼロ点の取り直しに使う
//
//   共通層に入れるべき候補（SPEC.md の 6 章）。実機では未確認。
const DEG = Math.PI / 180;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export function createMotionExt(SM) {
  const hist = [[], []];
  let lastSample = 0;
  SM.on('sensorReset', ({ foot }) => { hist[foot].length = 0; });

  /** 毎フレーム呼ぶ。接続中の足の向きの履歴を 1.2 秒ぶん持つ。 */
  function sample(now = performance.now()) {
    if (now - lastSample < 8) return;
    lastSample = now;
    for (let i = 0; i < 2; i++) {
      const f = SM.feet[i];
      if (!SM.live(f, now)) { hist[i].length = 0; continue; }
      const h = hist[i];
      h.push({ t: now, yaw: f.euler.yaw, roll: f.euler.roll, pitch: f.euler.pitch, gyro: f.gyroMag });
      while (h.length && now - h[0].t > 1200) h.shift();
    }
  }
  const mean = (list, key) => (list.length ? list.reduce((a, s) => a + s[key], 0) / list.length : 0);

  /** kick イベントを受けた直後に呼ぶ。 */
  function kickInfo(foot, now = performance.now()) {
    const h = hist[foot];
    const swing = h.filter((s) => now - s.t <= 200);
    const pre = h.filter((s) => now - s.t > 200 && now - s.t <= 450);
    const mirror = foot === 0 ? -1 : 1;      // 左右の足で roll の符号が逆になる前提
    return {
      roll: mirror * (mean(swing, 'roll') - mean(pre, 'roll')),
      aimStart: pre.length ? clamp(mean(pre, 'yaw') / (35 * DEG), -1, 1) : null,
      peakPitch: swing.reduce((a, s) => Math.min(a, s.pitch), 0),
      samples: swing.length + pre.length,
    };
  }

  /** 両足とも静かに立っているか（接続していない足は静止扱い）。 */
  function still() {
    return SM.feet.every((f) => !SM.live(f) || (f.gyroMag < 45 && Math.abs(f.accMag - 1) < 0.25));
  }

  return { sample, kickInfo, still, DEG };
}
