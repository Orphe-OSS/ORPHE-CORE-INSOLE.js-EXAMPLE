// audio.js — すべて Web Audio で合成する音（音源ファイルなし）。
//
// 風・エッジが雪を削る音・着地・ゲートのチャイム・歓声と、滑りに合わせて表情が変わる音楽。
// 空中では音楽のドラムとベースが抜けてふわっと浮き、着地で戻る。
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const BPM = 124, BEAT = 60 / BPM, S16 = BEAT / 4;

// D – A – F#m – E（明るい昼のゲレンデ）
const PROG = [
  { root: 38, tones: [62, 66, 69, 74], lead: [78, 0, 76, 0, 74, 0, 69, 0] },
  { root: 45, tones: [61, 64, 69, 73], lead: [73, 0, 76, 0, 81, 0, 76, 0] },
  { root: 42, tones: [61, 66, 69, 73], lead: [78, 0, 76, 0, 73, 0, 69, 0] },
  { root: 40, tones: [59, 64, 68, 71], lead: [71, 0, 76, 0, 80, 0, 83, 0] },
];
const ARP = [0, 1, 2, 3, 2, 1, 2, 3, 0, 1, 3, 2, 3, 1, 2, 1];
const CHIME = [69, 71, 73, 76, 78, 81, 83, 85, 88, 90, 93];   // A メジャーペンタトニック

export class AudioEngine {
  constructor() {
    this.ctx = null; this.muted = false; this.volume = 0.85;
    this.mode = 'off'; this.intensity = 0; this.airK = 0;
    try { this.muted = localStorage.getItem('snowboard.muted') === '1'; } catch { /* storage unavailable */ }
  }
  get ready() { return !!this.ctx; }

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = this.ctx = new Ctx({ latencyHint: 'interactive' });
    const g = (v) => { const n = ctx.createGain(); n.gain.value = v; return n; };
    this.master = g(1);
    this.limiter = ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -9; this.limiter.knee.value = 8; this.limiter.ratio.value = 12;
    this.limiter.attack.value = 0.003; this.limiter.release.value = 0.2;
    this.out = g(this.muted ? 0 : this.volume);
    this.master.connect(this.limiter).connect(this.out).connect(ctx.destination);

    // 山に抜ける残響
    this.reverb = ctx.createConvolver(); this.reverb.buffer = this._impulse(2.6);
    this.reverbIn = g(1); this.reverbOut = g(0.32);
    this.reverbIn.connect(this.reverb).connect(this.reverbOut).connect(this.master);

    this.sfxBus = g(0.9); this.sfxBus.connect(this.master);
    this.ambBus = g(1.0); this.ambBus.connect(this.master);

    // 音楽: [ドラム・ベース] → airHP（空中で低音が抜ける） → filter → bus
    this.musicBus = g(0);
    this.musicFilter = ctx.createBiquadFilter(); this.musicFilter.type = 'lowpass'; this.musicFilter.frequency.value = 1200; this.musicFilter.Q.value = 0.6;
    this.musicFilter.connect(this.musicBus).connect(this.master);
    this.airHP = ctx.createBiquadFilter(); this.airHP.type = 'highpass'; this.airHP.frequency.value = 20; this.airHP.Q.value = 0.8;
    this.airHP.connect(this.musicFilter);
    this.duck = g(1); this.duck.connect(this.airHP);
    this.drumBus = g(1); this.drumBus.connect(this.airHP);
    this.musicSend = g(0.25); this.duck.connect(this.musicSend).connect(this.reverbIn);
    this.arpBus = g(1); this.arpBus.connect(this.duck);
    const delay = ctx.createDelay(1.0); delay.delayTime.value = BEAT * 0.75;
    const fb = g(0.34), dlp = ctx.createBiquadFilter(); dlp.type = 'lowpass'; dlp.frequency.value = 3000;
    const wet = g(0.3);
    this.arpBus.connect(delay); delay.connect(dlp).connect(fb).connect(delay); dlp.connect(wet).connect(this.duck);

    this.white = this._noise(2, false); this.pink = this._noise(3, true);
    this._initAmbience();
    this.nextStep = 0; this.step = 0;
    document.addEventListener('visibilitychange', () => { if (document.hidden) ctx.suspend(); else ctx.resume(); });
  }

  // ------------------------------------------------------------ 部品
  _noise(seconds, pink) {
    const ctx = this.ctx, buf = ctx.createBuffer(2, Math.floor(seconds * ctx.sampleRate), ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < d.length; i++) {
        const w = Math.random() * 2 - 1;
        if (!pink) { d[i] = w; continue; }
        b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
        b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
      }
    }
    return buf;
  }
  _impulse(seconds) {
    const ctx = this.ctx, sr = ctx.sampleRate, n = Math.floor(seconds * sr), buf = ctx.createBuffer(2, n, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < n; i++) { const t = i / sr; d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t / seconds, 2.6) * Math.exp(-t * 1.1) * 0.55; }
      // 向かいの山からの遅い山びこ
      for (const [et, eg] of [[0.31 + ch * 0.02, 0.35], [0.62 - ch * 0.03, 0.2]]) {
        const s = Math.floor(et * sr);
        for (let j = 0; j < 900 && s + j < n; j++) d[s + j] += (Math.random() * 2 - 1) * eg * (1 - j / 900);
      }
    }
    return buf;
  }
  _out(node, { dest, pan = 0, send = 0 } = {}) {
    const ctx = this.ctx; let tail = node;
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); tail.connect(p); tail = p; }
    tail.connect(dest || this.sfxBus);
    if (send > 0) { const s = ctx.createGain(); s.gain.value = send; tail.connect(s).connect(this.reverbIn); }
  }
  /** 1 音。type, 周波数（終点つき）, 長さ, 音量, 包絡。 */
  _tone({ type = 'sine', f0, f1, t = 0, dur = 0.2, gain = 0.3, attack = 0.004, dest, pan = 0, send = 0, detune = 0, lp = 0 }) {
    const ctx = this.ctx; if (!ctx) return;
    const at = (t || ctx.currentTime);
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, at); o.detune.value = detune;
    if (f1) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), at + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(gain, at + attack); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    let tail = o.connect(g);
    if (lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; tail.connect(f); tail = f; }
    this._out(tail, { dest, pan, send });
    o.start(at); o.stop(at + dur + 0.05);
  }
  /** ノイズの 1 発。 */
  _burst({ buf, t = 0, dur = 0.2, gain = 0.3, type = 'bandpass', f0 = 1000, f1, q = 1, attack = 0.003, dest, pan = 0, send = 0 }) {
    const ctx = this.ctx; if (!ctx) return;
    const at = (t || ctx.currentTime);
    const s = ctx.createBufferSource(); s.buffer = buf || this.white; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(f0, at); f.Q.value = q;
    if (f1) f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), at + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(gain, at + attack); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    s.connect(f).connect(g);
    this._out(g, { dest, pan, send });
    s.start(at, Math.random() * 1.5); s.stop(at + dur + 0.05);
  }

  // ------------------------------------------------------------ 環境音（風・エッジ・歓声）
  _initAmbience() {
    const ctx = this.ctx;
    const loop = (buf) => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.start(); return s; };
    // 風: 速いほど大きく、高くなる
    this.windF = ctx.createBiquadFilter(); this.windF.type = 'bandpass'; this.windF.frequency.value = 400; this.windF.Q.value = 0.5;
    this.windG = ctx.createGain(); this.windG.gain.value = 0;
    loop(this.pink).connect(this.windF).connect(this.windG).connect(this.ambBus);
    // エッジが雪を削る音（シャーッ）: 左右のターンでパンを振る
    this.carveF = ctx.createBiquadFilter(); this.carveF.type = 'bandpass'; this.carveF.frequency.value = 3200; this.carveF.Q.value = 0.7;
    this.carveG = ctx.createGain(); this.carveG.gain.value = 0;
    this.carveP = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain();
    loop(this.white).connect(this.carveF).connect(this.carveG).connect(this.carveP).connect(this.ambBus);
    // 板が雪面を滑る低いゴーッ
    this.rumbleF = ctx.createBiquadFilter(); this.rumbleF.type = 'lowpass'; this.rumbleF.frequency.value = 160;
    this.rumbleG = ctx.createGain(); this.rumbleG.gain.value = 0;
    loop(this.pink).connect(this.rumbleF).connect(this.rumbleG).connect(this.ambBus);
    // 歓声: ピンクノイズを声の帯域で通し、ゆっくり揺らす
    this.crowdG = ctx.createGain(); this.crowdG.gain.value = 0;
    const src = loop(this.pink);
    for (const [f, q, gain] of [[520, 1.2, 0.9], [1150, 1.4, 0.7], [2400, 1.6, 0.4]]) {
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q;
      const gg = ctx.createGain(); gg.gain.value = gain;
      const lfo = ctx.createOscillator(); lfo.frequency.value = 0.35 + Math.random() * 0.5;
      const la = ctx.createGain(); la.gain.value = gain * 0.4;
      lfo.connect(la).connect(gg.gain); lfo.start();
      src.connect(bp).connect(gg).connect(this.crowdG);
    }
    this.crowdG.connect(this.ambBus);
    const cs = ctx.createGain(); cs.gain.value = 0.5; this.crowdG.connect(cs).connect(this.reverbIn);
    this.crowdLevel = 0;
  }

  /** 毎フレーム。s = { speed (m/s), edge (-1..1), air (bool), grounded, mode: 'title'|'run'|'result'|'off', dt } */
  update(s) {
    const ctx = this.ctx; if (!ctx) return;
    const now = ctx.currentTime, k = 0.08;
    const sp = Math.min(1, (s.speed || 0) / 26);
    const ground = s.air ? 0 : 1;
    this.windG.gain.setTargetAtTime(0.05 + sp * sp * 0.55 + (s.air ? 0.12 : 0), now, k);
    this.windF.frequency.setTargetAtTime(280 + sp * 900 + (s.air ? 300 : 0), now, k);
    const e = Math.abs(s.edge || 0);
    this.carveG.gain.setTargetAtTime(ground * sp * (0.02 + e * e * 0.42), now, 0.04);
    this.carveF.frequency.setTargetAtTime(2400 + e * 2600 + sp * 800, now, 0.05);
    if (this.carveP.pan) this.carveP.pan.setTargetAtTime(Math.max(-0.8, Math.min(0.8, (s.edge || 0) * 0.8)), now, 0.05);
    this.rumbleG.gain.setTargetAtTime(ground * sp * 0.5, now, 0.05);
    this.rumbleF.frequency.setTargetAtTime(110 + sp * 150, now, 0.1);
    this.crowdLevel = Math.max(0, this.crowdLevel - (s.dt || 0.016) * 0.22);
    this.crowdG.gain.setTargetAtTime(this.crowdLevel * 0.5, now, 0.15);

    // 音楽
    if (s.mode !== this.mode) { this.mode = s.mode; }
    const level = this.mode === 'run' ? 0.5 : this.mode === 'result' ? 0.46 : this.mode === 'title' ? 0.3 : 0;
    this.musicBus.gain.setTargetAtTime(level, now, 0.3);
    this.intensity = this.mode === 'run' ? 0.45 + sp * 0.55 : this.mode === 'result' ? 0.9 : 0.2;
    this.musicFilter.frequency.setTargetAtTime(this.mode === 'title' ? 1500 : 1800 + this.intensity * 9000, now, 0.2);
    this.airK += ((s.air && this.mode === 'run' ? 1 : 0) - this.airK) * 0.2;
    this.airHP.frequency.setTargetAtTime(20 + this.airK * 900, now, 0.06);
    this._schedule(now);
  }

  _schedule(now) {
    if (this.mode === 'off') { this.nextStep = 0; return; }
    if (this.nextStep < now) { this.nextStep = now + 0.05; }
    while (this.nextStep < now + 0.2) {
      this._step(this.step, this.nextStep);
      this.step++; this.nextStep += S16;
    }
  }
  _step(n, t) {
    const bar = Math.floor(n / 16) % 4, st = n % 16;
    const ch = PROG[bar];
    const full = this.mode !== 'title';
    const hi = this.intensity;
    // アルペジオ（プラック）
    const an = ch.tones[ARP[st] % ch.tones.length] + (st % 8 >= 4 && hi > 0.7 ? 12 : 0);
    this._pluck(mtof(an), t, 0.05 + hi * 0.035, full ? 0.16 : 0.24);
    // パッド: 小節の頭で和音
    if (st === 0) for (const m of ch.tones.slice(0, 3)) this._pad(mtof(m - 12), t, BEAT * 4, 0.035);
    if (!full) return;
    // ベース: 8 分のパルス
    if (st % 2 === 0) {
      const oct = st % 8 === 6 ? 12 : 0;
      this._tone({ type: 'sawtooth', f0: mtof(ch.root + oct), t, dur: S16 * 1.8, gain: 0.2, lp: 420 + hi * 500, dest: this.duck });
      this._tone({ type: 'sine', f0: mtof(ch.root), t, dur: S16 * 1.8, gain: 0.22, dest: this.duck });
    }
    // ドラム
    if (st % 4 === 0) { this._kick(t); this.duck.gain.setValueAtTime(0.45, t); this.duck.gain.linearRampToValueAtTime(1, t + 0.2); }
    if (st === 4 || st === 12) this._clap(t);
    if (st % 4 === 2) this._hat(t, 0.11, 0.07);
    else if (hi > 0.65 && st % 2 === 1) this._hat(t, 0.045, 0.03);
    // リード（速いとき・リザルト）
    if (hi > 0.72 && st % 2 === 0) {
      const m = ch.lead[st / 2];
      if (m) { this._tone({ type: 'square', f0: mtof(m), t, dur: S16 * 2.6, gain: 0.045, lp: 3200, dest: this.arpBus }); this._tone({ type: 'triangle', f0: mtof(m), t, dur: S16 * 3, gain: 0.06, dest: this.arpBus, detune: 7 }); }
    }
  }
  _pluck(f, t, gain, dur) {
    this._tone({ type: 'triangle', f0: f, t, dur, gain, dest: this.arpBus });
    this._tone({ type: 'sawtooth', f0: f, t, dur: dur * 0.6, gain: gain * 0.35, lp: 2600, dest: this.arpBus, detune: -6 });
  }
  _pad(f, t, dur, gain) {
    const ctx = this.ctx;
    for (const det of [-9, 8]) {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + 0.3); g.gain.setValueAtTime(gain, t + dur - 0.3); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.2);
      o.connect(lp).connect(g).connect(this.duck);
      o.start(t); o.stop(t + dur + 0.3);
    }
  }
  _kick(t) { this._tone({ type: 'sine', f0: 150, f1: 42, t, dur: 0.22, gain: 0.7, attack: 0.002, dest: this.drumBus }); }
  _clap(t) { this._burst({ t, dur: 0.16, gain: 0.26, f0: 1500, q: 0.9, dest: this.drumBus, send: 0.25 }); this._burst({ t: t + 0.012, dur: 0.1, gain: 0.16, f0: 2300, q: 1.2, dest: this.drumBus }); }
  _hat(t, gain, dur) { this._burst({ t, dur, gain, type: 'highpass', f0: 7500, dest: this.drumBus }); }

  // ------------------------------------------------------------ 効果音
  beep(final = false) {
    if (!this.ctx) return;
    this._tone({ type: 'square', f0: final ? 1568 : 784, dur: final ? 0.7 : 0.16, gain: 0.16, lp: 5000, send: 0.3 });
    this._tone({ type: 'sine', f0: final ? 1568 : 784, dur: final ? 0.8 : 0.2, gain: 0.2 });
    if (final) this._burst({ dur: 0.5, gain: 0.2, type: 'highpass', f0: 3000, f1: 9000, send: 0.4 });
  }
  click() { if (this.ctx) this._tone({ type: 'triangle', f0: 1200, f1: 1800, dur: 0.07, gain: 0.14 }); }
  /** ゲート通過。flow が上がるほど音程が上がる。 */
  gate(flow = 1, perfect = false, pan = 0) {
    if (!this.ctx) return;
    const m = CHIME[Math.min(CHIME.length - 1, Math.max(0, flow - 1))];
    const f = mtof(m), t = this.ctx.currentTime;
    this._tone({ type: 'sine', f0: f, dur: 0.5, gain: 0.26, pan, send: 0.35 });
    this._tone({ type: 'triangle', f0: f * 2.0, dur: 0.3, gain: 0.1, pan });
    this._tone({ type: 'sine', f0: f * 2.76, dur: 0.22, gain: 0.07, pan });
    if (perfect) { this._tone({ type: 'sine', f0: f * 1.5, t: t + 0.07, dur: 0.4, gain: 0.18, pan, send: 0.4 }); this._tone({ type: 'sine', f0: f * 2, t: t + 0.14, dur: 0.5, gain: 0.16, pan, send: 0.4 }); }
    this._burst({ dur: 0.18, gain: 0.12, type: 'highpass', f0: 5000, pan });      // 旗が風で鳴る
  }
  miss() {
    if (!this.ctx) return;
    this._tone({ type: 'sawtooth', f0: 150, f1: 95, dur: 0.28, gain: 0.2, lp: 700 });
    this._tone({ type: 'square', f0: 112, f1: 70, dur: 0.28, gain: 0.1, lp: 500 });
  }
  /** 踏み切りの受け付け（しゃがみ込む）。 */
  popReady() { if (this.ctx) { this._tone({ type: 'triangle', f0: 330, f1: 660, dur: 0.12, gain: 0.16 }); this._burst({ dur: 0.12, gain: 0.1, f0: 900, f1: 2400, q: 1.5 }); } }
  pop(quality = 'good') {
    if (!this.ctx) return;
    const p = quality === 'perfect' ? 1 : quality === 'good' ? 0.75 : quality === 'none' ? 0.3 : 0.55;
    this._burst({ dur: 0.5, gain: 0.3 * p + 0.08, f0: 500, f1: 3600, q: 0.8, send: 0.3 });
    this._tone({ type: 'sine', f0: 110, f1: 330 + p * 220, dur: 0.25, gain: 0.2 * p + 0.05 });
    if (quality === 'perfect') { const t = this.ctx.currentTime; [0, 4, 7, 12].forEach((d, i) => this._tone({ type: 'triangle', f0: mtof(81 + d), t: t + i * 0.045, dur: 0.3, gain: 0.12, send: 0.4 })); }
  }
  whoosh(pan = 0, strong = 1) { if (this.ctx) this._burst({ dur: 0.26, gain: 0.16 * strong, f0: 700, f1: 2600, q: 1.6, pan, attack: 0.05 }); }
  grab() { if (this.ctx) { this._tone({ type: 'sine', f0: 880, f1: 1320, dur: 0.14, gain: 0.14, send: 0.3 }); this._burst({ dur: 0.05, gain: 0.12, f0: 2500, q: 2 }); } }
  /** 着地。power 0..1。 */
  land(power = 0.5, clean = true) {
    if (!this.ctx) return;
    this._tone({ type: 'sine', f0: 130, f1: 38, dur: 0.3, gain: 0.5 + power * 0.4, attack: 0.002 });
    this._burst({ buf: this.pink, dur: 0.45, gain: 0.5 + power * 0.4, type: 'lowpass', f0: 2600, f1: 300, send: 0.25 });
    this._burst({ dur: 0.3, gain: 0.2 + power * 0.2, f0: 4200, q: 0.6 });
    if (!clean) this._burst({ dur: 0.5, gain: 0.3, f0: 1800, f1: 600, q: 0.7 });
  }
  crash() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this._tone({ type: 'sine', f0: 110, f1: 30, dur: 0.4, gain: 0.8, attack: 0.002 });
    for (let i = 0; i < 4; i++) this._burst({ buf: this.pink, t: t + i * 0.16, dur: 0.3, gain: 0.5 - i * 0.09, type: 'lowpass', f0: 2200 - i * 300, f1: 300 });
    this._tone({ type: 'sawtooth', f0: 300, f1: 80, dur: 0.5, gain: 0.14, lp: 900 });
  }
  /** トリック成功のジングル。得点が大きいほど音が増える。 */
  trick(points = 500) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const n = points >= 6000 ? 6 : points >= 3000 ? 5 : points >= 1200 ? 4 : 3;
    const notes = [69, 73, 76, 81, 85, 88];
    for (let i = 0; i < n; i++) {
      this._tone({ type: 'triangle', f0: mtof(notes[i]), t: t + i * 0.06, dur: 0.4, gain: 0.16, send: 0.45 });
      this._tone({ type: 'square', f0: mtof(notes[i]), t: t + i * 0.06, dur: 0.18, gain: 0.04, lp: 4000 });
    }
    if (points >= 3000) this.cheer(Math.min(1, points / 9000) * 0.8 + 0.2);
  }
  cheer(level = 1) { this.crowdLevel = Math.max(this.crowdLevel, level); }
  section() { if (this.ctx) { const t = this.ctx.currentTime; this._tone({ type: 'triangle', f0: mtof(76), t, dur: 0.16, gain: 0.12, send: 0.4 }); this._tone({ type: 'triangle', f0: mtof(81), t: t + 0.09, dur: 0.3, gain: 0.12, send: 0.4 }); } }
  finish() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    [[69, 0], [73, 0.1], [76, 0.2], [81, 0.3], [85, 0.45], [88, 0.6]].forEach(([m, d]) => {
      this._tone({ type: 'sawtooth', f0: mtof(m), t: t + d, dur: 0.6, gain: 0.1, lp: 3500, send: 0.5 });
      this._tone({ type: 'triangle', f0: mtof(m + 12), t: t + d, dur: 0.7, gain: 0.1, send: 0.5 });
    });
    this._burst({ dur: 1.4, gain: 0.25, type: 'highpass', f0: 2500, f1: 9000, send: 0.5 });
    this.cheer(1);
  }
  rank(grade) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const base = { S: 81, A: 78, B: 76, C: 73, D: 69 }[grade] || 73;
    [0, 4, 7].forEach((d) => this._tone({ type: 'sawtooth', f0: mtof(base + d), t, dur: 0.9, gain: 0.09, lp: 3000, send: 0.5 }));
    this._tone({ type: 'sine', f0: mtof(base + 12), t: t + 0.05, dur: 1.0, gain: 0.16, send: 0.5 });
    if (grade === 'S' || grade === 'A') this.cheer(0.9);
  }

  setMuted(m) {
    this.muted = m;
    try { localStorage.setItem('snowboard.muted', m ? '1' : '0'); } catch { /* storage unavailable */ }
    if (this.ctx) this.out.gain.setTargetAtTime(m ? 0 : this.volume, this.ctx.currentTime, 0.03);
  }
}
