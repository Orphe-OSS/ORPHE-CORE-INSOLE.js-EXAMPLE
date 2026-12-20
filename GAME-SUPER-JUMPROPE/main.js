// main.js — SUPER VIRTUAL JUMP ROPE.
// Glue between the rules (conductor.js), the input layer (SuperMotion + motion-ext.js), the picture
// (world / figure / rope / fx), the sound (audio.js) and the DOM (ui.js).
//
// One path for every kind of input: sensors, keyboard and the demo all arrive as SuperMotion events
//   takeoff { t, flight? }   land / hop { t, flight? }   stomp { t, foot }
// with t in ms on the performance.now() clock. Sensor events are moved back by the latency setting.
//
// ORPHE motifs and the 改善メモ (playtest notes) come from the shared parts (globals ORPHE_BRAND, PlaytestNotes):
// the figures wear the ORPHE shoe (shoes.js), the player's shoes tilt with the real feet, the count-in opens on
// a close look at them, and the game clock stops while the notes panel is open.
import * as THREE from 'three';
import { createWorld } from './world.js';
import { Figure, PLAYER_LOOK, LOOKS, newPose, copyPose, poseStand, poseRopeArms, poseHop, poseJog, poseClap, poseCheer, poseVictory, poseStumble, poseTurner, poseFootTilt } from './figure.js';
import { Rope } from './rope.js';
import { createFx } from './fx.js';
import { AudioEngine } from './audio.js';
import { buildChart, Conductor, CFG, TAU } from './conductor.js';
import { createUI } from './ui.js';
import { createDemo } from './demo.js';

const Q = new URLSearchParams(location.search);
const DEMO = Q.get('demo') === '1', FAST = Q.get('fast') === '1', LOW = Q.get('quality') === 'low', SIM = Q.get('sim') === '1';
const SM = window.SuperMotion, JX = window.JumpExt;
const PN = window.PlaytestNotes || null;          // 改善メモ (assets/js/playtest-notes.js)
// The game clock [s]. It stops while the notes panel is open (pause) and carries on from the same moment.
// SuperMotion events carry performance.now() times: gameT() brings them onto the game clock, realMs() goes back.
let pauseAcc = 0, pausedAt = null;
const clock = () => (pausedAt ?? performance.now() / 1000) - pauseAcc;
const gameT = (ms) => ms / 1000 - pauseAcc;
const realMs = (t) => (t + pauseAcc) * 1000;
const paused = () => pausedAt != null;
const notesOpen = () => !!(PN && PN.isOpen());
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const fmt = (n) => Math.round(n).toLocaleString('en-US');
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } },
};

// ---------------------------------------------------------------- settings (kept in this browser)
const CFG_KEY = 'jumprope.cfg.v1', REC_KEY = 'jumprope.records.v1';
const savedCfg = store.get(CFG_KEY, {}) || {};
const cfg = { latencyMs: 45, doubleMin: 0.28, freeG: 0.9, landG: 2.0, stompG: 2.2, ...savedCfg };
// rev 2 (2026-12, real-device notes): the take-off threshold starts at 0.9 G, not 0.6 G (small hops were not seen).
// A saved 0.6 from before is the old starting value, not a choice: move it up once. A value set after that is kept.
if (!(savedCfg.rev >= 2) && savedCfg.freeG === 0.6) cfg.freeG = 0.9;
cfg.rev = 2;
let records = store.get(REC_KEY, {});
const rec = (mode) => records[mode] || (records[mode] = { best: 0, combo: 0, top: [] });

// ---------------------------------------------------------------- stage looks
const LOOK = {
  warm: { rope: [0.3, 2.6, 3.0], css: '#22e3ff', hint: '縄が足元に来たら跳ぶ' },
  groove: { rope: [1.5, 3.0, 0.45], css: '#b6ff3c', hint: 'DOUBLE の合図で高く跳ぶ' },
  fire: { rope: [3.4, 1.25, 0.35], css: '#ff8a3c', hint: 'テンポアップ！ 二重跳びも増える' },
  bridge: { rope: [3.2, 0.7, 1.9], css: '#ff5a9d', hint: 'つぎは かけ足とび' },
  speed: { rope: [3.2, 0.7, 1.9], css: '#ff5a9d', hint: 'その場でかけ足！ 1 歩で縄 1 回' },
  t1: { rope: [0.3, 2.6, 3.0], css: '#22e3ff', hint: 'ゆっくり大きく跳ぶ' },
  t2: { rope: [1.5, 3.0, 0.45], css: '#b6ff3c', hint: 'すこし速く' },
  t3: { rope: [3.2, 2.3, 0.5], css: '#ffd34d', hint: 'ノってきた！' },
  t4: { rope: [3.4, 1.25, 0.35], css: '#ff8a3c', hint: '速い！ 声を合わせて' },
  t5: { rope: [3.2, 0.7, 1.9], css: '#ff5a9d', hint: '最速！ 最後まで' },
};
const GOLD = [3.4, 2.5, 0.6];
const colTmp = new THREE.Color();

// ---------------------------------------------------------------- renderer / scene
const canvas = document.getElementById('game-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = !LOW;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 1600);

let world, fx, ui, player, rope, longRope;
const friends = [];
const audio = new AudioEngine();
const audioOn = () => audio.ready && audio.ctx.state === 'running';
const demo = createDemo({ fast: FAST });
const sim = SIM && JX ? JX.makeSim({ latencyMs: cfg.latencyMs }) : null;

// ---------------------------------------------------------------- game state
const S = {
  screen: 'loading', mode: Q.get('mode') === 'team' ? 'team' : 'solo',
  chart: null, cond: null, musicK: 0, passSound: new Set(), announced: new Set(), lastT: 0, prev: 0,
  result: null, finishT: 0, resultShown: false, fireworks: 0, nextFw: 0, titleSince: 0, lastFlight: 0, signKey: '',
  countT0: -10, shoeCamEnd: -10, shoeBackDone: true, noteResults: 0, hold: false,
  countPlan: [], countI: 0,                 // the count-in after the rope has stopped ("3 · 2 · 1 · せーの！")
  fps: 60, frames: 0,
};
const playing = () => !!S.cond && (S.screen === 'countdown' || S.screen === 'play');
const BASE = newPose();
const air = { on: false, start: 0, flight: 0.26, known: true, landed: false, landAt: 0, hLand: 0 };
let landK = 0, stumbleAt = -10, jogE = 0, jogPhi = 0, jogPer = 0.36, lastStompAt = 0, lastTakeoffVis = -10, lastLandVis = -10, predictHop = false;
let shake = 0, zoomKick = 0, coreGlow = 0;
const camPos = new THREE.Vector3(5, 3, 8), camTgt = new THREE.Vector3(0, 1, 0), goalPos = new THREE.Vector3(), goalTgt = new THREE.Vector3();
const camFrom = new THREE.Vector3(), tgtFrom = new THREE.Vector3();      // where the count-in shoe close-up starts from
const SHOE_CAM = new THREE.Vector3(0.8, 0.27, 1.16), SHOE_TGT = new THREE.Vector3(0.02, 0.3, 0), SHOE_BACK = 0.9;
let camFov = 40, camSnap = true;
const practice = { on: false, t0: 0, p0: 0, t1: 0, lastMid: 0, raw: 0 };
const REST_ROPE = () => ({ state: 'ready', since: 1, phase: CFG.restPhase, omega: 0 });

// ---------------------------------------------------------------- pause (the 改善メモ panel is open)
function setPaused(on) {
  if (on === paused()) return;
  // A sensor landing during the pause is discarded. Drop the corresponding take-off too.
  if (playing() && S.cond.jumps.at(-1)?.sensor && S.cond.cancelTakeoff()) air.on = false;
  if (JX) JX.reset();
  predictHop = false;
  if (on) {
    pausedAt = performance.now() / 1000;
    const next = S.cond?.beats.find((b) => b.t > clock() + 0.02);
    if (S.cond) audio.cancelFrom(next?.k ?? Infinity, clock());
    return;
  }
  pauseAcc += performance.now() / 1000 - pausedAt; pausedAt = null;
  audio.clockOffset = pauseAcc;
  // sounds lined up just before the stop have already played: line the coming ones up again
  const now = clock(), c = S.cond;
  if (!c) return;
  while (S.musicK > 0 && c.beats[S.musicK - 1].t > now + 0.02) S.musicK--;
  // A beat already under way won't be scheduled again. Restore just its unplayed counts.
  for (const x of S.countPlan) {
    if (x.k < S.musicK && x.t > now && audioOn()) audio.scheduleCount(x, c.beats[x.k + 1].t - x.t);
  }
  for (const p of c.passes) if (p.t > now) S.passSound.delete(p.k * 2 + p.sub);
}

// checked every frame, and by a timer too, so the clock stops at once even when frames are slow
function syncPause() {
  setPaused(notesOpen() || S.hold);
  if (S.screen !== 'finish' || !S.resultShown) return;
  if (paused() || ui.drawerOpen()) {
    if (restartGate.armed) restartGate.disarm();
  } else if (!restartGate.armed) restartGate.arm();
}

// ---------------------------------------------------------------- real <-> virtual: the shoes follow the real feet
// With ORPHE CORE on, the player's shoes tilt the way the real feet tilt (heel up, toes up, rolling the sole)
// whenever the figure is standing. A slow average of the angle is taken as "flat", so this works before the
// count-in has zeroed the sensors and does not depend on how the CORE sits on the instep.
// Without sensors (keyboard / demo) the heels bounce once on every count instead.
const ROLL_SIGN = 1;       // which way euler.roll tips the shoe on screen — to be checked on the real device
const footTilt = [{ p: 0, r: 0, bp: 0, br: 0, live: false }, { p: 0, r: 0, bp: 0, br: 0, live: false }];
const wrapPi = (a) => Math.atan2(Math.sin(a), Math.cos(a));
let tapAt = -10;
function updateFootTilt(now, dt) {
  const ms = performance.now();
  const tap = 0.26 * Math.sin(Math.PI * clamp((now - tapAt) / 0.3, 0, 1));
  for (let s = 0; s < 2; s++) {
    const T = footTilt[s], f = SM.feet[s], live = f.connected && ms - f.lastDataAt < 1500;
    let p = tap, r = 0;
    if (live) {
      if (!T.live) { T.bp = f.euler.pitch; T.br = f.euler.roll; }
      const kb = 1 - Math.exp(-dt / 2.5);
      T.bp += wrapPi(f.euler.pitch - T.bp) * kb; T.br += wrapPi(f.euler.roll - T.br) * kb;
      p = clamp(wrapPi(f.euler.pitch - T.bp), -0.35, 0.5);
      r = clamp(wrapPi(f.euler.roll - T.br) * ROLL_SIGN, -0.3, 0.3);
    }
    T.live = live;
    const k = Math.min(1, dt * 26);
    T.p += (p - T.p) * k; T.r += (r - T.r) * k;
  }
}

// ---------------------------------------------------------------- virtual moves (keyboard / demo)
const vq = [];   // { t [s], name, payload } waiting for their time
function pushVirtual(t, name, payload) { vq.push({ t, name, payload }); vq.sort((a, b) => a.t - b.t); }
function flushVirtual(now) {
  while (vq.length && vq[0].t <= now) { const m = vq.shift(); SM.emit(m.name, { ...m.payload, t: realMs(m.t) }); }
}
function keyJump(flight) {
  const now = clock();
  if (air.on && !air.landed) return;                       // already in the air
  if (vq.some((m) => m.name === 'hop')) return;
  SM.emit('takeoff', { t: realMs(now), flight });
  pushVirtual(now + flight, 'hop', { flight, both: true, foot: -1 });
}
function keyStep(foot) { SM.emit('stomp', { t: performance.now(), foot, g: 3 }); }

// ---------------------------------------------------------------- the jump on screen
const jumpHeight = (f) => Math.min(0.62, 1.6 * 9.80665 * f * f / 8);   // 1.6 × the real height: reads better, and hides the latency
// 自分の高さの下限を、周りの人（友だち）の高さにそろえる。
let friendH = 0;   // updateFriends が毎フレーム書く、友だちの跳ぶ高さ [m]
function airNow(now) {
  if (!air.on) return { h: 0, v: 0, tuck: 0 };
  const f = air.flight, H = Math.max(jumpHeight(f), friendH), tuck = clamp((f - 0.3) / 0.12, 0, 1);
  if (air.landed) {
    const k = clamp((now - air.landAt) / 0.05, 0, 1);
    if (k >= 1) { air.on = false; return { h: 0, v: 0, tuck: 0 }; }
    return { h: air.hLand * (1 - k) * (1 - k), v: 1, tuck };
  }
  const el = now - air.start;
  let u = el / f;
  if (air.known) { if (u >= 1) { air.on = false; return { h: 0, v: 0, tuck: 0 }; } } else {
    // the landing has not arrived yet: follow the arc, then hang a little instead of guessing the ground
    if (u > 0.62) u = 0.62 + 0.3 * (1 - Math.exp(-(u - 0.62) / 0.3));
    if (el > 1.3) { air.on = false; return { h: 0, v: 0, tuck: 0 }; }
  }
  return { h: H * 4 * u * (1 - u), v: (u - 0.5) * 2, tuck };
}
function startAir(tBody, flight, now) {
  const f = flight ?? (S.cond ? S.cond.flightEma : 0.24);
  air.on = true; air.landed = false; air.known = flight != null; air.flight = f;
  // sensor take-offs arrive late (free-fall check + BLE): start a little way up the arc
  air.start = now - clamp(now - tBody, 0, air.known ? f : 0.25 * f);
  lastTakeoffVis = now;
}
function landVisual(strength, now) {
  if (air.on && !air.landed) { air.hLand = airNow(now).h; air.landed = true; air.landAt = now; }
  landK = 1; lastLandVis = now; coreGlow = 1;
  shake = Math.max(shake, 0.12 + 0.14 * strength);
  fx.dust(0, 0.02, strength);
  if (audioOn()) audio.land(0.6 + 0.4 * strength);
}

// ---------------------------------------------------------------- input → rules
function wireInput() {
  SM.on('sensorReset', () => { predictHop = false; });
  const lat = (e) => (e.source === 'sensor' ? cfg.latencyMs / 1000 : 0);
  SM.on('takeoff', (e) => {
    if (paused() || notesOpen()) return;                                  // the notes panel is open: the game is stopped
    const now = clock(), t = gameT(e.t) - lat(e);
    if (playing()) S.cond.takeoff(t, e.source === 'sensor');
    practice.lastTo = t;
    startAir(t, e.flight ?? null, now);
    ui.flash('air');
  });
  // the take-off just reported was not a jump (a short dip, no flight): it does not count, and the figure comes
  // back down without the landing dust and sound
  SM.on('takeoffCancel', (e) => {
    if (paused() || notesOpen()) return;
    const now = clock();
    if (playing()) S.cond.cancelTakeoff(gameT(e.t) - lat(e));
    practice.lastTo = 0;
    if (air.on && !air.landed) { air.hLand = airNow(now).h; air.landed = true; air.landAt = now; }
  });
  const onLand = (e) => {
    if (paused() || notesOpen()) return;
    const now = clock(), t = gameT(e.t) - lat(e);
    let flight = e.flight ?? null;
    const hadAir = air.on && !air.landed;
    if (playing()) { const j = S.cond.land(t, flight); if (flight == null && j && !j.synth && j.flight != null) flight = j.flight; }
    if (flight != null && flight > 0.08 && flight < 1.2) { S.lastFlight = flight; ui.air(flight, cfg.doubleMin, flight >= cfg.doubleMin ? 'DOUBLE OK' : ''); }
    if (S.screen === 'title' && practice.lastTo) practiceSync((practice.lastTo + t) / 2, now);
    if (!hadAir && e.fallback) predictHop = true;         // the take-off was not seen: show the next hop from the rhythm
    landVisual(clamp(((flight ?? 0.24) - 0.12) / 0.3, 0.2, 1), now);
    ui.flash('land');
  };
  SM.on('land', onLand);                                   // sensor landings (motion-ext.js)
  SM.on('hop', (e) => { if (e.source !== 'sensor') onLand(e); });   // keyboard / demo landings
  SM.on('stomp', (e) => {
    if (paused() || notesOpen()) return;
    const now = clock(), t = gameT(e.t) - lat(e), foot = e.foot === 1 ? 1 : 0;
    if (playing()) S.cond.impact(t, foot);
    ui.flash('step');
    // a foot strike only reads as a running step when the player is not in the middle of a jump
    const cur = S.cond ? S.cond.beats[Math.min(S.cond.cursor, S.cond.beats.length - 1)] : null;
    const stepCtx = playing() ? (cur.type === 'step' || cur.type === 'free') : now - lastTakeoffVis > 0.9;
    if (!stepCtx || (air.on && !air.landed) || now - lastLandVis < 0.16) return;
    if (lastStompAt && now - lastStompAt > 0.15 && now - lastStompAt < 0.7) jogPer += (now - lastStompAt - jogPer) * 0.4;
    lastStompAt = now; jogE = 1;
    const want = foot === 0 ? Math.PI : 0;
    let d = (want - jogPhi) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU;
    jogPhi += d * 0.85;
    fx.dust(foot === 0 ? -0.1 : 0.1, 0.02, 0.15);
    if (audioOn()) audio.step(foot, 0.9);
  });
}

// ---------------------------------------------------------------- title: the rope follows your rhythm
function practiceSync(mid, now) {
  const prev = practice.lastMid;
  practice.lastMid = mid;
  const per = mid - prev;
  if (!prev || per < 0.3 || per > 1.3) return;
  const cur = practice.on ? practice.raw % TAU : CFG.restPhase;
  practice.on = true; practice.t0 = now; practice.p0 = cur; practice.t1 = Math.max(now + 0.12, mid + per);
}
function practiceRope(now) {
  const p = practice;
  if (!p.on) return REST_ROPE();
  const om = (TAU - p.p0) / (p.t1 - p.t0);
  const raw = p.p0 + om * (now - p.t0);
  if (raw >= TAU + CFG.restPhase) { p.on = false; p.raw = 0; return REST_ROPE(); }
  if (p.raw < TAU && raw >= TAU) { fx.ropeTick(0, 0, 0.45, colTmp.setRGB(0.3, 2.6, 3.0), 1); world.beat(0.8); if (audioOn()) audio.ropeTick(now, 0.8); }
  p.raw = raw;
  return { state: 'spin', since: 0, phase: raw % TAU, omega: om };
}

// ---------------------------------------------------------------- flow
function applyCfg(key) {
  if (JX) { JX.cfg.freeG = cfg.freeG; JX.cfg.landG = cfg.landG; }
  SM.th.stompG = cfg.stompG;
  if (S.cond) { S.cond.cfg.latency = cfg.latencyMs / 1000; S.cond.cfg.doubleMinFlight = cfg.doubleMin; }
  ui.monitorThresholds(cfg.freeG, cfg.landG);
  if (key) store.set(CFG_KEY, cfg);
}
function layout(mode) {
  const team = mode === 'team';
  const SOLO = [[-3.7, -0.7], [3.7, -0.7], [-2.7, -2.2], [2.7, -2.2], [-1.5, -3.3], [1.5, -3.3]];
  const TEAM = [[-3.9, 0, Math.PI / 2], [3.9, 0, -Math.PI / 2], [-1.6, 0, 0], [-0.8, 0, 0], [0.8, 0, 0], [1.6, 0, 0]];
  friends.forEach((fr, i) => {
    const r = fr.fig.root;
    if (team) { r.position.set(TEAM[i][0], 0, TEAM[i][1]); r.rotation.y = TEAM[i][2]; } else { const [x, z] = SOLO[i]; r.position.set(x, 0, z); r.rotation.y = Math.atan2(-x, 1.2 - z); }
  });
  rope.group.visible = !team; longRope.group.visible = team;
  for (const tip of player.hands) tip.parent.children[1].visible = !team;     // the handles
}
function setMode(m) {
  if (S.screen !== 'title' && S.screen !== 'finish' && S.screen !== 'loading') return;
  S.mode = m;
  ui.setMode(m); ui.setRecords(rec(m));
  layout(m);
  camSnap = false;
}
function stageLook(si) {
  const st = S.chart.stages[clamp(si, 0, S.chart.stages.length - 1)];
  return LOOK[st.id] || LOOK.warm;
}
function sign() {
  const c = S.cond;
  if (!c) return;
  const st = S.chart.stages[clamp(c.stageIndex, 0, S.chart.stages.length - 1)];
  world.drawSign({ big: String(c.count), small: st.name, sub: `COMBO ${c.combo}`, color: (LOOK[st.id] || LOOK.warm).css });
}
function startGame() {
  if (S.screen !== 'title' && S.screen !== 'finish') return;
  audio.init(); ui.setMuted(audio.muted);
  const now = clock();
  audio.cancelFrom(0);
  S.chart = buildChart(S.mode, { fast: FAST });
  S.cond = new Conductor(S.chart, { latency: cfg.latencyMs / 1000, doubleMinFlight: cfg.doubleMin });
  S.cond.start(now + 1.0);
  S.countT0 = now; S.shoeCamEnd = S.cond.beats[1].t;        // close on the shoes until the second count
  camFrom.copy(camPos); tgtFrom.copy(camTgt); S.shoeBackDone = false;
  S.screen = 'countdown'; S.musicK = 0; S.passSound = new Set(); S.announced = new Set(); S.lastT = now; S.result = null; S.resultShown = false;
  S.fireworks = 0; S.lastFlight = 0; S.countPlan = []; S.countI = 0;
  restartGate.disarm(); ui.restartHint(0, 2, false);
  vq.length = 0; demo.reset(); if (JX) JX.reset();
  practice.on = false; practice.lastMid = 0; air.on = false; landK = 0; stumbleAt = -10; jogE = 0; predictHop = false;
  layout(S.mode);
  fx.reset();
  fx.uniforms.uFade.value = 0;
  const look = stageLook(0);
  rope.setColor(...look.rope); longRope.setColor(...look.rope);
  world.setAccent(new THREE.Color(...look.rope).multiplyScalar(0.6));
  ui.resetHud(); ui.setSegments(S.chart); ui.setStage(S.mode === 'team' ? 'LEVEL 1 · ゆっくり' : 'STAGE 1 · WARM UP', 0);
  ui.setScreen('countdown');
  ui.countdown('', false, 'READY');
  ui.countTip(SM.anyConnected() ? 'まっすぐ立って待つ（センサーのゼロ点を取ります）' : 'キーボード: Space で跳ぶ ／ ↑ で高く跳ぶ ／ ← → でかけ足');
  world.drawSign({ big: 'READY', small: S.mode === 'team' ? 'TEAM' : 'SOLO', sub: S.mode === 'team' ? '大縄 みんなでジャンプ' : 'リズムなわとび' });
}
function toTitle() {
  audio.cancelFrom(0);
  if (JX) JX.reset();
  S.screen = 'title'; S.cond = null; S.titleSince = clock();
  restartGate.disarm(); S.countPlan = []; S.countI = 0;
  vq.length = 0; air.on = false; jogE = 0; stumbleAt = -10; practice.on = false; practice.lastMid = 0;
  fx.reset();
  rope.setColor(0.3, 2.6, 3.0); longRope.setColor(0.3, 2.6, 3.0);
  world.setAccent(new THREE.Color(0.2, 1.6, 2.0));
  world.drawSign({ big: 'SUPER VIRTUAL JUMP ROPE', small: 'SUNSET ROOFTOP', sub: 'なわとび' });
  ui.setScreen('title'); ui.setRecords(rec(S.mode));
  layout(S.mode);
}
function comment(r) {
  const tips = [];
  if (r.grade === 'S') tips.push('リズムも高さも文句なし。屋上のヒーロー！');
  else if (r.grade === 'A') tips.push('ナイスジャンプ！ あと少しで S ランク。');
  else if (r.grade === 'B') tips.push('いい調子。コンボをつなぐとスコアが一気に伸びます。');
  else tips.push('まずは縄の音とリングに合わせて、小さく一定のリズムで。');
  if (r.avgErrMs < -30) tips.push('全体に少し早め。縄が床を打つ音を待ってみよう。');
  else if (r.avgErrMs > 30) tips.push('全体に少し遅め。縄が頭の上を越えたら跳ぶ準備を。');
  if (r.doubleTotal > 0 && r.doubleOk < r.doubleTotal) tips.push(`二重跳びは「高く」。滞空 ${cfg.doubleMin.toFixed(2)} 秒以上が目安。`);
  else if (r.stepTotal > 0 && r.stepOk / r.stepTotal < 0.7) tips.push('かけ足は 1 歩ずつはっきり踏むと取りやすい。');
  return tips.slice(0, 2).join(' ');
}
function finish(result, now) {
  S.screen = 'finish'; S.result = result; S.finishT = now; S.resultShown = false;
  ui.setScreen('finish');
  ui.finishBanner(result.grade === 'S' ? 'EXCELLENT' : 'FINISH');
  if (audioOn()) audio.finish();
  world.drawSign({ big: fmt(result.score), small: 'FINISH', sub: `RANK ${result.grade}`, color: '#ffd34d' });
  const good = 'SAB'.includes(result.grade);
  fx.confetti(0, 3.4, 0.4, good ? 280 : 90, { vy: 4.5, spread: 4.5 });
  S.fireworks = { S: 16, A: 11, B: 6, C: 3, D: 2 }[result.grade]; S.nextFw = now + 0.25;
  rope.setColor(...GOLD); longRope.setColor(...GOLD);
}
function showResult() {
  const r = S.result;
  S.resultShown = true;
  const R = rec(r.mode);
  const d = new Date();
  const entry = { score: r.score, grade: r.grade, date: `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` };
  const newBest = r.score > (R.best || 0) && r.score > 0;
  const top = [...(R.top || []), entry].sort((a, b) => b.score - a.score).slice(0, 5);
  if (!DEMO) {
    R.top = top; if (newBest) R.best = r.score; if (r.maxCombo > (R.combo || 0)) R.combo = r.maxCombo;
    store.set(REC_KEY, records);
  }
  ui.showResult(r, { newBest: newBest && !DEMO, top: top.map((t) => ({ ...t, me: t === entry })), comment: comment(r) });
  // "もう一度" with the feet: both heels dropped twice (shared rule of the series). Armed only from here.
  restartGate.arm(); restartHitAt = 0; ui.restartHint(0, 2, false);
  // 改善メモ: the result goes with every note written from here on, and the "楽しかった？" stars come up (not in the demo)
  if (PN) {
    const summary = r.mode === 'team'
      ? `TEAM大縄 ${r.count}/${r.total}回 最大連続${r.maxCombo} ミス${r.miss}`
      : `SOLO ${r.count}/${r.total}回 コンボ${r.maxCombo} 二重跳び${r.doubleOk}/${r.doubleTotal} かけ足${r.stepOk}/${r.stepTotal} ミス${r.miss}`;
    PN.result({ score: r.score, grade: r.grade, summary });
    S.noteResults++;
  }
}

// ---------------------------------------------------------------- もう一度 (shared rule: both heels dropped twice)
// SuperMotion.restartGate counts heel drops from both live sensors. It is armed only
// while the result card is up, so jumps during play can never start a game. The gate waits 2 s after the card appears
// (the same in every game of the series); the card itself comes 1.9 s after FINISH, so the last landing and the hops
// of slowing down (about 4 s in all) are not counted either.
const RESTART_ARM_MS = 2000, RESTART_WINDOW_MS = 2500;
let restartHitAt = 0;                        // when the last heel drop was counted (the dots go out when it is too old)
const restartGate = !SM.restartGate ? { arm() {}, disarm() {}, ready: () => false, armed: false } : SM.restartGate({
  armAfterMs: RESTART_ARM_MS, count: 2, windowMs: RESTART_WINDOW_MS,
  onProgress: (n, need) => {
    if (n && (paused() || notesOpen() || ui.drawerOpen())) { restartGate.disarm(); return; }
    restartHitAt = n ? performance.now() : 0;
    if (ui) ui.restartHint(n, need, restartGate.ready());
  },
  onRestart: () => {
    restartHitAt = 0;
    // not while a note is being written or the settings are open: wait again
    if (S.screen !== 'finish' || !S.resultShown || paused() || notesOpen() || ui.drawerOpen()) { ui.restartHint(0, 2, false); return; }
    startGame();
  },
});

// ---------------------------------------------------------------- back in after the rope has stopped
// The rope waits one bar and is counted in like the start of the game: "3 · 2 · 1 · せーの！", one count per beat in
// SOLO and two per beat in TEAM (conductor: chart.lostBeats / chart.countSub). The count is shown and beeped on the beat.
const COUNT_LABELS = ['3', '2', '1', 'せーの！'];
function planCountIn(c, resumeK) {
  const list = [];
  if (resumeK < 0) return list;
  const B = c.beats, sub = S.chart.countSub || 1;
  for (let k = resumeK - 1, n = 0; k >= 0 && B[k].lost && n < S.chart.lostBeats; k--, n++) {
    const t0 = B[k].t, t1 = B[k + 1].t;
    for (let s = sub - 1; s >= 0; s--) list.unshift({ t: t0 + (t1 - t0) * s / sub, k, f: s / sub });
  }
  const off = COUNT_LABELS.length - list.length;            // fewer counts fit: the first numbers are dropped
  list.forEach((x, i) => { x.label = COUNT_LABELS[i + off] || ''; x.last = i === list.length - 1; });
  return list.filter((x) => x.label);
}
function showCounts(now) {
  while (S.countI < S.countPlan.length && S.countPlan[S.countI].t <= now) {
    const x = S.countPlan[S.countI++], next = S.countPlan[S.countI];
    if (now - x.t > 0.35) continue;                          // long over (a slow frame, or back from a pause)
    ui.banner(x.label, x.last ? '縄が来たら跳ぶ！ JUMP' : 'もう一度 いくよ', x.last ? 'ready' : 'count', next ? Math.max(350, (next.t - x.t) * 1000 + 120) : 800);
    tapAt = now;                                             // no sensors: the heels bounce on the count
    world.beat(x.last ? 0.8 : 0.5);
  }
}
const countingIn = (now) => S.countI < S.countPlan.length || (S.countPlan.length > 0 && now - S.countPlan[S.countPlan.length - 1].t < 0.8);

// ---------------------------------------------------------------- conductor events
const JUDGE_TXT = { perfect: 'PERFECT', great: 'GREAT', good: 'GOOD' };
function onEvent(ev, now) {
  const c = S.cond, team = S.mode === 'team';
  switch (ev.type) {
    case 'tick': {
      if (ev.kind === 'count') {
        ui.countdown(['3', '2', '1', 'GO!'][ev.i] ?? '', ev.i === 3, ev.i === 3 ? '縄が来たら跳ぶ！ JUMP' : 'READY');
        if (ev.i === 1 || ev.i === 2) SM.calibrate();            // standing still: zero the tilt
        tapAt = now;                                             // no sensors: the heels bounce on the count
        world.beat(0.6);
      } else if (ev.kind === 'free') {
        if (ev.i === 0) { ui.banner('SPEED STEP', 'つぎは かけ足とび — その場で走る！', 'speed', 1500); if (audioOn()) audio.announce('speed'); }
        world.beat(0.8);
      } else if (ev.kind === 'lost') {
        // the count ("3 · 2 · 1 · せーの！") is shown by showCounts; a lost beat before the count only says READY
        if (!S.countPlan.some((x) => x.k === ev.k)) { ui.judge('READY', 'info'); tapAt = now; world.beat(0.5); }
      }
      break;
    }
    case 'stage': {
      const st = ev.stage, look = LOOK[st.id] || LOOK.warm;
      if (S.screen === 'countdown') { S.screen = 'play'; ui.setScreen('play'); }
      rope.setColor(...look.rope); longRope.setColor(...look.rope);
      world.setAccent(new THREE.Color(...look.rope).multiplyScalar(0.6));
      ui.setStage(team ? `${st.name} · ${st.ja}` : (st.type === 'free' ? 'GET READY' : `STAGE ${ev.index + 1 - (ev.index > 3 ? 1 : 0)} · ${st.name}`), ev.index);
      if (st.type !== 'free') {
        if (ev.index > 0) { ui.banner(team ? st.name : st.name, `${st.ja} — ${look.hint}`, st.type === 'step' ? 'speed' : '', 1500); if (audioOn()) audio.announce(st.type === 'step' ? 'speed' : 'stage'); zoomKick = 0.6; }
        else ui.banner(team ? 'みんなでジャンプ' : 'JUMP!', look.hint, 'go', 1100);
      }
      sign();
      break;
    }
    case 'clear':
      world.ringUniforms.uHit.value = 0.7;
      break;
    case 'judge': {
      if (ev.res === 'miss') {
        const low = ev.why === 'low';
        // one miss alone: the rope clips the feet and keeps turning. Misses in a row: it stops (ev.snag)
        ui.judge(low ? 'LOW!' : 'MISS', ev.graze ? 'miss graze' : 'miss', low ? 'もっと高く跳ぶ' : ev.kind === 'step' ? '' : ev.snag ? 'ひっかかった！' : 'かすった！ そのまま跳ぶ');
        if (audioOn()) audio.judge(ev.graze ? 'graze' : 'miss');
        fx.uniforms.uHit.value = ev.snag ? 1 : 0.35;
        if (ev.snag) { stumbleAt = now; shake = Math.max(shake, 0.5); air.on = false; }
      } else {
        const dbl = ev.kind === 'double', step = ev.kind === 'step';
        let sub = `+${ev.pts}`;
        if (!step && ev.err != null && ev.res !== 'perfect') sub += ev.err < 0 ? ' · 早い EARLY' : ' · 遅い LATE';
        ui.judge(dbl ? 'DOUBLE!!' : JUDGE_TXT[ev.res], `${ev.res}${dbl ? ' double' : ''}${step ? ' step' : ''}`, sub);
        if (audioOn()) { audio.judge(ev.res, ev.combo, team); if (dbl) audio.doubleOk(); }
        world.ringUniforms.uHit.value = 1;
        if (ev.res === 'perfect') fx.uniforms.uFlash.value = Math.max(fx.uniforms.uFlash.value, 0.05);
        if (dbl) {
          fx.uniforms.uGold.value = 1; zoomKick = 1;
          fx.burstAt(0, 1.1, 0, colTmp.setRGB(1.0, 0.8, 0.3), 46, 4.2, 0.07);
          world.loopFlash(colTmp);                               // the rope went round twice: the ORPHE loop mark on the floor
        } else if (ev.res === 'perfect' && !step) fx.burstAt(0, 0.25, 0, colTmp.copy(rope.color).multiplyScalar(0.3), 10, 2.2, 0.045);
      }
      sign();
      break;
    }
    case 'milestone': {
      ui.banner(`${ev.combo} ${team ? '回 連続！' : 'COMBO!'}`, team ? `みんなで ${ev.combo} 回 +500` : 'その調子！ KEEP IT UP', 'gold', 1300);
      if (audioOn()) audio.milestone();
      fx.confetti(0, 3.2, 0.3, 90, { vy: 4, spread: 4 });
      S.fireworks = Math.max(S.fireworks, team ? 2 : 3); S.nextFw = now + 0.1;
      break;
    }
    case 'snag':
      S.countPlan = planCountIn(c, ev.resumeK); S.countI = 0;
      // A double may already be playing its lead-in. Stop the old music and rope before counting in.
      audio.cancelFrom(ev.k + 1);
      for (const key of S.passSound) if (key >= (ev.k + 1) * 2) S.passSound.delete(key);
      S.musicK = Math.min(S.musicK, ev.k + 1);
      break;
    case 'finish':
      finish(ev.result, now);
      break;
    default:
  }
}

// ---------------------------------------------------------------- sound scheduling (the band follows the conductor)
function scheduleAudio(now) {
  const c = S.cond, B = c.beats, team = S.mode === 'team';
  while (S.musicK < B.length) {
    const b = B[S.musicK], next = B[S.musicK + 1];
    const ahead = b.type === 'double' && !b.lost ? b.period * 0.5 + 0.03 : 0.13;
    if (b.t > now + ahead) break;
    if (b.t > now - 0.08 && audioOn()) {
      const si = Math.max(0, b.stage);
      const lv = team ? Math.round(si * 4 / Math.max(1, S.chart.stages.length - 1)) : si;
      audio.forBeat(b.k, () => audio.scheduleBeat(b.t, next ? Math.max(0.2, next.t - b.t) : b.period, {
        mode: S.mode, stage: lv, n: b.k - S.chart.countIn, kind: b.type, i: b.i, lost: b.lost, resumeNext: !!next && !next.lost, last: !next,
        counts: b.lost ? S.countPlan.filter((x) => x.k === b.k) : null,      // the count-in beeps that fall in this beat
      }));
    }
    S.musicK++;
  }
  for (const p of c.passesBetween(now - 0.03, now + 0.13)) {
    const key = p.k * 2 + p.sub;
    if (B[p.k].lost || S.passSound.has(key)) continue;
    S.passSound.add(key);
    if (!audioOn()) continue;
    const b = B[p.k];
    audio.forBeat(p.k, () => {
      audio.whoosh(p.t, b.type === 'double' ? CFG.doubleGap : b.period, team ? 1.25 : 0.9);
      audio.ropeTick(p.t, team ? 1.2 : 0.9, b.type === 'double');
    }, p.t);
  }
}
/** The rope passes just before and after `now` that really happen (not while the rope is down). */
function passAround(c, now) {
  let prev = null, next = null;
  for (const p of c.passes) {
    if (c.inBreak(p.t)) continue;
    if (p.t <= now) prev = p; else { next = p; break; }
  }
  return { prev, next };
}

// ---------------------------------------------------------------- per-frame: characters, rope, camera
const A = new THREE.Vector3(), Bv = new THREE.Vector3();
function updatePlayer(now, dt, rs, team) {
  const P = player.pose;
  copyPose(P, BASE);
  const a = airNow(now);
  landK *= Math.exp(-dt * 9);
  jogE = Math.max(0, jogE - dt * 1.7);
  if (jogE > 0) jogPhi += dt * Math.PI / clamp(jogPer, 0.2, 0.6);
  const su = (now - stumbleAt) / 0.75;
  const victory = S.screen === 'finish' && S.result && 'SAB'.includes(S.result.grade);
  if (victory && now - S.finishT > 0.35) poseVictory(P, now - S.finishT);
  else if (su >= 0 && su < 1) poseStumble(P, su);
  else if (air.on || landK > 0.03) poseHop(P, a.h, a.v, landK, a.tuck);
  else if (jogE > 0.06) poseJog(P, jogPhi, Math.min(1, jogE * 1.6), 0);
  else {
    poseStand(P, now);
    for (let s = 0; s < 2; s++) poseFootTilt(P, s, footTilt[s].p, footTilt[s].r);   // standing: the shoes follow the real feet
  }
  const spinning = rs.state === 'spin' || rs.state === 'swing';
  if (!(victory && now - S.finishT > 0.35) && !(su >= 0 && su < 1)) {
    if (!team) poseRopeArms(P, rs.phase, spinning ? 1 : 0);
    else for (const arm of P.arms) { arm.sx = 0.15 + 1.4 * Math.min(1, a.h / 0.3); arm.sz = 0.22 + 0.3 * Math.min(1, a.h / 0.3); arm.ry = 0.2; arm.elbow = 1.0 - 0.6 * Math.min(1, a.h / 0.3); }
  }
  player.apply();
  coreGlow *= Math.exp(-dt * 6);
  player.setCoreGlow(2.2 + 5 * coreGlow);
  player.setSoleGlow((team ? longRope : rope).color, 0.26 + 1.5 * coreGlow);        // the soles light up with the rope, and flash on landing
  return a;
}
function updateFriends(now, dt, rs, team, pass, period) {
  const spinning = rs.state === 'spin' || rs.state === 'swing';
  const cheer = S.screen === 'finish';
  const hype = S.cond ? clamp(S.cond.combo / 40, 0, 1) : 0;
  const beat = spinning ? rs.phase / TAU : (now * 1.6) % 1;
  const F = clamp(period * 0.62, 0.3, 0.46), H = jumpHeight(F) * 0.95;
  friendH = team ? H : 0;   // SOLO では周りが跳ばないので下限をかけない（二重跳びの高さの差を残す）
  friends.forEach((fr, i) => {
    const P = fr.fig.pose;
    copyPose(P, BASE);
    if (cheer && S.result && S.result.grade !== 'D') poseCheer(P, now, fr.seed);
    else if (team && i < 2) {
      if (spinning) poseTurner(P, rs.phase, i, 1); else { poseStand(P, now, fr.seed); const arm = P.arms[i]; arm.sx = 1.25; arm.elbow = 0.35; arm.sz = 0.1; }
    } else if (team) {
      // the friends in the long rope never trip: they hop over every pass
      let h = 0, v = 0, land = 0;
      const c = pass.next && pass.next.t - now < F / 2 + 0.03 ? pass.next.t : pass.prev ? pass.prev.t : null;
      if (c != null && spinning) {
        const d = now - (c + fr.delay);
        if (Math.abs(d) < F / 2) { const u = d / F + 0.5; h = H * 4 * u * (1 - u); v = (u - 0.5) * 2; } else if (d > 0) land = Math.exp(-(d - F / 2) * 11);
      }
      if (h > 0 || land > 0.03) poseHop(P, h, v, land, 0.2); else poseStand(P, now, fr.seed);
      for (const arm of P.arms) { arm.sx = 0.15 + 1.2 * Math.min(1, h / 0.25); arm.sz = 0.22 + 0.25 * Math.min(1, h / 0.25); arm.ry = 0.2; arm.elbow = 1.0 - 0.5 * Math.min(1, h / 0.25); }
    } else if (spinning) poseClap(P, (beat + fr.seed * 0.03) % 1, hype, fr.seed);
    else poseStand(P, now, fr.seed);
    fr.fig.apply();
  });
}
function updateRopes(now, dt, rs, team, c) {
  const r = team ? longRope : rope;
  // gold while a double under is coming round
  const dbl = c && rs.state === 'spin' && rs.k != null && c.beats[rs.k]?.type === 'double' && !c.beats[rs.k].lost;
  if (c && S.screen !== 'finish') { const look = stageLook(c.stageIndex); const col = dbl ? GOLD : look.rope; r.color.lerp(colTmp.setRGB(...col), Math.min(1, dt * 14)); }
  r.glow = 1 + 0.25 * Math.sin(now * 9) * (dbl ? 1 : 0.3);
  if (team) {
    friends[0].fig.root.updateMatrixWorld(true); friends[1].fig.root.updateMatrixWorld(true);
    friends[0].fig.handWorld(0, A); friends[1].fig.handWorld(1, Bv);
    longRope.reach = (A.y + Bv.y) / 2 + 0.1;
    longRope.update(A, Bv, rs, dt, -0.14);
  } else {
    player.root.updateMatrixWorld(true);
    player.handWorld(0, A); player.handWorld(1, Bv);
    rope.reach = (A.y + Bv.y) / 2 + 0.05;
    rope.update(A, Bv, rs, dt, -0.12);
  }
}
function updateCamera(now, dt, team) {
  let fov = 40, rate = 2.6, direct = false;
  if (S.screen === 'countdown' && now < S.shoeCamEnd) {
    // the count-in opens low and close on the ORPHE shoes, then pulls back to the play view before "GO".
    // The move in is timed by the clock, not by frames, so it arrives even when the first frames are slow.
    const u = clamp((now - S.countT0) / 0.6, 0, 1), e = u * u * (3 - 2 * u);
    camPos.lerpVectors(camFrom, SHOE_CAM, e); camTgt.lerpVectors(tgtFrom, SHOE_TGT, e);
    fov = 38; direct = true;
  } else if (S.screen === 'title') {
    const a = 0.62 + 0.22 * Math.sin((now - S.titleSince) * 0.13);
    const r = team ? 10.5 : 6.6;
    goalPos.set(Math.sin(a) * r, team ? 2.6 : 2.0, Math.cos(a) * r);
    goalTgt.set(team ? -2.2 : -1.45, 1.1, 0);
  } else if (S.screen === 'finish') {
    // swing across the front only: the friends stand behind and beside the player
    const a = 0.12 + 0.5 * Math.sin((now - S.finishT) * 0.21 + 0.48);
    const r = team ? 8.2 : 4.6;
    goalPos.set(Math.sin(a) * r, 1.75 + 0.25 * Math.sin(now * 0.4), Math.cos(a) * r);
    goalTgt.set(S.resultShown ? (team ? -2.6 : -1.5) : 0, 1.2, 0);
  } else if (team) {
    goalPos.set(1.1 + 0.6 * Math.sin(now * 0.21), 2.05, 9.6);
    goalTgt.set(0, 1.12, 0);
  } else {
    const c = S.cond, cur = c ? c.beats[Math.min(c.cursor, c.beats.length - 1)] : null;
    const speed = cur && (cur.type === 'step' || cur.type === 'free');
    const a = 0.34 + 0.15 * Math.sin(now * 0.23);
    const r = speed ? 4.5 : 5.5;
    goalPos.set(Math.sin(a) * r, speed ? 1.25 : 1.5, Math.cos(a) * r);
    goalTgt.set(0, speed ? 0.95 : 1.04, 0);
    fov = speed ? 43 : 40;
  }
  if ((S.screen === 'countdown' || S.screen === 'play') && now >= S.shoeCamEnd && !S.shoeBackDone) {
    // ... and back out to the play view, also by the clock (the last step lands on the play view even at a few fps)
    const u = Math.min(1, (now - S.shoeCamEnd) / SHOE_BACK), e = u * u * (3 - 2 * u);
    camPos.lerpVectors(SHOE_CAM, goalPos, e); camTgt.lerpVectors(SHOE_TGT, goalTgt, e);
    direct = true;
    if (u >= 1) S.shoeBackDone = true;
  }
  const k = camSnap ? 1 : 1 - Math.exp(-dt * rate);
  camSnap = false;
  if (!direct) { camPos.lerp(goalPos, k); camTgt.lerp(goalTgt, k); }
  zoomKick *= Math.exp(-dt * 4);
  shake *= Math.exp(-dt * 9);
  camFov += (fov - 3.2 * zoomKick - camFov) * Math.min(1, dt * 8);
  if (Math.abs(camera.fov - camFov) > 0.01) { camera.fov = camFov; camera.updateProjectionMatrix(); }
  camera.position.copy(camPos);
  if (shake > 0.004) { camera.position.x += (Math.random() - 0.5) * 0.08 * shake; camera.position.y += (Math.random() - 0.5) * 0.1 * shake; }
  camera.lookAt(camTgt);
}
function updateFireworks(now) {
  if (S.fireworks <= 0 || now < S.nextFw) return;
  S.fireworks--;
  S.nextFw = now + 0.25 + Math.random() * 0.55;
  // over the skyline on the far side of the court from the camera
  const d = Math.hypot(camPos.x, camPos.z) || 1, dx = -camPos.x / d, dz = -camPos.z / d;
  const dist = 105 + Math.random() * 45, side = (Math.random() - 0.5) * 150;
  fx.firework(dx * dist - dz * side, dz * dist + dx * side, -6, 1.9 + Math.random() * 0.9);
}

// ---------------------------------------------------------------- HUD / dock
let hudHintKey = '';
function updateHud(now, c, rs) {
  const cur = c.beats[Math.min(c.cursor, c.beats.length - 1)];
  ui.hud({ count: c.count, score: c.score, combo: c.combo, mult: 1 + Math.min(c.combo, 50) / 50, bpm: 60 / cur.period, progress: c.progress });
  ui.lane(c.beats, c.cursor, now, 2.4);
  // upcoming double under: call it out a beat and a half ahead
  for (let k = c.cursor; k < Math.min(c.cursor + 3, c.beats.length); k++) {
    const b = c.beats[k];
    if (b.type !== 'double' || b.lost || S.announced.has(k) || b.t - now > b.period * 1.7 || countingIn(now)) continue;
    S.announced.add(k);
    ui.banner('DOUBLE', '高く跳ぶ！ JUMP HIGH', 'double', 900);
    if (audioOn()) audio.announce('double');
  }
  const keys = !SM.anyConnected();
  let key = 'jump';
  if (rs.state !== 'spin' && rs.state !== 'done' && S.screen === 'play') key = 'lost';
  else if (cur.type === 'step' || cur.type === 'free') key = 'step';
  else if (cur.period > cur.base * 1.01) key = 'ease';
  else if (c.beats.slice(c.cursor, c.cursor + 3).some((b) => b.type === 'double' && !b.lost)) key = 'double';
  if (key + keys !== hudHintKey) {
    hudHintKey = key + keys;
    const T = {
      jump: S.mode === 'team' ? `みんなと一緒に、縄が足元に来たら跳ぶ${keys ? '（Space）' : ''}` : `縄が足元に来たら跳ぶ${keys ? '（Space）' : ''}`,
      double: `DOUBLE は高く跳ぶ${keys ? '（↑）' : '（滞空を長く）'}`,
      step: `その場でかけ足！ 1 歩で縄 1 回${keys ? '（← →）' : ''}`,
      lost: 'ひっかかった！ 3・2・1「せーの」でもう一度',
      ease: 'ゆっくりから。だんだん元の速さにもどる',
    };
    ui.laneHint(T[key], key);
  }
}
let monT = 0;
function updateDock(now) {
  const ms = performance.now();
  for (let i = 0; i < 2; i++) {
    const f = SM.feet[i], on = f.connected && ms - f.lastDataAt < 1500;
    ui.dock(i, on, on && JX ? (JX.peak(i) - 1) / 3 : 0);
    if (ui.drawerOpen()) ui.monitor(i, f.accMag, on);
  }
  if (ui.drawerOpen() && now - monT > 0.2 && JX) {
    monT = now;
    ui.monitorState(JX.airborne ? '空中 / AIR' : SM.anyConnected() ? (JX.quiet() ? '静止 / STILL' : '接地 / GROUND') : '待機中 / Waiting（CORE 未接続）', JX.stats, S.lastFlight);
  }
}

// ---------------------------------------------------------------- frame
function frame() {
  requestAnimationFrame(frame);
  // 改善メモ panel open: the game clock stands still (rope, music, judgement, demo), the picture stays as it was
  syncPause();
  if (paused()) { fx.render(); return; }
  const now = clock();
  const dt = Math.min(0.1, Math.max(0.001, now - S.prev));
  S.prev = now;
  S.frames++; S.fps += (1 / dt - S.fps) * 0.05;
  const team = S.mode === 'team';
  const c = S.cond;

  // 1. the demo decides its moves; virtual moves whose time has come go out through SuperMotion
  if (DEMO && playing()) {
    for (const m of demo.plan(c, now)) {
      if (sim) { if (m.kind === 'jump') sim.jump(realMs(m.to), m.flight); else sim.step(realMs(m.t), m.foot); } else if (m.kind === 'jump') {
        pushVirtual(m.to, 'takeoff', { flight: m.flight });
        pushVirtual(m.to + m.flight, 'hop', { flight: m.flight, both: true, foot: -1 });
      } else pushVirtual(m.t, 'stomp', { foot: m.foot, g: 3 });
    }
  }
  flushVirtual(now);
  if (sim) sim.tick(performance.now());

  // 2. rules
  let rs;
  if (c && S.screen !== 'title') {
    if (playing()) {
      const evs = c.update(now, { sensor: SM.anyConnected(), quiet: JX ? JX.quiet() : false, fallback: JX ? JX.fallbackMode : false });
      for (const ev of evs) onEvent(ev, now);
      showCounts(now);
    }
    rs = c.rope(now);
    if (playing()) {
      scheduleAudio(now);
      for (const p of c.passesBetween(S.lastT, now)) {
        const r = team ? longRope : rope;
        fx.ropeTick(0, 0, team ? 2.6 : 0.45, r.color, team ? 1.6 : 1);
        world.beat(1);
        ui.laneBeat();
      }
    }
  } else rs = practiceRope(now);
  S.lastT = now;

  // 3. picture
  const pass = c ? passAround(c, now) : { prev: null, next: null };
  const cur = c ? c.beats[Math.min(c.cursor, c.beats.length - 1)] : null;
  const period = cur ? cur.period : 0.5;
  // no take-off seen for the last landing (sensor fallback): show the next hop from the rhythm
  if (predictHop && !air.on && pass.next && playing()) {
    const f = c.flightEma;
    if (pass.next.t - now <= f / 2) { predictHop = false; startAir(now, f, now); air.known = true; }
  }
  updateFootTilt(now, dt);
  const a = updatePlayer(now, dt, rs, team);
  updateFriends(now, dt, rs, team, pass, period);
  updateRopes(now, dt, rs, team, c);

  // timing ring on the floor: closes on the feet as the rope arrives
  const RU = world.ringUniforms;
  RU.uHit.value *= Math.exp(-dt * 7);
  if (pass.next && playing()) {
    const u = clamp((pass.next.t - now) / period, 0, 1);
    RU.uR.value = RU.uTarget.value + u * 1.55;
    RU.uAlpha.value += ((1 - u) * 0.95 + 0.12 - RU.uAlpha.value) * Math.min(1, dt * 12);
    RU.uColor.value.copy((team ? longRope : rope).color).multiplyScalar(0.55);
  } else RU.uAlpha.value *= Math.exp(-dt * 6);

  // post uniforms
  const U = fx.uniforms;
  U.uFlash.value *= Math.exp(-dt * 10); U.uHit.value *= Math.exp(-dt * 3.2); U.uGold.value *= Math.exp(-dt * 3.5);
  const spinning = rs.state === 'spin' || rs.state === 'swing';
  U.uSpeed.value += ((spinning ? clamp((rs.omega - 11) / 14, 0, 1) * 0.7 : 0) - U.uSpeed.value) * Math.min(1, dt * 4);

  if (S.screen === 'finish') {
    if (!S.resultShown && now - S.finishT > 1.9) showResult();
    else if (S.resultShown) {
      ui.restartReady(restartGate.ready());
      // one heel drop and then nothing: the gate has forgotten it, so the dot goes out too
      if (restartHitAt && performance.now() - restartHitAt > RESTART_WINDOW_MS) { restartHitAt = 0; ui.restartHint(0, 2, restartGate.ready()); }
    }
    if (DEMO && now - S.finishT > 40) toTitle();
  }
  if (DEMO && S.screen === 'title' && now - S.titleSince > (FAST ? 3.5 : 6)) startGame();
  updateFireworks(now);
  updateCamera(now, dt, team);
  world.update(dt, camera);
  fx.update(dt);
  fx.render();

  // 4. DOM
  if (c && (S.screen === 'countdown' || S.screen === 'play')) updateHud(now, c, rs);
  updateDock(now);
  void a;
}

// ---------------------------------------------------------------- keyboard
function wireKeys() {
  const GAME = new Set(['Space', 'ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyF', 'KeyJ', 'Enter']);
  window.addEventListener('keydown', (e) => {
    if (window.PlaytestNotes && PlaytestNotes.isOpen()) return;   // typing a note: the game does not react
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (GAME.has(e.code)) e.preventDefault();
    if (e.repeat) return;
    if (S.screen === 'loading') return;
    audio.init();
    switch (e.code) {
      case 'Space': case 'ArrowDown': keyJump(0.26); break;
      case 'ArrowUp': case 'KeyW': keyJump(0.42); break;
      case 'ArrowLeft': case 'KeyF': keyStep(0); break;
      case 'ArrowRight': case 'KeyJ': keyStep(1); break;
      case 'Enter':
        if (S.screen === 'title') startGame();
        else if (S.screen === 'finish' && S.resultShown) startGame();
        break;
      case 'Digit1': case 'Numpad1': if (S.screen === 'title') setMode('solo'); break;
      case 'Digit2': case 'Numpad2': if (S.screen === 'title') setMode('team'); break;
      case 'Escape':
        if (ui.drawerOpen()) ui.toggleDrawer(false);
        else if (S.screen !== 'title') toTitle();
        break;
      case 'KeyM': audio.setMuted(!audio.muted); ui.setMuted(audio.muted); break;
      default:
    }
  });
  window.addEventListener('pointerdown', () => audio.init(), { passive: true });
}

// ---------------------------------------------------------------- boot
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  const pr = LOW ? 0.75 : Math.min(window.devicePixelRatio || 1, 1.75);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  fx.setSize(w, h, pr);
}
async function boot() {
  ui = createUI({
    onStart: () => startGame(),
    onRetry: () => startGame(),
    onTitle: () => toTitle(),
    onSwitch: () => { setMode(S.mode === 'team' ? 'solo' : 'team'); startGame(); },
    onMode: (m) => { audio.init(); if (audioOn()) audio.uiClick(); setMode(m); },
    onMute: () => { audio.init(); audio.setMuted(!audio.muted); ui.setMuted(audio.muted); },
  });
  ui.setMuted(audio.muted);
  // 改善メモ: the button sits bottom-left (the HUD leaves that corner free, see style.css)
  if (PN) { PN.init({ game: 'JUMPROPE', title: 'SUPER VIRTUAL JUMP ROPE' }); setInterval(syncPause, 40); }
  try { await Promise.race([document.fonts.load('100px "Bebas Neue"'), new Promise((r) => setTimeout(r, 1800))]); } catch { /* go on without the display font */ }

  world = createWorld({ scene, renderer, quality: LOW ? 'low' : 'high' });
  fx = createFx({ renderer, scene, camera, quality: LOW ? 'low' : 'high' });
  fx.onFireworkBurst = () => { if (audioOn()) audio.firework(); };
  player = new Figure(PLAYER_LOOK);
  scene.add(player.root);
  rope = new Rope({ reach: 1.05, power: 0.5 });
  longRope = new Rope({ segments: 72, radius: 0.017, reach: 1.34, power: 0.55 });
  scene.add(rope.group, longRope.group);
  LOOKS.slice(0, 6).forEach((look, i) => {
    const fig = new Figure(look);
    scene.add(fig.root);
    friends.push({ fig, seed: 1.7 + i * 2.31, delay: ((i * 37) % 5 - 2) * 0.012 });
  });

  wireInput();
  wireKeys();
  ui.bindConfig(cfg, applyCfg);
  applyCfg();
  try {
    SM.connect({ placeholders: ['#toolkit_placeholder1', '#toolkit_placeholder2'], messageElement: document.getElementById('ble-support-message') });
    ui.adoptToolkitModals();
  } catch (err) { console.warn('[JUMPROPE] CoreToolkit を初期化できませんでした（キーボードで遊べます）', err); }
  if (sim) {
    sim.bind();
    // samples arrive between frames, like BLE notifications do (a slow frame must not smear their timestamps)
    setInterval(() => sim.tick(performance.now()), 4);
  }

  window.addEventListener('resize', resize);
  resize();
  ui.setMode(S.mode);
  ui.demoTag(DEMO);
  toTitle();
  camSnap = true;
  S.prev = clock();
  if (DEMO) audio.init();        // plays only where autoplay is allowed; otherwise the first key or click starts the sound
  requestAnimationFrame(() => { frame(); ui.loaded(); });

  // for checking from the console / the screenshot script
  window.__jumprope = {
    state: () => ({
      screen: S.screen, mode: S.mode, fps: Math.round(S.fps), frames: S.frames,
      score: S.cond?.score ?? 0, combo: S.cond?.combo ?? 0, count: S.cond?.count ?? 0, stage: S.cond?.stageIndex ?? -1,
      stats: S.cond ? { ...S.cond.stats, flights: undefined } : null, bias: S.cond?.bias ?? 0,
      result: S.result, jx: JX ? { ...JX.stats } : null, audio: audio.ready ? audio.ctx.state : 'off',
      paused: paused(), pauseAcc, noteResults: S.noteResults, shoes: player.shoes.length + friends.reduce((n, f) => n + f.fig.shoes.length, 0),
      now: clock(), countT0: S.countT0, cam: camPos.toArray().map((v) => +v.toFixed(2)),
      nextPass: S.cond ? (passAround(S.cond, clock()).next || {}).t ?? null : null,   // game time of the next rope pass
      rope: S.cond ? S.cond.rope(clock()).state : '', missRun: S.cond?.missRun ?? 0, cfg: { ...cfg },
      restart: { armed: restartGate.armed, ready: restartGate.ready() },
    }),
    get cond() { return S.cond; },                               // the rules, for tests
    start: startGame, title: toTitle, setMode,
    hold: (on) => { S.hold = !!on; },                            // freeze the game clock (for screenshots)
  };
}
boot().catch((err) => {
  console.error(err);
  try { (ui || createUI()).loadError(`読み込みに失敗しました: ${err.message}`); } catch { /* nothing more to do */ }
});
