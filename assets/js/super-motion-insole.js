/**
 * super-motion-insole.js — SuperMotion（super-motion.js）を ORPHE INSOLE ×2 でも動かす変換層。
 *
 * ORPHE CORE は足の甲に着けるので、ゲームは「足の回転」（かかとが上がる = つま先側）と加速度（衝撃・低 G）を読んでいる。
 * INSOLE は足の裏にあり、足を傾けなくても体重の移動が 6 点の圧力に出る。そこで地面にいる間は圧力を主に使い、
 * IMU は回転の速さ（フリップ・スピン）、向き（ヨー）、空中での足の傾き（圧力が 0 になるため）に使う。
 * 変換した値は SuperMotion.feet[0|1] と同じイベント（stomp / hop / kick / spin / lowGTakeoff / pairedLanding …）で流すので、
 * ゲーム側は CORE と同じ処理のまま遊べる。CORE がつながっているときの動き（super-motion.js）は変えない。
 *
 *   読み込み順: orphe-core-insole.js → orphe-core-insole-toolkit.js → super-motion.js → super-motion-insole.js
 *
 *   const device = SuperMotion.insole.choice('skate.device');      // 'core' | 'insole'（?device= か保存値）
 *   SuperMotion.connect({ placeholders: ['#tk1', '#tk2'], device }); // INSOLE なら buildInsoleToolkit で 2 足
 *
 * サンプルの流れ（1 サンプルごと。SDK の配送順 euler → converted_acc → converted_gyro → converted_press を 1 つにまとめる）
 *   時刻   SDK の timestamp（INSOLE の時計）+ packet_number × 周期。時計が進まない FW では受信時刻から作る
 *   圧力   荷重・接地／離地・圧力中心・かかとの割合を更新し、次の ext を決める
 *   onAcc(f, acc, ext)  ext = { low: 足が浮いている, hop: 宙から着地した, stomp: 片足を上げて下ろした（プッシュ）, g }
 *          → 共通層の「足ごとの低 G 区間」（離地の照合・プッシュの保留）、hop の左右の組（両足着地）、stomp がそのまま動く
 *   onGyro / onEuler    角速度（キック・スピンの積分）と、圧力中心から作った pitch（地面）／IMU の傾き（空中）・IMU のヨー
 *   かかと落とし        左右とも「かかとの圧力が抜けてつま先に荷重」→「かかとが速く再荷重 + 衝撃」が heelPairMs 以内にそろうと
 *                      'pairedLanding' を出す。共通の restartGate（もう一度）は、その左右を圧力の記録で確かめる
 *
 * INSOLE で SuperMotion が出す値
 *   feet[i].euler.pitch  地面: 足の中の圧力中心（前後）を CORE と同じ向きの角度に直した値（+ = つま先側。0.2 足長 = 25°）
 *                        空中: IMU の足の傾き（立ったときからの差）
 *   feet[i].euler.yaw    IMU のヨー（鉛直軸まわり。どの FW でも同じ軸）
 *   feet[i].pressure     { live, values[N]×6, total, u（立った荷重に対する比）, contact, cop, heelShare, revision }
 *   feet[i].airborne     両足ジャンプで宙にいる（両足の荷重が takeoffPairMs 以内に抜けた）。INSOLE 2 足の圧力が届いていない
 *                        ときは null（そのときは CORE と同じ加速度の検出に戻る）
 *   lean()               forward = 両足の荷重で重み付けした圧力中心（前後）、side = 右足の荷重の比（ゼロ点から ±0.2 で ±1）
 *                        両足とも宙にあるときは CORE と同じ式（IMU の足の傾き）に戻る（空中のグラブ）
 *
 * キャリブレーション: SuperMotion.calibrate()（静止して立っている間）で、圧力中心・左右の荷重の比・立った荷重・
 * IMU の傾きのゼロ点をまとめて取る。呼ぶ前は、荷重の基準を自動で追う（最大値をゆっくり忘れる）。
 *
 * しきい値は SuperMotion.insole.th（どれも机上の値。実機で要調整）。確認用: SuperMotion.insole.debug(true) で
 * 接地・離地・かかと落としの判定をコンソールに出す。
 * 圧力を配信しないモード（mode 1）や INSOLE が 1 足だけのときは、CORE と同じ加速度・オイラー角の検出に切り替わる。
 */
(function (root) {
  'use strict';

  const SM = root.SuperMotion;
  if (!SM || !SM._sensor || typeof SM._sensor.setHeelDropSource !== 'function') {
    console.warn('[SuperMotion.insole] super-motion.js（INSOLE の入口があるもの）を先に読み込んでください。');
    return;
  }
  const S = SM._sensor;
  const DEG = Math.PI / 180;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  // ---- 実機で調整するしきい値 ----------------------------------------------------
  const th = {
    // 荷重（converted_press [N] の 6ch 合計）。u = 荷重 ÷ 立ったときの荷重
    onFrac: 0.30,          // u がこれを超えたら接地
    offFrac: 0.12,         // u がこれを下回ったら離地（足が浮いた）
    minRefN: 15,           // 立ったときの荷重の下限 [N]（これより小さい基準は使わない）
    refDecaySec: 20,       // キャリブレーション前: 荷重の基準（最大値）を忘れる時定数
    floorRiseFrac: 0.02,   // 浮いた足の残り荷重（中敷きの締め付けなど）を追う速さ [基準 / 秒]。上限は基準の 25 %
    loadSmooth: 0.5,       // 荷重の平滑化（1 = なし）
    liveMs: 400,           // これより長く圧力が届かなければ、圧力なし（IMU だけ）として扱う
    // 前後の傾き（圧力中心）
    copFullY: 0.2,         // 圧力中心がゼロ点からこれだけ動いたら（足長 ≒ 1）傾き 25°（lean 1.0）
    pitchFullDeg: 25,
    copSmooth: 0.35,
    // 前足／後ろ足の体重（右足の荷重の比）
    shareFull: 0.2,        // ゼロ点からこれだけ動いたら side ±1
    // ジャンプ（離地 → 着地）
    takeoffPairMs: 150,    // feet[i].airborne: 両足が離れた時刻の差がこれ以内ならジャンプ（走る・足踏みは片足ずつ離れる）
    flightMinMs: 60,       // この時間以上浮いてから着地した足だけを、hop（着地）の候補にする。左右の組は SuperMotion.th.hopPairMs
    // プッシュ（片足を上げて下ろす）
    stompMinLiftMs: 60,
    stompMaxLiftMs: 1500,
    // かかと落とし（再開のしぐさ）
    toesHeelShare: 0.08,   // かかとの荷重の割合がこれ未満 = かかとが上がっている（つま先立ち）
    toesLoadFrac: 0.3,     // つま先立ちのときの足の荷重（u）の下限（前足に体重が乗っている）
    toesMinMs: 80,         // つま先立ちがこれ以上続いてから
    toesMaxMs: 5000,
    toesAfterLandMs: 250,  // 着地からこれ以上たってからのつま先立ちだけ（ジャンプの着地をかかと落としと数えない）
    heelOnShare: 0.25,     // かかとの割合がこれを超えたら「かかとが落ちた」
    heelRiseMs: 120,       // つま先立ち → かかと接地までがこれ以内（ゆっくり戻した体重移動は数えない）
    heelDropG: 1.35,       // かかとが落ちた前後の加速度の山がこれ以上 [G]
    heelPairMs: 150,       // 両足のかかと落としがこの時間内にそろえば 1 回
    impactBeforeMs: 80,    // 衝撃（加速度の山）を探す範囲
    impactAfterMs: 60,
    // IMU（空中の足の傾き・ヨー）
    imuAxis: 'auto',       // つま先上げが出る軸: 'auto' | 'roll'（標準。X = 右）| 'pitch'（X/Y が 90° ずれた FW）
    imuSign: 'auto',       // 'auto' | 1（標準: +roll = つま先上げ）| -1
    // 時刻
    timeMode: 'auto',      // 'auto'（最初は受信時刻、INSOLE の時計が実時間で進むと確かめたらそれを使う）| 'device' | 'arrival'
  };

  // IMU の向きの自動判定（imuAxis / imuSign が 'auto' のとき）。初期値は GAME-SUPER-HURDLE/insole.js と同じ約束
  // ev / evN: 軸ごとの「かかとから着いた ↔ 軸の値の向き」の一致の数（+ なら標準の向き）
  const det = { axis: 'roll', sign: 1, ex: 0, ey: 0, lifts: 0, ev: { roll: 0, pitch: 0 }, evN: { roll: 0, pitch: 0 } };
  const axisNow = () => (th.imuAxis === 'roll' || th.imuAxis === 'pitch' ? th.imuAxis : det.axis);
  const signNow = () => (th.imuSign === 1 || th.imuSign === -1 ? th.imuSign : det.sign);
  /** INSOLE のオイラー角 → CORE と同じ向きの pitch（マイナス = つま先が上がる） */
  const corePitch = (e) => -signNow() * e[axisNow()];

  const slots = [null, null];          // { device, buf, clock }
  const zero = { shareR: null };       // 左右の荷重の比のゼロ点（キャリブレーション）
  let debug = false;
  const log = (...a) => { if (debug) console.log('[insole]', ...a); };

  function ensure(f) {
    if (f.pressure) return f;
    f.kind = 'insole';
    f.airborne = null;
    f.pressure = {
      live: false, arrivedAt: -1e9, at: 0, values: [0, 0, 0, 0, 0, 0], total: 0, totalS: 0, refAuto: 0, floor: 0, ref: 0, u: 0,
      contact: false, liftAt: 0, landAt: -1e9, liftSolo: false, liftAtSM: -1e9, jumped: false, off: 0,
      cop: { x: 0, y: 0 }, copY: 0, copValid: false, heelShare: 0, revision: null,
      zeroRef: 0, toesSince: 0, heelLowAt: 0, heelPending: null, drop: null, gx: 0, gy: 0, airRel: null, _hist: [],
    };
    // zeroRaw: キャリブレーションで取った INSOLE のオイラー角（roll / pitch）、zeroRawAuto: その前の自動追従
    f.imu = { euler: null, at: -1e9, zeroRaw: null, zeroRawAuto: null, yawInt: 0, zSign: 1, accZ: 1, lastTs: null, accHist: [] };
    return f;
  }

  const isConn = (d) => !!(d && typeof d.isConnected === 'function' && d.isConnected());
  function sideOf(d) {
    const info = d && d.profile && d.profile.device_information;
    if (!info || typeof info.mount_position !== 'number') return null;
    return (info.mount_position & 1) === 1 ? 'right' : 'left';
  }
  /** スロット → 足（0 = 左 / 1 = 右）。INSOLE の左右（mount_position）が分かればそれに従う。2 足とも同じ側ならスロット順 */
  function footIndexFor(slot) {
    const me = slots[slot], other = slots[1 - slot];
    const side = me ? sideOf(me.device) : null;
    const oside = other && isConn(other.device) ? sideOf(other.device) : null;
    if (side && side !== oside) return side === 'right' ? 1 : 0;
    return slot;
  }
  const footOf = (slot) => ensure(SM.feet[footIndexFor(slot)]);
  function layoutFor(device, footId) {
    const U = root.OrpheCoreInsoleJS && root.OrpheCoreInsoleJS.OrpheInsoleUtils;
    if (!U) return null;
    const base = (device && device.profile && device.profile.sensor_layout) || U.sensorLayoutFor('INSL1.0');
    return U.mirrorForSide(base, footId === 0 ? 'left' : 'right');
  }

  /** 圧力が届いている（受信時刻で判定） */
  const pressureLive = (f, now = performance.now()) => !!(f && f.pressure && f.pressure.live && now - f.pressure.arrivedAt < th.liveMs);
  /** INSOLE 2 足の圧力がそろって届いている = 圧力で判定するモード */
  const pressureMode = (now = performance.now()) => SM.feet.every((f) => pressureLive(f, now));
  function accPeak(f, t0, t1) {
    let g = 0;
    for (const s of f.imu.accHist) if (s.t >= t0 && s.t <= t1) g = Math.max(g, s.g);
    return g;
  }
  const otherFoot = (f) => SM.feet[1 - f.id];

  // ---- 時刻（1 サンプルごと） ---------------------------------------------------------
  // INSOLE の通知は 20 ms ごとに 2 点（mode 4）か 4 点（mode 1 / 3）。同じ通知の点は同じ timestamp なので、
  // packet_number × 周期で 1 点ずつずらす。timeMode 'auto' では、つないだ直後は受信時刻から作り、INSOLE の時計が
  // 実時間どおりに進むと確かめられたら（1 秒ごとに比べる）INSOLE の時計に切り替える。進み方がおかしくなったら受信時刻に戻す。
  // 切り替えても時刻が飛ばないよう、直前の時刻から続ける（共通層の時計合わせ・途絶の判定を乱さない）。
  function stamp(slot, v) {
    const c = slots[slot].clock;
    const arrive = performance.now();
    const pn = Number.isFinite(v.packet_number) ? v.packet_number : 0;
    c.n = Math.max(c.n, pn + 1);
    const period = 20 / c.n;
    const devTs = Number.isFinite(v.timestamp) ? v.timestamp + pn * period : null;
    if (th.timeMode === 'auto' && devTs != null && pn === 0) {
      if (!c.win) c.win = { arrive, ts: devTs };
      else if (arrive - c.win.arrive >= 1000) {
        const ratio = (devTs - c.win.ts) / (arrive - c.win.arrive);
        if (c.mode === 'arrival' && ratio > 0.8 && ratio < 1.25) c.mode = 'device';
        else if (c.mode === 'device' && !(ratio > 0.5 && ratio < 2)) c.mode = 'arrival';
        if (c.mode === 'arrival' && !c.warned && !(ratio > 0.8 && ratio < 1.25)) {
          c.warned = true;
          console.info(`[SuperMotion.insole] INSOLE ${slot + 1} の時計の進みが実時間と合わない（×${ratio.toFixed(2)}）ので、受信時刻を使います。`);
        }
        c.win = { arrive, ts: devTs };
      }
    }
    const mode = devTs == null || th.timeMode === 'arrival' ? 'arrival' : th.timeMode === 'device' ? 'device' : c.mode;
    const raw = mode === 'device' ? devTs : arrive - (c.n - 1 - pn) * period;
    if (mode !== c.used) { c.shift = c.last != null ? c.last + period - raw : 0; c.used = mode; }
    c.last = raw + c.shift;
    return c.last;
  }

  // ---- IMU --------------------------------------------------------------------------
  const imuFresh = (f, ts) => !!f.imu.euler && ts - f.imu.at < 200;
  const imuZeroRaw = (f) => f.imu.zeroRaw || f.imu.zeroRawAuto;
  function yawOf(f, ts) {
    const im = f.imu;
    if (imuFresh(f, ts)) return im.euler.yaw * im.zSign;
    return im.yawInt;
  }

  // ---- 1 サンプルの処理 ---------------------------------------------------------------
  function processSample(slot) {
    const sl = slots[slot], s = sl.buf;
    sl.buf = {};
    if (!s.acc || !s.gyro) return;
    const f = footOf(slot), im = f.imu;
    const ts = stamp(slot, s.acc);
    if (s.euler) { im.euler = { roll: s.euler.roll, pitch: s.euler.pitch, yaw: s.euler.yaw }; im.at = ts; }
    const a = s.acc, g = s.gyro;
    const gMag = Math.hypot(a.x, a.y, a.z), gyroMag = Math.hypot(g.x, g.y, g.z);
    im.accHist.push({ t: ts, g: gMag });
    while (im.accHist.length && ts - im.accHist[0].t > 400) im.accHist.shift();

    const P = f.pressure;
    const ev = s.press ? pressureStep(f, sl.device, s.press, ts, gyroMag) : null;
    // 静止して接地しているときの acc.z で、インソールの Z が上向きか（-1 ならヨーと gyro.z の向きを反転）
    if (P.contact && gyroMag < 25 && gMag > 0.85 && gMag < 1.15) {
      im.accZ += (a.z - im.accZ) * 0.02;
      im.zSign = im.accZ < -0.5 ? -1 : 1;
    }
    // ヨー: クォータニオンがない（mode 3）ときは gyro.z を実測の間隔で積分
    const gz = g.z * im.zSign;
    if (im.lastTs != null && !imuFresh(f, ts)) im.yawInt += gz * DEG * clamp((ts - im.lastTs) / 1000, 0, 0.05);
    im.lastTs = ts;
    if (P.liftSolo && !P.contact) { P.gx += g.x * g.x; P.gy += g.y * g.y; }   // つま先上げの軸の自動判定（振り出した足の回転）

    const byPressure = !!ev && pressureMode();
    S.onAcc(f, { x: a.x, y: a.y, z: a.z, timestamp: ts }, byPressure ? ev.ext : undefined);
    if (f._skip) { if (P.heelPending) P.heelPending = null; return; }   // 古い点・メモを開いている間: 共通層と同じく捨てる
    const t = f.sampleAt;
    P.off = t - ts;                                    // INSOLE の時計 → SuperMotion の時刻（両足をそろえる）

    if (ev) {
      if (ev.lift) P.liftAtSM = t;
      for (const x of SM.feet) x.airborne = byPressure ? jumpLow(x) : null;
      resolveHeelDrop(f, ts, byPressure);
    } else f.airborne = null;

    S.onGyro(f, { x: g.x, y: g.y, z: gz });
    S.onEuler(f, { pitch: pitchFor(f, ts), roll: 0, yaw: yawOf(f, ts) });
  }

  /** SuperMotion に渡す pitch。地面では圧力中心、宙では IMU の傾き（立ったときからの差）を、キャリブレーションと同じ物差しで */
  function pitchFor(f, ts) {
    const P = f.pressure;
    if (!pressureLive(f)) return imuFresh(f, ts) ? corePitch(f.imu.euler) : f.rawEuler.pitch;   // mode 1: CORE と同じ使い方
    if (P.contact) return clamp(P.copY / th.copFullY, -1.5, 1.5) * th.pitchFullDeg * DEG;
    const z = imuZeroRaw(f);
    if (!imuFresh(f, ts) || !z) return f.rawEuler.pitch;
    return f.zero.pitch + (corePitch(f.imu.euler) - corePitch(z));
  }

  // ---- 圧力 -------------------------------------------------------------------------
  function pressureStep(f, device, values, ts, gyroMag) {
    const P = f.pressure;
    const dt = P.live && P.at ? clamp((ts - P.at) / 1000, 0, 0.2) : 0;
    const v = [0, 0, 0, 0, 0, 0].map((_, i) => Math.max(0, Number(values && values[i]) || 0));
    const total = v.reduce((x, y) => x + y, 0);
    P.values = v; P.total = total; P.live = true; P.at = ts; P.arrivedAt = performance.now();
    P.revision = (device && device.profile && device.profile.hardware_revision) || 'INSL1.0';
    P.totalS = P.totalS ? P.totalS + (total - P.totalS) * th.loadSmooth : total;
    // 立ったときの荷重の基準: キャリブレーションの値、なければ最大値をゆっくり忘れる追従
    P.refAuto = Math.max(P.totalS, P.refAuto * Math.exp(-dt / th.refDecaySec));
    const ref = Math.max(th.minRefN, P.zeroRef ? Math.max(P.zeroRef, 0.35 * P.refAuto) : P.refAuto);
    P.ref = ref;
    // 浮いた足の残り荷重（中敷きの締め付けなど）: 最小値をゆっくり上げて追う。上限は基準の 25 %
    P.floor = Math.min(P.totalS, (P.floor || 0) + ref * th.floorRiseFrac * dt, ref * 0.25);
    P.u = Math.max(0, P.totalS - P.floor) / Math.max(th.minRefN * 0.5, ref - P.floor);
    P.heelShare = total > 0 ? v[5] / total : 0;

    // 接地 / 離地（ヒステリシス）
    const ext = { low: false, hop: false, stomp: false, g: 0 };
    const out = { ext, lift: false };
    if (P.contact && P.u < th.offFrac) {
      P.contact = false; P.liftAt = ts; P.liftAtSM = ts + P.off; P.jumped = false; out.lift = true; onLift(f);
      log(`foot ${f.id} lift  u=${P.u.toFixed(2)} solo=${P.liftSolo}`);
    } else if (!P.contact && P.u > th.onFrac) {
      P.contact = true;
      if (P.liftAt) {                                 // 最初の接地は数えない
        const liftMs = ts - P.liftAt;
        learnImu(f, liftMs);
        ext.g = accPeak(f, ts - th.impactBeforeMs, ts);
        // 両足ジャンプの着地（左右とも浮いていた）: 共通層が左右の組（hopPairMs）を見て hop both: true にする
        ext.hop = P.jumped && liftMs >= th.flightMinMs;
        // 片足を上げて（もう片足は接地）下ろした: プッシュの足踏み
        ext.stomp = P.liftSolo && liftMs >= th.stompMinLiftMs && liftMs <= th.stompMaxLiftMs;
        log(`foot ${f.id} land  ${Math.round(liftMs)} ms solo=${P.liftSolo} g=${ext.g.toFixed(2)}${ext.hop ? ' hop' : ''}${ext.stomp ? ' stomp' : ''}`);
      }
      P.landAt = ts;
    }
    // 共通層の「低 G 区間」の代わり: 両足ジャンプで宙にいる間だけ（片足を上げた・走って片足ずつ離れたときは低 G にしない）
    ext.low = jumpLow(f);
    if (ext.low) { P.jumped = true; otherFoot(f).pressure.jumped = true; }

    // 圧力中心（足の中の前後）
    const U = root.OrpheCoreInsoleJS && root.OrpheCoreInsoleJS.OrpheInsoleUtils;
    if (U && P.contact) {
      const minLoad = Math.max(1, ref * 0.08);
      const cop = U.computeCoP(v, layoutFor(device, f.id), { minLoad });
      if (cop.load >= minLoad && Number.isFinite(cop.y)) {
        P.cop = { x: cop.x, y: cop.y };
        P.copY = P.copValid ? P.copY + (cop.y - P.copY) * th.copSmooth : cop.y;
        P.copValid = true;
      }
    }
    const im = f.imu;
    if (!P.contact && imuFresh(f, ts)) {
      const z = imuZeroRaw(f);
      P.airRel = z ? { roll: im.euler.roll - z.roll, pitch: im.euler.pitch - z.pitch } : null;   // 着地の向きの手がかり（自動判定）
    }
    // 静止して接地しているあいだの IMU の傾き（キャリブレーション前のゼロ点）
    if (P.contact && P.u > 0.5 && gyroMag < 25 && imuFresh(f, ts)) {
      const e = im.euler, za = im.zeroRawAuto || { roll: e.roll, pitch: e.pitch };
      im.zeroRawAuto = { roll: za.roll + (e.roll - za.roll) * 0.02, pitch: za.pitch + (e.pitch - za.pitch) * 0.02 };
    }
    P._hist.push({ arrive: P.arrivedAt, total: P.totalS, contact: P.contact, imu: imuFresh(f, ts) ? { roll: im.euler.roll, pitch: im.euler.pitch } : null });
    while (P._hist.length && P.arrivedAt - P._hist[0].arrive > 800) P._hist.shift();

    updateHeel(f, ts);
    return out;
  }

  function onLift(f) {
    const P = f.pressure, o = otherFoot(f);
    const oLive = pressureLive(o);
    P.liftSolo = !oLive || o.pressure.contact;     // もう片足が接地していれば片足上げ（プッシュ）
    P.gx = 0; P.gy = 0;
    if (oLive && !o.pressure.contact) { P.liftSolo = false; o.pressure.liftSolo = false; }   // 両足とも浮いた = ジャンプ
    P.toesSince = 0;
  }

  /** 着地の向き（かかとから / つま先から）と、振り出した足の回転から、IMU のつま先上げの軸と符号を学ぶ */
  function learnImu(f, liftMs) {
    const P = f.pressure;
    if (P.liftSolo && liftMs >= th.stompMinLiftMs && liftMs <= th.stompMaxLiftMs && P.gx + P.gy > 0) {
      det.ex += P.gx; det.ey += P.gy; det.lifts++;
      if (det.lifts >= 3) {
        const axis = det.ey > det.ex * 1.5 ? 'pitch' : det.ex > det.ey * 1.5 ? 'roll' : det.axis;
        if (axis !== det.axis) { det.axis = axis; updateSign(); }
      }
    }
    const rel = P.airRel;
    P.airRel = null;
    if (!rel) return;
    const heelFirst = P.heelShare > 0.55, toeFirst = P.heelShare < 0.15;
    if (!heelFirst && !toeFirst) return;
    // かかとから着く = つま先が上がっていた = CORE の pitch がマイナス = sign × (軸の値) がプラス。両方の軸で数えておく
    for (const k of ['roll', 'pitch']) {
      if (Math.abs(rel[k]) < 5 * DEG) continue;
      det.ev[k] += (heelFirst ? 1 : -1) * Math.sign(rel[k]); det.evN[k]++;
    }
    updateSign();
  }
  function updateSign() {
    const ev = det.ev[det.axis], n = det.evN[det.axis];
    if (n >= 4 && Math.abs(ev) >= n * 0.6) det.sign = ev > 0 ? 1 : -1;
  }

  /**
   * 両足ジャンプで宙にいる: 両足とも浮いていて、浮いた時刻の差が takeoffPairMs 以内（時刻は SuperMotion の時刻にそろえて比べる）。
   * 走る・足踏みは片足ずつ離れるので数えない。feet[i].airborne と、共通層に渡す低 G（ext.low）の両方に使う
   */
  function jumpLow(f) {
    const P = f.pressure, o = otherFoot(f), Q = o.pressure;
    if (!P || !Q || P.contact || Q.contact || !pressureLive(o)) return false;
    return Math.abs(P.liftAtSM - Q.liftAtSM) <= th.takeoffPairMs;
  }

  // ---- かかと落とし（つま先立ち → かかとが速く落ちて衝撃） --------------------------
  // 時刻は足ごとの INSOLE の時計（ts）。左右の組み合わせだけ SuperMotion の時刻に直してから比べる。
  function updateHeel(f, ts) {
    const P = f.pressure;
    if (!P.contact) { P.toesSince = 0; return; }
    if (P.heelShare < th.toesHeelShare && P.u > th.toesLoadFrac) {
      if (!P.toesSince) P.toesSince = ts;
      P.heelLowAt = ts;
      return;
    }
    if (!P.toesSince) return;
    if (P.heelShare > th.heelOnShare) {
      const onToes = P.heelLowAt - P.toesSince, rise = ts - P.heelLowAt;
      const settled = P.toesSince - P.landAt >= th.toesAfterLandMs;
      if (onToes >= th.toesMinMs && onToes <= th.toesMaxMs && rise <= th.heelRiseMs && settled) P.heelPending = { ts, toesSince: P.toesSince };
      else log(`foot ${f.id} heel back, not a drop (on toes ${Math.round(onToes)} ms, rise ${Math.round(rise)} ms, after landing ${Math.round(P.toesSince - P.landAt)} ms)`);
      P.toesSince = 0;
    } else if (ts - P.heelLowAt > th.heelRiseMs) P.toesSince = 0;     // ゆっくり戻した（体重移動）
  }
  function resolveHeelDrop(f, ts, byPressure) {
    const P = f.pressure, pend = P.heelPending;
    if (!pend || ts - pend.ts < th.impactAfterMs) return;
    P.heelPending = null;
    const g = accPeak(f, pend.ts - th.impactBeforeMs, pend.ts + th.impactAfterMs);
    if (g < th.heelDropG) {
      log(`foot ${f.id} heel drop rejected: impact ${g.toFixed(2)} G < ${th.heelDropG}`);
      S.emit('heelDropRejected', { foot: f.id, g, via: 'pressure' });
      return;
    }
    // SuperMotion の時刻に直して記録（restartGate がこの記録で左右を確かめる）
    P.drop = { t: pend.ts + P.off, toesSince: pend.toesSince + P.off, g, used: false };
    log(`foot ${f.id} heel drop ${g.toFixed(2)} G`);
    S.emit('heelDrop', { foot: f.id, g, via: 'pressure' });
    if (!byPressure) return;
    const o = otherFoot(f), od = o.pressure && o.pressure.drop;
    if (od && !od.used && Math.abs(od.t - P.drop.t) <= th.heelPairMs) {
      od.used = P.drop.used = true;
      log('both heels dropped → pairedLanding');
      S.emit('pairedLanding', { foot: f.id, t: P.drop.t, otherT: od.t, via: 'pressure', heelDrop: true });
    }
  }
  // restartGate が左右の足を確かめる入口。圧力で判定しているときだけ答え、それ以外は CORE の判定（undefined）
  S.setHeelDropSource((f, t, since) => {
    if (!f.pressure || !pressureMode()) return undefined;
    const d = f.pressure.drop;
    if (!d || Math.abs(d.t - t) > 0.5 || d.toesSince < since) return null;   // ジャンプの着地など、かかと落としでない組
    return { returned: true, shallow: false };
  });

  // 共通層が足の状態を捨てたとき（途絶・切断・改善メモ）は、途中のかかと落としとジャンプも捨てる
  SM.on('sensorReset', (e) => {
    const f = SM.feet[e.foot];
    if (f && f.pressure) { f.pressure.heelPending = null; f.pressure.drop = null; f.pressure.toesSince = 0; }
  });

  // ---- lean()（INSOLE のとき） -------------------------------------------------------
  S.setLeanSource((active) => {
    const live = active.filter((f) => pressureLive(f));
    if (!live.length) return null;                                    // CORE（または圧力なし）: いつもの式
    if (live.every((f) => !f.pressure.contact)) return null;          // 両足とも宙: IMU の足の傾き（CORE と同じ式）
    let w = 0, fw = 0;
    for (const f of live) { const k = f.pressure.contact ? f.pressure.totalS : 0; w += k; fw += k * f.euler.pitch; }
    const forward = w > 0 ? fw / w / (th.pitchFullDeg * DEG) : 0;
    let side = 0;
    if (live.length === 2) {
      const [a, b] = SM.feet;
      const tot = a.pressure.totalS + b.pressure.totalS;
      if (tot > 0) side = (b.pressure.totalS / tot - (zero.shareR == null ? 0.5 : zero.shareR)) / th.shareFull;
    }
    return { forward: clamp(forward, -1, 1), side: clamp(side, -1, 1) };
  });

  // ---- キャリブレーション（SuperMotion.calibrate() のあと） ---------------------------
  SM.on('calibrated', () => {
    const now = performance.now();
    const recent = (f) => (f.pressure ? f.pressure._hist.filter((s) => now - s.arrive < 500) : []);
    for (const f of SM.feet) {
      if (!pressureLive(f, now)) continue;
      const h = recent(f);
      if (!h.length) continue;
      const tot = h.reduce((a, s) => a + s.total, 0) / h.length;
      if (tot >= th.minRefN && f.pressure.contact) f.pressure.zeroRef = tot;
      const hi = h.filter((s) => s.imu);
      if (hi.length) f.imu.zeroRaw = { roll: hi.reduce((a, s) => a + s.imu.roll, 0) / hi.length, pitch: hi.reduce((a, s) => a + s.imu.pitch, 0) / hi.length };
    }
    const [a, b] = SM.feet;
    if (pressureLive(a, now) && pressureLive(b, now)) {
      const ha = recent(a), hb = recent(b);
      const ta = ha.reduce((s, x) => s + x.total, 0) / Math.max(1, ha.length), tb = hb.reduce((s, x) => s + x.total, 0) / Math.max(1, hb.length);
      if (ta + tb > th.minRefN) zero.shareR = clamp(tb / (ta + tb), 0.2, 0.8);
    }
    log('calibrated', SM.feet.map((f) => (f.pressure ? { ref: Math.round(f.pressure.zeroRef), copY: +f.pressure.copY.toFixed(3) } : null)), 'shareR', zero.shareR);
  });

  // ---- デバイスにつなぐ -----------------------------------------------------------------
  /** INSOLE（toolkit の insoles[i] かシミュレータ）を、スロット slot（0 = 01 / 1 = 02）としてつなぐ */
  function bind(device, slot) {
    const sl = slots[slot] = { device, buf: {}, clock: { mode: 'arrival', used: null, shift: 0, last: null, n: 1, win: null, warned: false } };
    // 1 サンプルの配送順: (quat → euler) → acc → gyro → converted_acc → converted_gyro → (press → converted_press)
    // mode 4 / 3 は converted_press で、mode 1（圧力なし・euler が最後）は euler で 1 サンプルを確定する
    device.on('euler', (e) => {
      if (sl.buf.acc && sl.buf.gyro && !pressureLive(footOf(slot))) { sl.buf.euler = e; processSample(slot); return; }
      sl.buf.euler = e;
    });
    device.on('converted_acc', (a) => {
      if (sl.buf.acc) processSample(slot);           // 前のサンプルが確定しないまま次が来た（念のため）
      sl.buf.acc = a;
    });
    device.on('converted_gyro', (g) => { sl.buf.gyro = g; });
    device.on('converted_press', (p) => { sl.buf.press = p && p.values; processSample(slot); });
    if (device.onEvent) {
      device.onEvent('onDisconnect', () => {
        const f = footOf(slot);
        sl.buf = {};
        f.airborne = null;
        if (f.pressure) { f.pressure.live = false; f.pressure.contact = false; f.pressure.liftAt = 0; }
        S.resetFoot(f);                                // 共通層と同じく、途中の動作と時計を捨てる（CORE の切断と同じ）
      });
    }
  }

  /**
   * buildInsoleToolkit で 2 足分の接続 UI を作り、つなぐ（SuperMotion.connect({ device: 'insole' }) から呼ばれる）。
   *   simulator: true / { preset, firmware, frames } で、実機なしの擬似 INSOLE（SDK の createInsoleSimulator）
   */
  function connect(opts = {}) {
    const titles = opts.titles || ['01', '02'];
    const ph = (opts.placeholders || []).map((p) => (typeof p === 'string' ? document.querySelector(p) : p));
    if (typeof root.buildInsoleToolkit !== 'function' || !Array.isArray(root.insoles)) {
      console.warn('[SuperMotion.insole] InsoleToolkit が読み込まれていません。キーボードで遊べます。');
      return false;
    }
    const sim = opts.simulator ? (opts.simulator === true ? { preset: 'stand' } : opts.simulator) : null;
    for (let i = 0; i < 2; i++) {
      if (!ph[i]) continue;
      // mode 4（クォータニオン + 加速度 + 角速度 + 圧力、100 Hz）。FIFO・歩容は使わないので設定画面から外す
      root.buildInsoleToolkit(ph[i], titles[i], i, { streamingMode: 4, autoReconnect: true, fifo: false, gait: false, ...(sim ? { simulator: sim } : {}) });
    }
    if (!sim && typeof root.guardCoreToolkitBluetooth === 'function') {
      root.guardCoreToolkitBluetooth({
        coreIds: [0, 1], messageElement: opts.messageElement || undefined,
        message: 'Web Bluetooth is disabled in this browser. Open this page in Chrome to connect ORPHE INSOLE.',
        disabledTitle: 'Open this page in Chrome to connect ORPHE INSOLE.',
      });
    }
    for (let i = 0; i < 2; i++) if (root.insoles[i]) bind(root.insoles[i], i);   // シミュレータは insoles[i] を差し替えるので、作ったあとに読む
    return true;
  }

  // ---- CORE / INSOLE の選択（ページ単位。toolkit の要素 ID が同じなので、切り替えはページの読み直し） ----
  const KINDS = ['core', 'insole'];
  /** 'core' | 'insole'。?device=insole / ?device=core が優先、次に保存値（storageKey）、既定は CORE */
  function choice(storageKey) {
    const q = new URLSearchParams(root.location.search).get('device');
    if (KINDS.includes(q)) return q;
    try { const v = root.localStorage.getItem(storageKey); if (KINDS.includes(v)) return v; } catch { /* storage unavailable */ }
    return 'core';
  }
  /** ?insoleSim=1（INSL1.0）/ ?insoleSim=11（INSL1.1）で、実機なしの擬似 INSOLE（立って少し揺れる）を使う */
  function simulatorFromQuery() {
    const q = new URLSearchParams(root.location.search).get('insoleSim');
    if (!q || q === '0') return null;
    return q === '11' ? { preset: 'stand', firmware: 'O-L4R5-35xx-BC-INSL-1-0001-20261005-01' } : { preset: 'stand' };
  }
  /**
   * container の中の button[data-device="core" | "insole"] を CORE / INSOLE の切り替えにする。
   * 押すと保存してページを読み直す（つないでいる途中なら確認する）。
   */
  function bindSwitch(container, { storageKey, current, connected = () => false } = {}) {
    const el = typeof container === 'string' ? document.querySelector(container) : container;
    if (!el) return;
    for (const b of el.querySelectorAll('button[data-device]')) {
      const on = b.dataset.device === current;
      b.classList.toggle('on', on); b.setAttribute('aria-checked', on ? 'true' : 'false');
      b.addEventListener('click', () => {
        const next = b.dataset.device;
        if (!KINDS.includes(next) || next === current) return;
        if (connected() && !root.confirm('接続中のデバイスを切断して切り替えます。よろしいですか？ / Disconnect and switch?')) return;
        try { root.localStorage.setItem(storageKey, next); } catch { /* storage unavailable */ }
        const url = new URL(root.location.href);
        url.searchParams.delete('device');
        root.location.replace(url.toString());
      });
    }
  }

  /** 実機の確認用: 両足の圧力・接地・判定の状態をまとめて返す（コンソールで SuperMotion.insole.state() ） */
  function state() {
    const modeOf = (id) => { const i = [0, 1].find((k) => slots[k] && footIndexFor(k) === id); return i == null ? null : slots[i].clock.mode; };
    return SM.feet.map((f) => {
      const P = f.pressure;
      if (!P) return { foot: f.id, kind: f.kind || 'core', connected: f.connected };
      return {
        foot: f.id, side: f.id === 0 ? 'L' : 'R', live: pressureLive(f), revision: P.revision,
        N: P.values.map((x) => Math.round(x)), total: Math.round(P.total), ref: Math.round(P.ref), u: +P.u.toFixed(2),
        contact: P.contact, heelShare: +P.heelShare.toFixed(2), copY: +P.copY.toFixed(3), pitchDeg: +(f.euler.pitch / DEG).toFixed(1),
        airborne: f.airborne, zSign: f.imu.zSign, timeMode: th.timeMode === 'auto' ? modeOf(f.id) : th.timeMode,
      };
    });
  }

  SM.insole = {
    th, bind, connect, choice, bindSwitch, simulatorFromQuery, state,
    /** true でコンソールに接地・離地・かかと落としの判定を出す */
    debug(on = true) { debug = !!on; return debug; },
    /** 調整・確認用: IMU の向きの自動判定の状態 */
    get imu() { return { axis: axisNow(), sign: signNow(), auto: JSON.parse(JSON.stringify(det)) }; },
    get zeroShareR() { return zero.shareR; },
    get flying() { return SM.feet.every((f) => f.airborne === true); },
    get pressureMode() { return pressureMode(); },
  };
})(typeof window !== 'undefined' ? window : globalThis);
