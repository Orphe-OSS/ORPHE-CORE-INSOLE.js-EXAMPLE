// main.js — SUPER VIRTUAL BREAKIN'（サイファーバトル）本体。
//
// 立ったまま遊ぶブレイキン。入力は共通入力層 SuperMotion の 3 つのイベントだけ:
//   stomp（足踏み）     … ビートの間隔ならトップロック、倍の速さならフットワーク
//   spin （足のひねり） … パワームーブ（ウインドミル → フレア → ヘッドスピン）
//   hop  （両足ジャンプ）… 着地でフリーズ。そのまま動かなければホールド
// キーボードとデモ（?demo=1）は SuperMotion.emit で同じ経路に流す。
// ライバル（CPU）は同じ採点の関数を直接呼ぶ（同じルールで踊って、同じ式で採点される）。
import * as THREE from 'three';
import * as D from './dancer.js';
import { createWorld } from './world.js';
import { createFx } from './fx.js';
import { AudioEngine, BEAT } from './audio.js';

const SM = window.SuperMotion;
const BRAND = window.ORPHE_BRAND || null;          // ORPHE のロゴ・シューズ（共通部品）
const NOTES = window.PlaytestNotes || null;        // 改善メモ（共通部品）
const QS = new URLSearchParams(location.search);
const DEMO = QS.get('demo') === '1', FAST = QS.get('fast') === '1', LOW = QS.get('quality') === 'low';
const BEAT_MS = BEAT * 1000;
const TWO_PI = Math.PI * 2;
const V3 = THREE.Vector3;
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const gauss = () => { let u = 0; for (let i = 0; i < 4; i++) u += Math.random(); return (u - 2) * 1.732; };
const fmt = (n) => Math.round(n).toLocaleString('en-US');
const kickAnim = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };

// ---------------------------------------------------------------- 調整値（実機で触る値はここに集める）
const cfg = { latencyMs: 60, mirror: true, th: {} };
try { Object.assign(cfg, JSON.parse(localStorage.getItem('breakin.cfg') || '{}')); } catch { /* ignore */ }
const saveCfg = () => { try { localStorage.setItem('breakin.cfg', JSON.stringify(cfg)); } catch { /* ignore */ } };
if (SM) for (const k of ['stompG', 'hopG', 'spinDps']) if (Number.isFinite(cfg.th[k])) SM.th[k] = cfg.th[k];

const RULE = {
  winTop: [70, 120, 180],        // トップロックの判定幅 [ms]: PERFECT / GREAT / GOOD（それより外は OFF）
  winFoot: [60, 100, 150],       // フットワーク（8 分）の判定幅 [ms]
  fastMinMs: 140,                // これより短い間隔の足踏みは同じ着地とみなして捨てる
  fastMaxMs: 430,                // これより短い間隔で踏むとフットワーク（100 BPM の 8 分 = 300 ms）
  fastStayMs: 520,               // フットワーク中はここまで遅れても続ける
  spinGain: 0.45, spinMax: 1.5, spinDecay: 0.3,     // パワームーブの勢い
  flareAt: 3, headAt: 7,         // この回転数でフレア / ヘッドスピンに上がる
  freezeGuardMs: 450,            // 着地の直後、この時間は「動いた」と見なさない
  holdMax: 4,                    // フリーズのホールドは最大 4 拍
  rivalSigma: [120, 100],        // ライバルのタイミングのばらつき [ms]（ラウンドごと）
  demoSigma: 28,
};
const TIERS = ['PERFECT', 'GREAT', 'GOOD', 'OFF BEAT'];
const TIER_VAL = [1, 0.8, 0.5, 0];
const POWER_NAMES = ['WINDMILL', 'FLARE', 'HEADSPIN'];
const POWER_ITEMS = ['windmill', 'flare', 'headspin'];
const PHASE_INFO = {
  top: ['TOPROCK', 'ビートに合わせて足踏み'],
  foot: ['FOOTWORK', '倍の速さで足踏み'],
  power: ['POWER MOVE', '足をひねって回り続けろ'],
  freeze: ['FREEZE', 'ジャンプして、止まれ！'],
};
const COL = { you: 0x22e3ff, you2: 0xb6ff3c, rival: 0xff3d6e, rival2: 0xff7a2a, gold: 0xffd34d };
const CENTER = new V3(0, 0, 0.35);
const HOME = { you: [new V3(-2.45, 0, 0.9), 1.05], rival: [new V3(2.45, 0, 0.9), -1.05] };
const MARK = { you: [new V3(-1.6, 0, -1.7), 0.2], rival: [new V3(1.6, 0, -1.7), -0.2] };

// ---------------------------------------------------------------- 踊り手（見た目の状態機械）
const TOP_SEQ = [0, 0, 1, 1, 3, 3, 2, 4];
const AXIS_Y = new V3(0, 1, 0);
class Performer {
  constructor(look, home, yaw, scale = 1) {
    this.d = new D.Dancer(look, { shadow: !LOW, orpheShoe: true });   // 踊り手の足は ORPHE のシューズ
    this.d.root.scale.setScalar(scale);
    this.d.root.position.copy(home); this.yaw = yaw;
    this.mode = 'idle'; this.t = 0; this.walk = null;
    this.stepT = 9; this.stepVar = 0; this.stepFoot = 0; this.stepN = 0;
    this.six = 0; this.sixT = 0;
    this.phi = 0; this.E = 0; this.level = 0; this.rot = 0; this.levelT = 0;
    this.fzType = 0; this.fzAt = 0;
    this.cheer = 0; this.cheerBoth = 0;
    this.center = new V3();
  }
  get pos() { return this.d.root.position; }
  goto(to, yaw, dur) { this.walk = { from: this.pos.clone(), to: to.clone(), y0: this.yaw, y1: yaw, t: 0, dur: Math.max(0.05, dur) }; }
  place(to, yaw) { this.walk = null; this.pos.copy(to); this.yaw = yaw; }
  set(mode, fade = 0.25, back = 0) { this.mode = mode; this.t = 0; this.E = 0; this.d.kick(fade, back); }
  topStep(foot) { this.stepFoot = foot; this.stepVar = TOP_SEQ[this.stepN++ % TOP_SEQ.length]; this.stepT = 0; this.mode = 'top'; this.t = 0; this.d.kick(0.075, 0.55); }
  footStep() {
    if (this.mode !== 'foot') { this.mode = 'foot'; this.t = 0; this.six = Math.round(this.six); this.sixT = this.six; this.d.kick(0.2, 0); }
    this.sixT += 1;
  }
  startPower() { this.mode = 'power'; this.t = 0; this.phi = 0; this.rot = 0; this.level = 0; this.levelT = 0; this.E = 0; this.d.kick(0.22, 0); }
  setLevel(l) { this.level = l; this.levelT = 0; this.d.kick(0.26, 0); }
  startFreeze(type, tMs) { this.mode = 'freeze'; this.t = 0; this.E = 0; this.fzType = type; this.fzAt = tMs; this.d.kick(0.13, 0.9); }
  react(sec = 1.2, both = 0) { this.cheer = sec; this.cheerBoth = both; if (this.mode === 'idle') this.d.kick(0.18, 0.4); }
  /** 姿勢を決めて関節に反映する。戻り値は、このフレームで回り切った回転の数。 */
  update(dt, beatF, time, playing) {
    this.t += dt; this.stepT += dt; this.levelT += dt;
    const T = this.d.target;
    const bp = beatF - Math.floor(beatF);
    const bounce = playing ? Math.exp(-bp * 3.2) : 0.35 + 0.3 * Math.sin(time * 3.1);
    const sway = playing ? Math.sin(beatF * Math.PI) : Math.sin(time * 1.6) * 0.5;
    let rotations = 0, walking = false;
    if (this.walk) {
      const w = this.walk; w.t = Math.min(1, w.t + dt / w.dur);
      const u = smooth(w.t);
      this.pos.lerpVectors(w.from, w.to, u); this.yaw = lerp(w.y0, w.y1, u);
      walking = w.t < 1; if (!walking) this.walk = null;
    }
    switch (this.mode) {
      case 'top': {
        const k = 1 - smooth((this.stepT - 0.16) / 0.34);
        D.poseToprock(T, this.stepVar, this.stepFoot, k, bounce * 0.6, sway * 0.5); break;
      }
      case 'foot': {
        const d = this.sixT - this.six;
        this.six += Math.min(d, Math.max(5, d * 11) * dt);
        D.poseSixStep(T, this.six); break;
      }
      case 'power': {
        const w = 0.85 + 0.7 * this.E;                    // 回転数 / 秒
        this.E = Math.max(0, this.E - RULE.spinDecay * dt);
        this.phi += TWO_PI * w * dt;
        const r = Math.floor(this.phi / TWO_PI); if (r > this.rot) { rotations = r - this.rot; this.rot = r; }
        if (this.level === 0) D.poseWindmill(T, this.phi);
        else if (this.level === 1) D.poseFlare(T, this.phi);
        else D.poseHeadspin(T, this.phi * 1.5, smooth(this.levelT / 0.9));
        break;
      }
      case 'freeze': {
        const wob = Math.sin(time * 11) * 1.6 * Math.exp(-this.t * 1.4) + Math.sin(time * 2.7) * 0.5;
        D.poseFreeze(T, this.fzType, wob);
        if (this.fzType === 1) D.spinPose(T, 0.35);
        break;
      }
      case 'win': D.poseCheer(T, Math.abs(Math.sin(time * 6.5)), 1, 1); break;
      case 'lose': D.poseSlump(T, bounce); break;
      case 'idle':
        if (walking) this._walkPose(T, beatF, time, playing);
        else if (this.cheer > 0) { this.cheer -= dt; D.poseCheer(T, bounce, smooth(this.cheer / 0.3), this.cheerBoth); }
        else D.poseBStance(T, bounce);
        break;
      default:
        if (walking) this._walkPose(T, beatF, time, playing);
        else D.poseStand(T, bounce, sway, 0);
    }
    this.d.root.rotation.y = this.yaw;
    this.d.apply(dt);
    this.center.copy(this.d.pose.hip).applyAxisAngle(AXIS_Y, this.yaw).multiplyScalar(this.d.root.scale.x).add(this.pos);
    return rotations;
  }
  _walkPose(T, beatF, time, playing) {
    const ph = (playing ? beatF : time * 1.7) * 2;
    D.poseToprock(T, 0, Math.floor(ph) & 1, 0.55 * Math.sin(Math.PI * (ph - Math.floor(ph))), 0.3, 0);
  }
}

// ---------------------------------------------------------------- 採点
function newStats() {
  return { score: 0, combo: 0, maxCombo: 0, tiers: [0, 0, 0, 0], stepSum: 0, steps: 0, kinds: new Set(), flows: 0, rotations: 0, holdBeats: 0, onBeat: 0, finishes: 0, freezes: 0, calls: 0 };
}
/** ジャッジ 3 人の採点（各 0〜100）。K はプレイヤーの持ち時間（64 拍 = 1）。 */
function categories(S, K) {
  const acc = S.stepSum / Math.max(S.steps, 24 * K);
  const tech = 85 * acc + 15 * Math.min(1, S.maxCombo / (30 * K));
  const variety = Math.min(64, S.kinds.size * 8) + Math.min(36, (S.flows / K) * 4);
  const show = Math.min(40, (S.rotations / K) * 2) + Math.min(30, (S.holdBeats / K) * 2.5) + Math.min(10, (S.onBeat / K) * 5) + Math.min(20, (S.finishes / K) * 10);
  return [tech, variety, show].map((v) => Math.round(clamp(v, 0, 100)));
}
function gradeOf(sum) { return sum >= 255 ? 'S' : sum >= 225 ? 'A' : sum >= 190 ? 'B' : sum >= 150 ? 'C' : 'D'; }

// ---------------------------------------------------------------- 起動
boot().catch((e) => console.error('[BREAKIN] boot failed', e));

async function boot() {
  const stage = $('stage');
  if (LOW) document.body.classList.add('q-low');
  // ORPHE のロゴ（タイトルの上・リザルトの下）とループのマーク（カウントダウンの輪）を共通部品から入れる
  if (BRAND) {
    const logo = BRAND.logoDataURL({ part: 'full', color: '#ffffff' });
    document.querySelectorAll('img.brand-logo').forEach((el) => { el.src = logo; });
    const loop = $('count-loop'); if (loop) loop.style.backgroundImage = `url("${BRAND.logoDataURL({ part: 'mark', color: '#ffffff' })}")`;
    stage.classList.add('has-brand');
  }
  // 改善メモ: ボタンは左下。プレイ中の早見表とタイトルの著作権表示は、style.css で少し上へ逃がしてある
  if (NOTES) NOTES.init({ game: 'BREAKIN', title: "SUPER VIRTUAL BREAKIN'" });
  const notesOpen = () => !!(NOTES && NOTES.isOpen());
  // LED ウォールや床の文字は canvas に描くので、先にフォントを読んでおく
  try { await Promise.race([document.fonts.load('120px "Bebas Neue"'), new Promise((r) => setTimeout(r, 2500))]); } catch { /* ignore */ }

  const canvas = $('game-canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = !LOW; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.1, 90);
  const world = createWorld({ scene, quality: LOW ? 'low' : 'high' });
  const fx = createFx({ renderer, scene, camera, quality: LOW ? 'low' : 'high' });
  const audio = new AudioEngine();

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    camera.aspect = w / h; camera.updateProjectionMatrix();
    fx.setSize(w, h, LOW ? Math.min(1, 900 / h) : Math.min(window.devicePixelRatio || 1, 2));
  }
  window.addEventListener('resize', resize); resize();

  // ---- 踊り手
  function makeActor(id, look, scale) {
    const perf = new Performer(look, HOME[id][0], HOME[id][1], scale);
    scene.add(perf.d.root);
    const c = COL[id], c2 = COL[id + '2'];
    return {
      id, perf, color: c, color2: c2, hype: 0, stats: newStats(), lastStompT: -1e9, lastActMs: 0, lastCat: null, lastActBeat: -99,
      freeze: null, setFreezes: 0, phases: null, idle: false, footChain: 0, stepFlash: 0,
      trails: [0, 1, 2, 3].map((i) => fx.createTrail(i < 2 ? c2 : c, i < 2 ? 0.05 : 0.085)),
    };
  }
  const you = makeActor('you', D.LOOKS.player, 1);
  const rival = makeActor('rival', D.LOOKS.rival, 1.04);
  const actors = { you, rival };

  // ---- 進行
  const G = { state: 'title', time: 0, t0: 0, tl: null, seg: null, segIdx: -1, sched: [], judge: null, K: 1, marks: [], lastCount: 99, verdict: null, later: [] };
  const beatAt = (ms) => (G.state === 'intro' || G.state === 'play') ? (ms - G.t0) / BEAT_MS : ms / BEAT_MS;
  const scoring = (A) => G.state === 'play' && G.seg && G.seg.who === A.id;
  const later = (sec, fn) => G.later.push({ t: G.time + sec, fn });

  function buildTimeline() {
    const youLen = FAST ? 16 : 32, rivLen = FAST ? 8 : 16, gap = FAST ? 2 : 4, rounds = FAST ? 1 : 2;
    const segs = []; let b = 0;
    for (let r = 0; r < rounds; r++) {
      segs.push({ who: 'you', round: r, start: b, len: youLen }); b += youLen;
      segs.push({ who: 'change', next: 'rival', round: r, start: b, len: gap }); b += gap;
      segs.push({ who: 'rival', round: r, start: b, len: rivLen }); b += rivLen;
      if (r < rounds - 1) { segs.push({ who: 'change', next: 'you', round: r + 1, start: b, len: gap }); b += gap; }
    }
    return { segs, rounds, intro: FAST ? 4 : 8, K: (youLen * rounds) / 64 };
  }
  function makePhases(L) {
    const fz = L - (L >= 32 ? 6 : 4);
    return [
      { kind: 'top', from: 0, to: L / 4, done: false },
      { kind: 'foot', from: L / 4, to: L / 2, done: false },
      { kind: 'power', from: L / 2, to: fz, done: false },
      { kind: 'freeze', from: fz, to: L, done: false, target: L - 4 },
    ];
  }
  /** お手本の 1 セット（ライバルとデモが使う）。[拍, 動き] の並び。 */
  function script(L, v) {
    const ev = [];
    const top = (a, b) => { for (let x = a; x < b - 1e-6; x += 1) ev.push([x, 'stomp']); };
    const foot = (a, b) => { for (let x = a; x < b - 1e-6; x += 0.5) ev.push([x, 'stomp']); };
    const power = (a, b) => { for (let x = a; x < b - 1e-6; x += 0.5) ev.push([x, 'spin']); };
    const hop = (x) => ev.push([x, 'hop']);
    if (L >= 32) {
      if (v === 0) { top(0, 8); foot(8, 16); power(16, 27.6); hop(28); }
      else { top(0, 6); hop(6); foot(8, 16); power(16, 27.6); hop(28); }
    } else if (L >= 16) {
      if (v === 0) { top(0, 4); foot(4, 8); power(8, 11.6); hop(12); }
      else { foot(0, 4); top(4, 7); power(7, 11.6); hop(12); }
    } else { top(0, 2); foot(2, 4); power(4, 5.6); hop(6); }
    return ev;
  }
  function schedule(b, fn) { G.sched.push({ b, fn }); G.sched.sort((p, q) => p.b - q.b); }
  function scheduleSet(seg) {
    const isYou = seg.who === 'you';
    const sigma = (isYou ? RULE.demoSigma : RULE.rivalSigma[Math.min(seg.round, RULE.rivalSigma.length - 1)]) / BEAT_MS;
    let n = 0;
    for (const [rel, kind] of script(seg.len, seg.round % 2)) {
      const b = seg.start + rel + (rel === 0 ? Math.abs(gauss()) * sigma * 0.5 + 0.01 : clamp(gauss() * sigma, -0.24, 0.24));
      const foot = n++ % 2;
      if (isYou) {
        if (kind === 'stomp') schedule(b, (t) => SM.emit('stomp', { foot, g: 3, t }));
        else if (kind === 'spin') schedule(b, (t) => SM.emit('spin', { foot, dps: 500, t }));
        else schedule(b, (t) => SM.emit('hop', { foot: 0, both: true, g: 3.4, t }));
      } else {
        if (kind === 'stomp') schedule(b, (t) => actStomp(rival, foot, t));
        else if (kind === 'spin') schedule(b, (t) => actSpin(rival, t));
        else schedule(b, (t) => actHop(rival, t));
      }
    }
  }

  // ---------------------------------------------------------------- HUD
  const ui = {
    scoreYou: $('score-you'), scoreRival: $('score-rival'), gainYou: $('gain-you'), gainRival: $('gain-rival'),
    roundTag: $('round-tag'), turnTag: $('turn-tag'), setbar: $('setbar'), playhead: $('playhead'),
    call: $('call'), callEn: $('call-en'), callJa: $('call-ja'), pop: $('pop'), popMain: $('pop-main'), popSub: $('pop-sub'),
    move: $('move'), moveMain: $('move-main'), moveSub: $('move-sub'), combo: $('combo'), comboNum: $('combo-num'),
    banner: $('banner'), bannerMain: $('banner-main'), bannerSub: $('banner-sub'), hypeFill: $('hype-fill'), hypeMult: $('hype-mult'),
    lane: $('beat-lane'), pads: [$('pad-l'), $('pad-r')], segs: [...document.querySelectorAll('#setbar .seg')], lgs: [...document.querySelectorAll('#legend .lg')],
    votes: [0, 1, 2].map((i) => $('vote-' + i)), countLayer: $('countdown-layer'), countNum: $('countdown-number'), countCap: $('countdown-caption'), countLoop: $('count-loop'),
  };
  const laneCtx = ui.lane.getContext('2d');
  const disp = { you: 0, rival: 0, shownYou: -1, shownRival: -1, combo: -1, hype: -1, moveOff: 0, phase: null, legend: '', padOff: [0, 0] };
  function setScreen(name) { stage.dataset.screen = name; }
  function pop(main, sub, tier) { ui.popMain.textContent = main; ui.popSub.textContent = sub || ''; ui.pop.dataset.tier = tier; kickAnim(ui.pop, 'show'); }
  function showMove(main, sub, hold = 1.3) { ui.moveMain.textContent = main; ui.moveSub.textContent = sub || ''; ui.move.classList.add('on'); kickAnim(ui.move, 'bump'); disp.moveOff = G.time + hold; }
  function banner(main, sub, c, stay = false) {
    ui.bannerMain.textContent = main; ui.bannerSub.textContent = sub || ''; ui.banner.dataset.c = c || '';
    ui.banner.classList.remove('show', 'stay'); void ui.banner.offsetWidth; ui.banner.classList.add(stay ? 'stay' : 'show');
  }
  function gain(A, pts) { const el = A === you ? ui.gainYou : ui.gainRival; el.textContent = '+' + fmt(pts); kickAnim(el, 'show'); }
  function padHit(foot) { const el = ui.pads[foot]; if (!el) return; el.classList.add('hit'); disp.padOff[foot] = G.time + 0.11; }

  function drawLane(b) {
    const g = laneCtx, W = ui.lane.width, H = ui.lane.height, cx = W / 2, cy = H / 2, ppb = 150;
    g.clearRect(0, 0, W, H);
    const grad = g.createLinearGradient(0, 0, W, 0);
    grad.addColorStop(0, 'rgba(7,11,26,0)'); grad.addColorStop(0.2, 'rgba(7,11,26,0.72)'); grad.addColorStop(0.8, 'rgba(7,11,26,0.72)'); grad.addColorStop(1, 'rgba(7,11,26,0)');
    g.fillStyle = grad; g.fillRect(0, 8, W, H - 16);
    const bp = b - Math.floor(b), pulse = Math.exp(-bp * 5);
    const eighth = disp.phase === 'foot';
    for (let k = Math.floor(b - 3); k <= b + 3; k += 0.5) {
      const x = cx + (k - b) * ppb; if (x < 0 || x > W) continue;
      const fade = 1 - Math.abs(x - cx) / cx, isBeat = Number.isInteger(k), bar = isBeat && ((k % 4) + 4) % 4 === 0;
      g.globalAlpha = fade * (isBeat ? 0.9 : eighth ? 0.8 : 0.3);
      g.fillStyle = isBeat ? (bar ? '#ffd34d' : '#e8f1ff') : (eighth ? '#b6ff3c' : '#9fb0d0');
      const h = isBeat ? (bar ? 46 : 32) : (eighth ? 26 : 12), w = isBeat ? 4 : 3;
      g.fillRect(x - w / 2, cy - h / 2, w, h);
    }
    g.globalAlpha = 1;
    // 踏んだ印（判定の色）。L は上、R は下
    for (const m of G.marks) {
      const x = cx + (m.b - b) * ppb; if (x < -10) continue;
      g.globalAlpha = clamp(1 - (cx - x) / cx, 0, 1);
      g.fillStyle = m.c; g.beginPath(); g.arc(x, cy + (m.foot === 0 ? -15 : 15), m.r, 0, TWO_PI); g.fill();
    }
    while (G.marks.length && cx + (G.marks[0].b - b) * ppb < -10) G.marks.shift();
    g.globalAlpha = 1;
    // 中央の判定線
    g.strokeStyle = '#22e3ff'; g.lineWidth = 3 + 3 * pulse; g.shadowColor = '#22e3ff'; g.shadowBlur = 10 + 16 * pulse;
    g.beginPath(); g.moveTo(cx, 6); g.lineTo(cx, H - 6); g.stroke();
    g.beginPath(); g.arc(cx, cy, 13 + 9 * pulse, 0, TWO_PI); g.stroke();
    g.shadowBlur = 0;
  }
  const TIER_CSS = ['#ffd34d', '#22e3ff', '#e8f1ff', '#ff3d6e'];

  // ---------------------------------------------------------------- 動き（プレイヤーもライバルもここを通る）
  function footPos(A, f, out) { return out.copy(A.perf.d.tips[2 + f]); }
  const tmpV = new V3();
  function addHype(A, v) { A.hype = clamp(A.hype + v, 0, 1); }
  function award(A, base, tier, silent) {
    const S = A.stats;
    if (tier === 3) { S.combo = 0; addHype(A, -0.06); } else { S.combo++; S.maxCombo = Math.max(S.maxCombo, S.combo); }
    const pts = Math.round((base * (1 + A.hype) + Math.min(50, S.combo * 2)) / 10) * 10;
    S.score += pts;
    if (!silent) gain(A, pts);
    return pts;
  }
  function noteKind(A, cat, item, b) {
    if (!scoring(A)) { A.lastCat = cat; return; }
    const S = A.stats;
    S.kinds.add(item);
    if (A.lastCat && A.lastCat !== cat && b - A.lastActBeat < 2.6) {
      S.flows++; S.score += 200; addHype(A, 0.05); audio.scratch();
      if (A === you) later(0.22, () => pop('FLOW!', '+200', 1));
    }
    A.lastCat = cat; A.lastActBeat = b;
    const ph = A.phases && A.phases.find((p) => b - G.seg.start >= p.from && b - G.seg.start < p.to);
    if (ph && ph.kind === cat && !ph.done) {
      ph.done = true; S.calls++; S.score += 300; addHype(A, 0.06);
      const i = A.phases.indexOf(ph); ui.segs[i].classList.add('done');
      if (A.phases.every((p) => p.done)) { S.score += 1000; later(0.5, () => { banner('FULL SET', 'コール全部クリア +1000', 'gold'); audio.cheer(0.8); }); }
    }
  }
  function touch(A, tMs) { A.lastActMs = tMs; A.idle = false; }

  function actStomp(A, foot, tMs) {
    const P = A.perf, sc = scoring(A);
    if (P.mode === 'freeze') { if (tMs - P.fzAt < RULE.freezeGuardMs) return; breakFreeze(A); }
    if (P.mode === 'power' && P.E > 0.3) return;
    const dtLast = tMs - A.lastStompT;
    if (dtLast < RULE.fastMinMs) return;
    A.lastStompT = tMs; touch(A, tMs);
    const fast = dtLast < (P.mode === 'foot' ? RULE.fastStayMs : RULE.fastMaxMs);
    const b = beatAt(tMs), grid = fast ? 0.5 : 1;
    const errMs = Math.abs(b - Math.round(b / grid) * grid) * BEAT_MS;
    const w = fast ? RULE.winFoot : RULE.winTop;
    const tier = (G.state !== 'play') ? 1 : errMs <= w[0] ? 0 : errMs <= w[1] ? 1 : errMs <= w[2] ? 2 : 3;
    const f = (A === you && cfg.mirror) ? 1 - foot : foot;
    if (P.mode === 'power') { P.set('groove', 0.2); audio.setSpin(0); }
    if (fast) { P.footStep(); A.footChain++; } else { P.topStep(f); A.footChain = 0; }
    A.stepFlash = 0.28;
    // 手応え: 音・火花・床の波紋
    if (fast) audio.footwork(tier, A.footChain); else audio.step(tier);
    const col = tier === 0 ? COL.gold : A.color;
    world.ripple(P.pos.x, P.pos.z, tier === 3 ? 0x5a6078 : col, [1, 0.75, 0.5, 0.25][tier]);
    later(fast ? 0.03 : 0.07, () => { footPos(A, fast ? (A.footChain & 1) : f, tmpV); fx.stepSparks(tmpV.x, 0.02, tmpV.z, col, [16, 10, 6, 2][tier], [1.2, 1, 0.8, 0.5][tier]); });
    if (tier === 0) fx.punch(0.22);
    if (A === you) padHit(foot);
    G.marks.push({ b, foot, c: A === you ? TIER_CSS[tier] : '#ff7a2a', r: tier === 0 ? 8 : 6 });
    if (sc) {
      const S = A.stats;
      A.landing = { t: tMs, combo: S.combo, tier };          // 直後に hop が来たら、これはジャンプの着地だった（actHop で OFF BEAT を取り消す）
      S.tiers[tier]++; S.steps++; S.stepSum += TIER_VAL[tier];
      addHype(A, [0.035, 0.022, 0.008, 0][tier]);
      const pts = award(A, (fast ? [60, 45, 25, 5] : [100, 70, 40, 5])[tier] + (fast ? Math.min(30, A.footChain * 2) : 0), tier);
      noteKind(A, fast ? 'foot' : 'top', fast ? 'foot' : 'top', b);
      if (A === you) pop(TIERS[tier], '+' + pts, tier);
      if (fast) showMove('SIX STEP', '×' + A.footChain, 0.8); else showMove(D.TOPROCK_NAMES[P.stepVar] || 'HIGH KICK', '', 0.8);
    } else {
      A.lastCat = fast ? 'foot' : 'top';
      if (G.state === 'title') { if (fast) showMove('FOOTWORK', 'SIX STEP ×' + A.footChain, 1.2); else showMove('TOPROCK', D.TOPROCK_NAMES[P.stepVar] || 'HIGH KICK', 1.2); }
    }
  }

  function actSpin(A, tMs, power = 1) {
    const P = A.perf, sc = scoring(A);
    if (P.mode === 'freeze') { if (tMs - P.fzAt < RULE.freezeGuardMs) return; breakFreeze(A); }
    touch(A, tMs);
    if (P.mode !== 'power') {
      P.startPower(); A.footChain = 0;
      audio.kickSfx(); fx.punch(0.35); world.ripple(P.pos.x, P.pos.z, A.color, 1);
      world.setScreen({ title: 'WINDMILL' });
      if (sc || G.state === 'title') showMove('WINDMILL', sc ? '' : 'POWER MOVE', 2);
      noteKind(A, 'power', 'windmill', beatAt(tMs));
      if (sc) { award(A, 150, 1); addHype(A, 0.04); }
    }
    P.E = Math.min(RULE.spinMax, P.E + RULE.spinGain * power);
  }
  function onRotation(A, now) {
    const P = A.perf, sc = scoring(A);
    touch(A, now);
    audio.rotation(P.rot); fx.spinSparks(P.pos.x, P.pos.z, A.color2, P.phi, 8);
    world.ripple(P.pos.x, P.pos.z, A.color, 0.7);
    let up = -1;
    if (P.level === 0 && P.rot >= RULE.flareAt) up = 1; else if (P.level === 1 && P.rot >= RULE.headAt) up = 2;
    if (up > 0) {
      P.setLevel(up); fx.flash(0.22, A.color); fx.burst(P.pos.x, 0.6, P.pos.z, A.color2, 50, 0.8); audio.cheer(0.6);
      world.setScreen({ title: POWER_NAMES[up] });
      noteKind(A, 'power', POWER_ITEMS[up], beatAt(now));
      if (sc) { award(A, 300, 0); addHype(A, 0.1); }
      (A === you ? rival : you).perf.react(1.0, 0);
    }
    if (sc) {
      A.stats.rotations++; addHype(A, 0.045); A.lastActBeat = beatAt(now);
      const pts = award(A, [150, 190, 240][P.level], 1);
      if (A === you) pop('×' + P.rot, '+' + pts, up > 0 ? 0 : 1);
    }
    if (sc || G.state === 'title') showMove(POWER_NAMES[P.level], '×' + P.rot + (up > 0 ? '  LEVEL UP' : ''), 1.6);
  }

  function actHop(A, tMs) {
    const P = A.perf, sc = scoring(A);
    if (P.mode === 'freeze') return;
    // センサーでは、先に着いた足の stomp が 1 歩として判定されてから hop が来る。拍から外れた着地を OFF BEAT にはしない
    const L = A.landing;
    if (sc && L && L.tier === 3 && tMs - L.t >= 0 && tMs - L.t < 160) { const S = A.stats; S.combo = L.combo; S.tiers[3]--; S.steps--; }
    A.landing = null;
    touch(A, tMs); A.lastStompT = tMs;
    const b = beatAt(tMs);
    const onBeat = G.state === 'play' && Math.abs(b - Math.round(b)) * BEAT_MS <= 130;
    const fromPower = P.mode === 'power';
    const type = sc ? A.stats.freezes % 3 : (A.practiceFz = ((A.practiceFz ?? -1) + 1) % 3);
    P.startFreeze(type, tMs); A.footChain = 0;
    A.freeze = { nextTick: Math.floor(b + 0.25) + 1, ticks: 0, last: b };
    audio.setSpin(0); audio.freezeHit(onBeat ? 0 : 1);
    if (G.state === 'play') audio.setFilter(1);
    fx.flash(0.3, A.color); fx.punch(1); fx.burst(P.pos.x, 0.5, P.pos.z, A.color, 90, 1); fx.burst(P.pos.x, 0.5, P.pos.z, 0xffffff, 30, 0.6);
    world.ripple(P.pos.x, P.pos.z, 0xffffff, 1); cam.shake = 1;
    world.setScreen({ title: 'FREEZE!' });
    (A === you ? rival : you).perf.react(1.4, 0);
    const name = D.FREEZE_NAMES[type];
    if (sc) {
      const S = A.stats;
      noteKind(A, 'freeze', 'freeze' + type, b);
      const dim = [1, 0.7, 0.5, 0.35][Math.min(3, A.setFreezes)];
      const pts = award(A, ((onBeat ? 450 : 300) + (fromPower ? 200 : 0)) * dim, onBeat ? 0 : 1);
      S.freezes++; A.setFreezes++; if (onBeat) S.onBeat++;
      addHype(A, 0.15);
      if (A === you) pop(onBeat ? 'ON BEAT!' : 'FREEZE', '+' + pts, onBeat ? 0 : 1);
      showMove(name, fromPower ? 'POWER → FREEZE' : 'HOLD…', 3.2);
    } else if (G.state === 'title') showMove('FREEZE', name, 2.4);
  }
  function onHoldTick(A, F, b) {
    const P = A.perf;
    audio.holdTick(F.ticks); world.ripple(P.pos.x, P.pos.z, A.color2, 0.8);
    fx.stepSparks(P.pos.x, 0.3, P.pos.z, A.color2, 10, 1.4);
    if (scoring(A)) {
      A.stats.holdBeats++; A.lastActBeat = b; touch(A, performance.now());
      const pts = award(A, 150, 1); addHype(A, 0.03);
      if (A === you) pop('HOLD ' + F.ticks, '+' + pts, 1);
      showMove(D.FREEZE_NAMES[P.fzType], 'HOLD ' + F.ticks + ' / ' + RULE.holdMax, 2);
    }
  }
  function releaseFreeze(A) { A.freeze = null; A.perf.set('groove', 0.34); audio.setFilter(0); A.lastStompT = -1e9; }
  function breakFreeze(A) {
    const early = A.freeze && A.freeze.ticks < 1;
    releaseFreeze(A); audio.breakFreeze();
    if (scoring(A) && A === you && early) pop('BREAK', '動くとフリーズが解ける', 3);
  }

  // ---------------------------------------------------------------- 入力（センサー・キーボード・デモ → SuperMotion のイベント）
  const evTime = (e) => (e.source === 'sensor' ? e.t - cfg.latencyMs : e.t);
  const canAct = () => !G.paused && (G.state === 'title' || scoring(you));   // 改善メモを開いている間（一時停止中）は動かさない
  const lamps = { stomp: [$('lamp-stomp-0'), $('lamp-stomp-1')], spin: $('lamp-spin'), hop: $('lamp-hop') };
  const lampOn = (el) => { if (!el) return; el.classList.add('on'); setTimeout(() => el.classList.remove('on'), 160); };

  // ---- 足でスタート / もう一度: 全ゲーム共通の「両足でかかと落とし 2 回」（SuperMotion.restartGate）
  //   このゲームは両足ジャンプが技（フリーズ）で、タイトルでは技の練習もできる。ジャンプや練習で始まらないように、数え方を 2 つだけきびしくしている。
  //   1) 2 回は「続けて」（1 秒以内）。かかと落としのトントンは約 0.5 秒おき。ジャンプは続けて跳んでも 1 秒以上あくので、始まらない
  //      （実機の録画では、リザルトで 1.2 秒あけたジャンプ 2 回で次のバトルが始まっていた。共通の 2.5 秒のままだと、同じことが起きる）
  //   2) 数え始めるのは、止まって 2 秒たってから
  //        リザルト … 画面が出てから 2 秒（共通ルールのまま）
  //        タイトル … 画面が出てから 2 秒。練習の動き（左右交互の足踏みが 2 歩つづく・ひねり・ひねり続けているあいだ）をしたら、止めてからまた 2 秒
  //      練習のフリーズ（ジャンプ 1 回）は 1 回目に数えるが、1 秒以内に 2 回目がなければ消える
  //   キーボードの Space とデモの hop（source: 'virtual'）は、ゲートが数えない。Enter / クリックは今まで通り。
  const GATE = { waitMs: 2000, windowMs: 1000, pairMs: 160, stepRunMs: 1200 };
  const gateUi = { n: 0, until: 0, key: '' };
  const gateHit = (n, need) => {                    // 1 回目が数えられた → 丸が 1 つ点く（リザルトは音でも知らせる。タイトルはフリーズの音が鳴る）
    if (G.paused || notesOpen()) return;            // 改善メモを開いた瞬間（次のフレームでゲートを止めるまで）の着地は、見せない
    gateUi.n = n < need ? n : 0; gateUi.until = performance.now() + GATE.windowMs;
    if (n < need && G.state === 'result') audio.click();
  };
  let gate = { arm() {}, disarm() {}, ready: () => false };                  // 古い super-motion.js のときは、このまま（Enter / クリックだけ）
  const armGate = (on) => { if (on) gate.arm(); else gate.disarm(); gateUi.n = 0; };
  /** タイトルで練習の動きをした → 数えるのをやめて、止まってからの 2 秒を数え直す。 */
  const practiced = () => { if (G.state === 'title' && !G.paused) armGate(true); };
  // 練習の足踏み = 片足だけの着地が、左右交互に 2 歩つづく（stepRunMs 以内）。両足がほぼ同時（pairMs 以内）の着地は、かかと落としかジャンプなので数えない。
  // 1 歩だけ・同じ足だけでは練習にしない（かかと落としで片方の足が弱かったときに、待ち直しにならないように。片足だけでは両足の着地は出ない）。
  // 片足かどうかは、もう片方の足が続くかを少し待たないとわからない。候補を soloStep に置き、次の足踏み・次の着地・updateGate() のどれかで確定する。
  const stompAt = [-1e9, -1e9]; let soloStep = 0, soloFoot = 0, lastSolo = -1e9, lastSoloFoot = 0;
  const confirmSolo = () => {
    if (soloStep - lastSolo <= GATE.stepRunMs && soloFoot !== lastSoloFoot) practiced();
    lastSolo = soloStep; lastSoloFoot = soloFoot; soloStep = 0;
  };
  function watchTitleStomp(e) {
    if (e.source !== 'sensor' || G.state !== 'title') return;
    const f = e.foot === 1 ? 1 : 0, paired = e.t - stompAt[1 - f] <= GATE.pairMs;
    stompAt[f] = e.t;
    if (paired) { soloStep = 0; return; }             // 両足の着地だった（先に着いた足も、片足の足踏みではない）
    if (soloStep) confirmSolo();                      // 前の候補には、もう片方の足が続かなかった
    soloStep = e.t; soloFoot = f;
  }
  if (SM && SM.restartGate) {
    // 着地（hop）をゲートが数える前に、片足の候補を確定しておく（このリスナーは、ゲートより先に登録する）
    SM.on('hop', (e) => {
      if (!soloStep) return;
      if (e.both && e.t - soloStep <= GATE.pairMs) soloStep = 0;            // この着地の 1 歩目は、片足の足踏みではない
      else if (e.t - soloStep > GATE.pairMs) confirmSolo();
    });
    // ゲートは、下の SM.on('hop') より先に作る（2 回目のかかと落としは、練習のフリーズにせず、そのままスタートにする）
    gate = SM.restartGate({ armAfterMs: GATE.waitMs, windowMs: GATE.windowMs, onRestart: () => { if (!G.paused && !notesOpen()) startBattle(); }, onProgress: gateHit });
  }
  // 実機の調整用: 直近の JUMP（hop）の検出と、そのとき何をしていたか。コンソールで __bk.hops
  // （ジャンプの誤検出が、足踏みの最中・ひねりの最中・立っているとき のどこで出るかを見る。判定には使わない）
  const hops = [], stompTimes = [];
  function logHop(e) {
    if (e.source !== 'sensor') return;
    hops.push({
      t: Math.round(e.t), state: G.state, mode: you.perf.mode, both: !!e.both, g: Math.round((e.g || 0) * 10) / 10,
      steps1s: stompTimes.filter((t) => e.t - t > GATE.pairMs && e.t - t <= 1000).length,   // この着地より前の 1 秒にあった足踏みの数（0 = 立っていて跳んだ）
      yawDps: SM.feet.map((f) => Math.round(Math.abs(f.gyro.z))),                          // 足のひねりの速さ（大きければ、ひねりの最中）
    });
    if (hops.length > 50) hops.shift();
  }
  if (SM) {
    SM.on('stomp', (e) => {
      lampOn(lamps.stomp[e.foot]); watchTitleStomp(e);
      if (e.source === 'sensor') { stompTimes.push(e.t); if (stompTimes.length > 16) stompTimes.shift(); }
      if (canAct()) actStomp(you, e.foot, evTime(e));
    });
    SM.on('spin', (e) => { lampOn(lamps.spin); if (e.source === 'sensor') practiced(); if (canAct()) actSpin(you, evTime(e)); });
    SM.on('hop', (e) => {
      lampOn(lamps.hop);
      logHop(e);
      if (canAct()) actHop(you, evTime(e));
    });
  }
  let spinHeld = false, lastSpinKey = 0;
  window.addEventListener('keydown', (e) => {
    if (window.PlaytestNotes && PlaytestNotes.isOpen()) return;      // 改善メモに字を打っている間は、ゲームのキー操作を受けない
    if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    const c = e.code;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter'].includes(c)) e.preventDefault();
    if (e.repeat) return;
    audio.init();
    if (c === 'Enter') { if (G.state === 'title' || G.state === 'result') startBattle(); return; }
    if (c === 'Escape') { if (G.state !== 'title') toTitle(); return; }
    if (c === 'KeyM') { toggleMute(); return; }
    if (!SM) return;
    if (c === 'KeyF' || c === 'ArrowLeft') SM.emit('stomp', { foot: 0, g: 3 });
    else if (c === 'KeyJ' || c === 'ArrowRight') SM.emit('stomp', { foot: 1, g: 3 });
    else if (c === 'KeyS' || c === 'ArrowDown') { spinHeld = true; lastSpinKey = performance.now(); SM.emit('spin', { foot: 0, dps: 500 }); }
    else if (c === 'Space' || c === 'ArrowUp') SM.emit('hop', { foot: 0, both: true, g: 3.4 });
  });
  window.addEventListener('keyup', (e) => {
    if (window.PlaytestNotes && PlaytestNotes.isOpen()) return;
    if (e.code === 'KeyS' || e.code === 'ArrowDown') spinHeld = false;
  });
  window.addEventListener('blur', () => { spinHeld = false; });

  // ---------------------------------------------------------------- 進行: タイトル → イントロ → バトル → ジャッジ → リザルト
  const cam = { p: new V3(1.5, 1.3, 5.3), l: new V3(-1.35, 1, 0), fov: 36, shake: 0, cut: true };
  const camT = { p: new V3(), l: new V3(), fov: 38, k: 3 };

  function resetActors() {
    for (const A of [you, rival]) {
      A.stats = newStats(); A.hype = 0; A.lastStompT = -1e9; A.lastCat = null; A.lastActBeat = -99; A.freeze = null; A.setFreezes = 0; A.phases = null; A.idle = false; A.footChain = 0;
      A.perf.stepN = 0;
    }
    disp.you = disp.rival = 0;
  }
  function toTitle() {
    G.state = 'title'; G.seg = null; G.sched = []; G.later = []; G.marks = [];
    setScreen('title'); stage.dataset.turn = ''; stage.classList.remove('cinema');
    $('start-layer').style.display = ''; $('result-layer').style.display = 'none'; ui.countLayer.style.display = 'none';
    ui.banner.classList.remove('show', 'stay'); ui.move.classList.remove('on');
    audio.stopMusic(0.4); audio.setFilter(0); audio.setSpin(0);
    resetActors(); fx.reset();
    you.perf.place(CENTER, 0); you.perf.set('groove', 0.3);
    rival.perf.place(HOME.rival[0], HOME.rival[1]); rival.perf.set('idle', 0.3);
    world.resetJudges(); world.setTheme('neutral');
    world.setScreen({ top: 'ORPHE CORE', title: "BREAKIN'", sub: 'SUPER VIRTUAL' });
    cam.cut = true;
    showBest();
    armGate(true); soloStep = 0; lastSolo = -1e9;                          // 足でのスタートは、ここから 2 秒たってから数える
  }
  function startBattle() {
    if (G.state !== 'title' && G.state !== 'result') return;
    armGate(false); soloStep = 0;
    audio.init();
    G.tl = buildTimeline(); G.K = G.tl.K;
    G.t0 = performance.now() + G.tl.intro * BEAT_MS + 250;
    G.state = 'intro'; G.seg = null; G.segIdx = -1; G.sched = []; G.later = []; G.marks = []; G.lastCount = 99; G.calibrated = false; G.verdict = null;
    audio.startMusic(G.t0 - G.tl.intro * BEAT_MS, 'battle', G.tl.intro * 4); audio.intensity = 0.4; audio.setFilter(0); audio.setSpin(0);
    resetActors(); fx.reset();
    setScreen('intro'); stage.dataset.turn = ''; stage.classList.remove('cinema');
    $('start-layer').style.display = 'none'; $('result-layer').style.display = 'none';
    ui.countLayer.style.display = ''; ui.countCap.textContent = 'そのまま静止 / STAND STILL'; ui.countNum.textContent = ''; ui.countNum.classList.remove('pop');
    if (ui.countLoop) ui.countLoop.classList.remove('pop', 'go');
    ui.banner.classList.remove('show', 'stay'); ui.move.classList.remove('on'); ui.combo.classList.remove('on');
    ui.votes.forEach((v) => { v.className = 'vote'; v.querySelector('.vote-who').textContent = '?'; });
    ui.roundTag.textContent = `ROUND 1 / ${G.tl.rounds}`; ui.turnTag.textContent = 'READY';
    you.perf.place(CENTER, 0); you.perf.set('groove', 0.3);
    rival.perf.place(HOME.rival[0], HOME.rival[1]); rival.perf.set('idle', 0.3);
    world.resetJudges(); world.setTheme('neutral');
    world.setScreen({ top: 'CYPHER BATTLE', title: 'YOU VS RIVAL', sub: 'GET READY' });
    cam.cut = true;
  }
  function updateIntro(now) {
    const b = beatAt(now);
    if (!G.calibrated && b >= -3.4) { G.calibrated = true; try { SM && SM.calibrate(); } catch { /* ignore */ } }
    const n = Math.ceil(-b);
    if (n !== G.lastCount && n <= 3 && n >= 1) {
      G.lastCount = n; ui.countNum.textContent = String(n); kickAnim(ui.countNum, 'pop'); audio.count(n);
      if (ui.countLoop) kickAnim(ui.countLoop, 'pop');
      ui.countCap.textContent = 'ビートを聴け / FEEL THE BEAT';
    }
    if (b >= 0) {
      G.state = 'play'; setScreen('play');
      ui.countNum.textContent = 'GO!'; kickAnim(ui.countNum, 'pop'); ui.countCap.textContent = '';
      if (ui.countLoop) { ui.countLoop.classList.remove('pop'); kickAnim(ui.countLoop, 'go'); }
      audio.count(0); audio.airhorn(1); fx.flash(0.35, COL.you);
      setTimeout(() => { if (G.state === 'play') ui.countLayer.style.display = 'none'; }, 600);
      beginSeg(0);
    }
  }
  function beginSeg(i) {
    const seg = G.tl.segs[i]; G.segIdx = i; G.seg = seg;
    stage.dataset.turn = seg.who;
    ui.roundTag.textContent = `ROUND ${seg.round + 1} / ${G.tl.rounds}`;
    if (seg.who === 'you' || seg.who === 'rival') {
      const A = actors[seg.who], O = seg.who === 'you' ? rival : you;
      A.setFreezes = 0; A.lastCat = null; A.lastStompT = -1e9; A.footChain = 0; A.lastActMs = G.t0 + seg.start * BEAT_MS; A.idle = false; A.freeze = null;
      if (A.perf.pos.distanceTo(CENTER) > 0.05) A.perf.goto(CENTER, 0, 0.4);
      if (A.perf.mode === 'idle') A.perf.set('groove', 0.3);
      if (O.perf.mode !== 'idle') O.perf.set('idle', 0.4);
      world.setTheme(seg.who);
      if (seg.who === 'you') {
        A.phases = makePhases(seg.len); disp.phase = null;
        ui.segs.forEach((el, k) => { el.className = 'seg'; el.style.flex = String(A.phases[k].to - A.phases[k].from); });
        ui.turnTag.textContent = 'YOUR TURN';
        world.setScreen({ top: `ROUND ${seg.round + 1}`, title: 'YOUR TURN', sub: 'SHOW YOUR MOVES' });
        if (i > 0) { audio.airhorn(1); fx.flash(0.25, COL.you); }
        if (DEMO) scheduleSet(seg);
      } else {
        A.phases = null;
        ui.turnTag.textContent = "RIVAL'S TURN";
        world.setScreen({ top: `ROUND ${seg.round + 1}`, title: 'RIVAL', sub: 'WATCH AND REST' });
        audio.airhorn(1); fx.flash(0.2, COL.rival);
        scheduleSet(seg);
      }
    } else {
      // 交代: 踊り終えた側は少しキメを残してから戻り、次の側が中央へ出てくる
      const next = actors[seg.next], prev = seg.next === 'you' ? rival : you;
      const linger = Math.min(1, seg.len * 0.25);
      ui.turnTag.textContent = seg.next === 'you' ? 'NEXT: YOU' : 'NEXT: RIVAL';
      world.setTheme('neutral'); audio.scratch();
      world.setScreen({ top: 'CHANGE', title: seg.next === 'you' ? 'YOU' : 'RIVAL', sub: 'NEXT UP' });
      banner(seg.next === 'you' ? 'YOUR TURN' : "RIVAL'S TURN", seg.next === 'you' ? 'あなたの番 — ビートに乗れ' : 'ライバルの番 — ひと息入れよう', seg.next);
      schedule(seg.start + linger, () => {
        if (prev.perf.mode === 'freeze') releaseFreeze(prev); else if (prev.perf.mode !== 'groove') prev.perf.set('groove', 0.3);
        prev.perf.goto(HOME[prev.id][0], HOME[prev.id][1], (seg.len - linger) * BEAT * 0.9);
        next.perf.set('groove', 0.3); next.perf.goto(CENTER, 0, (seg.len - linger) * BEAT * 0.95);
        ui.move.classList.remove('on');
      });
      schedule(seg.start + seg.len - 0.05, () => { prev.perf.set('idle', 0.4); });
    }
  }
  function endSeg(seg) {
    if (seg.who !== 'you' && seg.who !== 'rival') return;
    const A = actors[seg.who], P = A.perf, S = A.stats;
    if (P.mode === 'freeze') {
      // セットの最後をフリーズで締めた
      if (A.freeze && A.freeze.ticks < RULE.holdMax && seg.start + seg.len - A.freeze.last > 0.5) { A.freeze.ticks++; S.holdBeats++; }
      if (A.freeze) A.freeze.hold = true;      // 交代の合図まで形を残す
      S.finishes++; S.score += Math.round(1000 * (1 + A.hype) / 10) * 10; addHype(A, 0.2);
      for (const sx of [-2.6, 2.6]) fx.fountain(sx, -1.2, A.color, 70);
      fx.flash(0.4, A.color); audio.airhorn(2); audio.cheer(1);
      if (A === you) pop('FINISH FREEZE!', '+1000', 0);
      showMove('FINISH!', D.FREEZE_NAMES[P.fzType], 2.4);
      world.setScreen({ title: 'FINISH!' });
    } else {
      audio.cheer(0.35 + 0.5 * A.hype);
      if (P.mode === 'power' || P.mode === 'foot') P.set('groove', 0.3);
    }
    audio.setFilter(0); audio.setSpin(0);
    if (A === you) ui.segs.forEach((el, k) => { if (!A.phases[k].done) el.classList.add('missed'); el.classList.remove('now'); });
  }
  function updatePlay(now, dt) {
    const b = beatAt(now);
    // 予約した動き（お手本・デモ）は、その拍が属するセットの中で実行してから次のセットへ進む
    for (;;) {
      const end = G.seg.start + G.seg.len;
      while (G.sched.length && G.sched[0].b <= b && G.sched[0].b < end) { const ev = G.sched.shift(); ev.fn(G.t0 + ev.b * BEAT_MS); }
      if (b < end) break;
      endSeg(G.seg);
      if (G.segIdx + 1 < G.tl.segs.length) beginSeg(G.segIdx + 1); else { beginJudge(); return; }
    }
    const seg = G.seg;
    if (seg.who === 'change' && seg.next === 'you') {
      const n = Math.ceil(seg.start + seg.len - b);
      if (n !== G.lastCount && n <= 3 && n >= 1) { G.lastCount = n; audio.count(n); }
    }
    if (seg.who === 'you') {
      // DJ コール
      const rel = b - seg.start, ph = you.phases.find((p) => rel >= p.from && rel < p.to) || you.phases[3];
      let en = PHASE_INFO[ph.kind][0], ja = PHASE_INFO[ph.kind][1], hot = false;
      if (ph.kind === 'freeze') {
        const left = ph.target - rel;
        if (you.perf.mode === 'freeze') { en = 'HOLD IT!'; ja = 'そのまま動くな'; hot = true; }
        else if (left > 0.15) { en = 'FREEZE IN ' + Math.ceil(left); ja = 'ジャンプの用意'; hot = left < 1.2; }
        else { en = 'FREEZE NOW!'; ja = '両足ジャンプ → 静止'; hot = true; }
      }
      if (disp.phase !== ph.kind) {
        disp.phase = ph.kind; kickAnim(ui.call, 'cpop');
        ui.segs.forEach((el, k) => el.classList.toggle('now', you.phases[k] === ph));
        ui.lgs.forEach((el) => el.classList.toggle('called', el.dataset.k === ph.kind));
        if (rel > 0.5) audio.click();
      }
      if (ui.callEn.textContent !== en) ui.callEn.textContent = en;
      if (ui.callJa.textContent !== ja) ui.callJa.textContent = ja;
      ui.call.classList.toggle('hot', hot);
      ui.playhead.style.left = (clamp(rel / seg.len, 0, 1) * 100).toFixed(2) + '%';
      // 止まっていると盛り上がりが冷める
      const P = you.perf;
      if (!you.idle && now - you.lastActMs > 2.4 * BEAT_MS && (P.mode === 'groove' || P.mode === 'top')) {
        you.idle = true; you.stats.combo = 0; pop('KEEP MOVING', '止まるな！', 3);
      }
    }
    const A = actors[seg.who];
    if (A) { A.hype = Math.max(0, A.hype - dt * (A.idle ? 0.14 : 0.028)); audio.intensity = 0.42 + 0.58 * A.hype; }
  }

  function beginJudge() {
    G.state = 'judge'; G.seg = null; setScreen('judge'); stage.dataset.turn = ''; stage.classList.add('cinema');
    ui.turnTag.textContent = 'JUDGES'; ui.roundTag.textContent = 'DECISION';
    const cy = categories(you.stats, G.K), cr = categories(rival.stats, G.K);
    const votes = cy.map((v, i) => (v >= cr[i] ? 1 : -1));
    const nY = votes.filter((v) => v > 0).length;
    G.judge = { t: 0, shown: 0, cy, cr, votes, nY, win: nY >= 2, verdictAt: 0, done: false };
    ui.banner.classList.remove('show', 'stay'); ui.move.classList.remove('on');
    banner("JUDGES' DECISION", 'ジャッジの判定', 'gold');
    audio.stopMusic(0.8); audio.setFilter(0); audio.setSpin(0); audio.roll(1.5);
    world.setTheme('gold'); world.setScreen({ top: 'JUDGES', title: 'DECISION', sub: 'YOU  VS  RIVAL' });
    for (const A of [you, rival]) {
      later(0.7, () => { A.freeze = null; A.perf.set('groove', 0.4); A.perf.goto(MARK[A.id][0], MARK[A.id][1], 1.1); });
      later(1.85, () => { if (G.state === 'judge' && !G.judge.verdictAt) A.perf.set('idle', 0.3); });
    }
  }
  function updateJudge(dt) {
    const J = G.judge; J.t += dt * (FAST ? 2 : 1);
    const at = (i) => 1.9 + i * 1.35;
    while (J.shown < 3 && J.t >= at(J.shown)) {
      const i = J.shown++, v = J.votes[i];
      world.setJudge(i, v); audio.voteHit(v > 0); fx.flash(0.3, v > 0 ? COL.you : COL.rival); cam.shake = 0.5;
      const el = ui.votes[i]; el.classList.add(v > 0 ? 'you' : 'rival');
      el.querySelector('.vote-who').textContent = v > 0 ? 'YOU' : 'RIVAL';
      el.querySelector('.y').textContent = J.cy[i]; el.querySelector('.r').textContent = J.cr[i];
      kickAnim(el, 'reveal');
      (v > 0 ? you : rival).perf.react(1.0, 0);
      if (i < 2) audio.roll(1.0);
    }
    if (!J.verdictAt && J.t >= at(2) + 1.1) {
      J.verdictAt = J.t; G.verdict = J.win ? 'you' : 'rival';
      const W = J.win ? you : rival, Lz = J.win ? rival : you;
      W.perf.set('win', 0.25, 0.5); Lz.perf.set('lose', 0.5);
      banner(J.win ? 'YOU WIN' : 'YOU LOSE', `JUDGES  ${J.nY} - ${3 - J.nY}`, J.win ? 'you' : 'rival', true);
      world.setTheme(J.win ? 'you' : 'rival'); world.setScreen({ top: 'WINNER', title: J.win ? 'YOU' : 'RIVAL', sub: `${J.nY} - ${3 - J.nY}` });
      if (J.win) audio.win(); else audio.lose();
      fx.flash(0.5, W.color); fx.confetti([W.color, W.color2, 0xffffff, COL.gold], 0, -1);
      for (const sx of [-3, -1, 1, 3]) fx.fountain(sx, -3.2, W.color, 60);
    }
    if (J.verdictAt && !J.done && J.t >= J.verdictAt + 2.8) { J.done = true; showResult(); }
  }
  function loadBest() { try { return JSON.parse(localStorage.getItem('breakin.best') || 'null'); } catch { return null; } }
  function showBest() { const b = loadBest(); $('best-score').textContent = b ? fmt(b.score) : '-----'; $('best-grade').textContent = b ? b.grade : '-'; }
  function showResult() {
    const J = G.judge, S = you.stats;
    G.state = 'result'; setScreen('result'); stage.classList.remove('cinema');
    ui.banner.classList.remove('show', 'stay');
    const sum = J.cy[0] + J.cy[1] + J.cy[2], grade = gradeOf(sum);
    const v = $('result-verdict'); v.textContent = J.win ? 'YOU WIN' : 'YOU LOSE'; v.className = 'result-verdict ' + (J.win ? 'win' : 'lose');
    $('result-line').textContent = `JUDGES  ${J.nY} - ${3 - J.nY}`;
    $('result-score').textContent = fmt(S.score);
    const gEl = $('result-grade'); gEl.textContent = grade; gEl.className = grade === 'S' ? 'gS' : '';
    const names = ['TECHNIQUE', 'VARIETY', 'SHOW'];
    $('result-cats').innerHTML = names.map((n, i) => {
      const y = J.cy[i], r = J.cr[i], w = Math.round((y / Math.max(1, y + r)) * 100);
      return `<div class="rc"><span class="rc-name">${n}</span><span class="rc-y">${y}</span><div class="rc-bar"><i class="y" style="width:${w}%"></i><i class="r"></i></div><span class="rc-r">${r}</span><span class="rc-win ${y >= r ? '' : 'r'}">${y >= r ? 'YOU' : 'RIVAL'}</span></div>`;
    }).join('');
    const stat = (label, val, unit = '') => `<div><span>${label}</span><b>${val}</b><small>${unit}</small></div>`;
    $('result-stats').innerHTML = stat('PERFECT', S.tiers[0], `/ ${S.steps} 歩`) + stat('MAX COMBO', S.maxCombo) + stat('回転 ROTATIONS', S.rotations) + stat('フリーズ HOLD', S.holdBeats, '拍');
    const best = loadBest(); const isBest = !best || S.score > best.score;
    if (isBest && !DEMO) { try { localStorage.setItem('breakin.best', JSON.stringify({ score: S.score, grade })); } catch { /* ignore */ } }
    $('result-badge').classList.toggle('on', isBest);
    $('result-layer').style.display = '';
    world.setScreen({ top: 'RESULT', title: `GRADE ${grade}`, sub: fmt(S.score) + ' PTS' });
    window.__bkResult = { win: J.win, cy: J.cy, cr: J.cr, grade, score: S.score, rival: rival.stats.score };
    armGate(true);                                                        // 「もう一度」のかかと落としは、ここから 2 秒たってから数える
    // 改善メモ: 直近の結果を渡す（メモに自動で付く。デモ以外では「楽しかった？」の★も出る）
    if (NOTES) NOTES.result({ score: S.score, grade, summary: `ジャッジ ${J.nY}-${3 - J.nY} ${J.win ? '勝ち' : '負け'}（技 ${J.cy[0]}・種類 ${J.cy[1]}・魅せ ${J.cy[2]}）` });
  }

  // ---------------------------------------------------------------- カメラ
  function cameraTarget(b) {
    const t = G.time, T = camT; T.k = 3; T.fov = 38;
    const st = G.state;
    if (st === 'title') { const a = Math.sin(t * 0.17) * 0.6; T.p.set(1.5 + Math.sin(a) * 1.3, 1.28, 5.3); T.l.set(-1.35, 0.98, 0); T.fov = 36; return; }
    if (st === 'intro') { const u = smooth(1 + b / G.tl.intro); T.p.set(lerp(-2.6, 0.4, u), lerp(3.4, 1.32, u), lerp(8.4, 5.4, u)); T.l.set(0, lerp(1.5, 0.95, u), 0); T.k = 5; return; }
    if (st === 'play' && G.seg) {
      const who = G.seg.who;
      if (who === 'change') { T.p.set(Math.sin(t * 0.4) * 1.5, 2.2, 6.9); T.l.set(0, 0.9, -0.6); T.k = 2.4; return; }
      const A = actors[who], P = A.perf, c = P.pos, side = who === 'you' ? 1 : -1;
      switch (P.mode) {
        case 'foot': T.p.set(c.x + Math.sin(t * 0.5) * 1.4, 0.74, c.z + 4.3); T.l.set(c.x, 0.42, c.z); break;
        case 'power': { const a = Math.sin(t * 0.8) * 0.95; T.p.set(c.x + Math.sin(a) * 4.0, 0.95 + 0.2 * Math.sin(t * 1.3), c.z + Math.cos(a) * 4.0); T.l.set(c.x, 0.55, c.z); T.k = 2.6; break; }
        case 'freeze': { const u = Math.min(1, P.t / 2.4); T.p.set(c.x + side * 0.95, 0.5, c.z + lerp(2.95, 2.5, u)); T.l.set(c.x, 0.62, c.z); T.fov = 34; T.k = 8; break; }
        default:
          if (who === 'you') { T.p.set(c.x + Math.sin(t * 0.33) * 1.1, 1.28, c.z + 5.0); T.l.set(c.x, 0.93, c.z); }
          else { T.p.set(-1.75, 1.5, 5.0); T.l.set(c.x * 0.6 + 0.2, 0.85, c.z); }
      }
      return;
    }
    if (st === 'judge') {
      const J = G.judge;
      if (J && J.verdictAt) { const wx = J.win ? -1.6 : 1.6; T.p.set(wx * 0.35, 1.25, 3.4); T.l.set(wx * 0.8, 2.0, -1.7); T.k = 2.5; }   // 勝者は画面の下半分へ（上は YOU WIN の文字）
      else { T.p.set(Math.sin(t * 0.5) * 0.3, 1.6, 4.7); T.l.set(0, 1.0, -3.2); T.k = 3; }
      return;
    }
    // result: カードは画面の左。勝者を右に寄せて映す
    const wx = G.verdict === 'rival' ? 1.6 : -1.6;
    T.p.set(wx - 0.5 + Math.sin(t * 0.3) * 0.4, 1.3, 2.3); T.l.set(wx - 1.15, 1.05, -1.7); T.k = 1.6;
  }
  function updateCamera(dt, b) {
    cameraTarget(b);
    if (cam.cut) { cam.p.copy(camT.p); cam.l.copy(camT.l); cam.fov = camT.fov; cam.cut = false; }
    cam.p.lerp(camT.p, 1 - Math.exp(-dt * camT.k)); cam.l.lerp(camT.l, 1 - Math.exp(-dt * (camT.k + 2.5)));
    cam.fov += (camT.fov - cam.fov) * (1 - Math.exp(-dt * 5));
    cam.shake *= Math.exp(-dt * 7);
    camera.position.copy(cam.p);
    if (cam.shake > 0.01) { camera.position.x += (Math.random() - 0.5) * 0.07 * cam.shake; camera.position.y += (Math.random() - 0.5) * 0.07 * cam.shake; }
    if (Math.abs(camera.fov - cam.fov) > 0.01) { camera.fov = cam.fov; camera.updateProjectionMatrix(); }
    camera.lookAt(cam.l);
  }

  // ---------------------------------------------------------------- 接続パネル・ボタン
  try { if (SM) SM.connect({ placeholders: ['#toolkit_placeholder1', '#toolkit_placeholder2'], titles: ['01', '02'], messageElement: $('ble-support-message') }); }
  catch (e) { console.warn('[BREAKIN] CoreToolkit の初期化に失敗（キーボードで遊べます）', e); }
  const dockEls = [0, 1].map((i) => ({ row: $('dock-row-' + i), state: $('dock-state-' + i), bar: document.querySelector(`#meter-${i} .m-bar`), th: document.querySelector(`#meter-${i} .m-th`), peak: 0 }));
  let dockAcc = 0;
  // リアル ↔ バーチャル: CORE をつないでいるあいだ、立っているとき（待機・グルーヴ・トップロック）は
  // 実際の足の傾きで画面の ORPHE シューズのつま先／かかとが上がる。技の最中は振り付けを優先して 0 に戻す。
  const shoeTilt = [0, 0];
  function updateShoeLink(dt) {
    const dn = you.perf.d;
    if (!SM || !dn || !dn.setShoeTilt) return;
    const now = performance.now(), standing = you.perf.mode === 'idle' || you.perf.mode === 'groove' || you.perf.mode === 'top';
    for (let i = 0; i < 2; i++) {
      const f = SM.feet[i], live = f.connected && now - f.lastDataAt < 1500;
      const aim = live && standing ? clamp(f.euler.pitch, -0.5, 0.3) : 0;
      if (aim === 0 && shoeTilt[i] === 0) continue;
      shoeTilt[i] += (aim - shoeTilt[i]) * Math.min(1, dt * 12);
      if (Math.abs(shoeTilt[i]) < 1e-3 && aim === 0) shoeTilt[i] = 0;
      dn.setShoeTilt(i, shoeTilt[i]);
    }
  }
  function updateDock(dt) {
    if (!SM) return;
    const now = performance.now();
    for (let i = 0; i < 2; i++) {
      const f = SM.feet[i], el = dockEls[i];
      const on = f.connected && now - f.lastDataAt < 1500;
      el.peak = Math.max(el.peak * Math.exp(-dt * 6), on ? f.accMag : 0);
    }
    dockAcc += dt; if (dockAcc < 0.08) return; dockAcc = 0;
    for (let i = 0; i < 2; i++) {
      const f = SM.feet[i], el = dockEls[i];
      const on = f.connected && now - f.lastDataAt < 1500;
      el.row.classList.toggle('connected', on); el.state.textContent = on ? '接続中' : '未接続';
      el.bar.style.width = clamp((el.peak / 5) * 100, 0, 100) + '%'; el.th.style.left = clamp((SM.th.stompG / 5) * 100, 0, 100) + '%';
    }
  }
  // 足でスタート / もう一度 のヒント（START / RETRY の横。ほかの SUPER VIRTUAL と同じ見た目）:
  // 数えているあいだは文が明るくなり、かかと落としを数えるたびに丸が 1 つ点く。CORE が 2 台つながっていないときは暗いまま。
  const gateEls = [$('start-hint'), $('retry-hint')];
  if (SM && SM.RESTART_HINT) {                                              // 文は全ゲーム共通。タイトルでは「もう一度」を「スタート」に読み替える
    if ($('retry-hint-text')) $('retry-hint-text').textContent = SM.RESTART_HINT;
    if ($('start-hint-text')) $('start-hint-text').textContent = SM.RESTART_HINT.replace('もう一度', 'スタート');
  }
  function updateGate(now) {
    if (G.state !== 'title') soloStep = 0;
    else if (soloStep && now - soloStep > GATE.pairMs + 30) confirmSolo();      // もう片方の足が続かなかった = 片足の足踏み
    // ひねり続けているあいだ（パワームーブの最中で、足のひねりが 150 dps を超えている）も練習の動き。spin は、ひねり始めに 1 回しか来ない
    if (G.state === 'title' && SM && you.perf.mode === 'power' && SM.feet.some((f) => f.connected && now - f.lastDataAt < 1500 && Math.abs(f.gyro.z) > 150)) practiced();
    if (gateUi.n && now > gateUi.until) gateUi.n = 0;
    const live = !!SM && SM.feet.every((f) => f.connected && now - f.lastDataAt < 1500);      // 両足そろった着地は、2 台つながっていないと届かない
    const key = (gate.ready() && live ? 'r' : '') + gateUi.n;
    if (key === gateUi.key) return;
    gateUi.key = key;
    for (const el of gateEls) if (el) { el.classList.toggle('ready', key[0] === 'r'); el.dataset.hits = String(gateUi.n); }
  }
  for (const [key, src] of [['stompG', 'th'], ['hopG', 'th'], ['spinDps', 'th'], ['latencyMs', 'cfg']]) {
    const s = $('s-' + key), v = $('v-' + key); if (!s || !SM) continue;
    s.value = src === 'th' ? SM.th[key] : cfg[key]; v.textContent = s.value;
    s.addEventListener('input', () => { const n = parseFloat(s.value); v.textContent = s.value; if (src === 'th') { SM.th[key] = n; cfg.th[key] = n; } else cfg[key] = n; saveCfg(); });
  }
  const cMirror = $('c-mirror'); cMirror.checked = !!cfg.mirror; cMirror.addEventListener('change', () => { cfg.mirror = cMirror.checked; saveCfg(); });
  function toggleMute() { audio.setMuted(!audio.muted); $('btn-sound').classList.toggle('off', audio.muted); $('btn-sound').innerHTML = `<i class="bi ${audio.muted ? 'bi-volume-mute-fill' : 'bi-volume-up-fill'}"></i>`; }
  if (audio.muted) { $('btn-sound').classList.add('off'); $('btn-sound').innerHTML = '<i class="bi bi-volume-mute-fill"></i>'; }
  $('btn-sound').addEventListener('click', (e) => { audio.init(); toggleMute(); e.currentTarget.blur(); });
  $('btn-fullscreen').addEventListener('click', (e) => { if (document.fullscreenElement) document.exitFullscreen?.(); else document.documentElement.requestFullscreen?.().catch(() => {}); e.currentTarget.blur(); });
  $('start-btn').addEventListener('click', (e) => { e.currentTarget.blur(); startBattle(); });
  $('retry-btn').addEventListener('click', (e) => { e.currentTarget.blur(); startBattle(); });
  $('title-btn').addEventListener('click', (e) => { e.currentTarget.blur(); toTitle(); });

  // ---------------------------------------------------------------- 毎フレーム
  const focus = new V3(), proj = new V3();
  let last = performance.now(), hypeAcc = 0, demoAt = DEMO ? last + (FAST ? 1200 : 2600) : 0;
  /** 改善メモを開いている間はゲームを止める。閉じたら、止まっていた時間だけ曲とゲームの時計を後ろへずらして続きから。 */
  let pausedAt = 0;
  function setPaused(on, now) {
    if (on === !!G.paused) return;
    G.paused = on;
    if (on) {
      pausedAt = now; spinHeld = false;
      armGate(false); soloStep = 0;                       // メモを開いている間は、足でスタートしない
      audio.setSpin(0);
      if (audio.ctx && audio.ctx.state === 'running') audio.ctx.suspend().catch(() => {});
    } else {
      const d = now - pausedAt;
      G.t0 += d; audio.t0 += d; audio.offset = null; audio.lastUpdate = now;
      for (const A of [you, rival]) { A.lastStompT += d; A.lastActMs += d; A.perf.fzAt += d; if (A.landing) A.landing.t += d; }
      if (demoAt) demoAt += d;
      if (G.state === 'title' || G.state === 'result') armGate(true);   // 閉じたら、2 秒の待ちを数え直す
      lastSpinKey = now; last = now;
      if (audio.ctx && audio.ctx.state === 'suspended') audio.ctx.resume().catch(() => {});
    }
  }
  function frame() {
    requestAnimationFrame(frame);
    const now = performance.now();
    setPaused(notesOpen(), now);
    if (G.paused) return;                       // 画面は最後のフレームのまま（メモのパネルが上に出ている）
    const raw = (now - last) / 1000; last = now;
    const dt = Math.min(0.1, raw), dtA = Math.min(0.8, raw);    // 踊りは描画が遅くても実時間で進める
    G.time += dt; G.fps = (G.fps || 30) * 0.9 + (1 / Math.max(raw, 1e-3)) * 0.1;
    if (demoAt && now > demoAt && G.state === 'title') { demoAt = 0; startBattle(); }
    if (spinHeld && SM && now - lastSpinKey > 200) { lastSpinKey = now; SM.emit('spin', { foot: 0, dps: 500 }); }
    for (let i = G.later.length - 1; i >= 0; i--) if (G.later[i].t <= G.time) { const f = G.later[i].fn; G.later.splice(i, 1); f(); }

    if (G.state === 'intro') updateIntro(now);
    if (G.state === 'play') updatePlay(now, dt);
    else if (G.state === 'judge') updateJudge(dt);
    const playing = G.state === 'intro' || G.state === 'play';
    const b = beatAt(now);

    // 踊り手
    for (const A of [you, rival]) {
      const P = A.perf;
      const rot = P.update(dtA, b, G.time, playing);
      for (let i = 0; i < rot; i++) onRotation(A, now);
      if (P.mode === 'power') {
        if (A === you && SM && SM.anyConnected()) {
          // 足をひねり続けているあいだは勢いが続く（ヨー方向の角速度）
          for (const f of SM.feet) { const gz = Math.abs(f.gyro.z); if (f.connected && gz > 150) P.E = Math.min(RULE.spinMax, P.E + dtA * Math.min(1.5, gz / 400)); }
        }
        if (P.E <= 0.05 && P.t > 0.5) { P.set('groove', 0.36); A.lastStompT = -1e9; }
      } else if (P.mode === 'foot' && now - A.lastStompT > 0.95 * BEAT_MS && A.lastStompT > 0) { P.set('groove', 0.3); A.footChain = 0; }
      if (P.mode === 'freeze' && A.freeze) {
        const F = A.freeze;
        while (!F.hold && b >= F.nextTick && F.ticks < RULE.holdMax) { F.ticks++; F.last = F.nextTick; F.nextTick++; onHoldTick(A, F, b); }
        if (F.ticks >= RULE.holdMax && !F.hold) {
          const end = scoring(A) ? G.seg.start + G.seg.len : Infinity;
          if (end - F.last > 1.05 && b >= F.last + 0.5) { releaseFreeze(A); if (scoring(A) && A === you) pop('COMPLETE', 'フリーズ成功', 0); }
        }
      }
      A.stepFlash = Math.max(0, A.stepFlash - dt);
      // 光の軌跡と足元の影
      const tips = P.d.updateTips();
      const sf = P.mode === 'power' ? 1 : P.mode === 'foot' ? 0.7 : A.stepFlash > 0 ? 0.55 : 0;
      const sh = P.mode === 'power' ? 0.7 : 0;
      for (let i = 0; i < 4; i++) A.trails[i].update(tips[i], i < 2 ? sh : sf, dt);
      world.blob(A === you ? 0 : 1, P.center.x, P.center.z, 0.62, LOW ? 0.5 : 0.3);
      P.d.setGlow(1 + 0.6 * A.hype + (P.mode === 'freeze' ? 0.35 : 0));
    }

    // 舞台・カメラ・絵作り
    const act = G.state === 'play' && G.seg && actors[G.seg.who];
    let mode = 'sweep', hype = 0.25;
    if (G.state === 'title') { const m = you.perf.mode; mode = m === 'power' ? 'power' : m === 'freeze' ? 'freeze' : 'focus'; focus.copy(you.perf.pos); hype = 0.3; }
    else if (G.state === 'intro') { mode = 'focus'; focus.copy(CENTER); hype = 0.35; }
    else if (act) { const m = act.perf.mode; mode = m === 'power' ? 'power' : m === 'freeze' ? 'freeze' : 'focus'; focus.copy(act.perf.pos); hype = act.hype; }
    else if (G.state === 'play') { focus.copy(CENTER); hype = Math.max(you.hype, rival.hype) * 0.7; }
    else if (G.state === 'judge') {
      if (G.judge.verdictAt) { mode = 'focus'; focus.copy(MARK[G.verdict][0]); hype = 1; } else { mode = 'judge'; focus.set(0, 0, -1.7); hype = 0.6; }
    }
    else if (G.state === 'result') { mode = 'focus'; focus.copy(MARK[G.verdict || 'you'][0]); hype = 0.6; }
    world.update(dt, { time: G.time, beatF: b, hype, mode, focus, playing, dim: 0, cam: camera.position });
    updateCamera(dt, b);
    const U = fx.uniforms;
    const frozen = (act && act.perf.mode === 'freeze') || (G.state === 'title' && you.perf.mode === 'freeze');
    U.uFreeze.value += ((frozen ? 1 : 0) - U.uFreeze.value) * (1 - Math.exp(-dt * 9));
    U.uHype.value = hype;
    proj.copy(act ? act.perf.center : focus).setY(0.7).project(camera);
    U.uCenter.value.set(clamp(proj.x * 0.5 + 0.5, 0.1, 0.9), clamp(proj.y * 0.5 + 0.5, 0.1, 0.9));
    fx.update(Math.min(raw, 0.5));
    // 音
    audio.update(now);
    hypeAcc += dt; if (hypeAcc > 0.25) { hypeAcc = 0; audio.setHype(G.state === 'title' ? 0.15 : hype); }
    const pw = act && act.perf.mode === 'power' ? act.perf : (G.state === 'title' && you.perf.mode === 'power' ? you.perf : null);
    if (pw) audio.setSpin(Math.min(1, 0.35 + pw.E * 0.5), 0.85 + 0.7 * pw.E); else audio.setSpin(0);

    // HUD
    disp.you += (you.stats.score - disp.you) * (1 - Math.exp(-dt * 10)); disp.rival += (rival.stats.score - disp.rival) * (1 - Math.exp(-dt * 10));
    const sy = Math.round(disp.you / 10) * 10, sr = Math.round(disp.rival / 10) * 10;
    if (sy !== disp.shownYou) { disp.shownYou = sy; ui.scoreYou.textContent = fmt(sy); }
    if (sr !== disp.shownRival) { disp.shownRival = sr; ui.scoreRival.textContent = fmt(sr); }
    if (G.state === 'play' || G.state === 'intro') {
      const A = act || you, c = A.stats.combo;
      if (c !== disp.combo) { disp.combo = c; ui.comboNum.textContent = c; ui.combo.classList.toggle('on', c >= 3 && A === you); ui.combo.classList.toggle('fire', c >= 20); if (c >= 3) kickAnim(ui.combo, 'bump'); }
      const h = Math.round(A.hype * 100);
      if (h !== disp.hype) { disp.hype = h; ui.hypeFill.style.width = h + '%'; ui.hypeMult.textContent = '×' + (1 + A.hype).toFixed(1); }
      const lg = act === you ? ({ top: 'top', foot: 'foot', power: 'power', freeze: 'freeze' }[you.perf.mode] || '') : '';
      if (lg !== disp.legend) { disp.legend = lg; ui.lgs.forEach((el) => el.classList.toggle('active', el.dataset.k === lg)); }
      drawLane(b);
    }
    for (let i = 0; i < 2; i++) if (disp.padOff[i] && G.time > disp.padOff[i]) { disp.padOff[i] = 0; ui.pads[i].classList.remove('hit'); }
    if (disp.moveOff && G.time > disp.moveOff) { disp.moveOff = 0; ui.move.classList.remove('on'); }
    updateDock(dt);
    updateGate(now);
    updateShoeLink(dt);

    fx.render();
  }

  toTitle();
  window.__bk = { G, you, rival, cfg, RULE, GATE, gate, hops, audio, world, fx, scene, camera, categories: () => [categories(you.stats, G.K), categories(rival.stats, G.K)] };
  requestAnimationFrame(frame);
}
