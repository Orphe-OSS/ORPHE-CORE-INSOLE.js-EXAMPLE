// Read one foot's IMU stream in the browser. Column order and extra pressure or quaternion
// channels do not matter. The tracker receives the same G, degrees/s and seconds as from BLE.
import { Tape, WalkCapture, ZuptTracker } from './zupt.js';

const AXES = ['x', 'y', 'z'];
const DAY_S = 24 * 60 * 60;
const CLOCK = /^(\d{2}):(\d{2}):(\d{2})[:.](\d{3})$/;

function cells(line) {
  // Numeric exports usually need only split. Honour quoted headers and extra quoted CSV fields.
  if (!line.includes('"')) return line.split(',').map(cell => cell.trim());
  const fields = [];
  let value = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"' && quoted && line[i + 1] === '"') {
      value += '"';
      i++;
    } else if (c === '"') quoted = !quoted;
    else if (c === ',' && !quoted) {
      fields.push(value.trim());
      value = '';
    } else value += c;
  }
  if (quoted) throw new Error('recording.values');
  fields.push(value.trim());
  return fields;
}

function sensorColumns(header, sensor, unit) {
  // The toolkit also exports *unconverted* acc_x / gyro_x. Only its converted values have
  // the same physical units as the public sample files and the FIFO recorder.
  const formats = [
    AXES.map(axis => 'converted_' + sensor + '_' + axis),
    AXES.map(axis => sensor + '_' + axis + '[' + unit + ']'),
    AXES.map(axis => sensor + axis),
  ];
  for (const names of formats) {
    const indices = names.map(name => header.indexOf(name));
    if (indices.every(i => i >= 0)) return indices;
  }
  throw new Error('recording.columns');
}

function numeric(cell) {
  if (!cell || !Number.isFinite(Number(cell))) throw new Error('recording.values');
  return Number(cell);
}

function timestamp(cell, clock) {
  if (!clock) return numeric(cell);
  const match = CLOCK.exec(cell);
  if (!match) throw new Error('recording.time');
  const [h, m, s, ms] = match.slice(1).map(Number);
  if (h > 23 || m > 59 || s > 59) throw new Error('recording.time');
  return h * 3600 + m * 60 + s + ms / 1000;
}

/** Parse a public sensor CSV, a FIFO download or a toolkit raw export into interleaved IMU samples. */
export function parseRecording(text) {
  const lines = text.trim().split(/\r\n|[\n\r]/).filter(line => line.trim());
  if (lines.length < 3) throw new Error('recording.short');
  const header = cells(lines[0]).map(field => field.toLowerCase());
  const time = header.indexOf('timestamp');
  if (time < 0) throw new Error('recording.columns');
  const acc = sensorColumns(header, 'acc', 'g');
  const gyro = sensorColumns(header, 'gyro', 'dps');
  const n = lines.length - 1;
  const samples = { n, acc: new Float32Array(n * 3), gyro: new Float32Array(n * 3), dt: new Float32Array(n) };
  const intervals = [];
  let previous;
  let clock;
  for (let i = 0; i < n; i++) {
    const row = cells(lines[i + 1]);
    if (i === 0) clock = CLOCK.test(row[time]);
    const now = timestamp(row[time], clock);
    if (i > 0) {
      let delta = now - previous;
      if (clock && delta < -DAY_S / 2) delta += DAY_S; // The FIFO clock can cross midnight.
      if (delta <= 0) throw new Error('recording.time');
      samples.dt[i] = delta;
      intervals.push(delta);
    }
    previous = now;
    for (let axis = 0; axis < 3; axis++) {
      samples.acc[3 * i + axis] = numeric(row[acc[axis]]);
      samples.gyro[3 * i + axis] = numeric(row[gyro[axis]]);
    }
  }
  // A 50–208 Hz IMU normally has 0.005–0.020 seconds (5–20 ms) between rows. Use the
  // median interval so an absolute epoch, a zero-based timer or a missing packet all work.
  intervals.sort((a, b) => a - b);
  const typical = intervals[Math.floor(intervals.length / 2)];
  const scale = !clock && typical >= 1 ? 0.001 : 1;
  samples.dt[0] = typical;
  for (let i = 0; i < n; i++) {
    samples.dt[i] *= scale;
    if (!Number.isFinite(samples.dt[i]) || samples.dt[i] <= 0) throw new Error('recording.time');
  }
  if (!samples.acc.every(Number.isFinite) || !samples.gyro.every(Number.isFinite)) throw new Error('recording.values');
  return samples;
}

function pushSample(samples, i, feed) {
  const start = 3 * i;
  feed(samples.acc.subarray(start, start + 3), samples.gyro.subarray(start, start + 3), samples.dt[i]);
}

/** A file has a known endpoint. A final planted foot can finish a capture even if the
 * recorder stopped just before the live detector's full waiting period elapsed. */
export function captureAtFileEnd(cutter, frame) {
  const { t0, strides, options } = cutter;
  if (t0 === null || !frame?.stance || frame.stanceFor < options.startStanceS) return null;
  if (strides.filter(s => !s.tiny).length < options.minStrides) return null;
  return { samples: cutter.tape.slice(t0, frame.t), strides, t0, t1: frame.t };
}

/** Pick the rest-to-rest capture with the most timed strides before the lab opens. */
export function bestCapture(samples) {
  const tape = new Tape();
  const tracker = new ZuptTracker();
  const cutter = new WalkCapture(tape);
  let best = null;
  let bestCount = -1;
  let frame;
  function consider(capture) {
    if (!capture) return;
    const count = capture.strides.filter(s => !s.tiny && !s.fromRest).length;
    if (count > bestCount) {
      best = capture;
      bestCount = count;
    }
  }
  function feed(acc, gyro, dt) {
    tape.push(acc, gyro, dt);
    frame = tracker.push(acc, gyro, dt);
    consider(cutter.update(frame));
  }
  for (let i = 0; i < samples.n; i++) pushSample(samples, i, feed);
  if (!frame?.t) throw new Error('recording.rate');
  consider(captureAtFileEnd(cutter, frame));
  // A clip may end in mid-walk or contain only standing. Its actual signal can still be
  // explored in a lab. The live gait lessons only publish results from completed captures.
  return best ?? { samples };
}

/** Play recorded intervals on the animation clock. Restart the filter at the seam between loops. */
export function createRecordingPlayer(samples) {
  const duration = samples.dt.reduce((total, dt) => total + dt, 0);
  let i = 0;
  let elapsed = 0;
  return {
    reset() {
      i = 0;
      elapsed = 0;
    },
    advance(seconds, feed, onLoop) {
      if (!Number.isFinite(seconds) || seconds <= 0) return;
      elapsed += seconds;
      // Very short clips can loop many times between two paints. Play one full pass
      // and keep the correct phase instead of repeating invisible loops on the UI thread.
      if (elapsed > 2 * duration) elapsed = duration + elapsed % duration;
      while (elapsed >= samples.dt[i]) {
        elapsed -= samples.dt[i];
        pushSample(samples, i, feed);
        i++;
        if (i === samples.n) {
          i = 0;
          onLoop();
        }
      }
    },
  };
}
