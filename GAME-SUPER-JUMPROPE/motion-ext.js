/**
 * motion-ext.js — SUPER VIRTUAL JUMP ROPE 用の「ジャンプ」検出（共通層 super-motion.js の拡張）。
 *
 * 共通層にあるのは着地の衝撃（hop）だけなので、なわとびに要る次の 2 つをここで作り、
 * 共通層と同じバス（SuperMotion.emit）に流す。共通層そのものは編集しない。
 *
 *   takeoff  { t, both, detectDelayMs }        両足が自由落下に入った（離地）。t は離地の時刻（ms、届いた時刻の系）
 *   land     { t, flight, g, foot, soft, fallback }  着地。flight は滞空 [秒]（測れなければ null）
 *   takeoffCancel { t }                        直前の takeoff はジャンプではなかった（短い落ち込みだけ）。t はその takeoff の t
 *
 * 仕組み: 共通層の accSample で、計測時刻に合わせた
 * 全サンプル（50 Hz）を見る。離地 = |acc| が freeG を下回った状態が続く。着地 = 空中になったあとの衝撃。
 * 自由落下が見えなかったジャンプは、共通層の hop を「滞空の分からない着地」として使う（fallback）。
 *
 * 1 回の跳びを 2 回に数えないための守り（freeG を 0.9 G に上げた 2026-12 の実機メモから）:
 *   ・着地の直後（reboundMs）は、短い落ち込み（着地のはね返り）を離地にしない。低 G が 50 ms 続いたら離地。
 *   ・衝撃のないまま minFlightMs より短く終わった「離地」は、ジャンプではない。takeoffCancel を出して取り消す。
 *
 * 読み込み順: super-motion.js → motion-ext.js（通常の <script>。グローバル JumpExt）
 * しきい値は JumpExt.cfg（実機で調整する値）。
 */
(function (root) {
  'use strict';
  const SM = root.SuperMotion;

  const cfg = {
    freeG: 0.9,          // これ未満が続けば空中（自由落下）[G]。0.6 では小さい跳びが取れなかった（実機 2026-12）
    freeMinMs: 30,       // 自由落下とみなすまでの長さ（50 Hz なら 2 区間）
    reboundMs: 200,      // 着地のあとこの間は、短い落ち込み（着地のはね返り）を離地にしない
    reboundMinMs: 50,    // ... その間に離地とみなすのに要る長さ（50 Hz なら 3 区間）
    landG: 2.0,          // 空中になったあと、これを超えた瞬間が着地 [G]
    minFlightMs: 90,     // これより短い滞空は踏み切りの揺れとして無視。衝撃なしでこれより短く終われば、離地を取り消す
    maxFlightMs: 900,    // これより長い空中はあきらめて着地にする
    stillLo: 0.75,       // 静止とみなす |acc| の範囲 [G]（下限は freeG より下にはしない: 「空中」と「静止」を重ねない）
    stillHi: 1.3,
    softStillMs: 70,     // 衝撃なしで静止がこれだけ続けば「静かな着地」
    quietMs: 250,        // 両足の静止がこれだけ続いていれば「跳んでいない」
    refractoryMs: 70,    // 着地のあと次の離地を見始めるまで
    hopWaitMs: 110,      // hop が踏み切りのスパイクかどうか（直後に自由落下が来るか）を待つ時間
    samplePeriodMs: 20,  // 50 Hz
  };

  function mk() { return { g: 1, t: 0, lowSince: null, lastLowAt: 0, stillSince: 0, peak: 1 }; }
  const S = [mk(), mk()];
  let state = 'ground';
  let toT = 0;                 // 離地の時刻（ms）
  let lastLandAt = -1e9;
  let refractoryUntil = 0;
  let fallbackTimer = null;
  let clearSamples, gapUntil = 0;
  let fbStreak = 0;            // 離地が見えないまま hop だけで着地にした回数（連続）。離地が 1 回見えたら 0 に戻る
  const stats = { takeoffs: 0, lands: 0, softs: 0, fallbacks: 0, cancels: 0, samples: 0 };
  const now = () => performance.now();

  function reset() {
    clearSamples?.();
    gapUntil = 0;
    clearTimeout(fallbackTimer); fallbackTimer = null;
    if (state === 'air') SM.emit('takeoffCancel', { t: toT, source: 'sensor' });
    state = 'ground'; toT = 0; refractoryUntil = 0;
    fbStreak = 0; lastLandAt = -1e9;
    S[0] = mk(); S[1] = mk();
  }

  function land(t, g, foot, soft) {
    const flight = Math.max(0, (t - toT) / 1000);
    if (soft && flight * 1000 < cfg.minFlightMs) {
      // 衝撃がなく、すぐ静止に戻った: 跳んでいない（1 回の跳びの前後に出る 0.04〜0.05 秒の落ち込み）。離地を取り消す
      state = 'ground';
      stats.cancels++;
      SM.emit('takeoffCancel', { t: toT, source: 'sensor' });
      return;
    }
    state = 'ground';
    lastLandAt = t;
    refractoryUntil = t + cfg.refractoryMs;
    stats.lands++; if (soft) stats.softs++;
    SM.emit('land', { t, flight, g, foot, soft, fallback: false, source: 'sensor' });
  }

  function onSample(i, g, t) {
    // 低 G の両端しか届いていない区間を滞空時間に足さない。補完着地にも使わない。
    if (S[i].t && t - S[i].t > cfg.samplePeriodMs * 2.5) {
      clearTimeout(fallbackTimer); fallbackTimer = null;
      if (state === 'air') SM.emit('takeoffCancel', { t: toT, source: 'sensor' });
      state = 'ground'; fbStreak = 0;
      gapUntil = t + cfg.minFlightMs;
      S[0] = mk(); S[1] = mk();
    }
    const st = S[i];
    st.g = g; st.t = t; stats.samples++;
    if (g > st.peak) st.peak = g;
    if (g < cfg.freeG) { if (st.lowSince == null) st.lowSince = t; st.lastLowAt = t; } else st.lowSince = null;
    if (g > Math.max(cfg.stillLo, cfg.freeG) && g < cfg.stillHi) { if (!st.stillSince) st.stillSince = t; } else st.stillSince = 0;

    const o = S[1 - i];
    const oLive = SM.feet[1 - i].connected;
    if (state === 'ground') {
      // 着地の直後は、はね返りの短い落ち込みを離地にしない（長く続けば離地。離地の時刻は変わらない）
      const rebound = t - lastLandAt < cfg.reboundMs;
      // 両方が同時に低 G だった区間だけを測る。先に浮いた片足の時間は含めない。
      if (st.lowSince == null || (oLive && o.lowSince == null)) return;
      const t0 = oLive ? Math.max(st.lowSince, o.lowSince) : st.lowSince;
      const end = oLive ? Math.min(t, o.t) : t;
      if (end - t0 >= (rebound ? cfg.reboundMinMs : cfg.freeMinMs) && t >= refractoryUntil) {
        clearTimeout(fallbackTimer); fallbackTimer = null;
        toT = t0 - cfg.samplePeriodMs * 0.5;   // 最初の低いサンプルの半周期前が離地
        state = 'air';
        fbStreak = 0;
        stats.takeoffs++;
        SM.emit('takeoff', { t: toT, both: oLive, detectDelayMs: t - toT, source: 'sensor' });
      }
      return;
    }
    // state === 'air'
    const dt = t - toT;
    if (dt >= cfg.minFlightMs && g > cfg.landG) { land(t, g, i, false); return; }
    if (dt > cfg.maxFlightMs) { land(Math.max(st.lastLowAt, o.lastLowAt, toT + cfg.minFlightMs), 1, i, true); return; }
    if (dt >= cfg.minFlightMs) {
      const meStill = st.stillSince && t - st.stillSince >= cfg.softStillMs;
      const oStill = !oLive || (o.stillSince && t - o.stillSince >= cfg.softStillMs);
      if (meStill && oStill) land(Math.max(st.stillSince, oLive ? o.stillSince : 0), 1.2, i, true);
    }
  }

  /** 両足（つながっている足）がしばらく静止している = 跳んでいない。判定を早く確定するのに使う。 */
  function quiet() {
    const t = now();
    let live = 0;
    for (let i = 0; i < 2; i++) {
      const f = SM.feet[i];
      if (!SM.live(f, t)) continue;
      live++;
      if (!S[i].stillSince || t - S[i].stillSince < cfg.quietMs) return false;
    }
    return live > 0 && state === 'ground';
  }

  let installed = false;
  function install() {
    if (installed || !SM) return false;
    installed = true;
    clearSamples = SM.onSamples('accSample', (a, b) => {
      onSample(a.foot, a.g, a.t);
      if (b) onSample(b.foot, b.g, b.t);
    });
    SM.on('sensorReset', reset);
    // 自由落下が見えなかったジャンプ: 共通層の hop を着地として使う。
    // ただし hop は踏み切りで足が跳ね上がる瞬間にも出うるので、直後に自由落下が来ないかを少し待つ。
    SM.on('hop', (e) => {
      if (e.source !== 'sensor') return;
      const t = e.t;
      if (state === 'air' || t < gapUntil) return; // この着地は上の検出が自分で報告する
      if (t - lastLandAt < 150) return;            // いま報告した着地と同じ衝撃
      clearTimeout(fallbackTimer); fallbackTimer = null;
      const report = () => {
        fallbackTimer = null;
        if (state === 'air' || !SM.live(SM.feet[e.foot])) return;
        if (e.both && !SM.live(SM.feet[1 - e.foot])) return;
        // 補完を待つ間に通知が止まったら、最後の衝撃をあとから着地にしない。
        if (fbStreak < 2 && (S[e.foot].t <= t || (e.both && S[1 - e.foot].t <= t))) return;
        if (lastLandAt >= t - 30) return;
        stats.fallbacks++; fbStreak++;
        lastLandAt = t;
        SM.emit('land', { t, flight: null, g: e.g, foot: e.foot, soft: false, fallback: true, source: 'sensor' });
      };
      // 自由落下が続けて見えていない（この付け方・跳び方では離地が取れない）なら、待っても分かることはない。
      // 待つ分だけ判定に間に合わなくなるので、すぐ着地として報告する。
      if (fbStreak >= 2) report(); else fallbackTimer = setTimeout(report, cfg.hopWaitMs);
    });
    return true;
  }

  // ---------------------------------------------------------------------------------------------
  // 検証用: 合成した加速度波形を「偽の CORE」として SuperMotion.bind() に流す（?sim=1 とテストで使う）。
  // 実機の波形を測ったものではなく、足の甲のセンサーで起きるはずの形（踏み切りの跳ね → 自由落下 → 着地の衝撃）を置いたもの。
  function makeSim({ latencyMs = 45, rateHz = 50 } = {}) {
    const mkDev = () => {
      const L = {};
      return { on(f, fn) { (L[f] ||= []).push(fn); return () => {}; }, fire(f, v) { for (const fn of L[f] || []) fn(v); } };
    };
    const devs = [mkDev(), mkDev()];
    const motions = [];          // { kind:'jump', to, ld } | { kind:'step', foot, t }   （ms、体が動いた本当の時刻）
    const step = 1000 / rateHz;
    let next = [0, step / 2];    // 左右で半サンプルずらす
    let bound = false;
    let seed = 12345;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    function gAt(foot, t) {
      let g = 1 + (rnd() - 0.5) * 0.06;
      for (const m of motions) {
        if (m.kind === 'jump') {
          if (t >= m.to - 90 && t < m.to - 30) g = 1.25 + rnd() * 0.3;
          else if (t >= m.to - 30 && t < m.to) g = m.whip ?? 2.3;
          else if (t >= m.to && t < m.ld) g = (m.airG ?? 0.22) + rnd() * 0.15;
          else if (t >= m.ld && t < m.ld + 25) g = m.impact ?? 5.5;
          else if (t >= m.ld + 25 && t < m.ld + 70) g = 1.7;
        } else if (m.kind === 'step' && m.foot === foot) {
          if (t >= m.t - 160 && t < m.t) g = 0.8 + rnd() * 0.5;
          else if (t >= m.t && t < m.t + 25) g = m.impact ?? 3.3;
          else if (t >= m.t + 25 && t < m.t + 60) g = 1.5;
        }
      }
      return g;
    }
    return {
      devs, motions,
      bind() { if (!bound) { bound = true; SM.bind(devs[0], 0); SM.bind(devs[1], 1); } },
      jump(to, flight, extra = {}) { motions.push({ kind: 'jump', to, ld: to + flight * 1000, ...extra }); },
      step(t, foot, extra = {}) { motions.push({ kind: 'step', t, foot, ...extra }); },
      /** 本当の時刻 t - latency までのサンプルを出す。 */
      tick(t) {
        const upto = t - latencyMs;
        for (let i = 0; i < 2; i++) {
          if (!next[i]) next[i] = upto;
          if (upto - next[i] > 500) next[i] = upto - 500;
          while (next[i] <= upto) {
            const g = gAt(i, next[i]);
            devs[i].fire('converted_acc', { x: 0.04, y: 0.03, z: g });
            devs[i].fire('euler', { pitch: 0, roll: 0, yaw: 0 });
            next[i] += step;
          }
        }
        while (motions.length && (motions[0].ld ?? motions[0].t) < upto - 1000) motions.shift();
      },
    };
  }

  root.JumpExt = {
    cfg, stats, install, quiet, makeSim,
    get airborne() { return state === 'air'; },
    /** 離地（自由落下）が取れず、着地の衝撃（hop）だけで判定している状態。ゲーム側は失敗の確定を遅らせる。 */
    get fallbackMode() { return fbStreak >= 1; },
    /** ランプ／メーター用: 足 i の直近のピーク [G]（読むと 1 G に向かって下がる）。 */
    peak(i) { const p = S[i].peak; S[i].peak = Math.max(1, p - 0.25); return p; },
    g(i) { return S[i].g; },
    reset,
  };
  if (SM) install();
})(typeof window !== 'undefined' ? window : globalThis);
