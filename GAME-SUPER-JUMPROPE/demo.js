// demo.js — the auto player (?demo=1). It only decides WHEN to move. main.js sends those moves through
// SuperMotion.emit (the same path as the keyboard) or, with ?sim=1, as synthetic acceleration through
// the sensor path. No DOM, no three.js: it can be run from a test with a fake clock.

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * skill: 0..1 (1 = almost always PERFECT). mistakes: deliberately trip now and then, so the demo also
 * shows what a miss looks like: one miss alone (the rope clips the feet and keeps turning) and two in a row
 * (the rope stops, "3 · 2 · 1 · せーの", and it starts again, slower at first).
 */
export function createDemo({ fast = false, skill = 0.9, mistakes = true, seed = 20261209 } = {}) {
  let rnd = mulberry32(seed);
  let planned = -1;
  const bell = () => (rnd() + rnd() + rnd() - 1.5) / 1.5;      // roughly -1..1, mostly near 0
  const sigma = 0.012 + (1 - skill) * 0.06;

  /** Which beats the demo fumbles: { stageId: { beatIndex: 'skip' | 'low' } } */
  const FUMBLE = fast
    ? { warm: { 3: 'skip' }, groove: { 4: 'skip', 5: 'skip' }, t1: { 3: 'skip' }, t3: { 1: 'skip', 2: 'skip' } }
    : { warm: { 9: 'skip' }, groove: { 20: 'skip', 21: 'skip' }, fire: { 15: 'low' }, t2: { 5: 'skip' }, t3: { 9: 'skip', 10: 'skip' } };

  return {
    reset(newSeed = seed) { planned = -1; rnd = mulberry32(newSeed); },
    /**
     * Moves for the beats that are about to happen (call every frame, before the conductor's update).
     * Returns [{ kind: 'jump', to, flight } | { kind: 'step', t, foot }], times in seconds on the game clock.
     */
    plan(cond, now) {
      const out = [];
      const B = cond.beats, stages = cond.chart.stages;
      for (let k = planned + 1; k < B.length; k++) {
        const b = B[k];
        if (b.type === 'count') { if (b.t > now + 0.3) break; planned = k; continue; }
        if (b.type === 'step' || b.type === 'free') {
          const t = b.t + cond.cfg.stepOffset + bell() * sigma * 0.8;
          if (t - now > 0.09) break;
          planned = k;
          if (b.type === 'step' && mistakes && rnd() < 0.03) continue;           // a dropped step
          out.push({ kind: 'step', t, foot: b.i % 2 });
          continue;
        }
        const dbl = b.type === 'double';
        let flight = dbl ? 0.40 + rnd() * 0.04 : 0.25 + rnd() * 0.03;
        const fumble = mistakes && b.stage >= 0 ? FUMBLE[stages[b.stage].id]?.[b.i] : null;
        if (fumble === 'low') flight = 0.21;
        const mid = b.t + bell() * sigma;
        const to = mid - flight / 2;
        if (to - now > 0.09) break;
        planned = k;
        if (b.lost || fumble === 'skip') continue;
        out.push({ kind: 'jump', to, flight });
      }
      return out;
    },
  };
}
