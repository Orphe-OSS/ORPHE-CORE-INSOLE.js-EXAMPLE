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
  const foot = [0, 1].map(() => ({ fallSince: 0, activity: 0, gyro: null, yaw: 0, yawMs: 0 }));
  const twist = { angle: 0, fired: 0, lastActive: 0, dir: 0 };
  let lastAir = -1e9;
  let popped = false;     // ORPHE INSOLE: このジャンプで離地を出した（着地するまで 2 回目を出さない）
  function clearYaw() {
    for (const s of foot) s.yaw = s.yawMs = 0;
  }
  function resetTwist() {
    clearYaw();
    twist.angle = twist.fired = twist.dir = twist.lastActive = 0;
  }
  function reset() {
    clearSamples();
    for (const s of foot) { s.fallSince = 0; s.gyro = null; }
    resetTwist();
    lastAir = -1e9;
    popped = false;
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
      // ORPHE INSOLE（2 足の圧力あり）では加速度の代わりに荷重を使う（feet[i].airborne = 両足とも浮いた、super-motion-insole.js）。
      // 片足を上げただけでは跳ばない。CORE では airborne がないので、ここは加速度のまま
      const byPressure = typeof f.airborne === 'boolean';
      if (byPressure ? f.airborne : f.accMag < th.fallG) {
        if (!s.fallSince) s.fallSince = f.sampleAt;
        else if (f.sampleAt - s.fallSince >= th.fallMs && now - lastAir > th.fallCooldownMs && !(byPressure && popped)) {
          lastAir = now;
          if (byPressure) popped = true;   // 圧力では宙にいる間ずっと airborne なので、長い滞空で 2 回目を出さない
          // 片足の離地だけでは両足の着地は確認できない。
          SM.emit('hop', { foot: f.id, both: false, ext: true, early: true, source: 'sensor' });
        }
      } else if (byPressure || f.accMag > 0.7) s.fallSince = 0;
    }
    if (popped && !SM.feet.some((f) => f.airborne === true)) popped = false;
  }
  // 同じ足の実測点の間だけ積分する。50 Hz の 1 点欠損（40 ms）程度なら
  // 前後の平均で補い、それ以上の途絶では途中のひねりごと捨てる。
  function addYaw(e) {
    const s = foot[e.foot], prev = s.gyro;
    s.gyro = e;
    if (!prev) return false;
    const dt = e.t - prev.t;
    if (dt > 50) return false;
    s.yaw += (dt > 30 ? (prev.z + e.z) / 2 : e.z) * dt;
    s.yawMs += dt;
    return true;
  }
  const clearSamples = SM.onSamples('gyroSample', (a, b) => {
    const okA = addYaw(a), okB = !b || addYaw(b);
    if (!okA || !okB) { resetTwist(); return; }
    // 同時に届かなくても両足の計測が進めば角度を平均する。1 台ならそのまま。
    const other = 1 - a.foot, both = SM.feet[other].connected;
    if (!foot[a.foot].yawMs || (both && !foot[other].yawMs)) return;
    const t = b ? b.t : a.t;
    const sum = foot[0].yaw + foot[1].yaw;
    const rate = sum / (foot[0].yawMs + foot[1].yawMs) * th.yawSign;
    const angle = sum / (both ? 2 : 1) / 1000;
    if (t - twist.lastActive >= th.twistGapMs) resetTwist();
    else clearYaw();
    if (Math.abs(rate) <= th.twistStartDps) return;
    const dir = Math.sign(rate);
    if (dir !== twist.dir) { twist.dir = dir; twist.angle = 0; twist.fired = 0; }
    twist.angle += Math.abs(angle);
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
