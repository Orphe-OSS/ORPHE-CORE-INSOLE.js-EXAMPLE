// A CORE strapped to a right shoe. The script specifies poses in metres and radians;
// the accelerometer and gyro are derived from them without consulting the tracker.
import { DEG, clamp, createRng, qconj, qfromAxisAngle, qmul, qnormalize, qrot, qtoRotVec } from './vec.js';

const Y = [0, 1, 0];
const Z = [0, 0, 1];
const SHOE = Object.freeze({
  lengthM: 0.25, // heel-to-toe length for the two ground pivots
  instepXM: 0.12, // sensor position measured forward from the heel
  instepZM: 0.06, // sensor height above the sole
  toeOffDeg: -60, // toes point down as the heel leaves the floor
  strikeDeg: 20, // the heel touches first at the far end of the swing
  heelRiseShare: 0.17, // fraction of a cycle rolling forward onto the toes
  airShare: 0.40, // typical airborne fraction for this single foot
  releaseShare: 0.45, // forward translation begins partway through the heel rise
  rampShare: 0.22, // ease into and out of each swing without a sudden acceleration
  travelHump: 0.39, // share of the velocity curve that peaks smoothly in mid-swing
  rotationHump: 0.30, // pitch travels more evenly from toes down to toes up
  liftRoundness: 0.9, // broaden the height arc while keeping a single summit
  heelRollS: 0.080, // the heel rolls onto a flat sole after contact
  sideM: 0.018, // the right foot passes just outside the planted left
  tremorDeg: 0.23, // a planted shoe can still twist a fraction of a degree
  tremorHz: 7,
  mountPitchDeg: 25, // tilt the device on the laces to exercise mounting independence
  mountYawDeg: 12,
});
const SENSOR = Object.freeze({
  gravity: 9.80665,
  rate: 200, // Hz, like the high-rate CORE stream
  seed: 7, // reproducible demo and tests
  accNoiseG: 0.004,
  gyroNoiseDps: 0.1,
  accBiasG: [0.011, -0.010, 0.014], // little offsets become visible in the plain integration lab
  gyroBiasDps: [0.4, -0.35, 0.45],
  ringG: 4, // brief vibration transmitted from the heel to the sensor mount
  ringHz: 50,
  ringDecayS: 0.014,
  ringDurationS: 0.040,
});
const GAIT = Object.freeze({
  leadS: 2, // time for the tracker to learn gravity before walking
  restS: 3.5, // separates two bouts in a script
  loopRestS: 4,
  standS: 4,
  normal: { count: 6, metres: 1.30, seconds: 1.08, liftM: 0.11 },
  slow: { count: 5, metres: 0.95, seconds: 1.35, liftM: 0.10 },
  brisk: { count: 5, metres: 1.60, seconds: 0.95, liftM: 0.14 },
  march: { count: 6, metres: 1.30, seconds: 1.08, liftM: 0.30 },
  loopStraightCount: 5,
  turn: { count: 3, metres: 0.22, seconds: 0.94, liftM: 0.10, yawStep: Math.PI / 3 },
});

/** Fixed sensor → shoe rotation. In the shoe frame X points toward the toes and Z up. */
export const DEFAULT_MOUNT = Object.freeze(qmul(
  qfromAxisAngle(Z, SHOE.mountYawDeg * DEG), qfromAxisAngle(Y, SHOE.mountPitchDeg * DEG),
));

function smooth(x) {
  const u = clamp(x);
  return u * u * u * (10 + u * (-15 + 6 * u));
}

// Position of the instep relative to its original flat position, with the heel or toe
// fixed to the floor. Positive pitch raises the toes. The sensor starts 6 cm above the floor.
function rocker(pivotX, pitch) {
  const arm = SHOE.instepXM - pivotX;
  return [
    arm * (Math.cos(pitch) - 1) - SHOE.instepZM * Math.sin(pitch),
    arm * Math.sin(pitch) + SHOE.instepZM * Math.cos(pitch),
  ];
}

const toeAngle = SHOE.toeOffDeg * DEG;
const heelAngle = SHOE.strikeDeg * DEG;
const takeoff = rocker(SHOE.lengthM, toeAngle);
const landing = rocker(0, heelAngle);

// A raised cosine eases out of each pivot. The central sin² component keeps
// the foot accelerating or braking throughout the airborne part of the stride.
function swingTravel(u, humpShare) {
  const ramp = SHOE.rampShare;
  if (u > 0.5) return 1 - swingTravel(1 - u, humpShare);
  const base = u < ramp
    ? (u - ramp * Math.sin(Math.PI * u / ramp) / Math.PI) / 2
    : u - ramp / 2;
  const hump = u - Math.sin(2 * Math.PI * u) / (2 * Math.PI);
  return (1 - humpShare) * base / (1 - ramp) + humpShare * hump;
}

function stepPose(step, time) {
  const { x, y, yaw, yawEnd, dx, dy, gait } = step;
  const { seconds, liftM } = gait;
  const strike = seconds - SHOE.heelRollS;
  const airborne = strike - seconds * SHOE.airShare;
  const rise = airborne - seconds * SHOE.heelRiseShare;
  const age = time - strike;
  // The toe joint releases while the heel is still rising. Start the
  // forward motion before maximum toes-down pitch, as the whole foot rolls off.
  const release = rise + SHOE.releaseShare * (airborne - rise);
  const phase = clamp((time - release) / (strike - release));
  const travel = swingTravel(phase, SHOE.travelHump);
  const advanceX = dx + landing[0] * Math.cos(yawEnd) - takeoff[0] * Math.cos(yaw);
  const advanceY = dy + landing[0] * Math.sin(yawEnd) - takeoff[0] * Math.sin(yaw);
  const flat = time <= rise;
  let pitch = 0, angle = yaw, px = x, py = y, z = SHOE.instepZM;
  if (time > rise && time < airborne) {
    pitch = toeAngle * smooth((time - rise) / (airborne - rise));
    const [offset, height] = rocker(SHOE.lengthM, pitch);
    px += offset * Math.cos(yaw) + travel * advanceX;
    py += offset * Math.sin(yaw) + travel * advanceY;
    z = height;
  } else if (time >= airborne && time < strike) {
    const u = (time - airborne) / (strike - airborne);
    const w = swingTravel(u, SHOE.rotationHump);
    pitch = toeAngle + w * (heelAngle - toeAngle);
    angle = yaw + w * (yawEnd - yaw);
    // Both rockers meet the airborne arc at their measured heights. The lift
    // peaks in mid-swing and has zero slope where the shoe leaves and lands.
    const arch = Math.sin(Math.PI * u) ** 3;
    const lift = arch * (1 + SHOE.liftRoundness * (1 - arch));
    px += takeoff[0] * Math.cos(yaw) + travel * advanceX;
    py += takeoff[0] * Math.sin(yaw) + travel * advanceY;
    const midYaw = (yaw + yawEnd) / 2;
    px += SHOE.sideM * lift * Math.sin(midYaw);
    py -= SHOE.sideM * lift * Math.cos(midYaw);
    const rockerHeight = (1 - w) * takeoff[1] + w * landing[1];
    z = rockerHeight + lift * (SHOE.instepZM + liftM - rockerHeight);
  } else if (time >= strike) {
    pitch = heelAngle * (1 - smooth(age / SHOE.heelRollS));
    angle = yawEnd;
    const [offset, height] = rocker(0, pitch);
    px += dx + offset * Math.cos(angle);
    py += dy + offset * Math.sin(angle);
    z = height;
  }
  return { x: px, y: py, z, angle, pitch, stance: flat, stride: step.index, age };
}

/** Lay out footprints once. An arc of three short chords turns the shoe through 180°. */
function script(parts) {
  let period = 0, x = 0, y = 0, yaw = 0, count = 0;
  const segments = [];
  for (const part of parts) {
    if (typeof part === 'number') {
      segments.push({ start: period, x, y, yaw });
      period += part;
    } else {
      for (let j = 0; j < part.count; j++) {
        const yawEnd = yaw + (part.yawStep ?? 0);
        const midYaw = (yaw + yawEnd) / 2;
        const dx = part.metres * Math.cos(midYaw), dy = part.metres * Math.sin(midYaw);
        segments.push({ start: period, gait: part, index: count++, x, y, yaw, yawEnd, dx, dy });
        x += dx;
        y += dy;
        yaw = yawEnd;
        period += part.seconds;
      }
    }
  }
  return Object.freeze({
    period,
    pose(time) {
      const cycle = Math.floor(time / period);
      const local = time - cycle * period;
      const s = segments.findLast((s) => s.start <= local) ?? segments[0];
      const body = s.gait ? stepPose(s, local - s.start) : {
        x: s.x, y: s.y, z: SHOE.instepZM, angle: s.yaw, pitch: 0, stance: true, stride: -1, age: Infinity,
      };
      // Even a foot that looks still has a trace of movement. This twist about
      // the vertical through the sensor keeps its height and the sole's contact unchanged.
      const tremor = SHOE.tremorDeg * DEG * Math.sin(2 * Math.PI * SHOE.tremorHz * time);
      const q = qmul(qfromAxisAngle(Z, body.angle + tremor), qfromAxisAngle(Y, -body.pitch));
      return {
        p: [body.x + cycle * x, body.y + cycle * y, body.z], q, pitchDeg: body.pitch / DEG,
        stance: body.stance, stride: body.stride < 0 ? -1 : body.stride + cycle * count,
        strikeAge: body.age,
      };
    },
  });
}

const straight = { ...GAIT.normal, count: GAIT.loopStraightCount };
/** Repeating walks with known foot positions, including pauses between bouts. */
export const SCRIPTS = Object.freeze({
  stand: script([GAIT.standS]),
  normal: script([GAIT.leadS, GAIT.normal, GAIT.restS]),
  paces: script([GAIT.leadS, GAIT.slow, GAIT.restS, GAIT.brisk, GAIT.restS]),
  highstep: script([GAIT.leadS, GAIT.normal, GAIT.restS, GAIT.march, GAIT.restS]),
  loop: script([GAIT.leadS, straight, GAIT.turn, straight, GAIT.turn, GAIT.loopRestS]),
});
/** Demo walk that gives each lesson the motion its instrument measures. */
export const SCRIPT_FOR_STEP = Object.freeze({
  intro: 'normal', a1: 'stand', a2: 'normal', a3: 'normal', b1: 'normal', b2: 'normal',
  c1: 'normal', c2: 'normal', d1: 'normal', d2: 'paces', d3: 'highstep', d4: 'loop', d5: 'normal',
});

// The heel impact rings briefly in the mounting. Sampling a velocity difference
// gives the average acceleration over the packet, including on a 50 Hz CORE.
function ringVelocity(age) {
  if (age <= 0 || age >= SENSOR.ringDurationS) return 0;
  const omega = 2 * Math.PI * SENSOR.ringHz;
  return SENSOR.gravity * SENSOR.ringG / omega * Math.exp(-age / SENSOR.ringDecayS) * Math.sin(omega * age);
}

/** mount is a quaternion [x,y,z,w] rotating sensor coordinates into shoe coordinates. */
export function createWalker({ seed = SENSOR.seed, rate = SENSOR.rate, noise = true, mount = DEFAULT_MOUNT } = {}) {
  if (!(rate > 0) || !Number.isFinite(rate)) throw new RangeError('rate must be positive and finite');
  const dt = 1 / rate, half = dt / 2;
  const mounting = qnormalize(mount);
  const rng = createRng(seed);
  let active = SCRIPTS.stand, tick = 0;
  return {
    rate,
    get time() { return tick * dt; },
    setScript(name) {
      active = SCRIPTS[name] ?? SCRIPTS.stand;
      tick = 0;
    },
    next() {
      const t = tick++ * dt;
      const now = active.pose(t), before = active.pose(t - half), after = active.pose(t + half);
      const v = now.p.map((_, i) => (after.p[i] - before.p[i]) / dt);
      const force = now.p.map((p, i) => (after.p[i] - 2 * p + before.p[i]) / (half * half * SENSOR.gravity));
      force[2] += 1 + (ringVelocity(now.strikeAge + half) - ringVelocity(now.strikeAge - half)) / (dt * SENSOR.gravity);
      const q = qmul(now.q, mounting);
      const turn = qtoRotVec(qmul(qconj(before.q), after.q));
      const acc = qrot(qconj(q), force);
      const gyro = qrot(qconj(mounting), turn).map((a) => a / (dt * DEG));
      if (noise) {
        for (let i = 0; i < 3; i++) {
          acc[i] += SENSOR.accBiasG[i] + SENSOR.accNoiseG * rng.gauss();
          gyro[i] += SENSOR.gyroBiasDps[i] + SENSOR.gyroNoiseDps * rng.gauss();
        }
      }
      return { acc, gyro, dt, truth: { p: now.p, v, q, pitchDeg: now.pitchDeg, stance: now.stance, stride: now.stride } };
    },
  };
}
