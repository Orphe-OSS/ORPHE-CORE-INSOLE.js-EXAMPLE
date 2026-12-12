// From a shoe-mounted IMU to a measured walk, one sample at a time:
// 1. Rotate the sensor axes into a world with Z up. The gyro follows turns and
//    gravity steadies the tilt while the shoe is planted. A six-axis IMU cannot measure north.
// 2. Look for quiet acceleration and rotation over several packets to detect a standing foot.
// 3. Subtract gravity, add acceleration over time to get velocity, then add velocity to get position.
// 4. When the foot stands still its velocity is known: zero. This is the zero-velocity update (ZUPT).
// 5. Spread any velocity left at landing back across that swing and integrate the corrected positions.
// 6. Measure the displacement between footprints, the instep height, and the angles at contact.
//    A jump on the spot still traces a path. A start from rest has a length but no gait-cycle period.
import { DEG, QID, add, clamp, cross, len, qconj, qfromRotVec, qfromTo, qmul, qnormalize, qrot, scale, sub, unit } from './vec.js';

/** Stance thresholds and corrections that the learner can change when replaying a walk. */
export const ZUPT_DEFAULTS = Object.freeze({
  gyroThresholdDps: 60, // a planted shoe rotates much more slowly than a swinging foot
  accThresholdG: 0.2, // at rest the measured acceleration should be close to 1 G
  minStanceS: 0.06, // require sustained quiet so a single mid-swing sample cannot stop the foot
  minSwingS: 0.15, // reject brief wobbles before extracting a stride
  minStrideM: 0.10, // keep short lifts and shuffles in the trail but exclude them from walking measures
  zupt: true, // a foot that rests on the ground has zero velocity
  dedrift: true, // share the leftover velocity error across the preceding swing
  levelGround: true, // consecutive footprints are at the same height on this floor
  tiltErrorDeg: 0, // introduce a known tilt only in the integration-error lesson
  errorDir: null, // by default the teaching tilt points along the first stride
});

const FILTER = Object.freeze({
  gravity: 9.80665, // convert G into metres per second squared
  maxDtS: 0.1, // longer packet gaps break the integration
  leaveSamples: 2, // one noisy packet should not lift a planted foot
  tiltGain: 2, // slowly bring the estimated vertical back to gravity during stance
  biasTimeS: 0.7, // average gyro offset over several tenths of a second
  biasAfterS: 0.15, // allow the mounting to settle before learning the offset
  biasMaxDps: 4, // cap the offset at a plausible sensor bias
  biasGateDps: 6, // a sustained rotation faster than this is a pivot
  restRateTimeS: 0.12, // a short average distinguishes a pivot from alternating tremor
  minGravityG: 0.6, // initialize tilt only with a plausible gravity reading
  maxGravityG: 1.5, // avoid initializing from an impact
  headingSpeed: 0.75, // wait for forward swing before using velocity as a toe direction
  headingAfterS: 0.15, // early motion includes the sideways roll onto the toes
  headingGain: 0.25, // use each straight stride to refine forward gradually
  turnRad: Math.PI / 6, // on a sharp turn the displacement cuts across the arc of the toes
  strikeWindowS: 0.2, // search the last part of the swing for the heel impact
  strikeFallbackS: 0.06, // typical interval for the heel to roll onto a flat sole
  impactJumpG: 0.55, // a sharp change larger than ordinary packet noise suggests an impact
  restBeforeStrideS: 1, // a long stand breaks the timing of the next gait cycle
  maxSwingS: 4, // abandon a swing without a trustworthy landing
  historyS: 90, // enough live history for a walk and rests at its ends
  rate: 250, // reserve a little more than the 200 Hz nominal CORE sample rate
  discardShare: 0.1, // evict a block at a time to avoid shifting samples every frame
});

const CAPTURE = Object.freeze({
  startStanceS: 0.4, // a planted start gives the analysis a gravity reference
  endStanceS: 1.2, // a rest longer than ordinary support separates walking bouts
  preRollS: 0.6, // include enough of the starting rest to estimate the initial tilt
  minStrides: 2, // ignore a single isolated movement
  maxS: 60, // cap live recording length so the whole capture fits in the tape
});
const UP = [0, 0, 1];
const ZERO = [0, 0, 0];
const FORWARD = [1, 0];
const MOTION = ['px', 'py', 'pz', 'vx', 'vy', 'vz'];
// The slowest supported interval rounds just above 0.1 when stored in a Float32 CSV or tape.
// The tape clock, streaming tracker and offline replay must all integrate that same interval.
function stepTime(dt) {
  if (dt === Math.fround(FILTER.maxDtS)) return FILTER.maxDtS;
  return dt > 0 && dt <= FILTER.maxDtS ? dt : 0;
}
const planeLength = a => Math.hypot(a[0], a[1]);
function horizontal(a) {
  const h = planeLength(a);
  return h > 1e-9 ? [a[0] / h, a[1] / h] : null;
}
function trace(n) {
  const data = { n: 0, t: new Float32Array(n), stance: new Uint8Array(n) };
  for (const key of MOTION) data[key] = new Float32Array(n);
  return data;
}
const position = (tr, i) => [tr.px[i], tr.py[i], tr.pz[i]];
const velocity = (tr, i) => [tr.vx[i], tr.vy[i], tr.vz[i]];
function writeMotion(tr, i, p, v) {
  [tr.px[i], tr.py[i], tr.pz[i]] = p;
  [tr.vx[i], tr.vy[i], tr.vz[i]] = v;
}
function pitch(qFoot, toe) {
  if (!toe) return 0;
  const forward = qrot(qFoot, [...toe, 0]);
  return Math.atan2(forward[2], planeLength(forward)) / DEG;
}

/**
 * One live sample. The world frame has Z up. Each vector belongs to this frame.
 * @typedef {object} Frame
 * @property {number} t Seconds since reset, excluding gaps.
 * @property {number} dt Interval actually integrated, zero at a gap.
 * @property {number[]} acc Raw acceleration [G], sensor frame.
 * @property {number[]} gyro Raw angular rate [deg/s], sensor frame.
 * @property {number} accMag Magnitude of acc [G].
 * @property {number} gyroMag Angular speed after subtracting the learned gyro bias [deg/s].
 * @property {number} gyroRawMag Raw angular speed [deg/s].
 * @property {number[]} q Quaternion rotating sensor vectors into world coordinates.
 * @property {number[]} lin World acceleration without gravity [m/s²].
 * @property {boolean} quiet Both instantaneous thresholds pass.
 * @property {boolean} stance The shoe has met the quiet thresholds long enough to stand still.
 * @property {number} stanceFor Seconds spent standing; zero in swing.
 * @property {number} swingFor Seconds since the shoe moved; zero in stance.
 * @property {number[]} p World position [m].
 * @property {number[]} v World velocity [m/s].
 * @property {number} speed Magnitude of v [m/s].
 * @property {number[]} qFoot Shoe rotation relative to its previous flat pose.
 * @property {number[]|null} toe Estimated horizontal toe direction, once learned.
 * @property {number} pitchDeg Toes up is positive. Zero until forward is known.
 * @property {'toe-off'|'foot-flat'|null} event Transition confirmed on this packet.
 * @property {Stride|null} stride Movement completed on this packet.
 * @property {number} strideCount Number of walking strides since reset.
 */

/**
 * One completed movement between footprints. Tiny movements remain in the trajectory.
 * @typedef {object} Stride
 * @property {number} index Movement index including tiny lifts.
 * @property {number} i0 Last flat sample before motion. Both indices become −1 after live trail eviction.
 * @property {number} i1 First flat sample following motion (inclusive).
 * @property {number} tOff Departure from a flat foot [s].
 * @property {number} tFlat Beginning of the next quiet hold [s].
 * @property {number|null} tPrevFlat Previous movement's landing [s], if known.
 * @property {number} swingS Detected motion duration [s], including heel and toe rockers.
 * @property {number} stanceS Preceding flat-foot hold [s].
 * @property {boolean} tiny The horizontal displacement is below the minimum walking distance.
 * @property {boolean} fromRest There is no preceding gait cycle or a long stand interrupted it.
 * @property {number|null} strideS Time between successive foot-flats [s]. Null when starting from rest.
 * @property {number|null} speed Mean walking speed, length / strideS [m/s].
 * @property {number|null} cadence Steps per minute, two steps per single-foot stride.
 * @property {number|null} stancePct Percent of the cycle spent standing flat.
 * @property {number|null} contactPct Percent of the cycle with the foot on the ground, including rolling.
 * @property {number[]} from Starting position [m].
 * @property {number[]} to Landing position [m].
 * @property {number[]} dir Horizontal direction between footprints.
 * @property {number} length Horizontal displacement [m].
 * @property {number} width Largest sideways deviation from the straight line between footprints [m].
 * @property {number} clearance Highest rise of the instep sensor above its starting height [m].
 * @property {number} strikeDeg Pitch at estimated heel contact.
 * @property {number} toeOffDeg Most toes-down pitch before heel contact.
 * @property {number} tToeOff Estimated anatomical toe-off [s].
 * @property {number} tStrike Estimated heel impact time [s].
 * @property {number} airS Time in the air from toe-off to heel strike [s].
 * @property {number} peakSpeed Highest foot speed [m/s] during this movement.
 * @property {number[]} residual Velocity that remained at landing before the zero-velocity update [m/s].
 */

/**
 * Means use only non-tiny strides that have a value for the corresponding measure.
 * @typedef {object} WalkStats
 * @property {number} strides Count of non-tiny strides, including starts from rest.
 * @property {number|null} length Mean horizontal displacement [m].
 * @property {number|null} strideS Mean gait-cycle period [s].
 * @property {number|null} speed Mean of individual walking speeds [m/s].
 * @property {number|null} cadence Mean steps per minute.
 * @property {number|null} stancePct Mean percentage of a gait cycle spent flat-footed.
 * @property {number|null} contactPct Mean percentage of a gait cycle spent in ground contact.
 * @property {number|null} airS Mean toe-off to heel-strike interval [s].
 * @property {number|null} clearance Mean maximum rise of the instep [m].
 * @property {number|null} strikeDeg Mean pitch at heel contact [deg].
 * @property {number|null} toeOffDeg Mean pitch at toe-off [deg].
 */

/**
 * A replay of all packets. Every sample series uses the same indices, including Stride.i0 and i1.
 * @typedef {object} Walk
 * @property {number} n Number of samples.
 * @property {number} duration Elapsed tracker time [s].
 * @property {object} options Stance thresholds and corrections used in this replay.
 * @property {Float32Array} t Sample times [s].
 * @property {Float32Array} ax Raw X acceleration [G].
 * @property {Float32Array} ay Raw Y acceleration [G].
 * @property {Float32Array} az Raw Z acceleration [G].
 * @property {Float32Array} gx Raw X angular rate [deg/s].
 * @property {Float32Array} gy Raw Y angular rate [deg/s].
 * @property {Float32Array} gz Raw Z angular rate [deg/s].
 * @property {Float32Array} accMag Raw acceleration magnitude [G].
 * @property {Float32Array} gyroMag Bias-corrected angular speed [deg/s].
 * @property {Uint8Array} stance Confirmed flat-foot windows, including the quiet lead-in.
 * @property {Uint8Array} quiet Instantaneous threshold test.
 * @property {Float32Array} px Corrected world X position [m].
 * @property {Float32Array} py Corrected world Y position [m].
 * @property {Float32Array} pz Corrected world Z position [m].
 * @property {Float32Array} vx Corrected world X velocity [m/s].
 * @property {Float32Array} vy Corrected world Y velocity [m/s].
 * @property {Float32Array} vz Corrected world Z velocity [m/s].
 * @property {Float32Array} speed Magnitude of world velocity [m/s].
 * @property {Float32Array} pitch Shoe pitch [deg].
 * @property {Float32Array} qFoot Quaternion relative to the flat shoe, four numbers per pose.
 * @property {Float32Array} toeYaw Heading of the toes [rad]; NaN until learned.
 * @property {Stride[]} strides All completed movements, including tiny ones.
 * @property {number[]|null} heading Direction of the first walking stride.
 * @property {number} distance Sum of non-tiny stride lengths [m].
 * @property {number} closure Horizontal gap between the first and last flat foot [m].
 * @property {number} stances Number of separate flat-foot holds, including the initial rest.
 * @property {WalkStats} stats Count and per-field means over walking strides.
 */

/** Estimate the trajectory and complete each stride when the foot next stands still. */
export class ZuptTracker {
  // A replay knows its exact size. The live page keeps a bounded, sliding trail.
  constructor(options = {}, replaySamples) {
    this.options = { ...ZUPT_DEFAULTS, ...options };
    this.offline = replaySamples !== undefined;
    this.allocate(replaySamples ?? FILTER.historyS * FILTER.rate);
    this.reset();
  }

  allocate(capacity) {
    this.trail = trace(capacity);
    // Keep the sample attitude for heel strike and for the first toe-off, when forward is still unknown.
    this.aux = {};
    for (const k of ['dt', 'accMag', 'ax', 'ay', 'az', 'qx', 'qy', 'qz', 'qw']) this.aux[k] = new Float32Array(capacity);
  }

  reset() {
    this.trail.n = 0;
    this.strides = [];
    this.strideCount = 0;
    this.lastRaw = null;
    this.p = ZERO;
    this.v = ZERO;
    this.q = null;
    this.qFlat = QID;
    this.bias = ZERO;
    this.toe = null;
    this.t = 0;
    this.breakPhase();
    this.extra = FILTER.gravity * Math.sin(this.options.tiltErrorDeg * DEG);
    this.errorDir = this.options.errorDir && horizontal(this.options.errorDir);
    // Before the first stride supplies a direction, accumulate the teaching error as a scalar.
    // Once forward is known we can place the entire preceding drift on that axis.
    this.pendingDirection = Boolean(this.extra && !this.errorDir);
    this.doseV = 0;
    this.doseP = 0;
    if (this.pendingDirection) {
      this.aux.doseV = new Float32Array(this.trail.t.length);
      this.aux.doseP = new Float32Array(this.trail.t.length);
    }
  }

  breakPhase() {
    this.stance = false;
    this.flatTime = null;
    this.prevStrideFlat = null;
    this.swing = null;
    this.quietFor = 0;
    this.quietStart = -1;
    this.misses = 0;
    this.prevRate = null;
    this.restRate = null;
    if (this.options.zupt) {
      this.v = ZERO;
      this.doseV = 0;
    }
  }

  abandonSwing(end) {
    if (this.swing) this.toe = this.swing.toe;
    if (this.swing && this.options.zupt) {
      // Without a reliable landing there is no way to correct this displacement.
      // Resume at the last measured footprint instead of keeping several metres of drift.
      this.p = this.swing.anchor;
      this.v = ZERO;
      this.doseP = this.swing.startDose;
      this.doseV = 0;
      for (let j = Math.max(0, this.swing.i0 + 1); j < end; j++) this.record(j);
    }
    this.breakPhase();
  }

  makeRoom() {
    const tr = this.trail;
    if (this.offline || (tr.n < tr.t.length && (!tr.n || this.t - tr.t[0] < FILTER.historyS))) return;
    const drop = Math.max(1, Math.floor(tr.n * FILTER.discardShare));
    for (const a of [...Object.values(tr), ...Object.values(this.aux)]) {
      if (ArrayBuffer.isView(a)) a.copyWithin(0, drop, tr.n);
    }
    tr.n -= drop;
    this.quietStart = Math.max(-1, this.quietStart - drop);
    if (this.swing) {
      this.swing.i0 -= drop;
      if (this.swing.i0 < 0) this.abandonSwing(tr.n);
    }
    // Keep the summaries. A partially evicted swing can no longer be drawn.
    for (let j = this.strides.length - 1; j >= 0 && this.strides[j].i0 >= 0; j--) {
      const s = this.strides[j];
      s.i0 -= drop;
      s.i1 -= drop;
      if (s.i0 < 0) s.i0 = s.i1 = -1;
    }
  }

  attitude(acc, gyro, dt, quiet) {
    const direction = unit(acc);
    const magnitude = len(acc);
    if (!this.q && direction && magnitude >= FILTER.minGravityG && magnitude <= FILTER.maxGravityG) {
      this.q = qfromTo(direction, UP);
    }
    const rate = scale(sub(gyro, this.bias), DEG);
    if (this.q && dt) {
      // A gyro sample describes the rate at its timestamp. Average the ends of the interval.
      const omega = this.prevRate ? scale(add(this.prevRate, rate), 0.5) : rate;
      this.q = qnormalize(qmul(this.q, qfromRotVec(scale(omega, dt))));
      if (this.stance && quiet && direction) {
        const upS = qrot(qconj(this.q), UP);
        this.q = qnormalize(qmul(this.q, qfromRotVec(scale(cross(direction, upS), FILTER.tiltGain * dt))));
        // Tremor alternates in sign. A planted pivot can also pass the stance gate,
        // but its sustained rotation is much larger than a plausible gyro offset.
        const smoothing = -Math.expm1(-dt / FILTER.restRateTimeS);
        this.restRate = this.restRate ? add(this.restRate, scale(sub(gyro, this.restRate), smoothing)) : [...gyro];
        if (this.t - this.flatTime > FILTER.biasAfterS && len(this.restRate) <= FILTER.biasGateDps) {
          const k = -Math.expm1(-dt / FILTER.biasTimeS);
          this.bias = this.bias.map((b, j) => clamp(b + (gyro[j] - b) * k, -FILTER.biasMaxDps, FILTER.biasMaxDps));
        }
      } else this.restRate = null;
    }
    this.prevRate = dt ? rate : null;
  }

  integrate(i) {
    const a = this.aux, dt = a.dt[i];
    const dir = this.errorDir ?? FORWARD;
    const lin = [a.ax[i] + this.extra * dir[0], a.ay[i] + this.extra * dir[1], a.az[i]];
    this.v = add(this.v, scale(lin, dt));
    this.p = add(this.p, scale(this.v, dt));
    if (this.pendingDirection) {
      this.doseV += this.extra * dt;
      this.doseP += this.doseV * dt;
    }
    this.record(i);
  }

  record(i) {
    writeMotion(this.trail, i, this.p, this.v);
    if (this.pendingDirection) {
      this.aux.doseV[i] = this.doseV;
      this.aux.doseP[i] = this.doseP;
    }
  }

  setErrorDirection(dir, i1) {
    const tr = this.trail, a = this.aux;
    const delta = [dir[0] - FORWARD[0], dir[1] - FORWARD[1], 0];
    for (let i = 0; i <= i1; i++) {
      tr.px[i] += delta[0] * a.doseP[i];
      tr.py[i] += delta[1] * a.doseP[i];
      tr.vx[i] += delta[0] * a.doseV[i];
      tr.vy[i] += delta[1] * a.doseV[i];
    }
    this.p = add(this.p, scale(delta, this.doseP));
    this.v = add(this.v, scale(delta, this.doseV));
    this.pendingDirection = false;
    this.errorDir = dir;
  }

  attitudeAt(i) {
    const a = this.aux;
    return [a.qx[i], a.qy[i], a.qz[i], a.qw[i]];
  }

  relativeAt(i) {
    return qmul(this.attitudeAt(i), qconj(this.qFlat));
  }

  // Take out a velocity error that grew linearly since toe-off. Integrating those corrected
  // velocities again makes the plotted displacement and the reported stride length agree.
  correct(i0, i1, residual) {
    const tr = this.trail, opts = this.options;
    const start = tr.t[i0], duration = tr.t[i1] - start;
    let p = position(tr, i0);
    const a = this.aux;
    if (this.pendingDirection) this.doseP = a.doseP[i0];
    const endDose = this.pendingDirection ? a.doseV[i1] : 0;
    for (let i = i0 + 1; i <= i1; i++) {
      const share = (tr.t[i] - start) / duration;
      let v = velocity(tr, i);
      if (opts.dedrift) v = sub(v, scale(residual, share));
      p = add(p, scale(v, this.aux.dt[i]));
      writeMotion(tr, i, p, v);
      if (this.pendingDirection) {
        if (opts.dedrift) a.doseV[i] -= endDose * share;
        this.doseP += a.doseV[i] * a.dt[i];
        a.doseP[i] = this.doseP;
      }
    }
    if (opts.levelGround) {
      // Spread the small height error smoothly. Both ends of this height correction have zero speed.
      const height = tr.pz[i1];
      for (let i = i0 + 1; i <= i1; i++) {
        const u = (tr.t[i] - start) / duration;
        tr.pz[i] -= height * u * u * (3 - 2 * u);
        tr.vz[i] -= height * 6 * u * (1 - u) / duration;
      }
    }
    this.p = position(tr, i1);
    this.v = ZERO;
    writeMotion(tr, i1, this.p, ZERO);
  }

  /** First abrupt impact near landing. Heel roll can make a later, larger pulse. */
  strikeSample(i0, i1) {
    const { t } = this.trail;
    const { accMag } = this.aux;
    let fallback = i0;
    for (let i = i0 + 1; i <= i1; i++) {
      if (t[i] <= t[i1] - FILTER.strikeFallbackS) fallback = i;
      if (i < i0 + 2 || t[i] < t[i1] - FILTER.strikeWindowS) continue;
      const rise = accMag[i - 1] - accMag[i - 2];
      const drop = accMag[i - 1] - accMag[i];
      // A sharp rise followed by a sharp drop is distinct from normal swing braking.
      if (rise > FILTER.impactJumpG && drop > FILTER.impactJumpG) return i;
    }
    return fallback;
  }

  finish(i1, last) {
    const tr = this.trail;
    const a = this.aux;
    const swing = this.swing;
    const { i0, tOff, stanceS } = swing;
    const tFlat = tr.t[i1], swingS = tFlat - tOff;
    // Use the rest-to-rest displacement for anatomy even in the deliberately drifting replay.
    // Linear velocity drift cancels when the mean of the two endpoint velocities is subtracted.
    const displacement = sub(position(tr, i1), position(tr, i0));
    const restToRest = sub(displacement, scale(add(velocity(tr, i0), velocity(tr, i1)), swingS / 2));
    if (this.pendingDirection) {
      restToRest[0] -= a.doseP[i1] - a.doseP[i0] - (a.doseV[i0] + a.doseV[i1]) * swingS / 2;
    }
    const direction = horizontal(restToRest);
    const valid = swingS >= this.options.minSwingS;
    // Set the lesson's error axis before publishing the first stride, including a shuffle.
    // If it has no horizontal displacement at all, the world X axis is an arbitrary heading.
    if (this.pendingDirection && valid) this.setErrorDirection(direction ?? FORWARD, last);
    const residual = velocity(tr, i1);
    if (valid) {
      this.lastRaw = { n: i1 - i0 + 1 };
      for (const k of ['t', ...MOTION]) this.lastRaw[k] = tr[k].slice(i0, i1 + 1);
    }
    if (this.options.zupt && i1 > i0) this.correct(i0, i1, residual);
    if (this.pendingDirection && this.options.zupt) this.doseV = 0;

    const footTurn = this.relativeAt(i1);
    // For the first stride the complete displacement is a better anatomical axis than
    // the first mid-swing speed, which can still point slightly sideways.
    const usefulDirection = valid && planeLength(restToRest) >= this.options.minStrideM ? direction : null;
    const initialToe = swing.toe ?? usefulDirection;
    this.toe = initialToe;
    if (initialToe) {
      const carried = horizontal(qrot(footTurn, [...initialToe, 0])) ?? initialToe;
      const turn = Math.acos(clamp(carried[0] * initialToe[0] + carried[1] * initialToe[1], -1, 1));
      this.toe = carried;
      if (usefulDirection && turn < FILTER.turnRad) {
        this.toe = horizontal(carried.map((v, j) => v + FILTER.headingGain * (direction[j] - v))) ?? carried;
      }
    }
    if (!valid) return null;

    const from = position(tr, i0), to = position(tr, i1);
    const diff = sub(to, from);
    const length = planeLength(diff);
    const dir = horizontal(diff) ?? this.toe ?? FORWARD;
    let clearance = 0, width = 0, peakSpeed = 0;
    const strike = this.strikeSample(i0, i1);
    for (let i = i0 + 1; i <= i1; i++) {
      // This is the rise of the sensor on the instep, not the clearance of the toe.
      clearance = Math.max(clearance, tr.pz[i] - from[2]);
      width = Math.max(width, Math.abs((tr.py[i] - from[1]) * dir[0] - (tr.px[i] - from[0]) * dir[1]));
      peakSpeed = Math.max(peakSpeed, Math.hypot(tr.vx[i], tr.vy[i], tr.vz[i]));
    }
    let toeOffDeg = 0, toeOff = i0;
    // The stance gate opens as the heel starts rising. Anatomical toe-off comes later,
    // at the most toes-down pose before heel strike.
    for (let i = i0; i <= strike; i++) {
      const angle = pitch(this.relativeAt(i), initialToe);
      if (angle < toeOffDeg) {
        toeOffDeg = angle;
        toeOff = i;
      }
    }
    const tPrevFlat = this.prevStrideFlat;
    // Waiting before taking a first step does not belong to a walking cycle.
    // A wobble that was too short to measure may have briefly interrupted the standing gate.
    // Measure the wait since the last completed landing so that wobble cannot start a gait cycle.
    const fromRest = tPrevFlat === null || this.strides.at(-1)?.tiny || tOff - tPrevFlat > FILTER.restBeforeStrideS;
    const strideS = fromRest ? null : tFlat - tPrevFlat;
    const tiny = length < this.options.minStrideM;
    // The textbook phases: the foot is in the air from toe-off to heel strike ("swing"), and on the
    // ground for the rest of the stride ("stance"), which is longer than the time it stands still.
    const tToeOff = tr.t[toeOff], tStrike = tr.t[strike], airS = tStrike - tToeOff;
    const stride = {
      index: this.strides.length, tOff, tFlat, tPrevFlat, swingS, stanceS, strideS, fromRest, tiny, from, to, length, dir,
      speed: fromRest ? null : length / strideS,
      cadence: fromRest ? null : 120 / strideS,
      stancePct: fromRest ? null : 100 * stanceS / strideS,
      clearance, width, peakSpeed, strikeDeg: pitch(this.relativeAt(strike), initialToe), toeOffDeg, residual, i0, i1,
      tToeOff, tStrike, airS, contactPct: fromRest ? null : 100 * clamp(1 - airS / strideS),
    };
    this.prevStrideFlat = tFlat;
    this.strides.push(stride);
    if (!tiny) this.strideCount++;
    return stride;
  }

  /** Consume acceleration [G], angular rate [deg/s] and the interval [s]. @returns {Frame} */
  push(acc, gyro, dt) {
    const tr = this.trail;
    const a = this.aux;
    const opts = this.options;
    const step = stepTime(dt);
    this.t += step;
    this.makeRoom();
    const i = tr.n++;
    if (!step) this.abandonSwing(i);
    const accMag = len(acc), gyroMag = len(sub(gyro, this.bias));
    const quiet = gyroMag < opts.gyroThresholdDps && Math.abs(accMag - 1) < opts.accThresholdG;
    this.attitude(acc, gyro, step, quiet);
    const q = this.q ?? QID;
    const baseLin = scale(sub(qrot(q, acc), UP), FILTER.gravity);
    tr.t[i] = this.t;
    tr.stance[i] = 0;
    a.dt[i] = step;
    a.accMag[i] = accMag;
    [a.ax[i], a.ay[i], a.az[i]] = baseLin;
    [a.qx[i], a.qy[i], a.qz[i], a.qw[i]] = q;
    let event = null, stride = null;
    if (quiet && step) {
      if (!this.quietFor) this.quietStart = i;
      this.quietFor += step;
      this.misses = 0;
    } else {
      this.quietFor = 0;
      this.misses++;
    }
    // One noisy packet shouldn't lift a planted shoe. After a second miss, include
    // the withheld acceleration so waiting for confirmation doesn't shorten the stride.
    if (this.stance && this.misses >= FILTER.leaveSamples) {
      const i0 = Math.max(0, i - this.misses);
      const tOff = tr.t[i0];
      this.swing = { i0, tOff, stanceS: tOff - this.flatTime, toe: this.toe,
        anchor: position(tr, i0), startDose: this.doseP, peakForwardSpeed: FILTER.headingSpeed };
      this.stance = false;
      event = 'toe-off';
      tr.stance.fill(0, i0 + 1, i);
      if (opts.zupt) {
        for (let j = i0 + 1; j < i; j++) this.integrate(j);
      }
    }
    if (this.swing && this.t - this.swing.tOff > FILTER.maxSwingS) this.abandonSwing(i);

    if (step && (!opts.zupt || this.swing)) this.integrate(i);
    else this.record(i);

    if (this.swing && !this.swing.toe && this.t - this.swing.tOff >= FILTER.headingAfterS) {
      const gained = sub(this.v, velocity(tr, this.swing.i0));
      const speed = planeLength(gained);
      if (speed > this.swing.peakForwardSpeed) {
        this.swing.peakForwardSpeed = speed;
        this.toe = horizontal(gained);
      }
    }
    // We know the foot has landed only after the quiet hold. The footprint and its
    // residual belong at the first quiet sample, not at the end of that wait.
    if (!this.stance && quiet && step && this.quietFor + 1e-9 >= opts.minStanceS && this.quietStart >= 0) {
      const first = this.quietStart;
      if (this.swing) stride = this.finish(first, i);
      this.qFlat = this.attitudeAt(first);
      this.flatTime = tr.t[first] - (first === 0 ? a.dt[first] : 0);
      this.stance = true;
      event = 'foot-flat';
      tr.stance.fill(1, first, i + 1);
      if (opts.zupt) {
        this.v = ZERO;
        if (opts.levelGround) this.p = [this.p[0], this.p[1], 0];
        for (let j = first; j <= i; j++) this.record(j);
      }
      this.swing = null;
    }
    if (this.stance) {
      tr.stance[i] = 1;
      if (quiet) {
        // The sensor can pivot slowly enough to stay inside the gate. Carry forward
        // through this yaw too, or the next stride starts with an obsolete toe direction.
        if (this.toe) this.toe = horizontal(qrot(qmul(q, qconj(this.qFlat)), [...this.toe, 0])) ?? this.toe;
        this.qFlat = q;
      }
    }
    const qFoot = this.stance || this.flatTime === null ? QID : qmul(q, qconj(this.qFlat));
    const d = this.errorDir ?? FORWARD;
    return {
      t: this.t, dt: step, acc: [...acc], gyro: [...gyro], accMag, gyroMag, gyroRawMag: len(gyro), q,
      lin: [baseLin[0] + this.extra * d[0], baseLin[1] + this.extra * d[1], baseLin[2]],
      quiet, stance: this.stance, stanceFor: this.stance ? this.t - this.flatTime : 0,
      swingFor: this.swing ? this.t - this.swing.tOff : 0, v: this.v, p: this.p, speed: len(this.v),
      qFoot, toe: this.toe, pitchDeg: pitch(qFoot, this.toe), event, stride, strideCount: this.strideCount,
    };
  }
}

/** A timestamped ring of raw packets. Time is since clear(), even after the oldest packets expire. */
export class Tape {
  constructor(seconds = FILTER.historyS, rate = FILTER.rate) {
    this.seconds = seconds;
    this.capacity = Math.max(1, Math.ceil(seconds * rate));
    this.times = new Float64Array(this.capacity);
    this.dt = new Float32Array(this.capacity);
    this.acc = new Float32Array(3 * this.capacity);
    this.gyro = new Float32Array(3 * this.capacity);
    this.clear();
  }

  clear() {
    this.head = 0;
    this.n = 0;
    this.time = 0;
  }

  get duration() {
    return this.n ? this.time - this.times[this.head] + stepTime(this.dt[this.head]) : 0;
  }

  push(acc, gyro, dt) {
    const step = stepTime(dt);
    this.time += step;
    while (this.n && (this.n === this.capacity || this.time - this.times[this.head] >= this.seconds)) {
      this.head = (this.head + 1) % this.capacity;
      this.n--;
    }
    const i = (this.head + this.n++) % this.capacity;
    this.times[i] = this.time;
    this.dt[i] = dt;
    this.acc.set(acc, 3 * i);
    this.gyro.set(gyro, 3 * i);
  }

  /** (t0, t1] uses packet-end timestamps, so adjoining slices never duplicate a packet. */
  slice(t0, t1) {
    let start = 0;
    while (start < this.n && this.times[(this.head + start) % this.capacity] <= t0) start++;
    let n = 0;
    while (start + n < this.n && this.times[(this.head + start + n) % this.capacity] <= t1) n++;
    const acc = new Float32Array(n * 3), gyro = new Float32Array(n * 3), dt = new Float32Array(n);
    for (let j = 0; j < n; j++) {
      const i = (this.head + start + j) % this.capacity;
      dt[j] = this.dt[i];
      acc.set(this.acc.subarray(i * 3, i * 3 + 3), j * 3);
      gyro.set(this.gyro.subarray(i * 3, i * 3 + 3), j * 3);
    }
    return { n, acc, gyro, dt };
  }
}

/** Starts at a departure from rest and emits once the walker has returned to rest. */
export class WalkCapture {
  constructor(tape, options = {}) {
    this.tape = tape;
    this.options = { ...CAPTURE, ...options };
    this.t0 = null;
    this.strides = [];
    this.stoodFor = 0;
    this.lastTime = 0;
    this.waitForRest = false;
  }

  update(frame) {
    const { t, dt, event, stanceFor, swingFor, stride } = frame;
    const o = this.options;
    if (!dt || t < this.lastTime) {
      this.t0 = null;
      this.strides = [];
      this.stoodFor = 0;
      this.waitForRest = false;
    }
    this.lastTime = t;
    if (stanceFor >= o.endStanceS) this.waitForRest = false;
    if (this.t0 === null && !this.waitForRest && event === 'toe-off' && this.stoodFor >= o.startStanceS) {
      this.t0 = Math.max(0, t - swingFor - o.preRollS);
      this.strides = [];
    }
    this.stoodFor = stanceFor;
    if (this.t0 === null) return null;
    if (stride && !stride.tiny) this.strides.push(stride);
    if (stanceFor < o.endStanceS && t - this.t0 < o.maxS) return null;
    const t0 = this.t0, strides = this.strides;
    this.waitForRest = stanceFor < o.endStanceS;
    this.t0 = null;
    this.strides = [];
    if (strides.length < o.minStrides) return null;
    return { samples: this.tape.slice(t0, t), strides, t0, t1: t, limited: this.waitForRest };
  }
}

const STAT_KEYS = ['length', 'strideS', 'speed', 'cadence', 'stancePct', 'contactPct', 'airS', 'clearance', 'strikeDeg', 'toeOffDeg'];

/** Replay the same raw packets through the live filter, including each correction to the trail. @returns {Walk} */
export function analyze(samples, options = {}) {
  const { n, acc, gyro, dt } = samples;
  const tracker = new ZuptTracker(options, n);
  const tr = tracker.trail;
  const walk = {
    options: tracker.options, n, t: tr.t, stance: tr.stance, quiet: new Uint8Array(n), qFoot: new Float32Array(4 * n),
  };
  for (const k of MOTION) walk[k] = tr[k];
  for (const k of ['accMag', 'gyroMag', 'ax', 'ay', 'az', 'gx', 'gy', 'gz', 'speed', 'pitch', 'toeYaw']) walk[k] = new Float32Array(n);
  let stances = 0;
  for (let i = 0; i < n; i++) {
    const j = 3 * i;
    const f = tracker.push([acc[j], acc[j + 1], acc[j + 2]], [gyro[j], gyro[j + 1], gyro[j + 2]], dt[i]);
    [walk.ax[i], walk.ay[i], walk.az[i]] = f.acc;
    [walk.gx[i], walk.gy[i], walk.gz[i]] = f.gyro;
    walk.accMag[i] = f.accMag;
    walk.gyroMag[i] = f.gyroMag;
    walk.quiet[i] = Number(f.quiet);
    walk.pitch[i] = f.pitchDeg;
    walk.qFoot.set(f.qFoot, 4 * i);
    walk.toeYaw[i] = f.toe ? Math.atan2(f.toe[1], f.toe[0]) : NaN;
    if (f.event === 'foot-flat') {
      stances++;
      // The quiet lead-in was still tentative when those live frames were emitted.
      for (let k = tracker.quietStart; k < i; k++) walk.toeYaw[k] = walk.toeYaw[i];
    }
  }
  for (let i = 0; i < n; i++) {
    walk.speed[i] = Math.hypot(tr.vx[i], tr.vy[i], tr.vz[i]);
    if (tr.stance[i]) {
      walk.qFoot.set(QID, i * 4);
      walk.pitch[i] = 0;
    }
  }
  const strides = tracker.strides;
  const walking = strides.filter(stride => !stride.tiny);
  const stats = { strides: walking.length };
  for (const key of STAT_KEYS) {
    // A first stride has a length and a height, even though it has no period or speed.
    const values = walking.map(stride => stride[key]).filter(Number.isFinite);
    const sum = values.reduce((total, value) => total + value, 0);
    stats[key] = values.length ? sum / values.length : null;
  }
  const distance = walking.reduce((sum, stride) => sum + stride.length, 0);
  const first = tr.stance.indexOf(1), last = tr.stance.lastIndexOf(1);
  const closure = first < 0 ? 0 : Math.hypot(tr.px[last] - tr.px[first], tr.py[last] - tr.py[first]);
  return { ...walk, duration: tracker.t, strides, heading: walking[0]?.dir ?? null, distance, closure, stances, stats };
}
