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
 * 読み込み順: orphe-core-insole.js → orphe-core-insole-toolkit.js → super-motion.js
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
    stompG: 2.2,          // 足踏み・踏み込み: |acc| がこれを超える [G]
    stompCooldownMs: 160,
    toeUpRad: 18 * DEG,   // つま先上げ: pitch がゼロ点から -これ を下回る
    heelUpRad: 15 * DEG,  // かかと上げ: pitch がゼロ点から +これ を超える
    toeCooldownMs: 350,
    kickDps: 380,         // キック: 角速度の大きさがこれを超えたら振りの始まり
    kickMaxDps: 1600,     // power = 1 になる角速度
    kickWindowMs: 140,    // 振りの始まりからピークを探す時間
    kickCooldownMs: 450,
    kickImpactGuardMs: 0, // キックの衝撃ガード（0 = 使わない。目安 80）: 同じ足の衝撃（|acc| > stompG）が「振りの始まりのこの時間前 〜 kickWindowMs の終わり」にあり、
    kickSwingDeg: 35,     //   そのあいだに足が回った角度がこれ [deg] に届かなければ、踏み込みの衝撃とみなして kick を出さない（onGyro の説明を参照）
    hopG: 2.6,            // ホップ（着地）: |acc| がこれを超えた瞬間
    hopPairMs: 120,       // 両足の着地がこの時間内にそろえば両足ジャンプ
    hopCooldownMs: 220,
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
      _hist: [],             // calibrate 用の直近オイラー角
    };
  }

  const feet = [makeFoot(0), makeFoot(1)];
  const listeners = {};
  const virtual = { active: false, lean: { forward: 0, side: 0 }, feet: [null, null] };
  let leanState = { forward: 0, side: 0 };
  let lastHop = { foot: -1, t: 0 };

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

  function onAcc(f, a) {
    const now = performance.now();
    f.acc = { x: a.x, y: a.y, z: a.z };
    f.accMag = Math.hypot(a.x, a.y, a.z);
    f.lastDataAt = now; f.connected = true;

    if (f.accMag > th.stompG && now - f._lastStomp > th.stompCooldownMs) {
      f._lastStomp = now;
      emit('stomp', { foot: f.id, g: f.accMag });
    }
    // ホップ（着地の衝撃）。両足がほぼ同時なら both: true
    if (f.accMag > th.hopG && now - f._lastHop > th.hopCooldownMs) {
      f._lastHop = now;
      const other = feet[1 - f.id];
      const pair = lastHop.foot === other.id && now - lastHop.t < th.hopPairMs;
      const single = !other.connected;
      if (pair || single) emit('hop', { foot: f.id, both: pair, g: f.accMag });
      lastHop = { foot: f.id, t: now };
    }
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
    const now = performance.now();
    f.gyro = { x: g.x, y: g.y, z: g.z };
    f.gyroMag = Math.hypot(g.x, g.y, g.z);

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
    //   向き（euler）が届いていないときは見分けられないので、今まで通り kick を出す。
    //   converted_acc は同じサンプルの converted_gyro より先に届くので、ここで f.accMag を見れば同じサンプルの衝撃がわかる。
    const guardMs = th.kickImpactGuardMs;
    // f._impact = 直近の衝撃（|acc| > stompG）の時刻と強さ。このガードだけが使う
    if (guardMs > 0 && f.accMag > th.stompG) f._impact = { t: now, g: f.accMag };
    if (!f._kick && f.gyroMag > th.kickDps && now - f._lastKick > th.kickCooldownMs) {
      f._kick = { start: now, peak: f.gyroMag, yawAtStart: f.euler.yaw, rollAtStart: f.euler.roll };
      if (guardMs > 0) Object.assign(f._kick, { e0: { ...f.rawEuler }, turn: 0, g: f._impact && now - f._impact.t <= guardMs ? f._impact.g : 0 });
    }
    if (f._kick) {
      const k = f._kick;
      k.peak = Math.max(k.peak, f.gyroMag);
      if (k.e0) {
        if (f.accMag > th.stompG) k.g = Math.max(k.g, f.accMag);
        k.turn = Math.max(k.turn, turnBetween(k.e0, f.rawEuler));
      }
      if (now - k.start > th.kickWindowMs) {
        f._kick = null;
        const turnDeg = k.e0 ? k.turn / DEG : undefined;
        const eulerLive = f._hist.length > 0 && now - f._hist[f._hist.length - 1].t < 200;
        if (k.e0 && k.g > 0 && eulerLive && turnDeg < th.kickSwingDeg) {
          emit('kickRejected', { foot: f.id, peakDps: k.peak, g: k.g, turnDeg });
        } else {
          f._lastKick = now;
          const power = Math.max(0, Math.min(1, (k.peak - th.kickDps) / (th.kickMaxDps - th.kickDps)));
          // 狙い: 振りの間の足の向き（ヨー）。左右どちらに蹴り出したか（-1..1）
          const aim = Math.max(-1, Math.min(1, f.euler.yaw / (35 * DEG)));
          const e = { foot: f.id, power, peakDps: k.peak, aim, loft: Math.max(0, -f.euler.pitch) };
          if (k.e0) { e.turnDeg = turnDeg; e.g = k.g; }
          emit('kick', e);
        }
      }
    }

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
    const now = performance.now();
    f.rawEuler = { pitch: e.pitch, roll: e.roll, yaw: e.yaw };
    f.euler = {
      pitch: wrapPi(e.pitch - f.zero.pitch),
      roll: wrapPi(e.roll - f.zero.roll),
      yaw: wrapPi(e.yaw - f.zero.yaw),
    };
    f._hist.push({ t: now, ...f.rawEuler });
    while (f._hist.length && now - f._hist[0].t > 800) f._hist.shift();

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
      const live = feet.filter((f) => f.connected);
      if (!live.length) target = { forward: 0, side: 0 };
      else {
        const fwd = live.reduce((a, f) => a + f.euler.pitch, 0) / live.length;
        // 片足のかかとが上がる＝もう片方に体重。左右の pitch の差を左右の体重移動として読む
        const side = live.length === 2 ? (feet[0].euler.pitch - feet[1].euler.pitch) : 0;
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
    return feet.some((f) => f.connected && now - f.lastDataAt < 1500);
  }

  function bind(device, id) {
    const f = feet[id];
    device.on('converted_acc', (a) => onAcc(f, a));
    device.on('converted_gyro', (g) => onGyro(f, g));
    device.on('euler', (e) => onEuler(f, e));
    device.on('gait', (g) => onGait(f, g));
    if (device.onEvent) {
      device.onEvent('onDisconnect', () => { f.connected = false; });
    }
  }

  /**
   * CoreToolkit で 2 台分の接続 UI を作り、センサーのコールバックをつなぐ。
   *   placeholders: 接続 UI を入れる要素（CSS セレクタか要素）を 2 つ
   *   notify:       begin() の種別（既定 'STEP_ANALYSIS_AND_SENSOR_VALUES'）
   *   titles:       各スロットの表示名（既定 ['01 L', '02 R']）
   */
  function connect(opts = {}) {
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
  // 全ゲーム共通: 「両足でかかと落とし 2 回」で再開する（2026-12 実機レビューの統一案）。
  // かかと落としは、両足の着地衝撃が hopPairMs 以内にそろう 'hop'（both: true）として届く。
  // 歩き・足踏みでは左右がそろわないので誤反応しにくい（録画で歩き 14 秒 → 0 回、かかと落とし 7 回中 5 回）。
  //   const gate = SuperMotion.restartGate({ onRestart: () => startGame(), onProgress: (n, need) => ui.hint(n, need) });
  //   gate.arm();      // 結果画面やタイトルを出したときに呼ぶ（armAfterMs のあいだは数えない）
  //   gate.disarm();   // ゲームが始まったら呼ぶ
  // キーボード（Enter など）は今まで通りゲーム側で受ける。source: 'virtual' の hop は数えない。
  const RESTART_HINT = '両足でかかと落とし 2 回で もう一度';
  function restartGate(opts = {}) {
    const o = Object.assign({ armAfterMs: 2000, count: 2, windowMs: 2500, onRestart: () => {}, onProgress: null }, opts);
    let armedAt = 0, armed = false, hits = [];
    const off = on('hop', (e) => {
      if (!armed || !e || !e.both || e.source === 'virtual') return;
      const now = performance.now();
      if (now - armedAt < o.armAfterMs) return;
      hits = hits.filter((t) => now - t < o.windowMs); hits.push(now);
      if (o.onProgress) { try { o.onProgress(hits.length, o.count); } catch (err) { /* UI の失敗で止めない */ } }
      if (hits.length >= o.count) { armed = false; hits = []; o.onRestart(); }
    });
    return {
      arm() { armed = true; armedAt = performance.now(); hits = []; },
      disarm() { armed = false; hits = []; },
      get armed() { return armed; },
      ready() { return armed && performance.now() - armedAt >= o.armAfterMs; },
      destroy() { off(); armed = false; },
      hint: RESTART_HINT,
    };
  }

  root.SuperMotion = { th, feet, on, off, emit: (n, p) => emit(n, { source: 'virtual', ...p }), calibrate, lean, setVirtual, anyConnected, connect, bind, DEG, restartGate, RESTART_HINT };
})(typeof window !== 'undefined' ? window : globalThis);
