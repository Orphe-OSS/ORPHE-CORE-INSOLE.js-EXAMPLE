// conductor.js — the rules of SUPER VIRTUAL JUMP ROPE. No DOM, no three.js: chart, beat clock,
// rope phase, judgement, score. main.js feeds it take-offs / landings / foot impacts (already
// converted to "the time the body really moved", in seconds) and reads back events.
//
//   one beat = one turn of the rope = one jump. beat.t is the moment the rope passes under the feet.
//   A beat is cleared when the player is in the air at that moment.

export const TAU = Math.PI * 2;

export const CFG = {
  latency: 0.045,        // sensor events are this late (BLE). main.js subtracts it before calling in.
  tol: 0.06,             // the airborne interval is widened by this much at both ends [s]
  perfect: 0.04,         // |error| of the middle of the flight against the beat
  great: 0.08,
  missWaitSensor: 0.20,  // extra wait before a miss is final when sensors are in use (late BLE, fallback landings)
  missWaitQuiet: 0.03,   // ... when both feet are known to be still
  missWaitFallback: 0.28,// ... when the take-off is not being seen: the landing is the only sign of a jump, and it comes half a flight after the beat
  defaultFlight: 0.24,   // a landing whose take-off was not seen is given this flight [s]
  doubleGap: 0.17,       // a double under: the rope passes twice, this far apart [s]
  doubleMinFlight: 0.28, // flight needed to clear a double under [s]
  stepEarly: 0.12,       // speed step: a foot strike this early ...
  stepLate: 0.14,        // ... or this late still counts
  stepOffset: 0.03,      // the foot strikes this long after the rope has passed
  entrain: 0.3,          // the next beat moves by this share of the player's error
  entrainMax: 0.07,      // ... but never more than this share of a beat
  biasMax: 0.07,         // the player's habitual offset that is forgiven [s]
  restPhase: 0.55,       // rope at rest: lying on the floor just behind the heels [rad past the bottom]
};

// ---------------------------------------------------------------- charts
const SOLO_STAGES = [
  { id: 'warm', name: 'WARM UP', ja: 'ウォームアップ', bpm: 112, beats: 16, type: 'jump', doubles: [] },
  { id: 'groove', name: 'GROOVE', ja: 'グルーヴ', bpm: 124, beats: 32, type: 'jump', doubles: [7, 15, 23, 31] },
  { id: 'fire', name: 'FIRE', ja: 'ファイア', bpm: 136, beats: 32, type: 'jump', doubles: [3, 7, 15, 19, 27, 31] },
  { id: 'bridge', name: 'GET READY', ja: 'かけ足 用意', bpm: 168, beats: 4, type: 'free', doubles: [], ramp: true },
  { id: 'speed', name: 'SPEED STEP', ja: 'かけ足とび', bpm: 168, beats: 40, type: 'step', doubles: [] },
];
const SOLO_FAST = [
  { id: 'warm', name: 'WARM UP', ja: 'ウォームアップ', bpm: 112, beats: 6, type: 'jump', doubles: [] },
  { id: 'groove', name: 'GROOVE', ja: 'グルーヴ', bpm: 124, beats: 8, type: 'jump', doubles: [3, 7] },
  { id: 'fire', name: 'FIRE', ja: 'ファイア', bpm: 136, beats: 8, type: 'jump', doubles: [3, 7] },
  { id: 'bridge', name: 'GET READY', ja: 'かけ足 用意', bpm: 168, beats: 2, type: 'free', doubles: [], ramp: true },
  { id: 'speed', name: 'SPEED STEP', ja: 'かけ足とび', bpm: 168, beats: 14, type: 'step', doubles: [] },
];
const TEAM_STAGES = [
  { id: 't1', name: 'LEVEL 1', ja: 'ゆっくり', bpm: 66, beats: 12, type: 'jump', doubles: [] },
  { id: 't2', name: 'LEVEL 2', ja: 'すこし速く', bpm: 72, beats: 12, type: 'jump', doubles: [] },
  { id: 't3', name: 'LEVEL 3', ja: 'ノってきた', bpm: 78, beats: 14, type: 'jump', doubles: [] },
  { id: 't4', name: 'LEVEL 4', ja: '速い！', bpm: 84, beats: 16, type: 'jump', doubles: [] },
  { id: 't5', name: 'LEVEL 5', ja: '最速', bpm: 90, beats: 18, type: 'jump', doubles: [] },
];
const TEAM_FAST = [
  { id: 't1', name: 'LEVEL 1', ja: 'ゆっくり', bpm: 66, beats: 5, type: 'jump', doubles: [] },
  { id: 't3', name: 'LEVEL 3', ja: 'ノってきた', bpm: 78, beats: 6, type: 'jump', doubles: [] },
  { id: 't5', name: 'LEVEL 5', ja: '最速', bpm: 90, beats: 8, type: 'jump', doubles: [] },
];

export function buildChart(mode = 'solo', { fast = false } = {}) {
  const src = mode === 'team' ? (fast ? TEAM_FAST : TEAM_STAGES) : (fast ? SOLO_FAST : SOLO_STAGES);
  const stages = src.map((s) => ({ ...s }));
  const beats = [];
  const COUNT_IN = 4;
  for (let i = 0; i < COUNT_IN; i++) beats.push({ type: 'count', stage: -1, i, bpm: stages[0].bpm });
  stages.forEach((s, si) => {
    s.first = beats.length;
    const prev = stages[si - 1];
    for (let i = 0; i < s.beats; i++) {
      let bpm = s.bpm;
      if (s.ramp && prev) bpm = prev.bpm + (s.bpm - prev.bpm) * ((i + 1) / (s.beats + 1));
      beats.push({ type: s.doubles.includes(i) ? 'double' : s.type, stage: si, i, bpm });
    }
    s.last = beats.length - 1;
  });
  // the last two beats of a stage lean towards the next tempo, so the change is not a jolt
  stages.forEach((s, si) => {
    const next = stages[si + 1];
    if (!next || next.ramp || s.ramp || next.bpm === s.bpm || s.beats < 4) return;
    beats[s.last - 1].bpm = s.bpm + (next.bpm - s.bpm) / 3;
    beats[s.last].bpm = s.bpm + (next.bpm - s.bpm) * 2 / 3;
  });
  beats.forEach((b, k) => { b.k = k; b.period = 60 / b.bpm; });
  return { mode, stages, beats, countIn: COUNT_IN, lostBeats: mode === 'team' ? 1 : 2 };
}

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
function median(a) {
  if (!a.length) return 0;
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export class Conductor {
  constructor(chart, cfg = {}, { bias = 0 } = {}) {
    this.chart = chart;
    this.mode = chart.mode;
    this.cfg = { ...CFG, ...cfg };
    this.beats = chart.beats.map((b) => ({ ...b, t: 0, res: null, lost: false, pending: null, done: false, err: null }));
    this.jumps = [];        // { to, ld, flight, used, synth }
    this.impacts = [];      // { t, foot, used }
    this.breaks = [];       // rope not turning: { from, swingStart, resume, snag, snagPhase }
    this.errs = bias ? [bias, bias, bias] : [];   // raw (middle of flight − beat) of the last cleared jumps
    this.stepErrs = [];
    this.bias = bias;
    this.stepBias = 0;
    this.flightEma = this.cfg.defaultFlight;
    this.cursor = 0;
    this.combo = 0; this.maxCombo = 0; this.score = 0; this.count = 0;
    this.stats = { perfect: 0, great: 0, good: 0, miss: 0, lost: 0, doubleOk: 0, doubleTotal: 0, stepOk: 0, stepTotal: 0, jumpTotal: 0, bestFlight: 0, flights: [], errSum: 0, errN: 0, snags: 0 };
    this.started = false; this.finished = false;
    this.stageIndex = -1;
    this.t0 = 0;
    this.maxScore = this._maxScore();
    this.passes = [];
  }

  // ---------------------------------------------------------------- clock
  start(t0) {
    let t = t0;
    for (const b of this.beats) { b.t = t; t += b.period; }
    this.tEnd = t;
    this.t0 = t0;
    this.started = true;
    const first = this.beats[this.chart.countIn];
    this.breaks.push({ from: -Infinity, swingStart: first.t - this.beats[first.k - 1].period, resume: first.t, snag: false, snagPhase: 0 });
    this._rebuildPasses();
  }
  _rebuildPasses() {
    const P = [];
    const d = this.cfg.doubleGap / 2;
    for (const b of this.beats) {
      if (b.type === 'count') continue;
      if (b.type === 'double') { P.push({ t: b.t - d, k: b.k, sub: 0 }, { t: b.t + d, k: b.k, sub: 1 }); } else P.push({ t: b.t, k: b.k, sub: 0 });
    }
    this.passes = P;
  }
  _shiftAfter(now, k, adj) {
    for (let j = k + 1; j < this.beats.length; j++) if (this.beats[j].t > now + 0.14) this.beats[j].t += adj;
    this.tEnd += adj;
    for (const br of this.breaks) { if (br.swingStart > now + 0.14) br.swingStart += adj; if (br.resume > now + 0.14 && Number.isFinite(br.resume)) br.resume += adj; }
    this._rebuildPasses();
  }
  inBreak(t) {
    for (const br of this.breaks) if (t >= br.from && t < br.resume - 1e-6) return br;
    return null;
  }
  /** Where the rope is at time t. phase 0 = under the feet, π = over the head. */
  rope(t) {
    const br = this.inBreak(t);
    const REST = this.cfg.restPhase;
    if (br) {
      if (t < br.swingStart) return { state: br.snag && t - br.from < 0.5 ? 'limp' : 'ready', since: t - br.from, phase: br.snag && t - br.from < 0.5 ? br.snagPhase : REST, omega: 0 };
      const span = br.resume - br.swingStart;
      const u = clamp((t - br.swingStart) / span, 0, 1);
      const e = Math.pow(u, 1.6);
      return { state: 'swing', since: t - br.swingStart, phase: REST + (TAU - REST) * e, omega: (TAU - REST) * 1.6 * Math.pow(u, 0.6) / span, u };
    }
    const P = this.passes;
    if (!P.length) return { state: 'ready', since: 0, phase: REST, omega: 0 };
    let i = this._pi || 0;
    if (i >= P.length || P[i].t > t) i = 0;
    while (i + 1 < P.length && P[i + 1].t <= t) i++;
    this._pi = i;
    if (i + 1 >= P.length) {
      // after the last pass: half a turn more, slowing down, then the rope is caught
      const per = this.beats[this.beats.length - 1].period;
      const u = (t - P[i].t) / (per * 0.9);
      if (u >= 1) return { state: 'done', since: t - P[i].t - per * 0.9, phase: Math.PI * 0.9, omega: 0 };
      return { state: 'spin', since: 0, phase: Math.PI * 0.9 * (1 - (1 - u) * (1 - u)), omega: TAU / per * (1 - u), k: P[i].k };
    }
    const span = P[i + 1].t - P[i].t;
    return { state: 'spin', since: 0, phase: TAU * (t - P[i].t) / span, omega: TAU / span, k: P[i + 1].k, turn: i };
  }
  /** Rope passes (the rope really touching the floor) with t0 <= t < t1. */
  passesBetween(t0, t1) {
    const out = [];
    for (const p of this.passes) {
      if (p.t < t0) continue;
      if (p.t >= t1) break;
      const br = this.inBreak(p.t);
      if (!br) out.push(p);
    }
    return out;
  }
  stageAt(t) {
    let s = -1;
    for (const b of this.beats) { if (b.t > t) break; s = b.stage; }
    return s;
  }
  get progress() { return this.started ? clamp((this._now - this.t0) / (this.tEnd - this.t0), 0, 1) : 0; }

  // ---------------------------------------------------------------- input
  takeoff(t) {
    const last = this.jumps[this.jumps.length - 1];
    if (last && last.ld == null) { last.ld = t; last.flight = t - last.to; }   // a landing that never arrived
    this.jumps.push({ to: t, ld: null, flight: null, used: false, synth: false });
    if (this.jumps.length > 24) this.jumps.shift();
  }
  /** flight: seconds, or null when the take-off was not seen. Returns the jump. */
  land(t, flight) {
    let j = this.jumps[this.jumps.length - 1];
    if (j && j.ld == null && t - j.to < 1.2) {
      j.ld = t; j.flight = flight ?? (t - j.to);
    } else {
      const f = flight ?? this.flightEma;
      j = { to: t - f, ld: t, flight: flight, used: false, synth: flight == null };
      this.jumps.push(j);
    }
    if (j.flight != null && j.flight > 0.08 && j.flight < 1) {
      this.flightEma += (j.flight - this.flightEma) * 0.3;
      this.stats.flights.push(j.flight);
      if (j.flight > this.stats.bestFlight) this.stats.bestFlight = j.flight;
    }
    this.impact(t, -1);
    return j;
  }
  impact(t, foot) {
    for (let i = this.impacts.length - 1; i >= 0 && i >= this.impacts.length - 4; i--) if (Math.abs(this.impacts[i].t - t) < 0.09) return;
    this.impacts.push({ t, foot, used: false });
    if (this.impacts.length > 32) this.impacts.shift();
  }

  // ---------------------------------------------------------------- judgement
  _mult() { return 1 + Math.min(this.combo, 50) / 50; }
  _rate(e) { const a = Math.abs(e); return a <= this.cfg.perfect ? 'perfect' : a <= this.cfg.great ? 'great' : 'good'; }
  _maxScore() {
    let combo = 0, s = 0;
    for (const b of this.chart.beats) {
      if (b.type !== 'jump' && b.type !== 'double' && b.type !== 'step') continue;
      combo++;
      const m = 1 + Math.min(combo, 50) / 50;
      s += Math.round((b.type === 'jump' ? 100 : b.type === 'double' ? 400 : 60) * m);
      if (this.chart.mode === 'team' && combo % 10 === 0) s += 500;
    }
    return Math.round(s);
  }
  _findJump(b) {
    const T = b.t + this.bias, tol = this.cfg.tol;
    for (let i = this.jumps.length - 1; i >= 0; i--) {
      const j = this.jumps[i];
      if (j.used) continue;
      if (j.to - tol > T) continue;
      if (j.ld != null && j.ld + tol < T) { if (j.ld < T - 1) break; continue; }
      return j;
    }
    return null;
  }
  _hit(b, res, e, out, now, extra = {}) {
    b.res = res; b.err = e; b.done = true; b.pending = null;
    this.combo++; this.count++;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    const m = this._mult();
    let pts;
    if (b.type === 'step') { pts = res === 'perfect' ? 60 : res === 'great' ? 40 : 25; this.stats.stepOk++; } else if (b.type === 'double') { pts = 300 + (res === 'perfect' ? 100 : 0); this.stats.doubleOk++; } else pts = res === 'perfect' ? 100 : res === 'great' ? 70 : 40;
    pts = Math.round(pts * m);
    this.score += pts;
    this.stats[res]++;
    if (e != null) { this.stats.errSum += e; this.stats.errN++; }
    out.push({ type: 'judge', k: b.k, kind: b.type, res, err: e, combo: this.combo, pts, score: this.score, count: this.count, ...extra });
    if (this.mode === 'team' && this.combo % 10 === 0) { this.score += 500; out.push({ type: 'milestone', combo: this.combo, score: this.score }); } else if (this.mode !== 'team' && (this.combo === 25 || this.combo % 50 === 0)) out.push({ type: 'milestone', combo: this.combo, score: this.score });
  }
  _finalizeJump(b, j, now, out) {
    const mid = (j.to + (j.ld ?? now)) / 2;
    const raw = mid - b.t;
    const e = raw - this.bias;
    if (b.type === 'double' && j.flight != null && !j.synth && j.flight < this.cfg.doubleMinFlight) {
      b.pending = null;
      this._miss(b, now, out, 'low', { flight: j.flight });
      return;
    }
    this._hit(b, this._rate(e), e, out, now, { flight: j.flight, synth: j.synth });
    // the rope (and the music) lean towards the player
    const adj = clamp(this.cfg.entrain * e, -this.cfg.entrainMax * b.period, this.cfg.entrainMax * b.period);
    if (Math.abs(adj) > 0.003) this._shiftAfter(now, b.k, adj);
    this.errs.push(raw); if (this.errs.length > 9) this.errs.shift();
    if (this.errs.length >= 3) this.bias = clamp(median(this.errs), -this.cfg.biasMax, this.cfg.biasMax);
  }
  _miss(b, now, out, why, extra = {}) {
    b.res = 'miss'; b.done = true; b.pending = null;
    this.combo = 0;
    this.stats.miss++;
    const snag = b.type !== 'step';
    out.push({ type: 'judge', k: b.k, kind: b.type, res: 'miss', why, combo: 0, pts: 0, score: this.score, count: this.count, snag, ...extra });
    if (!snag) return;
    this.stats.snags++;
    // the rope stops; a few beats are lost, then it is swung again from behind the heels
    let j = b.k + 1, lost = 0;
    while (j < this.beats.length && lost < this.chart.lostBeats && (this.beats[j].type === 'jump' || this.beats[j].type === 'double')) {
      if (!this.beats[j].done) { this.beats[j].lost = true; lost++; }
      j++;
    }
    // need room for the swing: the beat before the resume must start after now
    while (j < this.beats.length && this.beats[j].t - this.beats[j - 1].period < now + 0.05 && (this.beats[j].type === 'jump' || this.beats[j].type === 'double')) { this.beats[j].lost = true; j++; }
    const resume = this.beats[j];
    const ph = this.rope(now).phase;
    if (resume) this.breaks.push({ from: now, swingStart: resume.t - this.beats[j - 1].period, resume: resume.t, snag: true, snagPhase: ph });
    else this.breaks.push({ from: now, swingStart: Infinity, resume: Infinity, snag: true, snagPhase: ph });
    out.push({ type: 'snag', k: b.k, t: now, resumeK: resume ? resume.k : -1, resumeT: resume ? resume.t : null });
  }

  /**
   * Advance the judgement to `now`. env.sensor: sensors are in use (wait longer before a miss is final);
   * env.quiet: both feet are known to be still; env.fallback: take-offs are not being seen, only landings
   * (wait for the landing, and do not trust "still"). Returns the events since the last call.
   */
  update(now, env = {}) {
    const out = [];
    if (!this.started || this.finished) return out;
    this._now = now;
    const cfg = this.cfg;
    const si = this.stageAt(now);
    if (si !== this.stageIndex) { this.stageIndex = si; if (si >= 0) out.push({ type: 'stage', index: si, stage: this.chart.stages[si] }); }

    // ratings that were waiting for the landing
    for (let k = Math.max(0, this.cursor - 3); k < this.cursor; k++) {
      const b = this.beats[k];
      if (!b.pending) continue;
      const j = b.pending;
      if (j.ld != null || now > b.t + 0.6) this._finalizeJump(b, j, now, out);
    }

    while (this.cursor < this.beats.length) {
      const b = this.beats[this.cursor];
      if (b.type === 'count' || b.type === 'free') {
        if (now < b.t) break;
        b.done = true; b.res = b.type;
        out.push({ type: 'tick', k: b.k, kind: b.type, i: b.i });
        this.cursor++; continue;
      }
      if (b.lost) {
        if (now < b.t) break;
        b.done = true; b.res = 'lost'; this.stats.lost++;
        out.push({ type: 'tick', k: b.k, kind: 'lost' });
        this.cursor++; continue;
      }
      if (b.type === 'step') {
        const lo = b.t - cfg.stepEarly, hi = b.t + cfg.stepLate;
        if (!b._counted) { b._counted = true; }
        let hit = null;
        for (const im of this.impacts) { if (!im.used && im.t >= lo && im.t <= hi) { hit = im; break; } }
        if (hit) {
          hit.used = true;
          const raw = hit.t - b.t - cfg.stepOffset;
          const e = raw - this.stepBias;
          this.stats.stepTotal++;
          this._hit(b, this._rate(e * 0.8), e, out, now, { foot: hit.foot });
          this.stepErrs.push(raw); if (this.stepErrs.length > 9) this.stepErrs.shift();
          if (this.stepErrs.length >= 4) this.stepBias = clamp(median(this.stepErrs), -0.06, 0.06);
          this.cursor++; continue;
        }
        if (now >= hi + (env.sensor ? cfg.latency + 0.03 : 0.01)) {
          this.stats.stepTotal++;
          this._miss(b, now, out, 'step');
          this.cursor++; continue;
        }
        break;
      }
      // jump / double
      if (now < b.t + (env.sensor ? 0.02 : 0)) break;
      const j = this._findJump(b);
      if (j) {
        j.used = true;
        if (!b._counted) { b._counted = true; if (b.type === 'double') this.stats.doubleTotal++; else this.stats.jumpTotal++; }
        if (j.ld != null) this._finalizeJump(b, j, now, out);
        else { b.pending = j; out.push({ type: 'clear', k: b.k, kind: b.type }); }
        this.cursor++; continue;
      }
      const wait = cfg.tol + 0.01 + (env.sensor ? cfg.latency + (env.fallback ? cfg.missWaitFallback : env.quiet ? cfg.missWaitQuiet : cfg.missWaitSensor) : 0);
      if (now >= b.t + wait) {
        if (b.type === 'double') this.stats.doubleTotal++; else this.stats.jumpTotal++;
        this._miss(b, now, out, 'none');
        this.cursor++; continue;
      }
      break;
    }

    if (this.cursor >= this.beats.length && !this.beats.some((b) => b.pending) && now >= this.tEnd - this.beats[this.beats.length - 1].period + 0.35) {
      this.finished = true;
      out.push({ type: 'finish', result: this.result() });
    }
    return out;
  }

  result() {
    const s = this.stats;
    const ratio = this.maxScore > 0 ? this.score / this.maxScore : 0;
    const grade = ratio >= 0.85 ? 'S' : ratio >= 0.7 ? 'A' : ratio >= 0.5 ? 'B' : ratio >= 0.3 ? 'C' : 'D';
    const rated = s.perfect + s.great + s.good;
    return {
      mode: this.mode, score: this.score, maxScore: this.maxScore, ratio, grade,
      count: this.count, maxCombo: this.maxCombo,
      perfect: s.perfect, great: s.great, good: s.good, miss: s.miss, lost: s.lost, snags: s.snags,
      perfectRate: rated ? s.perfect / rated : 0,
      doubleOk: s.doubleOk, doubleTotal: s.doubleTotal, stepOk: s.stepOk, stepTotal: s.stepTotal,
      bestFlight: s.bestFlight,
      bestHeightCm: 9.80665 * s.bestFlight * s.bestFlight / 8 * 100,
      avgFlight: s.flights.length ? s.flights.reduce((a, v) => a + v, 0) / s.flights.length : 0,
      avgErrMs: s.errN ? (s.errSum / s.errN) * 1000 : 0,
      biasMs: this.bias * 1000,
      total: this.beats.filter((b) => b.type === 'jump' || b.type === 'double' || b.type === 'step').length,
    };
  }
}
