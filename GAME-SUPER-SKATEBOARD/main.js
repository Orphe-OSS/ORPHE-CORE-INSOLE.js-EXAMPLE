// main.js — SUPER VIRTUAL SKATEBOARD のつなぎ役。
//
//   入力（SuperMotion: センサー / キーボード / デモ） → motion-ext.js（5 つの操作に読み替え）
//     → sim.js（ルール） → 見た目（world / skater / fx）・音（audio）・HUD
//
// キーボードとデモは SuperMotion.emit / SuperMotion.setVirtual に流し込むので、
// ゲーム側の処理はセンサーと同じ 1 本（SuperMotion.lean() と push / ollie / spin / flip）だけ。
//   ?demo=1          自動プレイ（タイトル → スタート → リザルト）
//   ?demo=1&fast=1   短いコース（リザルトまで 25 秒ほど）
//   ?quality=low     影・ブルームなし、低解像度（ソフトウェア描画での確認用）
//   ?device=insole   ORPHE INSOLE ×2 で遊ぶ（接続パネルの CORE / INSOLE の切り替えと同じ。切り替えは保存される）
//   ?insoleSim=1     実機なしの擬似 INSOLE（SDK のシミュレータ。?insoleSim=11 で INSL1.1 の配置）
import * as THREE from 'three';
import { buildCourse } from './course.js';
import { createSim, TUNE } from './sim.js';
import { createDemo } from './demo.js';
import { createWorld } from './world.js';
import { createSkater } from './skater.js';
import { createFx } from './fx.js';
import { AudioEngine } from './audio.js';
import { createMotionExt } from './motion-ext.js';
import { createShowcase } from './showcase.js';

const SM = window.SuperMotion;
const Notes = window.PlaytestNotes || null;                     // 改善メモ（共通部品）。なくてもゲームは動く
const memoOpen = () => !!(Notes && Notes.isOpen());             // メモ欄を開いている間はゲームを止め、入力も受けない
const $ = (id) => document.getElementById(id);
const query = new URLSearchParams(location.search);
const DEMO = query.get('demo') === '1';
const FAST = query.get('fast') === '1';
const LOW = query.get('quality') === 'low';
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const PR_OVERRIDE = clamp(Number(query.get('pr')) || 0, 0, 2);     // 確認用: 描画解像度の倍率を固定する（?pr=0.5 など）
// ORPHE CORE ×2 か ORPHE INSOLE ×2（ページ単位。toolkit の要素 ID が同じなので、切り替えはページの読み直し）
const DEVICE = SM.insole ? SM.insole.choice('skate.device') : 'core';
document.documentElement.dataset.device = DEVICE;
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } },
};
const fmt = (n) => Math.round(n).toLocaleString('en-US');

const stage = $('stage'), canvas = $('game-canvas');
let renderer, scene, camera, course, world, skater, fx, sim, st, ext, demo = null, showcase = null;
const audio = new AudioEngine();

const game = {
  screen: 'loading', t: 0, screenT: 0,
  stance: store.get('skate.stance', 'regular') === 'goofy' ? 'goofy' : 'regular',
  gain: clamp(Number(store.get('skate.gain', 1.6)) || 1.6, 0.8, 3),
  countT: 0, countN: -1, calibrated: false, goTimer: 0,
  finishT: 0, result: null, resultShown: false, resultT: 0, runs: 0,
  shownScore: 0, yawBase: 0, crouchT: 0, lastMult: 1,
  slowT: 0, slowK: 1, shake: 0, fovKick: 0, camGy: 0, camSide: 0,
  keyL: false, keyR: false, keyLeanT: -1e9, steer: 0, rawLean: 0, leanTick: 0, acc: 0, demoLean: 0,
  sparkAcc: 0, airShown: '', cueKind: '', paused: false,
};
const mirror = () => (game.stance === 'regular' ? 1 : -1);     // レギュラーは右（+x）を向いて立つ。グーフィーは左右を反転
const backFoot = () => (game.stance === 'regular' ? 1 : 0);    // 後ろ足の CORE（レギュラー = 右足 = CORE 02）
const frontFoot = () => 1 - backFoot();
const modelFoot = (physical) => (physical === frontFoot() ? 0 : 1);   // skater.js の足の番号（0 = 前足、1 = 後ろ足）

// ---------------------------------------------------------------- 画面サイズと解像度
const perf = { step: 0, acc: 0, frames: 0, slow: 0 };
const RATIOS = [1.5, 1.25, 1.0, 0.85, 0.7];
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  const pr = PR_OVERRIDE || (LOW ? 0.75 : Math.min(window.devicePixelRatio || 1, RATIOS[perf.step]));
  fx.setSize(w, h, pr);
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
function trackPerformance(dt) {
  perf.acc += dt; perf.frames++;
  if (perf.acc < 0.5) return;
  const fps = perf.frames / perf.acc; perf.acc = 0; perf.frames = 0;
  if (LOW || document.hidden) return;
  perf.slow = fps < 45 ? perf.slow + 1 : 0;
  if (perf.slow >= 4 && perf.step < RATIOS.length - 1) { perf.step++; perf.slow = 0; resize(); }
}

// ---------------------------------------------------------------- HUD まわりの小さな部品
const el = {};
function grabElements() {
  Object.assign(el, {
    time: $('hud-time'), fill: $('hud-fill'), pips: $('hud-pips'), me: $('hud-me'), dist: $('hud-dist'),
    score: $('hud-score'), scoreWrap: document.querySelector('.hud-score'), add: $('hud-add'),
    combo: $('hud-combo'), mult: $('combo-mult'), comboFill: $('combo-fill'), line: $('combo-line'),
    speed: $('hud-speed'), speedArc: $('speed-arc'), pushHint: $('push-hint'),
    cue: $('ollie-cue'), cueRing: $('ollie-ring-in'), cueWord: $('ollie-word'), cueSub: $('ollie-sub'),
    air: $('air-readout'), airTrick: $('air-trick'), airSub: $('air-sub'),
    balance: $('balance'), balName: $('balance-name'), balDot: $('balance-dot'), balDist: $('balance-dist'),
    popups: $('popups'), bail: $('bail-word'), flash: $('flash'),
  });
}
function setDigits(node, text) {
  if (node._text === text) return;
  node._text = text;
  let html = '';
  for (const ch of text) html += ch >= '0' && ch <= '9' ? `<span class="d">${ch}</span>` : `<span class="p">${ch}</span>`;
  node.innerHTML = html;
}
function setText(node, text) { if (node._text !== text) { node._text = text; node.textContent = text; } }
function restartAnim(node, cls) { node.classList.remove(cls); void node.offsetWidth; node.classList.add(cls); }
const slots = [0, 0, 0];
function popup(text, cls, sub = '') {
  const now = performance.now();
  let slot = slots.findIndex((t) => t < now);
  if (slot < 0) slot = 0;
  const life = cls.includes('trick') ? 1700 : cls.includes('gap') ? 1500 : 1200;
  slots[slot] = now + life * 0.6;
  const p = document.createElement('div');
  p.className = `popup ${cls}`;
  p.textContent = text;
  if (sub) { const s = document.createElement('small'); s.textContent = sub; p.appendChild(s); }
  // 右寄せで出す。長い名前は中央の「跳ぶ合図」にかからない幅（約 32em）に収まるよう文字を小さくする
  const size = cls.includes('big') ? 4.6 : cls.includes('gap') ? 2.4 : cls.includes('minor') ? 2 : 3.4;
  const wide = text.length * 0.52 * size;
  if (wide > 32) p.style.fontSize = `${(size * 32 / wide).toFixed(2)}em`;
  // 重ならないよう段をずらす。位置は基準の文字サイズで決めたいので em ではなく px にする
  const basePx = parseFloat(getComputedStyle(el.popups).fontSize) || 16;
  p.style.marginTop = `${slot * 5.4 * basePx}px`;
  el.popups.appendChild(p);
  setTimeout(() => p.remove(), life);
  while (el.popups.children.length > 5) el.popups.firstChild.remove();
}
function lamp(id) {
  const n = $(id); if (!n) return;
  n.classList.add('on'); clearTimeout(n._t); n._t = setTimeout(() => n.classList.remove('on'), 260);
}
let pips = [];
function buildHud() {
  el.pips.innerHTML = '';
  pips = [];
  for (const ob of course.obstacles) {
    if (ob.type === 'rail' && ob.kind === 'handrail') continue;
    const i = document.createElement('i');
    i.className = ob.type === 'rail' ? 'rail' : ob.type;
    i.style.left = `${(ob.s0 / course.len) * 100}%`;
    if (ob.type === 'rail') i.style.width = `${((ob.s1 - ob.s0) / course.len) * 100}%`;
    el.pips.appendChild(i);
    pips.push({ ob, node: i, state: '' });
  }
}
function resetHud() {
  for (const p of pips) { p.node.classList.remove('clear', 'hit'); p.state = ''; }
  el.popups.innerHTML = '';
  game.shownScore = 0; game.lastMult = 1; game.airShown = ''; game.cueKind = '';
  for (const n of [el.cue, el.air, el.balance]) n.classList.remove('on', 'now', 'armed', 'trick', 'danger', 'ramp');
  el.combo.classList.remove('hot', 'max', 'broken', 'bump');
  setText(el.mult, '×1'); el.line.textContent = '';
  el.comboFill.style.transform = 'scaleX(0)';
}
function applyStance() {
  for (const b of document.querySelectorAll('#stance-row .mode-btn')) {
    const on = b.dataset.stance === game.stance;
    b.classList.toggle('on', on); b.setAttribute('aria-checked', on ? 'true' : 'false');
  }
  setText($('dock-role-0'), game.stance === 'regular' ? '左足・前' : '左足・後ろ');
  setText($('dock-role-1'), game.stance === 'regular' ? '右足・後ろ' : '右足・前');
  // つま先側に踏むと曲がる向き（レギュラー = 右）を、メーターの右に出す
  setText($('dock-meter-l'), game.stance === 'regular' ? 'HEEL' : 'TOE');
  setText($('dock-meter-r'), game.stance === 'regular' ? 'TOE' : 'HEEL');
  if (skater) skater.setMirror(mirror());
}
function showBest() {
  const best = store.get(FAST ? 'skate.best.fast' : 'skate.best', null);
  setText($('best-score'), best ? fmt(best.score) : '—');
  setText($('best-rank'), best ? best.rank : '—');
}

// ---------------------------------------------------------------- ORPHE のロゴ（DOM）
/** data-orphe-logo を持つ要素にロゴを差し込む。カウントダウンの輪はループのマークを 2 本のパスのまま入れる（左右の輪を別々に動かす）。 */
function mountLogos() {
  const B = window.ORPHE_BRAND;
  if (!B) return;                                   // 共通部品がなければ文字の「ORPHE」のまま
  for (const n of document.querySelectorAll('[data-orphe-logo]')) {
    const img = B.logoElement({ part: n.dataset.orpheLogo || 'full', color: '#ffffff' });
    n.textContent = ''; n.appendChild(img);
  }
  const loop = $('count-loop');
  if (loop) {
    loop.innerHTML = B.logoSVG({ part: 'mark', color: '#ffffff' });
    const paths = loop.querySelectorAll('path');
    if (paths[0]) paths[0].setAttribute('class', 'loop-l');
    if (paths[1]) paths[1].setAttribute('class', 'loop-r');
  }
}

// ---------------------------------------------------------------- スタート／もう一度（共通ルール）
// センサーでは「両足でかかと落とし 2 回」で始める（共通部品 SuperMotion.restartGate）。タイトルもリザルトも同じしぐさ。
// 歩いて PC に近づく足音や、ジャンプ 1 回・片足だけでは始まらない。画面が出てから 2 秒は数えない。
// タイトルでも同じにしたのは、接続の確認（足踏み・ジャンプでシューズやランプが光る）を、走り出さずに試せるようにするため。
// キーボード（Enter / Space）とボタンは今まで通り。
const gateUi = { hits: 0, hitAt: 0, shown: '' };
const gate = typeof SM.restartGate === 'function'
  ? SM.restartGate({
    onRestart: () => { gateUi.hits = 0; if (!memoOpen() && (game.screen === 'title' || (game.screen === 'finish' && game.resultShown))) startRun(); },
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
  stage.classList.toggle('cinema', name === 'finish');
  if (name !== 'finish') stage.classList.remove('settled');
}
function resetRun() {
  sim.reset(); world.reset(); fx.reset(); resetHud();
  if (demo) demo.reset();
  game.yawBase = 0; game.crouchT = 0; game.slowT = 0; game.shake = 0; game.acc = 0; game.steer = 0;
  game.camGy = course.baseY(0);
  game.result = null; game.resultShown = false;
  $('result-card').classList.remove('show'); $('finish-banner').classList.remove('show');
  $('result-rank').classList.remove('show'); $('result-badge').classList.remove('show');
  audio.setGrind(false); audio.setRoll(0, false);
}
function toTitle() {
  clearTimeout(game.goTimer);
  resetRun();
  audio.stopMusic();
  showBest();
  setScreen('title');
}
function startRun() {
  audio.unlock();
  clearTimeout(game.goTimer);
  resetRun();
  game.countT = 0; game.countN = -1; game.calibrated = false;
  game.runs++;
  setScreen('countdown');
  setText($('countdown-caption'), 'READY');
  audio.startMusic(); audio.setIntensity(0);
}
function updateCountdown(dt) {
  game.countT += dt;
  const step = DEMO && FAST ? 0.45 : 0.8;
  const n = Math.floor(game.countT / step);
  if (n !== game.countN) {
    game.countN = n;
    const num = $('countdown-number');
    if (n <= 2) {
      num.textContent = String(3 - n); num.className = '';
      restartAnim(num, 'tick'); audio.count(false);
      $('count-loop').classList.remove('go'); restartAnim($('count-loop'), 'tick');     // ループのマークが左右から噛み合う
      if (n === 2 && !game.calibrated) { game.calibrated = true; SM.calibrate(); }   // 静止している「1」でゼロ点を取る
    } else {
      num.textContent = 'GO'; num.className = '';
      restartAnim(num, 'go'); audio.count(true);
      $('count-loop').classList.remove('tick'); restartAnim($('count-loop'), 'go');
      setText($('countdown-caption'), 'DROP IN');
      sim.start();
      skater.push(1); audio.push();
      game.screen = 'race'; game.screenT = 0; stage.dataset.screen = 'race';
      game.goTimer = setTimeout(() => { if (game.screen === 'race') $('countdown-layer').style.display = 'none'; }, 750);
    }
  }
}

// ---------------------------------------------------------------- 入力 → ルール
function intentPush(e) {
  if (memoOpen()) return;
  lamp('check-push');
  if (skater) skater.flashFoot(modelFoot(e.foot ?? backFoot()));
  if (game.screen === 'race') sim.push(modelFoot(e.foot ?? backFoot()));
}
function intentOllie(e) {
  if (memoOpen()) return;
  lamp('check-ollie');
  if (skater) { skater.flashFoot(0); skater.flashFoot(1); }
  // スタート／もう一度は、ジャンプ 1 回では始めない（restartGate = 両足でかかと落とし 2 回、または Enter・ボタン）
  if (game.screen === 'race') sim.ollie({ source: e.source, power: e.power || 1 });
}
function intentSpin(e) {
  if (memoOpen()) return;
  lamp('check-spin');
  if (game.screen === 'race') sim.spin(e.dir * mirror());
}
function intentTwist(e) {
  if (memoOpen()) return;
  if (game.screen === 'race') sim.twist(e.deg * mirror());
}
function intentFlip(e) {
  if (memoOpen()) return;
  lamp('check-flip');
  if (skater) skater.flashFoot(modelFoot(e.foot));
  if (game.screen === 'race') sim.flip(modelFoot(e.foot));
}

const KEY = {
  ArrowUp: () => SM.emit('stomp', { foot: backFoot(), g: 3 }),
  Space: () => SM.emit('hop', { foot: 0, both: true, g: 3.4 }),
  KeyA: () => SM.emit('spin', { foot: 0, dps: 420, dir: 1 }),
  KeyD: () => SM.emit('spin', { foot: 0, dps: -420, dir: -1 }),
  KeyS: () => SM.emit('kick', { foot: frontFoot(), power: 0.8, aim: 0 }),
  ArrowDown: () => SM.emit('kick', { foot: frontFoot(), power: 0.8, aim: 0 }),
  KeyW: () => SM.emit('kick', { foot: backFoot(), power: 0.8, aim: 0 }),
};
function onKeyDown(e) {
  if (window.PlaytestNotes && PlaytestNotes.isOpen()) return;     // 改善メモに字を打っている間はゲームを動かさない
  if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
  audio.unlock();
  if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
    if (e.code === 'ArrowLeft') game.keyL = true; else game.keyR = true;
    game.keyLeanT = performance.now();
    e.preventDefault(); return;
  }
  if (e.code === 'Enter') {
    if (game.screen === 'title' || (game.screen === 'finish' && game.resultShown)) startRun();
    e.preventDefault(); return;
  }
  if (e.code === 'Escape') { if (game.screen !== 'title' && game.screen !== 'loading') toTitle(); return; }
  if (e.code === 'KeyM') { $('btn-sound').click(); return; }
  if (KEY[e.code]) {
    e.preventDefault();
    if (e.repeat) return;
    if (e.code === 'Space' && game.screen === 'title') { startRun(); return; }
    if (e.code === 'Space' && game.screen === 'finish') { if (game.resultShown) startRun(); return; }
    KEY[e.code]();
  }
}
function onKeyUp(e) {
  if (window.PlaytestNotes && PlaytestNotes.isOpen()) { game.keyL = game.keyR = false; return; }
  if (e.code === 'ArrowLeft') game.keyL = false;
  if (e.code === 'ArrowRight') game.keyR = false;
  if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') game.keyLeanT = performance.now();
}
/** 傾き（-1 = 左 .. +1 = 右）を SuperMotion から読む。キーボード／デモは setVirtual 経由で同じ値になる。 */
function readSteer() {
  const now = performance.now();
  const keyHeld = game.keyL || game.keyR;
  const virtual = DEMO || !SM.anyConnected() || keyHeld || now - game.keyLeanT < 1200;
  if (virtual) {
    const dir = DEMO ? game.demoLean : (game.keyR ? 1 : 0) - (game.keyL ? 1 : 0);
    SM.setVirtual({ active: true, lean: { forward: dir * mirror(), side: 0 } });
  } else SM.setVirtual({ active: false });
  const L = SM.lean();
  game.rawLean = L.forward;
  // つま先側（forward +）に踏むと、体の正面の方向へ曲がる（レギュラー = 右、グーフィー = 左）
  let v = L.forward * mirror() * (virtual ? 1 : game.gain);
  if (!virtual && Math.abs(v) < 0.06) v = 0;
  return clamp(v, -1, 1);
}

// ---------------------------------------------------------------- ルールからの出来事 → 演出
const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
const here = (dy = 0) => tmp.set(st.x, st.y + dy, -st.s);
function hitstop(k, t) { game.slowK = k; game.slowT = t; }
function addScoreFx(total) {
  if (total <= 0) return;
  setText(el.add, `+${fmt(total)}`); restartAnim(el.add, 'show');
  restartAnim(el.scoreWrap, 'bump'); setTimeout(() => el.scoreWrap.classList.remove('bump'), 200);
}
function onSimEvent(name, d) {
  switch (name) {
    case 'push':
      skater.push(1); audio.push();
      fx.dust(here(), LOW ? 3 : 6, 0.6);
      game.fovKick = Math.max(game.fovKick, 3);
      break;
    case 'crouch': game.crouchT = 2; audio.crouch(); break;
    case 'pop':
      game.crouchT = 0;
      skater.pop(); audio.pop(d.perfect, d.boost); audio.duck(true);
      fx.dust(here(), LOW ? 3 : 7, d.boost ? 1.2 : 0.7);
      game.fovKick = Math.max(game.fovKick, d.boost ? 7 : 2.5);
      if (d.perfect) { popup('PERFECT POP', 'gap'); fx.burst(here(0.2), [1.6, 2.8, 0.5], 10, 0.7); }
      if (d.boost) { popup('BOOST!', 'grind'); fx.burst(here(0.2), [3.0, 2.2, 0.5], 18, 1.1); fx.flash(0.6); world.crowd.cheer(0.6); }
      break;
    case 'trick':
      audio.whoosh(d.kind);
      restartAnim(el.air, 'bump');
      break;
    case 'land': {
      const a = st.air;
      if (a) game.yawBase += a.spinTarget;                       // 回った分だけ立ち位置が変わる（180 でスイッチ）
      audio.duck(false);
      if (d.into === 'ground') { skater.land(d.hard); audio.land(d.hard, d.grade === 'clean'); fx.dust(here(), LOW ? 4 : 10, 0.6 + d.hard * 0.12); game.shake = Math.max(game.shake, 0.25 + d.hard * 0.07); }
      if (d.counts && d.items.length) {
        const main = d.items[0];
        const rest = d.items.slice(1).map((i) => i.name);
        const big = d.total >= 2500;
        const sub = `+${fmt(d.total)}${d.mult > 1 ? `  ×${d.mult}` : ''}${d.grade === 'sketchy' ? '  SKETCHY' : ''}`;
        const cls = d.real ? `trick${big ? ' big' : ''}${d.grade === 'sketchy' ? ' sketchy' : ''}` : 'gap';
        popup(main.name, cls, sub);
        if (rest.length) popup(rest.join(' + '), 'gap');
        addScoreFx(d.total);
        audio.score(d.total);
        if (d.total >= 400) { world.crowd.cheer(Math.min(1.2, d.total / 3000)); if (d.total >= 1500) audio.cheer(Math.min(1.5, d.total / 5000)); }
        if (big) { fx.flash(0.8); fx.burst(here(0.6), [0.6, 2.6, 2.8], LOW ? 14 : 30, 1.3); hitstop(0.45, 0.14); }
        else if (d.real) fx.burst(here(0.4), [0.5, 2.2, 2.6], LOW ? 6 : 12, 0.8);
      } else if (d.items.length && d.total > 0) addScoreFx(d.total);
      break;
    }
    case 'grind':
      audio.grindStart(); audio.setGrind(true, st.v / TUNE.maxSpeed, d.ob.style === 'slide');
      addScoreFx(d.pts);
      fx.burst(here(0.05), [3.2, 1.8, 0.4], LOW ? 8 : 16, 0.8);
      game.shake = Math.max(game.shake, 0.3);
      world.crowd.cheer(0.5);
      setText(el.balName, d.name);
      break;
    case 'grindEnd':
      audio.setGrind(false);
      popup(`${d.name}  ${d.dist.toFixed(1)} m`, 'grind', `+${fmt(d.pts)}`);
      addScoreFx(d.pts); audio.score(d.pts);
      break;
    case 'bail':
      audio.setGrind(false); audio.duck(false); audio.bail();
      restartAnim(el.bail, 'show'); restartAnim(el.flash, 'red'); el.flash.classList.remove('white');
      fx.hit(1); fx.dust(here(), LOW ? 6 : 14, 1.4);
      game.shake = 1; hitstop(0.3, 0.22);
      if (d.ob && d.ob.type === 'barrier') world.knockBarrier(d.ob, st.x);
      game.yawBase = 0;
      break;
    case 'clear': audio.clear(); world.crowd.cheer(0.5); break;
    case 'token':
      world.tokens.take(d.index); audio.token(d.chain);
      fx.burst(tmp2.set(d.token.x, d.token.y, -d.token.s), [1.5, 2.6, 0.45], LOW ? 4 : 8, 0.6);
      break;
    case 'comboDrop':
      if (d.mult >= 2) { restartAnim(el.combo, 'broken'); audio.comboDrop(); }
      break;
    case 'gate':
      fx.confetti(here(), LOW ? 70 : 220); fx.flash(0.7);
      world.crowd.cheer(1.5);
      break;
    case 'finish': onFinish(d); break;
    default: break;
  }
}

// ---------------------------------------------------------------- ゴール / リザルト
const COMMENTS = {
  S: 'ストリートの主役。ラインもトリックも文句なし。',
  A: 'いい流れ。コンボを切らさずにもう一段つなげば S が見える。',
  B: 'セクションは越えられている。空中でスピンやフリップを足して倍率を伸ばそう。',
  C: 'まずはレールに乗ってコンボの倍率を上げよう。リングの線が良いラインの目印。',
  D: '完走おつかれさま。合図の輪が重なる瞬間にジャンプ、がコツ。',
};
function onFinish(r) {
  game.result = r; game.finishT = 0; game.resultShown = false; game.resultT = 0;
  audio.setGrind(false); audio.setRoll(0, false); audio.finish(r.rank); audio.setIntensity(0.3);
  setScreen('finish');
  setText($('finish-word'), r.timeUp ? 'TIME UP' : 'FINISH');
  restartAnim($('finish-banner'), 'show');
  world.screen.draw({ top: 'RUN SCORE', big: fmt(r.score), bottom: `RANK ${r.rank}` });
  const key = FAST ? 'skate.best.fast' : 'skate.best';
  const best = store.get(key, null);
  r.isBest = !DEMO && (!best || r.score > best.score);
  if (r.isBest) store.set(key, { score: r.score, rank: r.rank });
}
function showResult() {
  const r = game.result;
  game.resultShown = true; game.resultT = 0;
  armGate(true);                                                 // ここから 2 秒は数えない（共通ルール）
  stage.classList.add('settled');
  setText($('res-time'), r.time.toFixed(1));
  setText($('res-combo'), `×${r.bestMult}`);
  setText($('res-spots'), `${r.cleared}/${r.total}`);
  setText($('res-grind'), r.longestGrind.toFixed(1));
  setText($('res-speed'), String(Math.round(r.topSpeed * 3.6)));
  setText($('res-tricks-n'), String(r.tricks));
  setText($('res-rings'), String(r.tokens));
  setText($('res-bails'), String(r.bails));
  $('result-break').innerHTML = `トリックとライン <b>${fmt(r.score - r.timeBonus - r.tokens * TUNE.tokenPts)}</b>　リング <b>${fmt(r.tokens * TUNE.tokenPts)}</b>　タイム <b>+${fmt(r.timeBonus)}</b>`;
  const rows = [...r.list].sort((a, b) => b.pts - a.pts).slice(0, 3);
  const box = $('res-tricks');
  box.innerHTML = rows.length ? '<span class="trick-head">BEST TRICKS</span>' : '';
  rows.forEach((t, i) => {
    const row = document.createElement('div');
    row.className = `trick-row${i === 0 ? ' best' : ''}`;
    row.innerHTML = `<span class="size">#${i + 1}</span><span class="name"></span><span class="pts">+${fmt(t.pts)}</span>`;
    row.querySelector('.name').textContent = t.name;
    box.appendChild(row);
  });
  setText($('res-comment'), COMMENTS[r.rank] || '');
  const rank = $('result-rank');
  rank.dataset.rank = r.rank; rank.querySelector('span').textContent = r.rank;
  $('result-badge').classList.toggle('show', !!r.isBest);
  $('result-card').classList.add('show');
  setTimeout(() => restartAnim(rank, 'show'), 900);
  // 改善メモ: 直近の結果を渡す（メモに自動で付く。デモ以外では「楽しかった？」の★が画面下に出る）
  if (Notes) {
    const best = rows[0] ? `・ベスト ${rows[0].name}` : '';
    Notes.result({
      score: r.score, grade: r.rank,
      summary: `${r.timeUp ? 'タイムアップ' : '完走'} ${r.time.toFixed(1)}秒・最大コンボ×${r.bestMult}・転倒${r.bails}回${best}${FAST ? '（短いコース）' : ''}${DEVICE === 'insole' ? '・INSOLE' : ''}`,
    });
  }
}
function updateFinish(dt) {
  game.finishT += dt;
  if (!game.resultShown && game.finishT > (DEMO && FAST ? 1.2 : 1.9)) showResult();
  if (game.resultShown) {
    game.resultT += dt;
    const k = clamp(game.resultT / 1.1, 0, 1);
    setText($('final-score'), fmt(game.result.score * (1 - Math.pow(1 - k, 3))));
    if (Math.random() < dt * 2.5) fx.confetti(here(), LOW ? 6 : 14);
  }
}

// ---------------------------------------------------------------- HUD（毎フレーム）
function airName(a) {
  const half = Math.round(Math.abs(a.spinTarget) / Math.PI);
  const parts = [];
  if (half) parts.push(`${a.spinTarget > 0 ? 'FS' : 'BS'} ${half * 180}`);
  if (a.flips) parts.push(`${a.flips === 2 ? 'DOUBLE ' : a.flips === 3 ? 'TRIPLE ' : ''}${a.flipKind === 'heel' ? 'HEELFLIP' : 'KICKFLIP'}`);
  if (parts.length) return parts.join(' + ');
  return a.from === 'ramp' ? (a.boost ? 'BOOST AIR' : 'AIR') : a.from === 'rail' ? 'OLLIE OUT' : 'OLLIE';
}
function updateHud(dt) {
  const racing = game.screen === 'race';
  setDigits(el.time, st.t.toFixed(1));
  const prog = clamp(st.s / course.len, 0, 1);
  el.fill.style.transform = `scaleX(${prog.toFixed(4)})`;
  el.me.style.left = `${(prog * 100).toFixed(2)}%`;
  setText(el.dist, String(Math.max(0, Math.round(course.len - st.s))));
  game.shownScore += (st.score - game.shownScore) * Math.min(1, dt * 10);
  if (Math.abs(st.score - game.shownScore) < 1) game.shownScore = st.score;
  setDigits(el.score, fmt(game.shownScore));
  const kmh = Math.round(st.v * 3.6);
  setDigits(el.speed, String(kmh));
  el.speedArc.style.strokeDashoffset = String(264 * (1 - clamp(st.v / TUNE.maxSpeed, 0, 1)));
  for (const p of pips) {
    const s2 = p.ob.hit ? 'hit' : p.ob.done ? 'clear' : '';
    if (s2 !== p.state) { p.node.classList.remove('clear', 'hit'); if (s2) p.node.classList.add(s2); p.state = s2; }
  }

  // コンボ
  if (st.mult !== game.lastMult) {
    if (st.mult > game.lastMult) restartAnim(el.combo, 'bump');
    game.lastMult = st.mult;
    setText(el.mult, `×${st.mult}`);
    el.combo.classList.toggle('hot', st.mult >= 3 && st.mult < 8);
    el.combo.classList.toggle('max', st.mult >= 8);
    audio.setIntensity(clamp((st.mult - 1) / 6, 0, 1));
  }
  const alive = st.mult > 1 || st.line.length > 0;
  el.comboFill.style.transform = `scaleX(${alive ? clamp(st.comboT / TUNE.comboWindow, 0, 1).toFixed(3) : 0})`;
  const lineText = st.line.slice(-3).join('  +  ');
  if (el.line._text !== lineText) { el.line._text = lineText; el.line.innerHTML = ''; const sp = document.createElement('span'); sp.textContent = lineText; el.line.appendChild(sp); }

  // プッシュの案内: 遅いときだけ
  const sensor = SM.anyConnected() && !DEMO;
  const slow = racing && st.mode === 'ground' && st.v < 6.6 && !st.finished;
  if (el.pushHint._mode !== sensor) { el.pushHint._mode = sensor; el.pushHint.innerHTML = sensor ? '後ろ足で踏んで PUSH' : '<kbd>↑</kbd> で PUSH（後ろ足で踏む）'; }
  el.pushHint.classList.toggle('on', slow);

  // オーリーの合図
  const c = racing ? sim.cue() : null;
  let show = false;
  if (c && c.kind === 'ollie' && c.tti < 1.5) {
    show = true;
    const ideal = c.ob.type === 'barrier' ? 0.39 : c.ob.type === 'stairs' ? 0.14 : 0.3;
    const sc = 1 + clamp(c.tti - ideal, 0, 1.2) * 1.5;
    el.cueRing.style.transform = `scale(${sc.toFixed(3)})`;
    el.cue.classList.toggle('now', c.good); el.cue.classList.remove('armed', 'ramp');
    const kind = c.ob.type === 'barrier' ? 'OLLIE!' : c.ob.type === 'stairs' ? 'GAP!' : c.ob.kind === 'ledge' ? 'LEDGE!' : 'RAIL!';
    setText(el.cueWord, kind);
    setText(el.cueSub, c.ob.type === 'stairs' ? '階段の手前ぎりぎりでジャンプ' : c.ob.type === 'rail' ? 'ジャンプで乗る → GRIND' : '両足ジャンプ');
  } else if (c && (c.kind === 'ramp' || c.kind === 'boost') && c.tti < 1.6) {
    show = true;
    el.cue.classList.remove('now'); el.cue.classList.add('ramp'); el.cue.classList.toggle('armed', !!c.armed);
    el.cueRing.style.transform = `scale(${(1 + clamp(c.kind === 'boost' ? c.tti : c.tti + 0.4, 0, 1.2) * 1.5).toFixed(3)})`;
    setText(el.cueWord, c.armed ? 'BOOST READY' : 'BOOST!');
    setText(el.cueSub, c.armed ? 'リップで高く飛ぶ' : 'ランプの上でジャンプ → 高く飛ぶ');
  }
  el.cue.classList.toggle('on', show);

  // 空中のトリック名
  const a = st.air;
  const airOn = racing && st.mode === 'air' && a && !a.drop;
  el.air.classList.toggle('on', !!airOn);
  if (airOn) {
    const name = airName(a);
    setText(el.airTrick, name);
    const has = a.spinTarget !== 0 || a.flips > 0;
    el.air.classList.toggle('trick', has);
    const rem = Math.max(Math.abs(a.spinTarget - a.spinDone) / Math.PI, a.flips - a.flipProg);
    setText(el.airSub, !has ? 'ひねって SPIN ／ 足を振って FLIP' : rem > TUNE.sketchy ? '回転中…' : 'OK — 着地！');
  }

  // グラインドのバランス
  const g = st.grind;
  const grindOn = racing && st.mode === 'grind' && g;
  el.balance.classList.toggle('on', !!grindOn);
  if (grindOn) {
    el.balDot.style.left = `${(50 + clamp(g.bal, -1, 1) * 46).toFixed(1)}%`;
    el.balance.classList.toggle('danger', Math.abs(g.bal) > 0.62);
    setText(el.balDist, g.dist.toFixed(1));
  }
}

// ---------------------------------------------------------------- 接続パネル
let dockT = 0;
function updateDock(dt) {
  dockT += dt; if (dockT < 0.12) return; dockT = 0;
  const now = performance.now();
  for (let i = 0; i < 2; i++) {
    const f = SM.feet[i], live = f.connected && now - f.lastDataAt < 1500;
    $(`dock-row-${i}`).classList.toggle('connected', live);
    $(`dock-row-${i}`).classList.toggle('live', live && ext.activity(i) > 0.25);
    setText($(`dock-state-${i}`), live ? '接続中 LIVE' : '未接続');
  }
  $('dock-lean-dot').style.left = `${(50 + clamp(game.rawLean * mirror(), -1, 1) * 46).toFixed(1)}%`;
}

// ---------------------------------------------------------------- カメラ
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), camLookCur = new THREE.Vector3();
let camInit = false;
function updateCamera(dt, rawDt) {
  const k = (r) => 1 - Math.exp(-rawDt * r);
  const z = -st.s;
  const gy = course.baseY(st.s);
  game.camGy += (gy - game.camGy) * k(6);
  const air = Math.max(0, st.y - course.groundAt(st.s, st.x));
  const sp = clamp(st.v / TUNE.maxSpeed, 0, 1);
  let fov = 58, turn = 0, rate = 7;
  if (game.screen === 'title' || game.screen === 'loading') {
    const a = game.t * 0.16;
    camPos.set(2.9 + Math.sin(a) * 0.9, gy + 1.15 + Math.sin(a * 1.3) * 0.12, z + 4.4 + Math.cos(a) * 0.5);
    camLook.set(0.2, gy + 0.95, z - 4);
    fov = 50; turn = 0.2; rate = 2.5;
  } else if (game.screen === 'countdown') {
    camPos.set(st.x * 0.6 + 0.5, gy + 1.75, z + 4.6);
    camLook.set(st.x * 0.8, gy + 1.0, z - 7);
    fov = 56; rate = 2.2;
  } else if (game.screen === 'finish') {
    const a = 0.55 + game.finishT * 0.22;
    camPos.set(st.x + Math.sin(a) * 4.4, gy + 1.25 + Math.sin(game.finishT * 0.5) * 0.15, z - Math.cos(a) * 4.6);
    camLook.set(st.x, gy + 1.0, z);
    fov = 46; turn = 0.26; rate = 2.2;
  } else {
    // 追いかけるカメラ: 速いほど低く・広く、空中では少し引いて見上げる
    const g = st.grind;
    const side = g ? (g.ob.x > 0.5 ? -1.3 : g.ob.x < -0.5 ? 1.3 : 0.9) : 0;
    game.camSide += (side - game.camSide) * k(3);
    camPos.set(st.x * 0.7 + game.camSide, game.camGy + 1.72 - sp * 0.25 + air * 0.3 - (g ? 0.3 : 0), z + 3.9 + sp * 0.6 + air * 0.45 - (g ? 0.3 : 0));
    camLook.set(st.x * 0.86, game.camGy + 0.95 + air * 0.5, z - 6.5);
    fov = 58 + sp * 14 + game.fovKick;
    rate = 9;
  }
  game.fovKick = Math.max(0, game.fovKick - rawDt * 14);
  if (!camInit) { camera.position.copy(camPos); camLookCur.copy(camLook); camInit = true; }
  camera.position.lerp(camPos, k(rate));
  camLookCur.lerp(camLook, k(rate * 1.3));
  camera.fov += (fov - camera.fov) * k(5);
  camera.updateProjectionMatrix();
  camera.lookAt(camLookCur);
  if (turn) camera.rotateY(turn);
  if (game.shake > 0.01) {
    const s = game.shake * 0.09;
    camera.position.x += (Math.random() - 0.5) * s; camera.position.y += (Math.random() - 0.5) * s;
    camera.rotateZ((Math.random() - 0.5) * s * 0.25);
    game.shake = Math.max(0, game.shake - rawDt * 3.2);
  }
}

// ---------------------------------------------------------------- 見た目（毎フレーム）
const trailL = new THREE.Vector3(), trailR = new THREE.Vector3();
function updateVisuals(dt, rawDt) {
  const z = -st.s;
  const idle = game.screen === 'title' || game.screen === 'countdown' || game.screen === 'loading';
  const a = st.air, g = st.grind;
  let slope = 0;
  if (st.mode === 'grind' && g) slope = (g.ob.top(st.s + 0.3) - g.ob.top(st.s - 0.3)) / 0.6;
  else if (st.mode === 'ground') slope = (course.groundAt(st.s + 0.3, st.x) - course.groundAt(st.s - 0.3, st.x)) / 0.6;
  game.crouchT = Math.max(0, game.crouchT - dt);
  const yaw = (game.yawBase + (a ? a.spinDone : 0)) * mirror();
  skater.update(dt, {
    x: st.x, y: st.y, z, groundY: course.groundAt(st.s, st.x), yaw,
    mode: st.mode, speed: st.v, lean: game.steer, slope,
    crouch: st.rampOllie || game.crouchT > 0, idle, win: game.screen === 'finish' && st.v < 1.2,
    air: a ? { vy: st.vy, t: a.t, flipping: a.flipProg < a.flips, flipAngle: a.flipProg * Math.PI * 2 * (a.flipKind === 'heel' ? -1 : 1), drop: a.drop } : null,
    grind: g ? { bal: g.bal, slide: g.slide } : null,
    bailT: st.bailT,
  });
  skater.root.updateMatrixWorld(true);

  // 板の後ろの光の帯
  trailL.set(-0.075, 0.03, 0.36); trailR.set(0.075, 0.03, 0.36);
  skater.board.localToWorld(trailL); skater.board.localToWorld(trailR);
  const moving = game.screen === 'race' && st.mode !== 'bail';
  fx.trail(rawDt, trailL, trailR, moving ? clamp((st.v - 3.5) / 6, 0, 1) * (LOW ? 0.6 : 1) : 0, clamp((st.mult - 1) / 7, 0, 1));

  // グラインドの火花
  if (st.mode === 'grind' && g && game.screen === 'race') {
    game.sparkAcc += dt * (LOW ? 40 : 110);
    const n = Math.floor(game.sparkAcc); game.sparkAcc -= n;
    if (n) fx.sparks(tmp.set(st.x, st.y + 0.02, z + 0.1), st.v, n);
    audio.setGrind(true, st.v / TUNE.maxSpeed, g.slide);
    game.shake = Math.max(game.shake, 0.12);
  }
  audio.setRoll(st.v / TUNE.maxSpeed, st.mode === 'ground' && st.phase !== 'idle' && st.v > 0.3);

  updateCamera(dt, rawDt);
  if (showcase) {
    const now = performance.now();
    showcase.update(rawDt, {
      on: game.screen === 'title', lean: game.rawLean, feet: SM.feet,
      live: DEMO ? [false, false] : SM.feet.map((f) => f.connected && now - f.lastDataAt < 1500),
    });
  }
  world.update(dt, st.s, st.x, st.y, camera);
  fx.update(rawDt, game.screen === 'race' ? clamp((st.v - 5) / (TUNE.maxSpeed - 5), 0, 1) : 0);
}

// ---------------------------------------------------------------- メインループ
const H = 1 / 120;
let last = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const rawDt = Math.min(0.25, Math.max(0.001, (now - last) / 1000)); last = now;
  // 改善メモを開いている間はポーズ: 時計もルールも進めず、止まった絵だけ描き続ける
  const paused = memoOpen();
  if (paused !== game.paused) {
    game.paused = paused;
    stage.classList.toggle('paused', paused);
    if (paused) { game.keyL = game.keyR = false; audio.setGrind(false); audio.setRoll(0, false); }
    // メモを書いている間は「もう一度」を数えない。閉じたら、あらためて 2 秒待ってから受け付ける
    armGate(!paused && (game.screen === 'title' || (game.screen === 'finish' && game.resultShown)));
  }
  if (paused) { updateGateHint(); ext.update(); fx.render(); return; }
  game.t += rawDt; game.screenT += rawDt;
  trackPerformance(rawDt);
  ext.update();
  // センサーで遊んでいる間は「やさしめ」: 回りきらない着地を転倒にしない、グラインドのバランスをゆっくりに
  sim.setAssist(!DEMO && SM.anyConnected());

  let scale = 1;
  if (game.slowT > 0) { game.slowT -= rawDt; scale = game.slowK; }
  const dt = rawDt * scale;

  if (game.screen === 'title' && DEMO && game.screenT > (FAST ? 1.6 : 3.2)) startRun();
  if (game.screen === 'countdown') updateCountdown(rawDt);
  if (game.screen === 'countdown' || game.screen === 'race') audio.startMusic();   // 音が出せるようになった時点で始まる

  if (game.screen === 'race' || game.screen === 'finish' || game.screen === 'countdown' || game.screen === 'title') {
    game.acc += dt;
    while (game.acc >= H) {
      game.acc -= H;
      if (demo && game.screen === 'race') demo.step(H);
      if (game.leanTick++ % 2 === 0) game.steer = readSteer();     // 60 Hz 相当で傾きを読む
      sim.step(H, game.screen === 'race' ? game.steer : 0);
    }
  }
  if (game.screen === 'finish') updateFinish(rawDt);

  updateHud(rawDt);
  updateDock(rawDt);
  updateGateHint();
  updateVisuals(dt, rawDt);
  fx.render();
}

// ---------------------------------------------------------------- 起動
async function boot() {
  grabElements();
  mountLogos();
  // 看板やデッキの文字は canvas に描くので、先にフォントを読んでおく
  try { await Promise.race([document.fonts.load('400 64px "Bebas Neue"'), new Promise((r) => setTimeout(r, 2500))]); } catch { /* fall back */ }

  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = !LOW;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(58, 16 / 9, 0.2, 1600);
  course = buildCourse({ short: FAST });
  world = createWorld({ scene, renderer, course, quality: LOW ? 'low' : 'high' });
  skater = createSkater({ scene, low: LOW });
  scene.add(camera);                                           // タイトルの展示（シューズとデッキ）をカメラの子として描くため
  try { showcase = createShowcase({ camera, low: LOW }); } catch (err) { console.warn('[skate] タイトルの展示を作れませんでした', err); showcase = null; }
  fx = createFx({ renderer, scene, camera, quality: LOW ? 'low' : 'high' });
  sim = createSim(course, onSimEvent);
  st = sim.st;
  ext = createMotionExt(SM, { backFoot });
  ext.on('push', intentPush); ext.on('ollie', intentOllie); ext.on('spin', intentSpin); ext.on('twist', intentTwist); ext.on('flip', intentFlip);
  // タイトルの展示: 実際の足踏み・ジャンプ（キーボードなら ↑）で、その足のシューズが跳ねて光る
  if (showcase) {
    SM.on('stomp', (e) => { if (game.screen === 'title' && !memoOpen()) showcase.kick(e.foot); });
    SM.on('hop', (e) => { if (game.screen === 'title' && !memoOpen()) showcase.kick(e.both ? undefined : e.foot); });
  }
  if (DEMO) {
    demo = createDemo(sim, course, {
      lean: (v) => { game.demoLean = v; },
      stomp: () => SM.emit('stomp', { foot: backFoot(), g: 3 }),
      hop: () => SM.emit('hop', { foot: 0, both: true, g: 3.4 }),
      spin: (dir) => SM.emit('spin', { foot: 0, dps: dir * 420, dir }),
      kick: (which) => SM.emit('kick', { foot: which === 1 ? backFoot() : frontFoot(), power: 0.8, aim: 0 }),
    });
    $('demo-badge').hidden = false;
  }

  buildHud(); applyStance(); showBest();
  if (SM.RESTART_HINT) setText($('retry-hint-text'), SM.RESTART_HINT);      // 「もう一度」の横の文は全ゲーム共通
  // 改善メモ（左下のボタン）。HUD の COMBO と重ならない位置は style.css の .ptn-btn で調整している
  if (Notes) Notes.init({ game: 'SKATEBOARD', title: 'SUPER VIRTUAL SKATEBOARD', onToggle: SM.pauseInput });
  window.addEventListener('resize', resize);
  resize();

  // ---- ボタンとキー
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', () => { game.keyL = game.keyR = false; });
  window.addEventListener('pointerdown', () => audio.unlock(), { passive: true });
  $('start-btn').addEventListener('click', startRun);
  $('retry').addEventListener('click', startRun);
  $('btn-title').addEventListener('click', toTitle);
  for (const b of document.querySelectorAll('#stance-row .mode-btn')) {
    b.addEventListener('click', () => { game.stance = b.dataset.stance === 'goofy' ? 'goofy' : 'regular'; store.set('skate.stance', game.stance); applyStance(); });
  }
  $('btn-sound').addEventListener('click', () => {
    audio.unlock(); audio.setEnabled(!audio.enabled);
    $('btn-sound').classList.toggle('off', !audio.enabled);
    $('btn-sound').innerHTML = `<i class="bi ${audio.enabled ? 'bi-volume-up-fill' : 'bi-volume-mute-fill'}"></i>`;
  });
  $('btn-fullscreen').addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.().catch(() => {});
  });
  const range = $('gain-range');
  range.value = String(game.gain); setText($('gain-value'), game.gain.toFixed(1));
  range.addEventListener('input', () => { game.gain = clamp(Number(range.value) || 1.6, 0.8, 3); setText($('gain-value'), game.gain.toFixed(1)); store.set('skate.gain', game.gain); });

  // ---- ORPHE CORE / INSOLE（共通入力層）。フリップは誤検出しやすいので、振りのしきい値を少し上げる
  SM.th.kickDps = 520;
  try {
    SM.connect({
      placeholders: ['#toolkit_placeholder1', '#toolkit_placeholder2'], titles: ['01', '02'], messageElement: $('ble-support-message'),
      device: DEVICE, simulator: SM.insole && DEVICE === 'insole' ? SM.insole.simulatorFromQuery() : null,
    });
  } catch (err) { console.warn('[skate] 接続 UI（Toolkit）を初期化できませんでした。キーボードで遊べます。', err); }
  if (SM.insole) SM.insole.bindSwitch('#device-switch', { storageKey: 'skate.device', current: DEVICE, connected: () => SM.anyConnected() });
  else $('device-switch').hidden = true;                          // 古い共通部品のときは CORE だけ

  window.skate = { game, sim, st, course, SM, ext, skater, showcase, camera, gate, device: DEVICE };
  resetRun();
  setScreen('title');
  if (DEMO) audio.unlock();
  last = performance.now();
  requestAnimationFrame((t) => { last = t; frame(t); $('loading').classList.add('done'); });
}

boot().catch((err) => {
  console.error(err);
  const l = $('loading');
  if (l) { l.classList.remove('done'); l.classList.add('error'); $('loading-note').textContent = `読み込みに失敗しました: ${err && err.message ? err.message : err}`; }
});
