// audio.js — 音はすべて Web Audio で合成する（音源ファイルなし）。
// 海の音（うねり・波の轟き・ボードが水を切る音）、チューブの中のこもった響き、技の効果音、ホーン、
// それに夕方のゆったりしたシンセの BGM（ライディング中だけドラムが入る）。

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const BPM = 104, BEAT = 60 / BPM, S16 = BEAT / 4;
// D メジャーの上を回る 4 小節（Dmaj7 → A → Bm7 → G）
const PROG = [
  { root: 38, tones: [62, 66, 69, 73] },
  { root: 33, tones: [61, 64, 69, 73] },
  { root: 35, tones: [62, 66, 69, 74] },
  { root: 31, tones: [59, 62, 67, 71] },
];
const ARP = [0, 2, 1, 3, 2, 1, 3, 2, 0, 2, 1, 3, 2, 3, 1, 2];
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];

export class AudioEngine {
  constructor() {
    this.ctx = null; this.muted = false; this.volume = 0.85;
    this.mode = 'off';
    this.p = { speed: 0, roar: 0.2, tube: 0, under: 0, air: 0 };
    try { this.muted = localStorage.getItem('supersurf.muted') === '1'; } catch { /* 保存できない環境 */ }
  }
  get ready() { return !!this.ctx; }

  /** 最初のユーザー操作のときに呼ぶ。 */
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = this.ctx = new Ctx({ latencyHint: 'interactive' });
    const g = (v) => { const n = ctx.createGain(); n.gain.value = v; return n; };
    this.master = g(1);
    // チューブ・水中では全体がこもる
    this.muffle = ctx.createBiquadFilter(); this.muffle.type = 'lowpass'; this.muffle.frequency.value = 18000; this.muffle.Q.value = 0.5;
    this.limiter = ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -10; this.limiter.knee.value = 8; this.limiter.ratio.value = 12; this.limiter.attack.value = 0.003; this.limiter.release.value = 0.22;
    this.out = g(this.muted ? 0 : this.volume);
    this.master.connect(this.muffle).connect(this.limiter).connect(this.out).connect(ctx.destination);
    this.reverb = ctx.createConvolver(); this.reverb.buffer = this._impulse(2.6);
    this.reverbIn = g(1); this.reverbOut = g(0.35);
    this.reverbIn.connect(this.reverb).connect(this.reverbOut).connect(this.master);
    this.sfx = g(0.9); this.sfx.connect(this.master); this.sfx.connect(this.reverbIn);
    this.noiseBuf = this._noise(2.5);

    // --- 海
    const loop = (type, freq, q, gain) => {
      const s = ctx.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true; s.playbackRate.value = 0.6 + Math.random() * 0.5;
      const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const gn = g(gain); s.connect(f).connect(gn).connect(this.master); s.start();
      return { f, g: gn };
    };
    this.sea = loop('lowpass', 520, 0.4, 0.0);       // 遠い海鳴り
    this.roar = loop('bandpass', 420, 0.5, 0.0);     // 砕ける波
    this.hiss = loop('highpass', 2600, 0.6, 0.0);    // ボードが水を切る
    this.hollow = loop('bandpass', 190, 9, 0.0);     // チューブの響き
    this.hollow2 = loop('bandpass', 285, 12, 0.0);
    this.windN = loop('bandpass', 900, 0.8, 0.0);    // エアー中の風

    // --- BGM
    this.musicBus = g(0);
    this.musicFilter = ctx.createBiquadFilter(); this.musicFilter.type = 'lowpass'; this.musicFilter.frequency.value = 1400; this.musicFilter.Q.value = 0.6;
    this.musicFilter.connect(this.musicBus).connect(this.master);
    this.duck = g(1); this.duck.connect(this.musicFilter);
    this.drumBus = g(0); this.drumBus.connect(this.musicFilter);
    const send = g(0.25); this.duck.connect(send).connect(this.reverbIn);
    this.arpBus = g(1); this.arpBus.connect(this.duck);
    const delay = ctx.createDelay(1.0); delay.delayTime.value = BEAT * 0.75;
    const fb = g(0.38); this.arpBus.connect(delay); delay.connect(fb).connect(delay); delay.connect(this.duck);

    this.step = 0; this.nextT = ctx.currentTime + 0.1;
    this._timer = setInterval(() => this._schedule(), 30);
  }

  _noise(sec) {
    const ctx = this.ctx, n = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
    let last = 0;
    for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; last = (last + 0.04 * w) / 1.04; d[i] = w * 0.5 + last * 6; }
    return b;
  }
  _impulse(sec) {
    const ctx = this.ctx, n = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2.6); }
    return b;
  }

  setMuted(m) {
    this.muted = m;
    try { localStorage.setItem('supersurf.muted', m ? '1' : '0'); } catch { /* 無視 */ }
    if (this.out) this.out.gain.setTargetAtTime(m ? 0 : this.volume, this.ctx.currentTime, 0.05);
  }
  /** 'title' | 'lineup' | 'ride' | 'result' | 'off' */
  setMode(mode) { this.mode = mode; }

  /** 毎フレーム呼ぶ。speed: 0..1、roar: 0..1（カールの近さ）、tube: 0..1、under: 0..1（水中）、air: 0..1 */
  update(p) {
    if (!this.ctx) return;
    Object.assign(this.p, p);
    const t = this.ctx.currentTime, P = this.p, set = (param, v, tc = 0.12) => param.setTargetAtTime(v, t, tc);
    const playing = this.mode !== 'off';
    set(this.sea.g.gain, playing ? 0.1 + 0.05 * Math.sin(t * 0.5) : 0, 0.4);
    set(this.roar.g.gain, playing ? (0.05 + 0.3 * P.roar) * (1 - 0.5 * P.air) : 0);
    set(this.roar.f.frequency, 320 + 500 * P.roar);
    set(this.hiss.g.gain, 0.22 * P.speed * P.speed * (1 - P.air) * (this.mode === 'ride' ? 1 : 0));
    set(this.hiss.f.frequency, 1800 + 2600 * P.speed);
    set(this.hollow.g.gain, 0.9 * P.tube); set(this.hollow2.g.gain, 0.6 * P.tube);
    set(this.windN.g.gain, 0.18 * P.air);
    set(this.muffle.frequency, P.under > 0.05 ? 500 : 18000 - 14500 * P.tube, 0.08);
    const mus = { title: 0.36, lineup: 0.3, ride: 0.46, result: 0.42, off: 0 }[this.mode] ?? 0;
    set(this.musicBus.gain, mus * (1 - 0.45 * P.tube) * (1 - 0.7 * P.under), 0.3);
    set(this.drumBus.gain, this.mode === 'ride' ? 1 : 0, 0.25);
    set(this.musicFilter.frequency, this.mode === 'ride' ? 1500 + 5200 * P.speed : 1300, 0.2);
  }

  // ---------------------------------------------------------------- BGM のシーケンサー
  _schedule() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    if (this.nextT < ctx.currentTime - 0.3) this.nextT = ctx.currentTime + 0.05;
    while (this.nextT < ctx.currentTime + 0.14) {
      if (this.mode !== 'off') this._tick(this.step, this.nextT);
      this.step = (this.step + 1) % 64; this.nextT += S16;
    }
  }
  _tick(step, t) {
    const bar = Math.floor(step / 16), s = step % 16, ch = PROG[bar];
    const ride = this.mode === 'ride';
    if (s === 0) {
      // パッド（1 小節のばす）
      for (const m of ch.tones) this._voice('sawtooth', mtof(m - 12), t, BEAT * 4.2, 0.028, this.duck, { attack: 0.5, release: 1.2, cutoff: 1100, detune: (Math.random() - 0.5) * 14 });
      this._voice('sine', mtof(ch.root), t, BEAT * 3.8, 0.2, this.duck, { attack: 0.03, release: 0.4 });
    }
    // アルペジオ
    if (s % 2 === 0 || ride) {
      const n = ch.tones[ARP[s] % ch.tones.length] + (s % 8 === 6 ? 12 : 0);
      this._voice('triangle', mtof(n), t, S16 * 1.6, ride ? 0.075 : 0.05, this.arpBus, { attack: 0.004, release: 0.14 });
    }
    if (ride) {
      if (s % 4 === 0) this._kick(t);
      if (s === 4 || s === 12) this._clap(t);
      if (s % 2 === 1) this._hat(t, s % 4 === 3 ? 0.05 : 0.028);
      if (s === 0 || s === 6 || s === 10) this._voice('sawtooth', mtof(ch.root), t, S16 * 1.8, 0.11, this.duck, { attack: 0.005, release: 0.1, cutoff: 500 });
    }
  }
  _voice(type, freq, t, dur, vol, dest, o = {}) {
    const ctx = this.ctx, osc = ctx.createOscillator(), gn = ctx.createGain();
    osc.type = type; osc.frequency.value = freq; if (o.detune) osc.detune.value = o.detune;
    if (o.slideTo) osc.frequency.exponentialRampToValueAtTime(o.slideTo, t + dur);
    const a = o.attack ?? 0.01, r = o.release ?? 0.1;
    gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(vol, t + a);
    gn.gain.setValueAtTime(vol, t + Math.max(a, dur - r)); gn.gain.exponentialRampToValueAtTime(0.0008, t + dur + r);
    let node = osc;
    if (o.cutoff) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.cutoff; node.connect(f); node = f; }
    node.connect(gn).connect(dest);
    osc.start(t); osc.stop(t + dur + r + 0.05);
  }
  _burst(t, dur, vol, type, f0, f1, q = 1, dest = this.sfx) {
    const ctx = this.ctx, s = ctx.createBufferSource(); s.buffer = this.noiseBuf; s.playbackRate.value = 0.8 + Math.random() * 0.6;
    const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    const gn = ctx.createGain();
    gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(vol, t + Math.min(0.02, dur * 0.2)); gn.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    s.connect(f).connect(gn).connect(dest);
    s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
  }
  _kick(t) {
    this._voice('sine', 120, t, 0.16, 0.5, this.drumBus, { attack: 0.002, release: 0.08, slideTo: 42 });
    this.duck.gain.cancelScheduledValues(t); this.duck.gain.setValueAtTime(0.55, t); this.duck.gain.linearRampToValueAtTime(1, t + 0.22);
  }
  _clap(t) { this._burst(t, 0.16, 0.2, 'bandpass', 1500, 1100, 1.2, this.drumBus); }
  _hat(t, v) { this._burst(t, 0.045, v, 'highpass', 7000, 9000, 0.7, this.drumBus); }

  // ---------------------------------------------------------------- 効果音
  _now() { return this.ctx ? this.ctx.currentTime + 0.005 : 0; }
  ui() { if (!this.ctx) return; this._voice('sine', 880, this._now(), 0.05, 0.12, this.sfx, { release: 0.05 }); }
  beep(high = false) { if (!this.ctx) return; this._voice('sine', high ? 1320 : 660, this._now(), high ? 0.4 : 0.12, 0.22, this.sfx, { release: 0.12 }); }
  /** 大会のエアホーン */
  horn(n = 1) {
    if (!this.ctx) return;
    for (let i = 0; i < n; i++) {
      const t = this._now() + i * 0.75, d = n > 1 ? 0.5 : 1.1;
      for (const [f, dt] of [[233, 0], [311, 7], [466, -5]]) this._voice('sawtooth', f, t, d, 0.11, this.sfx, { attack: 0.03, release: 0.25, cutoff: 1800, detune: dt });
    }
  }
  /** パドルの 1 かき */
  stroke(power = 0.6) {
    if (!this.ctx) return;
    const t = this._now();
    this._burst(t, 0.28, 0.16 + 0.12 * power, 'bandpass', 900, 380, 0.9);
    this._voice('sine', 150, t, 0.08, 0.14, this.sfx, { attack: 0.003, release: 0.08, slideTo: 70 });
  }
  popup(q = 0.5) {
    if (!this.ctx) return;
    const t = this._now();
    this._burst(t, 0.5, 0.3, 'bandpass', 500, 2600, 1.5);
    for (const [i, m] of [74, 78, 81].entries()) this._voice('triangle', mtof(m + (q > 0.8 ? 12 : 0)), t + i * 0.05, 0.25, 0.14, this.sfx, { release: 0.2 });
  }
  /** ターンで水を切る音。power 0..1 */
  carve(power = 0.5, top = true) {
    if (!this.ctx) return;
    const t = this._now(), d = 0.3 + 0.35 * power;
    this._burst(t, d, 0.22 + 0.3 * power, 'bandpass', top ? 900 : 500, top ? 4200 : 1500, 1.1);
    if (top && power > 0.55) this._burst(t + 0.03, 0.12, 0.3 * power, 'highpass', 3000, 6000, 0.7);
    if (!top) this._voice('sine', 95, t, 0.22, 0.2 * power, this.sfx, { attack: 0.02, release: 0.15, slideTo: 60 });
  }
  /** 技が決まったときのチャイム。level 0..3 */
  trick(level = 1) {
    if (!this.ctx) return;
    const t = this._now(), n = 2 + level;
    for (let i = 0; i < n; i++) this._voice('triangle', mtof(74 + PENTA[i + level]), t + i * 0.055, 0.22, 0.13, this.sfx, { release: 0.25 });
    if (level >= 2) this.cheer(0.3 + 0.2 * level);
  }
  launch() { if (!this.ctx) return; const t = this._now(); this._burst(t, 0.35, 0.3, 'bandpass', 700, 3600, 2); this._voice('sine', 300, t, 0.5, 0.1, this.sfx, { slideTo: 900, release: 0.2 }); }
  land(clean = true) {
    if (!this.ctx) return;
    const t = this._now();
    this._voice('sine', 110, t, 0.2, 0.4, this.sfx, { attack: 0.003, release: 0.15, slideTo: 45 });
    this._burst(t, clean ? 0.45 : 0.8, 0.4, 'lowpass', 2400, 400, 0.6);
  }
  tubeIn() { if (!this.ctx) return; this._voice('sine', 70, this._now(), 1.2, 0.3, this.sfx, { attack: 0.3, release: 0.8, slideTo: 48 }); }
  spit() { if (!this.ctx) return; const t = this._now(); this._burst(t, 0.9, 0.55, 'highpass', 900, 2800, 0.6); this._burst(t, 0.6, 0.4, 'lowpass', 600, 200, 0.6); this.cheer(0.7); }
  wipeout() {
    if (!this.ctx) return;
    const t = this._now();
    this._burst(t, 1.4, 0.7, 'lowpass', 1800, 120, 0.5);
    this._voice('sine', 90, t, 0.5, 0.45, this.sfx, { attack: 0.004, release: 0.4, slideTo: 35 });
    for (let i = 0; i < 9; i++) this._voice('sine', 300 + Math.random() * 500, t + 0.4 + i * 0.13 + Math.random() * 0.08, 0.07, 0.05, this.sfx, { slideTo: 900 + Math.random() * 600, release: 0.05 });
  }
  /** 浜辺の歓声（ノイズのうねり） */
  cheer(amount = 0.5) {
    if (!this.ctx) return;
    const t = this._now();
    for (let i = 0; i < 4; i++) this._burst(t + i * 0.11, 1.3 + Math.random() * 0.6, 0.07 * amount, 'bandpass', 1300 + i * 260, 900 + i * 200, 2.2, this.reverbIn);
  }
  scoreTick(i) { if (!this.ctx) return; this._voice('square', mtof(69 + PENTA[i % 8]), this._now(), 0.03, 0.05, this.sfx, { release: 0.04, cutoff: 3000 }); }
  scoreFinal(good) {
    if (!this.ctx) return;
    const t = this._now(), ch = good ? [62, 66, 69, 74, 78] : [62, 65, 69];
    ch.forEach((m, i) => this._voice('triangle', mtof(m), t + i * 0.04, 0.9, 0.12, this.sfx, { release: 0.6 }));
    this._burst(t, 0.5, 0.2, 'highpass', 5000, 9000, 0.6);
    if (good) this.cheer(0.9);
  }
  gull() {
    if (!this.ctx) return;
    const t = this._now();
    for (let i = 0; i < 3; i++) this._voice('sawtooth', 1500 + Math.random() * 300, t + i * 0.22, 0.14, 0.018, this.reverbIn, { attack: 0.02, release: 0.08, slideTo: 1000, cutoff: 3200 });
  }
}
