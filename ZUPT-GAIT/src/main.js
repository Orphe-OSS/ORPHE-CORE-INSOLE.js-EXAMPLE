// A CORE, the virtual walker and a recording all feed the same tracker and tape.
// Lab controls replay saved samples, so moving a slider never changes what was measured.
import { Tape, WalkCapture, ZuptTracker, ZUPT_DEFAULTS, analyze } from './zupt.js';
import { createWalker, SCRIPT_FOR_STEP, SCRIPTS } from './walker.js';
import { bestCapture, captureAtFileEnd, createRecordingPlayer, parseRecording } from './recording.js';
import { STEPS, TARGETS, createContext, createDetector, judgeThreshold } from './missions.js';
import { createScene } from './scene.js';
import { createCharts } from './charts.js';
import { createInstrument } from './instruments.js';
import { positionError } from './plots.js';
import { createFigure } from './figures.js';
import { translator, LANGS } from './i18n.js';
import { THEMES, applyTheme } from './theme.js';
import { createSound } from './sound.js';
import { SONIFY_STEPS, createLandingWatch, heightVoice, strikeNote } from './sonify.js';
import { bluetoothAvailable, createDevice } from './device.js';
import { clamp } from './vec.js';

const UI = Object.freeze({
  store: 'orphe-zupt-gait',
  readoutMs: 100, // Ten number changes per second keeps the meters readable.
  maxFrameS: 0.25, // Resume a paused/backgrounded page without fast-forwarding the lesson.
  dimensions: 4, // Only the most recent dimension lines travel with the shoe.
  teachingTiltDeg: 0.5, // Give the tilt slider a visible starting error.
  visibleGhostM: 0.025, // At the follow camera's scale this is several pixels of separation.
  headingAgreement: Math.cos(Math.PI / 4), // Keep the camera level on similar walks.
  coreInterval: 0.005, // First packet on a 200 Hz CORE.
});
const FIGURES = Object.freeze({ intro: 'attach', a2: 'cycle', b1: 'chain' });
const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const params = new URLSearchParams(location.search);
const phone = window.matchMedia('(max-width: 760px)');
function preferences() {
  try { return JSON.parse(localStorage.getItem(UI.store)) ?? {}; }
  catch { return {}; }
}
const saved = preferences();
const sound = createSound();
sound.enabled = saved.sound !== false;
sound.sonifyEnabled = saved.sonify !== false;
/** Text sizes of the lesson card the A− / A+ control steps through. */
const TEXT_SCALES = [0.85, 1, 1.15, 1.3, 1.5, 1.75];
const nearestTextScale = value => {
  const wanted = Number(value);
  if (!(wanted > 0)) return null;
  return TEXT_SCALES.reduce((best, scale) => (Math.abs(scale - wanted) < Math.abs(best - wanted) ? scale : best), 1);
};
const state = {
  lang: [params.get('lang'), saved.lang].find(v => LANGS.includes(v)) ?? 'ja',
  theme: [params.get('theme'), saved.theme].find(v => THEMES.includes(v)) ?? 'dark',
  textScale: nearestTextScale(params.get('text')) ?? nearestTextScale(saved.text) ?? 1,
  source: 'none', conn: 'disconnected', notice: '', stepIndex: 0, done: new Set(),
  filename: '',
  capture: null, reference: null, walk: null, labOptions: {}, replay: null, verdict: null,
};
function save() {
  try { localStorage.setItem(UI.store, JSON.stringify({ lang: state.lang, theme: state.theme, text: state.textScale, sound: sound.enabled, sonify: sound.sonifyEnabled })); }
  catch { /* Storage may be disabled. */ }
}
let t = translator(state.lang);
applyTheme(state.theme);
document.documentElement.style.setProperty('--ts', String(state.textScale));
const current = () => STEPS[state.stepIndex];
/** This lesson is being played as sound: a tone for the foot's height and a note for each landing. */
const sonifying = () => sound.sonifyEnabled && SONIFY_STEPS.includes(current().id);
const landingWatch = createLandingWatch();
/** Sound follows the foot on screen: the live one, or the replayed walk while it plays. */
function hearGait(view) {
  const r = state.replay, frame = view.frame;
  if (!sonifying() || !frame) { sound.follow(null); return; }
  const strides = r ? view.walk.strides.filter(s => !s.tiny) : view.liveStrides;
  const landed = r ? strides.findLastIndex(s => s.tFlat <= r.time) + 1 : strides.length;
  const audible = unlocked && (!r || r.playing);
  if (landingWatch(r ? view.walk : strides, landed) && audible) sound.pluck(strikeNote(strides[landed - 1].strikeDeg));
  sound.follow(audible ? heightVoice(frame.p[2], frame.stance) : null);
}
const sonifyHooks = {
  get enabled() { return sound.sonifyEnabled; },
  toggle() {
    sound.sonifyEnabled = !sound.sonifyEnabled;
    if (sound.sonifyEnabled) { sound.unlock(); sound.pluck(strikeNote(0)); } // a sample, and proof that it is on
    save();
  },
};
const lab = () => current().view === 'lab';
const ctx = createContext();
const detectors = new Map();
let detector = null;
let instrument = () => {};
const paces = { slow: null, fast: null };
let plain = null, raw = null;
const scene = createScene($('[data-scene]'));
const charts = createCharts($('.charts'), seek);
const walker = createWalker();
const tape = new Tape();
const tracker = new ZuptTracker();
const live = { tape, tracker, cutter: new WalkCapture(tape), frame: null, heading: null,
  start: [0, 0, 0], startTime: 0, strides: [], distance: 0, lastWalk: null, lastCapture: null,
  needsHeading: true, pendingSegment: null };
let recording = null;
let sourceRevision = 0; // Ignore an older file read if the learner chose another source in the meantime.
let sampleDebt = 0, lastTimestamp, lastSlow = -Infinity;
let practiceSeed = 7;
let unlocked = false;
function unlock() {
  if (!unlocked) { unlocked = true; sound.unlock(); }
}
document.addEventListener('pointerdown', unlock, { once: true });
document.addEventListener('keydown', unlock, { once: true });
document.addEventListener('click', unlock, { once: true, capture: true });

function resetStream(keepHeading = false) {
  tape.clear();
  tracker.reset();
  charts.clear();
  Object.assign(live, { cutter: new WalkCapture(tape), frame: null, start: [0, 0, 0], startTime: 0,
    strides: [], distance: 0, needsHeading: true, pendingSegment: null, heading: keepHeading ? live.heading : null });
  sampleDebt = 0;
  lastTimestamp = undefined;
}
function forgetWalk() {
  state.capture = state.reference = state.walk = state.replay = state.verdict = plain = raw = null;
  live.lastWalk = null;
  live.lastCapture = null;
  live.pendingSegment = null;
  scene.reset();
}
function setSource(source) {
  // A learner can measure the two d2 paces in separate files.
  const comparingFiles = source === 'file' && state.source === 'file';
  sourceRevision++;
  recording = null;
  state.filename = '';
  state.source = source;
  resetStream();
  forgetWalk();
  if (!comparingFiles) paces.fast = paces.slow = null;
  for (const [id, d] of detectors) {
    if (!d.state.done && !(comparingFiles && id === 'd2')) detectors.delete(id);
  }
  useDetector();
}
function useDetector() {
  const step = current();
  if (step.mission && !detectors.has(step.id)) detectors.set(step.id, createDetector(step.mission, ctx));
  detector = detectors.get(step.id) ?? null;
}
function checkMission() {
  if (!detector?.state.done || state.done.has(current().id)) return;
  state.done.add(current().id);
  if (unlocked) sound.chime();
  renderMission();
  renderSteps();
  const step = current();
  requestAnimationFrame(() => {
    if (current() !== step) return;
    const card = $('.lesson-scroll');
    const learned = $('[data-learned]');
    const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';
    if (getComputedStyle(card).overflowY === 'visible') {
      learned.scrollIntoView({ block: 'nearest', behavior });
    } else {
      const bottom = learned.getBoundingClientRect().bottom - card.getBoundingClientRect().bottom;
      if (bottom > 0) card.scrollBy({ top: bottom + 8, behavior });
    }
  });
}
function sendAction(action) {
  detector?.visit(action);
  checkMission();
}

/** The detector and the charts keep listening even while a real walk is playing back. */
function feed(acc, gyro, dt) {
  const previousFoot = live.frame;
  tape.push(acc, gyro, dt);
  const frame = tracker.push(acc, gyro, dt);
  live.frame = frame;
  const previousStart = live.cutter.t0;
  const capture = live.cutter.update(frame);
  if (previousStart === null && live.cutter.t0 !== null) {
    live.start = previousFoot?.p ?? frame.p;
    live.startTime = live.cutter.t0;
    live.strides = [];
    live.distance = 0;
    live.needsHeading = true;
    live.pendingSegment = null;
  }
  if (frame.stride && !frame.stride.tiny) {
    live.strides.push(frame.stride);
    live.distance += frame.stride.length;
  }
  if (frame.stride && !frame.stride.tiny && live.needsHeading) {
    const dir = frame.stride.dir, h = live.heading;
    if (!h || Math.abs(dir[0] * h[0] + dir[1] * h[1]) < UI.headingAgreement) live.heading = dir;
    live.needsHeading = false;
  }
  charts.push(frame, live.start);
  // where the landing has its own note, the plain tick would only blur it
  if (frame.event === 'foot-flat' && unlocked && !sonifying()) sound.tick();
  if (frame.event === 'toe-off' && state.replay && !lab() && state.source === 'core') returnLive();
  if (detector && !lab() && detector.update(frame).justDone) checkMission();
  if (capture) {
    // The tape limits a lab segment to a minute. The wearer can still be walking at
    // that boundary, so wait for the actual rest before offering the segment for review.
    if (live.cutter.waitForRest) live.pendingSegment = capture;
    else acceptCapture(capture, true);
  }
  if (!frame.dt) live.pendingSegment = null;
  if (live.pendingSegment && frame.stanceFor >= live.cutter.options.endStanceS) {
    acceptCapture(live.pendingSegment, true);
    live.pendingSegment = null;
  }
}

/** Entering a demo lab directly still uses the complete acquisition path, including its rest periods. */
function demoCapture() {
  const sim = createWalker({ seed: practiceSeed++ });
  const source = new Tape();
  const filter = new ZuptTracker();
  const cutter = new WalkCapture(source);
  const script = SCRIPT_FOR_STEP[current().id];
  sim.setScript(script);
  for (let i = 0; i < Math.ceil(SCRIPTS[script].period * sim.rate); i++) {
    const { acc, gyro, dt } = sim.next();
    source.push(acc, gyro, dt);
    const result = cutter.update(filter.push(acc, gyro, dt));
    if (result) return result;
  }
  throw new Error('The demo script must include a complete walk.');
}
function acceptCapture(capture, fromLive = false) {
  state.capture = capture;
  const ref = analyze(capture.samples);
  ref.limited = capture.limited === true;
  state.reference = ref;
  if (fromLive) {
    live.lastWalk = ref;
    live.lastCapture = capture;
  }
  plain = raw = null;
  if (current().id === 'd2' && ref.stats.strides >= TARGETS.minMeanStrides && Number.isFinite(ref.stats.speed)) {
    if (!paces.slow || ref.stats.speed < paces.slow.stats.speed) paces.slow = ref;
    if (!paces.fast || ref.stats.speed > paces.fast.stats.speed) paces.fast = ref;
  }
  if (!(current().id === 'd4' && ref.limited) && detector?.capture(ref).justDone) checkMission();
  if (lab() || state.source === 'core') beginReplay();
  else {
    state.walk = ref;
    renderPlayback();
  }
}

function defaults(id) {
  const options = { ...ZUPT_DEFAULTS };
  if (['b1', 'b2', 'c1'].includes(id)) options.zupt = false;
  if (id === 'b2') options.tiltErrorDeg = UI.teachingTiltDeg; // Start with a visible curve below the mission target.
  if (id === 'c2') options.dedrift = false;
  return options;
}
function analyseOptions() {
  const ref = state.reference;
  if (!ref) return;
  const opt = state.labOptions, samples = state.capture.samples;
  const id = current().id;
  if (['b1', 'b2', 'c1'].includes(id)) plain ??= analyze(samples, { zupt: false });
  if (id === 'c2') raw ??= analyze(samples, { dedrift: false });
  if (id === 'a3' && opt.gyroThresholdDps !== ZUPT_DEFAULTS.gyroThresholdDps) state.walk = analyze(samples, opt);
  else if (!opt.zupt) state.walk = opt.tiltErrorDeg ? analyze(samples, opt) : plain;
  else if (!opt.dedrift) state.walk = raw;
  else state.walk = ref;
  if (id === 'a3') {
    state.verdict = judgeThreshold(state.walk, ref);
    sendAction({ verdict: state.verdict });
  }
  if (id === 'b2') sendAction({ tiltErrorDeg: opt.tiltErrorDeg });
  if (id === 'c1') sendAction(opt.zupt ? 'on' : 'off');
  if (id === 'c2') sendAction(opt.dedrift ? 'fixed' : 'raw');
}
function setOptions(patch) {
  if (!lab() || !state.replay) return;
  Object.assign(state.labOptions, patch);
  analyseOptions();
  state.replay.syncLanding = true;
  paintBands();
  lastSlow = -Infinity;
  if (state.done.has(current().id)) renderMission();
}
function beginReplay() {
  if (!state.capture) return;
  state.replay = { time: 0, playing: true, heading: null, played: 0 };
  if (lab()) {
    analyseOptions();
    if (state.done.has(current().id)) renderMission();
  } else state.walk = state.reference;
  scene.reset();
  paintBands();
  renderPlayback();
  lastSlow = -Infinity;
}
function returnLive() {
  state.replay = null;
  scene.reset();
  renderPlayback();
}
function recordAgain() {
  forgetWalk();
  // A partly recorded walk predating the request must not come back as the new recording.
  live.cutter = new WalkCapture(tape);
  if (state.source === 'demo' && lab()) acceptCapture(demoCapture());
  if (state.source === 'file') {
    recording.player.reset();
    resetStream();
    if (lab()) acceptCapture(recording.capture);
  }
  renderPlayback();
  renderMission();
  lastSlow = -Infinity;
}
function seek(seconds) {
  const r = state.replay;
  if (!r) return;
  r.time = clamp(seconds, 0, state.walk.duration);
  r.playing = false;
  r.played = 0;
  r.syncLanding = true;
  scene.reset();
  renderPlayback();
  lastSlow = -Infinity;
}
function advanceReplay(dt) {
  const r = state.replay;
  if (!r?.playing) return;
  const duration = state.walk.duration;
  r.time += dt;
  r.played += dt;
  if (r.played >= duration && current().id === 'b1' && !detector.state.done) sendAction('played');
  if (r.time >= duration) { r.time %= duration; scene.reset(); }
}

/** Feed exactly the samples due on the file's clock. A loop starts from a fresh orientation. */
function pumpFile(seconds) {
  if (state.source !== 'file' || lab() || state.replay) return;
  recording.player.advance(seconds, feed, () => {
    let capture = captureAtFileEnd(live.cutter, live.frame);
    if (live.pendingSegment && live.frame.stanceFor >= live.cutter.options.startStanceS) capture = live.pendingSegment;
    if (capture) acceptCapture(capture, true);
    resetStream();
    scene.reset();
  });
}
function pumpDemo(seconds) {
  if (state.source !== 'demo' || lab() || state.replay) return;
  sampleDebt += seconds * walker.rate;
  const count = Math.floor(sampleDebt);
  sampleDebt -= count;
  for (let i = 0; i < count; i++) {
    const { acc, gyro, dt } = walker.next();
    feed(acc, gyro, dt);
  }
}

const device = createDevice({
  onSample({ acc, gyro, timestamp }) {
    if (state.source !== 'core') return;
    let dt = UI.coreInterval;
    if (timestamp === undefined) {
      dt = 1 / clamp(device.rate || 50, 20, 250);
      if (state.notice !== 'conn.lowres') setNotice('conn.lowres');
    } else {
      if (lastTimestamp !== undefined && timestamp > lastTimestamp) dt = (timestamp - lastTimestamp) / 1000;
      lastTimestamp = timestamp;
    }
    feed(acc, gyro, dt);
  },
  onState(next, detail) {
    state.conn = next;
    if (next === 'connected') {
      if (state.source !== 'core') setSource('core');
      lastTimestamp = undefined;
      setNotice('');
    } else if (next === 'reconnecting') {
      // The missing packets can contain a whole stride. Wait for a new rest before measuring.
      resetStream(true);
    } else if (next === 'disconnected') {
      if (state.source === 'core') { state.source = 'none'; resetStream(); }
      setNotice(detail === 'failed' ? 'conn.failed' : '');
    } else setNotice('');
    renderConnection();
    renderPlayback();
  },
});
function startDemo() {
  if (state.source === 'core') device.disconnect();
  setSource('demo');
  walker.setScript(SCRIPT_FOR_STEP[current().id]);
  if (lab()) acceptCapture(demoCapture());
  setNotice('');
  renderConnection();
  renderPlayback();
  renderMission();
}
function stopDemo() {
  setSource('none');
  renderConnection();
  renderPlayback();
  renderMission();
}

/** Open a local CSV. Validation finishes before switching away from the current source. */
function loadRecording(text, name) {
  let samples, capture;
  try {
    samples = parseRecording(text);
    capture = bestCapture(samples);
  } catch (error) {
    const key = String(error.message);
    setNotice(key.startsWith('recording.') ? key : 'recording.read');
    return false;
  }
  if (state.source === 'core') device.disconnect();
  setSource('file');
  state.filename = name || 'recording.csv';
  recording = { player: createRecordingPlayer(samples), capture };
  if (lab()) acceptCapture(capture);
  setNotice('');
  renderConnection();
  renderPlayback();
  renderMission();
  return true;
}

async function openFile(file) {
  if (!file) return;
  const revision = ++sourceRevision;
  try {
    const text = await file.text();
    if (revision === sourceRevision) loadRecording(text, file.name);
  } catch {
    if (revision === sourceRevision) setNotice('recording.read');
  }
}

function openStep(which) {
  const index = typeof which === 'string' ? STEPS.findIndex(s => s.id === which) : which;
  const nextIndex = Number.isInteger(index) ? clamp(index, 0, STEPS.length - 1) : 0;
  // Next becomes available at the sixth landing, just before WalkCapture closes the recording.
  // Finish the demo's trailing rest so the threshold lab gets the six steps the learner just saw.
  if (state.source === 'demo' && current().id === 'a2' && STEPS[nextIndex].view === 'lab' &&
      live.frame?.stance && live.cutter.t0 !== null && live.strides.length >= TARGETS.walkStrides) {
    pumpDemo(Math.max(0, live.cutter.options.endStanceS - live.frame.stanceFor) + 2 / walker.rate);
  }
  state.stepIndex = nextIndex;
  const step = current();
  useDetector();
  state.replay = null;
  state.walk = state.reference;
  state.verdict = null;
  state.labOptions = defaults(step.id);
  if (state.source === 'demo' && !lab()) {
    resetStream(true);
    walker.setScript(SCRIPT_FOR_STEP[step.id]);
  }
  if (state.source === 'file' && !lab()) {
    recording.player.reset();
    resetStream();
    // An unfinished file is still useful for experimenting with a threshold. Only a
    // completed walk can supply the review button and gait results in a live lesson.
    state.capture = live.lastCapture;
    state.walk = state.reference = live.lastWalk;
    plain = raw = null;
  }
  if (lab()) {
    if (state.source === 'file') acceptCapture(recording.capture);
    else if (state.capture) beginReplay();
    else if (state.source === 'demo') acceptCapture(demoCapture());
  }
  scene.reset();
  const url = new URL(location.href);
  if (url.searchParams.has('step')) url.searchParams.set('step', step.id);
  url.hash = step.id;
  history.replaceState(null, '', url);
  renderLesson();
  renderSteps();
  renderPlayback();
  $('.lesson-scroll').scrollTop = 0;
}
function stepVars() {
  const id = current().id;
  let n = TARGETS.minMeanStrides;
  if (id === 'a2') n = TARGETS.walkStrides;
  if (id === 'd1') n = TARGETS.captureStrides;
  return { n, s: TARGETS.standS, m: TARGETS.loopM, deg: TARGETS.tiltDeg, pct: TARGETS.paceDifference * 100,
    cm: TARGETS.clearanceM * 100, error: plain && state.reference ? positionError(plain, state.reference, plain.n - 1).toFixed(1) : '–' };
}
function setNotice(key) {
  state.notice = key;
  const message = key || (!bluetoothAvailable() && state.source === 'none' ? 'conn.unsupported' : '');
  const fileError = message.startsWith('recording.');
  const alert = $('[data-file-error]');
  alert.hidden = !fileError;
  alert.textContent = fileError ? t(message) : '';
  $('[data-notice]').hidden = !message || fileError;
  $('[data-notice]').textContent = message ? t(message) : '';
}
function renderConnection() {
  const source = state.source, busy = state.conn === 'connecting';
  let key = source;
  if (source === 'core') key = state.conn;
  if (busy) key = 'connecting';
  $('[data-conn]').dataset.state = key;
  const label = $('[data-conn-label]');
  label.title = key === 'file' ? state.filename : t('conn.' + key);
  if (source === 'core' && device.name) label.title += ' · ' + device.name;
  label.textContent = phone.matches && key === 'demo' ? t('conn.demoShort') : label.title;
  for (const btn of $$('[data-connect]')) {
    btn.disabled = busy || !bluetoothAvailable();
    btn.classList.toggle('primary', source !== 'core');
    btn.textContent = t(source === 'core' ? 'ui.disconnect' : 'ui.connect');
  }
  for (const btn of $$('[data-demo]')) {
    btn.hidden = source === 'core';
    btn.disabled = busy;
    btn.textContent = t(source === 'demo' ? 'ui.demo.stop' : 'ui.demo');
  }
  for (const btn of $$('[data-open-recording]')) btn.disabled = busy;
  $('[data-connect-box]').hidden = source !== 'none';
  setNotice(state.notice);
}
function staticText() {
  document.documentElement.lang = state.lang;
  document.title = t('page.title') + ' — ORPHE CORE';
  for (const el of $$('[data-t]')) el.textContent = t(el.dataset.t);
  $('[data-lang]').textContent = t('ui.lang');
  $('[data-sound]').textContent = t(sound.enabled ? 'ui.sound.on' : 'ui.sound.off');
  $('[data-sound]').setAttribute('aria-pressed', String(sound.enabled));
  $('[data-theme-toggle]').textContent = t(state.theme === 'dark' ? 'ui.theme.light' : 'ui.theme.dark');
  $('[data-steps]').setAttribute('aria-label', t('ui.steps'));
  $('[data-scene]').setAttribute('aria-label', t('scene.title'));
  $('[data-heading]').textContent = t('ui.heading');
  $('[data-review]').textContent = t('replay.review');
  $('[data-live]').textContent = t('replay.live');
  $('[data-scrub]').setAttribute('aria-label', t('replay.seek'));
  $('[data-text-size]').setAttribute('aria-label', t('ui.text'));
  for (const [selector, key] of [['[data-text-smaller]', 'ui.text.smaller'], ['[data-text-larger]', 'ui.text.larger']]) {
    $(selector).title = t(key);
    $(selector).setAttribute('aria-label', t(key));
  }
  renderTextSize();
}
function renderTextSize() {
  const index = TEXT_SCALES.indexOf(state.textScale);
  $('[data-text-value]').textContent = Math.round(state.textScale * 100) + '%';
  // aria-disabled, not disabled: the button keeps keyboard focus when the end of the range is reached
  $('[data-text-smaller]').setAttribute('aria-disabled', String(index <= 0));
  $('[data-text-larger]').setAttribute('aria-disabled', String(index >= TEXT_SCALES.length - 1));
}
function stepTextSize(direction) {
  const index = clamp(TEXT_SCALES.indexOf(state.textScale) + direction, 0, TEXT_SCALES.length - 1);
  if (TEXT_SCALES[index] === state.textScale) return;
  state.textScale = TEXT_SCALES[index];
  document.documentElement.style.setProperty('--ts', String(state.textScale));
  save();
  renderTextSize();
  renderLesson(); // the plots draw their labels at the new size
}
const dots = [];
function buildSteps() {
  let group, number;
  for (const [index, step] of STEPS.entries()) {
    if (step.part !== STEPS[index - 1]?.part) {
      number = 0;
      group = document.createElement('div');
      group.className = 'step-group part-' + step.part;
      const label = document.createElement('span');
      label.className = 'step-group-label';
      label.dataset.partLabel = step.part;
      group.append(label);
      $('[data-steps]').append(group);
    }
    number++;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'step-dot';
    btn.onclick = () => openStep(index);
    group.append(btn);
    dots.push({ btn, step, number: step.part === 'intro' ? '•' : number });
  }
}
function renderSteps() {
  for (const el of $$('[data-part-label]')) el.textContent = t('part.' + el.dataset.partLabel);
  for (const { btn, step, number } of dots) {
    const done = state.done.has(step.id), selected = step === current();
    btn.textContent = done ? '✓' : number;
    btn.title = t(step.id + '.title');
    btn.setAttribute('aria-label', t('part.' + step.part) + ' · ' + btn.title + (done ? ' · ' + t('label.cleared') : ''));
    btn.classList.toggle('done', done);
    btn.classList.toggle('current', selected);
    if (selected) btn.setAttribute('aria-current', 'step');
    else btn.removeAttribute('aria-current');
  }
}
function renderLesson() {
  const step = current(), vars = stepVars();
  document.body.dataset.section = step.part;
  const peers = STEPS.filter(s => s.part === step.part);
  $('[data-part]').textContent = t('part.' + step.part);
  $('[data-count]').textContent = peers.length > 1 ? (peers.indexOf(step) + 1) + ' / ' + peers.length : '';
  $('[data-challenge]').hidden = !step.challenge;
  $('[data-challenge]').textContent = t('label.challenge');
  $('[data-title]').textContent = t(step.id + '.title', vars);
  // Only the authored lesson paragraphs contain markup.
  $('[data-body]').innerHTML = t(step.id + '.body', vars).map(p => '<p>' + p + '</p>').join('');
  const fig = $('[data-figure]'), name = FIGURES[step.id];
  fig.hidden = !name;
  fig.replaceChildren(...(name ? [createFigure(name, t)] : []));
  $('[data-mission]').hidden = !step.mission;
  if (step.mission) $('[data-mission-text]').textContent = t(step.id + '.mission', vars);
  $('[data-prev]').disabled = state.stepIndex === 0;
  $('[data-prev]').textContent = t('ui.prev');
  $('[data-next]').textContent = t(state.stepIndex === STEPS.length - 1 ? 'ui.finish' : 'ui.next');
  instrument = createInstrument(step.id, $('[data-instrument]'), t, { setOptions, tiltDefault: UI.teachingTiltDeg, sonify: sonifyHooks });
  charts.open(step.id, t);
  renderMission();
  lastSlow = -Infinity;
}
function renderMission() {
  const done = state.done.has(current().id);
  $('[data-mission-label]').textContent = t(done ? 'label.cleared' : 'label.mission');
  $('[data-mission]').classList.toggle('cleared', done);
  $('[data-learned]').hidden = !done;
  if (current().id === 'b1' && !plain) $('[data-learned]').hidden = true;
  if (done) $('[data-learned-text]').innerHTML = t(current().id + '.learned', stepVars());
  $('[data-next]').classList.toggle('pulse', done);
}
function renderPlayback() {
  const r = state.replay;
  $('[data-heading]').disabled = !(r ? state.walk?.stats.strides : live.strides.length);
  $('[data-replay-bar]').hidden = !r;
  $('[data-live]').hidden = !r || lab();
  $('[data-review]').hidden = !!r || !state.capture || lab();
  $('[data-record]').hidden = !r;
  $('[data-record]').textContent = t(state.source === 'file' ? 'replay.fileAgain' : 'replay.again');
  if (r) {
    const play = $('[data-play]');
    play.title = t(r.playing ? 'replay.pause' : 'replay.play');
    play.setAttribute('aria-label', play.title);
    play.dataset.playing = String(r.playing);
    renderTime();
  }
  let key = null;
  if (r) key = 'replay';
  else if (state.conn === 'reconnecting' || state.source === 'none') key = 'device';
  else if (lab()) key = 'walk';
  else if (state.source === 'demo') key = 'demo';
  else if (state.source === 'file') key = 'file';
  const banner = $('[data-banner]');
  banner.hidden = !key;
  banner.textContent = key ? t('scene.' + key) : '';
  banner.dataset.kind = key ?? '';
}
function renderTime() {
  const r = state.replay, duration = state.walk.duration;
  const scrub = $('[data-scrub]');
  scrub.value = r.time;
  const value = r.time.toFixed(1) + ' / ' + duration.toFixed(1) + ' s';
  $('[data-time]').value = value;
  scrub.setAttribute('aria-valuetext', value);
}
function paintBands() {
  const walk = state.walk, colors = ['var(--well)', 'color-mix(in srgb, var(--ok) 62%, var(--well))'];
  const stops = [];
  let from = 0;
  for (let i = 1; i <= walk.n; i++) {
    if (i !== walk.n && walk.stance[i] === walk.stance[from]) continue;
    const a = from === 0 ? 0 : walk.t[from] / walk.duration * 100;
    const b = i === walk.n ? 100 : walk.t[i] / walk.duration * 100;
    stops.push(colors[walk.stance[from]] + ' ' + a.toFixed(3) + '% ' + b.toFixed(3) + '%');
    from = i;
  }
  const input = $('[data-scrub]');
  input.max = walk.duration;
  input.style.setProperty('--bands', 'linear-gradient(to right, ' + stops.join(',') + ')');
}

/** The floor sample at the replay time. Walks can mix packet intervals, including zero at a gap. */
function indexAt(data, time) {
  let lo = 0, hi = data.n;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (data.t[mid] <= time) lo = mid + 1;
    else hi = mid;
  }
  return Math.max(0, lo - 1);
}
function frameAt(walk, index) {
  const i = index, yaw = walk.toeYaw[i];
  // The stand meter can replay a real capture too. Reconstruct its uninterrupted hold at the cursor.
  const since = current().id === 'a1' && walk.stance[i] ? walk.stance.lastIndexOf(0, i) + 1 : i;
  return {
    t: walk.t[i], stanceFor: walk.t[i] - walk.t[since], acc: [walk.ax[i], walk.ay[i], walk.az[i]], gyro: [walk.gx[i], walk.gy[i], walk.gz[i]],
    accMag: walk.accMag[i], gyroMag: walk.gyroMag[i], stance: !!walk.stance[i],
    p: [walk.px[i], walk.py[i], walk.pz[i]], v: [walk.vx[i], walk.vy[i], walk.vz[i]], speed: walk.speed[i],
    qFoot: walk.qFoot.subarray(4 * i, 4 * i + 4), toe: Number.isFinite(yaw) ? [Math.cos(yaw), Math.sin(yaw)] : null,
    pitchDeg: walk.pitch[i],
  };
}
function showScene(view) {
  const { frame, index, reference, walk, liveStrides } = view;
  const id = current().id, map = id === 'd4', r = state.replay;
  const drifting = r && ['b1', 'b2', 'c1'].includes(id) && !walk.options.zupt;
  // While the next file loop stands at its start, keep the return-walk map and the
  // closure tiles on the same completed capture. Both switch when a new walk begins.
  const finishedMap = map && !r && !view.measuring ? live.lastWalk : null;
  const main = finishedMap ?? (drifting ? reference : walk);
  let foot = frame;
  if (finishedMap) foot = frameAt(finishedMap, finishedMap.n - 1);
  if (drifting) foot = frameAt(reference, index);
  const trace = finishedMap || r ? main : tracker.trail;
  const count = r && !map ? index + 1 : trace.n;
  const path = { ...trace, from: map && !r && !finishedMap ? indexAt(trace, live.startTime) : 0, to: count };
  const strides = finishedMap || r ? main.strides.filter(s => !s.tiny) : liveStrides;
  const landed = r ? strides.findLastIndex(s => s.tFlat <= r.time) + 1 : strides.length;
  const strideNow = strides[landed - 1];
  const recent = map ? strides : strides.slice(Math.max(0, landed - UI.dimensions), landed);
  const marks = [];
  let closure = null, ghost = null;
  if (map && foot) {
    // The closure tile compares the first and last standing samples, including a small
    // shift that did not count as a stride. Put its map markers at those same samples.
    const completed = finishedMap ?? (r ? main : null);
    const first = completed?.stance.indexOf(1) ?? -1;
    const last = completed?.stance.lastIndexOf(1) ?? -1;
    const start = first < 0 ? live.start : [main.px[first], main.py[first], main.pz[first]];
    marks.push({ p: start, kind: 'start', label: t('scene.start') });
    if (strides.length && last >= 0 && !completed.limited) {
      const end = [main.px[last], main.py[last], main.pz[last]];
      marks.push({ p: end, kind: 'end', label: t('scene.end') });
      closure = { from: start, to: end, label: (100 * completed.closure).toFixed(0) + ' cm' };
    }
  }
  const differentThreshold = r && id === 'a3' && walk !== reference && positionError(walk, reference, index) >= UI.visibleGhostM;
  if (drifting || differentThreshold) {
    const other = drifting ? walk : reference;
    ghost = { kind: drifting ? 'wrong' : 'true', path: { ...other, to: count }, foot: frameAt(other, index),
      label: drifting ? t('scene.drift') + ' ' + positionError(walk, reference, index).toFixed(1) + ' m' : t('scene.reference') };
  }
  const picture = { now: r?.time ?? frame?.t ?? 0, mode: map ? 'map' : 'follow', inset: null,
    heading: r ? r.heading ?? main.heading ?? reference.heading : live.heading ?? finishedMap?.heading,
    foot, path, ghost, marks, closure,
    strides: recent.map(s => ({ from: s.from, to: s.to, label: s.length.toFixed(2) + ' m', active: s === strideNow })),
    show: { trail: true, shadow: true, ruler: true, footprints: true, dims: !map,
      zero: id === 'c1' && !!r && walk.options.zupt, velocity: id === 'c1' && !!r && walk.options.zupt,
      height: id === 'd3', pitch: id === 'd3', curtain: id === 'd3' },
    labels: { zero: t('scene.zero'), speed: t('scene.speed'), height: t('scene.height') },
  };
  // Seeking skips the airborne → planted transition that the scene uses for its zero-speed
  // ring. Restore those two poses once, then draw the requested instant on the same clock.
  if (r?.syncLanding && picture.show.zero && strideNow?.i1 > 0) {
    for (const i of [strideNow.i1 - 1, strideNow.i1]) {
      scene.render({ ...picture, now: main.t[i], foot: frameAt(main, i) });
    }
  }
  if (r) r.syncLanding = false;
  scene.render(picture);
}
function resetHeading() {
  const r = state.replay;
  if (r) {
    const walk = state.walk.options.zupt ? state.walk : state.reference;
    const stride = walk.strides.findLast(s => !s.tiny && s.tOff <= r.time);
    r.heading = stride?.dir ?? walk.heading;
  } else live.heading = live.strides.at(-1)?.dir ?? live.heading;
  scene.reset();
}
for (const btn of $$('[data-connect]')) btn.onclick = () => {
  sourceRevision++;
  if (state.source === 'core') device.disconnect();
  else void device.connect();
};
for (const btn of $$('[data-demo]')) btn.onclick = () => state.source === 'demo' ? stopDemo() : startDemo();
const picker = $('[data-file-picker]');
for (const btn of $$('[data-open-recording]')) btn.onclick = () => picker.click();
picker.onchange = () => {
  void openFile(picker.files[0]);
  picker.value = ''; // Choosing the same file again should restart it.
};
document.addEventListener('dragover', event => {
  if (event.dataTransfer.types.includes('Files')) event.preventDefault();
});
document.addEventListener('drop', event => {
  if (!event.dataTransfer.types.includes('Files')) return;
  event.preventDefault();
  if (state.conn === 'connecting') return;
  if (event.dataTransfer.files.length !== 1) setNotice('recording.read');
  else void openFile(event.dataTransfer.files[0]);
});
function navigate(index) {
  openStep(index);
  if (window.matchMedia('(max-width: 1180px)').matches) $('.stage').scrollIntoView({ block: 'start' });
}
$('[data-prev]').onclick = () => navigate(state.stepIndex - 1);
$('[data-next]').onclick = () => {
  if (state.stepIndex < STEPS.length - 1) navigate(state.stepIndex + 1);
  else {
    detectors.clear();
    state.done.clear();
    paces.slow = paces.fast = null;
    navigate(0);
  }
};
// Keep the series' arrow-key navigation, leaving the chart and both sliders their own arrow keys.
window.addEventListener('keydown', event => {
  if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey ||
      event.target?.closest?.('input, select, textarea, [role="slider"]')) return;
  const delta = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
  const index = state.stepIndex + delta;
  if (delta && index >= 0 && index < STEPS.length) { event.preventDefault(); navigate(index); }
});
$('[data-heading]').onclick = resetHeading;
$('[data-review]').onclick = beginReplay;
$('[data-live]').onclick = returnLive;
$('[data-record]').onclick = recordAgain;
$('[data-play]').onclick = () => {
  state.replay.playing = !state.replay.playing;
  renderPlayback();
};
$('[data-scrub]').onpointerdown = () => seek(state.replay.time);
$('[data-scrub]').oninput = e => seek(Number(e.target.value));
$('[data-text-smaller]').onclick = () => stepTextSize(-1);
$('[data-text-larger]').onclick = () => stepTextSize(1);
$('[data-theme-toggle]').onclick = () => {
  state.theme = applyTheme(state.theme === 'dark' ? 'light' : 'dark');
  staticText();
  save();
};
$('[data-lang]').onclick = () => {
  state.lang = state.lang === 'ja' ? 'en' : 'ja';
  t = translator(state.lang);
  staticText();
  renderLesson();
  renderSteps();
  renderConnection();
  renderPlayback();
  save();
};
$('[data-sound]').onclick = () => {
  sound.enabled = !sound.enabled;
  if (sound.enabled) sound.tick();
  staticText();
  save();
};

let previous = null;
function render(now) {
  const dt = previous === null ? 0 : clamp((now - previous) / 1000, 0, UI.maxFrameS);
  previous = now;
  pumpDemo(dt);
  pumpFile(dt);
  advanceReplay(dt);
  const slow = now - lastSlow >= UI.readoutMs;
  if (slow) lastSlow = now;
  const r = state.replay, walk = state.walk;
  const index = r ? indexAt(walk, r.time) : null;
  const view = { frame: r ? frameAt(walk, index) : live.frame, slow, options: state.labOptions, verdict: state.verdict,
    walk, reference: r ? state.reference : live.lastWalk, plain, raw, mission: detector?.state, trail: tracker.trail,
    liveStrides: live.strides, liveDistance: live.distance,
    measuring: !r && (live.cutter.t0 !== null || live.cutter.waitForRest), paces,
    index, time: r?.time ?? live.frame?.t ?? 0 };
  showScene(view);
  charts.render({ walk: r ? walk : null, reference: state.reference, time: view.time });
  instrument(view);
  hearGait(view);
  if (slow) {
    if (r) renderTime();
    $('[data-mission-fill]').style.width = (detector?.state.progress ?? 0) * 100 + '%';
    $('[data-heading]').disabled = !(r ? walk.stats.strides : live.strides.length);
  }
  requestAnimationFrame(render);
}
phone.addEventListener('change', renderConnection);
buildSteps();
staticText();
openStep(params.get('step') || location.hash.slice(1) || 'intro');
renderConnection();
if (params.get('demo') === '1') startDemo();
requestAnimationFrame(render);

// Tooling advances the same two clocks as requestAnimationFrame. Samples still go through the tape,
// detector and capture boundaries, and the lab controls still reanalyse the actual recorded packets.
window.__zuptGait = { state, live, steps: STEPS, openStep, startDemo, loadRecording, setOptions, seek, pumpFile, pumpDemo, advanceReplay,
  get detector() { return detector; } };
