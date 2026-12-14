// Gait → sound, for the foot-height lesson. Decides how the foot should sound; sound.js plays it.
// Kept free of Web Audio so the mapping can be tested.
//
// Two things can be heard, and they never overlap: while the foot is in the air a sine wave follows its
// height, and at each landing a short note tells the angle the foot came down at.

import { clamp } from './vec.js';

/** Lesson steps that are sonified. */
export const SONIFY_STEPS = Object.freeze(['d3']);

export const HEIGHT_SOUND = Object.freeze({
  groundHz: 196, // G3 at the floor
  // One octave per 12 cm keeps the whole range where small speakers and ears work well: an ordinary step
  // (about 11 cm) reaches 370 Hz, the lesson's 20 cm target 620 Hz and a march at 31 cm 1170 Hz.
  octaveM: 0.12,
  silentBelowM: 0.01, // on the ground, and for the last centimetre of a landing, there is no tone
  fullAtM: 0.04,
  maxM: 0.40, // higher than this sounds the same (about 1980 Hz)
  gain: 0.5,
});

export const STRIKE_SOUND = Object.freeze({
  flatHz: 392, // G4 for a foot that lands flat
  octaveDeg: 24, // toes up by 24° is an octave higher; toes down is lower
  minDeg: -20,
  maxDeg: 40,
  gain: 0.2,
});

/**
 * The continuous voice: higher the higher the foot is, silent while it stands.
 * @param {number} heightM height of the foot above the floor [m]
 * @param {boolean} [stance] the foot is standing still
 * @returns {{ freq: number, gain: number }}
 */
export function heightVoice(heightM, stance = false) {
  const s = HEIGHT_SOUND;
  if (!Number.isFinite(heightM)) return { freq: s.groundHz, gain: 0 };
  const h = clamp(heightM, 0, s.maxM);
  const lift = clamp((h - s.silentBelowM) / (s.fullAtM - s.silentBelowM), 0, 1);
  return { freq: s.groundHz * 2 ** (h / s.octaveM), gain: stance ? 0 : s.gain * lift };
}

/**
 * The note of one landing: higher the more the toes point up when the foot meets the floor.
 * @param {number} strikeDeg foot strike angle [°], toes up positive
 * @returns {{ freq: number, gain: number } | null} null when the angle is not known
 */
export function strikeNote(strikeDeg) {
  const s = STRIKE_SOUND;
  if (!Number.isFinite(strikeDeg)) return null;
  return { freq: s.flatHz * 2 ** (clamp(strikeDeg, s.minDeg, s.maxDeg) / s.octaveDeg), gain: s.gain };
}

/**
 * Tells when a landing should be heard, for a list of strides that grows as the foot walks (live) or as
 * the replay cursor moves. A new list, a rewind or a jump over several strides makes no sound.
 */
export function createLandingWatch() {
  let source = null, count = 0;
  /**
   * @param {unknown} key identifies the walk being shown
   * @param {number} landed how many of its strides have landed by now
   * @returns {boolean} exactly one more stride landed since the last call
   */
  return (key, landed) => {
    const one = key === source && landed === count + 1;
    source = key; count = landed;
    return one;
  };
}
