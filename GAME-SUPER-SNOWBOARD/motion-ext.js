// motion-ext.js — SUPER VIRTUAL SNOWBOARD だけで使う検出の追加分。共通の super-motion.js は編集しない。
//
// SuperMotion の生データ（feet[i].accMag / gyro）を毎フレーム読んで、次の 2 つを SuperMotion のイベントとして流す。
//
//   1. airborne（踏み切り）… 足が床を離れて加速度が 0 G 近くまで落ちた瞬間に 'hop'（ext: true, early: true）を出す。
//      共通層の hop は「着地の衝撃」で出るので、キッカーのリップで跳んでも 0.3〜0.4 秒遅れて届く。
//      スノーボードは「リップで跳ぶ」タイミングが遊びの中心なので、離地の側で拾う。
//      直後に来る共通層の hop（着地）は main.js が recentlyAirborne() を見て捨てる。
//   2. twist（ひねり）… ヨー方向の角速度を積分し、ひねった角度が 40° を超えるごとに 'spin'（ext: true, dir）を出す。
//      実際のひねり 40° がゲームの 180° になる（1 回のジャンプで 90° ひねれば 360）。
//      共通層の spin は「速く回り続けている」ときに 1 回だけ出るので、回した量が伝わらない。
//
// 共通層に入れる候補: airborne（離地の検出）と twist（ひねり角の積分）。しきい値はどれも実機で要調整。
export function createMotionExt(SM) {
  const th = {
    fallG: 0.45,          // これ未満が続いたら空中（自由落下）
    fallMs: 35,           // 続く時間
    fallCooldownMs: 450,
    twistStartDps: 110,   // これを超えたらひねりの始まり
    twistStepDeg: 40,     // この角度ごとに spin を 1 回（= ゲーム内の 180°）
    twistGapMs: 160,      // 角速度がこの時間しきい値を下回ったら、ひねり終わり
    yawSign: 1,           // 実機で回る向きが逆なら -1 にする
  };
  const foot = [0, 1].map(() => ({ fallSince: 0, activity: 0 }));
  const twist = { angle: 0, fired: 0, lastActive: 0, dir: 0 };
  let lastAir = -1e9, lastT = 0;

  /** 毎フレーム呼ぶ。 */
  function update() {
    const now = performance.now();
    const dt = lastT ? Math.min(0.1, (now - lastT) / 1000) : 0;
    lastT = now;
    const live = SM.feet.filter((f) => f.connected && now - f.lastDataAt < 500);
    for (const f of SM.feet) {
      const s = foot[f.id];
      const on = live.includes(f);
      s.activity += ((on ? Math.min(1, Math.abs(f.accMag - 1) * 0.8 + f.gyroMag / 500) : 0) - s.activity) * 0.2;
      if (!on) { s.fallSince = 0; continue; }
      // ---- 離地: 0 G 近くが続く
      if (f.accMag < th.fallG) {
        if (!s.fallSince) s.fallSince = now;
        else if (now - s.fallSince >= th.fallMs && now - lastAir > th.fallCooldownMs) {
          lastAir = now;
          // both は付けない: これは「どちらかの足が浮いた」合図で、両足の着地がそろったことを確かめていない。
          // both: true にすると、共通の「もう一度」（両足でかかと落とし 2 回 = both の hop を数える）が、
          // 片足を振っただけ・ジャンプ 1 回（離地 + 着地で 2 回分）で進んでしまう。ゲーム中の踏み切りは both を見ていない。
          SM.emit('hop', { foot: f.id, both: false, ext: true, early: true, source: 'sensor' });
        }
      } else if (f.accMag > 0.7) s.fallSince = 0;
    }
    // ---- ひねり: つながっている足のヨー角速度の平均を積分する
    if (live.length && dt > 0) {
      const rate = (live.reduce((a, f) => a + f.gyro.z, 0) / live.length) * th.yawSign;
      if (Math.abs(rate) > th.twistStartDps) {
        const dir = Math.sign(rate);
        if (dir !== twist.dir) { twist.dir = dir; twist.angle = 0; twist.fired = 0; }
        twist.angle += Math.abs(rate) * dt;
        twist.lastActive = now;
        while (twist.angle >= th.twistStepDeg * (twist.fired + 1) && twist.fired < 6) {
          twist.fired++;
          SM.emit('spin', { dir, dps: rate, ext: true, source: 'sensor' });
        }
      } else if (now - twist.lastActive > th.twistGapMs) { twist.angle = 0; twist.fired = 0; twist.dir = 0; }
    }
  }
  return {
    th, update,
    /** 直前に離地を検出したか（共通層の hop = 着地の衝撃を捨てるため）。 */
    recentlyAirborne: (t = performance.now(), ms = 900) => t - lastAir < ms,
    activity: (i) => foot[i].activity,
  };
}
