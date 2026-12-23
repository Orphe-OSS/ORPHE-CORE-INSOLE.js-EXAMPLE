// main.js — SUPER VIRTUAL TABLE TENNIS の進行・入力・カメラ・HUD。
//   物理とルールは sim.js、アリーナは world.js、選手は players.js、演出は fx.js、音は audio.js、
//   手に握った CORE のスイング検出は motion-ext.js（共通入力層 super-motion.js の上に載せる）。
//
//   入力は 1 本にまとめる: センサーもキーボードもデモも、SuperMotion.emit('swing', {...}) を流すだけ。
//     swing { power 0..1, lift −1..1（+ = ドライブ / − = カット）, aim −1..1（+ = 右）, latencyMs }
//     flick {}（サーブのトスの合図）
//   物理は 1/240 秒の固定ステップ。受ける側の「理想の打点の時刻」を先に計算しておき（planReceive）、
//   振った時刻との差 τ でタイミングの良し悪しを決める。当たりは振った瞬間に起こす（遅れを足さない）。
import * as THREE from 'three';
import {
  TABLE, BALL_R, SURF, clamp, lerp, smooth, mulberry32, copyBall, createBall, topSpinOf, stepBall,
  planReceive, planAt, createRally, DIFFS, SMASH_H, makeShot, createCpu, cpuDecide, cpuShot, makeServe,
  serverFor, matchOver, gradeFor,
} from './sim.js';
import { createWorld } from './world.js';
import { Figure, KITS } from './players.js';
import { createFx, KIND_COLOR } from './fx.js';
import { createAudio } from './audio.js';
import { createSwingDetector, SWING_DEFAULTS } from './motion-ext.js';

const SM = window.SuperMotion;
const Notes = window.PlaytestNotes || null;
const BRAND = window.ORPHE_BRAND || null;
const Q = new URLSearchParams(location.search);
const DEMO = Q.get('demo') === '1';
const FAST = Q.get('fast') === '1';
const LOW = Q.get('quality') === 'low';
const AA = Q.get('aa') || 'smaa';                // 縁のなめらかさ。確認用に ?aa=off（なし）/ ?aa=msaa（以前の MSAA ×4）
const AUTO = navigator.webdriver === true;       // 自動操作のブラウザ（画面確認用。ソフトウェア描画のことが多い）
const DEBUG_PR = Number(Q.get('pr')) || (AUTO && LOW ? 0.75 : 0);
const ME = 1, CPU = -1;
const H = 1 / 240;                               // 物理の 1 ステップ [s]
const ZC = 1.58;                                 // 打点の基準（台の端の少し後ろ）
const GUIDE_T = 0.72;                            // タイミングの輪が縮みきるまでの時間 [s]
const HOME_Z = 2.02;                             // 構える位置（台の端 1.37 の後ろ）
const T = {
  count: FAST ? 0.3 : 0.8, point: FAST ? 0.75 : 2.0, over: FAST ? 1.1 : 3.2, serveWait: FAST ? 0.35 : 0.9,
  cpuServe: FAST ? 0.4 : 1.15, titleAuto: FAST ? 0.8 : 2.6,
};
// センサーでのスタート・もう一度: 強く 3 回振る（CORE は手に握るので、シリーズ共通の「両足でかかと落とし」は使えない）。
// 共通の決まりに合わせて、画面が出てから 2 秒は数えない（勝ったあとの振りや、構え直しで始まらないように）。
const RESTART = { armMs: 2000, count: 3, windowMs: 3500, minPower: 0.4 };

const $ = (id) => document.getElementById(id);
const el = {};
for (const id of ['stage', 'game-canvas', 'flash', 'fade', 'hud', 'hud-rule', 'scoreboard', 'serve-you', 'serve-cpu', 'sb-you', 'sb-cpu', 'cpu-name', 'sb-state',
  'rally', 'rally-num', 'chance', 'judge', 'judge-main', 'judge-sub', 'speed', 'speed-num', 'speed-label', 'banner', 'banner-main', 'banner-sub',
  'swing-panel', 'keys', 'chip-l', 'chip-r', 'chip-up', 'chip-down', 'power', 'power-fill', 'prompt', 'start-layer', 'countdown-layer', 'pause-layer', 'result-layer',
  'countdown-number', 'countdown-caption', 'count-loop', 'start-btn', 'retry-btn', 'title-btn', 'btn-sound', 'btn-fullscreen',
  'best-score', 'best-rally', 'best-speed', 'result-tag', 'result-badge', 'result-verdict', 'result-line', 'result-score', 'result-grade', 'result-stats', 'result-list', 'retry-hint',
  'dock-row-0', 'dock-state-0', 'meter-0', 'lamp-swing', 'lamp-drive', 'lamp-cut', 'dock-last', 'dock-tune']) el[id] = $(id);
const txt = (node, s) => { if (node && node.textContent !== s) node.textContent = s; };
function replayAnim(node, cls, off) { if (!node) return; if (off) node.classList.remove(off); node.classList.remove(cls); void node.offsetWidth; node.classList.add(cls); }

// ------------------------------------------------------------------------------------------
// 描画の土台
const canvas = el['game-canvas'];
const renderer = new THREE.WebGLRenderer({ canvas, antialias: LOW && !DEBUG_PR, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.shadowMap.enabled = !LOW;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x03050c);
scene.fog = new THREE.Fog(0x03050c, 16, 44);
const camera = new THREE.PerspectiveCamera(39, 16 / 9, 0.08, 90);
if (LOW) el.stage.classList.add('q-low');

let world, fx, audio, you, foe, detector;
const rng = mulberry32(Number(Q.get('seed')) || (DEMO ? 20261210 : (Date.now() & 0x7fffffff)));
const gauss = () => (rng() + rng() + rng() + rng() - 2) * 0.87;      // 標準偏差 ≒ 0.5

// ------------------------------------------------------------------------------------------
// 状態
const SAVE_KEY = 'svtt.best.v1', CFG_KEY = 'svtt.cfg.v1';
const load = (k, d) => { try { return Object.assign(d, JSON.parse(localStorage.getItem(k) || '{}')); } catch (e) { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 保存できなくても続ける */ } };
const best = load(SAVE_KEY, { score: 0, rally: 0, speed: 0 });
const settings = load(CFG_KEY, { swingDps: SWING_DEFAULTS.swingDps, maxDps: SWING_DEFAULTS.maxDps, latencyMs: SWING_DEFAULTS.latencyMs, flipAim: false, flipLift: false, aimMode: 'swing', guide: true, sound: true, diff: 'normal', target: 5 });

const G = {
  ready: false, screen: 'boot', screenT: 0, phase: 'idle', phaseT: 0, paused: false,
  diff: DIFFS[Q.get('diff')] ? Q.get('diff') : settings.diff, target: Number(Q.get('target')) || settings.target, D: DIFFS.normal,
  you: 0, cpu: 0, first: ME, server: ME, attract: true,
  step: 0, acc: 0, freeze: 0, slow: 1, slowT: 0,
  held: 0,                    // ボールを手に持っている側（0 = だれも持っていない）
  toss: null,                 // { s0, sC, by }
  countStep: -1, pointsPlayed: 0, tips: 0,
  stats: null, lastKind: 'flat', lastMine: null, result: null,
  warm: [], armAt: 0,         // スタート・もう一度の強い振りの時刻と、数え始める時刻
  swingLockUntil: 0, chanceOn: false,
};
if (FAST && !Q.get('target')) G.target = 3;
const rally = createRally();
const ball = rally.ball;
const prevBall = createBall(), drawBall = createBall();
const cpu = createCpu();
let planMe = null, planCpu = null, cpuDec = null, pendingHit = null;
SM.on('sensorReset', ({ foot }) => {
  if (foot === 0 && pendingHit?.inp.source === 'sensor') pendingHit = null;
});
const bot = { swingAt: -1, inp: null, flickAt: -1 };
const kb = { left: false, right: false, up: false, down: false, shift: false, charge: 0 };
const newStats = () => ({ myHits: 0, perfect: 0, good: 0, ok: 0, whiff: 0, smash: 0, smashWin: 0, longest: 0, top: 0, drives: 0, cuts: 0, aces: 0, rallies: [] });

const simT = () => G.step * H;
const sensorLive = () => !!detector && detector.live();
const inputMode = () => (sensorLive() ? 'sensor' : 'keys');

// ------------------------------------------------------------------------------------------
// HUD
const hudT = { judge: 0, speed: 0, banner: 0, flash: 0, lamps: {} };
function setScreen(name) {
  G.screen = name; G.screenT = 0;
  el.stage.dataset.screen = name;
  el['start-layer'].style.display = name === 'title' ? '' : 'none';
  el['countdown-layer'].style.display = name === 'countdown' ? '' : 'none';
  el['result-layer'].style.display = name === 'result' ? '' : 'none';
  el['pause-layer'].style.display = 'none';
  if (name !== 'play') { el.stage.classList.remove('cinema'); }
}
function hudScore(bumpSide = 0) {
  txt(el['sb-you'], String(G.you)); txt(el['sb-cpu'], String(G.cpu));
  if (bumpSide) replayAnim(bumpSide === ME ? el['sb-you'] : el['sb-cpu'], 'bump');
  el['serve-you'].classList.toggle('on', G.server === ME);
  el['serve-cpu'].classList.toggle('on', G.server === CPU);
  let state = '';
  const tg = G.target;
  if (G.you >= tg - 1 && G.cpu >= tg - 1 && G.you === G.cpu) state = 'DEUCE';
  else if (G.you >= tg - 1 && G.you > G.cpu) state = G.cpu >= tg - 1 ? 'ADVANTAGE YOU' : 'MATCH POINT';
  else if (G.cpu >= tg - 1 && G.cpu > G.you) state = G.you >= tg - 1 ? 'ADVANTAGE CPU' : 'MATCH POINT';
  txt(el['sb-state'], state);
  if (world) world.setScore(G.you, G.cpu, state || `FIRST TO ${tg}`, G.server);
  return state;
}
function judge(main, cls, sub = '') {
  txt(el['judge-main'], main); txt(el['judge-sub'], sub);
  el.judge.className = 'judge ' + cls;
  replayAnim(el.judge, 'on');
}
function showSpeed(kmh, label, cls) {
  txt(el['speed-num'], String(Math.round(kmh))); txt(el['speed-label'], label);
  el.speed.className = 'speed on ' + (cls || '');
  hudT.speed = 1.25;
}
function banner(main, sub, cls, dur = 1.5) {
  txt(el['banner-main'], main); txt(el['banner-sub'], sub || '');
  el.banner.className = 'banner ' + (cls || '');
  void el.banner.offsetWidth;
  el.banner.classList.add('on');
  hudT.banner = dur;
}
function prompt(html) { if (el.prompt.dataset.h !== html) { el.prompt.dataset.h = html; el.prompt.innerHTML = html; } }
function flash(v) { hudT.flash = Math.max(hudT.flash, v); }
function lamp(name, ms = 260) { const n = el['lamp-' + name]; if (!n) return; n.classList.add('on'); hudT.lamps[name] = performance.now() + ms; }
function setChance(on) {
  if (G.chanceOn === on) return;
  G.chanceOn = on;
  el.chance.classList.toggle('on', on);
  if (on && G.screen === 'play') audio.chance();
}
function hudUpdate(dt) {
  if (hudT.speed > 0) { hudT.speed -= dt; if (hudT.speed <= 0) el.speed.classList.remove('on'); }
  if (hudT.banner > 0) { hudT.banner -= dt; if (hudT.banner <= 0) el.banner.classList.remove('on'); }
  if (hudT.flash > 0.002) { hudT.flash *= Math.exp(-dt * 9); el.flash.style.opacity = hudT.flash.toFixed(3); } else if (hudT.flash !== 0) { hudT.flash = 0; el.flash.style.opacity = '0'; }
  const now = performance.now();
  for (const k in hudT.lamps) if (hudT.lamps[k] && now > hudT.lamps[k]) { hudT.lamps[k] = 0; el['lamp-' + k].classList.remove('on'); }
  // ラリー数
  const showRally = G.screen === 'play' && rally.stage === 'rally' && rally.hits >= 2 && !rally.over;
  el.rally.classList.toggle('on', showRally || (G.phase === 'point' && rally.hits >= 4));
  if (showRally && el['rally-num'].textContent !== String(rally.hits)) { txt(el['rally-num'], String(rally.hits)); replayAnim(el['rally-num'], 'bump'); el.rally.classList.toggle('hot', rally.hits >= 10); }
  // キーの状態とパワー
  const mode = inputMode();
  el['swing-panel'].classList.toggle('sensor', mode === 'sensor');
  el['swing-panel'].classList.toggle('on', G.screen === 'play' && !G.attract && !DEMO && G.phase !== 'over');
  el['chip-l'].classList.toggle('on', kb.left); el['chip-r'].classList.toggle('on', kb.right);
  el['chip-up'].classList.toggle('on', kb.up); el['chip-down'].classList.toggle('on', kb.down);
  let pw = 0;
  if (mode === 'sensor') pw = detector.st.meter;
  else if (kb.charge) pw = chargePower(now);
  el['power-fill'].style.width = (pw * 100).toFixed(1) + '%';
  // 接続パネル（CORE は 1 台）
  const f = SM.feet[0], on = !!f.connected;
  el['dock-row-0'].classList.toggle('connected', on);
  txt(el['dock-state-0'], on ? (now - f.lastDataAt < 1500 ? '受信中' : '接続済み') : '未接続');
  const bar = el['meter-0'].firstElementChild;
  if (bar) bar.style.width = (detector.st.meter * 100).toFixed(1) + '%';
  // リザルトの「もう一度」のヒント: 数え始めると明るくなり、強く振った数だけ丸が点く
  if (G.screen === 'result') {
    const h = el['retry-hint'], n = String(restartTimer != null ? RESTART.count : G.warm.filter((t) => now - t < RESTART.windowMs).length);
    h.classList.toggle('ready', now >= G.armAt && sensorLive() && !(Notes && Notes.isOpen()));
    if (h.dataset.hits !== n) h.dataset.hits = n;
  }
}
function updateRecords() {
  txt(el['best-score'], best.score ? String(best.score).padStart(5, '0') : '-----');
  txt(el['best-rally'], best.rally ? String(best.rally) : '--');
  txt(el['best-speed'], best.speed ? String(Math.round(best.speed)) : '---');
}
function applyOptions() {
  G.D = DIFFS[G.diff] || DIFFS.normal;
  for (const b of document.querySelectorAll('#diff-row .opt-btn')) { const on = b.dataset.diff === G.diff; b.classList.toggle('on', on); b.setAttribute('aria-checked', on ? 'true' : 'false'); }
  for (const b of document.querySelectorAll('#len-row .opt-btn')) { const on = Number(b.dataset.target) === G.target; b.classList.toggle('on', on); b.setAttribute('aria-checked', on ? 'true' : 'false'); }
  txt(el['hud-rule'], `FIRST TO ${G.target} · ${G.D.label}`);
  txt(el['cpu-name'], 'CPU');
  settings.diff = G.diff; if (!FAST) settings.target = G.target;
  save(CFG_KEY, settings);
}
function applySettings() {
  const c = detector.cfg;
  c.swingDps = settings.swingDps; c.maxDps = Math.max(settings.maxDps, settings.swingDps + 200); c.latencyMs = settings.latencyMs;
  c.flipAim = !!settings.flipAim; c.flipLift = !!settings.flipLift;
  for (const k of ['swingDps', 'maxDps', 'latencyMs']) { const s = $('s-' + k), v = $('v-' + k); if (s) s.value = settings[k]; if (v) v.textContent = String(settings[k]); }
  $('c-flipAim').checked = !!settings.flipAim; $('c-flipLift').checked = !!settings.flipLift; $('c-guide').checked = settings.guide !== false;
  $('s-aimMode').value = settings.aimMode || 'swing';
  const th = el['meter-0'].querySelector('.sm-th');
  if (th) th.style.left = ((c.swingDps / c.maxDps) * 100).toFixed(1) + '%';
  el['btn-sound'].classList.toggle('off', !settings.sound);
  el['btn-sound'].firstElementChild.className = settings.sound ? 'bi bi-volume-up-fill' : 'bi bi-volume-mute-fill';
  if (audio) audio.setEnabled(!!settings.sound);
  save(CFG_KEY, settings);
}

// ------------------------------------------------------------------------------------------
// 進行: タイトル（見本のラリー）→ カウントダウン → サーブ → ラリー → 得点 → 試合終了 → リザルト
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
const cam = { mode: 'title', cut: true, who: ME, side: 0, t: 0, shake: 0, kick: 0, pos: new THREE.Vector3(3, 2, 5), look: new THREE.Vector3(), fov: 39 };
let foes = [];

function setFoe() {
  const idx = G.diff === 'easy' ? 0 : G.diff === 'hard' ? 2 : 1;
  for (let i = 0; i < foes.length; i++) foes[i].group.visible = i === idx;
  const old = foe;
  foe = foes[idx];
  if (old && old !== foe) { foe.pos.copy(old.pos); foe.setEmote('none'); }
}

let restartTimer = null;
function clearWarmup() {
  clearTimeout(restartTimer); restartTimer = null;
  G.warm = [];
}
SM.on('sensorReset', ({ foot }) => { if (foot === 0) clearWarmup(); });
function toggleNotes(open) {
  SM.pauseInput(open);
  if (!open && (G.screen === 'title' || G.screen === 'result')) armRestart();
}
/** タイトル・リザルトを出したときに呼ぶ。ここから armMs のあいだは、強い振りを数えない */
function armRestart() {
  clearWarmup();
  detector.reset();
  G.armAt = performance.now() + RESTART.armMs;
}

function toTitle() {
  G.attract = true; G.you = 0; G.cpu = 0; G.paused = false; G.attractN = 0; G.stats = newStats();
  setScreen('title'); armRestart();
  el.stage.classList.remove('cinema', 'warmup');
  fx.hideConfetti(); fx.reset();
  applyOptions(); setFoe(); updateRecords();
  you.setEmote('none'); foe.setEmote('none');
  audio.music('title'); audio.setBed(0.2);
  beginPoint();
  cam.mode = 'title'; cam.cut = true; cam.t = 0;
}

function startMatch() {
  if (!G.ready || G.screen === 'countdown') return;
  audio.unlock(); audio.click();
  G.attract = false; G.you = 0; G.cpu = 0; G.stats = newStats(); G.pointsPlayed = 0; G.result = null; G.matchWinner = 0; G.paused = false;
  G.first = ME; clearWarmup(); detector.reset();
  applyOptions(); setFoe();
  el.stage.classList.remove('cinema', 'warmup');
  fx.hideConfetti(); fx.reset();
  resetPointState();
  G.server = G.first; G.held = ME; G.phase = 'idle'; G.phaseT = 0;
  rally.reset(G.server);
  you.setEmote('none'); foe.setEmote('none');
  hudScore();
  setScreen('countdown'); G.countStep = -1;
  txt(el['countdown-caption'], sensorLive() ? 'ラケットを構えて静止 / HOLD STILL' : 'GET READY');
  audio.music('match', 0.45); audio.setBed(0.45);
  cam.mode = 'play'; cam.cut = true;
}

function countdownUpdate() {
  const step = Math.floor(G.screenT / T.count);
  if (step === G.countStep) return;
  G.countStep = step;
  const n = el['countdown-number'];
  if (step < 3) {
    txt(n, String(3 - step)); n.classList.remove('word'); replayAnim(n, 'pop');
    replayAnim(el['count-loop'], 'pop', 'burst');            // ループのマークが数字のたびに締まる
    audio.count(false);
    if (step === 2) { try { SM.calibrate(); } catch (e) { /* 未接続なら何もしない */ } }
  } else if (step === 3) {
    txt(n, 'PLAY'); n.classList.add('word'); replayAnim(n, 'pop');
    replayAnim(el['count-loop'], 'burst', 'pop');            // PLAY で広がって消える
    txt(el['countdown-caption'], '');
    audio.count(true);
  } else {
    setScreen('play');
    beginPoint();
  }
}

function resetPointState() {
  planMe = null; planCpu = null; cpuDec = null; pendingHit = null;
  bot.swingAt = -1; bot.flickAt = -1; G.toss = null; G.lastMine = null; G.lastMissNote = '';
  ball.vx = ball.vy = ball.vz = 0; ball.wx = ball.wy = ball.wz = 0; ball.rest = false;
  kb.charge = 0; G.tossRetry = false;
  setChance(false);
  fx.ballState.color.copy(KIND_COLOR.flat); fx.ballState.hot = false;
}

function beginPoint() {
  G.server = G.attract ? ((G.attractN++ % 2) ? CPU : ME) : serverFor(G.you, G.cpu, G.target, G.first);
  rally.reset(G.server);
  resetPointState();
  G.held = G.server;
  G.phase = G.server === ME ? 'serveReady' : 'cpuServe'; G.phaseT = 0;
  you.setEmote('none'); foe.setEmote('none');
  el.stage.classList.remove('cinema');
  if (!G.attract) {
    hudScore();
    if (cam.mode !== 'play') { cam.mode = 'play'; cam.cut = true; }
    audio.music('match', clamp(0.35 + 0.5 * Math.max(G.you, G.cpu) / G.target, 0, 1));
  }
}

/** トス: 手のひらのボールを真上へ。落ちてくるところ（sC）が理想の打点 */
function doToss(by) {
  const fig = by === ME ? you : foe;
  fig.palmWorld(_v);
  ball.x = _v.x; ball.y = _v.y + BALL_R; ball.z = _v.z;
  ball.vx = -0.3 * fig.facing; ball.vy = 3.4; ball.vz = 0; ball.wx = ball.wy = ball.wz = 0; ball.rest = false;
  copyBall(ball, prevBall);
  fx.trailReset(_v.set(ball.x, ball.y, ball.z));
  G.held = 0;
  G.toss = { by, s0: G.step, sC: G.step + Math.round(0.645 / H), pos: new THREE.Vector3(ball.x + ball.vx * 0.645, ball.y + 0.15, ball.z) };
  fig.tossT = 0.001;
  G.phase = by === ME ? 'toss' : 'cpuToss'; G.phaseT = 0;
  if (G.screen === 'play') audio.toss();
  if (by === ME) {
    G.swingLockUntil = performance.now() + 270;        // トスの動きそのものを「振り」と数えない
    if (DEMO || G.attract) {
      bot.swingAt = G.toss.sC + Math.round((clamp(gauss() * 0.06, -0.08, 0.08) * G.D.tempo) / H);
      const u = rng();
      bot.inp = { power: 0.4 + rng() * 0.5, lift: u < 0.4 ? 0.8 : u < 0.7 ? 0 : -0.8, aim: clamp(gauss() * 1.2, -1, 1) };
    }
  }
}

function applyShot(s) {
  ball.vx = s.vx; ball.vy = s.vy; ball.vz = s.vz; ball.wx = s.wx; ball.wy = s.wy; ball.wz = s.wz; ball.rest = false;
  copyBall(ball, prevBall);
  G.lastKind = s.kind;
}

function serveHit(by, inp, tau) {
  const fig = by === ME ? you : foe;
  const a = Math.abs(tau);
  const q = a <= 0.06 ? 'perfect' : a <= 0.13 ? 'good' : 'ok';
  if (ball.y < 1.06) ball.y = 1.06;                  // 低すぎる打点からは台に入らないので、少し持ち上げる
  let power = clamp(inp.power, 0, 1), aim = inp.aim;
  if (q === 'ok') { power *= 0.75; aim = clamp(aim + gauss() * 0.5, -1, 1); }
  let s = makeServe(ball, by, { power, lift: inp.lift, aim }, rng);
  if (!s.ok) s = makeServe(ball, by, { power: 0.5, lift: 0, aim: aim * 0.5 }, rng);
  applyShot(s);
  rally.serve();
  G.toss = null; G.phase = 'rally'; G.phaseT = 0;
  fig.strike({ world: _v.set(ball.x, ball.y, ball.z), side: 'fh', lift: inp.lift, power, aim });
  hitFx(by, s, { power, q, tau, serve: true });
  if (by === ME) {
    const st = G.stats; st.myHits++; st[q]++;
    planForCpu(true, { speed: s.speed, top: topSpinOf(ball), kind: 'serve', rallyHits: 1 });
  } else planForMe(true);
}

function planForMe(expectOwn = false) {
  const p = planReceive(ball, ME, ZC, expectOwn);
  planMe = p; p.s0 = G.step; p.done = false;
  G.lastMissNote = '';
  if (p.valid) {
    p.sC = G.step + Math.round(p.t / H);
    p.sB = G.step + Math.round(p.tBounce / H);
    p.fh = p.x > you.pos.x - 0.22;                    // 体のかなり左に来た球だけバックハンド
    p.pos = new THREE.Vector3(p.x, p.y, p.z);
    p.hot = p.hRel >= SMASH_H;
    botPlan();
  }
  setChance(p.valid && p.hot && !G.attract);
}

function planForCpu(expectOwn, info) {
  const p = planReceive(ball, CPU, ZC, expectOwn);
  planCpu = p; p.s0 = G.step;
  cpu.x = foe.pos.x; cpu.z = foe.pos.z;
  cpuDec = cpuDecide(p, cpu, info, G.D, rng);
  if (p.valid) p.sC = G.step + Math.round(p.t / H);
  cpu.moveAt = G.step + Math.round(G.D.cpuReact / H);
}

/** デモ・タイトルの見本: 自分の側を自動で打つ（実際の入力と同じ 'swing' イベントを流す） */
function botPlan() {
  if (!(DEMO || G.attract)) return;
  const p = planMe;
  if (!p || !p.valid) { bot.swingAt = -1; return; }
  const off = clamp(gauss() * 0.1, -0.13, 0.13);              // タイミングのばらつき（標準偏差 ≒ 50 ms）
  bot.swingAt = Math.max(G.step + 2, p.sC + Math.round((off * G.D.tempo) / H));
  let power, lift;
  if (p.hot) { power = 0.8 + rng() * 0.2; lift = 0.1; }
  else {
    const u = rng();
    if (u < 0.5) { lift = 0.8; power = 0.45 + rng() * 0.45; } else if (u < 0.75) { lift = 0; power = 0.4 + rng() * 0.4; } else { lift = -0.8; power = 0.3 + rng() * 0.4; }
  }
  const away = foe.pos.x > 0 ? -1 : 1;
  bot.inp = { power, lift, aim: clamp(away * (0.3 + rng() * 0.6) + gauss() * 0.3, -1, 1) };
}

// ---- 自分の打球
function onSwing(e) {
  const now = performance.now();
  if (e.source === 'sensor') {
    lamp('swing'); if (e.lift > 0.3) lamp('drive'); else if (e.lift < -0.3) lamp('cut');
    txt(el['dock-last'], `直近: ${Math.round(e.peakDps || 0)} dps / POW ${Math.round(e.power * 100)}% / LIFT ${e.lift >= 0 ? '+' : ''}${e.lift.toFixed(2)} / AIM ${e.aim >= 0 ? '+' : ''}${e.aim.toFixed(2)}`);
  }
  if (!G.ready || G.paused) return;
  const isBot = e.source === 'demo';
  if (!isBot && (G.screen === 'title' || G.screen === 'result')) { warmupSwing(e); return; }
  if (G.screen !== 'play' && !(G.screen === 'title' && isBot)) return;
  if ((DEMO || G.attract) !== isBot) return;                       // デモ中は人の入力では打たない
  if (!isBot && now < G.swingLockUntil) return;
  const inp = { power: clamp(e.power ?? 0.6, 0, 1), lift: clamp(e.lift || 0, -1, 1), aim: clamp(e.aim || 0, -1, 1), latencyMs: e.latencyMs || 0, source: e.source, step: e.source === 'keyboard' && kb.shift };   // step = キーボードの SHIFT（踏み込み）
  if (G.phase === 'toss' && G.toss && G.toss.by === ME) {
    if (ball.y < 0.86) return;
    const tau = ((G.step - G.toss.sC) * H) / G.D.tempo - inp.latencyMs / 1000;
    if (inp.source === 'sensor' && tau < -0.25) return;          // トスの直後にラケットを後ろへ引く動き（テイクバック）では打たない
    serveHit(ME, inp, tau);
    return;
  }
  if (G.phase === 'serveReady' && G.server === ME) { if (G.phaseT > T.serveWait * 0.5) doToss(ME); return; }
  if (G.phase !== 'rally') { airSwing(inp, 0, false); return; }
  const p = planMe;
  if (!p || !p.valid || p.done || rally.lastHitter === ME || rally.over) { airSwing(inp, 0, false); return; }
  const tau = ((G.step - p.sC) * H) / G.D.tempo - inp.latencyMs / 1000;       // 実時間 [s]。− = 早い
  const W = G.D.window;
  if (tau < -W || tau > W) { airSwing(inp, tau, Math.abs(tau) < W + 0.4); return; }
  if (!rally.canHit(ME)) { pendingHit = { inp, tau }; return; }          // まだ弾んでいない: 弾んだ直後に当てる
  // センサーの遅れのぶん、ボールは先へ進んでいる。実際に振った瞬間の位置（計画の軌道の上）まで戻して当てる
  let c = null;
  if (inp.latencyMs > 0) {
    const tEff = (G.step - p.s0) * H - (inp.latencyMs / 1000) * G.D.tempo;
    if (tEff > p.tBounce + 0.005) c = planAt(p, tEff);
  }
  if ((c ? c.z : ball.z) > you.pos.z + 0.3) { airSwing(inp, tau, true); return; }     // 体の後ろまで抜けた
  if (c) { ball.x = c.x; ball.y = c.y; ball.z = c.z; }
  doHit(inp, tau);
}

function airSwing(inp, tau, judged) {
  const p = planMe;
  // センサーでは、打つ前にラケットを後ろへ引く動き（テイクバック）も「振り」として届く。
  // 早い振りは空振り（MISS）に数えず、次の振りをすぐ受け付ける。球が来る前の素振りも同じ。
  const early = inp.source === 'sensor' && tau <= 0;
  you.strike({ world: null, side: p && p.valid && !p.fh ? 'bh' : 'fh', lift: inp.lift, power: inp.power, whiff: true });
  if (G.screen === 'play') audio.swish(inp.power, 0);
  G.swingLockUntil = performance.now() + (early ? 0 : 300);
  if (judged && !G.attract) {
    G.lastMissNote = tau < 0 ? '振るのが早かった' : '振り遅れ';
    if (early) return;
    G.stats.whiff++;
    judge('MISS', 'miss', tau < 0 ? `早い ${Math.round(-tau * 1000)}ms` : `遅い ${Math.round(tau * 1000)}ms`);
  }
}

function doHit(inp, tau) {
  const p = planMe, D = G.D, a = Math.abs(tau);
  p.done = true;
  const q = a <= D.perfect ? 'perfect' : a <= D.good ? 'good' : 'ok';
  const mode = inp.source === 'sensor' ? (settings.aimMode || 'swing') : 'swing';
  // フォア／バックは打点が体のどちら側かで自動。センサーで左右どちらへ振り抜いたかがはっきり分かるときは、実際の振りに合わせる
  let fh = ball.x - you.pos.x > 0.1;
  if (inp.source === 'sensor' && mode === 'swing' && Math.abs(inp.aim) > 0.25) fh = inp.aim < 0;
  // コース: 振り抜く向き（またはキー）＋ タイミング（早い = 引っぱる / 遅い = 流す）
  const shift = clamp(tau / D.window, -1, 1) * (fh ? 1 : -1);
  let aim;
  if (mode === 'timing') aim = clamp(shift * 2.4, -1, 1);
  else if (mode === 'auto') aim = (foe.pos.x > 0 ? -1 : 1) * (0.45 + 0.4 * rng());
  else aim = clamp(inp.aim + shift * 0.35, -1, 1);
  const hRel = ball.y - TABLE.H;
  const shot = makeShot(ball, ME, { power: inp.power, lift: inp.lift, aim, q, hRel, step: inp.step, inTop: topSpinOf(ball) }, rng);
  applyShot(shot);
  rally.hit(ME);
  you.strike({ world: _v.set(ball.x, ball.y, ball.z), side: fh ? 'fh' : 'bh', lift: inp.lift, power: inp.power, aim });
  G.swingLockUntil = performance.now() + (inp.source === 'sensor' ? 450 : 220);   // センサー: 振り抜いて構えに戻る動きを、次の振りに数えない
  G.lastMine = { kind: shot.kind, q };
  const st = G.stats;
  st.myHits++; st[q]++;
  if (shot.kind === 'smash') st.smash++; else if (shot.kind === 'drive') st.drives++; else if (shot.kind === 'cut') st.cuts++;
  st.top = Math.max(st.top, shot.speed * 3.6);
  hitFx(ME, shot, { power: inp.power, q, tau, step: inp.step });
  setChance(false);
  planForCpu(false, { speed: shot.speed, top: topSpinOf(ball), kind: shot.kind, rallyHits: rally.hits });
}

// ---- CPU の打球
function cpuHitNow() {
  const d = cpuDec;
  cpuDec = null;
  if (!d || d.action === 'none' || rally.over || !rally.canHit(CPU)) return;
  const side = d.fh ? 'fh' : 'bh';
  _v.set(ball.x, ball.y, ball.z);
  if (d.action === 'miss') {
    _v.y += 0.2;
    foe.strike({ world: _v, side, lift: 0, power: 0.6, whiff: true });
    if (G.screen === 'play') audio.swish(0.5, clamp(ball.x / 1.3, -1, 1) * 0.5);
    return;
  }
  const s = cpuShot(ball, d, G.D, rng, you.pos.x);
  foe.strike({ world: _v, side, lift: s.kind === 'drive' ? 0.7 : s.kind === 'cut' ? -0.7 : 0, power: clamp(s.speed / 12, 0.3, 1), aim: 0 });
  applyShot(s);
  rally.hit(CPU);
  hitFx(CPU, s, { power: clamp(s.speed / 13, 0.2, 1) });
  planForMe(false);
}

const KIND_LABEL = { smash: 'SMASH', drive: 'DRIVE', cut: 'CUT', flat: 'FLAT', pop: 'MISHIT' };
function hitFx(side, shot, o = {}) {
  const mine = side === ME, smash = shot.kind === 'smash';
  const fig = mine ? you : foe;
  const col = (o.serve && shot.kind === 'flat') ? KIND_COLOR.serve : (KIND_COLOR[shot.kind] || KIND_COLOR.flat);
  const power = o.power ?? 0.5;
  fx.ballState.color.copy(col); fx.ballState.hot = smash;
  const p = _v.set(ball.x, ball.y, ball.z);
  const dir = _v2.set(ball.vx, ball.vy, ball.vz).normalize();
  fx.ring(p, col, 0.06, mine ? 0.42 + 0.5 * power + (smash ? 0.7 : 0) : 0.34 + (smash ? 0.3 : 0), smash ? 0.42 : 0.28);
  fx.burst(p, dir, col, Math.round((mine ? 8 : 5) + 12 * power + (smash ? 24 : 0)), 2 + 3 * power + (smash ? 3.5 : 0), smash ? 1.1 : 0.8);
  // ラケットの軌跡（構えた位置 → 打点 → 振り抜き）
  const f = fig.facing, sw = fig.swing, fh = !sw || sw.side === 'fh', lift = sw ? sw.lift : 0;
  // 選手のローカル座標（前 = +Z、右手 = −X）で決めて、向き f を掛けて世界座標へ
  const s0 = new THREE.Vector3(p.x + (fh ? -0.42 : 0.3) * f, p.y - 0.18 - 0.2 * lift, p.z - 0.42 * f);
  const s2 = new THREE.Vector3(p.x + (fh ? 0.5 : -0.42) * f, p.y + 0.3 + 0.3 * lift, p.z + 0.2 * f);
  if (p.y - TABLE.H > 0.5 && smash) { s0.y = p.y + 0.35; s2.y = p.y - 0.4; }
  fx.swoosh(s0, p, s2, col, 0.11 + 0.1 * power + (smash ? 0.08 : 0));
  const playing = G.screen === 'play';
  if (playing) audio.hit({ power: smash ? 1 : power, kind: shot.kind, pan: clamp(ball.x / 1.3, -1, 1) * (mine ? 1 : 0.6), near: mine });
  if (mine) {
    _v3.copy(p).project(camera);
    fx.post.center.set(clamp(_v3.x * 0.5 + 0.5, 0, 1), clamp(_v3.y * 0.5 + 0.5, 0, 1));
    if (G.attract) { G.freeze = 0.02; return; }
    fx.post.punch = Math.max(fx.post.punch, smash ? 1 : 0.22 + 0.42 * power + (o.q === 'perfect' ? 0.16 : 0));
    cam.shake = Math.max(cam.shake, smash ? 0.07 : 0.008 + 0.026 * power);
    cam.kick = smash ? -4.5 : -1.3 * power;
    G.freeze = smash ? 0.13 : o.q === 'ok' ? 0.022 : 0.036 + 0.04 * power + (o.q === 'perfect' ? 0.012 : 0);
    if (smash) { G.slowT = 0.32; G.slow = 0.36; flash(0.42); if (playing) audio.ooh(0.7, true); world.cheer(0.6); }
    if (smash && window.__tt._pauseSmash) { window.__tt._pauseAt = performance.now() + window.__tt._pauseSmash; window.__tt._pauseSmash = 0; }
    else if (o.q === 'perfect' && power > 0.6) world.cheer(0.25);
    if (o.step && playing) audio.step();
    const tau = o.tau || 0, off = `${tau < 0 ? '早い' : '遅い'} ${Math.round(Math.abs(tau) * 1000)}ms`;
    showSpeed(shot.speed * 3.6, o.serve ? 'SERVE' : (KIND_LABEL[shot.kind] || 'FLAT'), shot.kind);
    if (smash) judge('SMASH!', 'smash', o.q === 'perfect' ? 'PERFECT TIMING' : '');
    else if (o.q === 'perfect') judge('PERFECT', 'perfect', '');
    else if (o.q === 'good') judge('GOOD', 'good', off);
    else judge(tau < 0 ? 'EARLY' : 'LATE', 'ok', off);
    if (playing) audio.quality(o.q);
  } else if (smash) {
    G.freeze = 0.05; cam.shake = Math.max(cam.shake, 0.03);
    if (playing) audio.ooh(0.5, false);
  }
}

// ---- ボールに起きたこと
const EV = [];
function onBallEvent(e) {
  const playing = G.screen === 'play';
  const pan = clamp((e.x || 0) / 1.2, -1, 1);
  if (e.type === 'table') {
    if (playing) audio.table({ vn: e.vn, near: e.z > 0, pan });
    fx.mark(e.x, SURF - BALL_R + 0.004, e.z, fx.ballState.color, 0.2 + Math.min(0.24, e.vn * 0.05), 0.5);
    if (e.vn > 1.4) fx.burst(_v.set(e.x, SURF, e.z), _up, fx.ballState.color, 5, 1.1, 1.2);
  } else if (e.type === 'net') {
    if (playing) audio.net(e.speed, pan, e.kind === 'cord');
    world.shakeNet(e.x, 0.006 + e.speed * 0.004);
    fx.burst(_v.set(e.x, e.y, 0), _up, KIND_COLOR.flat, 6, 1.2, 1.4);
  } else if (e.type === 'floor') {
    if (playing) audio.floor(e.vn, pan);
  }
  const was = rally.over;
  rally.onEvent(e);
  if (!was && rally.over) onPoint();
}

function onPoint() {
  const w = rally.winner, why = rally.reason;
  if (planMe) planMe.done = true;
  setChance(false); pendingHit = null; bot.swingAt = -1; cpuDec = null;
  G.phase = 'point'; G.phaseT = 0;
  if (G.attract) return;                                   // タイトルの見本では点を数えない
  if (w === 0) { banner('LET', 'ネットイン — サーブをやり直し', 'mute', 1.1); return; }
  if (w === ME) G.you++; else G.cpu++;
  G.pointsPlayed++;
  const st = G.stats;
  st.longest = Math.max(st.longest, rally.hits); st.rallies.push(rally.hits);
  const clean = why === 'double' || why === 'passed';
  const smashWin = w === ME && clean && G.lastKind === 'smash';
  if (smashWin) st.smashWin++;
  if (w === ME && clean && rally.hits === 1) st.aces++;
  G.matchWinner = matchOver(G.you, G.cpu, G.target);
  let main, sub = '', cls;
  if (w === ME) {
    cls = 'cyan'; main = 'POINT!';
    if (why === 'net') sub = '相手のネット';
    else if (why === 'out' || why === 'own') sub = '相手のアウト';
    else if (why === 'fault') sub = '相手のサーブミス';
    else if (smashWin) { main = 'SMASH!!'; sub = 'スマッシュが決まった'; cls = 'gold'; }
    else if (rally.hits === 1) { main = 'ACE!'; sub = 'サービスエース'; cls = 'gold'; }
    else if (rally.hits >= 8) sub = `${rally.hits} 本のラリーを制した`;
  } else {
    cls = 'red';
    if (why === 'net') { main = 'NET'; sub = 'ネットにかかった'; }
    else if (why === 'out') { main = 'OUT'; sub = '台をこえた'; }
    else if (why === 'own') { main = 'OUT'; sub = '自分のコートに落ちた'; }
    else if (why === 'fault') { main = 'FAULT'; sub = 'サーブミス'; }
    else { main = 'MISS'; sub = G.lastMissNote || '返せなかった'; }
  }
  banner(main, sub, cls, T.point * 0.82);
  hudScore(w);
  audio.point(w === ME); audio.cheer(w === ME ? (smashWin ? 0.95 : 0.7) : 0.3);
  world.cheer(w === ME ? 0.95 : 0.4);
  (w === ME ? you : foe).setEmote('win'); (w === ME ? foe : you).setEmote('lose');
  if (clean && !FAST) { G.slowT = 0.5; G.slow = 0.4; }
  if (w === ME) flash(0.16);
}

function endMatch() {
  G.phase = 'over'; G.phaseT = 0;
  const win = G.matchWinner === ME;
  banner('GAME SET', win ? 'YOU WIN' : 'YOU LOSE', win ? 'gold' : 'mute', T.over * 0.85);
  audio.fanfare(win); audio.cheer(win ? 1 : 0.45); world.cheer(1);
  if (win) fx.confetti(you.pos.x, you.pos.z - 0.4);
  (win ? you : foe).setEmote('win'); (win ? foe : you).setEmote('lose');
  cam.mode = 'hero'; cam.who = G.matchWinner; cam.cut = true; cam.t = 0;
  el.stage.classList.add('cinema');
}

function showResult() {
  const st = G.stats, win = G.matchWinner === ME, D = G.D, tg = G.target;
  const hits = Math.max(1, st.myHits);
  const parts = [
    ['POINTS', `${G.you} 点をとった`, Math.round(5000 * Math.min(1, G.you / tg))],
    ['WIN BONUS', win ? `勝利 × ${D.bonus.toFixed(1)}（${D.label}）` : '—', win ? Math.round(3000 * D.bonus) : 0],
    ['MARGIN', win ? `${G.you - G.cpu} 点差` : '—', win ? Math.round(2500 * Math.min(1, (G.you - G.cpu) / tg)) : 0],
    ['TIMING', `PERFECT ${st.perfect} / GOOD ${st.good} / ${st.myHits} 打`, Math.round((2500 * st.perfect) / hits + (1000 * st.good) / hits)],
    ['SMASH', `決定打 ${st.smashWin} 本（${st.smash} 本）`, Math.min(4, st.smashWin) * 350],
    ['RALLY', `最長 ${st.longest} 本`, Math.min(20, st.longest) * 100],
    ['SPEED', `最速 ${Math.round(st.top)} km/h`, Math.round(Math.min(110, st.top) * 12)],
  ];
  const score = parts.reduce((s, p) => s + p[2], 0);
  const grade = gradeFor(score, win);
  G.result = { score, grade, win };
  txt(el['result-tag'], `GAME SET · FIRST TO ${tg} · ${D.label}`);
  txt(el['result-verdict'], win ? 'YOU WIN' : 'YOU LOSE');
  el['result-verdict'].classList.toggle('win', win);
  txt(el['result-line'], `${G.you} - ${G.cpu}`);
  txt(el['result-score'], String(score));
  txt(el['result-grade'], grade);
  el['result-grade'].className = 'g' + grade;
  const tile = (label, value, unit = '') => `<div><span>${label}</span><b>${value}</b>${unit ? `<small>${unit}</small>` : ''}</div>`;
  el['result-stats'].innerHTML = tile('最長ラリー LONGEST RALLY', st.longest, '本') + tile('スマッシュ SMASH', st.smash, '本')
    + tile('最速 TOP SPEED', Math.round(st.top), 'km/h') + tile('PERFECT', st.perfect, `/ ${st.myHits} 打`);
  el['result-list'].innerHTML = parts.map((p) => `<div><span class="rl-k">${p[0]}</span><span class="rl-t">${p[1]}</span><span class="rl-p">+${p[2]}</span></div>`).join('');
  const isBest = !DEMO && score > best.score;
  if (!DEMO) {
    best.score = Math.max(best.score, score); best.rally = Math.max(best.rally, st.longest); best.speed = Math.max(best.speed, Math.round(st.top));
    save(SAVE_KEY, best);
  }
  el['result-badge'].classList.toggle('on', isBest);
  setScreen('result'); armRestart();
  audio.music('result'); audio.setBed(0.3);
  cam.cut = !(cam.mode === 'hero' && cam.who === G.matchWinner);      // 同じ選手の得点カメラからは、切らずに滑らかに移る
  cam.mode = 'result'; cam.who = G.matchWinner; cam.t = 0;
  if (Notes) {
    try {
      Notes.result({ score, grade, summary: `${win ? 'WIN' : 'LOSE'} ${G.you}-${G.cpu} / ${D.label} / 最長ラリー ${st.longest} / スマッシュ ${st.smash} / 最速 ${Math.round(st.top)} km/h / PERFECT ${st.perfect}/${st.myHits}` });
    } catch (e) { console.warn('[TABLETENNIS] 改善メモに結果を渡せませんでした', e); }
  }
}

function warmupSwing(e) {
  audio.unlock();
  audio.swish(e.power, 0);
  you.strike({ world: null, side: 'fh', lift: e.lift, power: e.power, whiff: true });
  if (G.screen === 'title') {
    el.stage.classList.add('warmup');
    const kind = e.lift > 0.3 ? 'drive' : e.lift < -0.3 ? 'cut' : 'flat';
    showSpeed((5 + 6 * e.power) * 3.6, KIND_LABEL[kind], kind);
    judge(e.power > 0.7 ? 'NICE SWING' : 'SWING', e.power > 0.7 ? 'perfect' : 'good', `POWER ${Math.round(e.power * 100)}%`);
  }
  // 強く 3 回振るとスタート（リザルトでは「もう一度」）。改善メモを書いている間は数えない
  const peak = e.peakT ?? e.t;
  if (restartTimer != null || peak < G.armAt || !sensorLive() || e.power <= RESTART.minPower || (Notes && Notes.isOpen())) return;
  G.warm = G.warm.filter((t) => peak - t < RESTART.windowMs);
  G.warm.push(peak);
  if (G.warm.length >= RESTART.count) {
    restartTimer = setTimeout(() => {
      clearWarmup();
      if (sensorLive() && !(Notes && Notes.isOpen()) && (G.screen === 'title' || G.screen === 'result')) startMatch();
    }, SM.RESTART_HOLD_MS);
  }
}

function onFlick(e) {
  if (!G.ready || G.paused) return;
  const isBot = e.source === 'demo';
  if ((DEMO || G.attract) !== isBot) return;
  if (G.screen !== 'play' && !(G.screen === 'title' && isBot)) return;
  if (G.phase === 'serveReady' && G.server === ME && G.phaseT > T.serveWait * 0.5) doToss(ME);
}

// ------------------------------------------------------------------------------------------
// 1 ステップ（1/240 秒）
function simStep() {
  G.step++;
  copyBall(ball, prevBall);
  if (!G.held && !ball.rest) {
    stepBall(ball, H, EV);
    if (EV.length) { for (const e of EV) onBallEvent(e); EV.length = 0; }
  }
  // トスしたボールを打たなかった: 手に戻してやり直し（フォールトにしない）
  if (G.phase === 'toss' && G.toss && ball.y < 0.84 && ball.vy < 0) {
    G.held = ME; G.toss = null; G.phase = 'serveReady'; G.phaseT = T.serveWait * 0.5; bot.swingAt = -1; you.tossT = 0;
    if (!G.attract) G.tossRetry = true;
  }
  // CPU のサーブと返球は、計画した時刻ちょうどに打つ
  if (G.toss && G.toss.by === CPU && G.step >= G.toss.sC) {
    const u = rng(), hard = G.diff === 'hard' ? 0.15 : G.diff === 'easy' ? -0.15 : 0;
    serveHit(CPU, { power: clamp(0.3 + rng() * 0.5 + hard, 0.1, 1), lift: u < 0.35 ? 0.8 : u < 0.7 ? 0 : -0.8, aim: clamp(gauss() * 1.3, -1, 1) }, 0);
  }
  if (cpuDec && planCpu && planCpu.valid && G.step >= planCpu.sC) cpuHitNow();
  // 弾む前に振った: 弾んだ直後に当てる
  if (pendingHit && rally.canHit(ME)) { const h = pendingHit; pendingHit = null; doHit(h.inp, h.tau); }
  if (pendingHit && rally.over) pendingHit = null;
  // 画面確認用: キーボードと同じ経路（source: 'keyboard'）で、理想の時刻から少しずらして振る
  if (window.__tt._auto && G.screen === 'play' && !DEMO) {
    const A = window.__tt._auto;
    if (G.phase === 'serveReady' && G.phaseT > 0.8 && !A.flicked) { A.flicked = true; SM.emit('flick', { source: A.sensor ? 'sensor' : 'keyboard' }); }
    if (G.phase !== 'serveReady') A.flicked = false;
    const lat = A.sensor ? 60 : 0, latSteps = Math.round((lat / 1000) * G.D.tempo / H);
    const src = A.sensor ? 'sensor' : 'keyboard';
    const due = (G.phase === 'toss' && G.toss ? G.toss.sC : (planMe && planMe.valid && !planMe.done && rally.lastHitter === CPU ? planMe.sC + (planMe._off ??= Math.round((A.offsetMs || 0) * 0.24 + gauss() * (A.sigmaMs || 0) * 0.48)) : -1e9)) + latSteps;
    if (due >= 0 && G.step >= due && performance.now() >= G.swingLockUntil) {
      const hot = planMe && planMe.valid && planMe.hot;
      SM.emit('swing', { source: src, power: hot ? 0.95 : (A.power ?? 0.6), lift: hot ? 0 : (A.lift ?? [0.9, 0, -0.9][Math.floor(rng() * 3)]), aim: A.aim ?? (rng() * 2 - 1), latencyMs: lat, peakDps: 900 });
    }
  }
  // デモ・見本の自動スイング
  if (bot.swingAt >= 0 && G.step >= bot.swingAt) {
    const i = bot.inp; bot.swingAt = -1;
    SM.emit('swing', { source: 'demo', power: i.power, lift: i.lift, aim: i.aim, latencyMs: 0 });
  }
}

/** 進行のタイマー（実時間） */
function flowUpdate(dt) {
  if (G.screen === 'countdown') { countdownUpdate(); return; }
  if (G.screen === 'title') {
    if (DEMO && G.screenT > T.titleAuto) { startMatch(); return; }
  } else if (G.screen !== 'play') return;
  const auto = DEMO || G.attract;
  switch (G.phase) {
    case 'serveReady':
      if (auto && G.phaseT > T.serveWait + 0.35) SM.emit('flick', { source: 'demo' });
      break;
    case 'cpuServe':
      if (G.phaseT > T.cpuServe) doToss(CPU);
      break;
    case 'point':
      if (G.attract || rally.winner === 0) { if (G.phaseT > 1.25) beginPoint(); break; }
      if (!FAST && G.phaseT > 0.6 && cam.mode === 'play') { cam.mode = 'hero'; cam.who = rally.winner; cam.cut = true; cam.t = 0; el.stage.classList.add('cinema'); }
      if (G.phaseT > T.point) { if (G.matchWinner) endMatch(); else beginPoint(); }
      break;
    case 'over':
      if (G.phaseT > T.over) showResult();
      break;
    default:
  }
  // 案内
  if (G.attract || DEMO) { prompt(DEMO && G.screen === 'play' ? 'DEMO — 自動プレイ中' : ''); return; }
  const sensor = inputMode() === 'sensor';
  if (G.phase === 'serveReady') {
    prompt(sensor ? (G.tossRetry ? 'もう一度: 小さく振り上げて <b>トス</b> → 落ちてくる球を <b>振る</b>' : '小さく振り上げて <b>トス</b> → 落ちてくる球を <b>振る</b>')
      : '<kbd>SPACE</kbd> で <b>トス</b> → 落ちてきたら もう一度 <kbd>SPACE</kbd>');
  } else if (G.phase === 'toss') prompt(sensor ? '落ちてきたら <b>振る！</b>' : '落ちてきたら <kbd>SPACE</kbd>！');
  else if (G.phase === 'cpuServe' || G.phase === 'cpuToss') prompt('相手のサーブ — <b>輪が閉じる瞬間</b>に打ち返す');
  else if (G.phase === 'rally' && G.pointsPlayed < 3) {
    prompt(sensor ? '輪が閉じる瞬間に <b>振る</b>（下から上＝ドライブ / 上から下＝カット）' : '<kbd>SPACE</kbd> 長押し → 輪が閉じる瞬間に <b>離す</b>（<kbd>F</kbd> ですぐ振る）');
  } else prompt('');
}

// ------------------------------------------------------------------------------------------
// 選手の動き（移動は自動。プレイヤーは「いつ・どう振るか」だけ）
const _mt = { x: 0, z: 0 };
function stepToward(fig, tx, tz, maxD) {
  const dx = tx - fig.pos.x, dz = tz - fig.pos.z, d = Math.hypot(dx, dz);
  if (d <= maxD || d < 1e-5) { _mt.x = tx; _mt.z = tz; } else { _mt.x = fig.pos.x + (dx / d) * maxD; _mt.z = fig.pos.z + (dz / d) * maxD; }
  return _mt;
}
function tossAnim(fig, sdt) {
  if (fig.tossT > 0) { fig.tossT = Math.min(1, fig.tossT + sdt / 0.55); fig.toss = fig.tossT; if (fig.tossT >= 1) { fig.tossT = 0; fig.toss = 0; } } else fig.toss = 0;
}
/** 得点・リザルトのカメラに映っている勝者は、カメラのほうへ体と顔を向けて喜ぶ */
function faceCamera(fig, who) {
  const on = (cam.mode === 'hero' || cam.mode === 'result') && cam.who === who && fig.emote === 'win' && cam.side;
  fig.emoteTurn = on ? cam.side * fig.facing : 0;
  if (on) fig.look.copy(camera.position);
}
function updateFigures(sdt) {
  const k = (r) => 1 - Math.exp(-sdt * r);
  // ---- 自分
  {
    const p = planMe;
    let tx = -0.12, tz = HOME_Z, spd = 2.3, prep = 0;
    const myTurn = p && p.valid && !p.done && rally.lastHitter === CPU && !rally.over;
    if (you.emote !== 'none') { tx = you.pos.x; tz = you.pos.z; }
    else if (myTurn) {
      tx = clamp(p.x + (p.fh ? -0.44 : 0.13), -1.75, 1.75); tz = Math.max(1.66, p.z + 0.42);
      const tLeft = (p.sC - G.step) * H;
      const dist = Math.hypot(tx - you.pos.x, tz - you.pos.z);
      spd = clamp((dist / Math.max(0.05, tLeft - 0.08)) * 1.2, 1.6, 9);
      if (tLeft < 0.42) prep = 1;
      you.prepSide = p.fh ? 'fh' : 'bh';
    } else if (G.held === ME || (G.toss && G.toss.by === ME)) { tx = 0.28; tz = HOME_Z - 0.1; spd = 2.6; }
    if (pendingHit || (kb.charge && !DEMO && !G.attract && G.screen === 'play')) prep = 1;
    const m = stepToward(you, tx, tz, spd * sdt);
    you.prep += (prep - you.prep) * k(13);
    const auto = DEMO || G.attract;
    you.prepLift += (((auto && bot.inp && myTurn) ? bot.inp.lift : (kb.up ? 0.8 : 0) - (kb.down ? 0.8 : 0)) - you.prepLift) * k(10);
    you.serve += ((G.held === ME ? 1 : 0) - you.serve) * k(9);
    tossAnim(you, sdt);
    you.ready = 1;
    you.look.set(drawBall.x, drawBall.y, drawBall.z);
    faceCamera(you, ME);
    const w = detector.st.wig, live = sensorLive() && !auto;
    you.wig[0] = live ? w[0] : 0; you.wig[1] = live ? w[1] : 0; you.wig[2] = live ? w[2] : 0;
    you.update(sdt, m);
  }
  // ---- CPU
  {
    const p = planCpu, d = cpuDec;
    let tx = foe.pos.x * 0.35, tz = -HOME_Z, spd = 2.4, prep = 0;
    const turn = d && p && p.valid && d.action !== 'none' && rally.lastHitter === ME && !rally.over;
    if (foe.emote !== 'none') { tx = foe.pos.x; tz = foe.pos.z; }
    else if (turn) {
      if (G.step >= cpu.moveAt) {
        tx = clamp(d.standX, -1.75, 1.75); tz = Math.min(-1.66, p.z - 0.42);
        const tLeft = (p.sC - G.step) * H;
        const dist = Math.hypot(tx - foe.pos.x, tz - foe.pos.z);
        spd = d.stretch > 1.12 ? G.D.cpuSpeed : clamp((dist / Math.max(0.05, tLeft - 0.06)) * 1.2, 1.6, 9);
        if (tLeft < 0.4) prep = 1;
        foe.prepSide = d.fh ? 'fh' : 'bh';
      } else { tx = foe.pos.x; tz = foe.pos.z; }
    } else if (G.held === CPU || (G.toss && G.toss.by === CPU)) { tx = -0.28; tz = -(HOME_Z - 0.1); spd = 2.6; }
    const m = stepToward(foe, tx, tz, spd * sdt);
    foe.prep += (prep - foe.prep) * k(13);
    foe.serve += ((G.held === CPU ? 1 : 0) - foe.serve) * k(9);
    tossAnim(foe, sdt);
    foe.ready = 1;
    foe.look.set(drawBall.x, drawBall.y, drawBall.z);
    faceCamera(foe, CPU);
    foe.update(sdt, m);
    cpu.x = foe.pos.x; cpu.z = foe.pos.z;
  }
}

// ------------------------------------------------------------------------------------------
// カメラ
const camT = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 39, k: 5 };
function cameraUpdate(dt) {
  cam.t += dt;
  const aspect = camera.aspect, wide = aspect < 1.6 ? Math.pow(1.6 / aspect, 0.85) : 1;
  if (cam.mode === 'title') {
    // 台のまわりをゆっくり回る。タイトルの文字が左にあるので、台は画面の右へ寄せる
    const a = 0.66 + Math.sin(cam.t * 0.1) * 0.3, r = 5.5;
    camT.pos.set(Math.sin(a) * r, 2.0 + Math.sin(cam.t * 0.07) * 0.15, Math.cos(a) * r);
    camT.look.set(-Math.cos(a) * 1.5, 0.82, Math.sin(a) * 1.5);
    camT.fov = 37 * wide; camT.k = 2;
  } else if (cam.mode === 'result' || cam.mode === 'hero') {
    // 得点・リザルト: 得点した選手を、コートの脇の通路から斜め前に見る（足もとの ORPHE のシューズまで入れる）。
    // カメラは必ず囲いの内側（|x| ≤ 2.8）。台の角が選手の足もとを隠さないよう台の端より選手の側に置き、
    // 右の通路の審判台（x ≒ 2.3, |z| < 0.45）にも重ならない。
    const f = cam.who === ME ? you : foe, s = cam.who;
    if (cam.cut || !cam.side) cam.side = f.pos.x > 0.2 ? -1 : 1;        // 選手から遠いほうの通路（切り替えの瞬間に決める）
    const side = cam.side, res = cam.mode === 'result';
    const cx = side * clamp(Math.abs(f.pos.x + side * 2.8), 1.95, 2.8);
    const drift = res ? 0.3 * Math.sin(cam.t * 0.13) : 0;
    const cz = s * Math.max(Math.abs(f.pos.z) - (res ? 0.75 : 0.85) + drift, 1.3);
    camT.pos.set(cx, res ? 1.12 + 0.06 * Math.sin(cam.t * 0.09) : 0.95, cz);
    // 選手は画面の右へ寄せる（視線を選手の左へずらす）。リザルトは左のカード、得点時は中央の「POINT!」の文字と重ならない
    _v.set(f.pos.x - cx, 0, f.pos.z - cz).normalize();
    if (res) {
      camT.look.set(f.pos.x + _v.z * 1.0, 1.06, f.pos.z - _v.x * 1.0);
      camT.fov = 44 * wide; camT.k = 2;
    } else {
      camT.look.set(f.pos.x + _v.z * 0.8, 1.0, f.pos.z - _v.x * 0.8);
      camT.fov = (48 - Math.min(2.5, cam.t * 0.9)) * wide; camT.k = 3;   // ゆっくり寄る（上下の帯のぶん広めに）
    }
  } else {
    // プレイ中: 自分の後ろ・少し高め。台の全体と相手が見える
    const px = you.pos.x;
    const serveMe = G.held === ME || G.phase === 'toss';
    // 右利きの打点（体の右）が画面の中央に来るように、カメラは少し右・高め
    camT.pos.set(px * 0.45 + 0.42, 3.08 - (serveMe ? 0.1 : 0), 4.92 - (serveMe ? 0.12 : 0));
    camT.look.set(px * 0.22 + 0.1 + drawBall.x * 0.08, 0.8, -0.35);
    camT.fov = 40 * wide; camT.k = 5;
  }
  if (cam.cut) { cam.pos.copy(camT.pos); cam.look.copy(camT.look); cam.fov = camT.fov; cam.cut = false; }
  else {
    const kk = 1 - Math.exp(-dt * camT.k);
    cam.pos.lerp(camT.pos, kk); cam.look.lerp(camT.look, kk); cam.fov += (camT.fov - cam.fov) * kk;
  }
  cam.shake *= Math.exp(-dt * 9); cam.kick *= Math.exp(-dt * 7);
  const t = performance.now() * 0.001, sh = cam.shake;
  camera.position.set(cam.pos.x + Math.sin(t * 71) * sh, cam.pos.y + Math.sin(t * 93 + 1.3) * sh, cam.pos.z + Math.sin(t * 57 + 2.1) * sh * 0.6);
  camera.fov = cam.fov + cam.kick;
  camera.updateProjectionMatrix();
  camera.lookAt(cam.look);
  camera.updateMatrixWorld();
  // 自分の体がボールを隠すときは、体を網点で透かす
  let fadeT = 1;
  if (cam.mode === 'play' && !G.held) {
    _v.set(drawBall.x, drawBall.y, drawBall.z).project(camera);
    _v2.set(you.pos.x, 1.2, you.pos.z).project(camera);
    _v3.set(you.pos.x + 0.4, 1.8, you.pos.z).project(camera);
    if (drawBall.z < you.pos.z - 0.1 && Math.abs(_v.x - _v2.x) < Math.abs(_v3.x - _v2.x) * 0.62 && _v.y < _v3.y + 0.02) fadeT = 0.5;
  }
  you.fade += (fadeT - you.fade) * (1 - Math.exp(-dt * 14));
}

// ------------------------------------------------------------------------------------------
// 1 フレーム
let lastNow = 0, pixelRatio = 1;
const perf = { acc: 0, n: 0, raw: 0 };
function update(dt) {
  G.screenT += dt; G.phaseT += dt;
  let ts = 1;
  if (G.freeze > 0) { G.freeze -= dt; ts = 0; }                    // ヒットストップ
  else if (G.slowT > 0) { G.slowT -= dt; ts = G.slow; }            // スマッシュ・決定打のスロー
  const sdt = dt * ts * G.D.tempo;
  if (ts > 0) {
    G.acc += sdt;
    let guard = 0;
    while (G.acc >= H && guard++ < 400) {
      G.acc -= H;
      simStep();
      if (G.freeze > 0) { G.acc = 0; break; }
    }
  }
  flowUpdate(dt);
  // 表示用のボール（ステップの間を補間）
  if (G.held) {
    (G.held === ME ? you : foe).palmWorld(_v);
    ball.x = _v.x; ball.y = _v.y + BALL_R; ball.z = _v.z; ball.vx = ball.vy = ball.vz = 0;
    copyBall(ball, prevBall); copyBall(ball, drawBall);
    fx.trailReset(_v.set(ball.x, ball.y, ball.z));
  } else {
    const u = clamp(G.acc / H, 0, 1);
    copyBall(ball, drawBall);
    drawBall.x = lerp(prevBall.x, ball.x, u); drawBall.y = lerp(prevBall.y, ball.y, u); drawBall.z = lerp(prevBall.z, ball.z, u);
  }
  updateFigures(sdt);
  cameraUpdate(dt);
  // タイミングの輪
  const p = planMe;
  const showGuide = settings.guide !== false && !G.attract && G.screen === 'play' && p && p.valid && !p.done && rally.lastHitter === CPU && !rally.over;
  if (showGuide) {
    const left = ((p.sC - G.step) * H - G.acc) / G.D.tempo;         // 残り時間（実時間）
    const a = Math.abs(left);
    const q = a <= G.D.perfect ? 'perfect' : left < -G.D.good ? 'late' : a <= G.D.good ? 'good' : 'far';
    const alpha = left < -G.D.window ? 0 : clamp(1.4 - left / 1.1, 0.25, 1);
    fx.setGuide(p.pos, clamp(left / GUIDE_T, 0, 1), q, p.hot, G.step < p.sB ? p.bounce : null, alpha);
  } else if (settings.guide !== false && G.phase === 'toss' && G.toss && G.toss.by === ME && G.screen === 'play' && !G.attract) {
    // サーブ: トスしたボールが落ちてくる位置に輪を出す
    const tt = G.toss, left = ((tt.sC - G.step) * H - G.acc) / G.D.tempo, a = Math.abs(left);
    fx.setGuide(tt.pos, clamp(left / 0.62, 0, 1), a <= 0.06 ? 'perfect' : left < -0.13 ? 'late' : 'good', false, null, 1);
  } else fx.setGuide(null);
  if (cam.mode === 'hero' || cam.mode === 'result' || G.phase === 'toss' || G.phase === 'cpuToss') fx.trailReset(_v.set(drawBall.x, drawBall.y, drawBall.z));
  // 画面確認用: 打点の少し前で止める
  const dbg = window.__tt;
  if (dbg._pauseLeft && showGuide && ((p.sC - G.step) * H) / G.D.tempo <= dbg._pauseLeft && (!dbg._pauseHot || p.hot)) { dbg._pauseLeft = 0; G.paused = true; }
  if (dbg._pauseAt && performance.now() >= dbg._pauseAt) { dbg._pauseAt = 0; G.paused = true; }
  fx.post.slow += (((G.slowT > 0 && G.freeze <= 0) ? 0.55 : 0) - fx.post.slow) * (1 - Math.exp(-dt * 10));
  fx.syncBall(drawBall, G.screen !== 'result', sdt);
  fx.update(sdt, dt);
  world.update(dt);
  hudUpdate(dt);
}

function frame(now) {
  requestAnimationFrame(frame);
  const raw = (now - lastNow) / 1000;
  lastNow = now;
  const dt = clamp(raw, 0, DEMO || AUTO ? 0.25 : 0.1);
  if (!detector.st.hooked && SM.feet[0].connected) detector.hook();
  detector.poll(now);
  if (!G.paused && !Notes?.isOpen()) update(dt);  // 手動ポーズを保ち、メモ中の時間は進めない
  fx.render();
  // 重いときは解像度を下げる
  if (!AUTO && !DEBUG_PR) {
    perf.acc += raw; perf.n++;
    if (perf.n >= 90) {
      const avg = perf.acc / perf.n; perf.acc = 0; perf.n = 0;
      if (avg > 1 / 42 && pixelRatio > 1) { pixelRatio = Math.max(1, pixelRatio - 0.25); resize(); }
    }
  }
}

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  camera.aspect = w / Math.max(1, h);
  camera.updateProjectionMatrix();
  fx.setSize(w, h, pixelRatio);
  world.setSize(h * pixelRatio, camera.fov);
}

// ------------------------------------------------------------------------------------------
// 入力（キーボード・ボタン・接続パネル）
const chargePower = (now) => clamp(0.3 + ((now - kb.charge) / 420) * 0.7, 0.3, 1);
function keySwing(power) {
  const aim = ((kb.right ? 1 : 0) - (kb.left ? 1 : 0)) * 0.85, lift = ((kb.up ? 1 : 0) - (kb.down ? 1 : 0)) * 0.9;
  SM.emit('swing', { source: 'keyboard', power, lift, aim, latencyMs: 0 });
}
function togglePause(force) {
  if (G.screen !== 'play' || G.attract) return;
  G.paused = force === undefined ? !G.paused : force;
  el['pause-layer'].style.display = G.paused ? '' : 'none';
  kb.charge = 0;
}
function bindInput() {
  SM.on('swing', onSwing);
  SM.on('flick', onFlick);

  window.addEventListener('keydown', (e) => {
    if (Notes && Notes.isOpen()) return;                 // メモ欄に字を打ってもゲームは反応しない
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const c = e.code;
    if (c === 'ArrowLeft' || c === 'KeyA') { kb.left = true; e.preventDefault(); }
    else if (c === 'ArrowRight' || c === 'KeyD') { kb.right = true; e.preventDefault(); }
    else if (c === 'ArrowUp' || c === 'KeyW') { kb.up = true; e.preventDefault(); }
    else if (c === 'ArrowDown' || c === 'KeyS') { kb.down = true; e.preventDefault(); }
    else if (c === 'ShiftLeft' || c === 'ShiftRight') kb.shift = true;
    else if (c === 'Space' || c === 'KeyF') {
      e.preventDefault();
      if (e.repeat) return;
      audio.unlock();
      if (G.screen === 'title' || G.screen === 'result') { if (c === 'Space') startMatch(); return; }
      if (G.screen !== 'play' || G.paused || DEMO) return;
      if (G.phase === 'serveReady' && G.server === ME) SM.emit('flick', { source: 'keyboard' });
      else if (G.phase === 'toss') keySwing(kb.shift ? 0.85 : 0.6);
      else if (c === 'KeyF') keySwing(kb.shift ? 0.9 : 0.62);
      else kb.charge = performance.now();
    } else if (c === 'Enter') {
      if (G.screen === 'title' || G.screen === 'result') { e.preventDefault(); startMatch(); }
    } else if (c === 'KeyP') togglePause();
    else if (c === 'Escape') { if (G.screen !== 'title') toTitle(); }
    else if (G.screen === 'title' && (c === 'Digit1' || c === 'Digit2' || c === 'Digit3')) { G.diff = ['easy', 'normal', 'hard'][Number(c.slice(5)) - 1]; applyOptions(); setFoe(); audio.click(); }
  });
  window.addEventListener('keyup', (e) => {
    const c = e.code;
    if (c === 'ArrowLeft' || c === 'KeyA') kb.left = false;
    else if (c === 'ArrowRight' || c === 'KeyD') kb.right = false;
    else if (c === 'ArrowUp' || c === 'KeyW') kb.up = false;
    else if (c === 'ArrowDown' || c === 'KeyS') kb.down = false;
    else if (c === 'ShiftLeft' || c === 'ShiftRight') kb.shift = false;
    else if (c === 'Space') {
      if (kb.charge) { const p = chargePower(performance.now()); kb.charge = 0; if (G.screen === 'play' && !G.paused && !Notes?.isOpen()) keySwing(p); }
    }
  });
  window.addEventListener('blur', () => { kb.left = kb.right = kb.up = kb.down = kb.shift = false; kb.charge = 0; });
  document.addEventListener('visibilitychange', () => { if (document.hidden && G.screen === 'play' && !DEMO) togglePause(true); });

  el['start-btn'].addEventListener('click', () => startMatch());
  el['retry-btn'].addEventListener('click', () => startMatch());
  el['title-btn'].addEventListener('click', () => { audio.click(); toTitle(); });
  for (const b of document.querySelectorAll('#diff-row .opt-btn')) b.addEventListener('click', () => { G.diff = b.dataset.diff; applyOptions(); setFoe(); audio.unlock(); audio.click(); });
  for (const b of document.querySelectorAll('#len-row .opt-btn')) b.addEventListener('click', () => { G.target = Number(b.dataset.target); applyOptions(); audio.unlock(); audio.click(); });
  el['btn-sound'].addEventListener('click', () => { settings.sound = !settings.sound; audio.unlock(); applySettings(); });
  el['btn-fullscreen'].addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen(); else if (el.stage.requestFullscreen) el.stage.requestFullscreen().catch(() => {});
  });
  // 感度・向きの調整
  for (const k of ['swingDps', 'maxDps', 'latencyMs']) {
    const s = $('s-' + k);
    if (s) s.addEventListener('input', () => { settings[k] = Number(s.value); applySettings(); });
  }
  $('c-flipAim').addEventListener('change', (e) => { settings.flipAim = e.target.checked; applySettings(); });
  $('c-flipLift').addEventListener('change', (e) => { settings.flipLift = e.target.checked; applySettings(); });
  $('c-guide').addEventListener('change', (e) => { settings.guide = e.target.checked; applySettings(); });
  $('s-aimMode').addEventListener('change', (e) => { settings.aimMode = e.target.value; applySettings(); });
  // 最初の操作で音を出せるようにする
  const unlock = () => { audio.unlock(); if (G.screen === 'title') audio.music('title'); };
  window.addEventListener('pointerdown', unlock, { once: true });
}

// ------------------------------------------------------------------------------------------
// ORPHE のロゴ（タイトルの上・HUD の隅・リザルトの下）と、カウントダウンのループのマーク
function initBrandUi() {
  if (!BRAND) return;
  try {
    for (const img of document.querySelectorAll('img[data-orphe-logo]')) {
      const url = BRAND.logoDataURL({ part: img.dataset.orpheLogo || 'full', color: '#ffffff' });
      if (url) { img.src = url; img.hidden = false; }
    }
    const mark = BRAND.logoDataURL({ part: 'mark', color: '#ffffff' });
    if (mark && el['count-loop']) el['count-loop'].style.backgroundImage = `url("${mark}")`;
  } catch (e) { console.warn('[TABLETENNIS] ロゴを描けませんでした', e); }
}

// ------------------------------------------------------------------------------------------
// 起動
async function init() {
  // 看板・ビジョンは canvas に文字を描くので、先にフォントを読み込む
  try { await Promise.race([document.fonts.load('100px "Bebas Neue"'), new Promise((r) => setTimeout(r, 1800))]); } catch (e) { /* フォントなしでも続ける */ }
  world = createWorld({ scene, low: LOW });
  fx = createFx({ renderer, scene, camera, low: LOW, aa: AA });
  audio = createAudio();
  detector = createSwingDetector(SM, {});
  you = new Figure({ facing: -1, kit: KITS.you, low: LOW, fadeable: true });
  foes = KITS.cpu.map((kit) => new Figure({ facing: 1, kit, low: LOW }));
  scene.add(you.group);
  for (const f of foes) scene.add(f.group);
  foe = foes[1];
  you.pos.set(-0.12, 0, HOME_Z); foe.pos.set(0, 0, -HOME_Z);
  for (const f of foes) f.pos.copy(foe.pos);
  initBrandUi();
  applySettings();
  // CORE は 1 台（ラケットを持つ手）。接続欄もスロット 01 だけ作る
  try { SM.connect({ placeholders: ['#toolkit_placeholder1'], notify: 'SENSOR_VALUES', titles: ['01'], messageElement: $('ble-support-message') }); }
  catch (e) { console.warn('[TABLETENNIS] CoreToolkit の初期化に失敗（キーボードで遊べます）', e); }
  detector.hook();
  bindInput();
  // 改善メモ（左上 = ホーム、右上 = CORE パネル、左下 = クレジットなので、右下に置く）
  if (Notes) { try { Notes.init({ game: 'TABLETENNIS', title: 'SUPER VIRTUAL TABLE TENNIS', corner: 'bottom-right', onToggle: toggleNotes }); } catch (e) { console.warn('[TABLETENNIS] 改善メモを初期化できませんでした', e); } }
  if (DEMO) el.stage.classList.add('demo-clean');
  pixelRatio = DEBUG_PR || Math.min(window.devicePixelRatio || 1, LOW ? 1 : 1.5);
  window.addEventListener('resize', resize);
  resize();
  G.ready = true;
  toTitle();
  requestAnimationFrame((now) => { lastNow = now; frame(now); });
}

// 画面確認・デバッグ用
window.__tt = {
  G, rally, ball,
  state: () => ({ screen: G.screen, phase: G.phase, you: G.you, cpu: G.cpu, hits: rally.hits, step: G.step, stats: G.stats, result: G.result, plan: planMe && planMe.valid ? { left: ((planMe.sC - G.step) * H).toFixed(3), hRel: planMe.hRel.toFixed(2) } : null }),
  swing: (power = 0.6, lift = 0, aim = 0) => SM.emit('swing', { source: 'keyboard', power, lift, aim, latencyMs: 0 }),
  flick: () => SM.emit('flick', { source: 'keyboard' }),
  /** 理想のタイミングで自動的に振る（キーボードの経路の確認用）。n 回まで */
  autoKeys: (opts = {}) => { window.__tt._auto = opts || null; },
  cam: (mode, who = 1, t) => { cam.mode = mode; cam.who = who; cam.cut = true; if (t !== undefined) cam.t = t; },
  camInfo: () => ({ mode: cam.mode, who: cam.who, side: cam.side, t: +cam.t.toFixed(2), pos: cam.pos.toArray().map((v) => +v.toFixed(2)), look: cam.look.toArray().map((v) => +v.toFixed(2)), you: [+you.pos.x.toFixed(2), +you.pos.z.toFixed(2)], foe: [+foe.pos.x.toFixed(2), +foe.pos.z.toFixed(2)] }),
  resume: () => { G.paused = false; },
  aa: (on) => fx.setAA(on),
  get detector() { return detector; },
  perf: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, pr: pixelRatio }),
};

init().catch((e) => { console.error('[TABLETENNIS] 起動に失敗しました', e); });
