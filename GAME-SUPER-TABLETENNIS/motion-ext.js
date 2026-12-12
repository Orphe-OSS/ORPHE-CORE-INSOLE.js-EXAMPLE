// motion-ext.js — 共通入力層 super-motion.js に無い「手に握った CORE のスイング検出」。
//
//   CORE 01（SuperMotion.feet[0]）をラケットを持つ手に握る。向き（握り方）は決めなくてよい。
//   加速度と角速度の生データだけから、次を求めて SuperMotion.emit('swing', {...}) で流す:
//     インパクトの瞬間  角速度の大きさのピーク（山を越えた直後。遅れは 10〜20 ms）
//     power             ピークの角速度（swingDps → 0、maxDps → 1）
//     lift              手が上がっているか下がっているか（+ = 下から上＝ドライブ / − = 上から下＝カット）
//     aim               振り抜く向き（− = 左へ / + = 右へ）
//   キーボードとデモは同じ 'swing' イベントを SuperMotion.emit で直接流す（ゲーム側の処理は 1 本）。
//
//   手の速度の求め方（握り方に依らない）:
//     振りのピークでは角加速度がほぼ 0 なので、重力を除いた加速度はほぼ向心加速度 a = ω × (ω × r)。
//     そこから 回転の中心から手までのベクトル r⊥ = −a / |ω|²、手の速度 v = ω × r⊥ = −(ω × a) / |ω|²。
//     「上」の向き u は、静止時の加速度（重力の反作用）を覚え、振っている間は角速度で回して保つ。
//     縦の速度 v·u の符号でドライブ／カット、上から見た回転 ω·u の符号で左／右が分かる。
//
//   共通層に入れるべき候補（SPEC.md の 6 章）。実機では未確認で、しきい値と符号は調整が要る。

const DEG = Math.PI / 180;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export const SWING_DEFAULTS = {
  swingDps: 260,        // 振りの始まり: 角速度の大きさがこれを超える [deg/s]
  maxDps: 1300,         // power = 1 になる角速度
  tossDps: 140,         // サーブのトスの合図（小さく振り上げる）
  calmMs: 160,          // トスの前に手が止まっている時間
  cooldownMs: 260,      // 1 回の振りのあと、次を受け付けるまで
  liftDeg: 32,          // 手の速度の仰角がこの角度で lift = ±1
  aimGain: 0.75,        // 真横に振り抜いたときのコースの深さ（1 = サイドラインいっぱい）
  latencyMs: 45,        // BLE と検出の遅れの見込み（タイミング判定から引く）
  flipAim: false,       // 左右が逆に出るとき
  flipLift: false,      // ドライブとカットが逆に出るとき
};

export function createSwingDetector(SM, userCfg = {}) {
  const cfg = { ...SWING_DEFAULTS, ...userCfg };
  const st = {
    up: [0, 0, 1], upOk: false, lastT: 0, lastAcc: [0, 0, 1], accT: 0,
    mag: 0, yawRate: 0, hooked: false, lastPollAt: 0,
    sw: null, armed: true, lastSwingT: -1e9, lastFlickT: -1e9,
    buf: [],                                  // 直近 0.3 秒: {t, mag, yaw, vUp, vAbs}
    wig: [0, 0, 0],                           // ラケットの「ゆれ」表示用（角速度をなました値 [rad]）
    last: null,                               // 直近のスイング（表示用）
    meter: 0,                                 // 0..1（接続パネルのメーター）
    rate: 0, _n: 0, _rateT: 0,                // 受信レート [Hz]
    _wasActive: false, _lastActiveT: -1e9, _riseCalm: 0,
  };

  function onAcc(a, now = performance.now()) {
    st.lastAcc = [a.x, a.y, a.z]; st.accT = now;
    const m = Math.hypot(a.x, a.y, a.z);
    if (m < 1e-3) return;
    // 静かなときだけ重力の向きを覚える
    let k = 0;
    if (Math.abs(m - 1) < 0.12 && st.mag < 70) k = st.upOk ? 0.06 : 0.5;
    else if (Math.abs(m - 1) < 0.3 && st.mag < 160) k = 0.008;
    if (k > 0) {
      const u = st.up;
      u[0] += (a.x / m - u[0]) * k; u[1] += (a.y / m - u[1]) * k; u[2] += (a.z / m - u[2]) * k;
      const n = Math.hypot(u[0], u[1], u[2]) || 1;
      u[0] /= n; u[1] /= n; u[2] /= n;
      st.upOk = true;
    }
  }

  /** now = サンプルの時刻（到着時刻と同じ時間軸）。arrive = 実際に届いた時刻（遅れの見積もりに使う） */
  function onGyro(g, now = performance.now(), arrive = now) {
    const dt = st.lastT ? clamp((now - st.lastT) / 1000, 0.001, 0.05) : 0.005;
    st.lastT = now;
    st._n++;
    if (now - st._rateT > 1000) { st.rate = (st._n * 1000) / (now - st._rateT); st._n = 0; st._rateT = now; }
    const wx = g.x * DEG, wy = g.y * DEG, wz = g.z * DEG;
    const u = st.up;
    // センサーが ω で回ると、世界に固定の「上」はセンサー座標の中で −ω で回る
    const cx = wy * u[2] - wz * u[1], cy = wz * u[0] - wx * u[2], cz = wx * u[1] - wy * u[0];
    u[0] -= cx * dt; u[1] -= cy * dt; u[2] -= cz * dt;
    const n = Math.hypot(u[0], u[1], u[2]) || 1;
    u[0] /= n; u[1] /= n; u[2] /= n;

    const mag = Math.hypot(g.x, g.y, g.z);
    const yaw = g.x * u[0] + g.y * u[1] + g.z * u[2];       // 上から見た回転 [deg/s]（+ = 反時計回り）
    st.mag = mag; st.yawRate = yaw;
    st.meter = Math.max(st.meter * Math.exp(-dt * 7), clamp(mag / cfg.maxDps, 0, 1));
    const kw = Math.exp(-dt * 9);
    st.wig[0] = st.wig[0] * kw + wx * dt * 0.35; st.wig[1] = st.wig[1] * kw + wy * dt * 0.35; st.wig[2] = st.wig[2] * kw + wz * dt * 0.35;

    // 手の速度 v = −(ω × a) / |ω|²（a は重力を除いた加速度 [m/s²]）
    let vUp = 0, vAbs = 0;
    const w2 = wx * wx + wy * wy + wz * wz;
    if (w2 > 4 && now - st.accT < 60) {
      const ax = (st.lastAcc[0] - u[0]) * 9.81, ay = (st.lastAcc[1] - u[1]) * 9.81, az = (st.lastAcc[2] - u[2]) * 9.81;
      const vx = -(wy * az - wz * ay) / w2, vy = -(wz * ax - wx * az) / w2, vz = -(wx * ay - wy * ax) / w2;
      vUp = vx * u[0] + vy * u[1] + vz * u[2];
      vAbs = Math.hypot(vx, vy, vz);
      if (vAbs > 25) { vUp *= 25 / vAbs; vAbs = 25; }
    }
    st.buf.push({ t: now, mag, yaw, vUp, vAbs });
    while (st.buf.length && now - st.buf[0].t > 320) st.buf.shift();

    // サーブのトスの合図（小さな動き）。手が止まっていた状態（calmMs 以上）から動き出したときだけ。
    // 握り直しや手の震えでトスが暴発しないようにするため。
    const active = mag > cfg.tossDps * 0.6;
    if (active) { if (!st._wasActive) st._riseCalm = now - st._lastActiveT; st._lastActiveT = now; }
    st._wasActive = active;
    if (!st.sw && mag > cfg.tossDps && st._riseCalm >= cfg.calmMs && now - st.lastFlickT > 450 && now - st.lastSwingT > 350) {
      st.lastFlickT = now; st._riseCalm = 0;
      SM.emit('flick', { source: 'sensor', dps: mag, t: now });
    }

    // スイング: 始まり → ピーク → 山を越えたら発火
    if (!st.sw) {
      if (!st.armed && mag < cfg.swingDps * 0.55) st.armed = true;
      if (st.armed && mag > cfg.swingDps && now - st.lastSwingT > cfg.cooldownMs) st.sw = { t0: now, peak: mag, peakT: now };
    } else {
      const s = st.sw;
      if (mag > s.peak) { s.peak = mag; s.peakT = now; }
      const past = now - s.peakT >= 9 && mag < s.peak * 0.86;
      if (past || now - s.t0 > 170) fire(now, arrive);
    }
  }

  function fire(now, arrive = now) {
    const s = st.sw;
    st.sw = null; st.armed = false; st.lastSwingT = now;
    // ピークの前後の平均（速度は角速度で重みづけ）
    let wsum = 0, up = 0, abs = 0, yaw = 0, mg = 0;
    for (const b of st.buf) {
      if (b.t < s.peakT - 28 || b.t > s.peakT + 18) continue;
      const w = b.mag;
      wsum += w; up += b.vUp * w; abs += b.vAbs * w; yaw += b.yaw * w; mg += b.mag * w;
    }
    if (wsum > 0) { up /= wsum; abs /= wsum; yaw /= wsum; mg /= wsum; }
    const horiz = Math.sqrt(Math.max(0, abs * abs - up * up));
    const elev = Math.atan2(up, Math.max(0.05, horiz)) / DEG;            // 手の速度の仰角 [deg]
    let lift = clamp(elev / cfg.liftDeg, -1, 1);
    if (abs < 0.15) lift = 0;                                             // 速度が読めないときはフラット
    const ratio = mg > 1 ? yaw / mg : 0;                                  // 横振りの割合（−1..1）
    // 反時計回り（上から見て）= 体の前を右から左へ振り抜く → 左へ
    let aim = clamp(-Math.sign(ratio) * Math.pow(Math.abs(ratio), 1.5) * cfg.aimGain, -1, 1);
    if (cfg.flipLift) lift = -lift;
    if (cfg.flipAim) aim = -aim;
    const power = clamp((s.peak - cfg.swingDps) / (cfg.maxDps - cfg.swingDps), 0, 1);
    st.last = { t: now, peakDps: s.peak, power, lift, aim, elev, ratio, handSpeed: abs };
    SM.emit('swing', { source: 'sensor', power: Math.pow(power, 0.85), lift, aim, peakDps: s.peak, handSpeed: abs, latencyMs: cfg.latencyMs + clamp(arrive - s.peakT, 0, 120), t: now });
  }

  /**
   * BLE は 1 回の通知に数サンプルをまとめて届ける（200 Hz なら 4 サンプルずつ、など）。到着時刻で並べると
   * 同じ時刻に重なってしまうので、サンプル自身の時刻（timestamp [ms]）を「いちばん遅れの少なかった到着」に
   * 合わせて、到着時刻と同じ時間軸に並べ直す。timestamp が無い・おかしいときは到着時刻のまま。
   */
  const ts = { off: null, last: -1e9 };
  function sampleTime(v, arrive) {
    const t0 = v && typeof v.timestamp === 'number' && Number.isFinite(v.timestamp) ? v.timestamp : null;
    if (t0 === null) return arrive;
    const d = arrive - t0;
    if (ts.off === null || d < ts.off || d > ts.off + 250) ts.off = d;       // 早く届いたサンプルに合わせる。大きくずれたら（つなぎ直し・時計の飛び）取り直す
    else ts.off += 0.02;                                                    // 時計の進み方の差に、ゆっくり追従
    let t = t0 + ts.off;
    if (!(t <= arrive + 1) || arrive - t > 150 || t < ts.last - 40) { ts.off = d; t = arrive; }   // 時刻が前後する・遅れすぎ = 信用しない
    ts.last = t;
    return t;
  }

  /** CoreToolkit のデバイスに直接つないで、センサーの全サンプル（200 Hz）を受ける。失敗したら poll() で読む。 */
  function hook() {
    if (st.hooked) return true;
    try {
      const list = (typeof window !== 'undefined' && (window.bles || window.cores)) || null;
      const dev = list && list[0];
      if (dev && typeof dev.on === 'function') {
        dev.on('converted_acc', (a) => onAcc(a, sampleTime(a, performance.now())));
        dev.on('converted_gyro', (g) => { const arrive = performance.now(); onGyro(g, sampleTime(g, arrive), arrive); });
        st.hooked = true;
      }
    } catch (e) { console.warn('[TABLETENNIS] センサーに直接つなげませんでした。毎フレームの読み取りで代用します', e); }
    return st.hooked;
  }
  /** 毎フレーム呼ぶ。hook() できなかったときは SuperMotion.feet[0] の最新値を読む（60 Hz 程度）。 */
  function poll(now = performance.now()) {
    const f = SM.feet[0];
    if (!st.hooked && f.connected && f.lastDataAt !== st.lastPollAt) {
      st.lastPollAt = f.lastDataAt;
      onAcc(f.acc, now); onGyro(f.gyro, now);
    }
    if (!f.connected || now - f.lastDataAt > 600) st.meter *= 0.9;
  }
  const live = (now = performance.now()) => { const f = SM.feet[0]; return f.connected && now - f.lastDataAt < 1500; };

  return { cfg, st, onAcc, onGyro, hook, poll, live, sampleTime };
}
