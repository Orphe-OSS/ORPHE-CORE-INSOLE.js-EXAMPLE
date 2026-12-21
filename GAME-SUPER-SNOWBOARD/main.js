// main.js — SUPER VIRTUAL SNOWBOARD のつなぎ役。
//
//   入力（SuperMotion: センサー / キーボード / デモ AI） → sim.js（ルール） → 見た目（world / rider / fx）・音・HUD
//
// キーボードとデモ AI は SuperMotion.setVirtual / SuperMotion.emit に流し込むので、
// ゲーム側の処理はセンサーと同じ 1 本（SuperMotion.lean() と 'hop' / 'spin' イベント）だけ。
//   ?demo=1          自動プレイ（タイトル → スタート → リザルト）
//   ?demo=1&fast=1   短いコース（リザルトまで 25 秒ほど）
//   ?quality=low     影・ブルームなし、低解像度（ソフトウェア描画での確認用）
import * as THREE from 'three';
import { buildCourse, clamp, lerp, smoothstep } from './course.js';
import { createSim, rankOf, TUNE } from './sim.js';
import { createAI } from './ai.js';
import { createWorld, SUN_DIR } from './world.js';
import { createRider } from './rider.js';
import { createFx } from './fx.js';
import { AudioEngine } from './audio.js';
import { createMotionExt } from './motion-ext.js';
import { createShoeWidget, mountDomLogos } from './brand.js';

const SM = window.SuperMotion;
const Notes = window.PlaytestNotes || null;          // 改善メモ（../assets/js/playtest-notes.js）
const notesOpen = () => !!(Notes && Notes.isOpen());
const $ = (id) => document.getElementById(id);
const query = new URLSearchParams(location.search);
const DEMO = query.get('demo') === '1';
const FAST = query.get('fast') === '1';
const LOW = query.get('quality') === 'low';
const PR_OVERRIDE = clamp(Number(query.get('pr')) || 0, 0, 2);     // 確認用: 描画解像度の倍率を固定する（?pr=0.4 など）
// ORPHE CORE ×2 か ORPHE INSOLE ×2（ページ単位。toolkit の要素 ID が同じなので、切り替えはページの読み直し）
//   ?device=insole / ?device=core で一時的に指定、?insoleSim=1（INSL1.1 は 11）で実機なしの擬似 INSOLE
const DEVICE = SM.insole ? SM.insole.choice('snowboard.device') : 'core';
document.documentElement.dataset.device = DEVICE;
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } },
};

// ---------------------------------------------------------------- 3D の土台
const stage = $('stage'), canvas = $('game-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = !LOW;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.82;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(58, 16 / 9, 0.25, 30000);
const course = buildCourse({ fast: FAST });
const world = createWorld({ scene, renderer, course, quality: LOW ? 'low' : 'high' });
const rider = createRider({ lowQuality: LOW });
scene.add(rider.root, rider.blob);
rider.blob.visible = LOW;
const fx = createFx({ renderer, scene, camera, course, sunDir: SUN_DIR, quality: LOW ? 'low' : 'high' });
const U = fx.uniforms;
const audio = new AudioEngine();
const sim = createSim(course, onSimEvent);
const st = sim.st;
const ext = createMotionExt(SM);
let ai = null, aiOut = null;
// 「あなたの足」: 実際の足の傾きどおりに動く ORPHE のシューズ（接続パネルと HUD に同じものを映す）
const shoeWidget = createShoeWidget({ lowQuality: LOW });

const game = {
  screen: 'loading', t: 0, screenT: 0,
  stance: store.get('snowboard.stance', 'regular') === 'goofy' ? 'goofy' : 'regular',
  countT: 0, countN: -1, calibrated: false, goT: 0,
  finishT: 0, summary: null, resultShown: false, resultT: 0,
  shownScore: 0, popCrouch: 0, landSquash: 0, runs: 0,
};
const toeSign = () => (game.stance === 'regular' ? 1 : -1);   // つま先側に踏んだときに曲がる向き（+ = 画面右）
let edgeGain = clamp(Number(store.get('snowboard.gain', 1.6)) || 1.6, 0.8, 3);

// ---------------------------------------------------------------- 画面サイズと解像度
const perf = { step: 0, acc: 0, frames: 0, slow: 0 };
const RATIOS = [1.5, 1.25, 1.0, 0.85, 0.7];
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  const pr = PR_OVERRIDE || (LOW ? 0.6 : Math.min(window.devicePixelRatio || 1, RATIOS[perf.step]));
  fx.setSize(w, h, pr);
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
function trackPerformance(dt) {
  perf.acc += dt; perf.frames++;
  if (perf.acc < 0.5) return;
  const fps = perf.frames / perf.acc; perf.acc = 0; perf.frames = 0;
  if (LOW || document.hidden) return;
  perf.slow = fps < 45 ? perf.slow + 1 : 0;
  if (perf.slow >= 4 && perf.step < RATIOS.length - 1) { perf.step++; perf.slow = 0; resize(); }
}

// ---------------------------------------------------------------- HUD まわりの小さな部品
const el = {
  time: $('hud-time'), fill: $('hud-fill'), pips: $('hud-pips'), me: $('hud-me'), dist: $('hud-dist'),
  score: $('hud-score'), scoreWrap: document.querySelector('.hud-score'), add: $('hud-add'),
  gates: $('hud-gates'), gatesOf: $('hud-gates-of'), flow: $('hud-flow'), flowMult: $('hud-flow-mult'), flowCells: $('hud-flow-cells'),
  edge: $('hud-edge'), edgeFill: $('edge-fill'), edgeDot: $('edge-dot'), edgeL: $('edge-name-l'), edgeR: $('edge-name-r'),
  speed: $('hud-speed'), speedArc: $('speed-arc'),
  hop: $('hop-cue'), hopRing: $('hop-ring-in'),
  air: $('air-readout'), airTrick: $('air-trick'), airSub: $('air-sub'),
  banner: $('section-banner'), popups: $('popups'), section: $('hud-section'),
};
function setDigits(node, text) {
  if (node._text === text) return;
  node._text = text;
  let html = '';
  for (const ch of text) html += ch >= '0' && ch <= '9' ? `<span class="d">${ch}</span>` : `<span class="p">${ch}</span>`;
  node.innerHTML = html;
}
function setText(node, text) { if (node._text !== text) { node._text = text; node.textContent = text; } }
function restartAnim(node, cls) { node.classList.remove(cls); void node.offsetWidth; node.classList.add(cls); }
const fmt = (n) => Math.round(n).toLocaleString('en-US');
let popupSlot = 0;
function popup(text, cls, sub = '') {
  const p = document.createElement('div');
  p.className = `popup ${cls}`;
  p.textContent = text;
  if (sub) { const s = document.createElement('small'); s.textContent = sub; p.appendChild(s); }
  if (cls === 'gate' || cls === 'perfect' || cls === 'miss') { p.style.top = `${(popupSlot++ % 2) * 0.9}em`; }
  el.popups.appendChild(p);
  setTimeout(() => p.remove(), cls.startsWith('trick') ? 2000 : 1300);
  while (el.popups.children.length > 5) el.popups.firstChild.remove();
}
function lamp(id) {
  const n = $(id); if (!n) return;
  n.classList.add('on'); clearTimeout(n._t); n._t = setTimeout(() => n.classList.remove('on'), 260);
}
const pips = { gates: [], kickers: [] };
function buildHud() {
  el.pips.innerHTML = '';
  pips.gates = course.gates.map((g) => { const i = document.createElement('i'); i.className = 'gate'; i.style.left = `${(g.s / course.finish) * 100}%`; el.pips.appendChild(i); return i; });
  pips.kickers = course.kickers.map((k) => { const i = document.createElement('i'); i.className = 'kicker'; i.style.left = `${(k.lip / course.finish) * 100}%`; el.pips.appendChild(i); return i; });
  el.flowCells.innerHTML = '<i></i>'.repeat(TUNE.FLOW_MAX);
  setText(el.gatesOf, `/${course.gates.length}`);
}
function resetHud() {
  for (const p of [...pips.gates, ...pips.kickers]) p.classList.remove('clear', 'hit');
  el.popups.innerHTML = '';
  game.shownScore = 0;
  el.hop.classList.remove('on', 'now', 'armed'); el.air.classList.remove('on');
  setText(el.section, 'BLUEBIRD RUN');
}
function applyStance() {
  for (const b of document.querySelectorAll('#stance-row .mode-btn')) {
    const on = b.dataset.stance === game.stance;
    b.classList.toggle('on', on); b.setAttribute('aria-checked', on ? 'true' : 'false');
  }
  // 画面の右に曲がる側の名前を右に出す
  setText(el.edgeL, game.stance === 'regular' ? 'HEEL' : 'TOE');
  setText(el.edgeR, game.stance === 'regular' ? 'TOE' : 'HEEL');
  setText($('dock-name-l'), game.stance === 'regular' ? 'HEEL' : 'TOE');
  setText($('dock-name-r'), game.stance === 'regular' ? 'TOE' : 'HEEL');
  world.setExhibit(game.screen === 'title' || game.screen === 'loading', toeSign());
  store.set('snowboard.stance', game.stance);
}

// ---------------------------------------------------------------- スタート／もう一度（共通ルール）
// センサーでは「両足でかかと落とし 2 回」で始める（共通部品 SuperMotion.restartGate）。タイトルもリザルトも同じしぐさ。
// 歩いて PC に近づく足音や、ジャンプ 1 回・片足だけでは始まらない。画面が出てから 2 秒は数えない。
// タイトルでも同じにしたのは、接続の確認（傾きのメーターや HOP のランプ）を、滑り出さずに試せるようにするため。
// キーボード（Enter / Space）とボタンは今まで通り。
const gateUi = { hits: 0, hitAt: 0, shown: '' };
const gate = typeof SM.restartGate === 'function'
  ? SM.restartGate({
    onRestart: () => { gateUi.hits = 0; if (!notesOpen() && (game.screen === 'title' || (game.screen === 'finish' && game.resultShown))) startCountdown(); },
    onProgress: (n) => { gateUi.hits = n; gateUi.hitAt = performance.now(); updateGateHint(); },   // 丸はすぐ点ける（描画を待たない）
  })
  : null;                                                        // 古い super-motion.js のときは Enter / ボタンだけ
const GATE_WINDOW_MS = 2500;                                     // restartGate の windowMs と同じ（1 回目の表示を消すまで）
function armGate(on) {
  if (!gate) return;
  if (on) gate.arm(); else gate.disarm();
  gateUi.hits = 0;
}
/** ヒントの横の 2 つの丸: 受け付けを始めたら明るくなり、かかと落としを数えるたびに 1 つ点く。 */
function updateGateHint() {
  if (gateUi.hits && performance.now() - gateUi.hitAt > GATE_WINDOW_MS) gateUi.hits = 0;
  const key = `${gate && gate.ready() ? 'r' : ''}${gateUi.hits}`;
  if (key === gateUi.shown) return;
  gateUi.shown = key;
  for (const id of ['start-hint', 'retry-hint']) {
    const n = $(id); if (!n) continue;
    n.classList.toggle('ready', key[0] === 'r');
    n.dataset.hits = String(gateUi.hits);
  }
}

// ---------------------------------------------------------------- 画面の切り替え
function setScreen(name) {
  game.screen = name; game.screenT = 0;
  armGate(name === 'title');                                     // リザルトでは、結果のカードが出たとき（showResult）に数え始める
  stage.dataset.screen = name;
  $('start-layer').style.display = name === 'title' ? '' : 'none';
  $('countdown-layer').style.display = name === 'countdown' ? '' : 'none';
  $('finish-layer').style.display = name === 'finish' ? '' : 'none';
  if (name !== 'finish') { stage.classList.remove('settled'); $('result-card').classList.remove('show'); $('finish-banner').classList.remove('show'); }
  world.setExhibit(name === 'title', toeSign());          // ORPHE のシューズの展示はタイトルのあいだだけ
  if (shoeWidget) shoeWidget.redraw();
}
function showBest() {
  const best = store.get(FAST ? 'snowboard.best.fast' : 'snowboard.best', null);
  setText($('best-score'), best ? fmt(best.score) : '—');
  setText($('best-rank'), best ? best.rank : '—');
}
function toTitle() {
  ext.reset(); sim.reset(); world.reset(); fx.reset(); resetHud();
  cam.snap = true;
  showBest();
  setScreen('title');
}
function startCountdown() {
  if (game.screen === 'countdown' || game.screen === 'race') return;
  audio.init();
  ext.reset(); sim.reset(); world.reset(); fx.reset(); resetHud();
  ai = DEMO ? createAI(course, sim, { skill: 0.93, seed: 7 + game.runs * 13 }) : null; aiOut = null;
  game.countT = 0; game.countN = -1; game.calibrated = false; game.goT = 0;
  game.finishT = 0; game.summary = null; game.resultShown = false; game.runs++;
  cam.x = st.x;
  $('countdown-caption').textContent = 'READY'; $('countdown-note').style.visibility = '';
  { const loop = $('count-loop-wrap'); if (loop) loop.className = 'count-loop'; }
  setScreen('countdown');
}
const COUNT_STEP = FAST ? 0.45 : 0.85;
function countdownStep(h) {
  game.countT += h;
  const n = Math.floor(game.countT / COUNT_STEP);
  // 静止している間（"2" のあたり）に傾きのゼロ点を取る
  if (!game.calibrated && game.countT > COUNT_STEP * 1.5) { game.calibrated = true; if (SM.anyConnected()) SM.calibrate(); }
  if (n !== game.countN) {
    game.countN = n;
    const num = $('countdown-number');
    const loop = $('count-loop-wrap');
    if (n < 3) { num.textContent = String(3 - n); num.className = ''; void num.offsetWidth; num.className = 'tick'; audio.beep(false); if (loop) { loop.className = 'count-loop'; void loop.offsetWidth; loop.className = 'count-loop tick'; } }
    else {
      num.textContent = 'GO'; num.className = ''; void num.offsetWidth; num.className = 'go';
      if (loop) { loop.className = 'count-loop'; void loop.offsetWidth; loop.className = 'count-loop go'; }
      $('countdown-caption').textContent = 'DROP IN'; $('countdown-note').style.visibility = 'hidden';
      audio.beep(true);
      sim.start();
      setScreen('race');
      $('countdown-layer').style.display = ''; game.goT = 0.8;     // GO の文字だけ少し残す
    }
  }
}
/** キーボードの決定（Enter / Space）。センサーのスタート／もう一度は restartGate（両足でかかと落とし 2 回）が受ける。 */
function confirmAction() {
  if (game.screen === 'title') startCountdown();
  else if (game.screen === 'finish' && game.resultShown && game.resultT > 0.4) startCountdown();
}

// ---------------------------------------------------------------- 入力（センサー / キーボード / デモを SuperMotion に集める）
const keys = new Set();
const input = { steer: 0, tuck: 0, forward: 0, side: 0, virtual: true, hopT: -1e9 };
const dz = (v, d) => (Math.abs(v) <= d ? 0 : (v - Math.sign(v) * d) / (1 - d));
window.addEventListener('keydown', (e) => {
  if (notesOpen()) return;                           // 改善メモを書いている間は、ゲームはキーに反応しない
  const k = e.code;
  if (e.target && e.target.tagName === 'INPUT') return;
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(k)) e.preventDefault();
  if (e.repeat || e.metaKey || e.ctrlKey) return;
  audio.init();
  if (k === 'Escape') { toTitle(); return; }
  if (k === 'KeyM') { toggleMute(); return; }
  if (DEMO) return;
  keys.add(k);
  if (k === 'Space') SM.emit('hop', { foot: 0, both: true, key: true });
  else if (k === 'KeyA') SM.emit('spin', { dir: -1, key: true });
  else if (k === 'KeyD') SM.emit('spin', { dir: 1, key: true });
  else if (k === 'Enter') confirmAction();
});
window.addEventListener('keyup', (e) => { if (notesOpen()) return; keys.delete(e.code); });
window.addEventListener('blur', () => keys.clear());

SM.on('hop', (e) => {
  // 離地（motion-ext）で拾ったジャンプの、着地の衝撃（共通層の hop）は捨てる
  if (e.source === 'sensor' && !e.ext && ext.recentlyAirborne(e.t)) return;
  if (notesOpen()) return;
  lamp('check-hop'); input.hopT = performance.now();
  if (game.screen === 'race') sim.hop();
  else if (e.source !== 'sensor' && !e.auto) confirmAction();   // Space（キーボード）。センサーのジャンプ 1 回では始めない
});
SM.on('spin', (e) => {
  if (e.source === 'sensor' && !e.ext) return;      // センサーのひねりは motion-ext（角度の積分）で拾う
  if (notesOpen()) return;
  lamp('check-spin');
  if (game.screen === 'race') sim.spin(e.dir ?? Math.sign(e.dps || 1));
});

function readInput() {
  const keySteer = (keys.has('ArrowRight') ? 1 : 0) - (keys.has('ArrowLeft') ? 1 : 0);
  const keyTuck = (keys.has('ArrowUp') ? 1 : 0) - (keys.has('ArrowDown') ? 1 : 0);
  let virt = null;
  if (DEMO) virt = aiOut && game.screen === 'race' ? aiOut : { steer: 0, tuck: 0 };
  else if (keySteer || keyTuck || !SM.anyConnected()) virt = { steer: keySteer, tuck: keyTuck };
  const ts = toeSign();
  // lean().forward は「つま先側 +」、side は「右足側 +」。画面の左右・前足後ろ足に直すのはスタンスしだい
  if (virt) SM.setVirtual({ active: true, lean: { forward: virt.steer * ts, side: -virt.tuck * ts } });
  else SM.setVirtual({ active: false });
  const L = SM.lean();
  input.forward = L.forward; input.side = L.side; input.virtual = !!virt;
  input.steer = clamp(dz(L.forward, virt ? 0 : 0.06) * (virt ? 1 : edgeGain), -1, 1) * ts;
  input.tuck = clamp(dz(-L.side * ts, virt ? 0 : 0.3) * (virt ? 1 : 1.4), -1, 1);
  if (Math.abs(L.forward) > 0.3) lamp('check-edge');
}
/** A / D を押している間は回り続ける（次の 180° を足していく）。離すと、いまの 180° で止まる。 */
function holdSpin() {
  if (DEMO || !st.air) return;
  const hold = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
  if (hold && Math.abs(st.rotT - st.rot) < 55 && Math.sign(st.rotT - st.air.startRot || hold) === hold) SM.emit('spin', { dir: hold, key: true });
}
function demoStep(h) {
  if (game.screen === 'title' && game.screenT > (FAST ? 1.2 : 2.6)) startCountdown();
  else if (game.screen === 'race' && ai) {
    aiOut = ai.think(h);
    for (const ev of aiOut.events) {
      if (ev[0] === 'hop') SM.emit('hop', { foot: 0, both: true, demo: true });
      else SM.emit('spin', { dir: ev[1], demo: true });
    }
  } else if (game.screen === 'finish' && game.resultShown && game.resultT > 16) toTitle();
}

// ---------------------------------------------------------------- トリックの名前
const bodyGrab = (g) => (g && game.stance === 'goofy' ? { toe: 'heel', heel: 'toe', nose: 'nose', tail: 'tail' }[g] : g) || null;
const GRAB_NAME = { toe: 'INDY', heel: 'MELON', nose: 'NOSE GRAB', tail: 'TAIL GRAB' };
function trickName(t) {
  // レギュラーは反時計回り（dir < 0）がフロントサイド、グーフィーはその逆
  const front = (t.dir < 0) === (game.stance === 'regular');
  const grab = GRAB_NAME[bodyGrab(t.grab)] || '';
  if (t.deg > 0) return `${front ? 'FS' : 'BS'} ${t.deg}${grab ? ' ' + grab : ''}`;
  if (grab) return grab.includes('GRAB') ? grab : `${grab} AIR`;
  return 'STRAIGHT AIR';
}

// ---------------------------------------------------------------- sim からのイベント → 演出
const pos = new THREE.Vector3(), nrm = new THREE.Vector3(0, 1, 0);
const dirX = () => Math.sin(st.psi), dirZ = () => -Math.cos(st.psi);
function addScore(points) {
  if (points <= 0) return;
  setText(el.add, `+${fmt(points)}`); restartAnim(el.add, 'show');
  el.scoreWrap.classList.add('bump'); clearTimeout(el.scoreWrap._t); el.scoreWrap._t = setTimeout(() => el.scoreWrap.classList.remove('bump'), 220);
}
function onSimEvent(name, p) {
  pos.set(st.x, st.y, -st.s);
  switch (name) {
    case 'popArmed':
      game.popCrouch = 0.5; world.kickerArmed(p.kicker.index); audio.popReady(); el.hop.classList.add('armed');
      break;
    case 'spinArmed': audio.click(); break;
    case 'takeoff':
      fx.burst(pos, dirX(), dirZ(), st.v, p.kicker ? 0.55 : 0.25); fx.trailBreak();
      if (p.kicker) { cam.shake = Math.max(cam.shake, 0.25); if (p.pop === 'none') audio.pop('none'); }
      else if (p.pop === 'ollie') audio.pop('late');
      el.hop.classList.remove('on', 'now', 'armed');
      break;
    case 'pop': {
      const label = { perfect: 'PERFECT POP', good: 'GOOD POP', early: 'EARLY', late: 'LATE' }[p.quality] || 'POP';
      popup(label, 'pop'); audio.pop(p.quality);
      if (p.quality === 'perfect') { U.uFlash.value = 0.14; world.cheer(0.5); }
      break;
    }
    case 'spinQueued': audio.whoosh(clamp(p.dir, -1, 1) * 0.5, 0.8); break;
    case 'spinTick': audio.whoosh(-p.dir * 0.4, 1); break;
    case 'grab': audio.grab(); break;
    case 'touch': fx.burst(pos, dirX(), dirZ(), st.v, 0.15); break;
    case 'land': {
      const power = clamp(p.impact / 13, 0.2, 1);
      fx.burst(pos, dirX(), dirZ(), st.v, power);
      audio.land(power, p.result === 'clean');
      cam.shake = Math.max(cam.shake, 0.3 + power * 0.7); game.landSquash = 1;
      if (p.kicker) pips.kickers[p.kicker.index]?.classList.add(p.result === 'crash' ? 'hit' : 'clear');
      if (p.result === 'crash') break;
      if (p.points > 0) {
        const big = p.points >= 3000;
        popup(trickName(p) + (p.result === 'sketchy' ? '…' : ''), `trick${big ? ' big' : ''}`, `${p.result === 'sketchy' ? 'SKETCHY  ' : ''}+${fmt(p.points)}`);
        audio.trick(p.points); addScore(p.points);
        if (big) { world.cheer(Math.min(1, p.points / 7000)); U.uFlash.value = Math.max(U.uFlash.value, 0.1); }
      }
      break;
    }
    case 'crash':
      popup('CRASH', 'crash'); audio.crash(); U.uHit.value = 1; cam.shake = 1.2;
      break;
    case 'gate': {
      const g = p.gate;
      world.gateResult(g.index, true, p.side);
      const c = g.color === 'red' ? [1.0, 0.25, 0.35] : [0.2, 0.55, 1.0];
      fx.gateBurst(g.x, course.height(g.x, g.s), -g.s, c[0], c[1], c[2], p.perfect);
      audio.gate(p.flow, p.perfect, clamp((g.x - st.x) / 6, -0.7, 0.7));
      popup(p.perfect ? 'PERFECT' : 'GATE', p.perfect ? 'perfect' : 'gate', `+${fmt(p.points)}`);
      addScore(p.points); pips.gates[g.index]?.classList.add('clear');
      break;
    }
    case 'gateMiss':
      world.gateResult(p.gate.index, false, p.side); audio.miss(); popup('MISS', 'miss');
      pips.gates[p.gate.index]?.classList.add('hit');
      break;
    case 'flowBreak': restartAnim(el.flow, 'broken'); break;
    case 'section':
      el.banner.querySelector('b').textContent = p.name; el.banner.querySelector('span').textContent = p.ja;
      restartAnim(el.banner, 'show'); setText(el.section, p.name); audio.section();
      break;
    case 'revert': audio.whoosh(0, 0.6); break;
    case 'finish': onFinish(p); break;
    default: break;
  }
}

// ---------------------------------------------------------------- ゴールとリザルト
function onFinish(sum) {
  game.summary = sum; game.finishT = 0; game.resultShown = false;
  setScreen('finish');
  restartAnim($('finish-banner'), 'show');
  const fxp = course.cx(course.finish), fy = course.height(fxp, course.finish);
  fx.confetti(fxp, fy + 5.5, -course.finish - 4, LOW ? 120 : 320, 12);
  fx.confetti(st.x, st.y + 3, -st.s - 10, LOW ? 60 : 160, 7);
  audio.finish(); world.cheer(1); U.uFlash.value = 0.25;
  el.hop.classList.remove('on'); el.air.classList.remove('on');
}
const COMMENTS = {
  S: 'パーフェクトに近いラン。旗門もビッグエアも決めて、ゲレンデの主役です。 / A run to remember.',
  A: 'すばらしい滑り。FLOW を切らさず回転を 1 つ増やせば S が見えます。 / So close to the top.',
  B: 'いいリズムでした。キッカーは輪が重なる瞬間に踏み切ると、高く飛べて回転が増やせます。',
  C: 'ゲートの内側をねらって早めにエッジを切り替えると FLOW がつながり、得点が伸びます。',
  D: 'まずは旗門を 1 つずつ。つま先／かかとにゆっくり体重をのせると、きれいに曲がれます。',
};
function showResult() {
  const s = game.summary; if (!s) return;
  game.resultShown = true; game.resultT = 0;
  armGate(true);                                                 // ここから 2 秒は数えない（共通ルール）
  const rank = rankOf(s.finalScore, FAST);
  const key = FAST ? 'snowboard.best.fast' : 'snowboard.best';
  const best = store.get(key, null);
  const isBest = !DEMO && (!best || s.finalScore > best.score);
  if (isBest) store.set(key, { score: s.finalScore, rank, time: s.time });
  $('result-badge').classList.toggle('show', isBest && !!best);
  setText($('res-time'), s.time.toFixed(2));
  setText($('res-gates'), `${s.gates}/${s.gatesTotal}`);
  setText($('res-speed'), String(Math.round(s.maxSpeed * 3.6)));
  setText($('res-air'), s.maxAir.toFixed(1));
  $('result-break').innerHTML = `滑走 <b>${fmt(s.score)}</b> ＋ タイムボーナス <b>${fmt(s.timeBonus)}</b>　最大 FLOW <b>×${(1 + TUNE.FLOW_STEP * s.flowMax).toFixed(1)}</b>`;
  const tricks = s.tricks.map((t, i) => ({ ...t, i })).sort((a, b) => b.points - a.points).slice(0, 4);
  const sizeName = { M: 'KICKER', L: 'BIG KICKER', XL: 'BIG AIR', ollie: 'OLLIE' };
  $('res-tricks').innerHTML = tricks.length
    ? '<span class="trick-head">BEST TRICKS</span>' + tricks.map((t, n) => `<div class="trick-row${n === 0 ? ' best' : ''}${t.result === 'sketchy' ? ' sketchy' : ''}"><span class="size">${sizeName[t.size] || ''}</span><span class="name">${trickName(t)}${t.result === 'sketchy' ? ' (SKETCHY)' : ''}</span><span class="pts">+${fmt(t.points)}</span></div>`).join('')
    : '<span class="trick-head">NO TRICKS — キッカーで Space / ジャンプ、空中で A・D / ひねり</span>';
  $('res-comment').textContent = COMMENTS[rank] + (s.crashes ? `　転倒 ${s.crashes} 回。回転は着地の前に止めましょう。` : '');
  const top = isBest ? s.finalScore : best ? best.score : s.finalScore;
  $('res-board').innerHTML = `<span class="me">自己ベスト BEST<b>${fmt(top)}</b></span><span>パーフェクトゲート<b>${s.perfect}</b></span><span>合計エア<b>${s.airTotal.toFixed(1)} 秒</b></span>`;
  const rk = $('result-rank');
  rk.dataset.rank = rank; rk.querySelector('span').textContent = rank; rk.classList.remove('show');
  game.rank = rank; game.rankShown = false;
  $('final-score').textContent = '0';
  $('result-card').classList.add('show'); stage.classList.add('settled');
  // 改善メモに「直近の結果」として残す（デモのときは★の問いは出ない）
  if (Notes) {
    const bestTrick = tricks[0] ? `・ベスト ${trickName(tricks[0])}` : '';
    Notes.result({
      score: s.finalScore, grade: rank,
      summary: `${FAST ? '短縮コース ' : ''}${s.time.toFixed(1)} 秒・ゲート ${s.gates}/${s.gatesTotal}・トリック ${s.tricks.length} 本${bestTrick}・転倒 ${s.crashes} 回${DEVICE === 'insole' ? '・INSOLE' : ''}`,
    });
  }
}
function resultStep(dt) {
  game.resultT += dt;
  const s = game.summary;
  const k = smoothstep(0.2, 1.5, game.resultT);
  setText($('final-score'), fmt(Math.round((s.finalScore * k) / 10) * 10));
  if (!game.rankShown && game.resultT > 1.6) {
    game.rankShown = true; $('result-rank').classList.add('show'); audio.rank(game.rank);
    if (game.rank === 'S' || game.rank === 'A') fx.confetti(st.x, st.y + 4, -st.s, LOW ? 80 : 220, 6);
  }
}

// ---------------------------------------------------------------- カメラ
const cam = { pos: new THREE.Vector3(0, 30, 20), look: new THREE.Vector3(), x: 0, fov: 50, shake: 0, airK: 0, snap: true, roll: 0, rate: 3 };
const tp = new THREE.Vector3(), tl = new THREE.Vector3(), fwd = new THREE.Vector3(), right = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const tAhead = new THREE.Vector3();
function updateCamera(dt) {
  const k = (r) => 1 - Math.exp(-dt * r);
  let fov = 58, rate = 3, roll = 0;
  const yG = course.height(st.x, st.s);
  if (game.screen === 'title' || game.screen === 'loading') {
    // スタート台の斜め前から見上げる。ライダーは画面の右
    // ライダーの胸の側（レギュラーは右、グーフィーは左）に回る
    const a = (1.02 + Math.sin(game.t * 0.13) * 0.17) * toeSign(), R = 7.2;
    tp.set(st.x + Math.sin(a) * R, 0, -(st.s + Math.cos(a) * R));
    tp.y = Math.max(course.height(tp.x, -tp.z) + 0.7, st.y + 1.0 + Math.sin(game.t * 0.21) * 0.15);
    tl.set(st.x, st.y + 2.05, -st.s);                    // 少し上を見て、ライダーを接続パネルの下に収める
    fwd.subVectors(tl, tp).normalize(); right.crossVectors(fwd, UP).normalize();
    tl.addScaledVector(right, -2.3);
    fov = 44; rate = 2.5;
  } else if (game.screen === 'finish') {
    // 後ろから前へ回り込み、ライダーを画面の右に置く（左にリザルト）
    const e = smoothstep(0.3, 3.2, game.finishT);
    const a = lerp(Math.PI, 0.75, e), R = lerp(8, 6.2, e);
    tp.set(st.x + Math.sin(a) * R, 0, -(st.s + Math.cos(a) * R));
    tp.y = Math.max(course.height(tp.x, -tp.z) + 0.9, st.y + lerp(2.8, 1.4, e));
    tl.set(st.x, st.y + 1.1, -st.s);
    fwd.subVectors(tl, tp).normalize(); right.crossVectors(fwd, UP).normalize();
    tl.addScaledVector(right, -2.0 * e);
    fov = lerp(60, 46, e); rate = 5;
  } else {
    // 追いかけるカメラ: フォールラインの真後ろ・少し上。左右は遅れてついていく（カービングが横の動きとして見える）
    const speedK = clamp(st.v / TUNE.V_MAX, 0, 1);
    cam.airK += ((st.air && st.airH > 0.4 ? 1 : 0) - cam.airK) * k(4);
    const D = 4.4 + speedK * 1.0 + cam.airK * 1.1;
    const camS = st.s - D;
    cam.x += (st.x - cam.x) * k(4.2);
    const gy = course.height(cam.x, camS);
    // 空中では高さの半分だけついていき、見上げる（高く飛んでいるのが分かる）
    tp.set(cam.x, Math.max(gy + 1.1, yG + 2.25 + st.airH * 0.5), -camS);
    const ahead = lerp(14, 7, cam.airK);
    tAhead.set(st.x + Math.sin(st.psi) * ahead * 0.5, course.height(st.x, st.s + ahead) + 1.7, -(st.s + ahead));
    tl.set(st.x, st.y + 1.0, -st.s).lerp(tAhead, lerp(0.62, 0.2, cam.airK));
    fov = 59 + speedK * 12 + cam.airK * 3;
    roll = -st.edge * 0.055 * (1 - cam.airK);
    rate = game.screen === 'countdown' ? 3.2 : Math.min(26, 3.2 + game.screenT * 22);
  }
  if (cam.snap) { cam.pos.copy(tp); cam.look.copy(tl); cam.fov = fov; cam.snap = false; }
  cam.pos.lerp(tp, k(rate)); cam.look.lerp(tl, k(rate * 1.2));
  cam.fov += (fov - cam.fov) * k(4); cam.roll += (roll - cam.roll) * k(5);
  cam.shake = Math.max(0, cam.shake - dt * 2.6);
  camera.position.copy(cam.pos);
  // 雪面に潜らないようにする
  const floor = course.height(camera.position.x, -camera.position.z) + 0.5;
  if (camera.position.y < floor) camera.position.y = floor;
  if (cam.shake > 0) {
    const s = cam.shake * cam.shake * 0.16;
    camera.position.x += (Math.random() - 0.5) * s; camera.position.y += (Math.random() - 0.5) * s * 1.4;
  }
  camera.lookAt(cam.look);
  camera.rotateZ(cam.roll);
  if (Math.abs(camera.fov - cam.fov) > 0.01) { camera.fov = cam.fov; camera.updateProjectionMatrix(); }
}

// ---------------------------------------------------------------- ライダーと雪煙
function updateRider(dt) {
  const racing = game.screen === 'race' || game.screen === 'finish';
  pos.set(st.x, st.y, -st.s);
  if (st.air) {
    const vs = Math.max(4, st.v * Math.cos(st.psi));
    nrm.set(0, 1, (st.vy / vs) * 0.6).normalize();
  } else nrm.set(-course.slopeX(st.x, st.s, 0.7), 1, course.slopeS(st.x, st.s, 0.7)).normalize();
  game.popCrouch = Math.max(0, game.popCrouch - dt);
  game.landSquash = Math.max(0, game.landSquash - dt * 3.2);
  const ap = racing && !st.air ? sim.approach() : null;
  const spinning = st.air && Math.abs(st.rotT - st.rot) > 1 ? Math.sign(st.rotT - st.rot) : 0;
  rider.place({ pos, normal: nrm, psi: st.psi, rot: st.rot, goofy: game.stance === 'goofy', crash: st.crashT > 0 ? st.crashT / TUNE.CRASH_TIME : 0, dt });
  rider.pose({
    toe: (racing ? st.edge : input.steer * 0.7) * toeSign(),
    crouch: st.air ? 0.3 : clamp(0.22 + (game.popCrouch > 0 ? 0.6 : 0) + game.landSquash * 0.6 + (ap && ap.t < 0.9 ? 0.3 : 0), 0, 1),
    air: !!st.air && st.airH > 0.12,
    tuck: st.air ? 0 : Math.max(0, st.tuck),
    grab: st.air && st.air.grabbing ? bodyGrab(st.air.grab) : null,
    spinRate: -spinning * TUNE.SPIN_RATE,
    celebrate: game.screen === 'finish' && st.v < 4,
    crash: st.crashT > 0,
    idle: !racing,
    speed: racing ? st.v : 0,
  }, dt);
  world.focusShadow(pos);
  if (LOW) {
    const yG = course.height(st.x, st.s), k = 1 / (1 + st.airH * 0.35);
    rider.blob.position.set(st.x, yG + 0.05, -st.s);
    rider.blob.scale.set(0.36 * k + 0.12, 1, 0.7 * k + 0.12);
    rider.blob.material.opacity = 0.34 * k;
  }
  // 雪煙とシュプール
  if (racing && !st.air && st.v > 1.5) {
    const e = Math.abs(st.edge), sp = clamp(st.v / 22, 0, 1.2);
    const braking = st.tuck < -0.2 || game.screen === 'finish';
    const amount = clamp(e * sp * (braking ? 1.5 : 1) + (st.crashT > 0 ? 0.5 : 0), 0, 1.3);
    if (amount > 0.1) fx.carveSpray(pos, dirX(), dirZ(), -Math.sign(st.edge) || 1, amount, st.v);
    else if (Math.random() < 0.6 * sp) fx.wake(pos, dirX(), dirZ(), st.v);
    fx.trailPoint(st.x, st.s, 0.24 + e * 0.34, 0.5 + e * 0.45);
  } else if (st.air) fx.trailPoint(0, 0, 0, 0);
}

// ---------------------------------------------------------------- HUD の更新
function updateHud(dt) {
  if (game.screen !== 'race' && game.screen !== 'countdown') return;
  setDigits(el.time, st.time.toFixed(2));
  const prog = clamp(st.s / course.finish, 0, 1);
  el.fill.style.transform = `scaleX(${prog.toFixed(4)})`;
  el.me.style.left = `${(prog * 100).toFixed(2)}%`;
  setText(el.dist, String(Math.max(0, Math.round(course.finish - st.s))));
  game.shownScore += (st.score - game.shownScore) * Math.min(1, dt * 9);
  if (Math.abs(st.score - game.shownScore) < 6) game.shownScore = st.score;
  setDigits(el.score, fmt(Math.round(game.shownScore / 10) * 10));
  setText(el.gates, String(st.gatesPassed));
  if (el.flow._n !== st.flow) {
    el.flow._n = st.flow;
    [...el.flowCells.children].forEach((c, i) => c.classList.toggle('on', i < st.flow));
    setText(el.flowMult, `×${sim.flowMult().toFixed(1)}`);
    el.flow.classList.toggle('max', st.flow >= TUNE.FLOW_MAX);
  }
  // エッジ（空中ではグラブの入力）
  const e = st.air ? input.steer : st.edge;
  el.edgeDot.style.left = `${(50 + e * 46).toFixed(1)}%`;
  el.edgeFill.style.left = `${(e >= 0 ? 50 : 50 + e * 46).toFixed(1)}%`;
  el.edgeFill.style.width = `${(Math.abs(e) * 46).toFixed(1)}%`;
  el.edge.classList.toggle('air', !!st.air);
  el.edgeL.classList.toggle('on', e < -0.3); el.edgeR.classList.toggle('on', e > 0.3);
  setDigits(el.speed, String(Math.round(st.v * 3.6)));
  el.speedArc.style.strokeDashoffset = (264 * (1 - clamp(st.v / TUNE.V_MAX, 0, 1))).toFixed(1);
  // 踏み切りの合図: 輪がしぼんで重なる瞬間がリップ
  const ap = game.screen === 'race' && !st.air && st.crashT <= 0 ? sim.approach() : null;
  const show = !!ap && ap.t < 1.7;
  el.hop.classList.toggle('on', show);
  if (show) {
    el.hopRing.style.transform = `scale(${(1 + ap.t * 1.55).toFixed(3)})`;
    el.hop.classList.toggle('now', ap.t < 0.3);
    el.hop.classList.toggle('armed', !!st.popArm);
  }
  // 空中の表示
  const a = st.air;
  const showAir = !!a && (!!a.kicker || a.pop === 'ollie') && a.t > 0.08;
  el.air.classList.toggle('on', showAir);
  if (showAir) {
    const turned = st.rot - a.startRot;
    const half = Math.round(Math.abs(turned) / 180);
    const off = Math.abs(st.rot - Math.round(st.rot / 180) * 180);
    setText(el.airTrick, trickName({ deg: half * 180, dir: Math.sign(turned) || 1, grab: a.grabT > 0.2 || a.grabbing ? a.grab : null }));
    setText(el.airSub, `${st.airH.toFixed(1)} m  ·  ${a.t.toFixed(1)} s`);
    el.air.classList.toggle('ok', off <= TUNE.LAND_CLEAN); el.air.classList.toggle('bad', off > TUNE.LAND_SKETCHY);
  }
  if (game.goT > 0) { game.goT -= dt; if (game.goT <= 0) $('countdown-layer').style.display = 'none'; }
}

// ---------------------------------------------------------------- 接続パネル
let dockT = 0;
function updateDock(dt) {
  dockT += dt; if (dockT < 0.15) return; dockT = 0;
  const now = performance.now();
  for (let i = 0; i < 2; i++) {
    const f = SM.feet[i], live = f.connected && now - f.lastDataAt < 1500;
    $(`dock-row-${i}`).classList.toggle('connected', live);
    $(`dock-row-${i}`).classList.toggle('live', live && ext.activity(i) > 0.25);
    setText($(`dock-state-${i}`), live ? '接続中 LIVE' : '未接続');
  }
  $('dock-edge-dot').style.left = `${(50 + clamp(input.forward, -1, 1) * toeSign() * 46).toFixed(1)}%`;
}
/**
 * 「あなたの足」のシューズに渡す角度。センサーがつながっていれば実際の足の角度（SuperMotion.feet[i].euler）、
 * キーボードとデモでは lean() に入れた仮想の値から同じ角度を作る（つま先側 = かかとが上がる）。
 */
const feetPose = { pitch: [0, 0], roll: [0, 0], yaw: [0, 0], goofy: false, hop: false };
const DEG = Math.PI / 180;
let lastHopSeen = -1e9;
function updateShoeWidget(dt) {
  if (!shoeWidget) return;
  const now = performance.now();
  const live = SM.feet.map((f) => f.connected && now - f.lastDataAt < 1500);
  if (!input.virtual && (live[0] || live[1])) {
    for (let i = 0; i < 2; i++) {
      const f = SM.feet[live[i] ? i : 1 - i].euler;      // 片足だけのときは、もう片方も同じ角度で見せる
      feetPose.pitch[i] = f.pitch; feetPose.roll[i] = f.roll; feetPose.yaw[i] = f.yaw * ext.th.yawSign;
    }
  } else {
    // lean().forward = 両足の pitch の平均 ÷ 25°、side =（左 − 右）÷ 30°
    const base = input.forward * 25 * DEG, diff = input.side * 15 * DEG;
    const twist = st.air && Math.abs(st.rotT - st.rot) > 1 ? Math.sign(st.rotT - st.rot) * 28 * DEG : 0;     // A / D で回っている間はひねる
    feetPose.pitch[0] = base + diff; feetPose.pitch[1] = base - diff;
    feetPose.roll[0] = feetPose.roll[1] = 0;
    feetPose.yaw[0] = feetPose.yaw[1] = -twist;
  }
  feetPose.goofy = game.stance === 'goofy';
  feetPose.hop = input.hopT !== lastHopSeen; lastHopSeen = input.hopT;
  shoeWidget.update(dt, feetPose);
}
function toggleMute() {
  audio.init(); audio.setMuted(!audio.muted);
  $('btn-sound').classList.toggle('off', audio.muted);
  $('btn-sound').innerHTML = `<i class="bi ${audio.muted ? 'bi-volume-mute-fill' : 'bi-volume-up-fill'}"></i>`;
}
function bindUi() {
  $('start-btn').addEventListener('click', () => { audio.init(); audio.click(); startCountdown(); });
  $('retry').addEventListener('click', () => { audio.click(); startCountdown(); });
  $('btn-title').addEventListener('click', () => { audio.click(); toTitle(); });
  $('btn-sound').addEventListener('click', toggleMute);
  $('btn-sound').classList.toggle('off', audio.muted);
  $('btn-fullscreen').addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen?.(); else document.documentElement.requestFullscreen?.().catch(() => {});
  });
  for (const b of document.querySelectorAll('#stance-row .mode-btn')) {
    b.addEventListener('click', () => { game.stance = b.dataset.stance; applyStance(); audio.init(); audio.click(); });
  }
  const range = $('gain-range');
  range.value = String(edgeGain); setText($('gain-value'), edgeGain.toFixed(1));
  range.addEventListener('input', () => { edgeGain = Number(range.value); setText($('gain-value'), edgeGain.toFixed(1)); store.set('snowboard.gain', edgeGain); });
  window.addEventListener('pointerdown', () => audio.init(), { once: true });
  try {
    SM.connect({
      placeholders: ['#toolkit_placeholder1', '#toolkit_placeholder2'], titles: ['01', '02'], messageElement: $('ble-support-message'),
      device: DEVICE, simulator: SM.insole && DEVICE === 'insole' ? SM.insole.simulatorFromQuery() : null,
    });
  } catch (err) { console.warn('[snowboard] 接続 UI（Toolkit）を初期化できませんでした。キーボードで遊べます。', err); }
  if (SM.insole) SM.insole.bindSwitch('#device-switch', { storageKey: 'snowboard.device', current: DEVICE, connected: () => SM.anyConnected() });
  else $('device-switch').hidden = true;                          // 古い共通部品のときは CORE だけ
  if (DEMO) $('demo-badge').hidden = false;
  // ORPHE らしさ: ロゴ（タイトル上・リザルト下・読み込み中）とカウントダウンの輪、足の傾きどおりに動くシューズ
  mountDomLogos();
  if (shoeWidget) { shoeWidget.attach($('dock-shoes')); shoeWidget.attach($('hud-shoes')); stage.classList.add('has-shoes'); }
  // 改善メモ: 左下は GATES / FLOW、右上は接続パネルなので、右下に置く（速度計は style.css で少し上げてある）
  if (Notes) Notes.init({ game: 'SNOWBOARD', title: 'SUPER VIRTUAL SNOWBOARD', corner: 'bottom-right' });
}

// ---------------------------------------------------------------- 1 フレーム
function fixedStep(h) {
  game.t += h; game.screenT += h;
  if (DEMO) demoStep(h);
  readInput();
  if (game.screen === 'countdown') countdownStep(h);
  else if (game.screen === 'race') { sim.step(h, input); holdSpin(); }
  else if (game.screen === 'finish') {
    sim.step(h, input); game.finishT += h;
    if (!game.resultShown && game.finishT > 2.3) showResult();
    if (game.resultShown) resultStep(h);
  }
}
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, DEMO ? 0.8 : 0.1); last = now;
  // 改善メモを開いている間はゲームを止める（時間・入力・音）。閉じたら続きから
  const noting = notesOpen();
  if (noting !== game.noting) {
    game.noting = noting; keys.clear(); ext.reset();
    stage.classList.toggle('noting', noting);
    // メモを書いている間は「もう一度」を数えない。閉じたら、あらためて 2 秒待ってから受け付ける
    armGate(!noting && (game.screen === 'title' || (game.screen === 'finish' && game.resultShown)));
    if (audio.ctx) { try { if (noting) audio.ctx.suspend(); else audio.ctx.resume(); } catch { /* 音が止められなくても続ける */ } }
  }
  if (dt <= 0 || game.paused || noting) { updateGateHint(); return; }
  trackPerformance(dt);
  ext.update();
  // ルールは細かく刻んで進める（描画が遅くても、踏み切りやゲートの判定がずれない）
  let left = dt;
  while (left > 1e-5) {
    const h = Math.min(left, 1 / 45); fixedStep(h); left -= h;
    if (dbg.until && dbg.until(st, game)) { dbg.until = null; game.paused = true; dbg.resolve?.('ok'); break; }
  }

  updateRider(dt);
  updateCamera(dt);
  const racing = game.screen === 'race';
  const speedK = racing || game.screen === 'finish' ? clamp(st.v / TUNE.V_MAX, 0, 1) : 0;
  U.uSpeed.value += (speedK * (st.air ? 0.75 : 1) - U.uSpeed.value) * Math.min(1, dt * 4);
  U.uAir.value += ((st.air ? 1 : 0) - U.uAir.value) * Math.min(1, dt * 5);
  U.uFlash.value = Math.max(0, U.uFlash.value - dt * 0.9);
  U.uHit.value = Math.max(0, U.uHit.value - dt * 1.6);
  camera.getWorldDirection(fwd);
  fx.dust(camera.position, fwd.x, fwd.z, st.v);
  world.update(game.t, dt, st.s, camera.position);
  fx.update(dt);
  updateHud(dt);
  updateDock(dt);
  updateGateHint();
  updateShoeWidget(dt);
  audio.update({
    speed: racing || game.screen === 'finish' ? st.v : 0, edge: st.air ? 0 : st.edge, air: !!st.air && racing,
    mode: racing || game.screen === 'countdown' ? 'run' : game.screen === 'finish' ? 'result' : game.screen === 'title' ? 'title' : 'off', dt,
  });
  fx.render();
}

// ---------------------------------------------------------------- 起動
function boot() {
  buildHud(); applyStance(); bindUi(); resize();
  if (SM.RESTART_HINT) setText($('retry-hint-text'), SM.RESTART_HINT);      // 「もう一度」の横の文は全ゲーム共通
  toTitle();
  updateRider(0.016); updateCamera(0.016);
  if (DEMO) { try { audio.init(); } catch { /* 自動再生が許可されていない */ } }
  requestAnimationFrame((t) => {
    last = t; frame(t);
    requestAnimationFrame(() => requestAnimationFrame(() => $('loading').classList.add('done')));
  });
}
try { boot(); } catch (err) {
  console.error(err);
  const l = $('loading');
  if (l) { l.classList.add('error'); l.querySelector('.loading-note').textContent = '読み込みに失敗しました。ページを再読み込みしてください / Failed to load'; }
}

// 画面確認・調整用（コンソールから状態を見る）
//   await __snow.until((st, game) => st.air && st.air.t > 0.6)  … 条件を満たしたフレームで止める / __snow.resume() で再開
const dbg = { until: null, resolve: null };
window.__snow = {
  sim, st, game, course, TUNE, SM, ext, cam, world, keys, input, shoeWidget, scene, gate, device: DEVICE,
  until(fn) { return new Promise((res) => { dbg.until = fn; dbg.resolve = res; }); },
  resume() { game.paused = false; last = performance.now(); return game.screen; },
};
