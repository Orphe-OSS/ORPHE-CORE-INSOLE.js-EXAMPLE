/**
 * super-motion.js — SUPER VIRTUAL シリーズ（新競技）共通の「足の動き」入力層。
 *
 * ORPHE CORE 2 台（CORE 01 = 左足 / CORE 02 = 右足、どちらも足の甲）から来る
 * 加速度・角速度・オイラー角・歩容解析を、ゲームが使いやすい形に整えて配る。
 * ゲーム側はセンサーの生データを直接触らず、次の 2 つだけを使う。
 *
 *   1. 連続値   SuperMotion.feet[0|1]   … 毎フレーム読む（傾き・回転・接続状態）
 *               SuperMotion.lean()      … 両足をまとめた前後・左右の傾き（ボード系）
 *   2. イベント SuperMotion.on('stomp' | 'toeUp' | 'heelUp' | 'kick' | 'hop' | 'spin' | 'step', fn)
 *
 * キーボードやデモ操作は SuperMotion.emit(name, payload) / SuperMotion.setVirtual(...) で
 * 同じイベント・連続値を流し込む。センサーとキーボードでゲーム側の処理は 1 本になる。
 *
 * 読み込み順: orphe-core-insole.js → orphe-core-insole-toolkit.js → super-motion.js（→ super-motion-insole.js）
 *
 * ORPHE INSOLE ×2 で遊ぶときは super-motion-insole.js も読み込み、connect({ device: 'insole' }) にする。
 * INSOLE の圧力と IMU を、同じ feet[] の値とイベントに直す（CORE のときの動きはこのファイルのまま変わらない）。
 *
 *   SuperMotion.connect({ placeholders: ['#tk1', '#tk2'], notify: 'STEP_ANALYSIS_AND_SENSOR_VALUES' });
 *   SuperMotion.on('kick', (e) => shoot(e.power, e.aim));
 *   SuperMotion.calibrate();   // 静止して立っている間に呼ぶ（傾きのゼロ点）
 *
 * しきい値は SuperMotion.th に集まっている（実機で調整する値）。ゲームは th を上書きしてよい。
 * 角度はすべてラジアン、加速度は G、角速度は deg/s。
 *
 * 軸の約束（CORE を足の甲に着けたとき。SUPER VIRTUAL HURDLE と同じ）:
 *   euler.pitch  マイナス = つま先が上がる / プラス = かかとが上がる（つま先が下がる）
 *   euler.roll   足の内外への傾き（左右の足で符号が逆になる。lean() では揃える）
 *   euler.yaw    向き（ゼロ点からの差だけを使う）
 */
(function (root) {
  'use strict';

  const DEG = Math.PI / 180;

  // ---- 実機で調整するしきい値 ----------------------------------------------------
  const th = {
    staleMs: 250,         // 約 50 Hz で 12 サンプル以上途切れたら、途中の動作を捨てる
    stompG: 2.2,          // 足踏み・踏み込み: |acc| がこれを超える [G]
    stompCooldownMs: 160,
    toeUpRad: 18 * DEG,   // つま先上げ: pitch がゼロ点から -これ を下回る
    heelUpRad: 15 * DEG,  // かかと上げ: pitch がゼロ点から +これ を超える
    toeCooldownMs: 350,
    kickDps: 380,         // キック: 角速度の大きさがこれを超えたら振りの始まり
    kickMaxDps: 1600,     // power = 1 になる角速度
    kickMinPower: 0,      // これ未満の試し振りにはクールダウンを掛けない
    kickWindowMs: 140,    // 振りの始まりからピークを探す時間
    kickCooldownMs: 450,
    kickImpactGuardMs: 0, // キックの衝撃ガード（0 = 使わない。目安 80）: 同じ足の衝撃（|acc| > stompG）が「振りの始まりのこの時間前 〜 kickWindowMs の終わり」にあり、
    kickSwingDeg: 35,     //   そのあいだに足が回った角度がこれ [deg] に届かなければ、踏み込みの衝撃とみなして kick を出さない（onGyro の説明を参照）
    hopG: 2.6,            // ホップ（着地）: |acc| がこれを超えた瞬間
    hopPairMs: 120,       // 両足の着地がこの時間内にそろえば両足ジャンプ
    hopCooldownMs: 220,
    fallG: 0.45, fallMs: 35, // 1 台での hop は衝撃の直前に離地が必要
    dropRad: 8 * DEG,     // 再開用: かかとを上げて戻す角度（取り付け時の傾きは差し引く）
    dropRiseMs: 2000,     // かかとを上げ切るまでの動きをさかのぼる時間
    dropWindowMs: 2000,   // 上げ切ってからつま先立ちで待てる時間
    dropReturnMs: 60,     // 衝撃より姿勢の戻りが遅れたときに待つ時間
    spinDps: 300,         // スピン: ヨー方向の角速度がこれを超えた状態が続く
    spinHoldMs: 120,
    leanSmooth: 0.18,     // lean() の平滑化（0..1、大きいほど速く追う）
  };

  function vec() { return { x: 0, y: 0, z: 0 }; }

  function makeFoot(id) {
    return {
      id,
      side: id === 0 ? 'left' : 'right',
      connected: false,
      lastDataAt: 0,
      sampleAt: 0, _clock: {},
      acc: vec(),            // [G]
      accMag: 1,             // [G]
      gyro: vec(),           // [deg/s]
      gyroMag: 0,
      rawEuler: { pitch: 0, roll: 0, yaw: 0 },
      euler: { pitch: 0, roll: 0, yaw: 0 }, // ゼロ点からの差
      zero: { pitch: 0, roll: 0, yaw: 0 },
      steps: 0,
      // 検出の内部状態
      _lastStomp: 0, _lastToe: 0, _lastHeel: 0, _toeArmed: true, _heelArmed: true,
      _kick: null, _lastKick: 0, _lastHop: 0, _spinSince: 0, _spinFired: false,
      _fall: null, _airAt: -Infinity,
      _hist: [],             // calibrate 用の直近オイラー角
    };
  }

  const feet = [makeFoot(0), makeFoot(1)];
  const listeners = {};
  const virtual = { active: false, lean: { forward: 0, side: 0 }, feet: [null, null] };
  let leanSource = null;   // INSOLE 用の lean() の入口（setLeanSource）。null なら CORE の式
  let dropSource = null;   // INSOLE 用の「かかと落とし」の判定（setHeelDropSource）。null なら CORE の姿勢の履歴
  let leanState = { forward: 0, side: 0 };
  let lastHop = null;
  let resumeAt = -Infinity;
  const pendingSteps = new Set();

  function on(name, fn) { (listeners[name] ||= []).push(fn); return () => off(name, fn); }
  function off(name, fn) { const a = listeners[name]; if (a) { const i = a.indexOf(fn); if (i >= 0) a.splice(i, 1); } }
  function emit(name, payload = {}) {
    const e = { t: performance.now(), source: 'sensor', ...payload };
    for (const fn of (listeners[name] || []).slice()) {
      try { fn(e); } catch (err) { console.error('[SuperMotion]', name, err); }
    }
    for (const fn of (listeners['*'] || []).slice()) {
      try { fn(name, e); } catch (err) { console.error('[SuperMotion]', err); }
    }
  }

  function wrapPi(a) { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; }

  // 左右のまとめ配送を計測順に戻す。50 Hz の半周期程度のずれは同じ組として渡す。
  // 片側だけの点も捨てず、切断・途絶・ゲーム初期化時には未処理の組を破棄する。
  function onSamples(name, consume) {
    const queues = [[], []];
    const clear = () => { queues[0].length = queues[1].length = 0; };
    on('sensorReset', clear);
    on(name, (e) => {
      if (!feet[1 - e.foot].connected) { consume(e); return; }
      const q = queues[e.foot];
      while (q.length && e.t - q[0].t >= th.staleMs) q.shift();
      q.push(e);
      const [left, right] = queues;
      while (left.length && right.length) {
        const [a, b] = left[0].t <= right[0].t ? [left, right] : [right, left];
        const first = a.shift();
        consume(first, b[0].t - first.t <= 12 ? b.shift() : null);
      }
    });
    return clear;
  }

  // CORE ごとにいちばん遅れの小さい受信を基準にする。時刻のない通知では受信時刻を使う。
  function sampleTime(f, v, arrive) {
    if (!Number.isFinite(v?.timestamp)) return arrive;
    const clock = f._clock;
    const d = arrive - v.timestamp;
    // 時計の巻き戻りと古い通知を区別する。一括で届いた過去の点だけでは基準を変えない。
    // 1 周期後の通知で毎回途絶扱いになる境界も、時計が後退したときだけ再同期の対象にする。
    if (d - clock.off >= th.staleMs - 20 && (clock.probe || v.timestamp < clock.last)) {
      let p = clock.probe;
      if (!p || v.timestamp <= p.last || v.timestamp - p.last > 60 || arrive - p.arrive >= th.staleMs) {
        p = clock.probe = { start: v.timestamp, first: arrive, off: d };
      }
      p.last = v.timestamp; p.arrive = arrive; p.off = Math.min(p.off, d);
      const span = arrive - p.first;
      if (span < 160 || Math.abs(v.timestamp - p.start - span) > 60) return -Infinity;
      resetFoot(f, clock);
      clock.off = p.off;
    }
    clock.probe = null;
    if (clock.off == null || d < clock.off) clock.off = d;
    if (d - clock.off < th.staleMs && (clock.last == null || v.timestamp > clock.last)) {
      // 同一通知で複数点が届いた CORE だけ、次の通知まで 1 サンプル分の揺れを見込む。
      if (f.connected && arrive - f.lastDataAt < 5) clock.batched = true;
      clock.last = v.timestamp;
    }
    return v.timestamp + clock.off;
  }

  function resetFoot(f, clock = {}, keepConnection = false) {
    lastHop = null;
    pendingSteps.clear();
    // 2 台から 1 台に変わった瞬間、残った足の途中の離地を単足ジャンプにしない。
    const other = feet[1 - f.id];
    other._fall = other._pairAt = null; other._airAt = -Infinity;
    // オブジェクトへの参照とゼロ点は保ち、切断前の姿勢・衝撃・振り候補は残さない。
    const { zero, steps } = f;
    const link = keepConnection && { connected: f.connected, lastDataAt: f.lastDataAt, sampleAt: f.sampleAt };
    Object.assign(f, makeFoot(f.id), link, { zero, steps, _clock: clock, _impact: null, _pairAt: null });
    emit('sensorReset', { foot: f.id });
  }
  function live(f, now = performance.now()) {
    // 無通信時も時計の補正だけは保ち、復帰時にまとめて届く古いサンプルを除く。
    if (f.connected && now - f.sampleAt >= th.staleMs + (f._clock.batched ? 20 : 0)) resetFoot(f, f._clock);
    return f.connected;
  }

  // 改善メモの開閉時。閉じたあとに届くメモ中のサンプルも除外する。
  function pauseInput(on) {
    resumeAt = on ? Infinity : performance.now();
    for (const f of feet) resetFoot(f, f._clock, true);
  }

  // 同じ衝撃がキックや両足着地に使われなかったときだけ、元の時刻で足踏みを確定。
  // 描画や壁時計のタイマーではなく、判定に必要な足の次の計測を待つ。
  function deferStomp(e, commit, { kick = false, pairMs = th.hopPairMs, takeoffMs = 0 } = {}) {
    const other = 1 - e.foot, single = !feet[other].connected;
    if (e.source !== 'sensor' || (!kick && single && !takeoffMs)) { commit(); return; }
    pendingSteps.add({ foot: e.foot, t: e.t, commit, kick, pairMs, takeoffMs, waitFoot: single ? e.foot : other });
  }
  function hasPendingStomp() {
    if (pendingSteps.size) anyConnected();  // 次の通知が来ないときも、途絶した足の候補を捨てる
    return pendingSteps.size > 0;
  }
  function waitingForTakeoff(s) {
    // 未着の点は接地とみなさない。両足が計測済みの時刻以降に低 G があれば確認する。
    const a = feet[s.foot], b = feet[1 - s.foot];
    const through = b.connected ? Math.min(a.sampleAt, b.sampleAt) : a.sampleAt;
    if (through - s.t < s.pairMs) return true;
    const lowA = a._fall?.end >= through;
    if (!b.connected) return lowA;
    const lowB = b._fall?.end >= through;
    if (lowA === lowB) return lowA; // 両足が低 G なら離地判定中、両足が接地なら確定

    // 片足だけなら反対足の接地を確認。低 G が始まって 2 周期に満たないときだけ
    // 最大もう 1 周期（50 Hz）待つ。片足の着地までは待たない。
    const low = lowA ? a._fall : b._fall;
    const deadline = s.t + s.takeoffMs;
    const until = Math.max(deadline, Math.min(deadline + 20, low.start + 40));
    if (through < until) return true;
    // 初回から片側の一括通知が遅いと、時計補正にその遅れも含まれる。
    // 両時計が近いときだけ、補正前の時刻でも反対足の接地を確認する。
    const lag = b._clock.off - a._clock.off;
    return lowA && b._clock.batched && lag > 0 && lag <= th.hopPairMs && b.sampleAt - lag < until;
  }
  function settleSteps(f, kick, consumed = false) {
    for (const s of pendingSteps) {
      if (s.kick !== kick) continue;
      if (kick) {
        if (s.foot !== f.id || (!consumed && (f._kick || f.sampleAt - s.t <= th.kickImpactGuardMs))) continue;
      } else if (consumed) {
        if (Math.abs(f.sampleAt - s.t) >= th.hopPairMs) continue;
      } else if (s.takeoffMs) {
        if (waitingForTakeoff(s)) continue;
      } else if (s.waitFoot !== f.id || f.sampleAt - s.t < s.pairMs) continue;
      pendingSteps.delete(s);
      if (!consumed) s.commit();
    }
  }

  // 描画の間に接地した点も含め、連続した低 G だけを離地として扱う。
  function falling(f) {
    return !!f._fall?.open && f._fall.end - f._fall.start >= th.fallMs;
  }

  // 左右の通知順にかかわらず、各足で最後に観測した低 G 区間を照合する。
  // 一括通知で先に片足が着地しても、反対足の計測が追いつくまで区間を残す。
  function checkTakeoff(f) {
    const a = f._fall, other = feet[1 - f.id], b = other._fall;
    if (a.used) return;
    if (other.connected) {
      if (!b || b.used || Math.max(a.start, b.start) >= Math.min(a.end, b.end)) return;
      // 原則は両足とも fallMs。両足の低 G が続いている間だけ、平均でも fallMs を満たし、
      // 通常の 3 点ずつよりさらに 1 点多く観測できた場合に片側の欠測を補う。
      const msA = a.end - a.start, msB = b.end - b.start;
      if (Math.min(msA, msB) < th.fallMs && (!b.open || msA + msB < 2 * th.fallMs || a.count + b.count < 7)) return;
      b.used = true;
    } else if (!falling(f)) return;
    a.used = true;
    for (const s of pendingSteps) if (s.takeoffMs) pendingSteps.delete(s);
    emit('lowGTakeoff', { foot: f.id, both: other.connected, t: f.sampleAt });
  }

  // ext（super-motion-insole.js だけが渡す）: { low, hop, stomp, g }。圧力で決めた離地・着地・足踏みを、
  // 加速度のしきい値の代わりに使う。CORE では ext がないので、下の判定はしきい値のまま。
  function onAcc(f, a, ext) {
    const now = performance.now();
    for (const foot of feet) live(foot, now);
    const t = sampleTime(f, a, now);
    // 配送が遅れても計測が続いていれば保つ。計測そのものが途絶えたら必ず破棄。
    if (f.connected && t - f.sampleAt >= th.staleMs) resetFoot(f, f._clock);
    f._skip = now - t >= th.staleMs || (f.connected && t < f.sampleAt);
    if (f._skip) return;
    // 離地判定では 50 Hz の 1 点欠損（40 ms）と、時刻なしの受信揺れ（15 ms）を許す。
    const gapMs = listeners.lowGTakeoff?.length && !Number.isFinite(a.timestamp) ? 55 : 50;
    if (t - f.sampleAt > gapMs) { f._fall = null; f._airAt = -Infinity; }
    f.lastDataAt = now; f.connected = true; f.sampleAt = t;
    if (t < resumeAt) { f._skip = true; return; }
    f.acc = { x: a.x, y: a.y, z: a.z };
    f.accMag = Math.hypot(a.x, a.y, a.z);
    if (ext ? !!ext.low : f.accMag < th.fallG) {
      if (!f._fall?.open) f._fall = { start: t, count: 0, open: true, used: false };
      f._fall.count++;
      f._fall.end = t;
      if (falling(f)) f._airAt = t;
      if (listeners.lowGTakeoff?.length) checkTakeoff(f);
    } else if (f._fall) f._fall.open = false;
    if (listeners.accSample) emit('accSample', { foot: f.id, g: f.accMag, t, falling: falling(f) });

    // ホップ（着地の衝撃）。両足がほぼ同時なら both: true
    f._pairAt = null;
    let single = false;
    const g = ext && Number.isFinite(ext.g) ? ext.g : f.accMag;
    const via = ext ? { via: 'pressure' } : null;
    if ((ext ? !!ext.hop : f.accMag > th.hopG) && t - f._lastHop > th.hopCooldownMs) {
      f._lastHop = t;
      // 衝撃が段階的に強くなったときは、hop のしきい値を超えた点からもう片足を待つ。
      for (const s of pendingSteps) {
        if (!s.kick && s.foot === f.id && t - s.t < th.hopPairMs) s.t = t;
      }
      const other = feet[1 - f.id];
      const pair = !!lastHop && lastHop.foot === other.id && Math.abs(t - lastHop.t) < th.hopPairMs;
      single = !other.connected && t - f._airAt <= 100;
      if (pair) f._pairAt = lastHop.t;
      lastHop = pair || !other.connected ? null : { foot: f.id, t };
    }
    const paired = f._pairAt != null;
    if ((ext ? !!ext.stomp : f.accMag > th.stompG) && t - f._lastStomp > th.stompCooldownMs) {
      f._lastStomp = t;
      emit('stomp', { foot: f.id, g, t, paired, ...via });
    }
    if (paired) settleSteps(f, false, true);
    if (paired || single) emit('hop', { foot: f.id, both: paired, g, t, ...via });
    if (pendingSteps.size) settleSteps(f, false);
  }

  /** 2 つの向き（オイラー角 ZYX、rad）のあいだの回転角 [rad]。キックの衝撃ガードで「足がどれだけ回ったか」に使う。 */
  function turnBetween(a, b) {
    const quat = (e) => {
      const cr = Math.cos(e.roll / 2), sr = Math.sin(e.roll / 2), cp = Math.cos(e.pitch / 2), sp = Math.sin(e.pitch / 2);
      const cy = Math.cos(e.yaw / 2), sy = Math.sin(e.yaw / 2);
      return [cr * cp * cy + sr * sp * sy, sr * cp * cy - cr * sp * sy, cr * sp * cy + sr * cp * sy, cr * cp * sy - sr * sp * cy];
    };
    const p = quat(a), q = quat(b);
    return 2 * Math.acos(Math.min(1, Math.abs(p[0] * q[0] + p[1] * q[1] + p[2] * q[2] + p[3] * q[3])));
  }

  function onGyro(f, g) {
    if (f._skip || !live(f)) return;
    const now = f.sampleAt;
    f.gyro = { x: g.x, y: g.y, z: g.z };
    f.gyroMag = Math.hypot(g.x, g.y, g.z);
    if (listeners.gyroSample) emit('gyroSample', { foot: f.id, z: g.z, t: now });

    // キック: 振りの始まり（kickDps 超え）から kickWindowMs のピークで判定する
    //
    // 衝撃ガード（th.kickImpactGuardMs > 0 のときだけ。2026-12 実機レビュー: 足踏みでシュートが出る）
    //   足踏みの着地は、加速度の衝撃（録画では 2.3〜17 G）と同じ瞬間に角速度にも山を作り、それがキックに化けていた。
    //   ただし「|acc| > stompG があったら捨てる」だけにすると、本物のキックも捨ててしまう。脚を振ると足には
    //   遠心力（ω²r）がかかり、500 dps・膝下 0.45 m でも約 3.5 G になって stompG を超えるため。
    //   そこで、足が実際に回った角度（向き euler の変化）を合わせて見る。
    //     着地 … 足はほとんど回らない（つま先→かかとが落ちるぶんの 10〜25° ほど）
    //     振り … kickWindowMs のあいだに 40° 以上回る（500 dps で 0.25 秒の振りなら約 60°）
    //   同じ足の衝撃が「振りの始まりの kickImpactGuardMs 前 〜 窓の終わり」にあり、回った角度が kickSwingDeg 未満なら
    //   kick を出さず、調整用に 'kickRejected' を出す（クールダウンは入れない。踏んだ直後に同じ足で蹴れるように）。
    //   前側を kickImpactGuardMs（目安 80 ms = 50 Hz で 4 サンプル）だけ広げるのは、接地の衝撃のあと、かかとが落ちる回転が
    //   遅れて kickDps を超えることがあるため。足を踏んでから同じ足を振り出すまで（0.2 秒以上）よりは短い。
    //   衝撃が重なり、向き（euler）が届いていないときは安全側に倒して捨てる。
    //   converted_acc は同じサンプルの converted_gyro より先に届くので、ここで f.accMag を見れば同じサンプルの衝撃がわかる。
    const guardMs = th.kickImpactGuardMs;
    // 50 Hz で 3 サンプルの遅れまで許容。窓ごと抜けた候補は復帰後に発火させない。
    if (f._kick && (now - f._kick.start > th.kickWindowMs + 60 || now - f._kick.last > th.kickWindowMs)) {
      f._kick = null;
      settleSteps(f, true, true);
    }
    // f._impact = 直近の衝撃（|acc| > stompG）の時刻と強さ。このガードだけが使う
    if (guardMs > 0 && f.accMag > th.stompG) f._impact = { t: now, g: f.accMag };
    if (!f._kick && f.gyroMag > th.kickDps && now - f._lastKick > th.kickCooldownMs) {
      f._kick = { start: now, peak: f.gyroMag, yawAtStart: f.euler.yaw, rollAtStart: f.euler.roll };
      if (guardMs > 0) {
        // 接続直後の初期値（全軸 0）を回転の出発点にしない。
        const pose = f._hist.at(-1);
        f._kick.e0 = pose && now - pose.t < 200 ? pose : null;
        f._kick.turn = 0;
        f._kick.g = f._impact && now - f._impact.t <= guardMs ? f._impact.g : 0;
      }
    }
    if (f._kick) {
      const k = f._kick;
      k.last = now;
      k.peak = Math.max(k.peak, f.gyroMag);
      if (k.g != null) {
        if (f.accMag > th.stompG) k.g = Math.max(k.g, f.accMag);
        if (!k.e0) k.e0 = f._hist.at(-1);
        if (k.e0) k.turn = Math.max(k.turn, turnBetween(k.e0, f.rawEuler));
      }
      if (now - k.start > th.kickWindowMs) {
        f._kick = null;
        const turnDeg = k.e0 ? k.turn / DEG : undefined;
        const eulerLive = f._hist.length > 0 && now - f._hist[f._hist.length - 1].t < 200;
        if (k.g > 0 && (!eulerLive || turnDeg < th.kickSwingDeg)) {
          emit('kickRejected', { foot: f.id, peakDps: k.peak, g: k.g, turnDeg });
        } else {
          const power = Math.max(0, Math.min(1, (k.peak - th.kickDps) / (th.kickMaxDps - th.kickDps)));
          if (power >= th.kickMinPower) {
            f._lastKick = now;
            settleSteps(f, true, true);
          }
          // 狙い: 振りの間の足の向き（ヨー）。左右どちらに蹴り出したか（-1..1）
          const aim = Math.max(-1, Math.min(1, f.euler.yaw / (35 * DEG)));
          const e = { foot: f.id, power, peakDps: k.peak, aim, loft: Math.max(0, -f.euler.pitch) };
          if (k.e0) { e.turnDeg = turnDeg; e.g = k.g; }
          emit('kick', e);
        }
      }
    }

    if (pendingSteps.size) settleSteps(f, true);
    // スピン: 足の向きが速く回り続けている（ブレイキンのウインドミル等）
    const yawRate = Math.abs(g.z);
    if (yawRate > th.spinDps) {
      if (!f._spinSince) f._spinSince = now;
      if (!f._spinFired && now - f._spinSince > th.spinHoldMs) {
        f._spinFired = true;
        emit('spin', { foot: f.id, dps: g.z });
      }
    } else { f._spinSince = 0; f._spinFired = false; }
  }

  function onEuler(f, e) {
    if (f._skip || !live(f)) return;
    const now = f.sampleAt;
    f.rawEuler = { pitch: e.pitch, roll: e.roll, yaw: e.yaw };
    f.euler = {
      pitch: wrapPi(e.pitch - f.zero.pitch),
      roll: wrapPi(e.roll - f.zero.roll),
      yaw: wrapPi(e.yaw - f.zero.yaw),
    };
    f._hist.push({ t: now, g: f.accMag, ...f.rawEuler });
    // 反対足の通知や衝撃後の姿勢を待つ間も、かかとを上げ始めた点を残す。
    while (f._hist.length && now - f._hist[0].t > th.dropRiseMs + th.dropWindowMs + th.staleMs + th.dropReturnMs) f._hist.shift();
    // 同じサンプルの姿勢は加速度のあとに届く。両足の姿勢までそろってから再開用に渡す。
    if (f._pairAt != null) {
      const otherT = f._pairAt;
      f._pairAt = null;
      emit('pairedLanding', { foot: f.id, t: now, otherT });
    }
    if (listeners.poseSample) emit('poseSample', { foot: f.id, t: now });

    // つま先上げ / かかと上げ（立ち上がりで 1 回。戻るまで再発火しない）
    if (f.euler.pitch < -th.toeUpRad) {
      if (f._toeArmed && now - f._lastToe > th.toeCooldownMs) {
        f._toeArmed = false; f._lastToe = now;
        emit('toeUp', { foot: f.id, rad: -f.euler.pitch });
      }
    } else if (f.euler.pitch > -th.toeUpRad * 0.5) f._toeArmed = true;

    if (f.euler.pitch > th.heelUpRad) {
      if (f._heelArmed && now - f._lastHeel > th.toeCooldownMs) {
        f._heelArmed = false; f._lastHeel = now;
        emit('heelUp', { foot: f.id, rad: f.euler.pitch });
      }
    } else if (f.euler.pitch < th.heelUpRad * 0.5) f._heelArmed = true;
  }

  function onGait(f, gait) {
    if (!gait) return;
    const steps = gait.steps ?? 0;
    if (steps !== f.steps) {
      f.steps = steps;
      emit('step', { foot: f.id, type: gait.type, direction: gait.direction, steps });
    }
  }

  /** 静止しているあいだに呼ぶ。直近 0.5 秒の平均を傾きのゼロ点にする。 */
  function calibrate() {
    for (const f of feet) {
      const h = f._hist.filter((s) => performance.now() - s.t < 500);
      if (!h.length) continue;
      const avg = (k) => {
        // yaw は角度の平均（sin/cos）で取る
        const s = h.reduce((a, v) => a + Math.sin(v[k]), 0), c = h.reduce((a, v) => a + Math.cos(v[k]), 0);
        return Math.atan2(s, c);
      };
      f.zero = { pitch: avg('pitch'), roll: avg('roll'), yaw: avg('yaw') };
    }
    emit('calibrated', {});
  }

  /**
   * 両足をまとめた傾き。ボード系（スケボー・サーフィン・スノーボード）用。
   *   forward  + = つま先側に体重（かかとが上がる） / - = かかと側（つま先が上がる）  [-1..1]
   *   side     + = 右足（CORE 02）側に体重 / - = 左足側                              [-1..1]
   * 横向きスタンス（左足が前）では forward がトウサイド／ヒールサイドのエッジ、
   * side が前足／後ろ足への体重移動になる。
   */
  function lean() {
    let target;
    if (virtual.active) {
      target = virtual.lean;
    } else {
      const active = feet.filter((f) => live(f));
      if (active.length < 2) leanState.side = 0;
      const fromSource = leanSource && active.length ? leanSource(active) : null;   // INSOLE の圧力。CORE では null
      if (fromSource) target = fromSource;
      else if (!active.length) target = { forward: 0, side: 0 };
      else {
        const fwd = active.reduce((a, f) => a + f.euler.pitch, 0) / active.length;
        // 片足のかかとが上がる＝もう片方に体重。左右の pitch の差を左右の体重移動として読む
        const side = active.length === 2 ? (feet[0].euler.pitch - feet[1].euler.pitch) : 0;
        target = {
          forward: Math.max(-1, Math.min(1, fwd / (25 * DEG))),
          side: Math.max(-1, Math.min(1, side / (30 * DEG))),
        };
      }
    }
    const k = th.leanSmooth;
    leanState = {
      forward: leanState.forward + (target.forward - leanState.forward) * k,
      side: leanState.side + (target.side - leanState.side) * k,
    };
    return leanState;
  }

  /** キーボード・デモ用。active: true の間は lean() がセンサーではなくこの値を返す。 */
  function setVirtual(patch) {
    if (patch.lean) virtual.lean = { ...virtual.lean, ...patch.lean };
    if ('active' in patch) virtual.active = patch.active;
  }

  function anyConnected() {
    const now = performance.now();
    const left = live(feet[0], now), right = live(feet[1], now);
    return left || right;
  }

  function bind(device, id) {
    const f = feet[id];
    device.on('converted_acc', (a) => onAcc(f, a));
    device.on('converted_gyro', (g) => onGyro(f, g));
    device.on('euler', (e) => onEuler(f, e));
    device.on('gait', (g) => onGait(f, g));
    if (device.onEvent) {
      device.onEvent('onDisconnect', () => resetFoot(f));
    }
  }

  /**
   * CoreToolkit で 2 台分の接続 UI を作り、センサーのコールバックをつなぐ。
   *   placeholders: 接続 UI を入れる要素（CSS セレクタか要素）を 2 つ
   *   notify:       begin() の種別（既定 'STEP_ANALYSIS_AND_SENSOR_VALUES'）
   *   titles:       各スロットの表示名（既定 ['01 L', '02 R']）
   */
  function connect(opts = {}) {
    // device: 'insole' なら ORPHE INSOLE ×2 の接続 UI（super-motion-insole.js を先に読み込む）
    if (opts.device === 'insole' && root.SuperMotion && root.SuperMotion.insole) return root.SuperMotion.insole.connect(opts);
    const notify = opts.notify || 'STEP_ANALYSIS_AND_SENSOR_VALUES';
    const titles = opts.titles || ['01', '02'];
    const ph = (opts.placeholders || []).map((p) => (typeof p === 'string' ? document.querySelector(p) : p));
    if (typeof root.buildCoreToolkit !== 'function') {
      console.warn('[SuperMotion] CoreToolkit が読み込まれていません。キーボードで遊べます。');
      return false;
    }
    for (let i = 0; i < 2; i++) {
      if (ph[i]) root.buildCoreToolkit(ph[i], titles[i], i, notify, { forceDeviceSelection: true });
    }
    if (typeof root.guardCoreToolkitBluetooth === 'function') {
      root.guardCoreToolkitBluetooth({ coreIds: [0, 1], messageElement: opts.messageElement || undefined });
    }
    const list = root.bles || root.cores || [];
    for (let i = 0; i < 2; i++) if (list[i]) bind(list[i], i);
    return true;
  }


  // ---- もう一度（再開）の共通ルール ------------------------------------------------
  // 足で再開するゲーム用。左右それぞれで、直前のかかと上げと衝撃直後までの戻りを確認。
  function heelDrop(f, t, since) {
    // INSOLE（圧力あり）は「かかとの圧力が抜けてつま先に荷重 → かかとの再荷重と衝撃」で判定する（super-motion-insole.js）
    if (dropSource) { const r = dropSource(f, t, since); if (r !== undefined) return r; }
    let peak = -Infinity, peakAt = -Infinity, returned = false, shallow = false;
    let lowAt = null, lowCount = 0, freeAt = null, freeCount = 0;
    for (const s of f._hist) {
      if (s.t < since || s.t > t + th.dropReturnMs) continue;
      if (s.t >= t) {
        if (peak - s.pitch >= th.dropRad) returned = true;
        continue;
      }
      // 上昇中は小さな変化も追い、つま先立ちで静止した後は 0.1° 未満の揺れで頂点を更新しない。
      if (t - s.t > th.dropReturnMs && peak - s.pitch >= th.dropRad) peak = -Infinity;
      if (s.pitch > peak && (s.t - peakAt <= th.dropReturnMs || s.pitch - peak >= 0.1 * DEG)) {
        peak = s.pitch; peakAt = s.t;
      }
      // 以前の動きの低 G は今回の着地に含めない。
      if (t - s.t > 400) continue;
      lowAt = s.g < 0.9 ? (lowAt ?? s.t) : null;
      lowCount = s.g < 0.9 ? lowCount + 1 : 0;
      freeAt = s.g < 0.75 ? (freeAt ?? s.t) : null;
      freeCount = s.g < 0.75 ? freeCount + 1 : 0;
      if (lowAt != null && s.t - lowAt >= 80) return null;
      // 50 Hz の 3 点（40 ms）は、先頭の受信が 15 ms 遅れても小跳びとして除く。
      if (freeAt != null && (s.t - freeAt >= 40 || (freeCount >= 3 && s.t - freeAt >= 25))) return null;
      // 浅い低 G が着地直前に 4 点続く場合は、両足で見えたときだけ小跳びとする。
      if (lowAt != null && (s.t - lowAt >= 60 || (lowCount >= 4 && s.t - lowAt >= 50)) && t - s.t <= 40) shallow = true;
    }
    // 保持と落下を分け、上昇は頂点より前の計測だけで確認する。
    if (t - peakAt > th.dropWindowMs + th.dropReturnMs) return null;
    const raised = f._hist.some((s) => s.t >= since && s.t >= peakAt - th.dropRiseMs && s.t < peakAt && peak - s.pitch >= th.dropRad);
    return raised ? { returned, shallow } : null;
  }
  const RESTART_HOLD_MS = 180; // 最後の丸を点灯してから画面を切り替える
  //   const gate = SuperMotion.restartGate({ onRestart: () => startGame(), onProgress: (n, need) => ui.hint(n, need) });
  //   gate.arm();      // 結果画面やタイトルを出したときに呼ぶ（armAfterMs のあいだは数えない）
  //   gate.disarm();   // ゲームが始まったら呼ぶ
  // キーボード（Enter など）は今まで通りゲーム側で受ける。source: 'virtual' の hop は数えない。
  const RESTART_HINT = '両足でかかと落とし 2 回で もう一度';
  function restartGate(opts = {}) {
    const o = Object.assign({ armAfterMs: 2000, count: 2, windowMs: 2500, onRestart: () => {}, onProgress: null }, opts);
    let opensAt = 0, since = 0, armed = false, hits = [], timer = null, pending = null;
    function progress(n) {
      if (o.onProgress) { try { o.onProgress(n, o.count); } catch (err) { /* UI の失敗で止めない */ } }
    }
    function clear() {
      clearTimeout(timer); timer = null;
      pending = null;
      since = Math.max(opensAt, performance.now());
      const hadHits = hits.length > 0;
      hits = [];
      if (hadHits) progress(0);
    }
    function ready() {
      return armed && performance.now() >= opensAt && feet.every((f) => live(f));
    }
    const offReset = on('sensorReset', clear);
    const offPair = on('pairedLanding', (e) => {
      if (e.source !== 'sensor' || timer != null || !ready()) return;
      if (Math.min(e.t, e.otherT) < since) return;
      pending = { ...e, since };
      since = Math.max(e.t, e.otherT);
    });
    const offPose = on('poseSample', () => {
      if (!pending || !ready()) return;
      const e = pending, f = feet[e.foot], other = feet[1 - e.foot];
      const a = heelDrop(f, e.t, e.since), b = heelDrop(other, e.otherT, e.since);
      pending = null;
      if (!a || !b || (a.shallow && b.shallow)) return;
      if (!a.returned || !b.returned) {
        if ((!a.returned && f.sampleAt - e.t >= th.dropReturnMs) ||
            (!b.returned && other.sampleAt - e.otherT >= th.dropReturnMs)) return;
        pending = e;
        return;
      }
      const t = Math.max(e.t, e.otherT);
      hits = hits.filter((h) => t - h < o.windowMs);
      hits.push(t);
      if (hits.length >= o.count) {
        timer = setTimeout(() => {
          if (!ready() || timer == null) return;
          timer = null; armed = false; hits = [];
          o.onRestart();
        }, RESTART_HOLD_MS);
      }
      progress(hits.length);
    });
    return {
      arm() { armed = true; opensAt = performance.now() + o.armAfterMs; clear(); },
      disarm() { armed = false; clear(); },
      get armed() { return armed; },
      ready,
      destroy() { offPair(); offPose(); offReset(); armed = false; clear(); },
      hint: RESTART_HINT,
    };
  }

  // super-motion-insole.js（INSOLE の入力変換）だけが使う内部の入口。ゲームからは使わない
  const _sensor = {
    onAcc, onGyro, onEuler, emit,
    setLeanSource: (fn) => { leanSource = typeof fn === 'function' ? fn : null; },
    setHeelDropSource: (fn) => { dropSource = typeof fn === 'function' ? fn : null; },
    resetFoot: (f) => resetFoot(f),
  };

  root.SuperMotion = { th, feet, on, off, emit: (n, p) => emit(n, { source: 'virtual', ...p }), calibrate, lean, setVirtual, anyConnected, live, falling, connect, bind, onSamples, pauseInput, deferStomp, hasPendingStomp, DEG, restartGate, RESTART_HINT, RESTART_HOLD_MS, _sensor };
})(typeof window !== 'undefined' ? window : globalThis);
