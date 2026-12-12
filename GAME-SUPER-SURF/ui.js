// ui.js — 3D の上に重ねる HUD・カウントダウン・ジャッジスコア・リザルト・接続パネル（DOM だけを触る）。
// ゲームの判断はすべて main.js。ここは「値を受け取って表示する」だけにする。

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt = (v) => (Math.round(v * 100) / 100).toFixed(2);

function restart(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }
function bump(el) { restart(el, 'bump'); clearTimeout(el._bt); el._bt = setTimeout(() => el.classList.remove('bump'), 220); }

export function createUI() {
  const stage = $('stage');
  const el = {
    hudWave: $('hud-wave'), score: $('hud-score'), total: $('hud-total'), waves: $('hud-waves'),
    zone: $('zone-barrel'), fill: $('hud-fill'), me: $('hud-me'), section: $('hud-section'),
    combo: $('hud-combo-n'), last: $('hud-last'),
    lean: $('hud-lean'), leanZone: $('lean-zone'), leanKnob: $('lean-knob'),
    tube: $('hud-tube'), tubeTime: $('tube-time'), tubeBar: $('tube-bar'),
    speedArc: $('speed-arc'), speedNum: $('speed-num'),
    paddle: $('hud-paddle'), padL: $('paddle-l'), padR: $('paddle-r'), padBar: $('paddle-bar'), padDist: $('paddle-dist'),
    cue: $('cue'), cueText: $('cue-text'), cueSub: $('cue-sub'),
    banner: $('section-banner'), popups: $('popups'),
    startLayer: $('start-layer'), countLayer: $('countdown-layer'), countNum: $('countdown-number'),
    countCap: $('countdown-caption'), countNote: $('countdown-note'), countLoop: $('count-loop'),
    judgeLayer: $('judge-layer'), judgeCard: $('judge-card'), judgeTag: $('judge-tag'), judgeScore: $('judge-score'),
    judgeWord: $('judge-word'), judgeList: $('judge-list'), judgeNext: $('judge-next'),
    finishLayer: $('finish-layer'), resultCard: $('result-card'), badge: $('result-badge'), finalTotal: $('final-total'),
    comment: $('result-comment'), medal: $('result-medal'), rank: $('result-rank'), resWaves: $('result-waves'),
    resBest: $('res-best'), resTop: $('res-top'), resTube: $('res-tube'), resAir: $('res-air'), board: $('result-board'),
    best: $('best-score'), loading: $('loading'), sound: $('btn-sound'),
    meterKnob: $('meter-knob'), hint: $('dock-hint'),
  };
  const cache = {};
  /** 同じ値を何度も DOM に書かない */
  const text = (key, node, v) => { if (cache[key] !== v) { cache[key] = v; node.textContent = v; } };

  const ui = {
    setScreen(name) { stage.dataset.screen = name; },
    cinema(on) { stage.classList.toggle('cinema', on); },
    showStart(on) { el.startLayer.style.display = on ? '' : 'none'; },
    loadingDone() { el.loading.classList.add('done'); },
    loadingError(msg) { el.loading.classList.add('error'); el.loading.querySelector('.loading-text').textContent = msg; },
    setBest(v) { el.best.textContent = v > 0 ? fmt(v) : '--.--'; },
    setMuted(m) { el.sound.classList.toggle('off', m); el.sound.innerHTML = `<i class="bi ${m ? 'bi-volume-mute-fill' : 'bi-volume-up-fill'}"></i>`; },

    // ------------------------------------------------------------ HUD
    setWave(i, n, name) { text('wave', el.hudWave, `WAVE ${i + 1} / ${n}${name ? ' · ' + name : ''}`); },
    setScore(v, doBump) { text('score', el.score, fmt(v)); if (doBump) bump(el.score); },
    /** scores: これまでの各本のスコア（まだの本は null）、now: いまの本、counted: 合計に入る本の番号 */
    setTotal(total, scores, now, counted) {
      text('total', el.total, fmt(total));
      const key = scores.join('|') + ':' + now + ':' + counted.join(',');
      if (cache.wavesKey === key) return;
      cache.wavesKey = key;
      el.waves.innerHTML = scores.map((s, i) => {
        const cls = [s != null ? 'done' : '', counted.includes(i) ? 'best' : '', i === now && s == null ? 'now' : ''].join(' ');
        return `<span class="${cls}">${s != null ? fmt(s) : (i === now ? 'NOW' : '–')}</span>`;
      }).join('');
    },
    setProgress(p, z0, z1, sectionName) {
      el.fill.style.transform = `scaleX(${Math.max(0, Math.min(1, p)).toFixed(4)})`;
      el.me.style.left = `${(Math.max(0, Math.min(1, p)) * 100).toFixed(2)}%`;
      const zk = z0 + ':' + z1;
      if (cache.zone !== zk) { cache.zone = zk; el.zone.style.left = `${z0 * 100}%`; el.zone.style.width = `${(z1 - z0) * 100}%`; }
      text('section', el.section, sectionName);
    },
    setFlow(mult, last, doBump) {
      text('flow', el.combo, 'x' + mult.toFixed(1));
      text('last', el.last, last || '');
      if (doBump) bump(el.combo);
    },
    /** L: -1（かかと）..+1（つま先）。tube のときは保つ範囲（center ± half）を光らせる */
    setLean(L, tube, ok, center = 0, half = 0.2) {
      el.leanKnob.style.top = `${(50 - L * 46).toFixed(1)}%`;
      el.lean.classList.toggle('tube', !!tube);
      el.lean.classList.toggle('ok', !!tube && ok);
      el.lean.classList.toggle('bad', !!tube && !ok);
      if (tube) {
        el.leanZone.style.top = `${(50 - (center + half) * 46).toFixed(1)}%`;
        el.leanZone.style.height = `${(half * 2 * 46).toFixed(1)}%`;
      }
    },
    setTube(on, time = 0, stab = 1) {
      el.tube.classList.toggle('on', !!on);
      if (!on) return;
      text('tubeTime', el.tubeTime, time.toFixed(1));
      el.tubeBar.style.transform = `scaleX(${Math.max(0, Math.min(1, stab)).toFixed(3)})`;
    },
    setSpeed(kmh, s01) {
      text('speed', el.speedNum, String(Math.round(kmh)));
      el.speedArc.style.strokeDashoffset = (264 * (1 - Math.max(0, Math.min(1, s01)))).toFixed(1);
    },
    setPaddle(on, power = 0, lastFoot = -1, dist = 0, flash = false) {
      el.paddle.classList.toggle('on', !!on);
      if (!on) return;
      el.padBar.style.transform = `scaleX(${Math.max(0, Math.min(1, power)).toFixed(3)})`;
      text('dist', el.padDist, String(Math.max(0, Math.round(dist))));
      el.padL.classList.toggle('next', lastFoot !== 0); el.padR.classList.toggle('next', lastFoot === 0);
      if (flash && lastFoot >= 0) {
        const f = lastFoot === 0 ? el.padL : el.padR;
        f.classList.add('on'); clearTimeout(f._t); f._t = setTimeout(() => f.classList.remove('on'), 130);
      }
    },
    cue(on, main = '', sub = '', gold = false, icon = 'bi-chevron-double-up') {
      el.cue.classList.toggle('on', !!on);
      if (!on) return;
      el.cue.classList.toggle('gold', !!gold);
      text('cueText', el.cueText, main); text('cueSub', el.cueSub, sub);
      if (cache.cueIcon !== icon) { cache.cueIcon = icon; el.cue.querySelector('i').className = 'bi ' + icon; }
    },
    banner(title, sub = '') {
      el.banner.querySelector('b').textContent = title;
      el.banner.querySelector('span').textContent = sub;
      restart(el.banner, 'show');
    },
    /** cls: trick | big | bad | info */
    popup(main, cls = 'trick', small = '') {
      // 同時に 2 つまで。古いものは上にずらして消す
      const olds = el.popups.querySelectorAll('.popup');
      olds.forEach((o, i) => { if (olds.length - i > 1) o.remove(); else { o.style.top = '-1.05em'; o.style.filter = 'opacity(0.45)'; } });
      const d = document.createElement('div');
      d.className = 'popup ' + cls;
      d.innerHTML = esc(main) + (small ? `<small>${esc(small)}</small>` : '');
      el.popups.appendChild(d);
      setTimeout(() => d.remove(), 1300);
    },
    clearPopups() { el.popups.innerHTML = ''; },

    // ------------------------------------------------------------ カウントダウン
    countdown(label, caption, note) {
      el.countLayer.style.display = '';
      if (caption != null) el.countCap.textContent = caption;
      if (note != null) el.countNote.textContent = note;
      el.countNum.textContent = label;
      el.countNum.className = '';
      void el.countNum.offsetWidth;
      el.countNum.className = label === 'GO!' ? 'go' : 'tick';
      // ORPHE のループのマークがスタートランプ（3 = 消灯 → 2 = 左の輪 → 1 = 両方 → GO = 光る）。CSS が data-n を見る
      if (el.countLoop) el.countLoop.dataset.n = label === 'GO!' ? 'go' : label;
    },
    hideCountdown() { el.countLayer.style.display = 'none'; },

    // ------------------------------------------------------------ 1 本ごとのジャッジスコア
    showJudge({ idx, score, word, moves, next, wiped }) {
      el.judgeLayer.style.display = '';
      el.judgeTag.textContent = `WAVE ${idx + 1} · JUDGES' SCORE`;
      el.judgeScore.textContent = fmt(score);
      el.judgeWord.textContent = word;
      el.judgeList.innerHTML = moves.map((m) => `<li class="${m.bad ? 'bad' : ''}">${esc(m.name)}${m.n > 1 ? ' ×' + m.n : ''}${m.pts != null ? `<b>+${m.pts.toFixed(1)}</b>` : ''}</li>`).join('')
        + (wiped ? '<li class="bad">WIPEOUT</li>' : '');
      el.judgeNext.textContent = next;
      requestAnimationFrame(() => el.judgeCard.classList.add('show'));
    },
    setJudgeScore(v) { el.judgeScore.textContent = fmt(v); },
    hideJudge() { el.judgeCard.classList.remove('show'); el.judgeLayer.style.display = 'none'; },

    // ------------------------------------------------------------ リザルト
    showResult(r) {
      el.finishLayer.style.display = '';
      el.finalTotal.textContent = fmt(r.total);
      el.comment.textContent = r.comment;
      el.medal.dataset.rank = r.rank; el.rank.textContent = r.rank;
      el.badge.classList.toggle('show', !!r.isBest);
      el.resWaves.innerHTML = r.waves.map((w, i) => `
        <div class="wave-col ${r.counted.includes(i) ? 'counted' : ''}">
          <span class="wname">WAVE ${i + 1}${r.counted.includes(i) ? '<em>COUNTED</em>' : ''}</span>
          <span class="wscore">${fmt(w.score)}</span>
          <span class="wmeta">${esc(w.meta)}</span>
        </div>`).join('');
      el.resBest.textContent = r.bestMove || '—';
      el.resTop.textContent = String(Math.round(r.topKmh));
      el.resTube.textContent = r.tubeTime.toFixed(1);
      el.resAir.textContent = String(r.airs);
      el.board.innerHTML = '<span class="bhead">MY BEST 5</span>' + r.board.map((b, i) => `<span class="brow ${b.me ? 'me' : ''}">${i + 1}. ${fmt(b.total)}</span>`).join('');
      requestAnimationFrame(() => el.resultCard.classList.add('show'));
    },
    setFinalTotal(v) { el.finalTotal.textContent = fmt(v); },
    hideResult() { el.resultCard.classList.remove('show'); el.finishLayer.style.display = 'none'; },

    // ------------------------------------------------------------ 接続パネル
    setConnected(i, on, label) {
      const row = $('dock-row-' + i), st = $('dock-state-' + i);
      if (cache['conn' + i] === label) return;
      cache['conn' + i] = label;
      row.classList.toggle('connected', on); st.textContent = label;
    },
    flashCheck(which) {
      const n = $('check-' + which);
      if (!n) return;
      n.classList.add('on'); clearTimeout(n._t); n._t = setTimeout(() => n.classList.remove('on'), 160);
    },
    setMeter(L) { el.meterKnob.style.left = `${(50 + Math.max(-1, Math.min(1, L)) * 46).toFixed(1)}%`; },
    setHint(t) { text('hint', el.hint, t); },
  };
  return ui;
}
