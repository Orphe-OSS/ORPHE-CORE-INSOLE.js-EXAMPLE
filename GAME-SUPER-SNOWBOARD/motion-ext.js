// motion-ext.js — SUPER VIRTUAL SNOWBOARD だけで使う検出の追加分。共通の super-motion.js は編集しない。
//
// SuperMotion の加速度と角速度から、次の 2 つを SuperMotion のイベントとして流す。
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
  function reset() {
    clearSamples();
    for (const s of foot) s.fallSince = 0;
    twist.angle = twist.fired = twist.dir = twist.lastActive = 0;
    lastT = 0; lastAir = -1e9;
  }
  SM.on('sensorReset', reset);

  /** 毎フレーム呼ぶ。 */
  function update() {
    const now = performance.now();
    const live = SM.feet.filter((f) => SM.live(f, now));
    for (const f of SM.feet) {
      const s = foot[f.id];
      const on = live.includes(f);
      s.activity += ((on ? Math.min(1, Math.abs(f.accMag - 1) * 0.8 + f.gyroMag / 500) : 0) - s.activity) * 0.2;
      if (!on) { s.fallSince = 0; continue; }
      // ---- 離地: 0 G 近くが続く
      if (f.accMag < th.fallG) {
        if (!s.fallSince) s.fallSince = f.sampleAt;
        else if (f.sampleAt - s.fallSince >= th.fallMs && now - lastAir > th.fallCooldownMs) {
          lastAir = now;
          // 片足の離地だけでは両足の着地は確認できない。
          SM.emit('hop', { foot: f.id, both: false, ext: true, early: true, source: 'sensor' });
        }
      } else if (f.accMag > 0.7) s.fallSince = 0;
    }
  }
  // ひねりは計測ごとに一度だけ積分する。欠損中は最後の角速度を引き延ばさない。
  const clearSamples = SM.onSamples('gyroSample', (a, b) => {
    if (!b && SM.feet[1 - a.foot].connected) return;
    const t = b ? b.t : a.t, dt = t - lastT;
    const rate = (b ? (a.z + b.z) / 2 : a.z) * th.yawSign;
    if (t - twist.lastActive >= th.twistGapMs) twist.angle = twist.fired = twist.dir = 0;
    lastT = t;
    if (dt <= 0 || dt > 30 || Math.abs(rate) <= th.twistStartDps) return;
    const dir = Math.sign(rate);
    if (dir !== twist.dir) { twist.dir = dir; twist.angle = 0; twist.fired = 0; }
    twist.angle += Math.abs(rate) * dt / 1000;
    twist.lastActive = t;
    while (twist.angle >= th.twistStepDeg * (twist.fired + 1) && twist.fired < 6) {
      twist.fired++;
      SM.emit('spin', { t, dir, dps: rate, ext: true, source: 'sensor' });
    }
  });
  return {
    th, update, reset,
    /** 直前に離地を検出したか（共通層の hop = 着地の衝撃を捨てるため）。 */
    recentlyAirborne: (t = performance.now(), ms = 900) => t - lastAir < ms,
    activity: (i) => foot[i].activity,
  };
}
