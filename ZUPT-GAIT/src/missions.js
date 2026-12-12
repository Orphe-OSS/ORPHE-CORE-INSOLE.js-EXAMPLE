// Live missions listen to individual frames. The gait lessons use a whole captured walk,
// so the learner can put the foot down and look at the result afterwards.
import { clamp } from './vec.js';
import { ZUPT_DEFAULTS } from './zupt.js';

/** Order, view and completion detector for each lesson. */
export const STEPS = Object.freeze([
  { id: 'intro', part: 'intro', view: 'live', mission: null },
  { id: 'a1', part: 'see', view: 'live', mission: 'stand' },
  { id: 'a2', part: 'see', view: 'live', mission: 'walk' },
  { id: 'a3', part: 'see', view: 'lab', mission: 'threshold' },
  { id: 'b1', part: 'drift', view: 'lab', mission: 'integrate' },
  { id: 'b2', part: 'drift', view: 'lab', mission: 'tilt' },
  { id: 'c1', part: 'zupt', view: 'lab', mission: 'zupt' },
  { id: 'c2', part: 'zupt', view: 'lab', mission: 'dedrift' },
  { id: 'd1', part: 'gait', view: 'live', mission: 'strides' },
  { id: 'd2', part: 'gait', view: 'live', mission: 'paces' },
  { id: 'd3', part: 'gait', view: 'live', mission: 'clearance', challenge: true },
  { id: 'd4', part: 'gait', view: 'live', mission: 'loop', challenge: true },
  { id: 'd5', part: 'gait', view: 'live', mission: null },
]);

/** Measurement goals shared by the lesson text and the mission detectors. */
export const TARGETS = Object.freeze({
  standS: 2,
  walkStrides: 6,
  minStrideM: ZUPT_DEFAULTS.minStrideM, // Let someone lift or twist a planted foot without advancing a walking mission.
  captureStrides: 4,
  minMeanStrides: 3,
  paceDifference: 0.20, // fraction of the slower walk's mean speed
  clearanceM: 0.20, // the walker's instep rises about 0.11 m in normal walking and 0.30 m when marching
  loopM: 6,
  loopClosureM: 0.5,
  loopClosureFraction: 0.08,
  tiltDeg: 1,
});

const THRESHOLD = Object.freeze({
  distanceFraction: 0.10, // allow small differences at the start and end of foot-flat
  swingLostFraction: 0.12, // this much of the reference swing marked as standing is visible in the replay
});

/**
 * Compare the two replays of the same measurements. Losing a stop lets drift accumulate.
 * Widening the gate can even merge two stops: look for reference swing time marked as
 * standing before interpreting a smaller stop count. Ignore the rests at either end.
 */
export function judgeThreshold(walk, referenceWalk) {
  if (!referenceWalk.strides.some(countsLanding)) return 'good';
  let swingS = 0;
  let lostS = 0;
  for (let i = 1; i < referenceWalk.n; i++) {
    if (referenceWalk.stance[i]) continue;
    const dt = referenceWalk.t[i] - referenceWalk.t[i - 1];
    swingS += dt;
    if (walk.stance[i]) lostS += dt;
  }
  if (swingS > 0 && lostS / swingS >= THRESHOLD.swingLostFraction) return 'high';
  if (walk.stances < referenceWalk.stances || walk.distance > referenceWalk.distance * (1 + THRESHOLD.distanceFraction)) return 'low';
  if (walk.distance < referenceWalk.distance * (1 - THRESHOLD.distanceFraction)) return 'high';
  return 'good';
}

/** One context per lesson session. Detectors each keep their own progress. */
export function createContext() {
  return {};
}

function visits(actions) {
  const seen = new Set();
  return {
    visit(action) {
      if (actions.includes(action)) seen.add(action);
      return { progress: seen.size / actions.length, info: { seen: [...seen] } };
    },
  };
}

/** Count a landing in the walking lesson only after a stride across the floor. */
export function countsLanding(stride) {
  if (typeof stride.tiny === 'boolean') return !stride.tiny;
  return stride.length >= TARGETS.minStrideM;
}

const DETECTORS = {
  stand: () => ({
    update(frame) {
      return { progress: frame.stanceFor / TARGETS.standS, info: { stanceFor: frame.stanceFor } };
    },
  }),

  walk() {
    let strides = 0;
    return {
      update(frame) {
        if (frame.stride && countsLanding(frame.stride)) strides++;
        return { progress: strides / TARGETS.walkStrides, info: { strides } };
      },
    };
  },

  threshold() {
    const verdicts = ['low', 'high', 'good'];
    const seen = new Set();
    return {
      visit(action) {
        const verdict = action?.verdict;
        if (verdict === 'low' || verdict === 'high') seen.add(verdict);
        if (verdict === 'good' && seen.has('low') && seen.has('high')) seen.add(verdict);
        return { progress: seen.size / verdicts.length, info: { verdict, seen: [...seen] } };
      },
    };
  },

  integrate: () => visits(['played']),
  tilt: () => ({
    visit(action) {
      if (!Number.isFinite(action?.tiltErrorDeg)) return;
      return { progress: action.tiltErrorDeg / TARGETS.tiltDeg, info: { tiltErrorDeg: action.tiltErrorDeg } };
    },
  }),
  zupt: () => visits(['off', 'on']),
  dedrift: () => visits(['raw', 'fixed']),

  strides: () => ({
    capture(walk) {
      const strides = walk.stats.strides;
      return { progress: strides / TARGETS.captureStrides, info: { strides } };
    },
  }),

  paces() {
    let slow = Infinity;
    let fast = 0;
    return {
      capture(walk) {
        const { strides, speed } = walk.stats;
        if (strides < TARGETS.minMeanStrides || !(speed > 0)) return;
        slow = Math.min(slow, speed);
        fast = Math.max(fast, speed);
        // The first walk supplies one half of the task. Either order of paces works.
        const target = slow * (1 + TARGETS.paceDifference);
        const progress = fast >= target ? 1 : (1 + (fast - slow) / (target - slow)) / 2;
        return { progress, info: { speed, slow, fast } };
      },
    };
  },

  clearance: () => ({
    capture(walk) {
      const { strides, clearance } = walk.stats;
      const progress = Math.min(strides / TARGETS.minMeanStrides, (clearance ?? 0) / TARGETS.clearanceM);
      return { progress, info: { strides, clearance } };
    },
  }),

  loop: () => ({
    capture(walk) {
      const distance = walk.distance;
      const limit = Math.max(TARGETS.loopClosureM, distance * TARGETS.loopClosureFraction);
      const closure = walk.closure;
      const progress = Math.min(distance / TARGETS.loopM, closure <= limit ? 1 : limit / closure);
      return { progress, info: { distance, closure, limit } };
    },
  }),
};

/** A new detector for the open lesson. Meters keep updating after the mission clears. */
export function createDetector(mission, ctx = createContext()) {
  if (!Object.hasOwn(DETECTORS, mission)) return null;
  const detector = DETECTORS[mission](ctx);
  let state = { progress: 0, done: false, info: {} };

  function apply(result) {
    if (!result) return false;
    const justDone = !state.done && result.progress >= 1;
    const done = state.done || justDone;
    state = { progress: done ? 1 : clamp(result.progress), done, info: result.info };
    return justDone;
  }

  return {
    mission,
    get state() { return state; },
    update(frame) {
      const justDone = apply(detector.update?.(frame));
      return { ...state, justDone };
    },
    capture(walk) {
      const justDone = apply(detector.capture?.(walk));
      return { ...state, justDone };
    },
    visit(action) {
      apply(detector.visit?.(action));
      return state;
    },
  };
}
