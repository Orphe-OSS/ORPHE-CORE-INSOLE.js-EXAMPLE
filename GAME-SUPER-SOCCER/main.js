// main.js — SUPER VIRTUAL SOCCER の進行・入力・カメラ・HUD。
//   ルールと物理は sim.js、スタジアムは world.js、選手は figures.js、演出は fx.js、音は audio.js。
//   入力はすべて共通入力層 SuperMotion のイベント（kick / stomp / hop / toeUp）で受ける。
//   キーボードとデモ（?demo=1）も SuperMotion.emit() で同じ経路に流す。
import * as THREE from 'three';
import * as S from './sim.js';
import { createWorld } from './world.js';
import {
  Figure, newPose, lerpPose, poseReady, poseRun, poseKick, KICK_IMPACT_U,
  poseCelebrate, poseFist, poseDejected, poseWall, applyKeeper, createGloves, faceDir,
} from './figures.js';
import { createFx } from './fx.js';
import { createAudio } from './audio.js';
import { createMotionExt } from './motion-ext.js';
import { createShoeExhibit, logoURL } from './brand.js';

const Q = new URLSearchParams(location.search);
const DEMO = Q.get('demo') === '1';
const FAST = Q.get('fast') === '1';
const LOW = Q.get('quality') === 'low';
if (LOW) document.documentElement.classList.add('q-low');
const AUTO = navigator.webdriver === true;       // 自動操作のブラウザ（スクリーンショット用。ソフトウェア描画のことが多い）
const DEBUG_PR = Number(Q.get('pr')) || (AUTO && LOW ? 0.75 : 0);   // 画面確認用: 描画解像度の倍率
const DEBUG_SKIP = Number(Q.get('skip')) || 0;    // 画面確認用: 最初のターンを飛ばす
const SM = window.SuperMotion;
const Notes = window.PlaytestNotes || null;      // 改善メモ（共通部品。読み込めなくても遊べる）
const notesOpen = () => !!(Notes && Notes.isOpen());
const { clamp, lerp, smooth, BALL_R, GOAL } = S;
const $ = (id) => document.getElementById(id);
const stage = $('stage');
const fmt = (n) => Math.round(n).toLocaleString('en-US');

// ------------------------------------------------------------------------------------------
// 設定（実機で調整する値。ブラウザに保存）
const SETTINGS_KEY = 'superSoccer.settings';
const BEST_KEY = 'superSoccer.best';
const settings = { flipAim: false, flipCurve: false, curveOn: true, kickDps: 250, kickMaxDps: 1600, stompG: 2.2, kickGuardMs: 80, kickSwingDeg: 35 };
try { Object.assign(settings, JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}')); } catch (e) { /* 保存なし */ }
// 旧版は初回起動でも設定を保存していた。旧既定値の組だけ一度移す。
if (!settings.kickVersion && settings.kickDps === 380 && settings.kickMaxDps === 1600) settings.kickDps = 250;
settings.kickVersion = 2;
const best = { pk: 0, fk: 0, speed: 0 };
try { Object.assign(best, JSON.parse(localStorage.getItem(BEST_KEY) || '{}')); } catch (e) { /* 保存なし */ }
function applySettings() {
  // 全力は始まりより 200 dps 以上大きくし、スライダーの 20 dps 刻みに合わせる。
  settings.kickDps = clamp(Number(settings.kickDps) || 250, 200, 900);
  settings.kickMaxDps = clamp(Math.ceil(Math.max(Number(settings.kickMaxDps) || 1600, settings.kickDps + 200) / 20) * 20, 700, 2400);
  $('s-kickMaxDps').value = settings.kickMaxDps;
  txt($('v-kickMaxDps'), String(settings.kickMaxDps));
  SM.th.kickMinPower = 0.03;  // 既定値では約 291 dps から。弱い振りでも蹴れるようにする
  SM.th.kickDps = settings.kickDps; SM.th.kickMaxDps = settings.kickMaxDps; SM.th.stompG = settings.stompG;
  // 足踏みの着地で出る角速度の山をシュートにしない（共通入力層のキックの衝撃ガード。共通層の既定は「使わない」なので、ここで入れる）
  SM.th.kickImpactGuardMs = settings.kickGuardMs; SM.th.kickSwingDeg = settings.kickSwingDeg;
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (e) { /* 保存できない環境 */ }
}

// ------------------------------------------------------------------------------------------
// 描画の土台
const canvas = $('game-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: LOW && !DEBUG_PR, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = !LOW;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.08, 900);

let world, fx, audio, ext;
let me, cpuKeeper, cpuKicker, myKeeper, gloves;
let exhibit = null;                               // タイトルの展示（ORPHE のシューズ）
const wallFigs = [];
const P = newPose(), PA = newPose(), PB = newPose();
const kp = {};

// ------------------------------------------------------------------------------------------
// ゲームの状態
let mode = Q.get('mode') === 'fk' ? 'fk' : 'pk';
const rng = S.mulberry32(Number(Q.get('seed')) || (DEMO ? 20261210 : (Date.now() & 0x7fffffff)));
const ball = S.createBall();
const cpuK = S.createKeeper();
const myK = S.createKeeper();
let walls = null;
const G = {
  ready: false, screen: 'title', screenT: 0, time: 0, simT: 0, phase: '', phaseT: 0,
  turns: [], ti: 0, turn: null, sudden: 0,
  score: 0, shownScore: 0, you: 0, cpu: 0, pipsYou: [], pipsCpu: [], log: [],
  stats: { kicks: 0, goals: 0, faced: 0, saves: 0, topSpeed: 0, corners: 0 },
  timeScale: 1, hitStop: 0, flash: 0, fade: 0, fadeTarget: 0, paused: false,
  panels: [true, true, true, true], lastKeyT: -99, countStep: -1, replayTouch: -1,
};
const aim = { x: 0, h: 0.35 };
const charge = { on: false, t0: 0, v: 0, foot: 1 };
const keys = {};
let stompFoot = 1;
const meterVirtual = [0, 0];

const SLOW_SAVE = 0.27;
const T = {
  intro: FAST ? 0.7 : 1.9, outGoal: FAST ? 1.1 : 2.7, out: FAST ? 0.9 : 2.0,
  count: FAST ? 0.4 : 0.85, cpuImpact: 1.55, kickDur: 0.62,
};

// ------------------------------------------------------------------------------------------
// カメラ
const cam = { pos: new THREE.Vector3(0, 6, 30), look: new THREE.Vector3(0, 1.5, 0), fov: 40, roll: 0 };
const camT = { pos: new THREE.Vector3(0, 6, 30), look: new THREE.Vector3(0, 1.5, 0), fov: 40, roll: 0, k: 3 };
let camCut = true;
const shake = { amp: 0, t: 0 };
const addShake = (a) => { shake.amp = Math.min(0.5, shake.amp + a); };
function applyCamera(dt) {
  if (camCut) { cam.pos.copy(camT.pos); cam.look.copy(camT.look); cam.fov = camT.fov; cam.roll = camT.roll; camCut = false; }
  else {
    const a = 1 - Math.exp(-camT.k * dt);
    cam.pos.lerp(camT.pos, a);
    cam.look.lerp(camT.look, 1 - Math.exp(-camT.k * 1.5 * dt));
    cam.fov += (camT.fov - cam.fov) * a;
    cam.roll += (camT.roll - cam.roll) * (1 - Math.exp(-9 * dt));
  }
  camera.position.copy(cam.pos);
  if (shake.amp > 0.0005) {
    shake.t += dt * 42;
    camera.position.x += Math.sin(shake.t * 1.3) * shake.amp;
    camera.position.y += Math.sin(shake.t * 1.9 + 1) * shake.amp * 0.7;
    shake.amp *= Math.exp(-7 * dt);
  }
  camera.up.set(0, 1, 0);
  camera.lookAt(cam.look);
  if (Math.abs(cam.roll) > 1e-4) camera.rotateZ(cam.roll);
  if (Math.abs(camera.fov - cam.fov) > 0.01) { camera.fov = cam.fov; camera.updateProjectionMatrix(); }
}

// ------------------------------------------------------------------------------------------
// HUD
const el = {};
for (const id of ['hud-tag', 'hud-round', 'hud-score', 'hud-gain', 'pips-you', 'pips-cpu', 'sb-you', 'sb-cpu', 'role', 'role-en', 'role-ja',
  'speed', 'speed-num', 'speed-label', 'banner', 'banner-main', 'banner-sub', 'save-guide', 'sg-l', 'sg-r', 'kick-panel', 'runup',
  'power-fill', 'prompt', 'flash', 'fade', 'start-layer', 'countdown-layer', 'result-layer', 'countdown-number', 'countdown-caption', 'count-loop']) el[id] = $(id);
/** クラスを付け直してアニメーションをやり直す */
function replayAnim(node, cls, off) {
  if (!node) return;
  node.classList.remove(cls); if (off) node.classList.remove(off);
  void node.offsetWidth;
  node.classList.add(cls);
}
const txt = (node, s) => { if (node.textContent !== s) node.textContent = s; };
const html = (node, s) => { if (node._h !== s) { node._h = s; node.innerHTML = s; } };

let fanfareTimer = 0;
function setScreen(name) {
  clearTimeout(fanfareTimer);
  G.screen = name; G.screenT = 0;
  stage.dataset.screen = name;
  el['start-layer'].style.display = name === 'title' ? '' : 'none';
  el['countdown-layer'].style.display = name === 'countdown' ? '' : 'none';
  el['result-layer'].style.display = name === 'result' ? '' : 'none';
  stage.classList.toggle('mode-fk', mode === 'fk');
  if (exhibit) exhibit.group.visible = name === 'title';
}
function showRole(en, ja, save) {
  txt(el['role-en'], en); txt(el['role-ja'], ja);
  el.role.className = 'role on' + (save ? ' save' : '');
}
const hideRole = () => { el.role.classList.remove('on'); };
function showBanner(main, sub, cls) {
  txt(el['banner-main'], main); txt(el['banner-sub'], sub || '');
  el.banner.className = 'banner ' + cls;
  void el.banner.offsetWidth;                  // アニメーションをやり直す
  el.banner.className = 'banner on ' + cls;
}
const hideBanner = () => { el.banner.classList.remove('on'); };
function showSpeed(kmh, label, sup) {
  txt(el['speed-num'], String(Math.round(kmh))); txt(el['speed-label'], label || '');
  el.speed.className = 'speed on' + (sup ? ' super' : '');
}
const hideSpeed = () => { el.speed.classList.remove('on'); };
let gainTimer = 0;
function addScore(pts) {
  if (!pts) return;
  G.score += pts;
  txt(el['hud-gain'], '+' + fmt(pts));
  el['hud-gain'].classList.add('on');
  gainTimer = 2.2;
}
function drawPips() {
  const n = Math.max(mode === 'fk' ? G.turns.length : Math.ceil(G.turns.length / 2), G.pipsYou.length, 1);
  const mk = (list) => Array.from({ length: n }, (_, i) => `<i class="${list[i] === 1 ? 'g' : list[i] === 0 ? 'x' : ''}"></i>`).join('');
  html(el['pips-you'], mk(G.pipsYou)); html(el['pips-cpu'], mk(G.pipsCpu));
  txt(el['sb-you'], String(G.you)); txt(el['sb-cpu'], String(G.cpu));
}
function jumboScore(line) {
  const n = Math.max(5, G.pipsYou.length);
  const pad = (list) => Array.from({ length: n }, (_, i) => (list[i] === undefined ? -1 : list[i]));
  if (mode === 'fk') world.drawJumbo({ you: G.you, cpu: G.turns.length - G.pipsYou.length, nameYou: 'GOALS', nameCpu: 'LEFT', pipsYou: pad(G.pipsYou), line: line || 'FREE KICK' });
  else world.drawJumbo({ you: G.you, cpu: G.cpu, pipsYou: pad(G.pipsYou), pipsCpu: pad(G.pipsCpu), line: line || 'PK SHOOTOUT' });
}
const flash = (v) => { G.flash = Math.max(G.flash, v); };
/** 観客の盛り上がり（見た目と音の両方） */
function excite(target, fl, kop) { G.crowd = target; world.setExcitement(target, fl, kop); }

// ------------------------------------------------------------------------------------------
// スタート／もう一度（全ゲーム共通のルール）: センサーでは「両足でかかと落とし 2 回」（共通部品 SuperMotion.restartGate）。
//   以前は足踏み 3 回で始めていたので、結果を見て PC へ歩き出した 3 歩で勝手に再開していた（2026-12 実機レビュー）。
//   歩き・足踏みは左右の着地がそろわないので数えない。画面が出てから 2 秒は受け付けない。タイトルも同じしぐさ。
//   キーボード（Enter / Space）とボタンは今まで通り。
const gateUi = { hits: 0, hitAt: 0, shown: '' };
const GATE_WINDOW_MS = 2500;                      // restartGate の windowMs と同じ（1 回目の丸を消すまで）
const restart = typeof SM.restartGate === 'function'
  ? SM.restartGate({
    onRestart: () => {
      gateUi.hits = 0;
      const waiting = G.screen === 'title' || G.screen === 'result';
      // 改善メモを書いている最中は始めない。ゲートは止めずに数え直す（閉じたあとも、かかと落としで始められるように）
      if (waiting && !notesOpen()) startGame(); else armRestart(waiting);
    },
    onProgress: (n) => { if (notesOpen()) return; gateUi.hits = n; gateUi.hitAt = performance.now(); if (n && audio) { audio.resume(); audio.stomp(n); } },
  })
  : null;                                         // 古い super-motion.js が読まれたときは Enter / ボタンだけ
function armRestart(on) {
  if (restart) { if (on) restart.arm(); else restart.disarm(); }
  gateUi.hits = 0;
}
/** ヒントの横の 2 つの丸: 受け付けを始めたら明るくなり、かかと落としを数えるたびに 1 つ点く。 */
function updateGateHint() {
  if (gateUi.hits && performance.now() - gateUi.hitAt > GATE_WINDOW_MS) gateUi.hits = 0;
  const key = `${restart && restart.ready() ? 'r' : ''}${gateUi.hits}`;
  if (key === gateUi.shown) return;
  gateUi.shown = key;
  for (const id of ['start-hint', 'retry-hint']) {
    const n = $(id); if (!n) continue;
    n.classList.toggle('ready', key[0] === 'r');
    n.dataset.hits = String(gateUi.hits);
  }
}

// ------------------------------------------------------------------------------------------
// 進行
function buildTurns() {
  if (mode === 'fk') return S.FK_SPOTS.slice(0, FAST ? 2 : 5).map((s, i) => ({ role: 'kick', round: i + 1, spot: { x: s.x, z: s.z }, wall: s.wall }));
  const n = FAST ? 2 : 5, list = [];
  for (let r = 1; r <= n; r++) list.push({ role: 'kick', round: r, spot: { x: 0, z: 11 } }, { role: 'save', round: r, spot: { x: 0, z: 11 } });
  return list;
}
function setMode(m) {
  mode = m;
  for (const b of document.querySelectorAll('.mode-btn')) { const on = b.dataset.mode === m; b.classList.toggle('on', on); b.setAttribute('aria-checked', on ? 'true' : 'false'); }
  stage.classList.toggle('mode-fk', mode === 'fk');
  txt($('best-score'), best[mode] ? fmt(best[mode]) : '-----');
  txt($('best-speed'), best.speed ? String(Math.round(best.speed)) : '---');
  if (world) world.drawJumbo({ title: mode === 'fk' ? 'FREE KICK CHALLENGE' : 'PK FINAL  ·  MOVE TO PLAY' });
  if (G.screen === 'title') setupTitleScene();
}
function resetHud() {
  hideBanner(); hideSpeed(); hideRole();
  el['save-guide'].className = 'save-guide'; el['kick-panel'].classList.remove('on');
  stage.classList.remove('cinema');
  fx.reticle.set(0, 0, false);
}
function setupTitleScene() {
  walls = null;
  S.placeBall(ball, 0, 11);
  S.resetKeeper(cpuK); S.resetKeeper(myK);
  fx.reset(); world.net.reset(); world.setPanels(null);
  me.setVisible(true); cpuKeeper.setVisible(true); cpuKicker.setVisible(false); myKeeper.setVisible(false); gloves.group.visible = false;
  for (const w of wallFigs) w.setVisible(false);
  fx.ball.setVisible(true);
  world.focusShadow(0, 8);
  excite(0.25, 0.012, 0.3);
  G.turn = prepTurn({ role: 'kick', round: 1, spot: { x: 0, z: 11 } });
  G.phase = 'title';
}
function toTitle() {
  G.timeScale = 1; G.hitStop = 0; G.fadeTarget = 0;
  endPractice();
  audio.setChant(false);
  resetHud();
  setScreen('title');
  setupTitleScene();
  setMode(mode);
  camCut = true;
  armRestart(true);                               // ここから 2 秒は数えない（共通ルール）
}
function startGame() {
  if (!G.ready || G.screen === 'countdown' || G.screen === 'play') return;
  armRestart(false);
  audio.resume(); audio.blip();
  endPractice();
  Object.assign(G, { ti: 0, sudden: 0, score: 0, shownScore: 0, you: 0, cpu: 0, pipsYou: [], pipsCpu: [], log: [], timeScale: 1, countStep: -1 });
  G.stats = { kicks: 0, goals: 0, faced: 0, saves: 0, topSpeed: 0, corners: 0 };
  G.panels = [true, true, true, true];
  G.turns = buildTurns().slice(Math.min(DEBUG_SKIP, 1));
  resetHud();
  setupTitleScene();
  G.turn = prepTurn(G.turns[0]);
  placeTurn(G.turn);
  setScreen('countdown');
  txt(el['hud-tag'], mode === 'fk' ? 'FREE KICK CHALLENGE' : 'PK SHOOTOUT');
  txt(el['hud-score'], '0');
  drawPips(); jumboScore();
  excite(0.45, 0.03, 0.5);
}
function prepTurn(t) {
  Object.assign(t, { outcome: null, runup: 0, lastStomp: -9, stepT: -9, stepFoot: 0, foot: 1, swingT: 0, swingDur: 0.08, swingU0: 0.3, swingK: 0,
    touchT: -1, hitPost: null, input: null, plan: null, replay: null, cpuT: 0, launched: false, cross: null, diveRemain: 0, diveSide: 0,
    demo: null, demoStomps: 0, demoKicked: false, demoDived: false, demoReact: 0.05 + rng() * 0.1, sway: 0, promptT: 0 });
  const d = new THREE.Vector2(-t.spot.x, -t.spot.z).normalize();
  t.dir = { x: d.x, z: d.y }; t.right = { x: -d.y, z: d.x };
  return t;
}
function placeTurn(t) {
  S.placeBall(ball, t.spot.x, t.spot.z);
  fx.trail.reset(); fx.ball.fire = 0; fx.ball.setVisible(true);
  world.net.reset();
  const near = t.spot.x >= 0 ? 1 : -1;
  walls = t.wall ? S.buildWall(t.spot.x, t.spot.z, t.wall, near) : null;
  S.resetKeeper(cpuK, walls ? -near * 0.85 : 0); S.resetKeeper(myK, 0);
  wallFigs.forEach((w, i) => w.setVisible(!!walls && i < walls.length));
  const kick = t.role === 'kick';
  me.setVisible(kick); cpuKeeper.setVisible(kick); cpuKicker.setVisible(!kick); myKeeper.setVisible(false);
  gloves.group.visible = !kick;
  world.focusShadow(t.spot.x * 0.4, Math.min(12, t.spot.z * 0.5 + 2));
  world.setPanels(mode === 'fk' ? G.panels : null);
  aim.x = 0; aim.h = 0.35; charge.on = false; charge.v = 0;
  if (!kick) planCpu(t);
  camCut = true;
}
function planCpu(t) {
  const shot = S.planCpuShot(rng, { round: t.round, sudden: !!t.sudden });
  const spin = { x: -6, y: -shot.curve * 40, z: 0 };
  const from = { x: t.spot.x, y: BALL_R, z: t.spot.z };
  const sol = S.solveShot(from, shot.tx, shot.ty, shot.speed, spin);
  const probe = S.createBall(); Object.assign(probe, from);
  S.launchBall(probe, shot.speed, sol.az, sol.el, spin);
  t.cpu = { shot, spin, sol };
  t.cross = S.predictCross(probe) || { x: shot.tx, y: shot.ty, t: 0.6, speed: shot.speed };
}
function setPhase(p) { G.phase = p; G.phaseT = 0; }
function startTurn() {
  const t = G.turn = prepTurn(G.turns[G.ti]);
  placeTurn(t);
  resetHud();
  const total = mode === 'fk' ? G.turns.length : Math.ceil(G.turns.length / 2);
  txt(el['hud-round'], t.sudden ? 'SUDDEN DEATH' : (mode === 'fk' ? `KICK ${t.round} / ${total}` : `ROUND ${t.round} / ${total}`));
  if (t.role === 'kick') showRole(mode === 'fk' ? `FREE KICK ${Math.round(Math.hypot(t.spot.x, t.spot.z))}m` : 'KICK', mode === 'fk' ? '壁を越えてゴールを狙え' : 'あなたのキック');
  else showRole('SAVE', 'あなたがキーパー', true);
  jumboScore(t.sudden ? 'SUDDEN DEATH' : (mode === 'fk' ? `KICK ${t.round}` : `ROUND ${t.round}`));
  excite(0.45, 0.03, t.role === 'kick' ? 0.55 : 0.35);
  G.timeScale = 1;
  setPhase('intro');
}
function nextTurn() {
  G.ti++;
  if (G.ti >= G.turns.length) {
    if (mode === 'pk' && G.you === G.cpu && G.sudden < 2 && !FAST) {
      G.sudden++;
      const r = Math.ceil(G.turns.length / 2) + 1;
      G.turns.push({ role: 'kick', round: r, spot: { x: 0, z: 11 }, sudden: true }, { role: 'save', round: r, spot: { x: 0, z: 11 }, sudden: true });
    } else { endGame(); return; }
  }
  startTurn();
}

// ------------------------------------------------------------------------------------------
// キック（プレイヤー）
// 実機の調整用: センサーの kick（振りと判定）と kickRejected（足踏みと判定）を直近 60 件まで残す。
//   コンソールで __soccer.kickLog() を見ると、振りの速さ・衝撃・足の回転がわかる（しきい値を合わせるとき用）。
const kickLog = [];
function logKick(kind, e) {
  const n = (v, d) => (typeof v === 'number' ? +v.toFixed(d) : null);
  kickLog.push({ t: Math.round(performance.now()), kind, foot: e.foot, dps: n(e.peakDps, 0), power: n(e.power, 2), g: n(e.g, 1), turnDeg: n(e.turnDeg, 0), screen: G.screen, phase: G.phase });
  if (kickLog.length > 60) kickLog.shift();
}
/** センサーの kick イベントを、シュートの入力（power / aim / height / curve）に直す */
function sensorInput(e) {
  const x = ext.kickInfo(e.foot);
  let a = x.aimStart === null ? e.aim : e.aim * 0.5 + x.aimStart * 0.5;
  if (settings.flipAim) a = -a;
  let curve = settings.curveOn ? clamp(x.roll / (25 * SM.DEG), -1, 1) : 0;
  if (settings.flipCurve) curve = -curve;
  html($('dock-last'), `直近のキック: ${Math.round(e.peakDps || 0)} dps · power ${e.power.toFixed(2)} · aim ${a.toFixed(2)} · roll ${(x.roll / SM.DEG).toFixed(0)}°${e.turnDeg === undefined ? '' : ` · 足の回転 ${Math.round(e.turnDeg)}°`}`);
  return { power: e.power, aim: a, height: clamp(0.12 + (e.loft || 0) / 0.6, 0, 1), curve };
}
function onKick(e) {
  if (notesOpen()) return;                       // 改善メモを書いているあいだは、足を動かしても反応しない
  lamp('kick', e.foot);
  if (e.source !== 'sensor') meterVirtual[e.foot] = Math.max(meterVirtual[e.foot], 0.25 + e.power * 0.75);
  else logKick('kick', e);
  const t = G.turn;
  // タイトル画面: センサーで足を振ると、その場で試し蹴り（スコアには入らない）
  if (G.screen === 'title' && (e.source === 'sensor' || e.practice)) { practiceKick(e); return; }
  if (G.screen !== 'play' || G.phase !== 'aim' || !t || t.role !== 'kick') return;
  let input;
  if (e.source === 'sensor') {
    if (e.power < SM.th.kickMinPower) {                        // 足踏みで出た弱い振りは無視（調整用に値だけ出す）
      html($('dock-last'), `弱い振り（シュートにしない）: ${Math.round(e.peakDps || 0)} dps · power ${e.power.toFixed(2)}（${SM.th.kickMinPower} から）`);
      return;
    }
    input = sensorInput(e);
    t.swingDur = 0.03; t.swingU0 = 0.4;
  } else {
    input = { power: e.power, aim: e.aim || 0, height: e.height ?? clamp((e.loft || 0) / 0.6, 0, 1), curve: e.curve || 0 };
    html($('dock-last'), `直近のキック: キーボード · power ${e.power.toFixed(2)} · aim ${input.aim.toFixed(2)}`);
    t.swingDur = 0.085; t.swingU0 = 0.3;
  }
  t.input = input; t.foot = e.foot === 0 ? 0 : 1; t.swingT = 0;
  charge.on = false;
  el['kick-panel'].classList.remove('on');
  fx.reticle.set(0, 0, false);
  audio.setChant(false);
  setPhase('swing');
}

// ------------------------------------------------------------------------------------------
// タイトルでの試し蹴り（ウォームアップ）。足を振った感触と球速を、START の前に確かめられる
const practice = { on: false, t: 0, done: 0 };
function practiceKick(e) {
  const t = G.turn;
  if (!G.ready || practice.on || G.screenT < 1.2 || e.power < SM.th.kickMinPower || !t) return;
  const input = e.source === 'sensor' ? sensorInput(e) : { power: e.power, aim: e.aim || 0, height: e.height ?? 0.3, curve: e.curve || 0 };
  const from = { x: ball.x, y: ball.y, z: ball.z };
  const plan = S.planKick(from, input, rng);
  S.launchBall(ball, plan.speed, plan.az, plan.el, plan.spin);
  t.foot = e.foot === 0 ? 0 : 1; t.launched = true; t.outcome = null;
  t.replay = { ball: null, simT0: G.simT };
  t.cross = S.predictCross(ball);
  const ai = S.planKeeperAI(rng, { round: 1, mode: 'pk', cross: t.cross, sudden: false });
  S.keeperCommit(cpuK, G.simT + ai.commitT, ai.tx, ai.ty, ai.Td);
  practice.on = true; practice.t = 0; practice.done = 0;
  const pw = clamp(input.power, 0, 1);
  audio.resume(); audio.kick(pw, false); audio.whoosh(pw);
  addShake(0.04 + pw * 0.1);
  fx.post.kick = 0.25 + pw * 0.5;
  fx.ball.fire = 0; fx.trail.reset(); fx.trail.setColor(0.45, 0.85, 1.3, 0.4 + pw * 0.35);
  fx.burst(from.x, 0.06, from.z, 14, 2.4, [0.5, 0.9, 0.35], { size: 0.1, life: 0.5, up: 2.5 });
  showSpeed(S.kmh(plan.speed), 'WARM-UP', false);
  stage.classList.add('warmup');
  world.kick(0.15 + pw * 0.15, 0.05);
}
function practiceOutcome(outcome) {
  const t = G.turn;
  if (t.outcome) return;
  t.outcome = outcome; t.outcomeAt = G.time; practice.done = 0.001;
  if (outcome === 'goal') { audio.cheer(false); excite(0.8, 0.15, 0.8); world.goalBoards(1.4); fx.confetti(0, 2.6, -0.5, 60, 0, 4, 5, 6); }
  else if (outcome === 'saved') audio.gasp();
}
function endPractice() {
  if (!practice.on) return;
  practice.on = false; practice.done = 0;
  stage.classList.remove('warmup');
  hideSpeed();
}
function updatePractice(dt) {
  if (!practice.on) return;
  practice.t += dt;
  stepSim(dt);
  if (practice.done > 0) practice.done += dt;
  if (practice.done > 1.7 || practice.t > 5.5) { endPractice(); setupTitleScene(); }
}

function launchKick() {
  const t = G.turn, inp = t.input;
  const from = { x: ball.x, y: ball.y, z: ball.z };
  const sup = t.runup >= 3;
  const plan = S.planKick(from, inp, rng);
  const boost = sup ? 1.15 : 1 + t.runup * 0.035;
  if (boost > 1) {
    plan.speed *= boost;
    const sol = S.solveShot(from, plan.tx, plan.ty, plan.speed, plan.spin);
    plan.az = sol.az; plan.el = sol.el;
  }
  S.launchBall(ball, plan.speed, plan.az, plan.el, plan.spin);
  t.plan = plan; t.sup = sup; t.launched = true;
  t.cross = S.predictCross(ball);
  // まっすぐ蹴った場合との差（どれだけ曲げたか）
  t.bend = t.cross ? Math.abs(t.cross.x - (from.x + Math.tan(plan.az) * from.z)) : 0;
  const ai = S.planKeeperAI(rng, { round: t.round, mode, cross: t.cross, sudden: !!t.sudden });
  S.keeperCommit(cpuK, G.simT + ai.commitT, ai.tx, ai.ty, ai.Td);
  t.replay = { ball: JSON.parse(JSON.stringify(ball)), simT0: G.simT };
  G.stats.kicks++;
  const kmh = S.kmh(plan.speed);
  G.stats.topSpeed = Math.max(G.stats.topSpeed, kmh);
  // 手ごたえ
  const pw = clamp(inp.power, 0, 1);
  audio.kick(pw, sup); audio.whoosh(pw);
  addShake(0.05 + pw * 0.16 + (sup ? 0.1 : 0));
  fx.post.kick = 0.35 + pw * 0.75 + (sup ? 0.4 : 0);
  if (pw > 0.45) G.hitStop = 0.035 + pw * 0.04;
  fx.burst(from.x, 0.06, from.z, 14 + Math.round(pw * 16), 2.6, [0.5, 0.9, 0.35], { size: 0.1, life: 0.5, up: 2.5, dir: { x: t.dir.x, y: 0.3, z: t.dir.z }, bias: 3 });
  if (sup) { fx.ball.fire = 1; fx.trail.setColor(2.6, 1.1, 0.25, 0.85); fx.burst(from.x, 0.2, from.z, 60, 5, [2.4, 1.2, 0.3], { size: 0.2, life: 0.6, grav: 2 }); flash(0.25); }
  else { fx.ball.fire = 0; fx.trail.setColor(0.45, 0.85, 1.3, 0.4 + pw * 0.35); }
  showSpeed(kmh, sup ? 'SUPER SHOT' : (Math.abs(plan.curve) > 0.5 ? 'CURVE' : ''), sup);
  world.kick(0.2 + pw * 0.2, 0.08);
  world.pulseLed(1);
  setPhase('fly');
}
function addRunup(foot) {
  const t = G.turn;
  t.runup = Math.min(3, t.runup + 1); t.lastStomp = G.time;
  t.stepT = G.time; t.stepFoot = foot;
  audio.stomp(t.runup);
  addShake(0.025 + t.runup * 0.012);
  world.kick(0.06, 0.01);
  if (t.runup === 3) { fx.burst(ball.x, 0.15, ball.z, 26, 2.4, [2.2, 1.4, 0.3], { size: 0.13, life: 0.5, grav: 1 }); world.pulseLed(1); }
}

// ------------------------------------------------------------------------------------------
// セーブ（プレイヤーがキーパー）。sideWorld: +1 = +x（画面左・左足）、-1 = -x（画面右・右足）
function playerDive(sideWorld, jump = false, { startT, tau } = diveTiming(G.turn)) {
  const t = G.turn;
  if (myK.commitT !== Infinity || t.outcome) return false;
  if (ball.state === 'fly' && ball.z < myK.z) return false;
  const c = t.cross;
  const remaining = Math.max(0.03, c.t - tau);
  const reach = 3.4 * clamp(remaining / 0.4, 0.22, 1);
  let tx, ty;
  if (jump) { tx = clamp(c.x, -0.6, 0.6); ty = Math.max(c.y, 1.9); }
  else if (Math.abs(c.x) < 0.45) { tx = c.x; ty = c.y; }
  else if (Math.sign(c.x) === sideWorld) { tx = sideWorld * Math.min(Math.abs(c.x), reach); ty = c.y; }
  else { tx = sideWorld * Math.min(reach, 2.5); ty = 0.9; }
  S.keeperCommit(myK, startT, tx, ty, Math.max(0.16, remaining - 0.045));
  t.diveRemain = remaining; t.diveSide = jump ? 0 : sideWorld;
  audio.dive();
  addShake(0.05);
  if (!jump) el[sideWorld > 0 ? 'sg-l' : 'sg-r'].classList.add('hit');
  return true;
}
function launchCpu() {
  const t = G.turn, c = t.cpu;
  S.launchBall(ball, c.shot.speed, c.sol.az, c.sol.el, c.spin);
  t.launched = true;
  t.replay = { ball: JSON.parse(JSON.stringify(ball)), simT0: G.simT };
  G.stats.faced++;
  audio.kick(0.75); audio.whoosh(0.6);
  fx.trail.setColor(1.3, 0.55, 0.45, 0.55);
  fx.burst(ball.x, 0.06, ball.z, 16, 2.4, [0.5, 0.9, 0.35], { size: 0.1, life: 0.5, up: 2 });
  fx.post.kick = 0.5;
  world.kick(0.2, 0.08);
  el['save-guide'].classList.add('live');
  setPhase('fly');
}

// ------------------------------------------------------------------------------------------
// ボールの出来事 → 演出と判定
function onBallEvent(type, d) {
  const t = G.turn, rep = G.phase === 'replay';
  switch (type) {
    case 'bounce':
      audio.bounce(d.speed);
      fx.burst(d.x, 0.05, d.z, 6, 1.5, [0.35, 0.6, 0.25], { size: 0.08, life: 0.35, up: 1.5 });
      break;
    case 'post': case 'bar':
      audio.post(d.speed);
      fx.burst(d.x, d.y, 0.05, 46, 6, [2.4, 2.0, 1.0], { size: 0.13, life: 0.6 });
      addShake(0.14); world.kick(0.3, 0.12);
      if (!rep) { audio.gasp(); t.hitPost = type; t.touchT = G.simT; }
      break;
    case 'keeper':
      audio.save(true);
      fx.burst(d.x, d.y, d.z, 34, 5, [1.6, 1.9, 2.4], { size: 0.13, life: 0.45 });
      addShake(t.role === 'save' ? 0.22 : 0.08);
      if (rep) G.replayTouch = G.simT;
      else { t.touchT = G.simT; if (t.role === 'save') { G.hitStop = 0.1; flash(0.45); } }
      break;
    case 'catch':
      audio.save(false);
      if (rep) G.replayTouch = G.simT; else decide('saved');
      break;
    case 'wall':
      audio.thud();
      fx.burst(d.x, d.y, d.z, 14, 3, [1.4, 1.4, 1.4], { size: 0.1, life: 0.35 });
      if (!rep) t.touchT = G.simT;
      break;
    case 'goal': if (!rep) decide('goal', d); break;
    case 'out':
      if (!rep) { if (!ball.touchedKeeper && !ball.touchedPost && !ball.touchedWall) decide('miss'); else if (t.touchT < 0) t.touchT = G.simT; }
      break;
    case 'net':
      audio.net(d.speed);
      fx.burst(d.x, d.y, d.z, 26, 2.6, [1.3, 1.45, 1.7], { size: 0.09, life: 0.5, grav: 3 });
      break;
    case 'sidenet': audio.net(5); break;
    case 'board': audio.thud(); break;
    case 'crowd': case 'rest': if (!rep && !t.outcome) finalize(); break;
    default: break;
  }
}
function finalize() {
  if (G.turn.outcome) return;
  decide(ball.inGoal ? 'goal' : ball.touchedKeeper ? 'saved' : ball.touchedPost ? 'post' : ball.touchedWall ? 'blocked' : 'miss', ball.crossed);
}
function decide(outcome, cross) {
  const t = G.turn;
  if (G.screen === 'title') { practiceOutcome(outcome); return; }
  if (t.outcome) return;
  t.outcome = outcome; t.outcomeAt = G.time;
  if (t.replay) t.replay.cross = cross || t.cross;
  let pts = 0, text = '';
  hideSpeed();
  el['save-guide'].className = 'save-guide';
  if (t.role === 'kick') {
    const kmh = S.kmh(t.plan.speed);
    if (outcome === 'goal') {
      const pl = S.placementScore(cross || { x: 0, y: 1 });
      pts = 1000 + pl.pts + S.speedScore(t.plan.speed) + (t.sup ? 200 : 0);
      let label = pl.label;
      if (mode === 'fk') {
        pts += Math.round(Math.hypot(t.spot.x, t.spot.z)) * 20;
        const hit = cross ? S.panelHit(cross, G.panels) : null;
        if (hit) { G.panels[hit.id] = false; world.breakPanel(hit.id); pts += 800; label = 'TARGET BREAK'; audio.shatter(); fx.burst(hit.x, hit.y, 0, 80, 6, [2.4, 1.9, 0.6], { size: 0.14, life: 0.8 }); }
        if (t.bend >= 1.5) { pts += 300; label = label || 'BANANA SHOT'; }
      }
      if (pl.label === 'TOP CORNER' || pl.label === 'BOTTOM CORNER') G.stats.corners++;
      G.you++; G.pipsYou.push(1); G.stats.goals++;
      text = `${Math.round(kmh)} km/h${label ? ' · ' + label : ''}${t.sup ? ' · SUPER SHOT' : ''}`;
      showBanner('GOAL!', text, 'gold');
      goalFx(cross);
    } else {
      G.pipsYou.push(0);
      if (outcome === 'saved') { pts = 100; text = 'キーパーに止められた'; showBanner('SAVED', text, 'mute'); }
      else if (outcome === 'post') { pts = 150; text = t.hitPost === 'bar' ? 'クロスバー直撃！' : 'ポスト直撃！'; showBanner(t.hitPost === 'bar' ? 'OFF THE BAR' : 'OFF THE POST', text, 'mute'); }
      else if (outcome === 'blocked') { text = '壁に当たった'; showBanner('BLOCKED', text, 'mute'); }
      else { text = '枠の外'; showBanner('MISS', text, 'mute'); }
      audio.groan();
      excite(0.3, 0.02, 0.2);
    }
    G.log.push({ round: t.round, role: 'KICK', text: `${outcome === 'goal' ? 'GOAL' : outcome.toUpperCase()} · ${text}`, pts });
  } else {
    if (outcome === 'goal') {
      G.cpu++; G.pipsCpu.push(1);
      text = ball.touchedKeeper ? '惜しい！手に当てたが…' : (t.diveSide ? '届かない…' : '決められた');
      showBanner('GOAL', text, 'red');
      audio.groan(); audio.net(12);
      excite(0.25, 0.02, 0.15);
    } else if (outcome === 'saved') {
      const react = Math.round((300 * clamp(t.diveRemain / (t.cross.t || 0.6), 0, 1)) / 10) * 10;
      pts = 1200 + react;
      G.pipsCpu.push(0); G.stats.saves++;
      text = react >= 200 ? 'SUPER SAVE · 反応 +' + react : '反応 +' + react;
      showBanner('SAVE!', text, 'cyan');
      audio.cheer(true); flash(0.4);
      excite(1, 0.3, 1); world.kick(1, 0.5); world.startWave();
      fx.confetti(-6, 0.5, -1, 90, 3, 12, 2); fx.confetti(6, 0.5, -1, 90, -3, 12, 2);
    } else {
      pts = 300; G.pipsCpu.push(0);
      text = '相手が外した';
      showBanner('MISSED!', text, 'cyan');
      audio.cheer(false);
      excite(0.8, 0.15, 0.8);
    }
    G.log.push({ round: t.round, role: 'SAVE', text: `${outcome === 'goal' ? 'GOAL（失点）' : outcome === 'saved' ? 'SAVE' : 'MISS（相手）'} · ${text}`, pts });
  }
  addScore(pts);
  drawPips();
  world.drawJumbo(outcome === 'goal'
    ? { big: 'GOAL!', sub: t.role === 'kick' ? text : 'CPU SCORES', color: t.role === 'kick' ? '#ffd34d' : '#ff5a6e' }
    : { big: t.role === 'save' && outcome === 'saved' ? 'SAVE!' : outcome === 'saved' ? 'SAVED' : 'NO GOAL', sub: text, color: t.role === 'save' ? '#22e3ff' : '#c7d2ea' });
  setPhase('outcome');
}
function goalFx(cross) {
  audio.cheer(true); audio.boom();
  flash(0.85); addShake(0.2);
  world.goalBoards(4.5); excite(1, 0.35, 1); world.kick(1, 0.6); world.startWave();
  fx.confetti(-7, 0.4, -1.5, 150, 3.5, 13, 1.5); fx.confetti(7, 0.4, -1.5, 150, -3.5, 13, 1.5);
  for (let i = 0; i < (LOW ? 2 : 4); i++) fx.firework((i - 1.5) * 16 + (Math.random() - 0.5) * 6, 34 + Math.random() * 8, -44 - Math.random() * 10);
  if (cross) fx.burst(cross.x, cross.y, -0.3, 40, 4, [2.2, 1.9, 1.0], { size: 0.12, life: 0.6 });
}

// ------------------------------------------------------------------------------------------
// リプレイ（同じ条件でもう一度シミュレーションし、別のカメラからスローで見せる）
function startReplay() {
  const t = G.turn, k = t.role === 'kick' ? cpuK : myK;
  const rel = k.commitT === Infinity ? null : k.commitT - t.replay.simT0;
  Object.assign(ball, JSON.parse(JSON.stringify(t.replay.ball)));
  k.commitT = rel === null ? Infinity : G.simT + rel;
  world.net.reset(); fx.trail.reset();
  G.replayTouch = -1;
  hideBanner();
  stage.classList.add('cinema');
  if (t.role === 'save') { gloves.group.visible = false; myKeeper.setVisible(true); }
  G.timeScale = 0.3;
  camCut = true;
  setPhase('replay');
}
function endReplay() {
  stage.classList.remove('cinema');
  G.timeScale = 1;
  setPhase('next');
}

// ------------------------------------------------------------------------------------------
// 終了
function endGame() {
  let verdict, line, win = false, bonus = 0;
  const total = G.pipsYou.length;
  if (mode === 'pk') {
    if (G.you > G.cpu) { verdict = 'YOU WIN'; bonus = 1500; win = true; }
    else if (G.you === G.cpu) { verdict = 'DRAW'; bonus = 500; }
    else verdict = 'YOU LOSE';
    line = `${G.you} - ${G.cpu}`;
  } else { verdict = `${G.you} GOAL${G.you === 1 ? '' : 'S'}`; line = `${G.you} / ${total} FREE KICKS`; win = G.you >= 3; }
  if (bonus) { G.score += bonus; G.log.push({ round: '', role: 'BONUS', text: verdict === 'YOU WIN' ? '勝利ボーナス' : '引き分けボーナス', pts: bonus }); }
  const grade = S.gradeFor(mode, G.score);
  const isBest = G.score > (best[mode] || 0);
  if (isBest) best[mode] = G.score;
  best.speed = Math.max(best.speed || 0, G.stats.topSpeed);
  try { localStorage.setItem(BEST_KEY, JSON.stringify(best)); } catch (e) { /* 保存できない環境 */ }

  txt($('result-tag'), mode === 'pk' ? 'FULL TIME · PK SHOOTOUT' : 'FULL TIME · FREE KICK CHALLENGE');
  $('result-badge').classList.toggle('on', isBest && G.score > 0);
  const v = $('result-verdict'); txt(v, verdict); v.classList.toggle('win', win);
  txt($('result-line'), line);
  txt($('result-score'), fmt(G.score));
  const g = $('result-grade'); txt(g, grade); g.className = 'g' + grade;
  const st = G.stats;
  html($('result-stats'), [
    ['ゴール GOALS', `${st.goals}<small>/ ${st.kicks}</small>`],
    mode === 'pk' ? ['セーブ SAVES', `${st.saves}<small>/ ${st.faced}</small>`] : ['的 TARGETS', `${G.panels.filter((p) => !p).length}<small>/ 4</small>`],
    ['最高球速 TOP SPEED', `${Math.round(st.topSpeed)}<small>km/h</small>`],
    ['隅に決めた CORNERS', `${st.corners}`],
  ].map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`).join(''));
  html($('result-list'), G.log.slice(-8).map((r) => `<div><span class="rl-r">${r.round ? 'R' + r.round : ''}</span><span class="rl-k${r.role === 'SAVE' ? ' s' : ''}">${r.role}</span><span class="rl-t">${r.text}</span><span class="rl-p">${r.pts ? '+' + fmt(r.pts) : '—'}</span></div>`).join(''));
  txt($('swap-label'), mode === 'pk' ? 'フリーキックを遊ぶ' : 'PK戦を遊ぶ');

  resetHud();
  audio.setChant(false);
  audio.whistle(true);
  world.drawJumbo({ big: verdict, sub: `SCORE ${fmt(G.score)}  ·  GRADE ${grade}`, color: win ? '#ffd34d' : '#ffffff' });
  excite(win ? 1 : 0.45, win ? 0.3 : 0.04, win ? 1 : 0.3);
  if (win) { world.startWave(); fx.confetti(-5, 0.4, 8, 150, 2, 13, 3); fx.confetti(5, 0.4, 8, 150, -2, 13, 3); }
  // 画面を締める: 自分の選手がピッチ中央寄りで喜ぶ／うなだれる
  walls = null; for (const w of wallFigs) w.setVisible(false);
  me.setVisible(true); cpuKeeper.setVisible(false); cpuKicker.setVisible(false); myKeeper.setVisible(false); gloves.group.visible = false;
  S.placeBall(ball, 2.55, 12.0); fx.trail.reset(); fx.ball.fire = 0;
  G.result = { win, t: 0, fw: 0.3 };
  G.timeScale = 1;
  G.phase = 'result';
  setScreen('result');
  fanfareTimer = setTimeout(() => audio.fanfare(win || mode === 'fk'), 900);
  camCut = true;
  armRestart(true);                               // 結果が出てから 2 秒は数えない。そのあと、両足でかかと落とし 2 回で もう一度
  // 改善メモ: 直近の結果を渡す（リザルトの下に「楽しかった？」の★が出る。デモでは出ない）
  const summary = mode === 'pk'
    ? `PK ${G.you}-${G.cpu} ${G.you > G.cpu ? '勝ち' : G.you === G.cpu ? '引き分け' : '負け'}`
    : `FK ${G.you}/${total} 本`;
  G.lastResult = { score: G.score, grade, summary };
  if (Notes) { try { Notes.result(G.lastResult); } catch (e) { console.warn('[SOCCER] 改善メモに結果を渡せませんでした', e); } }
}

// ------------------------------------------------------------------------------------------
// 入力
function lamp(kind, foot) {
  const node = $(`lamp-${kind}-${foot === 0 ? 0 : 1}`);
  if (!node) return;
  node.classList.add('on');
  clearTimeout(node._t);
  node._t = setTimeout(() => node.classList.remove('on'), 230);
}
function onStomp(e) {
  if (notesOpen()) return;
  lamp('stomp', e.foot);
  const t = G.turn;
  // タイトル・リザルト: 足踏みでは始めない（歩き出しの足音で再開していたため）。始めるのは restartGate（両足でかかと落とし 2 回）
  if (G.screen === 'title' || G.screen === 'result') return;
  if (G.screen !== 'play' || !t) return;
  if (t.role === 'kick') {
    if (G.phase === 'aim') SM.deferStomp(e, () => {
      if (G.turn === t && G.screen === 'play' && G.phase === 'aim' && !notesOpen()) addRunup(e.foot);
    }, { kick: true });
    return;
  }
  if (G.phase === 'cpuRun' && T.cpuImpact - t.cpuT > 0.2) { t.stepT = G.time; t.stepFoot = e.foot; return; }
  if (G.phase === 'cpuRun' || G.phase === 'fly') {
    // 両足判定の間にキックをまたいだりスローの倍率が変わったりしても、踏み込み時点で判定する。
    const lagMs = e.source === 'sensor' ? Math.max(0, SM.feet[e.foot].lastDataAt - e.t) : 0;
    const impact = diveTiming(t, lagMs / 1000 * G.timeScale);
    SM.deferStomp(e, () => {
      if (G.turn === t && G.screen === 'play' && (G.phase === 'cpuRun' || G.phase === 'fly') && !notesOpen()) playerDive(e.foot === 0 ? 1 : -1, false, impact);
    });
  }
}
function diveTiming(t, lag = 0) {
  // tau はキックからの経過秒。助走中はキックまでの時間を負の値で持つ。
  const tau = G.phase === 'cpuRun' ? t.cpuT - T.cpuImpact : (t.launched ? ball.t : 0);
  return { startT: G.simT - lag, tau: tau - lag };
}
function toggleNotes(writing) {
  SM.pauseInput(writing);
  armRestart(!writing && (G.screen === 'title' || G.screen === 'result'));
}
/** 足踏みの着地で出た角速度の山（共通入力層がキックにしなかったもの）。実機でしきい値を合わせるために値を出す。 */
function onKickRejected(e) {
  if (notesOpen()) return;
  logKick('rejected', e);
  html($('dock-last'), `足踏みと判定（シュートにしない）: ${Math.round(e.peakDps || 0)} dps · ${(e.g || 0).toFixed(1)} G · 足の回転 ${Math.round(e.turnDeg || 0)}°`);
}
function onJump() {
  if (notesOpen()) return;
  const t = G.turn;
  if (G.screen !== 'play' || !t || t.role !== 'save') return;
  if (G.phase === 'fly' || (G.phase === 'cpuRun' && T.cpuImpact - t.cpuT <= 0.2)) playerDive(0, true);
}
function bindInput() {
  SM.on('kick', onKick);
  SM.on('kickRejected', onKickRejected);
  SM.on('stomp', onStomp);
  SM.on('hop', (e) => { if (e.both) onJump(); });
  SM.on('toeUp', onJump);
  window.addEventListener('keydown', (e) => {
    if (window.PlaytestNotes && PlaytestNotes.isOpen()) return;      // メモ欄に字を打ってもゲームは反応しない
    if (e.target && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
    const k = e.code;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k)) e.preventDefault();
    if (e.repeat) return;
    audio.resume();
    keys[k] = true;
    G.lastKeyT = G.time;
    if (k === 'Escape') { if (G.screen !== 'title') toTitle(); return; }
    if (G.screen === 'title') {
      if (k === 'Enter' || k === 'Space') startGame();
      else if (k === 'KeyM') setMode(mode === 'pk' ? 'fk' : 'pk');
      return;
    }
    if (G.screen === 'result') { if ((k === 'Enter' || k === 'Space') && G.screenT > 1.2) startGame(); return; }
    if (G.screen !== 'play' || !G.turn) return;
    if (G.turn.role === 'kick') {
      if (G.phase !== 'aim') return;
      if ((k === 'Space' || k === 'KeyF') && !charge.on) { charge.on = true; charge.t0 = G.time; charge.v = 0; charge.foot = k === 'Space' ? 1 : 0; }
      else if (k === 'KeyS') { stompFoot ^= 1; SM.emit('stomp', { foot: stompFoot, g: 3 }); }
    } else if (k === 'ArrowLeft') SM.emit('stomp', { foot: 0, g: 3 });
    else if (k === 'ArrowRight') SM.emit('stomp', { foot: 1, g: 3 });
    else if (k === 'ArrowUp') SM.emit('hop', { foot: 0, both: true, g: 3 });
  });
  window.addEventListener('keyup', (e) => {
    if (window.PlaytestNotes && PlaytestNotes.isOpen()) return;
    const k = e.code;
    keys[k] = false;
    if ((k === 'Space' || k === 'KeyF') && charge.on) {
      charge.on = false;
      if (G.screen === 'play' && G.phase === 'aim' && G.turn.role === 'kick' && (k === 'Space') === (charge.foot === 1)) {
        SM.emit('kick', { foot: charge.foot, power: Math.max(0.15, charge.v), aim: aim.x, height: aim.h, loft: aim.h * 0.6, curve: (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) });
      }
    }
  });
  $('start-btn').addEventListener('click', () => { audio.resume(); startGame(); });
  $('retry-btn').addEventListener('click', () => startGame());
  $('title-btn').addEventListener('click', () => toTitle());
  $('swap-btn').addEventListener('click', () => { setMode(mode === 'pk' ? 'fk' : 'pk'); startGame(); });
  for (const b of document.querySelectorAll('.mode-btn')) b.addEventListener('click', () => { audio.resume(); audio.blip(); setMode(b.dataset.mode); });
  $('btn-sound').addEventListener('click', () => {
    audio.resume(); audio.setMuted(!audio.muted);
    $('btn-sound').classList.toggle('off', audio.muted);
    $('btn-sound').innerHTML = audio.muted ? '<i class="bi bi-volume-mute-fill"></i>' : '<i class="bi bi-volume-up-fill"></i>';
  });
  $('btn-fullscreen').addEventListener('click', () => { if (document.fullscreenElement) document.exitFullscreen(); else stage.requestFullscreen?.().catch(() => {}); });
  window.addEventListener('pointerdown', () => audio.resume(), { passive: true });
  // 調整パネル
  for (const key of ['kickDps', 'kickMaxDps', 'stompG', 'kickGuardMs', 'kickSwingDeg']) {
    const s = $('s-' + key), v = $('v-' + key);
    if (!s || !v) continue;
    s.value = settings[key]; txt(v, String(settings[key]));
    s.addEventListener('input', () => { settings[key] = Number(s.value); txt(v, String(settings[key])); applySettings(); });
  }
  for (const key of ['flipAim', 'curveOn', 'flipCurve']) {
    const c = $('c-' + key);
    c.checked = !!settings[key];
    c.addEventListener('change', () => { settings[key] = c.checked; applySettings(); });
  }
}

// ------------------------------------------------------------------------------------------
// デモ（自動プレイ）: キーボードと同じ経路（SuperMotion.emit）で遊ぶ
const DEMO_KICKS = [
  { aim: 0.66, h: 0.84, power: 0.84, curve: 0.25, foot: 1, stomps: 3 },
  { aim: -0.62, h: 0.1, power: 0.72, curve: 0, foot: 0, stomps: 2 },
  { aim: 0.2, h: 0.55, power: 0.97, curve: -0.35, foot: 1, stomps: 3 },
  { aim: -0.68, h: 0.88, power: 0.8, curve: 0.3, foot: 1, stomps: 3 },
  { aim: 0.55, h: 0.28, power: 0.9, curve: 0, foot: 0, stomps: 1 },
];
function demoUpdate(dt) {
  if (G.screen === 'title') { if (G.ready && G.screenT > (FAST ? 0.8 : 3.2)) startGame(); return; }
  if (G.screen !== 'play' || !G.turn) return;
  const t = G.turn;
  if (t.role === 'kick' && G.phase === 'aim') {
    const plan = t.demo || (t.demo = mode === 'fk'
      ? { aim: (t.spot.x >= 0 ? -1 : 1) * 0.6, h: 0.86, power: 0.78, curve: (t.spot.x >= 0 ? -1 : 1) * 0.55, foot: 1, stomps: 3 }
      : DEMO_KICKS[(G.stats.kicks) % DEMO_KICKS.length]);
    aim.x += clamp(plan.aim - aim.x, -1.7 * dt, 1.7 * dt);
    aim.h += clamp(plan.h - aim.h, -1.5 * dt, 1.5 * dt);
    G.lastKeyT = G.time;
    const t0 = FAST ? 0.25 : 0.8, gap = FAST ? 0.2 : 0.44;
    while (t.demoStomps < plan.stomps && G.phaseT > t0 + t.demoStomps * gap) { SM.emit('stomp', { foot: t.demoStomps % 2, g: 3 }); t.demoStomps++; }
    const tk = t0 + plan.stomps * gap + (FAST ? 0.05 : 0.2);
    if (G.phaseT > tk && !charge.on && !t.demoKicked) { charge.on = true; charge.t0 = G.time - 0.9 * Math.max(0, plan.power - 0.45); charge.foot = plan.foot; }
    if (charge.on && charge.v >= plan.power - 0.01 && !t.demoKicked) {
      t.demoKicked = true; charge.on = false;
      SM.emit('kick', { foot: plan.foot, power: plan.power, aim: aim.x, height: aim.h, loft: aim.h * 0.6, curve: plan.curve });
    }
  }
  if (t.role === 'save' && G.phase === 'fly' && !t.demoDived && ball.t > t.demoReact) {
    t.demoDived = true;
    const side = Math.sign(t.cross.x) || 1;
    const correct = rng() < 0.8;
    SM.emit('stomp', { foot: (side > 0) === correct ? 0 : 1, g: 3 });
  }
}

// ------------------------------------------------------------------------------------------
// シミュレーション
const env = { keeper: null, time: 0, walls: null, allowCatch: true };
let trailTick = 0;
function stepSim(sdt) {
  const t = G.turn;
  const k = t.role === 'kick' ? cpuK : myK;
  let remain = sdt;
  while (remain > 1e-7) {
    const h = Math.min(remain, 1 / 240);
    remain -= h;
    G.simT += h;
    if (ball.state === 'fly') {
      env.keeper = k; env.time = G.simT; env.walls = walls;
      S.stepBall(ball, h, env, onBallEvent);
      if (++trailTick % 3 === 0) fx.trail.push(ball.x, ball.y, ball.z);
    }
  }
  if (ball.state === 'held') {
    S.keeperPose(k, G.simT, kp);
    ball.x = kp.hx; ball.y = Math.max(BALL_R, kp.hy); ball.z = k.z + (k === myK ? 0.6 : 0.2);
  }
  if (ball.state === 'fly' && ball.z < 0.6 && ball.z > -3 && Math.abs(ball.x) < GOAL.halfW + 1 && ball.y < GOAL.h + 1) world.net.push(ball, BALL_R, ball.inGoal);
  fx.ball.sync(ball, sdt);
}

// ------------------------------------------------------------------------------------------
// 場面ごとの更新
function updatePlay(dt, sdt) {
  G.phaseT += dt;
  const t = G.turn;
  stepSim(sdt);
  let tsTarget = 1;
  switch (G.phase) {
    case 'intro':
      if (G.phaseT > T.intro) {
        hideRole();
        audio.whistle();
        if (t.role === 'kick') {
          if (ext.still()) SM.calibrate();
          el['kick-panel'].classList.add('on');
          setPhase('aim');
        } else { el['save-guide'].classList.add('on'); setPhase('cpuRun'); }
      }
      break;
    case 'aim': {
      if (t.runup > 0 && G.time - t.lastStomp > 1.6) { t.runup--; t.lastStomp = G.time; }
      aim.x = clamp(aim.x + ((keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0)) * 0.95 * dt, -1, 1);
      aim.h = clamp(aim.h + ((keys.ArrowUp ? 1 : 0) - (keys.ArrowDown ? 1 : 0)) * 0.9 * dt, 0, 1);
      if (charge.on) charge.v = clamp((G.time - charge.t0) / 0.9, 0, 1);
      audio.setChant(true, t.runup / 3);
      excite(0.5 + t.runup * 0.12, 0.03 + t.runup * 0.02, 0.55 + t.runup * 0.15);
      const sensor = SM.anyConnected();
      const showRet = !sensor || G.time - G.lastKeyT < 4;
      fx.reticle.set(aim.x * 4.6, 0.3 + aim.h * 2.25, showRet, charge.v);
      html(el.prompt, sensor
        ? (t.runup >= 3 ? '<b>いまだ！足を振り抜け！</b>' : '足踏みで助走をためて → <b>足を振ってシュート！</b>')
        : '<kbd>←</kbd><kbd>→</kbd><kbd>↑</kbd><kbd>↓</kbd> 狙い　<kbd>S</kbd> 助走　<b><kbd>SPACE</kbd> 長押し → 離してシュート</b>');
      break;
    }
    case 'swing':
      t.swingT += dt;
      t.swingK = clamp(t.swingT / t.swingDur, 0, 1);
      if (t.swingT >= t.swingDur) launchKick();
      break;
    case 'cpuRun':
      t.cpuT += sdt;
      excite(0.4, 0.03, 0.3);
      if (t.cpuT >= T.cpuImpact) launchCpu();
      break;
    case 'fly':
      if (t.role === 'kick') { if (!FAST && ball.z < 3.6 && ball.vz < 0 && ball.state === 'fly') tsTarget = 0.5; }
      else {
        tsTarget = SLOW_SAVE;
        const c = t.cross, rem = c.t - ball.t;
        // 正面の球は反射で止める
        if (myK.commitT === Infinity && Math.abs(c.x) < 0.7 && c.y < 2.35 && rem < 0.16 && rem > 0) { S.keeperCommit(myK, G.simT, c.x, c.y, 0.11); t.diveRemain = 0; }
      }
      if (!t.outcome) {
        if (ball.state !== 'fly' && ball.state !== 'held') finalize();
        else if (ball.t > 4.2) finalize();
        else if (t.touchT >= 0 && G.simT - t.touchT > 0.85) finalize();
      }
      break;
    case 'outcome': {
      const dur = t.outcome === 'goal' && t.role === 'kick' ? T.outGoal : (t.role === 'save' && t.outcome === 'saved' ? T.outGoal : T.out);
      if (t.role === 'save' && G.phaseT < 0.3) tsTarget = SLOW_SAVE;
      if (G.phaseT > dur) {
        const wantReplay = !FAST && t.replay && ((t.role === 'kick' && t.outcome === 'goal') || (t.role === 'save' && t.outcome === 'saved' && myK.commitT !== Infinity));
        if (wantReplay) startReplay(); else { hideBanner(); setPhase('next'); }
      }
      break;
    }
    case 'replay': {
      tsTarget = 0.3;
      const done = (ball.crossed && ball.t - ball.crossed.t > 0.42) || (G.replayTouch >= 0 && G.simT - G.replayTouch > 0.5) || ball.state !== 'fly' || G.phaseT > 5;
      if (done && G.phaseT > 1.2) endReplay();
      break;
    }
    case 'next':
      G.fadeTarget = 1;
      if (G.phaseT > 0.3) { G.fadeTarget = 0; hideBanner(); nextTurn(); }
      break;
    default: break;
  }
  if (G.phase !== 'replay' && G.phase !== 'next') G.timeScale += (tsTarget - G.timeScale) * (1 - Math.exp(-16 * dt));
  if (G.phase !== 'aim') audio.setChant(false);
  updateFigures(dt);
  updateGameCamera(dt);
  updateKickHud();
}
function updateKickHud() {
  const t = G.turn;
  const pips = el.runup.querySelectorAll('i');
  pips.forEach((p, i) => p.classList.toggle('on', i < t.runup));
  el.runup.classList.toggle('full', t.runup >= 3);
  el['power-fill'].style.width = (charge.v * 100).toFixed(1) + '%';
}

let shoeGlow = 0;
function updateFigures(dt) {
  const t = G.turn;
  const time = G.time;
  const since = t.launched && t.replay ? G.simT - t.replay.simT0 : 0;      // 蹴ってからの時間（sim）
  const followU = (s) => clamp(KICK_IMPACT_U + (s / 0.5) * (1 - KICK_IMPACT_U), 0, 1);
  // ORPHE のシューズのソール: 助走ゲージと溜めに合わせてうっすら光り、蹴った瞬間に強く光って消える（SUPER SHOT は金色）
  let glow = 0, gold = false;
  if (G.screen === 'play' && t.role === 'kick' && G.phase !== 'replay') {
    if (!t.launched) { glow = (t.runup / 3) * 0.7 + charge.v * 0.45; gold = t.runup >= 3; }
    else { glow = Math.max(0, 1 - since / 0.7) * (t.sup ? 1.6 : 0.9); gold = !!t.sup; }
  }
  shoeGlow += (glow - shoeGlow) * (1 - Math.exp(-12 * dt));
  me.setShoeGlow(shoeGlow * 1.5, gold ? [1.0, 0.7, 0.2] : [0.13, 0.89, 1.0]);
  if (G.phase === 'result') {
    if (G.result.win) poseCelebrate(P, time); else if (mode === 'pk' && G.you < G.cpu) poseDejected(P, time); else poseFist(P, G.screenT % 3.5);
    me.place(1.9, 0, 11.6, faceDir(-0.2, 1));
    me.apply(P);
    return;
  }
  if (t.role === 'kick') {
    // ---- 自分の選手
    const READY_SIDE = -0.2;                       // 構えはボールの左後ろ
    let back = 0.56, side = READY_SIDE;
    const kickSide = t.foot === 1 ? -0.13 : 0.13;
    if (G.phase === 'replay') {
      poseKick(P, followU(ball.t), t.foot);
      back = 0.42; side = kickSide;
    } else if (G.phase === 'swing') {
      poseKick(P, lerp(t.swingU0, KICK_IMPACT_U, t.swingK), t.foot);
      back = 0.56 - 0.14 * t.swingK; side = lerp(READY_SIDE, kickSide, t.swingK);
    } else if (t.launched) {
      poseKick(P, followU(since), t.foot);
      back = 0.42; side = kickSide;
      if (t.outcome) {
        const ot = time - t.outcomeAt;
        if (t.outcome === 'goal') poseCelebrate(PA, ot); else poseDejected(PA, ot);
        lerpPose(P, P, PA, smooth(ot / 0.4));
      }
    } else {
      poseReady(P, time, charge.v * 0.8);
      if (charge.v > 0.02) { poseKick(PA, 0.3, charge.foot); lerpPose(P, P, PA, smooth(charge.v) * 0.85); }
      const sinceStep = time - t.stepT;
      if (sinceStep < 0.3) {
        // 足踏み: その場で 1 歩
        const u = sinceStep / 0.3;
        poseRun(PB, (t.stepFoot === 0 ? 0 : Math.PI) + u * Math.PI, 0.75, 0.1);
        lerpPose(P, P, PB, Math.sin(u * Math.PI) * 0.9);
      }
    }
    me.place(t.spot.x - t.dir.x * back + t.right.x * side, 0, t.spot.z - t.dir.z * back + t.right.z * side, faceDir(t.dir.x, t.dir.z));
    me.apply(P);
    // ---- 相手のキーパー
    const waiting = !t.launched;
    t.sway = lerp(t.sway || 0, waiting ? Math.sin(time * 1.9) * 0.32 : 0, 1 - Math.exp(-(waiting ? 4 : 30) * dt));
    S.keeperPose(cpuK, G.simT, kp);
    applyKeeper(cpuKeeper, kp, time, { tense: waiting ? 0.25 + charge.v * 0.6 : 0.6, wave: waiting && G.phase === 'aim' ? 0.7 : 0, sway: t.sway });
    // ---- 壁
    if (walls) {
      walls.forEach((w, i) => {
        const j = t.launched ? S.wallJump(ball.t, w.phase) : 0;
        poseWall(P, time, j / 0.3, i);
        wallFigs[i].place(w.x, j, w.z, faceDir(t.spot.x - w.x, t.spot.z - w.z));
        wallFigs[i].apply(P);
      });
    }
  } else {
    // ---- 相手のキッカー（助走 → キック）
    const bx = t.spot.x, bz = t.spot.z;
    const kStart = T.cpuImpact - KICK_IMPACT_U * T.kickDur;
    const standX = bx - 0.12, standZ = bz + 0.42;
    const fromX = bx - 1.5, fromZ = bz + 3.7;
    const goalYaw = faceDir(0, -1);
    if (G.phase === 'replay') {
      poseKick(P, followU(ball.t), 1);
      cpuKicker.place(standX, 0, standZ, goalYaw);
    } else if (t.launched) {
      poseKick(P, clamp(KICK_IMPACT_U + since / T.kickDur, 0, 1), 1);
      if (t.outcome) {
        const ot = time - t.outcomeAt;
        if (t.outcome === 'goal') poseCelebrate(PA, ot); else poseDejected(PA, ot);
        lerpPose(P, P, PA, smooth(ot / 0.4));
      }
      cpuKicker.place(standX, 0, standZ, goalYaw);
    } else if (t.cpuT < 0.2) {
      poseReady(P, time, 0.2);
      cpuKicker.place(fromX, 0, fromZ, faceDir(standX - fromX, standZ - fromZ));
    } else if (t.cpuT < kStart) {
      const u = (t.cpuT - 0.2) / (kStart - 0.2);
      const s = u * u * (3 - 2 * u) * 0.5 + u * 0.5;
      poseRun(P, t.cpuT * 10.5, 0.55 + 0.45 * u, 0.16);
      cpuKicker.place(lerp(fromX, standX, s), 0, lerp(fromZ, standZ, s), faceDir((standX - fromX) * (1 - u * 0.8), standZ - fromZ));
    } else {
      poseKick(P, clamp((t.cpuT - kStart) / T.kickDur, 0, 1), 1);
      cpuKicker.place(standX, 0, standZ, goalYaw);
    }
    cpuKicker.apply(P);
    // ---- 自分（キーパー。リプレイのときだけ人形を出す）
    if (myKeeper.group.visible) { S.keeperPose(myK, G.simT, kp); applyKeeper(myKeeper, kp, time, { tense: 0.5 }); }
  }
}

const _h = new THREE.Vector3(), _l = new THREE.Vector3(), _r = new THREE.Vector3(), _f = new THREE.Vector3(), _look = new THREE.Vector3();
function updateGameCamera(dt) {
  const t = G.turn;
  const bx = t.spot.x, bz = t.spot.z;
  if (t.role === 'kick') {
    const d = t.dir, r = t.right;
    const baseX = bx - d.x * 7.6 + r.x * 1.9, baseZ = bz - d.z * 7.6 + r.z * 1.9;
    if (G.phase === 'intro' || G.phase === 'aim' || G.phase === 'swing') {
      const sw = Math.sin(G.time * 0.4) * 0.15;
      camT.pos.set(baseX + sw, 2.15 - charge.v * 0.2, baseZ);
      camT.look.set(bx * 0.25 + 0.5 + aim.x * 0.5, 0.6, 0);
      camT.fov = 38 - charge.v * 3 - t.runup * 0.6; camT.k = 3.5; camT.roll = 0;
    } else if (G.phase === 'fly') {
      const prog = clamp(1 - ball.z / Math.max(1, bz), 0, 1);
      camT.pos.set(lerp(baseX, ball.x * 0.35 + r.x * 0.6, prog * 0.75), lerp(2.15, 1.9, prog), lerp(baseZ, Math.max(6.2, bz * 0.5 + 1.5), prog * 0.85));
      camT.look.set(lerp(bx * 0.25 + 0.5, ball.x * 0.8, 0.75), clamp(0.5 + ball.y * 0.45, 0.7, 2.4), Math.min(0, ball.z) * 0.5);
      camT.fov = 37; camT.k = 5.5;
    } else if (G.phase === 'outcome') {
      if (t.outcome === 'goal') {
        camT.pos.set(baseX * 0.75 + r.x * 0.4, 2.3 + G.phaseT * 0.12, Math.max(8.5, baseZ - 1.4 - G.phaseT * 0.25));
        camT.look.set(bx * 0.4, 2.6 + G.phaseT * 0.5, -4);
        camT.fov = 44; camT.k = 2.2;
      } else {
        camT.pos.set(lerp(baseX, ball.x * 0.3, 0.3), 2.3, Math.max(7.5, baseZ - 3));
        camT.look.set(clamp(ball.x, -6, 6) * 0.6, 1.0, Math.max(-2, Math.min(ball.z, 3)));
        camT.fov = 38; camT.k = 2.5;
      }
    } else if (G.phase === 'replay') {
      const c = t.replay.cross || ball.crossed || t.cross || { x: 0, y: 1 };
      const sx = c.x >= 0 ? -1 : 1;
      camT.pos.set(clamp(c.x * 0.45, -2.2, 2.2) + sx * 1.7, 0.55 + c.y * 0.25, -3.5 + G.phaseT * 0.12);
      camT.look.set(lerp(c.x, ball.x, 0.5), lerp(c.y * 0.8 + 0.3, ball.y, 0.5), 0.6);
      camT.fov = 50; camT.k = 6;
    }
  } else {
    // 一人称（キーパー）
    S.keeperPose(myK, G.simT, kp);
    const e = kp.e;
    if (G.phase === 'replay') {
      const s = t.diveSide >= 0 ? 1 : -1;
      camT.pos.set(-s * 4.4 + kp.cx * 0.3, 1.0, 5.4 - G.phaseT * 0.15);
      camT.look.set(lerp(kp.cx, ball.x, 0.4), 1.05, 0.4);
      camT.fov = 40; camT.k = 6; camT.roll = 0;
      return;
    }
    const CAM_Z = 0.08, HAND_Z = myK.z + 0.46;
    const reach = Math.min(0.62, Math.hypot(kp.hx - kp.cx, kp.hy - kp.cy) * 0.55);
    const stepBob = Math.max(0, 1 - (G.time - t.stepT) / 0.25) * 0.05;
    // 結果が出たら起き上がる（視界を水平に戻す）
    const rec = t.outcome ? smooth((G.time - t.outcomeAt - 0.3) / 0.8) : 0;
    let hx = kp.cx, hy = 1.62 - stepBob;
    if (e > 0) {
      hx = lerp(kp.cx + kp.ax * reach, kp.cx * 0.5, rec);
      hy = lerp(Math.max(0.5, kp.cy + kp.ay * reach + 0.1), 1.55, rec);
    }
    _h.set(hx, hy, CAM_Z);
    camT.pos.copy(_h);
    const flying = ball.state === 'fly' && ball.z > myK.z - 0.2 && !ball.inGoal && !t.outcome;
    if (!t.launched) _look.set(bx * 0.5 + (cpuKicker.group.position.x - bx) * 0.3, 1.05, bz);
    else if (flying) _look.set(lerp(bx, ball.x, 0.5), lerp(1.0, ball.y, 0.5), lerp(bz, ball.z, 0.5));
    else if (ball.state === 'held') _look.set(ball.x * 0.6, 1.0, bz);
    else if (t.outcome && t.outcome !== 'goal' && ball.z > 1.5) _look.lerp(_f.set(clamp(ball.x, -9, 9), Math.max(0.5, ball.y), Math.min(ball.z, 14)), 1 - Math.exp(-4 * dt));
    else if (t.outcome) _look.lerp(_f.set(bx, 1.05, bz), 1 - Math.exp(-3 * dt));
    camT.look.copy(_look);
    camT.fov = 64 - e * 4 * (1 - rec); camT.k = e > 0 && rec < 0.05 ? 16 : 6;
    camT.roll = e > 0 ? Math.atan2(kp.ax, kp.ay) * 0.28 * smooth(Math.min(1, e * 1.5)) * (1 - rec) : 0;
    // グローブ
    if (e > 0 && rec < 1) {
      const px = -kp.ay, py = kp.ax;
      _l.set(kp.hx + px * 0.11, kp.hy + py * 0.11, HAND_Z);
      _r.set(kp.hx - px * 0.11, kp.hy - py * 0.11, HAND_Z);
      if (_l.x < _r.x) { const tx = _l.x, ty = _l.y; _l.x = _r.x; _l.y = _r.y; _r.x = tx; _r.y = ty; }
      _f.set(kp.ax, kp.ay + 0.3, 0.1);
      if (rec > 0) {
        const pump = t.outcome === 'saved' ? 0.1 + 0.05 * Math.sin(G.time * 11) : -0.08;
        _l.lerp(_look.set(hx + 0.27, hy - 0.3 + pump, HAND_Z + 0.1), rec); _r.lerp(_look.set(hx - 0.27, hy - 0.3 + pump, HAND_Z + 0.1), rec);
        _f.lerp(_look.set(0, 1, 0.12), rec);
        _look.copy(camT.look);
      }
    } else {
      const bob = Math.sin(G.time * 4.2) * 0.015 - stepBob;
      const up = t.outcome === 'saved' ? 0.1 + 0.05 * Math.sin(G.time * 11) : (t.launched && !t.outcome ? 0.05 : 0);
      _l.set(hx + 0.27, hy - 0.3 + bob + up, HAND_Z + 0.1);
      _r.set(hx - 0.27, hy - 0.3 - bob + up, HAND_Z + 0.1);
      _f.set(0, 1, 0.12);
    }
    // 画面の左 = +x。hands[0]（sx = -1）は、+z を向くカメラから見て右手になる
    _h.y -= 0.24; _h.z += 0.34;
    gloves.update(_h, _r, _l, _f, 1 - Math.exp(-22 * dt));
  }
}

function updateTitle(dt) {
  const t = G.turn, time = G.time;
  updatePractice(dt);
  if (!practice.on) fx.ball.sync(ball, 0);
  updateFigures(dt);
  if (exhibit) exhibit.update(dt, time, SM.feet);
  const a = 0.85 * Math.sin(time * 0.11);
  camT.pos.set(3.5 + Math.sin(a) * 6.5, 2.6 + 0.7 * Math.sin(time * 0.07), 19 + Math.cos(a) * 2.5);
  camT.look.set(-4.2, 2.4, 0);
  camT.fov = 42; camT.k = 2; camT.roll = 0;
  void t;
}
function updateCountdown(dt) {
  const t = G.turn;
  fx.ball.sync(ball, 0);
  updateFigures(dt);
  // 最初のターンのカメラへ寄っていく
  if (t.role === 'kick') {
    camT.pos.set(t.spot.x - t.dir.x * 7.5 + t.right.x * 1.35, 3.2, t.spot.z - t.dir.z * 7.5 + t.right.z * 1.35);
    camT.look.set(t.spot.x * 0.25, 1.2, 0); camT.fov = 40; camT.k = 1.6;
  }
  const step = Math.floor(G.screenT / T.count);
  if (step !== G.countStep) {
    G.countStep = step;
    const n = el['countdown-number'];
    if (step < 3) {
      txt(n, String(3 - step)); n.classList.remove('pop'); void n.offsetWidth; n.classList.add('pop');
      replayAnim(el['count-loop'], 'pop', 'burst');      // ループのマークが数字のたびに締まる
      audio.beep(false);
      if (step === 2) SM.calibrate();           // 静止しているあいだに傾きと向きのゼロ点を取る
    } else if (step === 3) {
      txt(n, 'KICK OFF'); n.classList.remove('pop'); void n.offsetWidth; n.classList.add('pop');
      replayAnim(el['count-loop'], 'burst', 'pop');      // KICK OFF で広がって消える
      txt(el['countdown-caption'], '');
      audio.beep(true);
    } else {
      txt(el['countdown-caption'], 'そのまま静止 / STAND STILL');
      setScreen('play');
      startTurn();
    }
  }
}
function updateResult(dt) {
  const r = G.result, time = G.time;
  fx.ball.sync(ball, 0);
  updateFigures(dt);
  const a = Math.sin(time * 0.16);
  camT.pos.set(0.9 + a * 0.35, 1.3 + 0.1 * Math.sin(time * 0.23), 17.6);
  camT.look.set(-3.4, 5.0, 0);
  camT.fov = 46; camT.k = 2; camT.roll = 0;
  if (r.win) {
    r.fw -= dt;
    if (r.fw <= 0) { r.fw = 0.5 + Math.random() * 0.9; fx.firework((Math.random() - 0.5) * 60, 36 + Math.random() * 12, -46 - Math.random() * 12); }
  }
}

// ------------------------------------------------------------------------------------------
// センサーの確認パネル
function updateDock(dt) {
  const now = performance.now();
  for (let i = 0; i < 2; i++) {
    const f = SM.feet[i];
    const live = f.connected && now - f.lastDataAt < 1500;
    $('dock-row-' + i).classList.toggle('connected', live);
    txt($('dock-state-' + i), live ? '接続中' : '未接続');
    meterVirtual[i] = Math.max(0, meterVirtual[i] - dt * 2.2);
    const v = live ? clamp(f.gyroMag / SM.th.kickMaxDps, 0, 1) : meterVirtual[i];
    const m = $('meter-' + i);
    m.firstElementChild.style.width = (v * 100).toFixed(0) + '%';
    m.children[1].style.left = ((SM.th.kickDps / SM.th.kickMaxDps) * 100).toFixed(1) + '%';
  }
}

// ------------------------------------------------------------------------------------------
// メインループ
let lastNow = performance.now();
let pixelRatio = DEBUG_PR || Math.min(window.devicePixelRatio || 1, LOW ? 1 : 1.5);
const perf = { acc: 0, n: 0 };
function resize() {
  const w = stage.clientWidth || window.innerWidth, h = stage.clientHeight || window.innerHeight;
  camera.aspect = w / h; camera.updateProjectionMatrix();
  fx.setSize(w, h, pixelRatio);
}
const dbgPerf = { raw: 0, js: 0, n: 0 };
function frame(now) {
  requestAnimationFrame(frame);
  const raw = (now - lastNow) / 1000;
  lastNow = now;
  dbgPerf.raw = raw; dbgPerf.n++;
  // 改善メモを開いているあいだはゲームを止める（押しっぱなしのキーとパワーの溜めは捨てる）
  const writing = notesOpen();
  if (writing !== G.notes) {
    G.notes = writing;
    if (writing) { for (const k of Object.keys(keys)) keys[k] = false; charge.on = false; charge.v = 0; audio.setChant(false); }
  }
  if (G.paused || writing) return;
  const _t0 = performance.now();
  const dt = Math.min(Math.max(raw, 0), DEMO ? 0.25 : 0.1);
  G.time += dt; G.screenT += dt;
  ext.sample(now);
  if (DEMO) demoUpdate(dt);
  let ts = G.timeScale;
  if (G.hitStop > 0) { G.hitStop -= dt; ts = 0.03; }
  const sdt = dt * ts;
  if (G.screen === 'title') updateTitle(dt);
  else if (G.screen === 'countdown') updateCountdown(dt);
  else if (G.screen === 'play') updatePlay(dt, sdt);
  else if (G.screen === 'result') updateResult(dt);

  // HUD の共通部分
  G.shownScore += (G.score - G.shownScore) * (1 - Math.exp(-7 * dt));
  if (G.score - G.shownScore < 1) G.shownScore = G.score;
  txt(el['hud-score'], fmt(G.shownScore));
  if (gainTimer > 0) { gainTimer -= dt; if (gainTimer <= 0) el['hud-gain'].classList.remove('on'); }
  G.flash = Math.max(0, G.flash - dt * 2.4);
  el.flash.style.opacity = G.flash.toFixed(3);
  G.fade += (G.fadeTarget - G.fade) * (1 - Math.exp(-(G.fadeTarget > G.fade ? 16 : 7) * dt));
  el.fade.style.opacity = G.fade < 0.004 ? '0' : G.fade.toFixed(3);
  updateDock(dt);
  updateGateHint();

  audio.setCrowd(G.crowd ?? 0.3);
  audio.update(dt);
  fx.post.slow = clamp(1 - ts, 0, 1) * (G.hitStop > 0 ? 0 : 1);
  fx.trail.update(camera, fx.ball.fire > 0.1 ? 0.085 : 0.055, Math.max(sdt, dt * 0.3));
  world.update(sdt > 0 ? Math.max(sdt, dt * 0.25) : dt * 0.25);
  fx.update(Math.max(sdt, dt * 0.3), dt);
  applyCamera(dt);
  world.preRender(camera);
  fx.render();
  dbgPerf.js = performance.now() - _t0;

  // 解像度の自動調整（高品質のみ。デモ中は固定）
  if (!LOW && !DEMO) {
    perf.acc += raw; perf.n++;
    if (perf.n >= 90) {
      const avg = perf.acc / perf.n; perf.acc = 0; perf.n = 0;
      if (avg > 1 / 42 && pixelRatio > 1) { pixelRatio = Math.max(1, pixelRatio - 0.25); resize(); }
    }
  }
}

// ------------------------------------------------------------------------------------------
// ORPHE のロゴ（タイトルの上・リザルトの下・リプレイの黒帯）と、カウントダウンのループのマーク
const EXHIBIT = { x: 1.75, z: 11.5 };             // タイトルの展示の位置（ボールは x = 0, z = 11）
function initBrandUi() {
  for (const img of document.querySelectorAll('img[data-orphe-logo]')) {
    const url = logoURL({ part: img.dataset.orpheLogo || 'full', color: '#ffffff' });
    if (url) { img.src = url; img.hidden = false; }
  }
  const mark = logoURL({ part: 'mark', color: '#ffffff' });
  if (mark && el['count-loop']) el['count-loop'].style.backgroundImage = `url("${mark}")`;
}

// ------------------------------------------------------------------------------------------
// 起動
async function init() {
  // 看板・ビジョン・背番号は canvas に文字を描くので、先にフォントを読み込む
  try { await Promise.race([document.fonts.load('100px "Bebas Neue"'), new Promise((r) => setTimeout(r, 1800))]); } catch (e) { /* フォントなしでも続ける */ }
  world = createWorld({ scene, renderer, quality: LOW ? 'low' : 'high' });
  fx = createFx({ renderer, scene, camera, low: LOW });
  audio = createAudio();
  ext = createMotionExt(SM);
  fx.onFirework = () => audio.boom();

  me = new Figure({ number: '10', orpheShoes: true });           // 自分の選手は ORPHE のシューズを履く
  cpuKeeper = new Figure({ top: 0xff9a1f, trim: 0x15171c, shorts: 0x15171c, socks: 0xff9a1f, gloves: 0xf4f8ff, longSleeve: true, number: '1', numberColor: 0x15171c, skin: 0xc98f6a, hair: 0x0d0a08 });
  cpuKicker = new Figure({ top: 0xe3263a, trim: 0xffffff, shorts: 0xf4f6fa, socks: 0xe3263a, number: '9', skin: 0xb9805c, hair: 0x2a1a10, boots: 0xf2f2f2 });
  myKeeper = new Figure({ top: 0xb6ff3c, trim: 0x0a1020, shorts: 0x0a1020, socks: 0xb6ff3c, gloves: 0xf4f8ff, longSleeve: true, number: '1', numberColor: 0x0a1020, orpheShoes: true });
  for (let i = 0; i < 5; i++) {
    const w = new Figure({ top: 0xe3263a, trim: 0xffffff, shorts: 0xf4f6fa, socks: 0xe3263a, number: String(i + 2), skin: [0xd9a47f, 0xb9805c, 0x8a5a3c, 0xe2b48f, 0xc98f6a][i], hair: [0x1c1410, 0x2a1a10, 0x0d0a08, 0x6b4a2a, 0x1c1410][i] });
    wallFigs.push(w); scene.add(w.group);
  }
  gloves = createGloves();
  for (const h of gloves.hands) h.hand.scale.setScalar(0.85);
  gloves.armThickness = 0.6;
  scene.add(me.group, cpuKeeper.group, cpuKicker.group, myKeeper.group, gloves.group);
  // タイトルの展示: ボールの右に、ゆっくり回る ORPHE のシューズ（CORE をつなぐと実際の足の傾きどおりに動く）
  exhibit = createShoeExhibit();
  if (exhibit) { exhibit.group.position.set(EXHIBIT.x, 0, EXHIBIT.z); scene.add(exhibit.group); }
  initBrandUi();

  applySettings();
  if (SM.RESTART_HINT) txt($('retry-hint-text'), SM.RESTART_HINT);      // 「もう一度」の横の文は全ゲーム共通
  try { SM.connect({ placeholders: ['#toolkit_placeholder1', '#toolkit_placeholder2'], messageElement: $('ble-support-message') }); } catch (e) { console.warn('[SOCCER] CoreToolkit の初期化に失敗（キーボードで遊べます）', e); }
  bindInput();
  // 改善メモ（左上 = ホーム、右上 = CORE パネル、左下 = クレジットなので、右下に置く）
  if (Notes) { try { Notes.init({ game: 'SOCCER', title: 'SUPER VIRTUAL SOCCER', corner: 'bottom-right', onToggle: toggleNotes }); } catch (e) { console.warn('[SOCCER] 改善メモを初期化できませんでした', e); } }
  window.addEventListener('resize', resize);
  resize();
  G.ready = true;
  toTitle();
  requestAnimationFrame((now) => { lastNow = now; frame(now); });
}

// 画面確認・デバッグ用
window.__soccer = {
  perf: () => ({ rawMs: Math.round(dbgPerf.raw * 1000), jsMs: Math.round(dbgPerf.js), frames: dbgPerf.n, calls: renderer.info.render.calls, tris: renderer.info.render.triangles }),
  get dbg() { return { G, world, fx, gloves, scene, renderer, camera, restart }; },
  /** センサーの kick / kickRejected の直近の記録（実機でしきい値を合わせるとき用） */
  kickLog: () => kickLog.slice(),
  /** スタート／もう一度のゲートの状態（画面確認用） */
  gate: () => ({ armed: !!restart && restart.armed, ready: !!restart && restart.ready(), hits: gateUi.hits }),
  info: () => ({ screen: G.screen, phase: G.phase, role: G.turn && G.turn.role, round: G.turn && G.turn.round, outcome: G.turn && G.turn.outcome, score: G.score, you: G.you, cpu: G.cpu, ballZ: +ball.z.toFixed(2), ballState: ball.state, t: +G.time.toFixed(1) }),
  pause: (v) => { G.paused = !!v; lastNow = performance.now(); return G.paused; },
  /** spec: 'screen[:phase[:role[:outcome]]]'。opts.ballZ より手前にボールが来るまで／opts.after 秒たつまで待つ。 */
  waitFor(spec, opts = {}) {
    const [sc, ph, role, out] = spec.split(':');
    const t0 = performance.now();
    let hitAt = -1;
    return new Promise((res) => {
      const tick = () => {
        const t = G.turn || {};
        let ok = G.screen === sc && (!ph || G.phase === ph) && (!role || t.role === role) && (!out || t.outcome === out);
        if (ok && opts.ballZ !== undefined) ok = ball.z < opts.ballZ;
        if (ok && opts.after) { if (hitAt < 0) hitAt = G.time; ok = G.time - hitAt >= opts.after; } else if (!ok) hitAt = -1;
        if (ok || performance.now() - t0 > (opts.timeout || 240000)) { if (opts.pause) G.paused = true; res(window.__soccer.info()); } else setTimeout(tick, 15);
      };
      tick();
    });
  },
};

init().catch((e) => { console.error('[SOCCER] init failed', e); });
