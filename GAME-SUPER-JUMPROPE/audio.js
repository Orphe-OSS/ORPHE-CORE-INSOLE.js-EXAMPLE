// audio.js — everything you hear is synthesised with Web Audio (no sample files).
//
// The music has no clock of its own: main.js hands it each beat of the conductor a little ahead of
// time (scheduleBeat), so when the rope leans towards the player's rhythm the band follows.
// One rope beat = one quarter note in SOLO (4 sixteenths), a half note in TEAM (8 sixteenths).

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

// IV – V – iii – vi in C: bright, a little wistful — a city at sunset.
const PROG = [
  { root: 41, tones: [65, 69, 72, 76], lead: [69, 72, 0, 69, 67, 0, 69, 72] },   // Fmaj7
  { root: 43, tones: [67, 71, 74, 69], lead: [71, 74, 0, 71, 69, 0, 67, 0] },    // G(add9)
  { root: 40, tones: [64, 67, 71, 74], lead: [67, 71, 0, 67, 64, 0, 67, 69] },   // Em7
  { root: 45, tones: [69, 72, 76, 67], lead: [72, 0, 69, 0, 76, 74, 72, 0] },    // Am7
];
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.scheduled = new Map();   // { k, passTime } -> live band or rope sources
    this.volume = 0.85;
    this.muted = false;
    try { this.muted = localStorage.getItem('jumprope.muted') === '1'; } catch { /* storage unavailable */ }
  }
  get ready() { return !!this.ctx; }

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx({ latencyHint: 'interactive' });
    this.ctx = ctx;
    const g = (v) => { const n = ctx.createGain(); n.gain.value = v; return n; };
    this.master = g(1);
    this.limiter = ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -9; this.limiter.knee.value = 8; this.limiter.ratio.value = 12;
    this.limiter.attack.value = 0.003; this.limiter.release.value = 0.2;
    this.out = g(this.muted ? 0 : this.volume);
    this.master.connect(this.limiter).connect(this.out).connect(ctx.destination);

    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this._impulse(1.9);
    this.reverbIn = g(1);
    this.reverbIn.connect(this.reverb).connect(g(0.33)).connect(this.master);

    this.sfx = g(0.9); this.sfx.connect(this.master);
    this.sfxWet = g(0.35); this.sfx.connect(this.sfxWet).connect(this.reverbIn);
    // music: voices -> duck (pumps with the kick) -> filter -> bus
    this.musicBus = g(0.62);
    this.musicFilter = ctx.createBiquadFilter();
    this.musicFilter.type = 'lowpass'; this.musicFilter.frequency.value = 14000; this.musicFilter.Q.value = 0.5;
    this.musicFilter.connect(this.musicBus).connect(this.master);
    this.duck = g(1); this.duck.connect(this.musicFilter);
    this.drums = g(1); this.drums.connect(this.musicFilter);
    this.duck.connect(g(0.2)).connect(this.reverbIn);
    // dotted-eighth echo for the lead
    this.leadBus = g(1); this.leadBus.connect(this.duck);
    this.delay = ctx.createDelay(1.0); this.delay.delayTime.value = 0.36;
    const fb = g(0.33), dlp = ctx.createBiquadFilter(); dlp.type = 'lowpass'; dlp.frequency.value = 2800;
    this.leadBus.connect(this.delay); this.delay.connect(dlp).connect(fb).connect(this.delay); dlp.connect(g(0.28)).connect(this.duck);

    this.white = this._noise(2.0, false);
    this.pink = this._noise(3.0, true);
    this.outLatency = Math.min(0.06, ctx.outputLatency || ctx.baseLatency || 0);
    this._ambience();
    document.addEventListener('visibilitychange', () => { if (document.hidden) ctx.suspend(); else ctx.resume(); });
  }

  setMuted(m) {
    this.muted = m;
    try { localStorage.setItem('jumprope.muted', m ? '1' : '0'); } catch { /* storage unavailable */ }
    if (this.ctx) this.out.gain.setTargetAtTime(m ? 0 : this.volume, this.ctx.currentTime, 0.03);
  }
  /**
   * Game time -> the AudioContext time at which to schedule so it is heard then.
   * The game clock is performance.now() / 1000 minus the time spent paused (main.js sets clockOffset to that).
   */
  at(tGame) {
    const c = this.ctx;
    return Math.max(c.currentTime + 0.002, c.currentTime + (tGame + (this.clockOffset || 0) - performance.now() / 1000) - this.outLatency);
  }
  get now() { return this.ctx ? this.ctx.currentTime : 0; }

  // Keep the band, whoosh and floor tick together. UI sounds and ambience stay outside the group.
  forBeat(k, schedule, passTime = null) {
    const previous = this.beat;
    this.beat = { k, passTime };
    try { schedule(); } finally { this.beat = previous; }
  }
  _track(node) {
    const k = this.beat;
    if (k == null) return;
    if (!this.scheduled.has(k)) this.scheduled.set(k, new Set());
    const group = this.scheduled.get(k);
    group.add(node);
    node.onended = () => {
      group.delete(node);
      if (!group.size && this.scheduled.get(k) === group) this.scheduled.delete(k);
    };
  }
  cancelFrom(first, pauseAt = null) {
    if (!this.ctx) return;
    const now = this.now;
    for (const [beat, group] of this.scheduled) {
      // A double under can be paused between its two passes, even on the last beat.
      if (pauseAt != null && beat.passTime != null ? beat.passTime <= pauseAt : beat.k < first) continue;
      for (const source of group) source.stop(now);
      this.scheduled.delete(beat);
    }
    this.duck.gain.cancelScheduledValues(now);
    this.duck.gain.setTargetAtTime(1, now, 0.02);
    this.delay.delayTime.cancelScheduledValues(now);
  }

  // ------------------------------------------------------------ building blocks
  _noise(seconds, pink) {
    const ctx = this.ctx;
    const buf = ctx.createBuffer(1, Math.floor(seconds * ctx.sampleRate), ctx.sampleRate);
    const d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1;
      if (!pink) { d[i] = w; continue; }
      b0 = 0.99765 * b0 + w * 0.0990460; b1 = 0.96300 * b1 + w * 0.2965164; b2 = 0.57000 * b2 + w * 1.0526913;
      d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2;
    }
    return buf;
  }
  _impulse(seconds) {
    const ctx = this.ctx, sr = ctx.sampleRate, n = Math.floor(seconds * sr);
    const buf = ctx.createBuffer(2, n, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < n; i++) { const t = i / sr; d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t / seconds, 2.6) * 0.6; }
    }
    return buf;
  }
  _env(t, a, d, peak, dest) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
    g.connect(dest);
    return g;
  }
  _osc(type, freq, t, dur, dest, detune = 0) {
    const o = this.ctx.createOscillator();
    o.type = type; o.frequency.setValueAtTime(freq, t); o.detune.value = detune;
    this._track(o);
    o.connect(dest); o.start(t); o.stop(t + dur + 0.05);
    return o;
  }
  _burst(t, dur, peak, { type = 'bandpass', freq = 2000, q = 1, buf = this.white, dest = this.sfx, attack = 0.002, sweepTo = 0 } = {}) {
    const ctx = this.ctx;
    const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
    const g = this._env(t, attack, dur, peak, dest);
    s.connect(f).connect(g);
    this._track(s);
    s.start(t, Math.random() * 1.5); s.stop(t + dur + attack + 0.05);
    return f;
  }
  _pan(x, dest) { const p = this.ctx.createStereoPanner(); p.pan.value = x; p.connect(dest); return p; }

  // ------------------------------------------------------------ band
  _kick(t, v = 1) {
    const g = this._env(t, 0.002, 0.24, 0.95 * v, this.drums);
    const o = this._osc('sine', 150, t, 0.3, g);
    o.frequency.exponentialRampToValueAtTime(46, t + 0.11);
    this._burst(t, 0.02, 0.25 * v, { type: 'highpass', freq: 3000, dest: this.drums });
    // sidechain pump
    this.duck.gain.cancelScheduledValues(t);
    this.duck.gain.setValueAtTime(0.45, t);
    this.duck.gain.linearRampToValueAtTime(1, t + 0.2);
  }
  _snare(t, v = 1) {
    this._burst(t, 0.16, 0.5 * v, { type: 'bandpass', freq: 2100, q: 0.7, dest: this.drums });
    const g = this._env(t, 0.002, 0.09, 0.35 * v, this.drums);
    const o = this._osc('triangle', 210, t, 0.12, g); o.frequency.exponentialRampToValueAtTime(150, t + 0.08);
  }
  _clap(t, v = 1) {
    for (const d of [0, 0.011, 0.023]) this._burst(t + d, d === 0.023 ? 0.13 : 0.02, 0.38 * v, { type: 'bandpass', freq: 1500, q: 1.1, dest: this.drums });
    this._burst(t, 0.2, 0.1 * v, { type: 'bandpass', freq: 1500, q: 0.8, dest: this.reverbIn });
  }
  _hat(t, v = 1, open = false) {
    this._burst(t, open ? 0.16 : 0.035, 0.2 * v, { type: 'highpass', freq: 8200, dest: this.drums });
  }
  _bass(t, midi, dur, v = 1) {
    const ctx = this.ctx;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 5;
    f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(220, t + dur);
    const g = this._env(t, 0.004, dur, 0.5 * v, this.duck);
    f.connect(g);
    this._osc('sawtooth', mtof(midi), t, dur, f);
    this._osc('square', mtof(midi - 12), t, dur, f).detune.value = 4;
  }
  _stab(t, notes, dur, v = 1) {
    const ctx = this.ctx;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 1.2;
    f.frequency.setValueAtTime(3600, t); f.frequency.exponentialRampToValueAtTime(900, t + dur);
    const g = this._env(t, 0.005, dur, 0.11 * v, this.duck);
    f.connect(g);
    for (const n of notes) { this._osc('sawtooth', mtof(n), t, dur, f, -7); this._osc('triangle', mtof(n), t, dur, f, 6); }
  }
  _pluck(t, midi, dur, v = 1, dest = this.leadBus) {
    const ctx = this.ctx;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 3;
    f.frequency.setValueAtTime(5200, t); f.frequency.exponentialRampToValueAtTime(700, t + dur);
    const g = this._env(t, 0.003, dur, 0.13 * v, dest);
    f.connect(g);
    this._osc('square', mtof(midi), t, dur, f, 5);
    this._osc('sawtooth', mtof(midi), t, dur, f, -6);
  }
  _bell(t, midi, v = 1, dest = this.sfx) {
    const f = mtof(midi);
    const g = this._env(t, 0.002, 0.55, 0.22 * v, dest);
    this._osc('sine', f, t, 0.6, g);
    const g2 = this._env(t, 0.002, 0.22, 0.09 * v, dest);
    this._osc('sine', f * 2.76, t, 0.3, g2);
    const g3 = this._env(t, 0.002, 0.1, 0.05 * v, dest);
    this._osc('sine', f * 5.4, t, 0.15, g3);
  }
  /** A group shout ("hey!"): detuned saws through two vowel formants. */
  _hey(t, midi, v = 1) {
    const ctx = this.ctx;
    const g = this._env(t, 0.012, 0.2, 0.5 * v, this.sfx);
    const mix = ctx.createGain(); mix.gain.value = 1;
    for (const [fq, q, gn] of [[760, 6, 1], [1250, 8, 0.6], [2600, 8, 0.25]]) {
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = fq; bp.Q.value = q;
      const bg = ctx.createGain(); bg.gain.value = gn;
      mix.connect(bp).connect(bg).connect(g);
    }
    for (const [dm, dt] of [[0, 0], [0, 14], [-12, -9], [7, 5], [0, -17]]) {
      const o = this._osc('sawtooth', mtof(midi + dm), t, 0.26, mix, dt);
      o.frequency.setValueAtTime(mtof(midi + dm) * 1.06, t); o.frequency.exponentialRampToValueAtTime(mtof(midi + dm) * 0.97, t + 0.2);
    }
    this._burst(t, 0.1, 0.06 * v, { type: 'bandpass', freq: 3000, q: 0.5 });
  }

  // Give each recovery count its own game time so a pause can split a TEAM beat.
  scheduleCount(c, left) {
    this.forBeat(c.k, () => {
      const t = this.at(c.t);
      this._hat(t, c.f ? 0.4 : 0.7);
      const g = this._env(t, 0.002, 0.09, 0.5, this.sfx);
      this._osc('square', c.last ? 1320 : 660, t, 0.1, g);
      if (c.last) this._burst(t, left, 0.16, { type: 'bandpass', freq: 500, sweepTo: 5000, q: 2, dest: this.sfx, attack: left * 0.9 });
    }, c.t);
  }

  /**
   * One rope beat of music. b: conductor beat, period: seconds to the next beat,
   * opts: { mode, stage, n (beat number since the first jump), live (rope turning), lost, last,
   *         counts (lost beats: [{ f: 0..1 where in the beat, last }] count-in beeps) }
   */
  scheduleBeat(tGame, period, o) {
    if (!this.ctx) return;
    const t0 = this.at(tGame);
    const team = o.mode === 'team';
    const steps = team ? 8 : 4;
    const st = period / steps;
    const chordLen = team ? 2 : 4;
    const n = Math.max(0, o.n);
    const chord = PROG[Math.floor(n / chordLen) % 4];
    const lv = o.stage;        // 0..4
    this.delay.delayTime.setTargetAtTime(Math.min(0.9, st * 3), t0, 0.05);

    if (o.kind === 'count') {
      // three low blocks and a high one, with a riser into the first turn
      const g = this._env(t0, 0.002, 0.09, 0.5, this.sfx);
      this._osc('square', o.i === 3 ? 1320 : 660, t0, 0.1, g);
      this._hat(t0 + period / 2, 0.5);
      if (o.i === 3) this._burst(t0, period, 0.16, { type: 'bandpass', freq: 500, sweepTo: 5000, q: 2, dest: this.sfx, attack: period * 0.9 });
      return;
    }
    if (o.lost) {
      // the rope is down: a tick-tock so the player keeps the pulse, and the count back in
      // ("3 · 2 · 1 · せーの"): the same low blocks, high block and riser as the count at the start
      if (!o.counts?.length) this._hat(t0, 0.7);
      if (!team || !o.counts?.length) this._hat(t0 + period / 2, 0.4);
      for (const c of o.counts || []) this.scheduleCount(c, period * (1 - c.f));
      return;
    }
    const speed = o.kind === 'step' || o.kind === 'free';
    const full = lv >= 1;
    // drums
    this._kick(t0, 1);
    if (team) {
      this._snare(t0 + st * 4, 0.9);
      for (let i = 0; i < 8; i += lv >= 3 ? 1 : 2) this._hat(t0 + st * i, i % 4 === 2 ? 0.9 : 0.5, i % 4 === 2 && lv >= 1);
      if (lv >= 2 && n % 4 === 3) { this._snare(t0 + st * 7, 0.5); this._kick(t0 + st * 6, 0.7); }
    } else {
      if (full && n % 2 === 1) this._clap(t0, 0.9);
      this._hat(t0 + st * 2, 0.9, speed || lv >= 2);
      if (lv >= 2 || speed) { this._hat(t0, 0.35); this._hat(t0 + st, 0.3); this._hat(t0 + st * 3, 0.4); }
      if (o.kind === 'free') { for (let i = 0; i < 4; i++) this._snare(t0 + st * i, 0.35 + 0.15 * i + 0.1 * o.i); }
      if (o.kind === 'double') { this._snare(t0 - st, 0.5); this._burst(t0 - period * 0.5, period * 0.5, 0.2, { type: 'highpass', freq: 5000, dest: this.drums, attack: period * 0.45 }); }
    }
    // bass: octave bounce
    const r = chord.root;
    if (team) {
      const pat = [r, 0, r + 12, 0, r, r + 12, 0, r + 7];
      pat.forEach((m, i) => { if (m) this._bass(t0 + st * i, m, st * 1.3, 0.9); });
    } else {
      this._bass(t0, r, st * 1.7, 1);
      this._bass(t0 + st * 2, r + 12, st * 1.2, 0.8);
      if (lv >= 2 && n % 4 === 3) this._bass(t0 + st * 3, r + 7, st * 0.9, 0.7);
    }
    // chords on the off-beat
    if (full) {
      const tones = chord.tones.slice(0, 3);
      if (team) { this._stab(t0 + st * 2, tones, st * 1.4, 0.9); this._stab(t0 + st * 6, tones, st * 1.4, 0.8); if (lv >= 2) this._stab(t0 + st * 5, tones, st * 0.7, 0.5); } else this._stab(t0 + st * 2, tones, st * 1.5, 1);
    }
    // lead / arpeggio
    if (lv >= 2 || speed) {
      const bar = n % chordLen;
      if (speed) {
        const arp = [0, 1, 2, 3, 2, 1, 2, 3];
        for (let i = 0; i < 4; i++) this._pluck(t0 + st * i, chord.tones[arp[(bar * 4 + i) % 8]] + 12, st * 1.4, 0.75);
      } else if (team) {
        const li = (bar * 4) % 8;
        for (let i = 0; i < 4; i++) { const m = chord.lead[li + i]; if (m) this._pluck(t0 + st * i * 2, m + 12, st * 2.2, 0.95); }
      } else {
        for (let i = 0; i < 2; i++) { const m = chord.lead[(bar * 2 + i) % 8]; if (m) this._pluck(t0 + st * i * 2, m + 12, st * 2.2, 0.95); }
      }
    }
    if (o.last) {
      // closing hit
      const te = t0 + period;
      this._kick(te, 1); this._clap(te, 1);
      this._burst(te, 1.6, 0.3, { type: 'highpass', freq: 6000, dest: this.reverbIn });
      this._stab(te, [60, 64, 67, 72, 76], 1.6, 1.6);
      this._bass(te, 36, 1.2, 1);
    }
  }

  // ------------------------------------------------------------ rope
  /** The air noise of the rope coming round, peaking as it passes under the feet at tGame. */
  whoosh(tGame, period, strength = 1) {
    if (!this.ctx) return;
    const t1 = this.at(tGame), lead = Math.min(0.26, period * 0.5);
    const t0 = Math.max(this.ctx.currentTime, t1 - lead);
    const ctx = this.ctx;
    const s = ctx.createBufferSource(); s.buffer = this.white; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2.2;
    f.frequency.setValueAtTime(500, t0); f.frequency.exponentialRampToValueAtTime(2600, t1); f.frequency.exponentialRampToValueAtTime(900, t1 + 0.08);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.16 * strength, t1); g.gain.exponentialRampToValueAtTime(0.0001, t1 + 0.09);
    s.connect(f).connect(g).connect(this.sfx);
    this._track(s);
    s.start(t0, Math.random()); s.stop(t1 + 0.15);
  }
  /** The rope hitting the floor. */
  ropeTick(tGame, strength = 1, bright = false) {
    if (!this.ctx) return;
    const t = this.at(tGame);
    this._burst(t, 0.03, 0.42 * strength, { type: 'highpass', freq: bright ? 4200 : 3000 });
    const g = this._env(t, 0.001, 0.03, 0.25 * strength, this.sfx);
    const o = this._osc('triangle', bright ? 2600 : 1700, t, 0.04, g); o.frequency.exponentialRampToValueAtTime(700, t + 0.03);
  }

  // ------------------------------------------------------------ foley / UI
  land(strength = 1) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + 0.001;
    const g = this._env(t, 0.002, 0.11, 0.5 * strength, this.sfx);
    const o = this._osc('sine', 120, t, 0.14, g); o.frequency.exponentialRampToValueAtTime(52, t + 0.09);
    this._burst(t, 0.06, 0.22 * strength, { type: 'lowpass', freq: 900, buf: this.pink });
    this._burst(t, 0.03, 0.08 * strength, { type: 'highpass', freq: 2500 });
  }
  step(foot = 0, strength = 1) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + 0.001;
    const p = this._pan(foot === 0 ? -0.35 : foot === 1 ? 0.35 : 0, this.sfx);
    const g = this._env(t, 0.002, 0.06, 0.32 * strength, p);
    const o = this._osc('sine', foot === 1 ? 150 : 130, t, 0.08, g); o.frequency.exponentialRampToValueAtTime(60, t + 0.05);
    this._burst(t, 0.03, 0.1 * strength, { type: 'highpass', freq: 2500, dest: p });
  }
  judge(res, combo = 0, team = false) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + 0.001;
    if (res === 'graze') {
      // the rope clipped the feet but keeps turning: a short slap, and the band is only dimmed for a moment
      this._burst(t, 0.08, 0.4, { type: 'bandpass', freq: 1200, q: 0.8, sweepTo: 400 });
      this.musicFilter.frequency.cancelScheduledValues(t);
      this.musicFilter.frequency.setValueAtTime(1800, t); this.musicFilter.frequency.exponentialRampToValueAtTime(14000, t + 0.5);
      return;
    }
    if (res === 'miss') {
      this._burst(t, 0.12, 0.6, { type: 'bandpass', freq: 900, q: 0.8, sweepTo: 250 });
      const g = this._env(t, 0.004, 0.4, 0.3, this.sfx);
      const o = this._osc('sawtooth', 300, t, 0.45, g); o.frequency.exponentialRampToValueAtTime(70, t + 0.4);
      this.musicFilter.frequency.cancelScheduledValues(t);
      this.musicFilter.frequency.setValueAtTime(500, t); this.musicFilter.frequency.exponentialRampToValueAtTime(14000, t + 1.6);
      return;
    }
    const idx = Math.min(PENTA.length - 1, Math.floor(combo / 4) % PENTA.length);
    const note = 72 + PENTA[idx];
    if (team) { this._hey(t, 62 + PENTA[Math.min(5, Math.floor(combo / 10) % 6)], res === 'perfect' ? 0.8 : 0.6); }
    if (res === 'perfect') { this._bell(t, note, 0.9); this._bell(t + 0.05, note + 7, 0.5); } else if (res === 'great') this._bell(t, note, 0.55);
    else { const g = this._env(t, 0.002, 0.08, 0.14, this.sfx); this._osc('triangle', mtof(note - 12), t, 0.1, g); }
  }
  doubleOk() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + 0.001;
    [0, 4, 7, 12, 16, 19, 24].forEach((s, i) => this._bell(t + i * 0.035, 76 + s, 0.55, this.reverbIn));
    this._burst(t, 0.5, 0.14, { type: 'highpass', freq: 7000, dest: this.reverbIn });
  }
  announce(kind) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + 0.001;
    const seq = kind === 'double' ? [84, 88, 91] : kind === 'speed' ? [72, 76, 79, 84, 88] : [79, 84];
    seq.forEach((m, i) => { const g = this._env(t + i * 0.06, 0.002, 0.09, 0.16, this.sfx); this._osc('square', mtof(m), t + i * 0.06, 0.1, g); });
  }
  cheer(amount = 1) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + 0.001;
    const f = this._burst(t, 1.4 * amount, 0.22 * amount, { type: 'bandpass', freq: 900, q: 0.6, buf: this.pink, attack: 0.25, dest: this.sfx });
    f.frequency.linearRampToValueAtTime(1700, t + 0.5);
    this._burst(t, 1.2 * amount, 0.1 * amount, { type: 'bandpass', freq: 2600, q: 0.8, attack: 0.3 });
    for (let i = 0; i < 4; i++) this._hey(t + 0.05 + i * 0.09 + Math.random() * 0.04, 62 + [0, 4, 7, 12][i], 0.35 * amount);
  }
  milestone() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + 0.001;
    [72, 76, 79, 84].forEach((m, i) => this._bell(t + i * 0.07, m, 0.7, this.reverbIn));
    this.cheer(0.8);
  }
  finish() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + 0.05;
    [60, 64, 67, 72, 76, 79, 84].forEach((m, i) => this._pluck(t + i * 0.07, m, 0.9, 1.2, this.reverbIn));
    this.cheer(1.2);
  }
  firework() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + 0.001;
    const g = this._env(t, 0.004, 0.5, 0.4, this.sfx);
    const o = this._osc('sine', 90, t, 0.55, g); o.frequency.exponentialRampToValueAtTime(34, t + 0.4);
    this._burst(t, 0.6, 0.22, { type: 'lowpass', freq: 1400, buf: this.pink, sweepTo: 200 });
    for (let i = 0; i < 6; i++) this._burst(t + 0.15 + Math.random() * 0.6, 0.02, 0.07, { type: 'highpass', freq: 5000 });
  }
  uiClick() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + 0.001;
    const g = this._env(t, 0.002, 0.05, 0.2, this.sfx); this._osc('square', 880, t, 0.06, g);
  }
  _ambience() {
    // the city far below: a low hum and a little wind
    const ctx = this.ctx;
    const s = ctx.createBufferSource(); s.buffer = this.pink; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 320;
    const g = ctx.createGain(); g.gain.value = 0.12;
    s.connect(f).connect(g).connect(this.master); s.start();
    const w = ctx.createBufferSource(); w.buffer = this.white; w.loop = true;
    const wf = ctx.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 700; wf.Q.value = 0.6;
    const wg = ctx.createGain(); wg.gain.value = 0.012;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.13; const lg = ctx.createGain(); lg.gain.value = 300;
    lfo.connect(lg).connect(wf.frequency); lfo.start();
    w.connect(wf).connect(wg).connect(this.master); w.start();
  }
}
