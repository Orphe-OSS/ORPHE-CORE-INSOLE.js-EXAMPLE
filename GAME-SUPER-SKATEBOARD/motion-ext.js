// motion-ext.js — SUPER VIRTUAL SKATEBOARD だけで使う検出の追加分。共通の super-motion.js は編集しない。
//
// SuperMotion のイベント（stomp / hop / spin / kick）と生データ（feet[i].accMag / euler / gyro）を、
// スケートボードの 5 つの操作に読み替える。ゲーム（main.js）はここが出す操作だけを聞く。
//
//   push   後ろ足の足踏み（stomp）。ジャンプの踏み切り・着地の衝撃は捨てる
//   ollie  両足ジャンプ。共通層の hop（衝撃）に加えて「離地」（加速度が 0 G 近くに落ちる）でも拾い、早い方を使う
//   spin   空中で足をひねった量。踏み切りの瞬間の向き（yaw）からの差が twist180Deg を超えたら 180
//   twist  さらに twist360Deg を超えたら 360 に格上げ
//   flip   空中で片足を素早く振る（kick）。前足 = キックフリップ、後ろ足 = ヒールフリップ
//
// キーボードとデモは SuperMotion.emit('stomp' | 'hop' | 'spin' | 'kick', …) で同じ入口に入り、
// source: 'virtual' のものはタイミングの読み替えなしでそのまま操作になる。
//
// 共通層に入れる候補: 離地の検出（airborne）、ジャンプ中のひねり角（踏み切りからの yaw の差）、
// 「踏み切り／着地の衝撃と足踏みを区別する」しくみ。しきい値はどれも実機で要調整。
export function createMotionExt(SM, { backFoot = () => 1 } = {}) {
  const th = {
    pushDelayMs: 130,       // 足踏みを push と確定するまで待つ時間（直後に hop が来たら踏み切りなので捨てる）
    hopGuardMs: 260,        // hop の前後この時間の stomp は踏み切り／着地の衝撃として捨てる
    landGuardMs: 700,       // ollie を出してからこの時間の hop・離地は同じジャンプ（着地）として捨てる
    fallG: 0.45,            // これ未満が続いたら空中（自由落下）
    fallMs: 35,
    twistWindowMs: 700,     // 踏み切りからこの時間だけひねりを測る
    twist180Deg: 40,        // 実際のひねり 40° → ゲーム内 180
    twist360Deg: 110,       // 実際のひねり 110° → ゲーム内 360
    yawSign: 1,             // 実機で回る向きが逆なら -1
    flipMinPower: 0.3,      // kick の power がこれ以上でフリップ
    flipYawShare: 0.6,      // ヨー方向の角速度の割合がこれ以上ならスピンの一部とみなしてフリップにしない
    flipAfterMs: 60,        // 踏み切りの振りを拾わないよう、ollie からこの時間は kick を見ない
    flipBeforeMs: 420,      // ollie からこの時間を過ぎて届いた kick は、実際の着地の衝撃とみなして捨てる
  };
  const handlers = {};
  const on = (name, fn) => { (handlers[name] ||= []).push(fn); };
  const fire = (name, payload = {}) => { for (const fn of handlers[name] || []) fn(payload); };
  const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

  let lastHopAt = -1e9, lastOllieAt = -1e9, pendingPush = 0;
  const foot = [0, 1].map(() => ({ fallSince: 0, activity: 0 }));
  const twist = { active: false, t0: 0, yaw0: [0, 0], fired180: false, fired360: false, deg: 0 };
  const live = () => SM.feet.filter((f) => SM.live(f));
  SM.on('sensorReset', () => {
    clearTimeout(pendingPush); pendingPush = 0;
    for (const s of foot) s.fallSince = 0;
    twist.active = false;
  });

  function sensorOllie(power) {
    const now = performance.now();
    if (now - lastOllieAt < th.landGuardMs) return false;
    lastOllieAt = now;
    clearTimeout(pendingPush); pendingPush = 0;
    twist.active = true; twist.t0 = now; twist.fired180 = false; twist.fired360 = false; twist.deg = 0;
    for (const f of SM.feet) twist.yaw0[f.id] = f.euler.yaw;
    fire('ollie', { source: 'sensor', power });
    return true;
  }

  SM.on('stomp', (e) => {
    if (e.source === 'virtual') { fire('push', { foot: e.foot, source: 'virtual' }); return; }
    const now = performance.now();
    // 2 台つながっているときは後ろ足だけ。1 台だけならその足で押す
    if (live().length === 2 && e.foot !== backFoot()) return;
    if (now - lastHopAt < th.hopGuardMs || now - lastOllieAt < th.landGuardMs) return;
    clearTimeout(pendingPush);
    pendingPush = setTimeout(() => {
      pendingPush = 0;
      if (!SM.live(SM.feet[e.foot]) || performance.now() - lastHopAt < th.hopGuardMs) return;
      fire('push', { foot: e.foot, source: 'sensor', g: e.g });
    }, th.pushDelayMs);
  });
  SM.on('hop', (e) => {
    if (e.source === 'virtual') { fire('ollie', { source: 'virtual', power: 1 }); return; }
    lastHopAt = performance.now();
    clearTimeout(pendingPush); pendingPush = 0;
    sensorOllie(Math.max(0.85, Math.min(1.15, (e.g || 3) / 3.5)));
  });
  SM.on('spin', (e) => {
    // センサーのスピンは下の「ひねり角」で読むので、ここはキーボード／デモだけ
    if (e.source !== 'virtual') return;
    fire('spin', { dir: e.dir ?? (e.dps >= 0 ? 1 : -1), source: 'virtual' });
  });
  SM.on('kick', (e) => {
    if (e.source === 'virtual') { fire('flip', { foot: e.foot, source: 'virtual' }); return; }
    const now = performance.now();
    const sinceOllie = now - lastOllieAt;
    // kick は振りの始まりから kickWindowMs 後に届く。始まりが踏み切りより後のものだけ
    // 画面の中の滞空（0.78 秒）より実際のジャンプ（0.3〜0.4 秒）のほうが短い。着地の衝撃で出る kick を技にしない
    if (sinceOllie < th.flipAfterMs + SM.th.kickWindowMs || sinceOllie > th.flipBeforeMs) return;
    if ((e.power || 0) < th.flipMinPower) return;
    const f = SM.feet[e.foot];
    if (f && f.gyroMag > 1 && Math.abs(f.gyro.z) / f.gyroMag > th.flipYawShare) return;
    fire('flip', { foot: e.foot, source: 'sensor' });
  });

  /** 毎フレーム呼ぶ: 離地の検出と、ジャンプ中のひねり角。 */
  function update() {
    const now = performance.now();
    const on2 = live();
    let falling = 0;
    for (const f of SM.feet) {
      const s = foot[f.id], isLive = on2.includes(f);
      s.activity += ((isLive ? Math.min(1, Math.abs(f.accMag - 1) * 0.8 + f.gyroMag / 500) : 0) - s.activity) * 0.2;
      if (!isLive) { s.fallSince = 0; continue; }
      if (f.accMag < th.fallG) { if (!s.fallSince) s.fallSince = f.sampleAt; if (f.sampleAt - s.fallSince >= th.fallMs) falling++; }
      else if (f.accMag > 0.7) s.fallSince = 0;
    }
    // つながっている足が全部浮いた = 離地
    if (on2.length && falling === on2.length) sensorOllie(1);

    if (twist.active) {
      if (now - twist.t0 > th.twistWindowMs || !on2.length) twist.active = false;
      else {
        let d = 0;
        for (const f of on2) d += wrap(f.euler.yaw - twist.yaw0[f.id]);
        const deg = (d / on2.length) * (180 / Math.PI) * th.yawSign;
        if (Math.abs(deg) > Math.abs(twist.deg)) twist.deg = deg;
        if (!twist.fired180 && Math.abs(deg) >= th.twist180Deg) { twist.fired180 = true; fire('spin', { dir: deg >= 0 ? 1 : -1, source: 'sensor', deg }); }
        if (twist.fired180 && !twist.fired360 && Math.abs(deg) >= th.twist360Deg) { twist.fired360 = true; fire('twist', { deg, source: 'sensor' }); }
      }
    }
  }

  return { th, on, update, activity: (i) => foot[i].activity, lastTwistDeg: () => twist.deg };
}
