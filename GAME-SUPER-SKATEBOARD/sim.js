// sim.js — the rules of the street run: speed, ollies, tricks, grinds, bails, score.
//
// No three.js and no DOM. main.js feeds it the inputs (push / ollie / spin / flip / lean) and
// listens to what happens through the emit(name, data) callback; the 3D skater, the HUD and the
// sound are all driven from those events and from the state object `st`.
// The Node checks run the demo player against this file to balance the score.
import { ROAD_HALF } from './course.js';

export const TUNE = {
  gravity: 9.8,
  cruise: 5.2,            // the street carries you at least this fast [m/s]
  maxSpeed: 13.5,
  pushGain: 1.75,         // one push from standstill [m/s]; fades out toward maxSpeed
  friction: 0.36, drag: 0.03,
  ollieVy: 3.8,           // flat-ground ollie: 0.74 m high, 0.78 s in the air
  railPopVy: 3.3,
  rampMinVy: 2.6, rampKick: 1.5, boostVy: 2.5,
  spin180: 0.40, spin360: 0.64,   // seconds a 180 / each further 360 takes
  flipTime: 0.36,                 // seconds per board flip
  sketchy: 0.08, bail: 0.4,       // unfinished rotation at touchdown (fraction of a half turn / of a flip)
  comboWindow: 3.8,
  steerBase: 2.4, steerSpeed: 0.2, steerResp: 7,
  bailTime: 1.25, ghostTime: 0.9,
  inputBuffer: 0.22,
  tokenPts: 50,
  grindPerM: 45,
  timeLimit: 120,
};

const SPIN_PTS = [0, 250, 650, 1100, 1700];
const FLIP_PTS = [0, 300, 750, 1400];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export function createSim(course, emit = () => {}) {
  const T = TUNE;
  const st = {};
  const par = course.len / 5.75;

  // assist: sensor play. Unfinished rotation never bails (only what was completed counts) and the grind
  // balance tips over more slowly, because the thresholds have not been tuned on a real device yet.
  let assist = false;
  function setAssist(on) { assist = !!on; }

  function reset() {
    Object.assign(st, {
      phase: 'idle',          // idle | run | done
      mode: 'ground',         // ground | air | grind | bail
      t: 0, s: 0, x: 0, y: course.groundAt(0, 0), v: 0, vy: 0, xv: 0,
      score: 0, mult: 1, comboT: 0, line: [],
      air: null, grind: null, bailT: 0, bailWhy: '', ghostT: 0,
      rampOllie: false, stance: 1, finished: false, finishT: 0, timeBonus: 0,
      pending: { spin: 0, spinDir: 0, flip: 0, flipFoot: 0, ollie: 0 },
      tokIdx: 0, tokenChain: 0, tokenChainT: 0,
      stale: {},
      stats: { pushes: 0, tricks: 0, bestMult: 1, longestGrind: 0, topSpeed: 0, bails: 0, tokens: 0, gaps: 0, airTime: 0, grindDist: 0, sketchy: 0, perfect: 0, best: null, list: [] },
    });
    for (const k of course.tokens) k.taken = false;
    for (const ob of course.obstacles) { ob.hit = false; ob.done = false; }
  }
  reset();

  function start() { st.phase = 'run'; st.v = 2.5; }

  // ---------------------------------------------------------------- inputs
  function push(foot = 0) {
    if (st.phase !== 'run' || st.finished || st.mode !== 'ground') return false;
    st.v = Math.min(T.maxSpeed, st.v + T.pushGain * Math.max(0.08, 1 - st.v / (T.maxSpeed + 1.5)));
    st.stats.pushes++;
    emit('push', { foot });
    return true;
  }

  function rampUnder() {
    for (const k of course.kickers) if (st.s > k.s0 && st.s <= k.s1 && Math.abs(st.x - k.x) < k.halfW) return k;
    return null;
  }

  function beginAir(vy, from, extra = {}) {
    st.mode = 'air';
    st.vy = vy;
    st.air = {
      t: 0, from, boost: false, drop: false, perfect: false, startS: st.s,
      spinTarget: 0, spinDone: 0, lastSpin: -1, flips: 0, flipProg: 0, flipKind: null, lastFlip: -1,
      cleared: [], ...extra,
    };
    if (st.pending.spin > 0) { st.pending.spin = 0; spin(st.pending.spinDir); }
    if (st.pending.flip > 0) { st.pending.flip = 0; flip(st.pending.flipFoot); }
  }

  /** Both feet off the ground. power 0.8..1.2 scales the pop a little. */
  function ollie({ source = 'sensor', power = 1 } = {}) {
    if (st.phase !== 'run' || st.finished) return false;
    if (st.mode === 'ground') {
      // on a launch ramp (or a moment before it) the pop is saved for the lip: BOOST
      const ahead = course.kickers.find((k) => k.s0 >= st.s && k.s0 - st.s < 0.35 * st.v && Math.abs(st.x - k.x) < k.halfW);
      if (rampUnder() || ahead) { st.rampOllie = true; emit('crouch', {}); return true; }
      let perfect = false;
      // a pop that puts the top of the jump over the obstacle (or right at the stair edge) is a perfect pop
      const apexS = st.s + st.v * (T.ollieVy / T.gravity);
      for (const ob of course.obstacles) {
        if (ob.s0 < st.s || ob.s0 > st.s + 12) continue;
        if (ob.type === 'barrier' && st.x > ob.x0 - 0.25 && st.x < ob.x1 + 0.25 && Math.abs(apexS - ob.s) < 0.1 * st.v + 0.3) perfect = true;
        if (ob.type === 'stairs' && ob.s0 - st.s < 0.14 * st.v + 0.3) perfect = true;
      }
      beginAir(T.ollieVy * clamp(power, 0.85, 1.15), 'flat', { perfect });
      emit('pop', { from: 'flat', perfect });
      return true;
    }
    if (st.mode === 'grind') {
      const g = st.grind;
      endGrind();
      beginAir(T.railPopVy, 'rail', { rail: g.ob });
      emit('pop', { from: 'rail' });
      return true;
    }
    if (st.mode === 'air' && source === 'virtual') st.pending.ollie = T.inputBuffer;
    return false;
  }

  /** Half a turn. dir +1 = to the left (frontside for a regular stance), -1 = to the right. */
  function spin(dir) {
    dir = dir >= 0 ? 1 : -1;
    if (st.phase !== 'run') return false;
    if (st.mode !== 'air') { st.pending.spin = T.inputBuffer; st.pending.spinDir = dir; return false; }
    const a = st.air;
    if (a.drop || a.t - a.lastSpin < 0.09) return false;
    if (a.spinTarget !== 0 && Math.sign(a.spinTarget) !== dir) return false;
    if (Math.abs(a.spinTarget) >= 4 * Math.PI - 0.01) return false;
    a.spinTarget += dir * Math.PI;
    a.lastSpin = a.t;
    emit('trick', { kind: 'spin', deg: Math.round(Math.abs(a.spinTarget) * 180 / Math.PI), dir });
    return true;
  }
  /** The sensor measured this much turn [deg] in the real jump: a big twist upgrades the 180 to a 360. */
  function twist(deg) {
    const a = st.air;
    if (st.mode !== 'air' || !a) return false;
    const dir = deg >= 0 ? 1 : -1;
    if (Math.abs(deg) >= 110 && Math.abs(Math.abs(a.spinTarget) - Math.PI) < 0.01 && Math.sign(a.spinTarget) === dir) {
      a.spinTarget = dir * 2 * Math.PI;
      emit('trick', { kind: 'spin', deg: 360, dir });
      return true;
    }
    return false;
  }
  /** One flip of the board. foot 0 (front) = kickflip, 1 (back) = heelflip. */
  function flip(foot = 0) {
    if (st.phase !== 'run') return false;
    if (st.mode !== 'air') { st.pending.flip = T.inputBuffer; st.pending.flipFoot = foot; return false; }
    const a = st.air;
    if (a.drop || a.flips >= 3 || a.t - a.lastFlip < 0.1) return false;
    a.flips++;
    a.lastFlip = a.t;
    if (!a.flipKind) a.flipKind = foot === 1 ? 'heel' : 'kick';
    emit('trick', { kind: 'flip', flips: a.flips, flipKind: a.flipKind });
    return true;
  }

  // ---------------------------------------------------------------- scoring
  function staleFactor(name) {
    const n = st.stale[name] || 0;
    st.stale[name] = n + 1;
    return Math.max(0.4, 1 - 0.15 * n);
  }
  // extend: keeps the combo alive. raise: also raises the multiplier (real tricks and grinds only)
  function addScore(items, { raise = true, extend = true } = {}) {
    let sum = 0;
    for (const it of items) sum += it.pts;
    const mult = st.mult;
    const total = Math.round(sum * mult);
    st.score += total;
    if (extend) {
      if (raise) st.mult = Math.min(8, st.mult + 1);
      st.comboT = T.comboWindow;
      st.stats.bestMult = Math.max(st.stats.bestMult, st.mult);
    }
    return { sum, mult, total };
  }
  function dropCombo() {
    if (st.mult > 1 || st.line.length) emit('comboDrop', { mult: st.mult });
    st.mult = 1; st.comboT = 0; st.line = [];
  }

  /** The air is over (landing or locking onto a rail): name and score what was done. Returns false on a bail. */
  function resolveAir(into) {
    const a = st.air;
    const remSpin = Math.abs(a.spinTarget - a.spinDone) / Math.PI;
    const remFlip = a.flips - a.flipProg;
    let worst = Math.max(remSpin, remFlip);
    let cut = false;
    if (worst > T.bail) {
      // Locking onto a rail mid-rotation (and any landing in sensor play) is not a bail:
      // the rotation stops there and only the completed half turns / flips count, as a sketchy landing.
      if (into !== 'grind' && !assist) { bail('trick'); return false; }
      a.spinTarget = Math.round(a.spinDone / Math.PI) * Math.PI; a.spinDone = a.spinTarget;
      a.flips = Math.round(a.flipProg); a.flipProg = a.flips;
      if (!a.flips) a.flipKind = null;
      worst = 0; cut = true;
    }
    const sketchy = cut || worst > T.sketchy;
    const half = Math.round(Math.abs(a.spinTarget) / Math.PI);
    const dirName = a.spinTarget > 0 ? 'FS' : 'BS';
    if (half % 2 === 1) st.stance = -st.stance;
    st.stats.airTime += a.t;

    const items = [];
    let main = null;
    if (half > 0 && a.flips > 0) {
      const flipWord = a.flipKind === 'heel' ? 'HEELFLIP' : 'KICKFLIP';
      if (half === 1) main = { name: `${dirName} 180 ${flipWord}`, pts: 700 };
      else if (half === 2) main = { name: a.flipKind === 'heel' ? 'LASER FLIP' : '360 FLIP', pts: 1400 };
      else main = { name: `${half * 180} FLIP`, pts: 2200 + (half - 3) * 600 };
      if (a.flips >= 2) { main.name = `DOUBLE ${main.name}`; main.pts = Math.round(main.pts * 1.4); }
    } else if (half > 0) {
      main = { name: `${dirName} ${half * 180}`, pts: SPIN_PTS[half] };
    } else if (a.flips > 0) {
      const flipWord = a.flipKind === 'heel' ? 'HEELFLIP' : 'KICKFLIP';
      main = { name: (a.flips === 1 ? '' : a.flips === 2 ? 'DOUBLE ' : 'TRIPLE ') + flipWord, pts: FLIP_PTS[a.flips] };
    }
    const real = !!main;
    if (main) {
      main.pts = Math.round(main.pts * staleFactor(main.name) * (sketchy ? 0.5 : 1));
      items.push(main);
    } else if (!a.drop && into === 'ground') {
      const name = a.from === 'rail' ? 'OLLIE OUT' : a.from === 'ramp' ? (a.boost ? 'BOOST AIR' : 'RAMP AIR') : 'OLLIE';
      const pts = a.from === 'ramp' ? (a.boost ? 150 : 80) : a.cleared.length || a.from === 'rail' ? 50 : 20;
      items.push({ name, pts });
    }
    if (a.from === 'ramp' && a.boost && main) items.push({ name: 'BOOST', pts: 100 });
    for (const ob of a.cleared) { items.push({ name: ob.name, pts: ob.bonus }); st.stats.gaps++; }
    if (a.perfect && a.cleared.length) { items.push({ name: 'PERFECT POP', pts: 100 }); st.stats.perfect++; }

    const counts = real || a.cleared.length > 0 || (a.from !== 'flat' && !a.drop && into === 'ground');
    let res = { sum: 0, mult: st.mult, total: 0 };
    if (items.length) {
      res = addScore(items, { raise: real && !sketchy, extend: counts });
      if (counts) {
        st.stats.tricks++;
        if (sketchy) st.stats.sketchy++;
        const label = items[0].name;
        st.line.push(label);
        const top = items.reduce((m, it) => (it.pts > m.pts ? it : m), items[0]);
        if (!st.stats.best || res.total > st.stats.best.pts) st.stats.best = { name: items.map((i) => i.name).filter((n) => n !== 'PERFECT POP' && n !== 'BOOST').join(' + '), pts: res.total };
        st.stats.list.push({ name: top.name, pts: res.total });
      }
    } else if (a.drop) st.comboT = Math.max(st.comboT, T.comboWindow * 0.8);
    emit('land', { into, grade: sketchy ? 'sketchy' : 'clean', items, total: res.total, mult: res.mult, newMult: st.mult, perfect: a.perfect, real, counts, hard: -st.vy, airT: a.t, from: a.from });
    return true;
  }

  function startGrind(ob) {
    if (!resolveAir('grind')) return;
    const name = ob.kind === 'handrail' ? 'HANDRAIL GRIND' : ob.style === 'slide' ? 'BOARDSLIDE' : ob.kind === 'ledge' ? 'LEDGE 50-50' : '50-50 GRIND';
    const base = ob.kind === 'handrail' ? 300 : ob.style === 'slide' ? 220 : 150;
    st.mode = 'grind';
    st.air = null;
    st.vy = 0;
    st.grind = { ob, name, t: 0, dist: 0, bal: 0, balV: (Math.random() < 0.5 ? -1 : 1) * 0.25, bias: (Math.random() < 0.5 ? -1 : 1) * 0.2, absSum: 0, slide: ob.style === 'slide' };
    const pts = Math.round(base * staleFactor(name));
    const res = addScore([{ name, pts }], {});
    st.line.push(name);
    st.stats.tricks++;
    ob.done = true;
    if (ob.stairs) ob.stairs.done = true;
    emit('grind', { ob, name, pts: res.total, mult: res.mult });
  }
  function endGrind() {
    const g = st.grind;
    if (!g) return;
    const quality = 1 + 0.5 * (1 - Math.min(1, (g.absSum / Math.max(0.001, g.t)) * 1.6));
    const pts = Math.round(g.dist * T.grindPerM * quality) * Math.max(1, st.mult - 1);
    st.score += pts;
    st.stats.longestGrind = Math.max(st.stats.longestGrind, g.dist);
    st.stats.grindDist += g.dist;
    st.comboT = T.comboWindow;
    if (!st.stats.best || pts > st.stats.best.pts) st.stats.best = { name: `${g.name} ${g.dist.toFixed(1)}m`, pts };
    st.grind = null;
    emit('grindEnd', { name: g.name, dist: g.dist, pts, quality });
  }

  function bail(why, ob = null) {
    if (st.mode === 'bail') return;
    if (st.mode === 'grind') { st.stats.longestGrind = Math.max(st.stats.longestGrind, st.grind.dist); st.grind = null; }
    const lost = st.mult;
    st.mode = 'bail';
    st.air = null;
    st.bailT = 0; st.bailWhy = why;
    st.vy = Math.max(st.vy, 0) * 0.3 + 1.6;
    st.v = Math.max(2.2, st.v * 0.4);
    st.rampOllie = false;
    st.pending.ollie = 0;
    st.stats.bails++;
    if (ob) ob.hit = true;
    emit('bail', { why, ob, lostMult: lost });
    dropCombo();
  }

  // ---------------------------------------------------------------- one step
  function collideAndClear(prevS) {
    const s = st.s, x = st.x, air = st.mode === 'air';
    for (const ob of course.obstacles) {
      if (ob.s0 > s + 1 || (ob.s1 ?? ob.s0) < prevS - 8) continue;
      if (ob.type === 'barrier') {
        if (prevS < ob.s && s >= ob.s && x > ob.x0 - 0.25 && x < ob.x1 + 0.25) {
          if (!air || st.y - course.baseY(ob.s) < ob.h - 0.1) { bail('barrier', ob); return; }
          st.air.cleared.push(ob); ob.done = true;
          emit('clear', { ob });
        }
      } else if (ob.type === 'rail') {
        const dx = Math.abs(x - ob.x);
        const top = ob.top(s);
        if (ob.kind === 'handrail') {
          // decided where the rail begins: over it at about its height = on it
          if (air && prevS < ob.s0 && s >= ob.s0 && dx < 0.85 && st.y > top - 0.5 && st.y < top + 0.65) { st.x = ob.x; st.y = top; startGrind(ob); return; }
          if (air && s > ob.s0 && s < ob.s1 - 0.4 && dx < 0.8 && st.vy < 0 && st.y <= top + 0.05 && st.y > top - 0.3) { st.x = ob.x; st.y = top; startGrind(ob); return; }
          continue;
        }
        if (prevS < ob.s0 && s >= ob.s0 && dx < ob.halfW + 0.3) {
          if (!air || st.y < top - 0.3) { bail('rail', ob); return; }
          if (st.y < top + 0.1) { st.y = top; startGrind(ob); return; }
        }
        if (air && s > ob.s0 && s < ob.s1 - 0.5 && dx < ob.halfW + 0.75 && st.vy < 0 && st.y <= top + 0.05 && st.y > top - 0.35) { st.y = top; startGrind(ob); return; }
        if (!air && s > ob.s0 && s < ob.s1 && dx < ob.halfW + 0.3) {
          st.x = ob.x + (x >= ob.x ? 1 : -1) * (ob.halfW + 0.3); st.xv = 0;
        }
      } else if (ob.type === 'stairs') {
        if (!air && prevS < ob.s0 && s >= ob.s0) { bail('stairs', ob); return; }
      } else if (ob.type === 'kicker') {
        const g = ob.gap;
        const dx = Math.abs(x - g.x);
        if (s > g.s0 && s < g.s1 && dx < g.halfW) {
          if (prevS <= g.s0 || air) {
            if (st.y - course.baseY(s) < g.h - 0.1) { bail(g.kind, ob); return; }
          } else { st.x = g.x + (x >= g.x ? 1 : -1) * g.halfW; st.xv = 0; }
        }
        if (air && prevS < g.s1 && s >= g.s1 && dx < g.halfW + 0.5 && !st.air.cleared.includes(g)) {
          st.air.cleared.push(g); ob.done = true;
          emit('clear', { ob: g });
        }
      }
    }
  }

  function collectTokens() {
    const toks = course.tokens;
    while (st.tokIdx < toks.length && toks[st.tokIdx].s < st.s - 2) st.tokIdx++;
    for (let i = st.tokIdx; i < toks.length && toks[i].s < st.s + 1.2; i++) {
      const k = toks[i];
      if (k.taken) continue;
      if (Math.abs(k.s - st.s) < 0.95 && Math.abs(k.x - st.x) < 1.0 && k.y - st.y > -0.6 && k.y - st.y < 2.1) {
        k.taken = true;
        st.tokenChain = st.tokenChainT > 0 ? st.tokenChain + 1 : 1;
        st.tokenChainT = 1.2;
        st.score += T.tokenPts;
        st.stats.tokens++;
        emit('token', { index: i, chain: st.tokenChain, token: k });
      }
    }
  }

  /** Advance by dt seconds. lean: -1 (left) .. +1 (right). */
  function step(dt, lean = 0) {
    if (st.phase === 'idle') return;
    lean = clamp(lean, -1, 1);
    if (st.phase === 'run' && !st.finished) st.t += dt;
    const p = st.pending;
    p.spin -= dt; p.flip -= dt; p.ollie -= dt;
    st.ghostT -= dt; st.tokenChainT -= dt;
    const prevS = st.s;

    if (st.phase === 'done') {
      // roll out and stop past the finish gate
      st.v = Math.max(0, st.v - (5.5 + st.v * 0.4) * dt);
      st.s += st.v * dt;
      st.xv *= Math.max(0, 1 - 4 * dt); st.x += st.xv * dt;
      st.y = course.groundAt(st.s, st.x);
      return;
    }

    // ---- speed and steering
    if (st.mode === 'ground') {
      st.v -= (T.friction + T.drag * st.v) * dt;
      if (st.v < T.cruise) st.v = Math.min(T.cruise, st.v + 3.2 * dt);
    } else if (st.mode === 'grind') {
      st.v = Math.max(T.cruise, st.v - 0.35 * dt);
    } else if (st.mode === 'bail') {
      st.v = Math.max(2.2, st.v - 3.0 * dt);
    }
    st.stats.topSpeed = Math.max(st.stats.topSpeed, st.v);
    if (st.mode === 'ground' || st.mode === 'air') {
      const auth = st.mode === 'air' ? 0.4 : 1;
      const target = lean * (T.steerBase + T.steerSpeed * st.v) * auth;
      st.xv += (target - st.xv) * Math.min(1, T.steerResp * dt * (st.mode === 'air' ? 0.5 : 1));
      st.x += st.xv * dt;
      const lim = ROAD_HALF - 0.35;
      if (st.x > lim) { st.x = lim; st.xv = Math.min(0, st.xv); }
      if (st.x < -lim) { st.x = -lim; st.xv = Math.max(0, st.xv); }
    } else st.xv *= Math.max(0, 1 - 6 * dt);
    st.s += st.v * dt;

    // ---- by mode
    if (st.mode === 'ground') {
      const wasRamp = course.kickers.find((k) => prevS > k.s0 && prevS <= k.s1 && Math.abs(st.x - k.x) < k.halfW);
      if (wasRamp && st.s > wasRamp.s1) {
        // off the lip
        const slope = wasRamp.h / (wasRamp.s1 - wasRamp.s0);
        const boost = st.rampOllie;
        st.rampOllie = false;
        st.y = course.baseY(wasRamp.s1) + wasRamp.h;
        beginAir(Math.max(T.rampMinVy, st.v * slope * T.rampKick) + (boost ? T.boostVy : 0), 'ramp', { boost, perfect: false });
        emit('pop', { from: 'ramp', boost });
      } else {
        st.y = course.groundAt(st.s, st.x);
        if (st.rampOllie && !rampUnder() && !course.kickers.some((k) => k.s0 >= st.s && k.s0 - st.s < 6)) st.rampOllie = false;
        if (p.ollie > 0) { p.ollie = 0; ollie({ source: 'buffer' }); }
      }
      if (st.comboT > 0 && !st.finished) {
        st.comboT -= dt;
        if (st.comboT <= 0) dropCombo();
      }
    } else if (st.mode === 'air') {
      const a = st.air;
      a.t += dt;
      st.vy -= T.gravity * dt;
      st.y += st.vy * dt;
      // rotations run at a fixed rate toward what was asked for
      if (a.spinDone !== a.spinTarget) {
        const rate = Math.abs(a.spinTarget) <= Math.PI + 0.01 ? Math.PI / T.spin180 : (2 * Math.PI) / T.spin360;
        const d = a.spinTarget - a.spinDone;
        a.spinDone += Math.sign(d) * Math.min(Math.abs(d), rate * dt);
      }
      if (a.flipProg < a.flips) a.flipProg = Math.min(a.flips, a.flipProg + dt / T.flipTime);
    } else if (st.mode === 'grind') {
      const g = st.grind;
      g.t += dt;
      g.dist += st.v * dt;
      st.x += (g.ob.x - st.x) * Math.min(1, 14 * dt);
      st.y = g.ob.top(st.s);
      // balance: tips over slowly by itself, leaning against it holds it
      g.balV += ((assist ? 0.55 : 1) * (1.6 * g.bal + g.bias + 0.12 * Math.sin(g.t * 5.3)) + 5.0 * lean - 1.0 * g.balV) * dt;
      g.bal += g.balV * dt;
      g.absSum += Math.abs(g.bal) * dt;
      if (Math.abs(g.bal) > 1) { bail('balance', g.ob); }
      else if (st.s >= g.ob.s1) {
        // off the end
        endGrind();
        beginAir(0.9, 'rail', { drop: true });
        emit('drop', {});
      }
    } else if (st.mode === 'bail') {
      st.bailT += dt;
      st.vy -= T.gravity * dt;
      st.y = Math.max(course.groundAt(st.s, st.x), st.y + st.vy * dt);
      if (st.bailT >= T.bailTime) {
        st.mode = 'ground';
        st.vy = 0;
        st.ghostT = T.ghostTime;
        st.v = Math.max(st.v, 4.2);
        st.stance = 1;
        emit('recover', {});
      }
    }

    // ---- obstacles (not while tumbling, and not in the grace time after it)
    if ((st.mode === 'ground' || st.mode === 'air') && st.ghostT <= 0) collideAndClear(prevS);

    // ---- touchdown
    if (st.mode === 'air' && st.vy <= 0) {
      const gy = course.groundAt(st.s, st.x);
      if (st.y <= gy) {
        st.y = gy;
        const onStairs = course.stairs.find((q) => st.s > q.s0 + 0.02 && st.s < q.s1 - 0.05);
        if (onStairs && st.ghostT <= 0) bail('stairs', onStairs);
        else {
          const a = st.air;
          // a stair set is cleared by landing beyond it
          for (const q of course.stairs) if (q.s0 > a.startS && q.s1 <= st.s && !q.done) { q.done = true; a.cleared.push(q); emit('clear', { ob: q }); }
          if (resolveAir('ground')) {
            st.mode = 'ground';
            st.air = null;
            st.vy = 0;
          }
        }
      }
    }

    collectTokens();

    // ---- finish
    if (!st.finished && (st.s >= course.len || st.t >= T.timeLimit)) {
      st.finished = true;
      st.finishT = st.t;
      st.timeUp = st.s < course.len;
      emit('gate', {});
    }
    if (st.finished && st.phase === 'run' && (st.mode === 'ground' || st.mode === 'bail' && st.bailT > 0.6)) {
      if (st.mode === 'bail') { st.mode = 'ground'; st.vy = 0; }
      st.timeBonus = st.timeUp ? 0 : Math.max(0, Math.round((par - st.finishT) * 80 / 10) * 10);
      st.score += st.timeBonus;
      st.phase = 'done';
      emit('finish', result());
    }
  }

  /** What the HUD's OLLIE cue needs: the next thing in the skater's line that has to be jumped. */
  function cue() {
    if (st.phase !== 'run' || st.mode !== 'ground') return null;
    const k = rampUnder();
    if (k) return { kind: 'boost', ob: k, dist: k.s1 - st.s, tti: (k.s1 - st.s) / st.v, good: !st.rampOllie, armed: st.rampOllie };
    for (const ob of course.obstacles) {
      if (ob.s0 <= st.s || ob.s0 > st.s + 30) continue;
      let lo = 0, hi = 0;
      if (ob.type === 'barrier') { if (st.x <= ob.x0 - 0.25 || st.x >= ob.x1 + 0.25) continue; lo = 0.16; hi = 0.6; }
      else if (ob.type === 'rail') { if (ob.kind === 'handrail' || Math.abs(st.x - ob.x) >= ob.halfW + 0.3) continue; lo = 0.06; hi = 0.62; }
      else if (ob.type === 'stairs') { lo = 0.02; hi = 0.5; }
      else if (ob.type === 'kicker') { if (Math.abs(st.x - ob.x) >= ob.halfW) continue; return { kind: 'ramp', ob, dist: ob.s0 - st.s, tti: (ob.s0 - st.s) / st.v, good: false }; }
      const dist = ob.s0 - st.s, tti = dist / Math.max(1, st.v);
      return { kind: 'ollie', ob, dist, tti, lo, hi, good: tti >= lo && tti <= hi };
    }
    return null;
  }

  function rank(score) {
    const k = course.short ? 0.27 : 1;
    return score >= 85000 * k ? 'S' : score >= 48000 * k ? 'A' : score >= 24000 * k ? 'B' : score >= 10000 * k ? 'C' : 'D';
  }
  function result() {
    const mandatory = course.obstacles.filter((o) => o.type !== 'rail' || o.kind === 'rail');
    return {
      score: st.score, rank: rank(st.score), time: st.finishT, timeUp: !!st.timeUp, timeBonus: st.timeBonus,
      cleared: mandatory.filter((o) => o.done).length, total: mandatory.length,
      ...st.stats,
    };
  }

  return { st, reset, start, step, push, ollie, spin, twist, flip, cue, rank, result, bail, setAssist };
}
