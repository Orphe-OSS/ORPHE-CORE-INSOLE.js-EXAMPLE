// Small vector / quaternion helpers. Vectors are [x, y, z], quaternions are [x, y, z, w].
// A quaternion q "from frame A to frame B" rotates a vector written in A into B: v_B = qrot(q, v_A).

export const DEG = Math.PI / 180;

export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a) => Math.hypot(a[0], a[1], a[2]);
export const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));

/** Unit vector, or null when the input is (almost) zero. */
export function unit(a) {
  const n = len(a);
  return n > 1e-9 ? [a[0] / n, a[1] / n, a[2] / n] : null;
}

export const QID = Object.freeze([0, 0, 0, 1]);

export function qmul(a, b) {
  return [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
}

export const qconj = (q) => [-q[0], -q[1], -q[2], q[3]];

export function qnormalize(q) {
  const n = Math.hypot(q[0], q[1], q[2], q[3]);
  return n > 1e-12 ? [q[0] / n, q[1] / n, q[2] / n, q[3] / n] : [0, 0, 0, 1];
}

export function qrot(q, v) {
  const u = [q[0], q[1], q[2]];
  const t = scale(cross(u, v), 2);
  return add(add(v, scale(t, q[3])), cross(u, t));
}

export function qfromAxisAngle(axis, rad) {
  const s = Math.sin(rad / 2);
  return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(rad / 2)];
}

/** Rotation vector (axis × angle, radians) → quaternion. */
export function qfromRotVec(v) {
  const angle = len(v);
  if (angle < 1e-9) return qnormalize([v[0] / 2, v[1] / 2, v[2] / 2, 1]);
  return qfromAxisAngle(scale(v, 1 / angle), angle);
}

/** Quaternion → rotation vector (radians), taking the short way round. */
export function qtoRotVec(q) {
  const sign = q[3] < 0 ? -1 : 1;
  const s = Math.hypot(q[0], q[1], q[2]);
  if (s < 1e-9) return [2 * q[0] * sign, 2 * q[1] * sign, 2 * q[2] * sign];
  const angle = 2 * Math.atan2(s, q[3] * sign);
  return [(q[0] * sign * angle) / s, (q[1] * sign * angle) / s, (q[2] * sign * angle) / s];
}

/** Rotation angle of a quaternion in radians (0..π). */
export const qangle = (q) => 2 * Math.atan2(Math.hypot(q[0], q[1], q[2]), Math.abs(q[3]));

/** Shortest rotation taking unit vector a onto unit vector b. */
export function qfromTo(a, b) {
  const d = dot(a, b);
  if (d < -0.999999) {
    const other = Math.abs(a[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
    return qfromAxisAngle(unit(cross(a, other)), Math.PI);
  }
  const c = cross(a, b);
  return qnormalize([c[0], c[1], c[2], 1 + d]);
}

// ── sensor axes ↔ body (case) axes ──────────────────────────────────────────
// The body frame is fixed to the case: +x = right edge, +y = the end with the logo, +z = out of the logo face.
// A mapping such as "y,-x,z" reads: body x = sensor y, body y = -sensor x, body z = sensor z.
//
// ORPHE CORE 3.0: sensor Y runs along the long edge, positive the way the ▽ mark points; sensor X runs
// along the short edge; sensor Z comes out of the logo face (right-handed, Z up when the logo is up).
// Seen with the logo up and the ▽ towards you, that makes +Y towards you and +X to the left.

export const DEFAULT_AXES = '-x,-y,z';

/** @returns {{ spec: string, index: number[], sign: number[] }} a right-handed signed permutation */
export function parseAxes(spec) {
  const parsed = tryParseAxes(spec);
  return parsed ?? tryParseAxes(DEFAULT_AXES);
}

function tryParseAxes(spec) {
  if (typeof spec !== 'string') return null;
  const parts = spec.toLowerCase().split(',').map((p) => p.trim());
  if (parts.length !== 3) return null;
  const index = [];
  const sign = [];
  for (const part of parts) {
    const m = /^([+-]?)([xyz])$/.exec(part);
    if (!m) return null;
    sign.push(m[1] === '-' ? -1 : 1);
    index.push('xyz'.indexOf(m[2]));
  }
  if (new Set(index).size !== 3) return null;
  // right-handed: (body x) × (body y) must equal (body z) when written in sensor coordinates
  const rows = index.map((i, k) => [0, 1, 2].map((j) => (j === i ? sign[k] : 0)));
  const z = cross(rows[0], rows[1]);
  if (dot(z, rows[2]) < 0.5) return null;
  return { spec: parts.map((p) => p.replace('+', '')).join(','), index, sign };
}

/** sensor-frame vector → body-frame vector */
export const toBody = (axes, v) => [axes.sign[0] * v[axes.index[0]], axes.sign[1] * v[axes.index[1]], axes.sign[2] * v[axes.index[2]]];

/** body-frame vector → sensor-frame vector */
export function toSensor(axes, v) {
  const out = [0, 0, 0];
  for (let k = 0; k < 3; k++) out[axes.index[k]] = axes.sign[k] * v[k];
  return out;
}

/** Direction of sensor axis i (0..2) written in the body frame. */
export const sensorAxisInBody = (axes, i) => toBody(axes, [i === 0 ? 1 : 0, i === 1 ? 1 : 0, i === 2 ? 1 : 0]);

/** Deterministic PRNG (mulberry32) so the demo and the tests are reproducible. */
export function createRng(seed = 1) {
  let a = seed >>> 0 || 1;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.gauss = () => {
    const u = Math.max(next(), 1e-12);
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * next());
  };
  return next;
}
