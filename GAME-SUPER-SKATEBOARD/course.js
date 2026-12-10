// course.js — the street run: where every obstacle is, and how high the ground is.
//
// Pure data and arithmetic (no three.js, no DOM) so the same course drives the rules (sim.js),
// the scenery (world.js), the demo player (demo.js) and the Node checks.
//
// Coordinates: s = metres along the street from the start gate (the skater rides toward +s;
// the 3D world puts that at z = -s), x = metres across the street (+x is the right-hand side),
// y = height. The street steps down at each stair set, so the ground gets lower as s grows.

export const ROAD_HALF = 4.6;       // half the skateable width [m]
export const STEP_H = 0.16;         // one stair step [m]
export const STEP_D = 0.36;
export const RAIL_H = 0.42;         // flat rail above the ground
export const LEDGE_H = 0.46;
export const HANDRAIL_H = 0.5;      // handrail above the line of the stair noses
export const BARRIER_H = 0.5;
export const KICKER_LEN = 3.4, KICKER_H = 0.85;

/**
 * layout entries:
 *   ['barrier', s, x0?, x1?]              barricades across the street (default: full width)
 *   ['rail', s, length, x?, style?]       flat rail; style 'slide' (boardslide) or '5050'
 *   ['ledge', s, length, x]               long concrete ledge with a steel edge (50-50 grind)
 *   ['stairs', s, steps, railX|null]      stair set going down; optional handrail at railX
 *   ['kicker', s, gapKind, x?]            launch ramp ending at s + KICKER_LEN, then a gap: 'cones' | 'car'
 */
const FULL = [
  ['barrier', 40],
  ['rail', 70, 14, 0, '5050'],
  ['stairs', 104, 8, 1.7],
  ['ledge', 128, 14, -2.5],
  ['kicker', 154, 'cones'],
  ['barrier', 186],
  ['ledge', 206, 14, 2.5],
  ['stairs', 238, 8, -1.7],
  ['rail', 268, 14, 0, 'slide'],
  ['kicker', 300, 'car'],
  ['barrier', 334],
  ['ledge', 352, 14, -2.5],
  ['stairs', 384, 10, 0],
  ['rail', 416, 14, 0, '5050'],
  ['barrier', 448],
  ['kicker', 474, 'car'],
  ['stairs', 508, 10, 0],
];
const FULL_LEN = 548;

// ?fast=1: the same kinds of obstacle in a third of the distance
const SHORT = [
  ['barrier', 30],
  ['rail', 52, 13, 0, '5050'],
  ['stairs', 82, 8, 1.7],
  ['kicker', 108, 'car'],
  ['rail', 138, 13, 0, 'slide'],
  ['stairs', 164, 10, 0],
];
const SHORT_LEN = 196;

export function buildCourse({ short = false } = {}) {
  const layout = short ? SHORT : FULL;
  const len = short ? SHORT_LEN : FULL_LEN;
  const obstacles = [];
  const stairs = [];
  const kickers = [];
  let id = 0;

  // stairs first: everything else needs the ground height
  for (const e of layout) {
    if (e[0] !== 'stairs') continue;
    const [, s, steps, railX] = e;
    const st = { type: 'stairs', id: id++, s0: s, steps, run: steps * STEP_D, drop: steps * STEP_H, railX: railX ?? null, name: steps >= 10 ? 'BIG STAIR GAP' : 'STAIR GAP', bonus: steps >= 10 ? 450 : 300 };
    st.s1 = st.s0 + st.run;
    stairs.push(st);
  }
  stairs.sort((a, b) => a.s0 - b.s0);
  let yTop = 0;
  for (const st of stairs) { st.yTop = yTop; yTop -= st.drop; st.yBottom = yTop; }

  /** Ground height without ramps; the stairs count as one straight slope. */
  function baseY(s) {
    let y = 0;
    for (const st of stairs) {
      if (s <= st.s0) break;
      y -= st.drop * Math.min(1, (s - st.s0) / st.run);
    }
    return y;
  }
  /** Ground height as it is drawn: the stairs are steps. */
  function stepY(s) {
    let y = 0;
    for (const st of stairs) {
      if (s <= st.s0) break;
      const k = Math.min(st.steps, Math.floor((s - st.s0) / STEP_D) + 1);
      y -= k * STEP_H;
    }
    return y;
  }

  for (const e of layout) {
    const type = e[0];
    if (type === 'barrier') {
      const [, s, x0 = -ROAD_HALF, x1 = ROAD_HALF] = e;
      obstacles.push({ type, id: id++, s, s0: s, s1: s, x0, x1, h: BARRIER_H, name: 'BARRIER HOP', bonus: 150 });
    } else if (type === 'rail') {
      const [, s, length, x = 0, style = '5050'] = e;
      obstacles.push({ type: 'rail', kind: 'rail', id: id++, s0: s, s1: s + length, x, halfW: 0.05, h: RAIL_H, style, top: (q) => baseY(s) + RAIL_H });
    } else if (type === 'ledge') {
      const [, s, length, x] = e;
      obstacles.push({ type: 'rail', kind: 'ledge', id: id++, s0: s, s1: s + length, x, halfW: 0.42, h: LEDGE_H, style: '5050', top: (q) => baseY(s) + LEDGE_H });
    } else if (type === 'kicker') {
      const [, s, gapKind, x = 0] = e;
      const s1 = s + KICKER_LEN;
      const gap = gapKind === 'car'
        // the car is parked across the street: 1.6 m to clear, but 1.3 m high (go fast, or pop on the ramp for a BOOST)
        ? { kind: 'car', s0: s1 + 1.6, s1: s1 + 3.2, x, halfW: 1.8, h: 1.3, name: 'CAR GAP', bonus: 500 }
        : { kind: 'cones', s0: s1 + 0.6, s1: s1 + 2.6, x, halfW: 1.5, h: 0.6, name: 'CONE GAP', bonus: 250 };
      const k = { type: 'kicker', id: id++, s0: s, s1, x, halfW: 1.9, h: KICKER_H, gap };
      kickers.push(k);
      obstacles.push(k);
    }
  }
  for (const st of stairs) {
    obstacles.push(st);
    if (st.railX !== null) {
      // the handrail follows the stairs down and carries on level for a few metres
      const r0 = st.s0 + 0.15, flat = 4.6;
      const top = (q) => st.yTop - st.drop * Math.min(1, Math.max(0, (q - st.s0) / st.run)) + HANDRAIL_H;
      const rail = { type: 'rail', kind: 'handrail', id: id++, s0: r0, s1: st.s1 + flat, x: st.railX, halfW: 0.05, h: HANDRAIL_H, style: '5050', top, stairs: st };
      st.rail = rail;
      obstacles.push(rail);
    }
  }
  obstacles.sort((a, b) => a.s0 - b.s0);

  /** Ground height under the wheels, launch ramps included. */
  function groundAt(s, x) {
    let y = baseY(s);
    for (const k of kickers) {
      if (s > k.s0 && s <= k.s1 && Math.abs(x - k.x) < k.halfW) y += k.h * (s - k.s0) / (k.s1 - k.s0);
    }
    return y;
  }

  // ---- tokens: glowing rings that trace the good lines ------------------------------------
  const tokens = [];
  const token = (s, x, h) => { if (s > 6 && s < len - 4) tokens.push({ s, x, y: baseY(s) + h, taken: false }); };
  for (const ob of obstacles) {
    if (ob.type === 'barrier') {
      for (let i = -2; i <= 2; i++) token(ob.s + i * 1.7, 0, 0.95 + 0.75 * (1 - (i * i) / 4));
    } else if (ob.type === 'rail' && ob.kind !== 'handrail') {
      for (let q = ob.s0 + 1.5; q < ob.s1 - 0.5; q += 2.2) token(q, ob.x, ob.h + 0.95);
      if (ob.kind === 'ledge') for (let q = ob.s0 - 14; q < ob.s0 - 3; q += 2.6) token(q, ob.x * Math.min(1, (q - (ob.s0 - 14)) / 7), 0.9);
    } else if (ob.type === 'rail' && ob.kind === 'handrail') {
      for (let q = ob.s0 + 0.8; q < ob.s1; q += 1.8) tokens.push({ s: q, x: ob.x, y: ob.top(q) + 0.95, taken: false });
    } else if (ob.type === 'kicker') {
      for (let i = 0; i < 5; i++) token(ob.s1 + 0.6 + i * 1.5, ob.x, 1.9 + 0.5 * Math.sin((i / 4) * Math.PI));
    }
  }
  tokens.sort((a, b) => a.s - b.s);

  // flat stretches of street between the stair sets (for the scenery)
  const flats = [];
  let from = -40;
  for (const st of stairs) { flats.push({ s0: from, s1: st.s0, y: st.yTop }); from = st.s1; }
  flats.push({ s0: from, s1: len + 90, y: stairs.length ? stairs[stairs.length - 1].yBottom : 0 });

  return { len, short, obstacles, stairs, kickers, tokens, flats, baseY, stepY, groundAt, totalDrop: -yTop };
}
