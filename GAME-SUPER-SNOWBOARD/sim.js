// sim.js — ライダーの動きとルール（カービング・ゲート・キッカー・トリック・得点）。
//
// THREE にも DOM にも依存しない。入力は step(dt, { steer, tuck }) と hop() / spin(dir) だけで、
// 結果はイベント（emit）で外に出す。main.js は SuperMotion（センサー／キーボード／デモ AI）から来た
// 入力をここに流し、イベントを音・画面演出に変える。
import { PISTE_HALF, SOFT_EDGE, WALL, G_AIR, clamp, lerp, smoothstep } from './course.js';

const DEG = Math.PI / 180;

/** 調整用の定数。実機で遊びながら変える値はここに集めてある。 */
export const TUNE = {
  PSI_MAX: 40 * DEG,     // エッジを最大に立てたときの進行方向（フォールラインからの角度）
  EDGE_RATE: 11,         // エッジ入力に板の傾きが追いつく速さ [1/s]
  PSI_RATE: 4.6,         // 板の傾きに進行方向が追いつく速さ [1/s]（小さいほど「ため」のあるカービング）
  G_SLOPE: 11.6,         // 斜面方向の重力 [m/s^2]
  CD: 0.0062, CR: 0.25,  // 空気抵抗（v^2）と滑走抵抗
  TUCK_CD: 0.6,          // クラウチング（前足荷重）で空気抵抗がこの倍率になる
  BRAKE: 7.5,            // 後ろ足荷重のブレーキ [m/s^2]
  SCRUB: 0.030,          // エッジを立てるほど少し減速する
  V_MIN: 3.5, V_MAX: 33,
  GATE_BOOST: 1.1, GATE_BOOST_PERFECT: 2.0,
  GATE_PERFECT: 1.2,     // ゲート中心からこの距離 [m] 以内なら PERFECT
  POP_BUFFER: 0.75,      // リップのこの秒数前からのホップを「踏み切り」として預かる
  POP_PERFECT: 0.22, POP_GOOD: 0.48,
  POP_VY: { perfect: 5.2, good: 3.8, early: 2.5, late: 2.5, none: 0, ollie: 0 },
  POP_MULT: { perfect: 1.3, good: 1.15, early: 1.0, late: 1.0, none: 1.0, ollie: 1.0 },
  COYOTE: 0.14,          // リップを出た直後のホップも遅めの踏み切りとして拾う [s]
  OLLIE_VY: 5.0,
  OLLIE_MULT: 0.6,       // キッカー以外（オーリー）のトリック得点倍率
  SPIN_RATE: 620,        // 空中の回転の速さ [deg/s]
  SPIN_QUEUE: 0.45,      // リップのこの秒数前からのスピンは踏み切りと同時に回り始める
  SPIN_MAX: 1260,
  LAND_CLEAN: 38, LAND_SKETCHY: 70,   // 着地時、板の向きが 180° の倍数から何度ずれてよいか
  GRAB_TH: 0.55,         // 空中でこの強さ以上エッジ側に踏むとグラブ
  SPIN_PTS: [0, 200, 500, 900, 1400, 2000, 2700, 3500],
  GATE_PTS: 200, GATE_PERFECT_PTS: 100,
  FLOW_MAX: 10, FLOW_STEP: 0.1,       // FLOW 1 つで得点 +10%（最大 +100%）
  CRASH_TIME: 1.3,
};

export function createSim(course, emit = () => {}) {
  const T = TUNE;
  const st = {};

  function reset() {
    Object.assign(st, {
      phase: 'ready',           // ready | run | finished
      time: 0, x: course.cx(0), s: 0, y: course.height(course.cx(0), 0), vy: 0,
      v: 0, psi: 0, edge: 0, tuck: 0,
      air: null,                // { t, kicker, pop, maxH, grab, grabT, grabbing, startRot }
      airH: 0,                  // 雪面からの高さ
      rot: 0, rotT: 0,          // 板の回転（deg、+ = 上から見て時計回り）と目標
      switchT: 0,               // スイッチ着地から元に戻すまでの残り時間
      revert: 0,                // 雪上で 180° 戻している最中の残り角度（符号つき）
      crashT: 0,
      popArm: null, spinQueue: 0, lastHop: -9,
      gateIdx: 0, kickerIdx: 0, sectionIdx: -1,
      score: 0, flow: 0, flowMax: 0,
      gatesPassed: 0, gatesPerfect: 0, gatesMissed: 0,
      tricks: [], bestTrick: null, crashes: 0,
      maxSpeed: 0, airTotal: 0, maxAir: 0, maxH: 0,
      finishTime: 0, timeBonus: 0, finalScore: 0,
      stopT: 0,
    });
  }
  reset();

  const flowMult = () => 1 + T.FLOW_STEP * Math.min(st.flow, T.FLOW_MAX);
  function addFlow(n = 1) { st.flow = Math.min(T.FLOW_MAX, st.flow + n); st.flowMax = Math.max(st.flowMax, st.flow); }
  function breakFlow() { if (st.flow > 0) emit('flowBreak', { flow: st.flow }); st.flow = 0; }

  function nextKicker() {
    while (st.kickerIdx < course.kickers.length && course.kickers[st.kickerIdx].lip < st.s - 0.5) st.kickerIdx++;
    return course.kickers[st.kickerIdx] || null;
  }
  /** いまアプローチ中のキッカーと、リップまでの秒数。 */
  function approach() {
    const k = nextKicker();
    if (!k || st.air) return null;
    const vs = Math.max(4, st.v * Math.cos(st.psi));
    const t = (k.lip - st.s) / vs;
    if (t < 0 || Math.abs(st.x - k.x) > k.halfW + 3) return null;
    return { k, t };
  }

  function start() { if (st.phase === 'ready') { st.phase = 'run'; st.v = 2.5; emit('start', {}); } }

  // ------------------------------------------------------------ 入力イベント
  function hop() {
    if (st.phase !== 'run' || st.crashT > 0) return false;
    if (st.time - st.lastHop < 0.18) return false;
    st.lastHop = st.time;
    if (st.air) {
      // リップを出た直後なら遅めの踏み切りとして拾う
      if (st.air.kicker && st.air.pop === 'none' && st.air.t < T.COYOTE) {
        st.air.pop = 'late'; st.vy += T.POP_VY.late;
        emit('pop', { quality: 'late', kicker: st.air.kicker });
        return true;
      }
      return false;
    }
    const ap = approach();
    if (ap && ap.t < T.POP_BUFFER) {
      st.popArm = { t: st.time, tToLip: ap.t };
      emit('popArmed', { tToLip: ap.t, kicker: ap.k });
      return true;
    }
    takeoff(null, 'ollie');
    return true;
  }

  function spin(dir) {
    dir = dir >= 0 ? 1 : -1;
    if (st.phase !== 'run' || st.crashT > 0) return false;
    if (st.air) {
      const next = st.rotT + 180 * dir;
      if (Math.abs(next - st.air.startRot) > T.SPIN_MAX) return false;
      st.rotT = next;
      emit('spinQueued', { dir, target: st.rotT - st.air.startRot });
      return true;
    }
    const ap = approach();
    if (ap && ap.t < T.SPIN_QUEUE) { st.spinQueue = clamp(st.spinQueue + dir, -3, 3); emit('spinArmed', { dir }); return true; }
    if (ap && ap.t < T.POP_BUFFER + 0.6) return false; // キッカー直前のオーリーは出さない
    // 雪上でひねったら、その場でオーリー 180
    takeoff(null, 'ollie');
    st.rotT = st.rot + 180 * dir;
    emit('spinQueued', { dir, target: 180 * dir });
    return true;
  }

  // ------------------------------------------------------------ 離陸・着地
  function takeoff(k, pop) {
    const vs = st.v * Math.cos(st.psi), vx = st.v * Math.sin(st.psi);
    let vy;
    if (k) {
      vy = vs * course.slopeS(st.x, k.lip - 0.85, 0.8) + vx * course.slopeX(st.x, k.lip - 0.9);
      if (st.popArm && st.time - st.popArm.t < T.POP_BUFFER + 0.1) {
        const d = st.time - st.popArm.t;
        pop = d < T.POP_PERFECT ? 'perfect' : d < T.POP_GOOD ? 'good' : 'early';
      } else pop = 'none';
      vy += T.POP_VY[pop];
    } else if (pop === 'ollie') {
      vy = Math.max(st.vy, vs * course.slopeS(st.x, st.s)) + T.OLLIE_VY;
    } else {
      vy = st.vy; // 地形から自然に飛び出した
    }
    st.popArm = null;
    st.vy = vy;
    // 戻し途中だった回転は片づけてから飛ぶ
    st.rot = Math.round(st.rot / 180) * 180; st.revert = 0;
    st.rotT = st.rot;
    st.air = { t: 0, kicker: k, pop, maxH: 0, grab: null, grabT: 0, grabbing: false, startRot: st.rot, lastHalf: 0, natural: !k && pop !== 'ollie' };
    if (st.spinQueue) { st.rotT = st.rot + 180 * st.spinQueue; st.spinQueue = 0; }
    emit('takeoff', { kicker: k, pop, vy, speed: st.v });
    if (k && pop !== 'none') emit('pop', { quality: pop, kicker: k });
  }

  function land(yG) {
    const a = st.air;
    const vs = st.v * Math.cos(st.psi), vx = st.v * Math.sin(st.psi);
    const vyG = vs * course.slopeS(st.x, st.s, 1.0) + vx * course.slopeX(st.x, st.s, 1.0);
    const impact = Math.max(0, vyG - st.vy);
    st.y = yG; st.vy = vyG; st.air = null; st.airH = 0;
    const turned = st.rot - a.startRot;
    const nearest = Math.round(st.rot / 180) * 180;
    const off = Math.abs(st.rot - nearest);
    const half = Math.round(Math.abs(nearest - a.startRot) / 180);
    // 小さな浮き（地形のうねり）は着地として扱わない
    if (a.natural && a.t < 0.3 && half === 0) {
      st.rot = nearest; st.rotT = nearest;
      emit('touch', { impact });
      return;
    }
    st.airTotal += a.t; st.maxAir = Math.max(st.maxAir, a.t); st.maxH = Math.max(st.maxH, a.maxH);
    const dir = Math.sign(nearest - a.startRot) || Math.sign(turned) || 1;
    let result = off <= T.LAND_CLEAN ? 'clean' : off <= T.LAND_SKETCHY ? 'sketchy' : 'crash';
    if (result === 'crash') {
      st.rotT = st.rot;
      st.crashT = T.CRASH_TIME; st.crashes++;
      st.v = Math.max(5, st.v * 0.35);
      breakFlow();
      const trick = { result, deg: half * 180, dir, grab: a.grabT > 0.2 ? a.grab : null, air: a.t, height: a.maxH, points: 0, pop: a.pop, kicker: a.kicker, impact };
      emit('land', trick); emit('crash', trick);
      return;
    }
    st.rot = nearest; st.rotT = nearest;
    const grabbed = a.grabT > 0.2;
    const spinPts = T.SPIN_PTS[Math.min(half, T.SPIN_PTS.length - 1)];
    const grabPts = grabbed ? 150 + 350 * Math.min(1, a.grabT / 1.0) : 0;
    const airPts = a.t > 0.5 ? a.t * 100 : 0;
    const base = spinPts + grabPts + airPts;
    const sizeMult = a.kicker ? a.kicker.mult : T.OLLIE_MULT;
    let pts = base * T.POP_MULT[a.pop] * sizeMult * (result === 'sketchy' ? 0.5 : 1);
    const isTrick = half > 0 || grabbed || !!a.kicker;
    if (isTrick && result === 'clean') addFlow(half >= 2 ? 2 : 1);
    pts = Math.round((pts * flowMult()) / 10) * 10;
    if (!isTrick) pts = 0;
    if (result === 'sketchy') { st.v *= 0.85; }
    else if (a.kicker) st.v = Math.min(T.V_MAX, st.v + 0.8);
    st.score += pts;
    const trick = { result, deg: half * 180, dir, grab: grabbed ? a.grab : null, air: a.t, height: a.maxH, points: pts, pop: a.pop, kicker: a.kicker, impact, flow: st.flow };
    if (isTrick) {
      st.tricks.push({ deg: trick.deg, dir, grab: trick.grab, points: pts, result, air: a.t, size: a.kicker ? a.kicker.size : 'ollie' });
      if (!st.bestTrick || pts > st.bestTrick.points) st.bestTrick = st.tricks[st.tricks.length - 1];
    }
    // スイッチ（後ろ向き）で降りたら、少し滑ってから雪上で 180° 戻す
    if (Math.abs(nearest / 180) % 2 === 1) st.switchT = 0.55;
    emit('land', trick);
  }

  // ------------------------------------------------------------ 1 ステップ
  function substep(dt, input) {
    st.time += st.phase === 'run' ? dt : 0;
    let steer = clamp(input.steer || 0, -1, 1);
    let tuck = clamp(input.tuck || 0, -1, 1);
    if (st.phase === 'finished') {
      // ゴール後は自動でエッジを立てて止まる
      st.stopT += dt;
      steer = st.stopT > 0.5 ? 1 : 0; tuck = st.stopT > 0.5 ? -1 : 0;
    }
    if (st.crashT > 0) { st.crashT -= dt; steer = 0; tuck = 0; if (st.crashT <= 0) { st.rot = 0; st.rotT = 0; emit('recover', {}); } }
    st.tuck = tuck;

    const prevS = st.s;
    const c = course.cx(st.s);
    const dxc = st.x - c, ax = Math.abs(dxc);

    if (!st.air) {
      // ---- 雪上
      st.edge += (steer - st.edge) * (1 - Math.exp(-dt * T.EDGE_RATE));
      const psiT = st.edge * T.PSI_MAX * (st.phase === 'finished' ? 1.9 : 1);
      st.psi += (psiT - st.psi) * (1 - Math.exp(-dt * T.PSI_RATE));
      const tanS = -course.slopeS(st.x, st.s, 1.5);
      const sinS = tanS / Math.hypot(1, tanS);
      let a = T.G_SLOPE * sinS * Math.cos(st.psi);
      a -= T.CD * st.v * st.v * (tuck > 0 ? lerp(1, T.TUCK_CD, tuck) : 1) + T.CR;
      a -= T.SCRUB * st.edge * st.edge * st.v;
      if (tuck < 0) a -= T.BRAKE * -tuck;
      if (ax > SOFT_EDGE) a -= (ax - SOFT_EDGE) * 0.9 + 1.2;       // 深雪
      if (st.crashT > 0) a -= 3;
      if (st.phase === 'finished') a -= 2 + st.stopT * 3;
      st.v = clamp(st.v + a * dt, st.phase === 'finished' ? 0 : T.V_MIN, T.V_MAX);
      st.x += st.v * Math.sin(st.psi) * dt;
      st.s += st.v * Math.cos(st.psi) * dt;
      // 林の手前の見えない壁
      const c2 = course.cx(st.s), d2 = st.x - c2;
      if (Math.abs(d2) > WALL) { st.x = c2 + Math.sign(d2) * WALL; st.psi = lerp(st.psi, -Math.sign(d2) * 0.12, 0.2); }

      const yG = course.height(st.x, st.s);
      const k = nextKicker();
      // 雪面に沿って動くときの上下の速さ（解析的に出す。壁で押し戻されても跳ねない）
      const onRamp = !!k && st.s > k.s0 - 1 && st.s < k.lip && Math.abs(st.x - k.x) < k.halfW + 0.8;
      // ランプの上では後ろ向きの差分で傾きを取る（リップの先の落差を拾わない）
      const sl = onRamp ? (yG - course.height(st.x, st.s - 0.8)) / 0.8 : course.slopeS(st.x, st.s, 0.8);
      const vyG = st.v * Math.cos(st.psi) * sl + st.v * Math.sin(st.psi) * course.slopeX(st.x, st.s, 0.8);
      if (k && prevS < k.lip && st.s >= k.lip && Math.abs(st.x - k.x) < k.halfW + 0.8 && st.phase === 'run' && st.crashT <= 0) {
        takeoff(k, 'none');
        st.y = Math.max(yG, course.height(st.x, k.lip - 0.05));
      } else if (!onRamp && st.vy - G_AIR * dt > vyG + 1.6 && st.v > 9 && Math.abs(d2) < SOFT_EDGE && st.phase === 'run' && st.crashT <= 0) {
        // 雪面が急に落ちた（コブやリップの横）: そのまま飛び出す
        st.vy = Math.min(st.vy, vyG + 4.5);
        takeoff(null, 'natural');
        st.y = Math.max(yG, st.y + st.vy * dt); st.vy -= G_AIR * dt;
      } else {
        st.vy = vyG; st.y = yG;
      }
      // スイッチ着地のあと、雪上で 180° 戻す
      if (st.switchT > 0) {
        st.switchT -= dt;
        if (st.switchT <= 0) { st.revert = st.rot > 0 ? -180 : 180; emit('revert', {}); }
      }
      if (st.revert !== 0) {
        const stepDeg = Math.min(Math.abs(st.revert), 520 * dt) * Math.sign(st.revert);
        st.rot += stepDeg; st.revert -= stepDeg;
        if (Math.abs(st.revert) < 0.01) { st.revert = 0; st.rot = 0; }
        st.rotT = st.rot;
      }
    } else {
      // ---- 空中
      const a = st.air;
      a.t += dt;
      st.edge += (0 - st.edge) * (1 - Math.exp(-dt * 6));
      st.v = Math.max(T.V_MIN, st.v - 0.25 * dt);
      st.x += st.v * Math.sin(st.psi) * dt;
      st.s += st.v * Math.cos(st.psi) * dt;
      st.vy -= G_AIR * dt;
      st.y += st.vy * dt;
      const yG = course.height(st.x, st.s);
      st.airH = st.y - yG;
      a.maxH = Math.max(a.maxH, st.airH);
      // 回転
      if (st.rot !== st.rotT) {
        const rem = st.rotT - st.rot;
        const stepDeg = Math.min(Math.abs(rem), T.SPIN_RATE * dt) * Math.sign(rem);
        st.rot += stepDeg;
        const half = Math.floor((Math.abs(st.rot - a.startRot) + 1e-6) / 180);
        if (half > a.lastHalf) { a.lastHalf = half; emit('spinTick', { deg: half * 180, dir: Math.sign(rem) }); }
      }
      // グラブ: 空中でつま先側／かかと側に踏む（前後荷重ならノーズ／テール）
      let g = null;
      if (st.airH > 0.5 && a.t > 0.1) {
        if (Math.abs(steer) > T.GRAB_TH) g = steer > 0 ? 'toe' : 'heel';
        else if (Math.abs(tuck) > 0.7) g = tuck > 0 ? 'nose' : 'tail';
      }
      if (g) {
        if (!a.grabbing || a.grab !== g) { if (a.grab !== g) a.grabT = Math.min(a.grabT, 0.1); a.grab = g; a.grabbing = true; emit('grab', { type: g }); }
        a.grabT += dt;
      } else a.grabbing = false;
      if (st.y <= yG && a.t > 0.06) land(yG);
    }
    st.maxSpeed = Math.max(st.maxSpeed, st.v);

    // ---- ゲート
    while (st.gateIdx < course.gates.length && st.s >= course.gates[st.gateIdx].s) {
      const g = course.gates[st.gateIdx++];
      if (st.phase !== 'run') break;
      // ゲートを通った瞬間の横位置（直線補間）
      const f = (g.s - prevS) / Math.max(1e-6, st.s - prevS);
      const xAt = st.x - st.v * Math.sin(st.psi) * dt * (1 - f);
      const d = Math.abs(xAt - g.x);
      if (d <= g.half) {
        const perfect = d <= T.GATE_PERFECT;
        addFlow(1);
        const pts = Math.round(((T.GATE_PTS + (perfect ? T.GATE_PERFECT_PTS : 0)) * flowMult()) / 10) * 10;
        st.score += pts; st.gatesPassed++; if (perfect) st.gatesPerfect++;
        if (!st.air) st.v = Math.min(T.V_MAX, st.v + (perfect ? T.GATE_BOOST_PERFECT : T.GATE_BOOST));
        emit('gate', { gate: g, perfect, points: pts, flow: st.flow, side: Math.sign(xAt - g.x) || 1, dist: d });
      } else {
        st.gatesMissed++; breakFlow();
        emit('gateMiss', { gate: g, dist: d, side: Math.sign(xAt - g.x) || 1 });
      }
    }
    // ---- 区間の案内
    const secs = course.sections;
    if (st.phase === 'run' && st.sectionIdx + 1 < secs.length && st.s >= secs[st.sectionIdx + 1].from) {
      st.sectionIdx++; emit('section', secs[st.sectionIdx]);
    }
    // ---- ゴール
    if (st.phase === 'run' && st.s >= course.finish) {
      st.phase = 'finished'; st.finishTime = st.time;
      const par = course.fast ? 30 : 92;
      st.timeBonus = Math.max(0, Math.round(((par - st.time) * 120) / 10) * 10);
      st.finalScore = st.score + st.timeBonus;
      emit('finish', summary());
    }
  }

  function step(dt, input) {
    let left = Math.min(dt, 0.3);
    while (left > 1e-6) { const h = Math.min(left, 1 / 120); substep(h, input); left -= h; }
  }

  function summary() {
    return {
      time: st.finishTime, score: st.score, timeBonus: st.timeBonus, finalScore: st.finalScore,
      gates: st.gatesPassed, gatesTotal: course.gates.length, perfect: st.gatesPerfect,
      tricks: st.tricks.slice(), bestTrick: st.bestTrick, crashes: st.crashes,
      maxSpeed: st.maxSpeed, airTotal: st.airTotal, maxAir: st.maxAir, maxH: st.maxH, flowMax: st.flowMax,
    };
  }

  /** いまの状態のまま飛び続けたら何秒後に着地するか（デモ AI 用）。 */
  function predictAir() {
    let x = st.x, s = st.s, y = st.y, vy = st.vy, t = 0;
    const vx = st.v * Math.sin(st.psi), vs = st.v * Math.cos(st.psi), h = 1 / 60;
    for (; t < 5; t += h) {
      vy -= G_AIR * h; y += vy * h; x += vx * h; s += vs * h;
      if (y <= course.height(x, s)) break;
    }
    return t;
  }

  return { st, reset, start, step, hop, spin, approach, nextKicker, summary, predictAir, flowMult };
}

/** 総合スコアから評価（S〜D）。 */
export function rankOf(score, fast = false) {
  const th = fast ? [9000, 6500, 4500, 2500] : [36000, 27000, 19000, 11000];
  return score >= th[0] ? 'S' : score >= th[1] ? 'A' : score >= th[2] ? 'B' : score >= th[3] ? 'C' : 'D';
}
