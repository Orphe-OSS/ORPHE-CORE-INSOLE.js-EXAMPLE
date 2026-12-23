// main.js — SUPER VIRTUAL SURF「サンセット・ヒート」のゲーム本体。
//
// 1 ヒート = 波 3 本（ベスト 2 本の合計、20 点満点）。1 本の流れ:
//   ラインナップ（足踏みでパドル）→ テイクオフ（両足ジャンプ）→ オープンフェイス（つま先／かかとで上下、リップでエアー）
//   → バレル（チューブの中で姿勢をキープ）→ ファイナルセクション → キックアウト → ジャッジスコア
// スタンス（REGULAR / GOOFY）で、つま先とかかとのどちらが「登る」かが入れ替わる（下の「スタンス」を参照）。
//
// 座標は「波と一緒に動く枠」（wavemath.js と同じ）。サーファーの位置は (x, u) の 2 つで持つ。
//   x … カール（巻いているところ）の先頭からの距離。枠はピールの速さで +x に進むので、ライディング中 breakX は 0。
//   u … フェイスの高さ。0 = ボトム、1 = リップ。マイナスはボトムの手前の平らな海。
// 入力は SuperMotion（センサーもキーボードもデモも同じ経路）だけを読む。
import * as THREE from 'three';
import { WP, DEG, clamp, lerp, sstep, makeWaveState, facePoint, tubeCenter } from './wavemath.js';
import { Wave, makeWaterUniforms } from './wave.js';
import { createWorld, SUN_DIR, SUN_COL } from './world.js';
import { Surfer, newPose, poseRide, poseTube, poseAir, poseClaim, posePaddle, posePopup, poseSit } from './surfer.js';
import { createFx } from './fx.js';
import { AudioEngine } from './audio.js';
import { createUI } from './ui.js';
import { mountLogos, createBuoy, createShoeStage } from './brand.js';

const Q = new URLSearchParams(location.search);
const LOW = Q.get('quality') === 'low';
const DEMO = Q.get('demo') === '1';
const FAST = Q.get('fast') === '1';
const TS = FAST ? 0.45 : 1;                 // デモの早回し: 各区間の長さの倍率
const PR_LOCK = parseFloat(Q.get('pr')) || 0;

const SM = window.SuperMotion;
// 改善メモ（共通部品 ../assets/js/playtest-notes.js）。メモ欄を開いている間はゲームを止め、入力も読まない
const NOTES = window.PlaytestNotes || null;
const memoOpen = () => !!(NOTES && NOTES.isOpen());
const EXT = window.SurfMotionExt || { shape: (v) => v, toeFull: 1, heelFull: 1, deadzone: 0 };
const ui = createUI();
const audio = new AudioEngine();
const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
const ease = (k) => k * k * (3 - 2 * k);
const PI = Math.PI;

// ---------------------------------------------------------------- 調整する値（SPEC.md にも同じ表がある）
const TUNE = {
  approachSec: 6.2,        // 波が来るまで（パドルの時間）
  popBefore: 0.9,          // テイクオフの受付: 波が届く何秒前から
  popAfter: 1.0,           //                    届いてから何秒後まで（過ぎたら自動で LATE TAKE OFF）
  paddleGain: 0.13,        // 交互の足踏み 1 回でたまる量（同じ足の連続は 1/3）
  paddleDecay: 0.1,        // 1 秒あたりの減り
  paddleFull: 0.7,         // ここまでためれば満点
  maxHeading: 42 * DEG,    // いっぱいに傾けたときの進む向き（フェイスを登る角度）
  turnRate: 7.5,           // 向きが傾きに追いつく速さ [1/s]
  gravity: 7.0,            // フェイスを下るときの加速 [m/s²]
  climbLoss: 0.72,         // 登るときに失う速さの割合（1 より小さいので、上下に動くと加速＝パンピング）
  drag: 0.42,              // トリム速度に戻る強さ [1/s]
  airMinU: 0.72,           // これより上で、登りながら跳ぶとエアー
  landLean: 0.6,           // 着水のとき |傾き| がこれ未満ならクリーン
  caughtX: 1.6,            // カールにこれ以上近づくとつかまる [m]
  scoreK: 18,              // 生の得点 → 10 点満点への丸め（score = 10·(1 − e^(−raw/K))）
};
const WAVES = [
  { name: 'WARM-UP SET', ja: '肩ならしの波', grow: 0.88, peel: 7.8, open1: 10, barrel: 3.4, open2: 5.0, zoneHalf: 0.30, drain: 0.36 },
  { name: 'CLEAN SET', ja: 'きれいに割れる波', grow: 1.0, peel: 8.5, open1: 10, barrel: 4.6, open2: 5.5, zoneHalf: 0.26, drain: 0.42 },
  { name: 'BOMB SET', ja: '今日いちばんの大波', grow: 1.14, peel: 9.2, open1: 9.5, barrel: 6.0, open2: 6.0, zoneHalf: 0.23, drain: 0.48 },
];
const RANKS = [['S', 16.5], ['A', 13.5], ['B', 10], ['C', 6], ['D', -1]];
const BEST_KEY = 'supersurf.best', BOARD_KEY = 'supersurf.board', STANCE_KEY = 'supersurf.stance';

// ---------------------------------------------------------------- スタンス（REGULAR / GOOFY）
// 波はレフトのまま（どちらのスタンスでも同じ向きに走る）。
//   GOOFY（右足が前）  … 波に顔を向けるフロントサイド。つま先側で波を登る。
//   REGULAR（左足が前）… 波に背を向けるバックサイド。かかと側で波を登る（現実と同じ）。
// 物理と判定は「登る／下る」の 1 本の軸（R.L: + = 登る）のまま。スタンスは、足の傾き（R.toe: + = つま先側）との対応だけを入れ替える。
// 初期値は GOOFY（これまでと同じ「つま先で登る」）。選んだスタンスはこの端末に覚える（SUPER VIRTUAL SNOWBOARD と同じ）。
//   ・実機（CORE 3.0）で遊んで確かめてあるのは、この対応だけ。何も選ばない人の操作は、これまでと変わらない。
//   ・足の甲のセンサーでは、かかとを上げる動き（つま先側）のほうが大きく正確に出せる（motion-ext.js: つま先 18°・かかと 12.5°）。
//     登る・チューブで保つ・リップで跳ぶ、という主な操作がつま先側に来る。ジャンプの踏み切りも、足はつま先側に傾く。
//   REGULAR を初期値にするなら、ここと index.html の最初の表示（.on と「つま先／かかと」の文字）を入れ替える。
const DEFAULT_STANCE = 'goofy';
function loadStance() {
  const q = (Q.get('stance') || '').toLowerCase();          // 確認用: ?stance=goofy / ?stance=regular（この指定は保存しない）
  if (q === 'goofy' || q === 'regular') return q;
  try {
    const v = String(localStorage.getItem(STANCE_KEY) || '').replace(/"/g, '');
    if (v === 'goofy' || v === 'regular') return v;
  } catch { /* 保存できない環境 */ }
  return DEFAULT_STANCE;
}
let stance = loadStance();
/** つま先側の傾き（+）が「登る」なら +1、かかと側で登るなら −1 */
const climbSign = () => (stance === 'goofy' ? 1 : -1);
const upSide = () => (stance === 'goofy' ? 'つま先' : 'かかと');       // 波を登る側の呼び名
const downSide = () => (stance === 'goofy' ? 'かかと' : 'つま先');

// ---------------------------------------------------------------- 描画の用意
const canvas = document.getElementById('game-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(58, 16 / 9, 0.25, 12000);
const world = createWorld({ scene, renderer, low: LOW });
const waterU = makeWaterUniforms(world.skyTexture, SUN_DIR, SUN_COL);
const wave = new Wave({ uniforms: waterU, low: LOW });
scene.add(wave.group);
const surfer = new Surfer();
scene.add(surfer.root);
surfer.root.matrixAutoUpdate = false;
const fx = createFx({ renderer, scene, camera, low: LOW });
fx.setSun(SUN_DIR);
// ORPHE のモチーフ（brand.js）: ラインナップのマーカーブイと、タイトルの「浜辺に脱いだシューズ」。共通部品が無ければ null
const buoy = createBuoy();
if (buoy) { buoy.group.visible = false; scene.add(buoy.group); }
const shoeStage = createShoeStage({ canvas: document.getElementById('shoe-canvas'), low: LOW });
if (!shoeStage) { const n = document.getElementById('shoe-stage'); if (n) n.style.display = 'none'; }

let pixelRatio = PR_LOCK || (LOW ? 0.75 : Math.min(window.devicePixelRatio || 1, 2));
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  camera.aspect = w / h; camera.updateProjectionMatrix();
  fx.setSize(w, h, pixelRatio);
}
window.addEventListener('resize', resize);
resize();

// ---------------------------------------------------------------- 状態
const S = makeWaveState();
/** サーファー（波の上での状態） */
const R = {
  x: 12, u: -1.3, theta: 0, v: 0, L: 0, toe: 0, roll: 0, lift: 0, spin: 0, pitchUp: 0, thetaRate: 0,   // L: + = 登る / toe: + = つま先側（スタンスで L と対応が変わる）
  mode: 'face',            // face | air | tube | tubeOut
  dir: 0, legMax: 0, legMin: 1, topHold: 0, crossT: 0,
  crouch: 0.3, ext: 0, hopT: 0,
};
const G = {
  phase: 'boot',           // title | countdown | lineup | popup | ride | kickout | wipeout | judge | finish
  t: 0, pt: 0, wave: 0, results: [], frameV: 0, timeScale: 1, flow: 1, lastMoveT: 0,
  dist: 30, shake: 0, cut: null, started: false, countN: -1, bumpScore: false, bumpFlow: false,
};
const paddle = { power: 0, last: -1, sL: 1, sR: 1, flash: false, strokes: 0 };
let W = newWaveResult();     // いま乗っている波の記録
let air = null, tube = null, wipe = null;
const emit = { lip: 0, imp: 0, soup: 0, board: 0, trail: 0, tubeMist: 0 };

function newWaveResult() {
  return { raw: 0, score: 0, moves: new Map(), lastMove: '', bestMove: '', bestPts: 0, tubeTime: 0, airs: 0, topV: 0, wiped: false, takeoff: '' };
}
const scoreOf = (raw) => 10 * (1 - Math.exp(-raw / TUNE.scoreK));
const cfgNow = () => WAVES[Math.min(G.wave, WAVES.length - 1)];
function bestTwo(scores) {
  const idx = scores.map((s, i) => [s, i]).filter((p) => p[0] != null).sort((a, b) => b[0] - a[0]).slice(0, 2);
  return { total: idx.reduce((a, p) => a + p[0], 0), counted: idx.map((p) => p[1]) };
}
function loadBest() { try { return parseFloat(localStorage.getItem(BEST_KEY)) || 0; } catch { return 0; } }

// ---------------------------------------------------------------- 得点
function award(name, base, { level = 1, big = false, flowInc = 0.12, note = '' } = {}) {
  let pts = base * G.flow;
  if (W.lastMove === name) pts *= 0.75;            // 同じ技の連続は少し下がる（ジャッジは変化を見る）
  const before = scoreOf(W.raw);
  W.raw += pts;
  const m = W.moves.get(name) || { name, n: 0, pts: 0 };
  m.n++; m.pts += pts; W.moves.set(name, m);
  if (pts > W.bestPts) { W.bestPts = pts; W.bestMove = name; }
  W.lastMove = name;
  G.flow = Math.min(2, G.flow + flowInc); G.lastMoveT = G.t;
  G.bumpScore = true; G.bumpFlow = true;
  ui.popup(name, big ? 'big' : 'trick', (note ? note + '  ' : '') + '+' + (scoreOf(W.raw) - before).toFixed(2));
  audio.trick(level);
  return pts;
}
function addRaw(name, pts) {
  W.raw += pts;
  const m = W.moves.get(name) || { name, n: 0, pts: 0 };
  m.n = 1; m.pts += pts; W.moves.set(name, m);
}

// ---------------------------------------------------------------- 場面の切り替え
/** 暗転して場面を切り替える（低画質では暗転なしで即切り替え）。 */
function cutTo(fn) { G.cut = { t: 0, fn, done: false }; }

function setCalmSea(breakX, grow) { S.breakX = breakX; S.grow = grow; S.tube = 6; G.frameV = 0; }

function enterTitle() {
  G.phase = 'title'; G.pt = 0; G.timeScale = 1;
  ui.setScreen('title'); ui.showStart(true); ui.hideCountdown(); ui.hideJudge(); ui.hideResult(); ui.cinema(false);
  ui.setPaddle(false); ui.setTube(false); ui.cue(false); ui.clearPopups();
  ui.setBest(loadBest());
  setCalmSea(4, 1);
  S.tube = 9;
  Object.assign(R, { x: 12, u: -1.3, theta: 0.12, v: 0, roll: 0, lift: 0, spin: 0, pitchUp: 0.1, mode: 'face' });
  surfer.figure.visible = true; surfer.root.visible = true;
  fx.clearTrail(); fx.state.under = 0; fx.state.tube = 0;
  audio.setMode('title');
  cam.init = false;
  armRestart();
}

function startHeat() {
  if ((G.phase !== 'title' && G.phase !== 'finish') || G.cut) return;
  audio.init(); audio.ui();
  G.started = true;
  cutTo(() => {
    G.results = []; G.wave = 0;
    ui.showStart(false); ui.hideResult();
    setupLineup(0);
    G.phase = 'countdown'; G.pt = 0; G.countN = -1;
    ui.setScreen('countdown'); ui.cinema(true);
    audio.setMode('lineup');
  });
}

function setupLineup(i) {
  G.wave = i; G.flow = 1; G.timeScale = 1; G.dist = 30;
  W = newWaveResult(); air = null; tube = null; wipe = null;
  S.breakX = -95; S.grow = 0.3; S.tube = 3; G.frameV = 0;
  Object.assign(R, { x: 9, u: -30 / WP.FLAT_LEN, theta: -PI / 2, v: 0, roll: 0, lift: 0, spin: 0, pitchUp: 0, mode: 'face', dir: 0, thetaRate: 0 });
  Object.assign(paddle, { power: 0, last: -1, sL: 1, sR: 1, strokes: 0 });
  surfer.figure.visible = true; surfer.root.visible = true;
  fx.clearTrail(); fx.state.under = 0; fx.state.tube = 0;
  ui.setWave(i, WAVES.length, WAVES[i].name);
  ui.setTube(false); ui.cue(false);
  cam.init = false;
}

function startWave(i) {
  setupLineup(i);
  G.phase = 'lineup'; G.pt = 0;
  ui.setScreen('paddle'); ui.cinema(false); ui.hideCountdown(); ui.hideJudge();
  ui.banner(`WAVE ${i + 1}`, `${WAVES[i].name} ・ ${WAVES[i].ja}`);
  audio.setMode('lineup');
}

function takeoff(q, late) {
  G.phase = 'popup'; G.pt = 0;
  R.u0 = R.u;
  W.takeoffQ = q;
  const label = late ? 'LATE TAKE OFF' : q > 0.8 ? 'PERFECT TAKE OFF' : q > 0.5 ? 'GOOD TAKE OFF' : 'TAKE OFF';
  W.takeoff = label;
  ui.cue(false); ui.setPaddle(false);
  ui.setScreen('ride');
  addRaw('TAKE OFF', 0.2 + 1.0 * q);
  ui.popup(label, q > 0.8 ? 'big' : 'info', late ? '次は合図で両足ジャンプ' : '+' + scoreOf(W.raw).toFixed(2));
  audio.popup(q); audio.setMode('ride');
  burst(24, 0.6);
}

function startRide() {
  G.phase = 'ride'; G.pt = 0;
  R.mode = 'face'; R.v = 6.8 + 2.6 * (W.takeoffQ || 0); R.dir = 0; R.legMax = R.u; R.legMin = R.u; R.topHold = 0;
  G.flow = 1; G.lastMoveT = G.t; G.sectionShown = 'open1';
  ui.banner('OPEN FACE', `${upSide()}で登る ・ ${downSide()}で下る ・ リップで両足ジャンプ`);
}

function enterTube() {
  const cfg = cfgNow();
  R.mode = 'tube';
  tube = { t: 0, dur: cfg.barrel * TS, stab: 1, time: 0, x0: R.x, pts: 0, zc: 0.38, half: cfg.zoneHalf, ok: true };
  audio.tubeIn();
  fx.state.drops = 0.9;
  ui.banner('BARREL', `${upSide()}寄りで、光る範囲をキープ！`);
}

function exitTube() {
  R.mode = 'tubeOut'; tube.outT = 0; tube.xOut = R.x;
  W.tubeTime += tube.time;
  const pts = (1.5 + 0.25 * tube.time) * (0.6 + 0.4 * tube.stab);
  award('SPIT OUT!', pts, { level: 3, big: true, flowInc: 0.2, note: `TUBE ${tube.time.toFixed(1)}s` });
  audio.spit();
  fx.state.flash = 0.35; G.shake = 0.5;
  // チューブの口から吹き出すしぶき
  const tc = tubeCenter(R.x - 2, S, TC);
  for (let i = 0; i < (LOW ? 90 : 240); i++) {
    fx.spray(R.x - 3 + rand(-2, 1), tc.y + rand(-0.9, 0.9), tc.z + rand(-0.8, 1.2), rand(7, 19), rand(-1, 3.5), rand(-0.5, 4), rand(0.5, 1), rand(0.5, 1.2), rand(0.08, 0.22), 1.4, 5, 0.8);
  }
  for (let i = 0; i < (LOW ? 8 : 20); i++) fx.puff(R.x - 4 + rand(-2, 2), tc.y + rand(-0.6, 0.6), tc.z + rand(0, 1.5), rand(5, 12), rand(0, 1.5), rand(0, 2.5), rand(1.2, 2.4), rand(0.8, 1.5), 0.5, 1.6);
}

function kickout() {
  G.phase = 'kickout'; G.pt = 0; G.timeScale = 1;
  addRaw('COMPLETE RIDE', 0.8);
  ui.popup('RIDE COMPLETE', 'info', 'キックアウト');
  ui.cue(false);
  audio.horn(1); audio.cheer(0.6);
  G.bumpScore = true;
}

function wipeout(reason) {
  if (G.phase === 'wipeout') return;
  G.phase = 'wipeout'; G.pt = 0; G.timeScale = 1;
  W.wiped = true;
  if (tube) { W.tubeTime += tube.time; }
  wipe = { x: R.x, spin: 0 };
  ui.popup('WIPEOUT!', 'bad', reason);
  ui.cue(false); ui.setTube(false);
  audio.wipeout();
  G.shake = 1.2; fx.state.flash = 0.25; fx.state.drops = 1;
  burst(LOW ? 110 : 260, 1.6);
  const p = surfer.root.position;
  for (let i = 0; i < (LOW ? 8 : 18); i++) fx.puff(p.x + rand(-1, 1), p.y + rand(0, 1), p.z + rand(-1, 1), rand(-2, 2), rand(1, 4), rand(-1, 2), rand(1.4, 2.6), rand(1, 1.8), 0.6, 1.5);
}

function enterJudge() {
  const cfg = cfgNow();
  W.score = Math.round(scoreOf(W.raw) * 100) / 100;
  G.results[G.wave] = W;
  G.phase = 'judge'; G.pt = 0; G.judgeShown = false; G.judgeFinal = false;
  ui.setScreen('judge'); ui.cinema(true); ui.setTube(false); ui.cue(false);
  audio.setMode('lineup');
  tube = null; air = null;
  // 海を静かに戻し、サーファーは板にまたがって待つ
  setCalmSea(-95, 0.34 * cfg.grow);
  Object.assign(R, { x: 9, u: -2.2, theta: 0.2, v: 0, roll: 0, lift: 0, spin: 0, pitchUp: 0.1, mode: 'face', thetaRate: 0 });
  surfer.figure.visible = true;
  fx.clearTrail(); fx.state.under = 0; fx.state.tube = 0;
  cam.init = false;
}

function showJudgeCard() {
  const scores = G.results.map((r) => r.score);
  const s = W.score;
  const word = s >= 8 ? 'EXCELLENT' : s >= 6 ? 'GOOD' : s >= 4 ? 'AVERAGE' : s >= 2 ? 'FAIR' : 'POOR';
  const share = W.raw > 0 ? s / W.raw : 0;
  const moves = [...W.moves.values()].sort((a, b) => b.pts - a.pts).slice(0, 6).map((m) => ({ name: m.name, n: m.n, pts: m.pts * share }));
  const last = G.wave >= WAVES.length - 1;
  ui.showJudge({ idx: G.wave, score: 0, word, moves, wiped: W.wiped, next: last ? 'ヒート終了 / HEAT OVER' : '次の波へ… / NEXT WAVE　（Enter でスキップ）' });
  const b = bestTwo(scores);
  ui.setTotal(b.total, WAVES.map((_, i) => (scores[i] != null ? scores[i] : null)), -1, b.counted);
  world.screen.draw(`WAVE ${G.wave + 1}`, word, s.toFixed(2));
}

function enterFinish() {
  const scores = G.results.map((r) => r.score);
  const b = bestTwo(scores);
  const total = Math.round(b.total * 100) / 100;
  const rank = RANKS.find((r) => total >= r[1])[0];
  const prev = loadBest();
  const isBest = total > prev && total > 0;
  let board = [];
  try { board = JSON.parse(localStorage.getItem(BOARD_KEY) || '[]'); } catch { board = []; }
  if (!Array.isArray(board)) board = [];
  const me = { total, at: Date.now() };
  if (!DEMO) {
    board.push(me);
    board.sort((x, y) => y.total - x.total); board = board.slice(0, 5);
    try { localStorage.setItem(BOARD_KEY, JSON.stringify(board)); if (isBest) localStorage.setItem(BEST_KEY, String(total)); } catch { /* 保存できない環境 */ }
  } else { board = [...board, me].sort((x, y) => y.total - x.total).slice(0, 5); }
  const best = G.results.reduce((a, r) => (r.bestPts > a.bestPts ? r : a), G.results[0]);
  const comment = {
    S: 'ビーチが総立ち。文句なしのヒート！', A: 'キレのあるライディング。あと一歩で満点クラス。',
    B: 'いい波をつかんだ。リップでのエアーとチューブで伸ばそう。', C: 'まずは上下に大きく動いて、技の数を増やそう。',
    D: 'パドルをためて合図でジャンプ。つま先／かかとで波を上下に。',
  }[rank];
  G.phase = 'finish'; G.pt = 0; G.finalSet = false;
  ui.hideJudge(); ui.setScreen('finish'); ui.cinema(false);
  ui.showResult({
    total: 0, rank, comment, isBest: isBest && !DEMO, counted: b.counted,
    waves: G.results.map((r) => ({ score: r.score, meta: [r.takeoff, r.bestMove && r.bestMove !== 'TAKE OFF' ? 'BEST: ' + r.bestMove : '', r.wiped ? 'WIPEOUT' : 'COMPLETE'].filter(Boolean).join(' / ') })),
    bestMove: best.bestMove, topKmh: Math.max(...G.results.map((r) => r.topV)) * 3.6,
    tubeTime: G.results.reduce((a, r) => a + r.tubeTime, 0), airs: G.results.reduce((a, r) => a + r.airs, 0),
    board: board.map((x) => ({ total: x.total, me: x === me })),
  });
  G.finalTotal = total; G.finalRank = rank;
  if (NOTES) {
    NOTES.result({
      score: total.toFixed(2), grade: rank,
      summary: `ヒート ${total.toFixed(2)} / 20（波 ${scores.map((v) => v.toFixed(2)).join('・')}）チューブ ${G.results.reduce((a, r) => a + r.tubeTime, 0).toFixed(1)} 秒・エアー ${G.results.reduce((a, r) => a + r.airs, 0)} 回`,
    });
  }
  ui.setBest(Math.max(prev, isBest && !DEMO ? total : 0));
  world.screen.draw('HEAT TOTAL', `RANK ${rank}`, total.toFixed(2));
  setCalmSea(4, 1); S.tube = 9;
  Object.assign(R, { x: 12, u: -1.3, theta: 0.12, v: 0, roll: 0, lift: 0, spin: 0, pitchUp: 0.1, mode: 'face' });
  cam.init = false;
  audio.setMode('result'); audio.scoreFinal(rank === 'S' || rank === 'A');
  armRestart();
}

// ---------------------------------------------------------------- スタンスの切り替え（タイトルと接続パネルのボタン）
function setStance(next, save = true) {
  if (G.phase !== 'boot' && G.phase !== 'title' && G.phase !== 'finish') return false;   // 乗っている途中では変えない
  stance = next === 'goofy' ? 'goofy' : 'regular';
  surfer.setMirror(stance === 'regular');                  // REGULAR は体を左右に反転（左足が前・波に背を向ける）
  ui.setStance(stance);
  if (save) { try { localStorage.setItem(STANCE_KEY, stance); } catch { /* 保存できない環境 */ } }
  return true;
}
/** 板にまたがって待つ姿勢。体を左右に反転していても（REGULAR）、顔は沖の夕日へ向ける。 */
function sitPose(t) {
  const P = poseSit(surfer.target, t);
  if (surfer.mirror) { P.twist = -P.twist; P.headYaw = -P.headYaw; }
}

// ---------------------------------------------------------------- スタート／もう一度（全ゲーム共通の「両足でかかと落とし 2 回」）
// 共通層の SuperMotion.restartGate を使う: 画面が出てから 2 秒は数えず、両足のかかと落としを 2.5 秒以内に 2 回で始める。
// 歩きや足踏みでは左右がそろわないので、勝手には始まらない。Enter・Space・クリックは今まで通り。
const restart = { n: 0, at: 0 };
const gate = SM && SM.restartGate ? SM.restartGate({
  onRestart: () => {
    // 始められないとき（暗転の途中・メモ欄が開いている）は何もしない。syncGate がもう一度受け付けを始める
    if (memoOpen() || G.cut || (G.phase !== 'title' && G.phase !== 'finish')) { restart.n = 0; return; }
    startHeat();
  },
  onProgress: (n) => { restart.n = n; restart.at = performance.now(); },
}) : null;
function armRestart() { restart.n = 0; if (gate) gate.arm(); }
/** 毎フレーム: タイトルとリザルトの間だけ受け付ける（メモ欄を開いている間は止める）。 */
function syncGate(paused) {
  const idle = G.phase === 'title' || G.phase === 'finish';
  EXT.softHop = !idle;                                     // タイトルとリザルトではゲーム用の softHop は不要
  if (!gate) return;
  if (idle && !paused && !G.cut) { if (!gate.armed) armRestart(); } else if (gate.armed) gate.disarm();
}

// ---------------------------------------------------------------- 入力（センサー・キーボード・デモが同じ経路を通る）
const keys = { up: false, down: false };
let kbdLeanUntil = 0;
function wireInput() {
  if (!SM) return;
  SM.on('stomp', (e) => {
    if (memoOpen()) return;
    ui.flashCheck(e.foot === 0 ? 'l' : 'r');
    if (G.phase === 'title' && shoeStage) shoeStage.kick(e.foot);     // 浜辺のシューズも同じ足で跳ねる
    if (G.phase !== 'lineup') return;
    const stroke = () => {
      if (G.phase !== 'lineup' || memoOpen()) return;
      const alt = paddle.last !== e.foot;
      paddle.power = Math.min(1, paddle.power + TUNE.paddleGain * (alt ? 1 : 0.33));
      paddle.last = e.foot; paddle.flash = true; paddle.strokes++;
      if (e.foot === 0) paddle.sL = 0; else paddle.sR = 0;
      audio.stroke(paddle.power);
      const p = surfer.root.position, sgn = e.foot === 0 ? -1 : 1;
      for (let i = 0; i < 8; i++) fx.spray(p.x + sgn * 0.4 + rand(-0.1, 0.1), p.y + 0.1, p.z + 0.2 + rand(-0.2, 0.2), sgn * rand(0.3, 1.5), rand(1, 2.6), rand(-2, -0.5), 0.7, rand(0.3, 0.6), rand(0.05, 0.1), 1.5, 9.8, 0.6);
    };
    // 合図にかかる足踏みだけ、両足着地（弱い着地を含む）と区別してから漕ぐ。
    const pairMs = EXT.softHopPairMs;
    if (e.source === 'sensor' && G.pt + pairMs / 1000 >= TUNE.approachSec * TS - TUNE.popBefore) {
      // 弱い着地の確認中に時計や残量が進んでも、両足がそろったときの値で採点する。
      if (EXT.pendingHop) EXT.pendingHop.lineup = { pt: G.pt, power: paddle.power };
      SM.deferStomp(e, () => { if (!EXT.pendingHop) stroke(); }, { pairMs });
    } else stroke();
  });
  SM.on('hop', (e) => {
    if (memoOpen() || (e.source === 'sensor' && !e.both)) return;
    ui.flashCheck('hop');
    if (G.phase === 'title' && shoeStage) { shoeStage.kick(0); shoeStage.kick(1); }
    // タイトルとリザルト: スタート／もう一度は restartGate（両足でかかと落とし 2 回）が受ける。ここでは何もしない
    if (G.phase === 'title' || G.phase === 'finish') return;
    if (G.phase === 'lineup') {
      const T = TUNE.approachSec * TS;
      const pt = e.lineup?.pt ?? G.pt, power = e.lineup?.power ?? paddle.power;
      if (pt > T - TUNE.popBefore) {
        const timing = clamp(1 - Math.abs(pt - (T + 0.15)) / 0.95, 0, 1);
        takeoff(clamp(0.45 * clamp(power / TUNE.paddleFull, 0, 1) + 0.55 * timing, 0, 1), false);
      }
      return;
    }
    if (G.phase === 'ride' && R.mode === 'face') launch();
    if (G.phase === 'judge' && G.pt > 1.6) G.pt = 99;
  });
  window.addEventListener('keydown', (e) => {
    if (window.PlaytestNotes && PlaytestNotes.isOpen()) return;      // メモ欄に字を打っている間はゲームを動かさない
    if (e.repeat) { if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault(); return; }
    switch (e.code) {
      case 'ArrowLeft': case 'KeyA': SM.emit('stomp', { foot: 0, g: 3 }); break;
      case 'ArrowRight': case 'KeyD': SM.emit('stomp', { foot: 1, g: 3 }); break;
      case 'ArrowUp': case 'KeyW': keys.up = true; break;
      case 'ArrowDown': case 'KeyS': keys.down = true; break;
      case 'Space':
        if (G.phase === 'title' || G.phase === 'finish') startHeat(); else SM.emit('hop', { foot: 0, both: true, g: 3 });
        break;
      case 'Enter':
        if (G.phase === 'title' || G.phase === 'finish') startHeat();
        else if (G.phase === 'judge' && G.pt > 0.8) G.pt = 99;
        break;
      case 'Escape': if (G.phase !== 'title') cutTo(enterTitle); break;
      case 'KeyM': toggleMute(); break;
      default: return;
    }
    audio.init();
    e.preventDefault();
  });
  window.addEventListener('keyup', (e) => {
    if (window.PlaytestNotes && PlaytestNotes.isOpen()) return;
    if (e.code === 'ArrowUp' || e.code === 'KeyW') keys.up = false;
    if (e.code === 'ArrowDown' || e.code === 'KeyS') keys.down = false;
  });
  window.addEventListener('blur', () => { keys.up = keys.down = false; });
}
function toggleMute() { audio.init(); audio.setMuted(!audio.muted); ui.setMuted(audio.muted); }

/**
 * キーボードの ↑↓ を、センサーの傾きと同じ経路（SuperMotion.setVirtual）に流す。
 * ↑ はどちらのスタンスでも「登る」。足の傾きに直すと、GOOFY はつま先側、REGULAR はかかと側になる。
 */
function feedKeyboardLean(now) {
  if (DEMO || !SM) return;
  if (keys.up || keys.down) {
    kbdLeanUntil = now + 700;
    SM.setVirtual({ active: true, lean: { forward: ((keys.up ? 1 : 0) - (keys.down ? 1 : 0)) * climbSign(), side: 0 } });
  } else if (now < kbdLeanUntil || !SM.anyConnected()) {
    SM.setVirtual({ active: true, lean: { forward: 0, side: 0 } });
  } else {
    SM.setVirtual({ active: false });
  }
}
/** shape() の逆。デモが「狙った傾き」を出すときに使う。L は足の傾き（+ = つま先側）。 */
function unshape(L) {
  const d = EXT.deadzone || 0;
  if (L > 0) return d + L * ((EXT.toeFull || 1) - d);
  if (L < 0) return -d + L * ((EXT.heelFull || 1) - d);
  return 0;
}

// ---------------------------------------------------------------- デモ（自動プレイ）。キーボードと同じ経路で操作する
const ai = { mode: 'up', topAt: 0.92, wantAir: false, padT: 0, foot: 0, popAt: 0, startT: 0, lean: 0 };
function demoStep(dt) {
  if (!DEMO) return;
  let lean = 0;
  if (G.phase === 'title' && !G.cut) {
    ai.startT += dt;
    if (ai.startT > (FAST ? 1.2 : 2.6)) { ai.startT = 0; startHeat(); }
  } else if (G.phase === 'lineup') {
    ai.padT -= dt;
    if (ai.padT <= 0) { ai.padT = 0.27 + rand(0.06); ai.foot = 1 - ai.foot; SM.emit('stomp', { foot: ai.foot, g: 3 }); }
    const T = TUNE.approachSec * TS;
    if (G.pt < 0.1) ai.popAt = T + 0.1 + rand(-0.12, 0.25);
    if (G.pt >= ai.popAt) SM.emit('hop', { foot: 0, both: true, g: 3 });
    ai.mode = 'down';
  } else if (G.phase === 'ride') {
    if (R.mode === 'face') {
      if (ai.mode === 'up') {
        lean = 1;
        if (R.u > ai.topAt) {
          if (ai.wantAir && R.v > 8.2 && R.theta > 0.2) { SM.emit('hop', { foot: 0, both: true, g: 3 }); ai.wantAir = false; }
          ai.mode = 'down';
        }
      } else {
        lean = -1;
        if (R.u < 0.12) { ai.mode = 'up'; ai.wantAir = Math.random() < 0.45; ai.topAt = ai.wantAir ? 0.84 : 0.93; }
      }
    } else if (R.mode === 'air') { lean = 0; ai.mode = 'down'; }
    else if (tube) { lean = clamp(tube.zc + 0.12 * Math.sin(G.t * 2.7) + (Math.sin(G.t * 0.9 + 1) > 0.86 ? -0.45 : 0), -1, 1); ai.mode = 'up'; ai.topAt = 0.9; }
  }
  ai.lean = lean;       // lean は「登る／下る」。足の傾きに直して流す（REGULAR はかかと側で登る）
  SM.setVirtual({ active: true, lean: { forward: unshape(lean * climbSign()), side: 0 } });
}

// ---------------------------------------------------------------- しぶき
const FP = {}, FP2 = {}, TC = {}, TC2 = {};
function burst(n, power = 1) {
  const p = surfer.root.position;
  for (let i = 0; i < n; i++) {
    const a = rand(PI * 2), s = rand(1.5, 5) * power;
    fx.spray(p.x + rand(-0.4, 0.4), p.y + 0.1, p.z + rand(-0.4, 0.4), Math.cos(a) * s, rand(2, 6.5) * power, Math.sin(a) * s, rand(0.5, 1), rand(0.5, 1.1), rand(0.07, 0.2), 0.9, 9.8, 0.6);
  }
}
/** ターンで飛ぶ扇形のしぶき。top = true はリップの向こうへ、false は岸側へ。 */
function fan(power, top) {
  const p = surfer.root.position, n = Math.round((LOW ? 40 : 110) * (0.4 + power));
  for (let i = 0; i < n; i++) {
    const up = rand(3, 8.5) * (0.5 + 0.6 * power);
    if (top) fx.spray(p.x + rand(-0.6, 0.6), p.y + rand(0, 0.4), p.z + rand(-0.3, 0.3), rand(-2.5, 4), up, rand(-6, -0.5) * (0.5 + power), rand(0.55, 1.1), rand(0.6, 1.3), rand(0.08, 0.24), 0.8, 9.8, 0.75);
    else fx.spray(p.x + rand(-0.6, 0.6), p.y + rand(0, 0.2), p.z + rand(0, 0.5), rand(-4, 1), up * 0.45, rand(1.5, 6) * (0.5 + power), rand(0.5, 0.9), rand(0.4, 0.9), rand(0.07, 0.18), 1.0, 9.8, 0.5);
  }
  if (top) for (let i = 0; i < (LOW ? 3 : 7); i++) fx.puff(p.x + rand(-0.8, 0.8), p.y + rand(0.2, 1), p.z + rand(-0.8, 0.2), rand(-2, 2), rand(1.5, 4), rand(-3, -0.5), rand(0.9, 1.8), rand(0.7, 1.2), 0.42, 1.5);
}

function emitWave(dt) {
  const q = LOW ? 0.4 : 1;
  const broken = sstep(-70, -12, S.breakX);       // まだ砕けていない（パドル中）は出さない
  if (broken < 0.02) return;
  // リップから沖へ吹き飛ぶ霧（オフショアの風）
  emit.lip += dt * 190 * q * broken * S.grow;
  while (emit.lip > 1) {
    emit.lip--;
    const xe = -5 + Math.pow(Math.random(), 1.6) * 44, x = S.breakX + xe;
    const tc = tubeCenter(x, S, TC2);
    if (tc.c > 0.6) continue;
    const ph = Math.min(tc.phi, 200 * DEG);
    const y = tc.y - tc.Ry * Math.cos(ph), z = tc.z - tc.Rz * Math.sin(ph);
    fx.spray(x, y + 0.05, z, rand(-1.5, 1), rand(1.2, 4.2), rand(-3.5, -0.8), rand(0.35, 0.8) * (0.5 + 0.5 * sstep(40, 6, xe)), rand(0.5, 1.2), rand(0.05, 0.13), 1.3, 3.5, 0.8);
  }
  // リップが水面をたたくところ
  emit.imp += dt * 70 * q * broken;
  while (emit.imp > 1) {
    emit.imp--;
    const xe = -5.5 + rand(5.5), x = S.breakX + xe;
    const tc = tubeCenter(x, S, TC2);
    const z = tc.z + tc.Rz * rand(0.6, 1.0);
    if (Math.random() < 0.35) fx.puff(x, rand(0.2, 0.9), z + rand(-0.3, 0.8), rand(-1.5, 1), rand(1.2, 3.2), rand(0.3, 2), rand(1.1, 2.2), rand(0.9, 1.6), 0.5, 1.5);
    else fx.spray(x, 0.15, z, rand(-2, 2), rand(2, 6.5), rand(-0.5, 3.5), rand(0.5, 1), rand(0.5, 1), rand(0.07, 0.2), 0.9, 9.8, 0.6);
  }
  // 崩れたあとのスープの前線
  emit.soup += dt * 26 * q * broken;
  while (emit.soup > 1) {
    emit.soup--;
    const x = S.breakX - S.tube - 2 - rand(22);
    fx.puff(x, rand(0.4, 1.9), rand(0, 3.2), rand(-1, 1), rand(0.6, 2.2), rand(0.5, 2.5), rand(1.5, 3), rand(1, 1.9), 0.5, 1.3);
  }
}

function emitBoard(dt) {
  if (G.phase !== 'ride' || R.mode === 'air') return;
  const q = LOW ? 0.4 : 1;
  const p = surfer.root.position, turn = Math.abs(R.thetaRate);
  emit.board += dt * q * (R.v * 5 + turn * 55) * (R.mode === 'tube' ? 0.6 : 1);
  const sgn = R.thetaRate > 0 ? 1 : -1;
  while (emit.board > 1) {
    emit.board--;
    // テール（ボードの後ろ）から。曲がっているときは外側のレールから大きく飛ぶ
    const k = Math.min(1, turn / 4);
    fx.spray(p.x - _d.x * 0.8 + rand(-0.15, 0.15), p.y - _d.y * 0.8 + 0.05, p.z - _d.z * 0.8 + rand(-0.15, 0.15),
      -_d.x * R.v * 0.25 + rand(-1, 1), 1 + rand(0, 2) + k * rand(1, 4), _side.z * sgn * k * rand(1, 4) + rand(-0.6, 0.6) - _d.z * 2,
      rand(0.35, 0.8), rand(0.35, 0.8), rand(0.05, 0.13) + k * 0.05, 1.2, 9.8, 0.6);
  }
  emit.trail += dt;
  if (emit.trail > 0.035) { emit.trail = 0; if (R.u > -0.6 && R.u < 1.02 && R.mode === 'face') fx.trailPush(R.x - Math.cos(R.theta) * 0.7, R.u - Math.sin(R.theta) * 0.12, 0.12 + 0.08 * Math.min(1, turn / 3), R.theta); }
}

// ---------------------------------------------------------------- 1 ステップ（シミュレーション）
function simStep(dt) {
  G.t += dt; G.pt += dt; S.time += dt;
  demoStep(dt);
  R.toe = SM ? EXT.shape(SM.lean().forward) : 0;       // 足の傾き: + = つま先側 / − = かかと側
  R.L = R.toe * climbSign();                           // 波の上の操作: + = 登る / − = 下る
  const cfg = cfgNow();

  switch (G.phase) {
    case 'title': case 'finish': stepIdle(dt); break;
    case 'countdown': stepCountdown(dt); break;
    case 'lineup': stepLineup(dt, cfg); break;
    case 'popup': stepPopup(dt, cfg); break;
    case 'ride': stepRide(dt, cfg); break;
    case 'kickout': stepKickout(dt, cfg); break;
    case 'wipeout': stepWipeout(dt); break;
    case 'judge': stepJudge(dt); break;
    default: break;
  }
  // フローは、技がとぎれると少しずつ下がる
  if (G.phase === 'ride' && G.t - G.lastMoveT > 2.4 && R.mode !== 'tube') G.flow = Math.max(1, G.flow - 0.16 * dt);
  emitWave(dt); emitBoard(dt);
  waterU.uFlow.value.x += G.frameV * dt;
  waterU.uFlow.value.y += 5.5 * dt;
  G.travel = (G.travel || 0) + G.frameV * dt;
  G.shake = Math.max(0, G.shake - dt * 2.2);
  fx.state.flash = Math.max(0, fx.state.flash - dt * 1.6);
  fx.state.drops = Math.max(0, fx.state.drops - dt * 0.28);
  paddle.sL = Math.min(1, paddle.sL + dt / 0.5); paddle.sR = Math.min(1, paddle.sR + dt / 0.5);
}

function stepIdle(dt) {
  // タイトルとリザルト: 波は同じ場所で巻き続け、サーファーは板にまたがって夕日を見ている
  R.lift = Math.sin(G.t * 1.1) * 0.05; R.roll = Math.sin(G.t * 0.7) * 0.04;
  sitPose(G.t);
  surfer.step(dt, 5);
  if (G.phase === 'finish' && G.pt < 1.4) ui.setFinalTotal(G.finalTotal * ease(clamp(G.pt / 1.3, 0, 1)));
  else if (G.phase === 'finish' && !G.finalSet) { G.finalSet = true; ui.setFinalTotal(G.finalTotal); }
}

function stepCountdown(dt) {
  const step = FAST ? 0.4 : 0.9;
  const n = Math.floor(G.pt / step);
  if (n !== G.countN) {
    G.countN = n;
    if (n < 3) { ui.countdown(String(3 - n), 'HEAT START', 'そのまま立って静止（傾きのゼロ点を合わせます）'); audio.beep(false); }
    else if (n === 3) { ui.countdown('GO!', 'PADDLE OUT', '交互に足踏みでパドル！'); audio.beep(true); audio.horn(1); }
    if (n === 2 && SM) SM.calibrate();          // 「1」が出るとき（静止しているはず）にゼロ点を取る
  }
  posePaddle(surfer.target, 1, 1, G.t, 0);
  surfer.step(dt, 10);
  R.lift = Math.sin(G.t * 1.3) * 0.04;
  if (G.pt > step * 3 + 0.55) startWave(0);
}

function stepLineup(dt, cfg) {
  const T = TUNE.approachSec * TS;
  const k = clamp(G.pt / T, 0, 1);
  G.dist = 30 * (1 - k);
  S.grow = lerp(0.3, cfg.grow, sstep(0, 0.85, k));
  paddle.power = Math.max(0, paddle.power - TUNE.paddleDecay * dt);
  const inWindow = G.pt > T - TUNE.popBefore;
  if (inWindow) S.breakX *= Math.exp(-3.2 * dt);       // 波が割れ始め、カールが近づいてくる
  const uCatch = 0.62 - 0.22 * clamp(paddle.power / TUNE.paddleFull, 0, 1);
  R.u = G.pt < T ? -G.dist / WP.FLAT_LEN : uCatch * sstep(0, TUNE.popAfter, G.pt - T);
  R.theta = -PI / 2; R.roll = Math.sin(G.t * 5) * 0.03 * paddle.power;
  R.lift = Math.sin(G.t * 1.3) * 0.04 * (1 - k);
  R.v = 1.2 + 1.6 * paddle.power;
  // 体を左右に反転しているとき（REGULAR）は腕も入れ替えて渡す（左足の足踏み = 左腕のまま）
  const mir = surfer.mirror;
  posePaddle(surfer.target, mir ? paddle.sR : paddle.sL, mir ? paddle.sL : paddle.sR, G.t, inWindow ? sstep(T - TUNE.popBefore, T, G.pt) : 0);
  surfer.step(dt, 16);
  ui.cue(inWindow, 'POP UP!', '両足でジャンプ / Space', false);
  if (G.pt > T + TUNE.popAfter && !(EXT.pendingHop && SM.feet.every((f) => SM.live(f)))) {
    takeoff(0.12 + 0.2 * clamp(paddle.power / TUNE.paddleFull, 0, 1), true);
  }
}

function stepPopup(dt, cfg) {
  const dur = 1.1;
  const k = clamp(G.pt / dur, 0, 1);
  S.breakX *= Math.exp(-3.2 * dt);
  S.grow += (cfg.grow - S.grow) * (1 - Math.exp(-4 * dt));
  G.frameV = cfg.peel * sstep(0, 1, k);
  R.u = lerp(R.u0, 0.34, ease(k)) + 0.2 * Math.sin(PI * k) * (1 - 0.5 * clamp(R.u0, 0, 1));
  R.theta = lerp(-PI / 2, -0.12, sstep(0.2, 1, k));
  R.roll = -0.25 * Math.sin(PI * k);
  R.lift = 0;
  R.v = lerp(2.5, 6.8 + 2.6 * (W.takeoffQ || 0), k);
  posePopup(surfer.target, k, tmpA, tmpB);
  surfer.step(dt, 22);
  if (k >= 1) startRide();
}
const tmpA = newPose(), tmpB = newPose();

function stepRide(dt, cfg) {
  const a = cfg.open1 * TS, b = a + cfg.barrel * TS, c = b + cfg.open2 * TS;
  S.breakX *= Math.exp(-3.2 * dt);
  S.grow += (cfg.grow - S.grow) * (1 - Math.exp(-3 * dt));
  G.frameV += (cfg.peel - G.frameV) * (1 - Math.exp(-3 * dt));
  W.topV = Math.max(W.topV, R.v);

  if (R.mode === 'face') {
    stepFace(dt, cfg);
    S.tube += (3 - S.tube) * (1 - Math.exp(-2 * dt));
    if (G.phase !== 'ride') return;                   // ワイプアウトした
    if (G.pt > a - 1.8 * TS && G.pt < a && G.sectionShown === 'open1') { G.sectionShown = 'warn'; ui.banner('BARREL AHEAD', 'まもなくチューブ。しゃがんで備えろ'); }
    if (G.pt >= a && G.pt < b - 0.8 && !tube) enterTube();
    else if (G.pt >= b && G.sectionShown !== 'open2' && !tube) { G.sectionShown = 'open2'; }
    if (G.pt >= c) kickout();
    // リップに近いときは「跳べる」の合図、カールが迫ったら警告
    const xe = R.x - S.breakX;
    if (xe < 4.6) ui.cue(true, 'SPEED UP!', '上下に動いて加速 / カールが迫る', true, 'bi-exclamation-triangle-fill');
    else if (R.u > 0.7 && R.theta > 0.14 && R.v > 7.5) ui.cue(true, 'JUMP!', 'リップで両足ジャンプ → エアー', false, 'bi-chevron-double-up');
    else ui.cue(false);
  } else if (R.mode === 'air') {
    stepAir(dt, cfg);
  } else if (R.mode === 'tube') {
    stepTube(dt, cfg);
  } else if (R.mode === 'tubeOut') {
    tube.outT += dt;
    const k = clamp(tube.outT / 0.9, 0, 1);
    R.x = lerp(tube.xOut, 9.5, ease(k));
    R.u += (0.42 - R.u) * (1 - Math.exp(-4 * dt));
    R.theta += (0.1 - R.theta) * (1 - Math.exp(-5 * dt));
    R.v = cfg.peel + 3.2 - 1.2 * k;
    S.tube += (3 - S.tube) * (1 - Math.exp(-1.2 * dt));
    poseRide(surfer.target, 0.1 * climbSign(), 0.5 - 0.3 * k, 0.5 * k, G.t);
    surfer.step(dt, 10);
    if (k >= 1) {
      R.mode = 'face'; tube = null; R.dir = 0; R.legMax = R.u; R.legMin = R.u; G.sectionShown = 'open2';
      ui.setTube(false);
      ui.banner('FINAL SECTION', '最後にもう一発。大きく当ててフィニッシュ');
    }
  }
}

function stepFace(dt, cfg) {
  const L = R.L;
  const xe = R.x - S.breakX;
  const f = facePoint(R.x, clamp(R.u, -0.6, 1), S, FP);
  // 向き: 傾きに追いつく。L が + で波を登る（GOOFY はつま先側、REGULAR はかかと側）
  const prev = R.theta;
  R.theta += (L * TUNE.maxHeading - R.theta) * (1 - Math.exp(-TUNE.turnRate * dt));
  R.thetaRate = (R.theta - prev) / dt;
  const sinT = Math.sin(R.theta);
  // 高さ
  R.u += (R.v * sinT / f.len) * dt;
  let atTop = false;
  if (R.u >= 1) { R.u = 1; atTop = true; }
  if (R.u < -0.22) R.u = -0.22;
  R.topHold = atTop && sinT > 0.1 ? R.topHold + dt : (R.u < 0.85 ? 0 : R.topHold);
  // 速さ: 下ると加速、登ると減速（登りの損が小さいので、上下に動くほど速くなる）
  const slope = Math.sin(Math.min(f.phi, 90 * DEG));
  const crit = sstep(30, 8, xe);                       // ポケット（カールのすぐ前）ほど波の力が強い
  let acc = -TUNE.gravity * slope * sinT * (sinT > 0 ? TUNE.climbLoss : 1);
  if (atTop && sinT > 0.1) acc -= 3.2;                 // リップで止まると失速
  const v0 = lerp(6.4, cfg.peel + 0.3, crit) - 2.6 * sstep(0.06, -0.18, R.u);
  acc += (v0 - R.v) * TUNE.drag;
  R.v = clamp(R.v + acc * dt, 3, 16);
  // 波に沿った位置（カールとの距離）
  R.x += (R.v * (0.5 + 0.5 * Math.cos(R.theta)) - G.frameV) * 0.55 * dt;
  if (R.x > 24) R.x -= (R.x - 24) * 1.6 * dt;
  if (xe < TUNE.caughtX) { wipeout('カールにつかまった / CAUGHT BY THE LIP'); return; }
  W.raw += 0.05 * dt * sstep(12, 6, xe);               // ポケットに居つづけるほど少しずつ加点

  // ターンの判定: 向きの符号が変わったとき、その前の「登り／下り」の頂点で技を決める
  R.legMax = Math.max(R.legMax, R.u); R.legMin = Math.min(R.legMin, R.u);
  const newDir = R.theta > 12 * DEG ? 1 : R.theta < -12 * DEG ? -1 : R.dir;
  if (newDir !== R.dir) {
    const sp = sstep(7, 12.5, R.v), mul = (0.6 + 0.6 * sp) * (0.6 + 0.4 * crit);
    const range = R.legMax - R.legMin;
    if (R.dir === 1 && newDir === -1) {
      // 登り → 下り = トップターン
      const power = clamp(0.3 + 0.5 * sp + 0.3 * sstep(0.6, 1, R.legMax), 0, 1);
      if (R.legMax >= 0.9 && R.topHold < 0.45) { award(R.v > 10.5 ? 'POWER SNAP' : 'OFF THE LIP', (R.v > 10.5 ? 2.0 : 1.7) * mul, { level: 2, big: R.v > 10.5 }); fan(power, true); audio.carve(power, true); G.shake = Math.max(G.shake, 0.25); }
      else if (R.legMax >= 0.6) { award('TOP TURN', 1.0 * mul * sstep(0.45, 0.9, R.legMax), { level: 1 }); fan(power * 0.7, true); audio.carve(power * 0.7, true); }
      else if (range > 0.2) { award('CARVE', 0.4 * mul, { level: 0, flowInc: 0.05 }); fan(0.3, false); audio.carve(0.3, true); }
    } else if (R.dir === -1 && newDir === 1) {
      // 下り → 登り = ボトムターン。深く速いほど次の技の助走になる
      const power = clamp(0.3 + 0.6 * sp, 0, 1);
      if (R.legMin <= 0.22) { award('BOTTOM TURN', 0.6 * mul, { level: 0, flowInc: 0.08 }); R.v += 0.9; fan(power, false); audio.carve(power, false); }
      else if (range > 0.2) { award('CARVE', 0.4 * mul, { level: 0, flowInc: 0.05 }); fan(0.3, false); audio.carve(0.3, false); }
    }
    R.dir = newDir; R.legMax = R.u; R.legMin = R.u;
  }
  // 小さなホップ（リップ以外で跳んだとき）
  if (R.hopT > 0) { R.hopT -= dt; R.lift = 0.32 * Math.sin(PI * clamp(1 - R.hopT / 0.34, 0, 1)); } else R.lift = 0;
  R.roll += ((-0.42 * L - clamp(R.thetaRate, -5, 5) * 0.035) - R.roll) * (1 - Math.exp(-10 * dt));
  R.spin = 0; R.pitchUp = 0;
  // 構え: ボトムでは沈み込み、リップでは伸び上がる
  const crouch = clamp(0.3 + 0.5 * sstep(0.45, 0.02, R.u) + 0.15 * sstep(8, 13, R.v), 0, 1);
  const ext = sinT > 0 ? sstep(0.7, 1, R.u) * 0.7 : 0;
  poseRide(surfer.target, R.toe, crouch, ext, G.t);     // 体の傾きは、実際の足と同じ側へ（つま先側／かかと側）
  surfer.step(dt, 11);
}

function launch() {
  if (R.u < TUNE.airMinU || R.theta < 8 * DEG) { R.hopT = 0.34; return; }
  const timing = sstep(TUNE.airMinU, 0.95, R.u), sp = sstep(7, 12.5, R.v);
  const q = clamp(0.45 * timing + 0.55 * sp, 0, 1);
  const type = q > 0.74 ? '360 AIR' : q > 0.42 ? 'BIG AIR' : 'AIR';
  air = { t: 0, T: 0.85 + 0.55 * q, h: 1.0 + 2.0 * q, u0: R.u, th0: R.theta, q, type, spin: type === '360 AIR' ? PI * 2 : 0 };
  R.mode = 'air';
  W.airs++;
  ui.cue(false);
  audio.launch();
  fan(0.5 + 0.5 * q, true);
}

function stepAir(dt, cfg) {
  air.t += dt;
  const s = clamp(air.t / air.T, 0, 1);
  G.timeScale = lerp(1, air.q > 0.42 ? 0.5 : 0.75, Math.sin(PI * s) ** 2);      // 頂点でスローモーション
  R.u = lerp(air.u0, 0.72, ease(s));
  R.lift = 4 * air.h * s * (1 - s);
  R.theta = lerp(air.th0 + 0.25, -0.66, ease(s));
  R.spin = air.spin * ease(s);
  R.pitchUp = 0.35 * Math.sin(PI * s);
  R.roll += (-0.25 - R.roll) * (1 - Math.exp(-8 * dt));
  R.thetaRate = 0;
  R.x += (R.v * 0.8 - G.frameV) * 0.55 * dt;
  poseAir(surfer.target, s);
  surfer.step(dt, 14);
  if (s >= 1) {
    G.timeScale = 1;
    const clean = Math.abs(R.L) < TUNE.landLean;
    const base = { 'AIR': 2.0, 'BIG AIR': 2.8, '360 AIR': 3.6 }[air.type] * (clean ? 1 : 0.5);
    award(air.type, base, { level: clean ? (air.type === 'AIR' ? 2 : 3) : 1, big: clean && air.type !== 'AIR', flowInc: clean ? 0.2 : 0, note: clean ? 'CLEAN LANDING' : 'SKETCHY…' });
    if (!clean) { R.v = Math.max(5, R.v - 2.5); G.flow = Math.max(1, G.flow - 0.3); }
    audio.land(clean);
    burst(LOW ? 40 : 110, 0.9 + 0.5 * air.q);
    G.shake = 0.5 + 0.4 * air.q; fx.state.drops = Math.max(fx.state.drops, 0.5);
    fx.clearTrail();
    R.mode = 'face'; R.lift = 0; R.spin = 0; R.pitchUp = 0; R.theta = -0.6; R.dir = -1; R.legMax = R.u; R.legMin = R.u; R.topHold = 0;
    air = null;
  }
}

function stepTube(dt, cfg) {
  tube.t += dt; tube.time += dt;
  const L = R.L;
  const inK = ease(clamp(tube.t / 0.9, 0, 1));
  R.x = lerp(tube.x0, -2.4, inK);
  const ut = clamp(0.3 + 0.2 * L, 0.08, 0.56);
  const pu = R.u;
  R.u += (ut - R.u) * (1 - Math.exp(-5 * dt));
  R.theta = clamp((R.u - pu) / dt * 0.5, -0.3, 0.3);
  R.thetaRate = 0;
  R.v += (cfg.peel + 1.6 - R.v) * (1 - Math.exp(-2 * dt));
  R.roll += (-0.3 * L - 0.12 - R.roll) * (1 - Math.exp(-8 * dt));
  R.lift = 0; R.spin = 0; R.pitchUp = 0;
  // 保つ範囲（ゆっくり上下に動く）。外れると安定ゲージが減り、ゼロでリップにつぶされる
  tube.zc = 0.36 + 0.2 * Math.sin(tube.t * 1.25 + G.wave * 1.7);
  tube.ok = Math.abs(L - tube.zc) < tube.half || tube.t < 0.9;
  tube.stab = clamp(tube.stab + (tube.ok ? 0.22 : -cfg.drain) * dt, 0, 1);
  const pts = (tube.ok ? 1.0 : 0.25) * dt * G.flow;
  tube.pts += pts; addRaw('TUBE RIDE', pts);
  // チューブは安定しているほど深く開く。崩れかけると白い泡が後ろから迫る
  S.tube += (lerp(6.5, 17, tube.stab) - S.tube) * (1 - Math.exp(-2.4 * dt));
  G.shake = Math.max(G.shake, (1 - tube.stab) * 0.35);
  poseTube(surfer.target, L, G.t, stance === 'regular');
  surfer.step(dt, 10);
  ui.cue(false);
  if (tube.stab <= 0) { wipeout('チューブの中でつぶされた / CLIPPED IN THE BARREL'); return; }
  if (tube.t >= tube.dur) exitTube();
}

function stepKickout(dt, cfg) {
  const k = clamp(G.pt / 2.2, 0, 1);
  // 波は力を失ってうねりに戻り、サーファーは肩へ抜けて両手を上げる
  S.grow += (cfg.grow * 0.5 - S.grow) * (1 - Math.exp(-1.2 * dt));
  S.breakX -= 9 * dt * k;
  G.frameV += (3 - G.frameV) * (1 - Math.exp(-1.5 * dt));
  R.theta += (0 - R.theta) * (1 - Math.exp(-4 * dt)); R.thetaRate = 0;
  R.u += (0.4 - R.u) * (1 - Math.exp(-2 * dt));
  R.v += (4 - R.v) * (1 - Math.exp(-1.5 * dt));
  R.roll += (0 - R.roll) * (1 - Math.exp(-5 * dt)); R.lift = 0; R.spin = 0; R.pitchUp = 0;
  poseClaim(surfer.target, G.t);
  surfer.step(dt, 7);
  if (G.pt > 2.4 * (FAST ? 0.5 : 1) && !G.cut) cutTo(enterJudge);
}

function stepWipeout(dt) {
  wipe.spin += dt * 7;
  R.spin = wipe.spin; R.pitchUp = Math.sin(wipe.spin * 0.7) * 0.8;
  R.lift = -Math.min(1.2, G.pt * 1.4) + 0.5 * Math.sin(Math.min(PI, G.pt * 6));
  R.v *= Math.exp(-2 * dt);
  R.x -= 4 * dt;
  G.frameV += (2 - G.frameV) * (1 - Math.exp(-2 * dt));
  S.tube += (3 - S.tube) * (1 - Math.exp(-2 * dt));
  poseAir(surfer.target, 0.5);
  surfer.step(dt, 8);
  fx.state.under = sstep(0.35, 0.7, G.pt);
  if (G.pt > 0.6) surfer.figure.visible = false;
  if (G.pt > 1.9 * (FAST ? 0.5 : 1) && !G.cut) cutTo(enterJudge);
}

function stepJudge(dt) {
  R.lift = Math.sin(G.t * 1.1) * 0.05; R.roll = Math.sin(G.t * 0.7) * 0.04;
  sitPose(G.t);
  surfer.step(dt, 5);
  if (!G.judgeShown && G.pt > 0.35) { G.judgeShown = true; G.judgeTick = 0; showJudgeCard(); }
  if (G.judgeShown) {
    const k = clamp((G.pt - 0.5) / 1.1, 0, 1);
    if (k < 1) { ui.setJudgeScore(W.score * ease(k)); G.judgeTick += dt; if (G.judgeTick > 0.07) { G.judgeTick = 0; audio.scoreTick(Math.floor(k * 12)); } }
    else if (!G.judgeFinal) { G.judgeFinal = true; ui.setJudgeScore(W.score); audio.scoreFinal(W.score >= 6); }
  }
  if (G.pt > 4.6 * (FAST ? 0.45 : 1) && !G.cut) {
    G.judgeFinal = false;
    const next = G.wave + 1;
    if (next < WAVES.length) cutTo(() => { if (SM && feetStill()) SM.calibrate(); startWave(next); });
    else cutTo(enterFinish);
    G.pt = -99;       // 二重に進まないようにする
  }
}
function feetStill() { return SM.feet.every((f) => !f.connected || f.gyroMag < 40); }

// ---------------------------------------------------------------- サーファーを波の上に置く
const _X = new THREE.Vector3(1, 0, 0), _T = new THREE.Vector3(), _N = new THREE.Vector3(), _d = new THREE.Vector3();
const _side = new THREE.Vector3(), _up = new THREE.Vector3(), _n2 = new THREE.Vector3(), _m = new THREE.Matrix4(), _p = new THREE.Vector3();
function placeSurfer() {
  const f = facePoint(R.x, clamp(R.u, -8, 1.02), S, FP);
  _T.set(0, f.ty, f.tz); _N.set(0, -f.tz, f.ty);
  const th = R.theta + R.spin;
  _d.copy(_X).multiplyScalar(Math.cos(th)).addScaledVector(_T, Math.sin(th));
  // 切り立った壁では、板を面にべったり寝かせず、レールを立てて体を起こす（傾きを 6 割に抑える）
  const tilt = Math.min(f.phi, 100 * DEG) * 0.6;
  _n2.set(0, Math.cos(tilt), Math.sin(tilt));
  _side.crossVectors(_d, _n2).normalize();
  _n2.crossVectors(_side, _d).normalize();
  if (R.pitchUp) {
    const c = Math.cos(R.pitchUp), s = Math.sin(R.pitchUp);
    _p.copy(_d); _up.copy(_n2);
    _d.multiplyScalar(c).addScaledVector(_up, s);
    _n2.multiplyScalar(c).addScaledVector(_p, -s);
  }
  _up.copy(_n2).multiplyScalar(Math.cos(R.roll)).addScaledVector(_side, Math.sin(R.roll));
  _side.crossVectors(_d, _up).normalize();
  _m.makeBasis(_d, _up, _side);
  _m.setPosition(R.x + _N.x * 0.05, f.y + _N.y * 0.05 + R.lift, f.z + _N.z * 0.05);
  surfer.root.matrix.copy(_m);
  surfer.root.matrix.decompose(surfer.root.position, surfer.root.quaternion, surfer.root.scale);
  surfer.root.updateMatrixWorld(true);
}

// ---------------------------------------------------------------- ORPHE のモチーフ（マーカーブイ・浜辺のシューズ）
/** 水面の高さ（x, z）。手前の平らな海とフェイスの上だけを見る。波の頂上より沖なら null。 */
function waterAt(x, z) {
  const zc = facePoint(x, 0, S, FP2).z;
  if (z >= zc) return facePoint(x, -(z - zc) / WP.FLAT_LEN, S, FP2).y;
  if (z < facePoint(x, 1, S, FP2).z) return null;
  let lo = 0, hi = 1;                                  // z は u とともに減る（肩の断面では 1 対 1）
  for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; if (facePoint(x, m, S, FP2).z > z) lo = m; else hi = m; }
  return facePoint(x, (lo + hi) / 2, S, FP2).y;
}
/**
 * テイクオフゾーンのマーカーブイ。カウントダウンとパドルの間はサーファーの少し先（肩側）に浮かぶ。
 * 波に乗ったあとは海に残り、波の枠が進むぶんだけ後ろへ流れて見えなくなる。
 */
const BUOY = { ox: 3.1, oz: 0.4, x: 0, z: 0, live: false };
function updateBuoy(dt) {
  if (!buoy) return;
  const sp = surfer.root.position;
  if (G.phase === 'countdown' || G.phase === 'lineup') {
    BUOY.x = sp.x + BUOY.ox; BUOY.z = sp.z + BUOY.oz; BUOY.live = true;
    buoy.face(-4.4 - BUOY.ox, 6.2 - BUOY.oz);          // ロゴをパドル中のカメラの方へ（少しだけ振る）
    buoy.group.rotation.y += Math.sin(G.t * 0.35) * 0.22;
  } else if (BUOY.live && (G.phase === 'popup' || G.phase === 'ride')) {
    BUOY.x -= G.frameV * dt; BUOY.z += 1.6 * dt;
    if (BUOY.x < sp.x - 26) BUOY.live = false;
  } else BUOY.live = false;
  const y = BUOY.live ? waterAt(BUOY.x, BUOY.z) : null;
  buoy.group.visible = y != null;
  if (y == null) return;
  buoy.group.position.set(BUOY.x, y, BUOY.z);
  buoy.update(G.t);
}
/**
 * 浜辺のシューズに映す、足のピッチ [rad]（+ = かかとが上がる）。
 * CORE がつながっている足はその足の実際の傾き、つながっていなければキーボード／デモの傾き（R.toe）から。
 */
function footPitch(i) {
  const f = SM && SM.feet[i];
  if (f && f.connected) return clamp(f.euler.pitch, -0.5, 0.6);
  return R.toe >= 0 ? R.toe * 0.32 : R.toe * 0.22;
}

// ---------------------------------------------------------------- カメラ
const cam = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 58, init: false };
const dPos = new THREE.Vector3(), dLook = new THREE.Vector3();
function updateCamera(dt) {
  const sp = surfer.root.position;
  let k = 4.5, fov = 58;
  const speed01 = sstep(6, 13, R.v);
  switch (G.phase) {
    case 'title': case 'finish': {
      // 左に巻いている波、右に夕日とサーファー（左側には文字やカードが重なる）
      const sway = Math.sin(G.t * 0.17) * 1.2;
      // サーファーは夕日の光の道から 10° ほど左に外す（真下に置くと高品質のグレアで白く飛ぶ）
      dPos.set(R.x - 7 + sway, 1.45 + Math.sin(G.t * 0.23) * 0.12, sp.z + 2.8 - sway * 0.4);
      dLook.set(R.x + 11.1, 1.7, sp.z - 8.85);
      k = 1.2; fov = 56;
      break;
    }
    case 'countdown': case 'lineup': {
      // 岸側の前から。サーファーの背後に波がせり上がってくる
      const near = sstep(12, 0, G.dist);
      dPos.set(R.x - 4.4 + 1.2 * near, 1.25 + 0.5 * near, sp.z + 6.2 + 1.0 * near);
      dLook.set(R.x + 1.6, 0.8 + 0.7 * near, sp.z - 4);
      k = 3; fov = 56;
      break;
    }
    case 'popup': case 'ride': case 'wipeout': {
      if (G.phase === 'ride' && (R.mode === 'tube')) {
        // チューブの中。後ろから、出口の夕日に向かって
        const xc = R.x - 5.4;
        const tc = tubeCenter(xc, S, TC);
        dPos.set(xc, tc.y - 0.12 * tc.Ry, tc.z + 0.22 * tc.Rz);
        const te = tubeCenter(R.x + 9, S, TC);
        dLook.set(R.x + 9, te.y * 0.85, te.z - 0.4);
        k = 4.2; fov = 68;
      } else {
        // 岸側のななめ後ろから。波の壁と、その先の夕日が入る
        const airUp = R.mode === 'air' ? R.lift * 0.35 : 0;
        dPos.set(R.x - 6.4 - 1.2 * speed01, Math.max(1.9, sp.y * 0.5 + 1.75) + airUp, sp.z * 0.35 + 5.3);
        dLook.set(R.x + 6.5, sp.y * 0.62 + 1.0 - (R.mode === 'air' ? R.lift * 0.1 : 0), sp.z * 0.5 - 1.0);
        k = G.phase === 'popup' ? 2.6 : 4.6; fov = 58 + 9 * speed01;
        if (G.phase === 'wipeout') { dPos.y = Math.max(0.6, 1.6 - G.pt * 1.5); k = 3; }
      }
      break;
    }
    case 'kickout': case 'judge': {
      dPos.set(R.x - 3.6 + Math.sin(G.t * 0.2) * 0.35, 1.5, sp.z + 6.4);
      if (G.phase === 'judge') dLook.set(R.x + 6.5, 1.3, sp.z - 1.1);   // サーファーは左、夕日は右（中央にスコアのカード）
      else dLook.set(R.x + 2.5, 1.2, sp.z - 3);
      k = 2.2; fov = 54;
      break;
    }
    default: break;
  }
  if (!cam.init) { cam.pos.copy(dPos); cam.look.copy(dLook); cam.fov = fov; cam.init = true; }
  cam.pos.lerp(dPos, 1 - Math.exp(-k * dt));
  cam.look.lerp(dLook, 1 - Math.exp(-k * 1.25 * dt));
  cam.fov += (fov - cam.fov) * (1 - Math.exp(-3 * dt));
  camera.position.copy(cam.pos);
  if (G.shake > 0) camera.position.add(_p.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(0.07 * G.shake));
  camera.lookAt(cam.look);
  if (Math.abs(camera.fov - cam.fov) > 0.05) { camera.fov = cam.fov; camera.updateProjectionMatrix(); }
  // 画面確認用: __surf.closeup = { dx, dy, dz } でサーファーのすぐそばから撮る（ステッカーの向きの確認など）
  const cu = window.__surf && window.__surf.closeup;
  if (cu) { camera.position.set(sp.x + cu.dx, sp.y + cu.dy, sp.z + cu.dz); camera.lookAt(sp.x + (cu.lx || 0), sp.y + (cu.ly || 0.2), sp.z + (cu.lz || 0)); }
}

// ---------------------------------------------------------------- HUD と接続パネル（1 フレームに 1 回）
function updateHud(now) {
  const cfg = cfgNow();
  const scores = WAVES.map((_, i) => (G.results[i] ? G.results[i].score : null));
  const live = G.phase === 'ride' || G.phase === 'popup' || G.phase === 'kickout' || G.phase === 'wipeout';
  const b = bestTwo(scores);
  if (G.phase !== 'judge') ui.setTotal(b.total, scores, live || G.phase === 'lineup' ? G.wave : -1, b.counted);
  ui.setScore(live ? scoreOf(W.raw) : (G.phase === 'judge' ? W.score : 0), G.bumpScore); G.bumpScore = false;
  ui.setFlow(G.flow, W.lastMove, G.bumpFlow); G.bumpFlow = false;
  const a = cfg.open1 * TS, bb = a + cfg.barrel * TS, c = bb + cfg.open2 * TS;
  const p = G.phase === 'ride' ? G.pt / c : G.phase === 'kickout' ? 1 : 0;
  const section = R.mode === 'tube' || R.mode === 'tubeOut' ? 'BARREL' : G.pt < a ? 'OPEN FACE' : 'FINAL SECTION';
  ui.setProgress(p, a / c, bb / c, section);
  ui.setLean(R.L, !!tube && R.mode === 'tube', tube ? tube.ok : true, tube ? tube.zc : 0, tube ? tube.half : 0.2);
  ui.setTube(!!tube && G.phase === 'ride', tube ? tube.time : 0, tube ? tube.stab : 1);
  ui.setSpeed(R.v * 3.6, sstep(4, 14, R.v));
  ui.setPaddle(G.phase === 'lineup', clamp(paddle.power / TUNE.paddleFull, 0, 1) * 0.7 + clamp((paddle.power - TUNE.paddleFull) / (1 - TUNE.paddleFull), 0, 1) * 0.3, paddle.last, G.dist, paddle.flash);
  paddle.flash = false;
  // 接続パネル
  if (SM) {
    for (let i = 0; i < 2; i++) {
      const f = SM.feet[i], on = f.connected && now - f.lastDataAt < 1500;
      ui.setConnected(i, on, on ? '受信中' : (f.connected ? '待機' : '未接続'));
    }
    ui.setMeter(R.L);
  }
  // スタート／もう一度のヒント（受け付けが始まると明るくなり、かかと落としを数えると印が点く）
  if (gate) {
    if (restart.n && now - restart.at > 2500) restart.n = 0;
    ui.setRestart(gate.ready(), restart.n);
  }
}

// ---------------------------------------------------------------- フレーム
let lastNow = performance.now(), frames = 0, slowAcc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  let real = (now - lastNow) / 1000; lastNow = now;
  real = Math.min(Math.max(real, 0), DEMO ? 1.0 : 0.1);
  // 改善メモを開いている間はポーズ: 時間を進めず（波・サーファー・デモも止まる）、押しっぱなしのキーも離したことにする
  const paused = memoOpen();
  if (paused) { real = 0; keys.up = keys.down = false; G.shake = 0; }
  syncGate(paused);
  feedKeyboardLean(now);

  // 暗転しての場面切り替え
  if (G.cut) {
    G.cut.t += real;
    if (!G.cut.done && G.cut.t >= 0.22) { G.cut.done = true; G.cut.fn(); }
    fx.state.fade = G.cut.done ? Math.max(0, 1 - (G.cut.t - 0.22) / 0.4) : Math.min(1, G.cut.t / 0.22);
    if (G.cut.done && G.cut.t > 0.62) { G.cut = null; fx.state.fade = 0; }
  }

  // シミュレーションは 1/60 秒以下のきざみで、実時間ぶん進める
  const total = real * G.timeScale * (FAST ? 1.6 : 1);
  const steps = Math.max(1, Math.ceil(total / (1 / 60)));
  const h = total / steps;
  if (h > 1e-5) for (let i = 0; i < steps; i++) simStep(h);

  placeSurfer();
  wave.update(S);
  updateBuoy(total);
  updateCamera(real);
  world.update(total, G.t, camera, G.travel || 0); G.travel = 0;
  waterU.uTime.value = G.t;
  fx.wind.x = -1 - G.frameV * 0.7;
  fx.updateTrail(total, S, -G.frameV, 5.5 / Math.max(2, FP.len || 5));
  fx.update(total);
  const inTube = R.mode === 'tube' && G.phase === 'ride' ? 1 : 0;
  fx.state.tube += (inTube - fx.state.tube) * (1 - Math.exp(-4 * real));
  fx.state.speed = G.phase === 'ride' ? sstep(7, 14, R.v) * 0.8 : 0;
  // タイトルとリザルトは夕日のすぐそばにサーファーを置くので、光芒を弱めて姿が白く飛ばないようにする
  const raysTo = G.phase === 'title' || G.phase === 'finish' ? 0.22 : 1;
  fx.state.rays += (raysTo - fx.state.rays) * (1 - Math.exp(-3 * real));
  const xe = R.x - S.breakX;
  audio.update({
    speed: G.phase === 'ride' && !paused ? sstep(4, 13, R.v) : 0,
    roar: clamp(sstep(-60, -5, S.breakX) * (0.35 + 0.65 * sstep(30, 2, xe)) * S.grow, 0, 1),
    tube: fx.state.tube, under: fx.state.under, air: R.mode === 'air' ? 1 : 0,
  });
  updateHud(now);
  fx.render(SUN_DIR);
  if (shoeStage && G.phase === 'title' && !paused) shoeStage.update(real, footPitch(0), footPitch(1));

  // 重いときは解像度を下げる（高画質のみ。?pr= で固定できる）
  if (!LOW && !PR_LOCK && !DEMO) {
    frames++; slowAcc += real;
    if (frames >= 90) {
      const avg = slowAcc / frames; frames = 0; slowAcc = 0;
      if (avg > 1 / 40 && pixelRatio > 0.7) { pixelRatio = Math.max(0.7, pixelRatio * 0.85); resize(); }
    }
  }
}

// ---------------------------------------------------------------- 起動
function boot() {
  mountLogos();                                                     // タイトル・カウントダウン・リザルトの ORPHE ロゴ
  if (NOTES) NOTES.init({ game: 'SURF', title: 'SUPER VIRTUAL SURF', onToggle: SM?.pauseInput });   // 改善メモ（左下のボタン）
  wireInput();
  if (SM) SM.connect({ placeholders: ['#toolkit_placeholder1', '#toolkit_placeholder2'], messageElement: '#ble-support-message' });
  // スタンス: タイトルと接続パネルのボタン（同じ data-stance）。選んだスタンスはこの端末に覚える
  for (const b of document.querySelectorAll('button[data-stance]')) {
    b.addEventListener('click', () => { if (setStance(b.dataset.stance)) { audio.init(); audio.ui(); } });
  }
  setStance(stance, false);
  ui.setRestartText(SM && SM.RESTART_HINT ? SM.RESTART_HINT : '');
  document.getElementById('start-btn').addEventListener('click', () => startHeat());
  document.getElementById('retry').addEventListener('click', () => startHeat());
  document.getElementById('btn-title').addEventListener('click', () => cutTo(enterTitle));
  document.getElementById('btn-sound').addEventListener('click', toggleMute);
  document.getElementById('btn-fullscreen').addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.().catch(() => {});
  });
  window.addEventListener('pointerdown', () => audio.init(), { once: true });
  ui.setMuted(audio.muted);
  ui.hideCountdown(); ui.hideJudge(); ui.hideResult();
  enterTitle();
  sitPose(0); surfer.snap();
  if (DEMO) { try { audio.init(); } catch { /* 自動再生が止められた */ } }
  requestAnimationFrame((t) => { lastNow = t; frame(t); ui.loadingDone(); });
}

// 画面確認用（shot.mjs の eval から読む・飛ぶ）
window.__surf = {
  G, R, S, TUNE, WAVES, BUOY,
  stance: () => stance, setStance,
  restart: () => ({ armed: !!gate && gate.armed, ready: !!gate && gate.ready(), n: restart.n }),
  state: () => ({ stance, L: +R.L.toFixed(2), toe: +R.toe.toFixed(2), theta: +R.theta.toFixed(2), phase: G.phase, mode: R.mode, wave: G.wave, pt: +G.pt.toFixed(2), raw: +W.raw.toFixed(2), score: +scoreOf(W.raw).toFixed(2), results: G.results.map((r) => r.score), x: +R.x.toFixed(1), u: +R.u.toFixed(2), v: +R.v.toFixed(1), flow: +G.flow.toFixed(2), total: G.finalTotal, rank: G.finalRank }),
  /** ライディングの時間を進める（'barrel' = チューブの直前、'final' = 最後の区間） */
  skip(to) {
    const cfg = cfgNow();
    if (G.phase !== 'ride') return false;
    if (to === 'barrel') G.pt = cfg.open1 * TS - 0.05;
    if (to === 'final') G.pt = (cfg.open1 + cfg.barrel) * TS + 0.1;
    if (to === 'end') G.pt = (cfg.open1 + cfg.barrel + cfg.open2) * TS - 0.3;
    return true;
  },
};

try { boot(); } catch (err) {
  console.error(err);
  ui.loadingError('読み込みに失敗しました: ' + err.message);
}
