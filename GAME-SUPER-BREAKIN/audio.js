// audio.js — Web Audio だけで作るブレイクビーツ（100 BPM）、観客、効果音。音源ファイルは使わない。
//
// 曲の時刻はゲーム側の時計（performance.now）が基準。update(nowMs) が少し先までの音符を
// AudioContext の時刻に直して予約する。AudioContext が止まっていてもゲームの拍は進む。

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
export const BPM = 100;
export const BEAT = 60 / BPM;
const S16 = BEAT / 4;

// 2 小節でひとまわりのドラム（16 分 × 32）。数字は強さ。
const KICK = [1, 0, 0, 0, 0, 0, 0.9, 0, 0, 0, 0.8, 0, 0, 0, 0, 0, 1, 0, 0, 0.6, 0, 0, 0.9, 0, 0, 0, 0.8, 0.5, 0, 0, 0, 0];
const SNARE = [0, 0, 0, 0, 1, 0, 0, 0.25, 0, 0.3, 0, 0, 1, 0, 0, 0.2, 0, 0, 0, 0, 1, 0, 0, 0.25, 0, 0.3, 0, 0, 1, 0, 0.3, 0.45];
const HAT = [0.7, 0.2, 0.5, 0.2, 0.7, 0.2, 0.5, 0.3, 0.7, 0.2, 0.5, 0.2, 0.7, 0.2, 0.9, 0.3];
// ベース（4 小節でひとまわり）。[16 分の位置, ルートからの半音, 長さ（16 分）]
const BASS = [[0, 0, 3], [3, 0, 1], [6, 3, 2], [8, 5, 1.5], [10, 0, 2], [13, -2, 1], [14, 0, 2]];
const ROOTS = [40, 40, 45, 38];            // E2, E2, A2, D2
const CHORDS = [[64, 67, 71, 74], [64, 67, 71, 74], [64, 67, 69, 72], [62, 66, 69, 72]];
const STAB = [[2, 0.9], [7, 0.6], [11, 0.8]];
const RIFF = [76, -1, 79, 76, -1, 74, 76, -1, 71, -1, 74, 76, -1, 79, 83, -1];
const PENTA = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22];

export class AudioEngine {
  constructor() {
    this.ctx = null; this.volume = 0.85; this.muted = false;
    this.music = false; this.t0 = 0; this.nextStep = 0; this.intensity = 0.5; this.section = 'off';
    this.hype = 0; this.lastUpdate = 0; this.offset = null;
    try {
      const v = parseFloat(localStorage.getItem('breakin.volume')); if (Number.isFinite(v)) this.volume = Math.min(1, Math.max(0, v));
      this.muted = localStorage.getItem('breakin.muted') === '1';
    } catch { /* storage unavailable */ }
  }
  get ready() { return !!this.ctx && this.ctx.state === 'running'; }

  /** ユーザー操作の中で呼ぶ（ブラウザの自動再生制限のため）。 */
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
    const Ctx = window.AudioContext || window.webkitAudioContext; if (!Ctx) return;
    const ctx = this.ctx = new Ctx({ latencyHint: 'interactive' });
    const g = (v) => { const n = ctx.createGain(); n.gain.value = v; return n; };
    this.master = g(1);
    this.limiter = ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -9; this.limiter.knee.value = 8; this.limiter.ratio.value = 12; this.limiter.attack.value = 0.003; this.limiter.release.value = 0.2;
    this.out = g(this.muted ? 0 : this.volume);
    this.master.connect(this.limiter).connect(this.out).connect(ctx.destination);
    this.reverb = ctx.createConvolver(); this.reverb.buffer = this._impulse(1.6);
    this.revIn = g(1); this.revOut = g(0.3); this.revIn.connect(this.reverb).connect(this.revOut).connect(this.master);
    this.sfx = g(0.95); this.sfx.connect(this.master); this.sfxSend = g(0.25); this.sfx.connect(this.sfxSend).connect(this.revIn);
    this.crowd = g(0.8); this.crowd.connect(this.master);
    // 音楽: [声部] → フィルター（フリーズで閉じる）→ バス
    this.musicBus = g(0);
    this.musicFilter = ctx.createBiquadFilter(); this.musicFilter.type = 'lowpass'; this.musicFilter.frequency.value = 18000; this.musicFilter.Q.value = 0.8;
    this.musicFilter.connect(this.musicBus).connect(this.master);
    this.drum = g(1); this.drum.connect(this.musicFilter);
    this.tone = g(1); this.tone.connect(this.musicFilter);
    this.toneSend = g(0.2); this.tone.connect(this.toneSend).connect(this.revIn);
    this.noiseBuf = this._noise(2);
    // 観客のざわめき（ノイズ 2 本をゆっくり揺らす）
    this.bed = g(0);
    for (const [f, q, lfo] of [[900, 0.7, 0.23], [2100, 0.9, 0.31]]) {
      const src = ctx.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q;
      const a = g(0.5); const l = ctx.createOscillator(); l.frequency.value = lfo; const lg = g(0.3); l.connect(lg).connect(a.gain); l.start();
      src.connect(bp).connect(a).connect(this.bed); src.start();
    }
    this.bed.connect(this.crowd);
    // 回転の風切り音
    this.spinGain = g(0);
    this.spinBP = ctx.createBiquadFilter(); this.spinBP.type = 'bandpass'; this.spinBP.frequency.value = 700; this.spinBP.Q.value = 2.2;
    const ss = ctx.createBufferSource(); ss.buffer = this.noiseBuf; ss.loop = true; ss.connect(this.spinBP).connect(this.spinGain).connect(this.sfx); ss.start();
    this.spinLfo = ctx.createOscillator(); this.spinLfo.frequency.value = 1.5; const sl = g(420); this.spinLfo.connect(sl).connect(this.spinBP.frequency); this.spinLfo.start();
  }
  _noise(sec) {
    const ctx = this.ctx, b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * sec), ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  _impulse(sec) {
    const ctx = this.ctx, n = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2.6) * (i < 600 ? i / 600 : 1); }
    return b;
  }
  setVolume(v) { this.volume = v; if (this.out) this.out.gain.value = this.muted ? 0 : v; try { localStorage.setItem('breakin.volume', String(v)); } catch { /* ignore */ } }
  setMuted(m) { this.muted = m; if (this.out) this.out.gain.value = m ? 0 : this.volume; try { localStorage.setItem('breakin.muted', m ? '1' : '0'); } catch { /* ignore */ } }

  // ---------------------------------------------------------------- voices
  _env(node, t, a, peak, d, end = 0.0001) { node.gain.setValueAtTime(0.0001, t); node.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a); node.gain.exponentialRampToValueAtTime(end, t + a + d); }
  _osc(type, f, t, dur, dest, peak, a = 0.004) {
    const ctx = this.ctx, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); this._env(g, t, a, peak, dur);
    o.connect(g).connect(dest); o.start(t); o.stop(t + a + dur + 0.05);
    return o;
  }
  _nz(t, dur, dest, peak, type, f, q = 0.8, a = 0.002) {
    const ctx = this.ctx, s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = this.noiseBuf; s.loop = true; fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
    this._env(g, t, a, peak, dur); s.connect(fl).connect(g).connect(dest); s.start(t, Math.random()); s.stop(t + a + dur + 0.05);
    return fl;
  }
  kick(t, v = 1) { const o = this._osc('sine', 150, t, 0.26, this.drum, 1.0 * v, 0.002); o.frequency.exponentialRampToValueAtTime(46, t + 0.11); this._nz(t, 0.02, this.drum, 0.3 * v, 'lowpass', 2400); }
  snare(t, v = 1) { this._nz(t, 0.16, this.drum, 0.62 * v, 'bandpass', 1900, 0.6); this._nz(t, 0.09, this.drum, 0.3 * v, 'highpass', 5200); const o = this._osc('triangle', 215, t, 0.1, this.drum, 0.4 * v, 0.002); o.frequency.exponentialRampToValueAtTime(160, t + 0.08); }
  hat(t, v = 1, open = false) { this._nz(t, open ? 0.2 : 0.035, this.drum, 0.2 * v, 'highpass', 7800, 0.7, 0.001); }
  bass(t, midi, len) {
    const ctx = this.ctx, o = ctx.createOscillator(), o2 = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'sawtooth'; o2.type = 'sine'; o.frequency.value = mtof(midi); o2.frequency.value = mtof(midi - 12) * 2;
    f.type = 'lowpass'; f.Q.value = 5; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(180, t + len * 0.8);
    this._env(g, t, 0.006, 0.5, len);
    o.connect(f); o2.connect(f); f.connect(g).connect(this.tone); o.start(t); o2.start(t); o.stop(t + len + 0.1); o2.stop(t + len + 0.1);
  }
  stab(t, notes, v = 1) {
    const ctx = this.ctx, f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = 'lowpass'; f.Q.value = 3; f.frequency.setValueAtTime(3600, t); f.frequency.exponentialRampToValueAtTime(700, t + 0.16);
    this._env(g, t, 0.005, 0.11 * v, 0.2); f.connect(g).connect(this.tone);
    for (const m of notes) for (const det of [-7, 7]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = det; o.connect(f); o.start(t); o.stop(t + 0.3); }
  }
  blip(t, midi, v = 1, dest = this.tone, type = 'square', dur = 0.09) {
    const ctx = this.ctx, o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = type; o.frequency.value = mtof(midi); f.type = 'lowpass'; f.frequency.value = 2600; f.Q.value = 2;
    this._env(g, t, 0.003, 0.09 * v, dur); o.connect(f).connect(g).connect(dest); o.start(t); o.stop(t + dur + 0.08);
  }

  // ---------------------------------------------------------------- music transport
  /** t0Ms: 1 拍目の時刻（performance.now 基準）。 */
  startMusic(t0Ms, section = 'battle', countSteps = 0) {
    this.music = true; this.t0 = t0Ms; this.nextStep = 0; this.section = section; this.offset = null; this.countSteps = countSteps;
    if (this.ctx) { const t = this.ctx.currentTime; this.musicBus.gain.cancelScheduledValues(t); this.musicBus.gain.setTargetAtTime(0.78, t, 0.05); this.musicFilter.frequency.setTargetAtTime(18000, t, 0.05); }
  }
  stopMusic(fade = 0.3) { this.music = false; if (this.ctx) this.musicBus.gain.setTargetAtTime(0, this.ctx.currentTime, fade / 3); }
  /** フリーズ中は音楽をこもらせる（0 = 開、1 = 閉）。 */
  setFilter(k) { if (this.ctx) this.musicFilter.frequency.setTargetAtTime(k > 0 ? 520 : 18000, this.ctx.currentTime, k > 0 ? 0.03 : 0.12); }
  setHype(h) { this.hype = h; if (this.ctx) this.bed.gain.setTargetAtTime(0.05 + 0.3 * h, this.ctx.currentTime, 0.3); }
  /** 回転の風切り音。level 0..1, rate = 回転数/秒。 */
  setSpin(level, rate = 1.4) { if (!this.ctx) return; const t = this.ctx.currentTime; this.spinGain.gain.setTargetAtTime(0.5 * level, t, 0.06); this.spinLfo.frequency.setTargetAtTime(Math.max(0.3, rate), t, 0.1); }

  /** 毎フレーム呼ぶ。少し先の音符を予約する。 */
  update(nowMs) {
    const ctx = this.ctx; if (!ctx || ctx.state !== 'running') { this.lastUpdate = nowMs; return; }
    const dt = Math.min(1.5, (nowMs - this.lastUpdate) / 1000 || 0.016); this.lastUpdate = nowMs;
    if (!this.music) return;
    // ゲームの時計と AudioContext の時計の差。大きくずれたら取り直す
    const cur = ctx.currentTime - nowMs / 1000;
    if (this.offset === null || Math.abs(cur - this.offset) > 0.04) this.offset = cur;
    // 出力の遅れ（スピーカーから実際に鳴るまで）の分だけ早めに予約して、聞こえるビートを画面のビートにそろえる
    const lat = Math.min(0.25, Math.max(0, ctx.outputLatency || ctx.baseLatency || 0));
    const look = Math.min(1.2, Math.max(0.14, dt * 2.5)) + lat;
    const lastStep = Math.floor(((nowMs - this.t0) / 1000 + look) / S16);
    if (this.nextStep < lastStep - 16) this.nextStep = lastStep - 1;      // 長く止まっていた分は鳴らさない
    for (; this.nextStep <= lastStep; this.nextStep++) {
      const k = this.nextStep; if (k < 0) continue;
      const swing = (k % 2) ? S16 * 0.12 : 0;
      const t = (this.t0 / 1000 + k * S16 + swing) + this.offset - lat;
      if (t < ctx.currentTime - 0.02) continue;
      this._step(k, Math.max(t, ctx.currentTime));
    }
  }
  _step(k, t) {
    // カウントイン（曲の前の countSteps 個の 16 分はハイハットだけ）
    if (k < (this.countSteps || 0)) { const c = k % 16; if (c % 4 === 0) this.hat(t, 0.8); else if (c % 2 === 0) this.hat(t, 0.3); return; }
    k -= (this.countSteps || 0);
    const s32 = k % 32, s16 = k % 16, bar = Math.floor(k / 16), I = this.intensity, sec = this.section;
    if (sec === 'count') { if (s16 % 4 === 0) this.hat(t, 0.8); if (s16 % 2 === 0) this.hat(t, 0.3); return; }
    const fill = sec === 'battle' && (bar % 4 === 3) && s16 >= 12;
    if (KICK[s32]) this.kick(t, KICK[s32]);
    if (SNARE[s32]) this.snare(t, SNARE[s32]);
    if (fill && s16 % 1 === 0) this.snare(t, 0.35 + 0.15 * (s16 - 12));
    if (HAT[s16]) this.hat(t, HAT[s16] * (0.7 + 0.5 * I), s16 === 14);
    const root = ROOTS[bar % 4];
    for (const [st, semi, len] of BASS) if (st === s16) this.bass(t, root + semi, len * S16 * 0.95);
    if (I > 0.35) for (const [st, v] of STAB) if (st === s16) this.stab(t, CHORDS[bar % 4], v * (0.6 + 0.6 * I));
    if (I > 0.7 && RIFF[s16] > 0 && bar % 2 === 1) this.blip(t, RIFF[s16] + (bar % 4 === 3 ? -2 : 0), 0.8);
    if (I > 0.55 && (s16 === 3 || s16 === 9 || s16 === 15)) this._nz(t, 0.03, this.drum, 0.1, 'bandpass', 3200, 6);   // シェイカー
  }

  // ---------------------------------------------------------------- sfx
  _now() { return this.ctx ? this.ctx.currentTime + 0.004 : 0; }
  /** 足踏み（トップロック）。tier 0 PERFECT / 1 GREAT / 2 GOOD / 3 OFF */
  step(tier) {
    if (!this.ready) return; const t = this._now();
    const o = this._osc('sine', 130, t, 0.1, this.sfx, 0.55, 0.002); o.frequency.exponentialRampToValueAtTime(58, t + 0.08);
    this._nz(t, 0.03, this.sfx, 0.3, 'highpass', 3000);
    if (tier === 0) { this.blip(t, 88, 1.3, this.sfx, 'triangle', 0.22); this.blip(t + 0.04, 95, 1.0, this.sfx, 'triangle', 0.25); }
    else if (tier === 1) this.blip(t, 83, 1.0, this.sfx, 'triangle', 0.16);
    else if (tier === 3) this.blip(t, 46, 1.2, this.sfx, 'square', 0.08);
  }
  /** フットワークの 1 歩。n は連続数（音階が上がっていく）。 */
  footwork(tier, n) {
    if (!this.ready) return; const t = this._now();
    this._nz(t, 0.035, this.sfx, 0.32, 'bandpass', 4200, 2.5);
    const o = this._osc('sine', 180, t, 0.05, this.sfx, 0.3, 0.002); o.frequency.exponentialRampToValueAtTime(90, t + 0.04);
    if (tier <= 1) this.blip(t, 64 + PENTA[n % PENTA.length], tier === 0 ? 1.2 : 0.8, this.sfx, 'triangle', 0.1);
  }
  /** パワームーブの 1 回転。 */
  rotation(n) {
    if (!this.ready) return; const t = this._now();
    const f = this._nz(t, 0.22, this.sfx, 0.4, 'bandpass', 500, 3); f.frequency.exponentialRampToValueAtTime(3400, t + 0.18);
    this.blip(t, 71 + Math.min(12, n * 2), 1.2, this.sfx, 'sawtooth', 0.14);
  }
  /** フリーズが決まった。 */
  freezeHit(tier) {
    if (!this.ready) return; const t = this._now();
    const o = this._osc('sine', 110, t, 0.7, this.sfx, 0.95, 0.003); o.frequency.exponentialRampToValueAtTime(34, t + 0.5);
    this._nz(t, 0.5, this.sfx, 0.45, 'highpass', 4200);
    for (const m of tier === 0 ? [76, 83, 88, 91] : [76, 83]) this.blip(t, m, 1.6, this.sfx, 'triangle', 0.9);
    this.ohh(0.9);
  }
  holdTick(n) { if (!this.ready) return; this.blip(this._now(), 76 + n * 3, 1.0, this.sfx, 'triangle', 0.3); }
  breakFreeze() { if (!this.ready) return; const t = this._now(); const o = this._osc('sawtooth', 300, t, 0.25, this.sfx, 0.25); o.frequency.exponentialRampToValueAtTime(90, t + 0.22); }
  kickSfx() { if (!this.ready) return; const t = this._now(); const f = this._nz(t, 0.14, this.sfx, 0.45, 'bandpass', 900, 2); f.frequency.exponentialRampToValueAtTime(4000, t + 0.1); }
  /** 技が切り替わった（FLOW）。スクラッチ風。 */
  scratch() {
    if (!this.ready) return; const t = this._now();
    for (let i = 0; i < 2; i++) { const f = this._nz(t + i * 0.09, 0.07, this.sfx, 0.4, 'bandpass', i ? 2600 : 900, 4); f.frequency.exponentialRampToValueAtTime(i ? 800 : 3000, t + i * 0.09 + 0.07); }
  }
  count(n) { if (!this.ready) return; const t = this._now(); this.blip(t, n === 0 ? 88 : 76, 2.2, this.sfx, 'square', n === 0 ? 0.5 : 0.16); if (n === 0) this.blip(t, 95, 1.6, this.sfx, 'square', 0.5); }
  click() { if (!this.ready) return; this.blip(this._now(), 84, 1.0, this.sfx, 'triangle', 0.06); }
  /** エアホーン（ラウンド開始・勝敗）。 */
  airhorn(times = 1) {
    if (!this.ready) return; const ctx = this.ctx;
    for (let k = 0; k < times; k++) {
      const t = this._now() + k * 0.22, dur = k === times - 1 ? 0.7 : 0.14;
      const f = ctx.createBiquadFilter(), g = ctx.createGain(); f.type = 'lowpass'; f.frequency.value = 2600; f.Q.value = 1.5;
      this._env(g, t, 0.01, 0.2, dur); f.connect(g).connect(this.sfx);
      for (const m of [70, 74, 77]) for (const d of [-12, 9]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(mtof(m), t); o.frequency.exponentialRampToValueAtTime(mtof(m) * 0.93, t + dur); o.detune.value = d; o.connect(f); o.start(t); o.stop(t + dur + 0.1); }
    }
  }
  /** 観客の歓声。amount 0..1 */
  cheer(amount = 0.6) {
    if (!this.ready) return; const ctx = this.ctx, t = this._now();
    const f = this._nz(t, 0.9 + amount, this.crowd, 0.34 * amount, 'bandpass', 1300, 0.7, 0.12); f.frequency.linearRampToValueAtTime(2300, t + 0.5);
    const n = Math.round(3 + amount * 7);
    for (let i = 0; i < n; i++) {
      const st = t + Math.random() * 0.25, o = ctx.createOscillator(), g = ctx.createGain(), f0 = 420 + Math.random() * 380;
      o.type = 'triangle'; o.frequency.setValueAtTime(f0, st); o.frequency.exponentialRampToValueAtTime(f0 * (1.5 + Math.random() * 0.5), st + 0.3);
      this._env(g, st, 0.06, 0.035 * amount, 0.5 + Math.random() * 0.4); o.connect(g).connect(this.crowd); o.start(st); o.stop(st + 1.2);
    }
  }
  /** 「オーッ」というどよめき。 */
  ohh(amount = 0.7) {
    if (!this.ready) return; const ctx = this.ctx, t = this._now();
    this._nz(t, 1.1, this.crowd, 0.26 * amount, 'bandpass', 700, 1.2, 0.08);
    for (let i = 0; i < 8; i++) {
      const st = t + Math.random() * 0.12, o = ctx.createOscillator(), g = ctx.createGain(), fl = ctx.createBiquadFilter(), f0 = 170 + Math.random() * 150;
      o.type = 'sawtooth'; o.frequency.setValueAtTime(f0 * 0.85, st); o.frequency.linearRampToValueAtTime(f0, st + 0.2); o.frequency.linearRampToValueAtTime(f0 * 0.9, st + 0.9);
      fl.type = 'bandpass'; fl.frequency.value = 520; fl.Q.value = 2.5;
      this._env(g, st, 0.08, 0.1 * amount, 0.9); o.connect(fl).connect(g).connect(this.crowd); o.start(st); o.stop(st + 1.3);
    }
  }
  /** ジャッジ前のドラムロール（sec 秒）。 */
  roll(sec = 1.6) {
    if (!this.ready) return; const t = this._now();
    const n = Math.floor(sec / 0.045);
    for (let i = 0; i < n; i++) this._nz(t + i * 0.045, 0.04, this.sfx, 0.08 + 0.3 * (i / n), 'bandpass', 1900, 0.7);
  }
  voteHit(you) { if (!this.ready) return; const t = this._now(); this.blip(t, you ? 83 : 70, 2.0, this.sfx, 'square', 0.3); const o = this._osc('sine', 120, t, 0.3, this.sfx, 0.7); o.frequency.exponentialRampToValueAtTime(50, t + 0.2); }
  win() { if (!this.ready) return; const t = this._now(); [76, 79, 83, 88, 91, 95].forEach((m, i) => this.blip(t + i * 0.09, m, 2.0, this.sfx, 'square', 0.5)); this.airhorn(3); this.cheer(1); }
  lose() { if (!this.ready) return; const t = this._now(); [67, 64, 60, 55].forEach((m, i) => this.blip(t + i * 0.16, m, 1.6, this.sfx, 'triangle', 0.5)); this.ohh(0.5); }
}
