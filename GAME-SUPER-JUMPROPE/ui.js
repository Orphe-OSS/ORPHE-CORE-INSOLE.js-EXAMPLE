// ui.js — the DOM side of SUPER VIRTUAL JUMP ROPE: HUD, beat lane, pop-ups, countdown, result card,
// the ORPHE CORE dock and the settings drawer. No game rules here: main.js calls in with values.

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** Fixed-width digits (so a changing number does not wobble). */
function digits(el, text) {
  text = String(text);
  if (el._t === text) return;
  el._t = text;
  let h = '';
  for (const ch of text) h += ch >= '0' && ch <= '9' ? `<span class="d">${ch}</span>` : `<span class="p">${ch}</span>`;
  el.innerHTML = h;
}
function setText(el, text) { if (el._t !== text) { el._t = text; el.textContent = text; } }
function retrigger(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }
const fmt = (n) => Math.round(n).toLocaleString('en-US');

const STAGE_COLORS = ['#22e3ff', '#b6ff3c', '#ff8a3c', '#ff5a9d', '#ff5a9d'];
// ORPHE logo / loop mark from the shared part (assets/js/orphe-brand.js). Without it the plain text stays.
const BRAND = typeof window !== 'undefined' ? window.ORPHE_BRAND : null;
const LOOPS = BRAND ? BRAND.logoSVG({ part: 'mark', color: '#3b2500' }) : '';

export function createUI(handlers = {}) {
  const stage = $('stage');
  const layers = { title: $('start-layer'), countdown: $('countdown-layer'), finish: $('finish-layer') };
  const el = {
    mode: $('hud-mode'), stage: $('hud-stage'), count: $('hud-count'), countLabel: $('hud-count-label'), score: $('hud-score'),
    fill: $('hud-fill'), me: $('hud-me'), segs: $('hud-segs'), segLabels: $('hud-seg-labels'),
    combo: $('hud-combo'), comboN: $('hud-combo-n'), mult: $('hud-mult'),
    air: $('hud-air'), airS: $('hud-air-s'), airBar: $('hud-air-bar'), airMark: $('hud-air-mark'), airCm: $('hud-air-cm'), airNote: $('hud-air-note'),
    bpm: $('hud-bpm'), lane: $('lane'), laneNotes: $('lane-notes'), laneHint: $('lane-hint'), laneTarget: $('lane-target'),
    judge: $('judge'), banner: $('banner'), bannerMain: $('banner-main'), bannerSub: $('banner-sub'),
    countNum: $('countdown-number'), countCap: $('countdown-caption'), countTip: $('countdown-tip'),
  };

  // every [data-orphe-logo] element gets the logo drawn in one colour (white unless data-color says otherwise)
  if (BRAND) for (const e of document.querySelectorAll('[data-orphe-logo]')) e.innerHTML = BRAND.logoSVG({ part: e.dataset.orpheLogo || 'full', color: e.dataset.color || '#ffffff' });

  // ---------------------------------------------------------------- screens
  let screen = 'loading';
  function setScreen(name) {
    screen = name;
    stage.dataset.screen = name;
    layers.title.style.display = name === 'title' ? '' : 'none';
    layers.countdown.style.display = name === 'countdown' ? '' : 'none';
    layers.finish.style.display = name === 'finish' ? '' : 'none';
    if (name !== 'finish') { $('result-card').classList.remove('show'); $('finish-banner').classList.remove('show'); stage.classList.remove('settled'); }
    if (name === 'title' || name === 'countdown') { el.judge.innerHTML = ''; el.banner.classList.remove('show'); }
  }
  function loaded() { $('loading').classList.add('done'); }
  function loadError(msg) { const l = $('loading'); l.classList.add('error'); l.querySelector('small').textContent = msg; }

  let mode = 'solo';
  function setMode(m) {
    mode = m;
    stage.dataset.mode = m;
    for (const b of document.querySelectorAll('#mode-row .mode-btn')) {
      const on = b.dataset.mode === m;
      b.classList.toggle('on', on); b.setAttribute('aria-checked', on ? 'true' : 'false');
    }
    setText(el.mode, m === 'team' ? 'TEAM 大縄' : 'SOLO');
    setText(el.countLabel, m === 'team' ? 'みんなで JUMPS' : 'JUMPS');
    $('btn-switch-label').textContent = m === 'team' ? 'SOLO（ひとり）で遊ぶ' : 'TEAM（大縄）で遊ぶ';
    $('btn-switch').firstElementChild.className = m === 'team' ? 'bi bi-person-fill' : 'bi bi-people-fill';
  }
  function setRecords(rec) {
    $('best-score').textContent = rec && rec.best ? fmt(rec.best) : '—';
    $('best-combo').textContent = rec && rec.combo ? String(rec.combo) : '—';
  }

  // ---------------------------------------------------------------- countdown
  function countdown(text, go = false, caption = null) {
    el.countNum.textContent = text;
    el.countNum.classList.remove('tick', 'go');
    void el.countNum.offsetWidth;
    el.countNum.classList.add(go ? 'go' : 'tick');
    if (caption != null) el.countCap.textContent = caption;
  }
  function countTip(text) { setText(el.countTip, text); }

  // ---------------------------------------------------------------- HUD
  function setSegments(chart) {
    const total = chart.beats.reduce((a, b) => a + b.period, 0);
    let acc = 0, segs = '', labels = '';
    const count = chart.beats.filter((b) => b.type === 'count').reduce((a, b) => a + b.period, 0);
    acc = count;
    chart.stages.forEach((s, i) => {
      let dur = 0;
      for (let k = s.first; k <= s.last; k++) dur += chart.beats[k].period;
      const left = (acc / total) * 100, w = (dur / total) * 100;
      if (s.type !== 'free') {
        segs += `<i style="left:${left.toFixed(2)}%"></i>`;
        labels += `<span style="left:${left.toFixed(2)}%;width:${w.toFixed(2)}%;color:${STAGE_COLORS[i % STAGE_COLORS.length]}">${s.name}</span>`;
      }
      acc += dur;
    });
    el.segs.innerHTML = segs; el.segLabels.innerHTML = labels;
  }
  function setStage(text, index = 0) {
    setText(el.stage, text);
    el.stage.style.setProperty('--c', STAGE_COLORS[index % STAGE_COLORS.length]);
    stage.style.setProperty('--stage', STAGE_COLORS[index % STAGE_COLORS.length]);
  }
  let lastCombo = 0, lastCount = -1;
  function hud({ count, score, combo, mult, bpm, progress }) {
    digits(el.count, count);
    if (count !== lastCount) { if (count > lastCount && lastCount >= 0) retrigger(el.count, 'bump'); lastCount = count; }
    digits(el.score, fmt(score));
    if (combo !== lastCombo) {
      setText(el.comboN, String(combo));
      el.combo.classList.toggle('on', combo >= 2);
      el.combo.classList.toggle('hot', combo >= 25);
      if (combo > lastCombo) retrigger(el.combo, 'bump');
      else if (lastCombo >= 2) retrigger(el.combo, 'drop');
      lastCombo = combo;
    }
    setText(el.mult, `×${mult.toFixed(1)}`);
    digits(el.bpm, Math.round(bpm));
    const p = clamp(progress, 0, 1);
    el.fill.style.transform = `scaleX(${p.toFixed(4)})`;
    el.me.style.left = `${(p * 100).toFixed(2)}%`;
  }
  function resetHud() { lastCombo = 0; lastCount = -1; el.combo.classList.remove('on', 'hot', 'bump', 'drop'); setText(el.comboN, '0'); air(0, 0.28, ''); clearLane(); el.judge.innerHTML = ''; }

  function air(flight, doubleMin, note = '', cls = '') {
    setText(el.airS, flight > 0 ? flight.toFixed(2) : '0.00');
    el.airBar.style.transform = `scaleX(${clamp(flight / 0.5, 0, 1).toFixed(3)})`;
    el.airMark.style.left = `${clamp(doubleMin / 0.5, 0, 1) * 100}%`;
    setText(el.airCm, flight > 0 ? `≈ ${Math.round(9.80665 * flight * flight / 8 * 100)} cm` : '— cm');
    setText(el.airNote, note);
    el.air.classList.toggle('high', flight >= doubleMin);
    el.air.dataset.state = cls;
    if (flight > 0) retrigger(el.air, 'bump');
  }

  // ---------------------------------------------------------------- pop-ups
  function judge(text, cls, sub = '') {
    while (el.judge.children.length > 3) el.judge.firstElementChild.remove();
    const d = document.createElement('div');
    d.className = `popup ${cls}`;
    d.innerHTML = sub ? `${text}<small>${sub}</small>` : text;
    el.judge.appendChild(d);
    setTimeout(() => d.remove(), 950);
  }
  let bannerTimer = 0;
  function banner(main, sub = '', cls = '', ms = 1700) {
    el.bannerMain.textContent = main; el.bannerSub.textContent = sub;
    el.banner.className = `banner ${cls}`;
    void el.banner.offsetWidth;
    el.banner.classList.add('show');
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => el.banner.classList.remove('show'), ms);
  }

  // ---------------------------------------------------------------- beat lane
  const TARGET = 15, SPAN = 82;     // % of the lane: where "now" is, and how far the window reaches
  const notes = new Map();
  function clearLane() { for (const n of notes.values()) n.remove(); notes.clear(); }
  function lane(beats, cursor, now, windowS = 2.4) {
    const alive = new Set();
    for (let k = Math.max(0, cursor - 5); k < beats.length; k++) {
      const b = beats[k], d = b.t - now;
      if (d > windowS) break;
      if (d < -0.45) continue;
      alive.add(k);
      let n = notes.get(k);
      if (!n) {
        n = document.createElement('i');
        n._k = '';
        // a double under = the rope goes round twice = the two loops of the ORPHE mark
        if (b.type === 'double') n.innerHTML = `${LOOPS ? `<b class="loops">${LOOPS}</b>` : '<b class="bi bi-chevron-double-up"></b>'}<em>DOUBLE</em>`;
        else if (b.type === 'step') n.innerHTML = `<em>${b.i % 2 ? 'R' : 'L'}</em>`;
        el.laneNotes.appendChild(n);
        notes.set(k, n);
      }
      const state = b.lost ? 'lost' : b.res === 'miss' ? 'miss' : (b.res === 'perfect' || b.res === 'great' || b.res === 'good') ? `hit ${b.res}` : b.pending ? 'hit' : '';
      const cls = `note ${b.type}${b.type === 'step' ? (b.i % 2 ? ' r' : ' l') : ''} ${state}`;
      if (n._k !== cls) { n._k = cls; n.className = cls; }
      n.style.left = `${(TARGET + (d / windowS) * SPAN).toFixed(2)}%`;
    }
    for (const [k, n] of notes) if (!alive.has(k)) { n.remove(); notes.delete(k); }
  }
  function laneHint(text, cls = '') { if (el.laneHint._t !== text) { el.laneHint._t = text; el.laneHint.textContent = text; } el.laneHint.dataset.kind = cls; }
  function laneBeat() { retrigger(el.laneTarget, 'beat'); }

  // ---------------------------------------------------------------- finish
  function finishBanner(text = 'FINISH') {
    const b = $('finish-banner');
    b.firstElementChild.textContent = text;
    retrigger(b, 'show');
  }
  function showResult(r, { newBest = false, top = [], comment = '' } = {}) {
    const team = r.mode === 'team';
    $('result-tag').textContent = `RESULT · ${team ? 'TEAM 大縄' : 'SOLO'}`;
    $('result-badge').classList.toggle('show', newBest);
    $('result-grade').textContent = r.grade;
    $('result-grade-wrap').dataset.grade = r.grade;
    $('result-sub').textContent = `理論値 ${fmt(r.maxScore)} 点の ${Math.round(r.ratio * 100)}%`;
    $('r-count').textContent = String(r.count);
    $('r-total').textContent = ` / ${r.total}`;
    $('r-combo').textContent = String(r.maxCombo);
    $('r-perfect').textContent = String(Math.round(r.perfectRate * 100));
    $('r-double').textContent = `${r.doubleOk}/${r.doubleTotal}`;
    $('r-step').textContent = `${r.stepOk}/${r.stepTotal}`;
    $('r-double-box').style.display = team ? 'none' : '';
    $('r-step-box').style.display = team ? 'none' : '';
    $('r-air').textContent = r.bestFlight > 0 ? r.bestFlight.toFixed(2) : '—';
    $('r-air-cm').textContent = r.bestFlight > 0 ? `≈${Math.round(r.bestHeightCm)}cm` : '';
    const ms = Math.round(r.avgErrMs);
    $('r-timing').innerHTML = Math.abs(ms) < 8 ? 'ぴったり <i>±0 ms</i>' : `${Math.abs(ms)} <i>ms ${ms < 0 ? '早い' : '遅い'}</i>`;
    $('r-miss').textContent = String(r.miss);
    $('result-comment').textContent = comment;
    $('result-rank').innerHTML = top.length
      ? `<span class="rank-head">RANKING（このブラウザ）</span>` + top.map((t, i) => `<span class="rank-row${t.me ? ' me' : ''}"><b>${i + 1}</b><em>${fmt(t.score)}</em><i>${t.grade}</i><small>${t.date}</small></span>`).join('')
      : '';
    // count the score up
    const target = r.score, sEl = $('result-score'), t0 = performance.now();
    const tick = () => {
      const u = clamp((performance.now() - t0) / 900, 0, 1), e = 1 - Math.pow(1 - u, 3);
      sEl.textContent = fmt(target * e);
      if (u < 1 && screen === 'finish') requestAnimationFrame(tick); else sEl.textContent = fmt(target);
    };
    tick();
    $('result-card').classList.add('show');
    stage.classList.add('settled');
  }

  // ---------------------------------------------------------------- もう一度 with the feet (the hint is shared by the series)
  const SM = typeof window !== 'undefined' ? window.SuperMotion : null;
  const hintEl = $('restart-hint'), hintDots = $('restart-dots');
  $('restart-text').textContent = (SM && SM.RESTART_HINT) || '両足でかかと落とし 2 回で もう一度';
  if (!SM || !SM.restartGate) hintEl.hidden = true;            // an old copy of the shared layer: Enter / click only
  /** n of need heel drops counted so far; ready: the wait after the result appeared is over. */
  function restartHint(n = 0, need = 2, ready = false) {
    let h = '';
    for (let i = 0; i < need; i++) h += `<i${i < n ? ' class="on"' : ''}></i>`;
    if (hintDots._t !== h) { hintDots._t = h; hintDots.innerHTML = h; }
    hintEl.classList.toggle('ready', ready);
    if (n > 0) retrigger(hintEl, 'bump');
  }
  function restartReady(on) { hintEl.classList.toggle('ready', !!on); }

  // ---------------------------------------------------------------- dock + monitor
  const lampT = { air: 0, land: 0, step: 0 };
  function dock(i, connected, level) {
    $(`dock-row-${i}`).classList.toggle('connected', connected);
    $(`dock-lamp-${i}`).classList.toggle('on', connected);
    $(`dock-meter-${i}`).style.transform = `scaleX(${clamp(level, 0, 1).toFixed(3)})`;
  }
  function flash(name) {
    const e = $(`check-${name}`);
    if (!e) return;
    e.classList.add('on');
    clearTimeout(lampT[name]);
    lampT[name] = setTimeout(() => e.classList.remove('on'), 220);
  }
  function dockHint(text) { setText($('dock-hint'), text); }
  function monitor(i, g, connected) {
    $(`mon-g${i}`).textContent = connected ? `${g.toFixed(2)} G` : '--';
    $(`mon-bar${i}`).style.width = `${clamp(g / 4, 0, 1) * 100}%`;
  }
  function monitorState(text, stats, lastFlight) {
    setText($('mon-state'), text);
    setText($('mon-to'), String(stats.takeoffs)); setText($('mon-ld'), String(stats.lands)); setText($('mon-fb'), String(stats.fallbacks));
    setText($('mon-fl'), lastFlight > 0 ? `${lastFlight.toFixed(2)} 秒` : '—');
  }
  function monitorThresholds(freeG, landG) {
    for (const e of document.querySelectorAll('.th-free')) e.style.left = `${clamp(freeG / 4, 0, 1) * 100}%`;
    for (const e of document.querySelectorAll('.th-land')) e.style.left = `${clamp(landG / 4, 0, 1) * 100}%`;
  }

  // ---------------------------------------------------------------- settings drawer
  const drawer = $('settings-drawer');
  const drawerOpen = () => drawer.classList.contains('open');
  function toggleDrawer(open = !drawerOpen()) { drawer.classList.toggle('open', open); drawer.setAttribute('aria-hidden', open ? 'false' : 'true'); }
  $('btn-settings').addEventListener('click', () => toggleDrawer());
  $('close-settings').addEventListener('click', () => toggleDrawer(false));
  function bindConfig(cfg, onChange) {
    const range = (id, key, label) => {
      const inp = $(id), out = $(`${id}-v`);
      inp.value = cfg[key]; out.textContent = label(cfg[key]);
      inp.addEventListener('input', () => { cfg[key] = parseFloat(inp.value); out.textContent = label(cfg[key]); onChange(key); });
    };
    range('cfg-latency', 'latencyMs', (v) => `${v} ms`);
    range('cfg-free', 'freeG', (v) => `${v.toFixed(2)} G`);
    range('cfg-land', 'landG', (v) => `${v.toFixed(1)} G`);
    range('cfg-stomp', 'stompG', (v) => `${v.toFixed(1)} G`);
    const btns = [...document.querySelectorAll('#cfg-double button')];
    const paint = () => btns.forEach((b) => b.classList.toggle('on', Math.abs(parseFloat(b.dataset.v) - cfg.doubleMin) < 0.005));
    btns.forEach((b) => b.addEventListener('click', () => { cfg.doubleMin = parseFloat(b.dataset.v); paint(); onChange('doubleMin'); }));
    paint();
    monitorThresholds(cfg.freeG, cfg.landG);
  }

  // ---------------------------------------------------------------- buttons
  const click = (id, fn) => { const e = $(id); if (e && fn) e.addEventListener('click', (ev) => { ev.currentTarget.blur(); fn(ev); }); };
  click('start-btn', handlers.onStart);
  click('retry', handlers.onRetry);
  click('btn-title', handlers.onTitle);
  click('btn-switch', handlers.onSwitch);
  for (const b of document.querySelectorAll('#mode-row .mode-btn')) b.addEventListener('click', () => { b.blur(); handlers.onMode?.(b.dataset.mode); });
  const soundBtn = $('btn-sound');
  function setMuted(m) { soundBtn.classList.toggle('off', m); soundBtn.firstElementChild.className = m ? 'bi bi-volume-mute-fill' : 'bi bi-volume-up-fill'; }
  soundBtn.addEventListener('click', () => { soundBtn.blur(); handlers.onMute?.(); });
  const fsBtn = $('btn-fullscreen');
  fsBtn.addEventListener('click', () => {
    fsBtn.blur();
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen?.().catch(() => {});
  });
  document.addEventListener('fullscreenchange', () => { fsBtn.firstElementChild.className = document.fullscreenElement ? 'bi bi-fullscreen-exit' : 'bi bi-arrows-fullscreen'; });

  /** CoreToolkit nests its Bootstrap settings modal inside the dock; move it to <body> so it is not clipped. */
  function adoptToolkitModals() {
    for (const id of [0, 1]) { const m = $(`settings_modal${id}`); if (m) document.body.appendChild(m); }
  }
  function demoTag(on) { $('demo-tag').hidden = !on; }

  return {
    setScreen, loaded, loadError, setMode, setRecords, countdown, countTip, setSegments, setStage, hud, resetHud, air, judge, banner,
    lane, laneHint, laneBeat, clearLane, finishBanner, showResult, dock, flash, dockHint, monitor, monitorState, monitorThresholds,
    toggleDrawer, drawerOpen, bindConfig, setMuted, adoptToolkitModals, demoTag, restartHint, restartReady,
    get screen() { return screen; },
  };
}
