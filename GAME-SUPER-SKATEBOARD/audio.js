// audio.js — 音はすべて Web Audio で合成する（音源ファイルなし）。
//
//   続く音   ウィールの転がる音（速さで高さと大きさが変わる）、グラインドの金属音、夕暮れのビート
//   一発の音 プッシュ、オーリーの「パチン」、着地、スピン／フリップの風切り、リング、技の決まり、転倒、
//            カウントダウン、ゴールのファンファーレ、観客の歓声
// ブラウザは最初の操作まで音を出せないので、unlock() をクリック／キー入力のたびに呼ぶ。
export class AudioEngine {
  constructor() {
    this.ctx = null; this.enabled = true; this.master = null;
    this.roll = null; this.grind = null; this.music = null;
    this.intensity = 0;
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try { this.ctx = new AC(); } catch { return; }
      this._build();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }
  setEnabled(on) {
    this.enabled = on;
    if (this.master) this.master.gain.setTargetAtTime(on ? 0.9 : 0, this.ctx.currentTime, 0.05);
  }
  get ready() { return !!this.ctx && this.ctx.state === 'running'; }

  _build() {
    const c = this.ctx;
    this.master = c.createGain(); this.master.gain.value = this.enabled ? 0.9 : 0;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.18;
    this.master.connect(comp); comp.connect(c.destination);
    this.sfx = c.createGain(); this.sfx.gain.value = 0.9; this.sfx.connect(this.master);
    this.musicBus = c.createGain(); this.musicBus.gain.value = 0.0; this.musicBus.connect(this.master);

    // ノイズ（2 秒）: 転がる音・グラインド・風切り・歓声の素
    const len = c.sampleRate * 2;
    this.noise = c.createBuffer(1, len, c.sampleRate);
    const d = this.noise.getChannelData(0);
    let b0 = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; b0 = 0.985 * b0 + 0.15 * w; d[i] = w * 0.6 + b0 * 1.6; }

    // ---- ウィールの転がる音
    {
      const src = c.createBufferSource(); src.buffer = this.noise; src.loop = true;
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 500; bp.Q.value = 0.7;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800;
      const g = c.createGain(); g.gain.value = 0;
      // 舗装の継ぎ目のカタカタ
      const lfo = c.createOscillator(); lfo.type = 'square'; lfo.frequency.value = 9;
      const lg = c.createGain(); lg.gain.value = 0;
      lfo.connect(lg); lg.connect(g.gain);
      src.connect(bp); bp.connect(lp); lp.connect(g); g.connect(this.sfx);
      src.start(); lfo.start();
      this.roll = { bp, lp, g, lfo, lg };
    }
    // ---- グラインド: 高い帯域のノイズ + 金属のうなり
    {
      const src = c.createBufferSource(); src.buffer = this.noise; src.loop = true; src.playbackRate.value = 1.7;
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 3400; bp.Q.value = 2.4;
      const g = c.createGain(); g.gain.value = 0;
      const o1 = c.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 311;
      const o2 = c.createOscillator(); o2.type = 'sawtooth'; o2.frequency.value = 467;
      const og = c.createGain(); og.gain.value = 0.05;
      const of = c.createBiquadFilter(); of.type = 'bandpass'; of.frequency.value = 2200; of.Q.value = 6;
      o1.connect(of); o2.connect(of); of.connect(og); og.connect(g);
      src.connect(bp); bp.connect(g); g.connect(this.sfx);
      src.start(); o1.start(); o2.start();
      this.grind = { g, bp, o1, o2 };
    }
  }

  // ------------------------------------------------------------------ 部品
  _env(node, t, a, peak, d) {
    node.gain.cancelScheduledValues(t);
    node.gain.setValueAtTime(0.0001, t);
    node.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
    node.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  _tone(freq, { type = 'sine', t = 0, a = 0.005, d = 0.2, gain = 0.2, to = null, bus = null, detune = 0 } = {}) {
    if (!this.ready) return;
    const c = this.ctx, t0 = c.currentTime + t;
    const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t0); o.detune.value = detune;
    if (to) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + a + d);
    const g = c.createGain(); this._env(g, t0, a, gain, d);
    o.connect(g); g.connect(bus || this.sfx);
    o.start(t0); o.stop(t0 + a + d + 0.05);
  }
  _noise({ t = 0, a = 0.003, d = 0.15, gain = 0.3, type = 'bandpass', freq = 1200, to = null, q = 1, bus = null, rate = 1 } = {}) {
    if (!this.ready) return;
    const c = this.ctx, t0 = c.currentTime + t;
    const src = c.createBufferSource(); src.buffer = this.noise; src.playbackRate.value = rate;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t0); f.Q.value = q;
    if (to) f.frequency.exponentialRampToValueAtTime(Math.max(30, to), t0 + a + d);
    const g = c.createGain(); this._env(g, t0, a, gain, d);
    src.connect(f); f.connect(g); g.connect(bus || this.sfx);
    src.start(t0, Math.random() * 1.5); src.stop(t0 + a + d + 0.05);
  }

  // ------------------------------------------------------------------ 続く音
  /** speed01: 0..1、onGround: 地面を転がっているか */
  setRoll(speed01, onGround) {
    if (!this.ready) return;
    const t = this.ctx.currentTime, r = this.roll;
    const v = onGround ? Math.min(1, speed01) : 0;
    r.g.gain.setTargetAtTime(v > 0.02 ? 0.05 + v * 0.2 : 0, t, onGround ? 0.08 : 0.03);
    r.bp.frequency.setTargetAtTime(320 + v * 900, t, 0.1);
    r.lp.frequency.setTargetAtTime(900 + v * 2600, t, 0.1);
    r.lfo.frequency.setTargetAtTime(5 + v * 16, t, 0.1);
    r.lg.gain.setTargetAtTime(v * 0.035, t, 0.1);
  }
  setGrind(on, speed01 = 0.5, slide = false) {
    if (!this.ready) return;
    const t = this.ctx.currentTime, g = this.grind;
    g.g.gain.setTargetAtTime(on ? 0.2 + speed01 * 0.12 : 0, t, on ? 0.02 : 0.05);
    g.bp.frequency.setTargetAtTime((slide ? 2100 : 3200) + speed01 * 1500, t, 0.08);
    g.o1.frequency.setTargetAtTime(slide ? 233 : 311 + speed01 * 40, t, 0.1);
    g.o2.frequency.setTargetAtTime(slide ? 349 : 467 + speed01 * 60, t, 0.1);
  }

  // ------------------------------------------------------------------ 一発の音
  push() {
    this._noise({ d: 0.22, gain: 0.26, freq: 500, to: 1500, q: 0.8 });
    this._tone(95, { d: 0.09, gain: 0.3, to: 55 });
  }
  crouch() { this._noise({ d: 0.1, gain: 0.12, freq: 700, to: 300, q: 1 }); }
  pop(perfect = false, boost = false) {
    // テールが地面を叩く「パチン」
    this._noise({ d: 0.045, gain: 0.7, type: 'highpass', freq: 1800 });
    this._tone(210, { type: 'triangle', d: 0.07, gain: 0.5, to: 90 });
    this._noise({ t: 0.02, d: 0.18, gain: 0.12, freq: 900, to: 2600, q: 0.7 });
    if (perfect) { this._tone(1318, { d: 0.18, gain: 0.12 }); this._tone(1976, { t: 0.05, d: 0.22, gain: 0.1 }); }
    if (boost) { this._noise({ d: 0.5, gain: 0.3, freq: 400, to: 3800, q: 1.2 }); this._tone(196, { type: 'sawtooth', d: 0.4, gain: 0.1, to: 784 }); }
  }
  whoosh(kind = 'spin') {
    if (kind === 'flip') this._noise({ d: 0.16, gain: 0.2, freq: 2600, to: 900, q: 2.5 });
    else this._noise({ d: 0.3, gain: 0.22, freq: 500, to: 2000, q: 1.6 });
  }
  land(hard = 3, clean = true) {
    const k = Math.min(1, hard / 6);
    this._tone(120 + k * 20, { type: 'triangle', d: 0.11, gain: 0.4 + k * 0.4, to: 48 });
    this._noise({ d: 0.07, gain: 0.35 + k * 0.4, type: 'highpass', freq: 1400 });
    this._noise({ t: 0.01, d: 0.25, gain: 0.14, freq: 700, to: 300, q: 0.6 });
    if (!clean) this._noise({ t: 0.03, d: 0.3, gain: 0.25, freq: 1500, to: 600, q: 3 });
  }
  /** 技が決まった: 点が大きいほど音数が増える */
  score(total) {
    const lvl = total >= 6000 ? 3 : total >= 2000 ? 2 : total >= 500 ? 1 : 0;
    const base = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    const n = 2 + lvl;
    for (let i = 0; i < n; i++) this._tone(base[i], { type: 'triangle', t: i * 0.055, d: 0.22 + lvl * 0.06, gain: 0.13 });
    if (lvl >= 2) this._tone(base[n - 1] * 2, { t: n * 0.055, d: 0.5, gain: 0.08 });
  }
  grindStart() {
    this._tone(1480, { type: 'square', d: 0.06, gain: 0.1, to: 880 });
    this._noise({ d: 0.12, gain: 0.5, type: 'highpass', freq: 3000 });
    this._tone(2637, { d: 0.5, gain: 0.07 }); this._tone(3520, { t: 0.01, d: 0.4, gain: 0.04 });
  }
  token(chain = 1) {
    const scale = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
    const semi = scale[Math.min(scale.length - 1, chain - 1)];
    const f = 880 * Math.pow(2, semi / 12);
    this._tone(f, { type: 'sine', d: 0.16, gain: 0.13 });
    this._tone(f * 2, { type: 'sine', t: 0.02, d: 0.12, gain: 0.05 });
  }
  clear() { this._tone(988, { type: 'triangle', d: 0.1, gain: 0.1 }); this._tone(1319, { type: 'triangle', t: 0.07, d: 0.16, gain: 0.1 }); }
  comboDrop() { this._tone(392, { type: 'triangle', d: 0.16, gain: 0.12, to: 196 }); }
  bail() {
    this._tone(180, { type: 'sawtooth', d: 0.3, gain: 0.3, to: 45 });
    this._noise({ d: 0.3, gain: 0.6, freq: 900, to: 200, q: 0.6 });
    this._noise({ t: 0.16, d: 0.35, gain: 0.3, freq: 2600, to: 800, q: 4 });     // 板が転がる
    this._tone(70, { t: 0.02, d: 0.2, gain: 0.5, to: 38 });
  }
  count(final = false) {
    if (final) { this._tone(880, { type: 'square', d: 0.5, gain: 0.14 }); this._tone(1760, { d: 0.6, gain: 0.1 }); }
    else this._tone(440, { type: 'square', d: 0.14, gain: 0.12 });
  }
  cheer(v = 1) {
    this._noise({ a: 0.25, d: 1.4 + v, gain: 0.1 + 0.1 * Math.min(1.5, v), freq: 1300, q: 0.5 });
    this._noise({ a: 0.4, d: 1.2 + v, gain: 0.06 * Math.min(1.5, v), freq: 2600, q: 0.8, rate: 1.3 });
  }
  finish(rank = 'B') {
    const seq = rank === 'S' || rank === 'A' ? [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568] : [392, 523.25, 659.25, 783.99];
    seq.forEach((f, i) => { this._tone(f, { type: 'triangle', t: i * 0.11, d: 0.5, gain: 0.16 }); this._tone(f / 2, { type: 'sawtooth', t: i * 0.11, d: 0.3, gain: 0.05 }); });
    this.cheer(1.5);
  }

  // ------------------------------------------------------------------ ビート（92 BPM、4 小節ループ）
  startMusic() {
    if (!this.ready || this.music) return;
    const c = this.ctx;
    const st = { step: 0, next: c.currentTime + 0.08, timer: 0 };
    const spb = 60 / 92 / 4;                                     // 16 分音符
    const chords = [[57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 65], [52, 55, 59, 62]];   // Am7 Fmaj7 G7 Em7
    const bass = [45, 41, 43, 40];
    const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400;
    lp.connect(this.musicBus);
    st.lp = lp;
    const kick = (t) => { const o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.14); this._env(g, t, 0.003, 0.7, 0.22); o.connect(g); g.connect(this.musicBus); o.start(t); o.stop(t + 0.3); };
    const noiseHit = (t, d, gain, freq, type = 'highpass') => { const s = c.createBufferSource(); s.buffer = this.noise; const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; const g = c.createGain(); this._env(g, t, 0.002, gain, d); s.connect(f); f.connect(g); g.connect(this.musicBus); s.start(t, Math.random()); s.stop(t + d + 0.05); };
    const note = (t, m, d, gain, type = 'triangle') => { const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = hz(m); this._env(g, t, 0.012, gain, d); o.connect(g); g.connect(lp); o.start(t); o.stop(t + d + 0.05); };
    const tick = () => {
      while (st.next < c.currentTime + 0.25) {
        const s = st.step % 64, bar = Math.floor(s / 16), b = s % 16, t = st.next + (b % 2 ? spb * 0.14 : 0);   // 少しスウィング
        const hot = this.intensity;
        if (b === 0 || b === 10 || (b === 7 && bar % 2 === 1)) kick(t);
        if (b === 4 || b === 12) { noiseHit(t, 0.16, 0.3, 1700, 'bandpass'); note(t, 50, 0.08, 0.12, 'triangle'); }
        if (b % 2 === 0 || hot > 0.5) noiseHit(t, 0.035, b % 4 === 2 ? 0.1 : 0.06, 7000);
        if (b === 0 || b === 6 || b === 11) note(t, bass[bar] + (b === 11 ? 7 : 0), 0.26, 0.26, 'sawtooth');
        if (b === 0 || b === 9) for (const m of chords[bar]) note(t, m + 12, b === 0 ? 0.7 : 0.3, 0.05, 'triangle');
        if (hot > 0.3 && (b === 2 || b === 5 || b === 8 || b === 14)) note(t, chords[bar][(s * 7) % 4] + 24, 0.14, 0.05 + hot * 0.03, 'square');
        st.next += spb; st.step++;
      }
    };
    st.timer = setInterval(tick, 60);
    tick();
    this.music = st;
    this.musicBus.gain.setTargetAtTime(0.5, c.currentTime, 0.4);
  }
  stopMusic() {
    if (!this.music) return;
    clearInterval(this.music.timer);
    this.music = null;
    if (this.ctx) this.musicBus.gain.setTargetAtTime(0, this.ctx.currentTime, 0.3);
  }
  /** 0..1: コンボが伸びるほどハットが細かくなり、上で鳴る音が増える */
  setIntensity(v) { this.intensity = v; if (this.music && this.ctx) this.music.lp.frequency.setTargetAtTime(1800 + v * 5000, this.ctx.currentTime, 0.3); }
  /** 空中ではビートをこもらせる（着地で戻る） */
  duck(on) { if (this.ctx && this.musicBus && this.music) this.musicBus.gain.setTargetAtTime(on ? 0.3 : 0.5, this.ctx.currentTime, 0.08); }
}
