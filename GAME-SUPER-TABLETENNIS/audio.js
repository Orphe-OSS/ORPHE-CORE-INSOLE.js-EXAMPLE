// audio.js — 音はすべて Web Audio で合成する（音源ファイルなし）。
//   打球音（ラケット）・台の音・ネット・床・素振り、アリーナの残響、歓声と拍手、ビートの効いた BGM。
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export function createAudio() {
  let ctx = null, master, sfx, music, crowd, verb, verbSend, noiseBuf, pinkBuf;
  let enabled = true, bed = null, bedGain = null, seq = null;
  const api = {};

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try { ctx = new AC({ latencyHint: 'interactive' }); } catch (e) { return false; }
    master = ctx.createGain(); master.gain.value = enabled ? 0.9 : 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 18; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.2;
    master.connect(comp); comp.connect(ctx.destination);
    sfx = ctx.createGain(); sfx.gain.value = 1.0; sfx.connect(master);
    music = ctx.createGain(); music.gain.value = 0.0; music.connect(master);
    crowd = ctx.createGain(); crowd.gain.value = 0.9; crowd.connect(master);
    // ノイズ
    const n = ctx.sampleRate * 2;
    noiseBuf = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    pinkBuf = ctx.createBuffer(2, ctx.sampleRate * 4, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const p = pinkBuf.getChannelData(c); let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < p.length; i++) { const w = Math.random() * 2 - 1; b0 = 0.997 * b0 + w * 0.03; b1 = 0.985 * b1 + w * 0.06; b2 = 0.95 * b2 + w * 0.12; p[i] = (b0 + b1 + b2) * 0.9; }
    }
    // アリーナの残響（ノイズを減衰させたインパルス）
    const len = Math.floor(ctx.sampleRate * 1.6);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const v = ir.getChannelData(c);
      for (let i = 0; i < len; i++) { const t = i / len; v[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 2.6) * (i < 600 ? i / 600 : 1); }
    }
    verb = ctx.createConvolver(); verb.buffer = ir;
    verbSend = ctx.createGain(); verbSend.gain.value = 0.2;
    const verbOut = ctx.createGain(); verbOut.gain.value = 0.55;
    sfx.connect(verbSend); verbSend.connect(verb); verb.connect(verbOut); verbOut.connect(master);
    return true;
  }
  const now = () => ctx.currentTime;

  function env(g, t, a, peak, dTime, curve = 'exp') {
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    if (curve === 'exp') g.gain.exponentialRampToValueAtTime(0.0001, t + a + dTime); else g.gain.linearRampToValueAtTime(0.0001, t + a + dTime);
  }
  function out(pan = 0, dest = sfx) {
    const g = ctx.createGain();
    if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); g.connect(p); p.connect(dest); } else g.connect(dest);
    return g;
  }
  function tone(type, f0, f1, t, dur, peak, pan = 0, dest = sfx, attack = 0.002) {
    const o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = out(pan, dest); env(g, t, attack, peak, dur);
    o.connect(g); o.start(t); o.stop(t + dur + attack + 0.05);
    return o;
  }
  function noise(t, dur, peak, { type = 'bandpass', f = 2000, f1 = 0, q = 1, pan = 0, dest = sfx, attack = 0.001, buf = null } = {}) {
    const s = ctx.createBufferSource(); s.buffer = buf || noiseBuf; s.loop = true;
    const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
    if (f1) fl.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = out(pan, dest); env(g, t, attack, peak, dur);
    s.connect(fl); fl.connect(g); s.start(t, Math.random() * 1.5); s.stop(t + dur + attack + 0.05);
  }

  // ---------------------------------------------------------------- 打球・台・ネット
  /** ラケットの打球音。power 0..1、kind 'drive'|'flat'|'cut'|'smash'|'pop'|'serve'、near = 自分の打球か */
  api.hit = ({ power = 0.6, kind = 'flat', pan = 0, near = true } = {}) => {
    if (!ensure()) return;
    const t = now(), v = (near ? 1 : 0.62) * (0.5 + 0.6 * power);
    const f = (near ? 1250 : 1120) * (0.92 + 0.22 * power) * (kind === 'cut' ? 0.8 : 1) * (0.97 + Math.random() * 0.06);
    tone('sine', f, f * 0.62, t, 0.05, 0.6 * v, pan);
    tone('triangle', f * 2.02, f * 1.3, t, 0.022, 0.24 * v, pan);
    noise(t, 0.014, 0.75 * v, { f: 3600, q: 0.9, pan });
    tone('sine', 210, 95, t, 0.07, 0.34 * v * power, pan);
    if (kind === 'cut') noise(t, 0.085, 0.3 * v, { f: 5200, f1: 2600, q: 1.4, pan });
    if (kind === 'drive') noise(t, 0.05, 0.22 * v, { f: 2400, f1: 5200, q: 1.6, pan });
    if (kind === 'smash') {
      noise(t, 0.045, 1.0 * v, { type: 'highpass', f: 1800, q: 0.5, pan });
      tone('sine', 150, 48, t, 0.22, 0.9 * v, pan);
      tone('square', f * 0.5, f * 0.2, t, 0.05, 0.16 * v, pan);
      noise(t + 0.02, 0.5, 0.12 * v, { f: 900, f1: 300, q: 0.6, pan });
    }
  };
  /** 台で弾む音。vn = ぶつかる速さ [m/s]、near = 自分のコートか */
  api.table = ({ vn = 2, near = true, pan = 0 } = {}) => {
    if (!ensure()) return;
    const t = now(), v = clamp(vn / 4.5, 0.08, 1) * (near ? 0.85 : 0.5);
    const f = (near ? 860 : 780) * (0.96 + Math.random() * 0.08);
    tone('sine', f, f * 0.78, t, 0.035, 0.75 * v, pan);
    tone('sine', f * 2.4, f * 2.0, t, 0.012, 0.2 * v, pan);
    noise(t, 0.008, 0.5 * v, { f: 2300, q: 1.1, pan });
    tone('sine', 190, 150, t, 0.05, 0.16 * v, pan);
  };
  api.net = (speed = 5, pan = 0, cord = false) => {
    if (!ensure()) return;
    const t = now(), v = clamp(speed / 10, 0.15, 1);
    if (cord) { tone('sine', 1500, 1100, t, 0.03, 0.35 * v, pan); noise(t, 0.05, 0.3 * v, { f: 2600, q: 2, pan }); return; }
    noise(t, 0.16, 0.6 * v, { type: 'lowpass', f: 1100, f1: 350, q: 0.7, pan });
    tone('sine', 120, 70, t, 0.12, 0.3 * v, pan);
    for (let i = 1; i < 4; i++) noise(t + i * 0.03, 0.02, 0.1 * v / i, { f: 1800, q: 2, pan });
  };
  api.floor = (vn = 2, pan = 0) => {
    if (!ensure()) return;
    const t = now(), v = clamp(vn / 4, 0.06, 0.8);
    tone('sine', 520, 380, t, 0.03, 0.5 * v, pan);
    noise(t, 0.012, 0.3 * v, { type: 'lowpass', f: 1500, pan });
  };
  api.swish = (power = 0.5, pan = 0) => {
    if (!ensure()) return;
    noise(now(), 0.13 + 0.05 * power, 0.14 + 0.16 * power, { f: 500, f1: 2600 + 1400 * power, q: 1.3, pan, attack: 0.03 });
  };
  api.toss = () => { if (ensure()) noise(now(), 0.12, 0.06, { f: 900, f1: 2200, q: 1.5, attack: 0.04 }); };
  /** 踏み込み（2 台目の CORE・Shift） */
  api.step = () => { if (!ensure()) return; const t = now(); tone('sine', 110, 55, t, 0.12, 0.7); noise(t, 0.03, 0.3, { type: 'lowpass', f: 700 }); };

  // ---------------------------------------------------------------- 観客
  function startBed() {
    if (bed || !ensure()) return;
    bed = ctx.createBufferSource(); bed.buffer = pinkBuf; bed.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 520; bp.Q.value = 0.5;
    bedGain = ctx.createGain(); bedGain.gain.value = 0.0;
    bed.connect(bp); bp.connect(bedGain); bedGain.connect(crowd); bed.start();
  }
  /** 会場のざわめきの大きさ（0..1）。ラリーが続くほど上げる */
  api.setBed = (level) => { startBed(); if (bedGain) bedGain.gain.setTargetAtTime(0.05 + 0.2 * clamp(level, 0, 1), now(), 0.35); };
  function voices(t, dur, level, up = true) {
    for (let i = 0; i < 6; i++) {
      const o = ctx.createOscillator(); o.type = 'sawtooth';
      const f = 170 + Math.random() * 260;
      o.frequency.setValueAtTime(f, t);
      o.frequency.linearRampToValueAtTime(f * (up ? 1.25 + Math.random() * 0.4 : 0.72), t + dur * 0.7);
      const fl = ctx.createBiquadFilter(); fl.type = 'bandpass'; fl.frequency.value = 700 + Math.random() * 700; fl.Q.value = 2.2;
      const g = out((Math.random() - 0.5) * 1.6, crowd);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.05 * level, t + 0.12 + Math.random() * 0.1); g.gain.exponentialRampToValueAtTime(0.0001, t + dur * (0.7 + Math.random() * 0.3));
      o.connect(fl); fl.connect(g); o.start(t); o.stop(t + dur + 0.1);
    }
  }
  function claps(t, dur, level) {
    const n = Math.floor(50 * dur * level) + 10;
    for (let i = 0; i < n; i++) {
      const u = Math.pow(Math.random(), 1.6);
      noise(t + 0.05 + u * dur, 0.014, 0.1 * level * (1 - u * 0.7), { f: 1300 + Math.random() * 1500, q: 1.2, pan: (Math.random() - 0.5) * 1.8, dest: crowd });
    }
  }
  /** 歓声。level 0..1 */
  api.cheer = (level = 0.6) => {
    if (!ensure()) return;
    const t = now(), dur = 1.2 + 1.6 * level;
    noise(t, dur, 0.34 * level, { f: 700, f1: 1500, q: 0.5, dest: crowd, attack: 0.14, buf: pinkBuf });
    noise(t, dur * 0.8, 0.14 * level, { type: 'highpass', f: 2500, q: 0.4, dest: crowd, attack: 0.2 });
    voices(t, dur, level, true);
    claps(t, dur, level);
  };
  /** どよめき（「おおっ」/ ため息） */
  api.ooh = (level = 0.5, up = true) => {
    if (!ensure()) return;
    const t = now();
    noise(t, 0.7, 0.16 * level, { f: up ? 500 : 700, f1: up ? 1100 : 380, q: 0.7, dest: crowd, attack: 0.1, buf: pinkBuf });
    voices(t, 0.8, level * 0.8, up);
  };

  // ---------------------------------------------------------------- UI・ジングル
  api.click = () => { if (ensure()) tone('triangle', 880, 1320, now(), 0.06, 0.2); };
  api.count = (go = false) => {
    if (!ensure()) return;
    const t = now();
    if (go) { tone('square', 880, 880, t, 0.32, 0.16); tone('triangle', 1760, 1760, t, 0.4, 0.2); noise(t, 0.3, 0.12, { type: 'highpass', f: 5000 }); }
    else { tone('triangle', 660, 660, t, 0.12, 0.26); }
  };
  api.chance = () => { if (!ensure()) return; const t = now(); tone('triangle', 1320, 1320, t, 0.07, 0.16); tone('triangle', 1980, 1980, t + 0.07, 0.12, 0.16); };
  api.quality = (q) => {
    if (!ensure()) return;
    const t = now();
    if (q === 'perfect') { tone('triangle', 1568, 1568, t, 0.09, 0.14); tone('triangle', 2349, 2349, t + 0.05, 0.16, 0.12); }
  };
  api.point = (win) => {
    if (!ensure()) return;
    const t = now();
    const notes = win ? [523.25, 659.25, 783.99, 1046.5] : [392, 349.23, 293.66];
    notes.forEach((f, i) => { tone('triangle', f, f, t + i * 0.085, 0.22, 0.2); tone('sine', f * 2, f * 2, t + i * 0.085, 0.16, 0.06); });
  };
  api.fanfare = (win) => {
    if (!ensure()) return;
    const t = now();
    const seqN = win ? [[523.25, 0], [659.25, 0.14], [783.99, 0.28], [1046.5, 0.42], [987.77, 0.7], [1046.5, 0.84], [1318.5, 0.98]] : [[440, 0], [392, 0.22], [349.23, 0.44], [293.66, 0.7]];
    for (const [f, d] of seqN) { tone('sawtooth', f, f, t + d, 0.36, 0.09); tone('triangle', f, f, t + d, 0.5, 0.2); tone('sine', f / 2, f / 2, t + d, 0.5, 0.14); }
    if (win) noise(t + 0.98, 1.2, 0.12, { type: 'highpass', f: 6000, attack: 0.01 });
  };

  // ---------------------------------------------------------------- BGM（16 ステップのシーケンサー）
  const N = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const BARS = [
    { bass: 38, chord: [62, 65, 69, 76] },     // Dm9
    { bass: 34, chord: [62, 65, 69, 70] },     // B♭maj7
    { bass: 41, chord: [60, 65, 69, 72] },     // F
    { bass: 36, chord: [60, 64, 67, 74] },     // C(add9)
  ];
  const ARP = [0, 2, 1, 3, 2, 1, 3, 0, 2, 3, 1, 2, 0, 3, 2, 1];
  const BASS = [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 0];
  function startSeq() {
    if (seq) return;
    seq = { step: 0, next: now() + 0.08, mode: 'title', timer: 0, intensity: 0 };
    const tick = () => {
      if (!ctx || !seq) return;
      const spb = 60 / 124 / 4;
      while (seq.next < now() + 0.14) {
        const s = seq.step % 16, bar = BARS[Math.floor(seq.step / 16) % 4], t = seq.next;
        const full = seq.mode !== 'match', hi = seq.intensity;
        if (s % 4 === 0) { tone('sine', 150, 42, t, 0.16, full ? 0.6 : 0.42, 0, music); }
        if (s % 8 === 4) { noise(t, 0.11, full ? 0.3 : 0.18, { f: 1700, q: 0.8, dest: music }); if (full) tone('triangle', 190, 150, t, 0.08, 0.14, 0, music); }
        if (s % 2 === 1 || (hi > 0.5 && s % 4 === 2)) noise(t, 0.03, (s % 4 === 3 ? 0.12 : 0.07) * (full ? 1 : 0.8), { type: 'highpass', f: 7000, dest: music });
        if (BASS[s]) {
          const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(N(bar.bass + (s === 13 ? 12 : 0)), t);
          const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.setValueAtTime(700 + hi * 500, t); fl.frequency.exponentialRampToValueAtTime(160, t + 0.16); fl.Q.value = 5;
          const g = out(0, music); env(g, t, 0.004, 0.3, 0.2);
          o.connect(fl); fl.connect(g); o.start(t); o.stop(t + 0.3);
        }
        if (full || hi > 0.6) {
          const n = bar.chord[ARP[s]] + (s % 8 === 7 ? 12 : 0);
          tone('square', N(n), N(n), t, 0.11, 0.035, (s % 2 ? 0.4 : -0.4), music);
          tone('triangle', N(n + 12), N(n + 12), t, 0.09, 0.03, (s % 2 ? -0.3 : 0.3), music);
        }
        if (full && s === 0) for (const n of bar.chord) { const o = tone('sawtooth', N(n - 12), N(n - 12), t, spb * 15, 0.018, 0, music, 0.25); o.detune.value = (Math.random() - 0.5) * 24; }
        seq.next += spb; seq.step++;
      }
    };
    seq.timer = setInterval(tick, 40);
    tick();
  }
  /** mode: 'title' | 'match' | 'result' | 'off'。intensity 0..1（マッチポイントで上げる） */
  api.music = (mode, intensity = 0) => {
    if (!ensure()) return;
    if (mode === 'off') { music.gain.setTargetAtTime(0, now(), 0.3); return; }
    startSeq();
    seq.mode = mode; seq.intensity = intensity;
    music.gain.setTargetAtTime(mode === 'match' ? 0.3 + 0.12 * intensity : 0.5, now(), 0.4);
  };
  api.duck = (k = 0.4, dur = 0.5) => { if (!ctx || !music) return; const t = now(); const v = music.gain.value; music.gain.cancelScheduledValues(t); music.gain.setValueAtTime(v * k, t); music.gain.setTargetAtTime(v, t + dur, 0.25); };

  api.unlock = () => ensure();
  api.setEnabled = (on) => { enabled = on; if (ctx) master.gain.setTargetAtTime(on ? 0.9 : 0, now(), 0.05); };
  api.isEnabled = () => enabled;
  return api;
}
