// audio.js — スタジアムの音をすべて Web Audio で合成する（音源ファイルなし）。
//   観客のざわめき（盛り上がりで音量と明るさが変わる）、歓声、ため息、笛、キック、ネット、ポスト、
//   グローブ、足踏みの太鼓、チャントの太鼓と手拍子、カウントダウン、ファンファーレ。
export function createAudio() {
  let ctx = null, master = null, comp = null, noiseBuf = null;
  let crowdGain = null, crowdLP = null, roarGain = null;
  let muted = false;
  const chant = { on: false, t: 0, step: 0, level: 0 };

  function ensure() {
    if (ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try { ctx = new AC(); } catch (e) { return false; }
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.85;
    comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.2;
    master.connect(comp); comp.connect(ctx.destination);
    // ピンクっぽいノイズ 4 秒（ループ）
    const len = ctx.sampleRate * 4;
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + 0.029591 * w; b1 = 0.985 * b1 + 0.032534 * w; b2 = 0.95 * b2 + 0.048056 * w;
      d[i] = (b0 + b1 + b2 + w * 0.05) * 2.2;
    }
    startCrowd();
    return true;
  }
  function noiseSrc() { const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.loopStart = Math.random() * 2; return s; }

  function startCrowd() {
    // ざわめき: 低めの帯域のノイズに、ゆっくりした揺れ
    const s = noiseSrc();
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 520; bp.Q.value = 0.5;
    crowdLP = ctx.createBiquadFilter(); crowdLP.type = 'lowpass'; crowdLP.frequency.value = 1400;
    crowdGain = ctx.createGain(); crowdGain.gain.value = 0.0;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.23;
    const lfoG = ctx.createGain(); lfoG.gain.value = 0.03;
    lfo.connect(lfoG); lfoG.connect(crowdGain.gain);
    s.connect(bp); bp.connect(crowdLP); crowdLP.connect(crowdGain); crowdGain.connect(master);
    s.start(); lfo.start();
    // 歓声の層: 高めの帯域
    const s2 = noiseSrc();
    const bp2 = ctx.createBiquadFilter(); bp2.type = 'bandpass'; bp2.frequency.value = 1500; bp2.Q.value = 0.7;
    roarGain = ctx.createGain(); roarGain.gain.value = 0;
    s2.connect(bp2); bp2.connect(roarGain); roarGain.connect(master);
    s2.start();
  }

  /** 短いノイズ。f0→f1 のバンドパス。 */
  function noise({ dur = 0.3, f0 = 1000, f1 = f0, q = 1, gain = 0.3, attack = 0.005, type = 'bandpass', when = 0 }) {
    if (!ensure()) return;
    const t = ctx.currentTime + when;
    const s = noiseSrc();
    const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(master);
    s.start(t); s.stop(t + dur + 0.05);
  }
  function tone({ f0 = 440, f1 = f0, dur = 0.2, gain = 0.3, type = 'sine', attack = 0.004, when = 0 }) {
    if (!ensure()) return;
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.05);
  }
  function swell({ dur = 3, peak = 0.5, f0 = 700, f1 = 1700, hold = 0.8, attack = 0.12, when = 0 }) {
    if (!ensure()) return;
    const t = ctx.currentTime + when;
    for (const [mul, q, gm] of [[1, 0.6, 1], [2.1, 0.9, 0.55]]) {
      const s = noiseSrc();
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = q;
      f.frequency.setValueAtTime(f0 * mul, t); f.frequency.exponentialRampToValueAtTime(f1 * mul, t + attack + hold * 0.5);
      f.frequency.exponentialRampToValueAtTime(f0 * mul * 1.1, t + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak * gm, t + attack);
      g.gain.setValueAtTime(peak * gm, t + attack + hold); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f); f.connect(g); g.connect(master);
      s.start(t); s.stop(t + dur + 0.1);
    }
  }
  const drum = (gain = 0.5, when = 0) => { tone({ f0: 120, f1: 42, dur: 0.22, gain, when }); noise({ dur: 0.05, f0: 300, q: 0.6, gain: gain * 0.3, when }); };
  const clap = (gain = 0.2, when = 0) => { noise({ dur: 0.07, f0: 1700, q: 1.2, gain, when }); noise({ dur: 0.05, f0: 2600, q: 2, gain: gain * 0.6, when: when + 0.012 }); };

  return {
    resume() { if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {}); },
    get muted() { return muted; },
    setMuted(m) { muted = m; if (master) master.gain.setTargetAtTime(m ? 0 : 0.85, ctx.currentTime, 0.05); },
    /** 観客の盛り上がり 0..1 */
    setCrowd(level) {
      if (!ctx) return;
      crowdGain.gain.setTargetAtTime(0.07 + level * 0.2, ctx.currentTime, 0.5);
      crowdLP.frequency.setTargetAtTime(1100 + level * 2600, ctx.currentTime, 0.5);
      roarGain.gain.setTargetAtTime(Math.max(0, level - 0.35) * 0.2, ctx.currentTime, 0.6);
    },
    /** チャント（太鼓と手拍子）。level 0..1 で激しくなる。 */
    setChant(on, level = 0) { if (on && !chant.on) { chant.t = 0; chant.step = 0; } chant.on = on; chant.level = level; },
    update(dt) {
      if (!ctx || !chant.on) return;
      chant.t -= dt;
      if (chant.t > 0) return;
      const fast = chant.level > 0.66;
      chant.t += fast ? 0.2 : 0.27;
      // ドン・ドン・ドンドンドン
      const pat = [1, 0, 1, 0, 1, 1, 1, 0][chant.step % 8];
      if (pat) drum(0.22 + chant.level * 0.2);
      if (chant.step % 8 === 4 || chant.step % 8 === 6 || (fast && chant.step % 2 === 0)) clap(0.07 + chant.level * 0.08);
      chant.step++;
    },
    whistle(long = false) {
      if (!ensure()) return;
      const t = ctx.currentTime, dur = long ? 0.9 : 0.36;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.015);
      g.gain.setValueAtTime(0.16, t + dur - 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      const trem = ctx.createOscillator(); trem.frequency.value = 34;
      const tg = ctx.createGain(); tg.gain.value = 0.07;
      trem.connect(tg); tg.connect(g.gain);
      for (const f of [2350, 2480]) { const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f; o.connect(g); o.start(t); o.stop(t + dur + 0.05); }
      g.connect(master); trem.start(t); trem.stop(t + dur + 0.05);
      noise({ dur, f0: 2400, q: 4, gain: 0.05 });
    },
    kick(power = 0.7, superShot = false) {
      const g = 0.45 + power * 0.5;
      tone({ f0: 190 + power * 60, f1: 46, dur: 0.16, gain: g });
      noise({ dur: 0.06, f0: 2600, f1: 700, q: 0.7, gain: g * 0.5 });
      noise({ dur: 0.16, f0: 500, f1: 150, q: 0.5, gain: g * 0.35 });
      if (superShot) { noise({ dur: 0.9, f0: 500, f1: 3200, q: 1.5, gain: 0.18, attack: 0.3 }); tone({ f0: 70, f1: 34, dur: 0.5, gain: 0.5 }); }
    },
    whoosh(power = 0.7) { noise({ dur: 0.5, f0: 500, f1: 2400 + power * 1500, q: 1.3, gain: 0.07 + power * 0.07, attack: 0.2 }); },
    bounce(speed = 3) { tone({ f0: 150, f1: 70, dur: 0.09, gain: Math.min(0.35, 0.05 + speed * 0.03) }); },
    net(speed = 15) {
      const g = Math.min(0.5, 0.14 + speed * 0.014);
      noise({ dur: 0.34, f0: 5200, f1: 1500, q: 0.6, gain: g, type: 'highpass' });
      noise({ dur: 0.2, f0: 900, f1: 300, q: 0.7, gain: g * 0.6 });
    },
    post(speed = 15) {
      const g = Math.min(0.5, 0.2 + speed * 0.012);
      for (const [f, d] of [[640, 0.9], [1510, 0.6], [2370, 0.4], [3460, 0.25]]) tone({ f0: f, f1: f * 0.995, dur: d, gain: g * 0.5, type: 'triangle' });
      noise({ dur: 0.04, f0: 3000, q: 0.5, gain: g });
    },
    save(strong = true) {
      noise({ dur: 0.09, f0: 1100, f1: 500, q: 0.8, gain: strong ? 0.6 : 0.35 });
      tone({ f0: 210, f1: 80, dur: 0.12, gain: 0.45 });
    },
    thud() { tone({ f0: 130, f1: 55, dur: 0.14, gain: 0.4 }); noise({ dur: 0.08, f0: 600, q: 0.6, gain: 0.2 }); },
    stomp(n = 1) { drum(0.5 + n * 0.08); if (n >= 3) clap(0.25, 0.02); },
    dive() { noise({ dur: 0.28, f0: 400, f1: 1800, q: 1.2, gain: 0.12, attack: 0.1 }); },
    cheer(big = true) { swell({ dur: big ? 4.2 : 2.2, peak: big ? 0.6 : 0.32, hold: big ? 1.4 : 0.5 }); if (big) for (let i = 0; i < 6; i++) clap(0.1, 0.5 + i * 0.21); },
    groan() { swell({ dur: 1.9, peak: 0.3, f0: 620, f1: 300, hold: 0.25, attack: 0.08 }); },
    gasp() { swell({ dur: 0.9, peak: 0.22, f0: 500, f1: 1300, hold: 0.1, attack: 0.25 }); },
    beep(high = false) { tone({ f0: high ? 1320 : 660, dur: high ? 0.5 : 0.16, gain: 0.2, type: 'triangle' }); },
    blip() { tone({ f0: 880, f1: 1320, dur: 0.07, gain: 0.12, type: 'triangle' }); },
    shatter() { for (let i = 0; i < 7; i++) tone({ f0: 1800 + Math.random() * 3200, dur: 0.25 + Math.random() * 0.3, gain: 0.09, type: 'triangle', when: i * 0.018 }); noise({ dur: 0.25, f0: 6000, q: 0.5, gain: 0.25, type: 'highpass' }); },
    boom() { tone({ f0: 90, f1: 30, dur: 0.6, gain: 0.35 }); noise({ dur: 0.7, f0: 1800, f1: 400, q: 0.4, gain: 0.14, attack: 0.02 }); },
    fanfare(win = true) {
      const seq = win ? [523, 659, 784, 1047, 784, 1047, 1319] : [523, 494, 440, 392];
      seq.forEach((f, i) => {
        tone({ f0: f, dur: i === seq.length - 1 ? 0.9 : 0.22, gain: 0.14, type: 'sawtooth', when: i * 0.14 });
        tone({ f0: f / 2, dur: 0.3, gain: 0.12, type: 'triangle', when: i * 0.14 });
      });
    },
  };
}
