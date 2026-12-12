// Synthesized sound, no audio files: a tick when the foot comes to rest, a chime when a mission is cleared,
// and the "gait voice" of the foot-height lesson — one sine wave that follows the foot while it is in the air
// and a short note for each landing (sonify.js decides their pitch and loudness).

const VOICE_VOLUME = 0.3;
const GLIDE_S = 0.035; // how quickly the voice follows its target: fast enough to feel direct, slow enough not to click
const WATCHDOG_S = 0.3; // no update for this long (tab in the background, page stuck): the voice fades by itself
const SETTLED_S = 0.15; // a voice silent for this long has really faded: its next note may start at once

export function createSound() {
  let context = null;
  let enabled = true; // tick and chime
  let sonifyEnabled = true; // the gait voice and the landing note
  let voice = null; // { osc, amp, quietSince } once the gait voice is first needed

  /** Only ever called from a click or a key press: browsers refuse audio that starts without one. */
  function ensureContext() {
    const Ctor = window.AudioContext ?? window.webkitAudioContext;
    if (!Ctor) return false;
    context ??= new Ctor();
    // 'suspended' before the first click, 'interrupted' after a phone call on iOS
    if (context.state !== 'running') context.resume().catch(() => {});
    return true;
  }

  function tone(frequency, start, duration, gain, type = 'sine') {
    const osc = context.createOscillator();
    const amp = context.createGain();
    osc.type = type;
    osc.frequency.value = frequency;
    amp.gain.setValueAtTime(0, start);
    amp.gain.linearRampToValueAtTime(gain, start + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(amp).connect(context.destination);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  const ready = () => enabled && ensureContext();
  const running = () => context?.state === 'running';

  function buildVoice() {
    const osc = context.createOscillator();
    const amp = context.createGain();
    const master = context.createGain();
    osc.type = 'sine';
    amp.gain.value = 0;
    master.gain.value = VOICE_VOLUME;
    osc.connect(amp).connect(master).connect(context.destination);
    osc.start();
    voice = { osc, amp, quietSince: -Infinity };
  }

  /**
   * Call once per animation frame with the voice from sonify.js (or null for silence).
   * Does nothing until a click has unlocked audio, so it never starts sound on its own.
   * @param {{ freq: number, gain: number } | null} target
   */
  function follow(target) {
    if (!running()) return;
    const wanted = sonifyEnabled ? target : null;
    // anything that is not a number is silence: Web Audio throws on NaN
    const gain = wanted && Number.isFinite(wanted.freq) && Number.isFinite(wanted.gain) ? Math.max(0, wanted.gain) : 0;
    if (!voice) {
      if (!gain) return;
      buildVoice();
    }
    const now = context.currentTime;
    if (gain > 0) {
      const pitch = voice.osc.frequency;
      pitch.cancelScheduledValues(now);
      // a voice that has faded out starts on its note; one that can still be heard glides to it
      if (voice.quietSince !== null && now - voice.quietSince > SETTLED_S) pitch.setValueAtTime(wanted.freq, now);
      else pitch.setTargetAtTime(wanted.freq, now, GLIDE_S);
    }
    const level = voice.amp.gain;
    level.cancelScheduledValues(now);
    level.setTargetAtTime(gain, now, GLIDE_S);
    if (gain > 0) level.setTargetAtTime(0, now + WATCHDOG_S, 0.08);
    if (gain > 0) voice.quietSince = null;
    else voice.quietSince ??= now;
  }

  /**
   * A short plucked note, for a landing.
   * @param {{ freq: number, gain: number } | null} note from sonify.js
   */
  function pluck(note) {
    if (!sonifyEnabled || !running() || !note || !Number.isFinite(note.freq)) return;
    const t = context.currentTime;
    tone(note.freq, t, 0.32, note.gain, 'triangle');
    tone(note.freq * 2, t, 0.12, note.gain * 0.35); // a little brightness at the attack
  }

  return {
    get enabled() { return enabled; },
    set enabled(value) { enabled = Boolean(value); },
    get sonifyEnabled() { return sonifyEnabled; },
    set sonifyEnabled(value) { sonifyEnabled = Boolean(value); },
    /** Call from a click so the browser allows audio later. */
    unlock() { if (enabled || sonifyEnabled) ensureContext(); },
    chime() {
      if (!ready()) return;
      const t = context.currentTime;
      tone(784, t, 0.35, 0.16);
      tone(1175, t + 0.1, 0.5, 0.16);
      tone(1568, t + 0.2, 0.7, 0.1);
    },
    tick() {
      if (!ready()) return;
      tone(520, context.currentTime, 0.07, 0.06, 'triangle');
    },
    follow,
    pluck,
  };
}
