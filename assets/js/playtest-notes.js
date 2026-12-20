// assets/js/playtest-notes.js — 遊びながら「どこを直すか」をその場で残す改善メモ（SUPER VIRTUAL シリーズ共通）
//
// 読み込み: <script src="../assets/js/playtest-notes.js"></script>（super-motion.js の後）
// 使い方（main.js）:
//   PlaytestNotes.init({ game: 'SOCCER', title: 'SUPER VIRTUAL SOCCER' });
//   // リザルト画面を出したところで（または window.dispatchEvent(new CustomEvent('sv:result', {detail})) でも可）
//   PlaytestNotes.result({ score: 12345, grade: 'A', summary: 'PK 3-2 勝ち' });
//   // メモ欄を開いている間はゲームのキー操作を止めたいとき
//   if (PlaytestNotes.isOpen()) return;
//
// 画面左下に「改善メモ」ボタン。押すと（または N キー長押し…はせず、ボタンだけ）パネルが開き、
//   楽しさ ★1〜5 / 操作の手応え ★1〜5 / タグ（感度・操作・演出・難易度・音・バグ・アイデア）/ 自由記述 を残せる。
// メモには自動で: ゲーム名・入力（CORE / キーボード / デモ）・直近のリザルト・SuperMotion.th のしきい値・日時・画面サイズ が付く。
//
// 保存先:
//   1) localStorage 'sv-playtest-notes'（同じブラウザならゲームをまたいで一覧できる）
//   2) 親ページ（ランチャー）があれば、そちらにも送る（同一オリジンは __orpheHub.addNote、別オリジンは postMessage {type:'sv-note'}）
// 書き出し: パネルの「一覧」から Markdown コピー / JSON ダウンロード。PLAYTEST.md に改善ループの回し方。
(function (root) {
  'use strict';
  const KEY = 'sv-playtest-notes';
  const TAGS = ['感度', '操作', '演出', '難易度', '音', 'バグ', 'アイデア'];
  const S = { game: 'UNKNOWN', title: '', open: false, last: null, ui: null, corner: 'bottom-left', fun: 0, feel: 0, tags: new Set() };

  // ---------- 保存 ----------
  // localStorage が使えない環境（サンドボックスの iframe など）でも、このページを開いている間は一覧できるようにメモリにも持つ
  let mem = null;
  function loadAll() {
    try { const v = JSON.parse(localStorage.getItem(KEY) || '[]'); if (Array.isArray(v)) { mem = v; return v.slice(); } } catch (e) { /* 使えない */ }
    return (mem || []).slice();
  }
  function saveAll(list) {
    mem = list.slice(-500);
    try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) { /* 容量超え・無効 */ }
  }
  function hub() {
    try {
      if (root.parent !== root && root.parent.__orpheHub && root.parent.location.origin === root.location.origin) return root.parent.__orpheHub;
    } catch (e) { /* 別オリジン */ }
    return null;
  }
  // 親ページへ送る。同一オリジンなら直接、別オリジン（試遊ページのサンドボックス等）でも postMessage で届ける。
  // 親が受け取ると {type:'sv-note-ack', id, ok} が返ってくる。
  const acks = new Map();
  function sendToParent(note, onSent) {
    const done = typeof onSent === 'function' ? onSent : () => {};
    if (root.parent === root) { done(null, ''); return false; }   // 単体で開いている: 親なし
    const h = hub();
    if (h && typeof h.addNote === 'function') {
      try { Promise.resolve(h.addNote(note)).then((r) => done(r !== false, ''), (e) => done(false, String(e && e.message || e))); return true; }
      catch (e) { /* 下の postMessage へ */ }
    }
    try {
      acks.set(note.id, done);
      setTimeout(() => { if (acks.has(note.id)) { acks.delete(note.id); done(false, '親ページから返事がありません'); } }, 8000);
      root.parent.postMessage({ type: 'sv-note', note: JSON.parse(JSON.stringify(note)) }, '*');
      return true;
    } catch (e) { acks.delete(note.id); done(false, String(e && e.message || e)); return false; }
  }
  root.addEventListener('message', (e) => {
    const d = e.data;
    if (!d || d.type !== 'sv-note-ack' || e.source !== root.parent) return;
    const cb = acks.get(d.id); if (cb) { acks.delete(d.id); cb(!!d.ok, d.msg || ''); }
  });

  // ---------- 文脈 ----------
  function inputMode() {
    if (new URLSearchParams(location.search).get('demo') === '1') return 'demo';
    const SM = root.SuperMotion;
    if (SM && SM.feet && SM.feet.some((f) => f && f.connected)) return 'CORE';
    return 'keyboard';
  }
  function thresholds() {
    const SM = root.SuperMotion;
    if (!SM || !SM.th) return null;
    const o = {};
    for (const k of Object.keys(SM.th)) if (typeof SM.th[k] === 'number') o[k] = Math.round(SM.th[k] * 1000) / 1000;
    return o;
  }
  function context() {
    return {
      game: S.game, title: S.title, input: inputMode(),
      lastResult: S.last, thresholds: thresholds(),
      screen: `${innerWidth}x${innerHeight}`, ua: navigator.userAgent.replace(/\s*\(.*?\)\s*/g, ' ').slice(0, 120),
    };
  }

  function addNote(fields, onSent) {
    const note = Object.assign({ id: 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), at: new Date().toISOString() }, context(), fields);
    const list = loadAll(); list.push(note); saveAll(list);
    sendToParent(note, onSent);
    return note;
  }

  // ---------- Markdown ----------
  const stars = (n) => (n ? '★'.repeat(n) + '☆'.repeat(5 - n) : '—');
  function toMarkdown(list) {
    const by = {};
    for (const n of list) (by[n.game] = by[n.game] || []).push(n);
    let md = '# SUPER VIRTUAL 改善メモ\n\n';
    for (const g of Object.keys(by).sort()) {
      md += `## ${g}\n\n`;
      for (const n of by[g]) {
        const d = new Date(n.at);
        const when = `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
        md += `- **${when}** [${n.input}] 楽しさ ${stars(n.fun)} / 手応え ${stars(n.feel)}`;
        if (n.tags && n.tags.length) md += ` / ${n.tags.map((t) => '#' + t).join(' ')}`;
        if (n.lastResult) md += ` / 結果: ${[n.lastResult.score != null ? 'スコア ' + n.lastResult.score : '', n.lastResult.grade || '', n.lastResult.summary || ''].filter(Boolean).join(' ')}`;
        md += '\n';
        if (n.text) md += n.text.split('\n').map((l) => '  > ' + l).join('\n') + '\n';
      }
      md += '\n';
    }
    return md;
  }

  // ---------- UI ----------
  const CSS = `
  .ptn-btn{position:fixed;z-index:2147482990;font:600 12px/1 system-ui,-apple-system,"Hiragino Sans","Noto Sans JP",sans-serif;
    letter-spacing:.04em;color:#fff;background:rgba(10,10,10,.62);border:1px solid rgba(255,255,255,.28);border-radius:999px;
    padding:8px 12px 8px 10px;display:flex;align-items:center;gap:7px;cursor:pointer;backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)}
  .ptn-btn:hover{background:rgba(30,30,30,.85);border-color:rgba(255,255,255,.55)}
  .ptn-btn svg{width:18px;height:10px;display:block}
  .ptn-btn .ptn-count{opacity:.6;font-weight:500}
  .ptn-wrap{position:fixed;inset:0;z-index:2147482995;display:none;align-items:center;justify-content:center;background:rgba(0,0,0,.45)}
  .ptn-wrap.on{display:flex}
  .ptn-panel{width:min(460px,calc(100vw - 24px));max-height:calc(100vh - 24px);overflow:auto;color:#eee;background:#0d0d0f;border:1px solid rgba(255,255,255,.16);
    border-radius:14px;padding:18px 18px 14px;font:14px/1.5 system-ui,-apple-system,"Hiragino Sans","Noto Sans JP",sans-serif;box-shadow:0 20px 60px rgba(0,0,0,.6)}
  .ptn-head{display:flex;align-items:center;gap:10px;margin-bottom:4px}
  .ptn-head svg{width:34px;height:19px;flex:none}
  .ptn-head b{font-size:15px;letter-spacing:.03em}
  .ptn-head .ptn-x{margin-left:auto;background:none;border:0;color:#aaa;font-size:20px;cursor:pointer;line-height:1}
  .ptn-sub{color:#8a8f98;font-size:12px;margin-bottom:12px}
  .ptn-row{display:flex;align-items:center;gap:10px;margin:8px 0}
  .ptn-row>span:first-child{width:92px;flex:none;color:#bbb;font-size:13px}
  .ptn-stars{display:inline-flex;white-space:nowrap}
  .ptn-stars button{background:none;border:0;color:#444;font-size:22px;cursor:pointer;padding:0 2px;line-height:1}
  .ptn-stars button.on{color:#fff}
  .ptn-tags{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0}
  .ptn-tags button{background:transparent;color:#ccc;border:1px solid rgba(255,255,255,.22);border-radius:999px;padding:4px 10px;font-size:12px;cursor:pointer}
  .ptn-tags button.on{background:#fff;color:#000;border-color:#fff}
  .ptn-panel textarea{width:100%;box-sizing:border-box;min-height:96px;resize:vertical;background:#18181b;color:#fff;border:1px solid rgba(255,255,255,.18);
    border-radius:10px;padding:10px;font:inherit}
  .ptn-ctx{color:#71757d;font-size:11px;margin:8px 0 0}
  .ptn-act{display:flex;gap:8px;margin-top:12px;align-items:center}
  .ptn-act button{border-radius:999px;padding:8px 14px;font-size:13px;cursor:pointer;border:1px solid rgba(255,255,255,.25);background:transparent;color:#ddd}
  .ptn-act .ptn-save{background:#fff;color:#000;border-color:#fff;font-weight:700;margin-left:auto}
  .ptn-list{margin-top:12px;border-top:1px solid rgba(255,255,255,.1);padding-top:10px;display:none}
  .ptn-list.on{display:block}
  .ptn-item{font-size:12px;color:#bbb;padding:6px 0;border-bottom:1px solid rgba(255,255,255,.06)}
  .ptn-item q{display:block;color:#eee;quotes:none;margin-top:2px;white-space:pre-wrap}
  .ptn-toast{position:fixed;z-index:2147482992;left:50%;bottom:22px;transform:translate(-50%,20px);opacity:0;transition:.35s;
    background:rgba(10,10,10,.86);border:1px solid rgba(255,255,255,.22);border-radius:14px;padding:10px 14px;color:#fff;
    font:13px/1.4 system-ui,-apple-system,"Hiragino Sans","Noto Sans JP",sans-serif;display:flex;align-items:center;gap:10px;backdrop-filter:blur(6px)}
  .ptn-toast.on{opacity:1;transform:translate(-50%,0)}
  .ptn-toast .ptn-stars button{font-size:20px}
  .ptn-toast .ptn-more{background:none;border:1px solid rgba(255,255,255,.3);color:#fff;border-radius:999px;padding:4px 10px;font-size:12px;cursor:pointer}
  .ptn-toast .ptn-x{background:none;border:0;color:#888;cursor:pointer;font-size:16px}
  `;

  function markSVG(color) {
    return root.ORPHE_BRAND ? root.ORPHE_BRAND.logoSVG({ part: 'mark', color: color || '#fff' })
      : '<svg viewBox="0 0 352 192"><rect width="352" height="192" rx="96" fill="none" stroke="#fff" stroke-width="28"/></svg>';
  }

  function el(tag, attrs, html) {
    const e = document.createElement(tag);
    if (attrs) for (const k of Object.keys(attrs)) e.setAttribute(k, attrs[k]);
    if (html != null) e.innerHTML = html;
    return e;
  }
  function starRow(getter, setter) {
    const box = el('span', { class: 'ptn-stars' });
    const paint = () => box.querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', i < getter()));
    for (let i = 1; i <= 5; i++) {
      const b = el('button', { type: 'button', 'aria-label': i + ' / 5' }, '★');
      b.addEventListener('click', () => { setter(getter() === i ? 0 : i); paint(); });
      box.appendChild(b);
    }
    box._paint = paint;
    return box;
  }

  function place(node, corner) {
    const [v, h] = corner.split('-');
    node.style.top = v === 'top' ? '8px' : 'auto';
    node.style.bottom = v === 'bottom' ? '10px' : 'auto';
    node.style.left = h === 'left' ? '10px' : 'auto';
    node.style.right = h === 'right' ? '10px' : 'auto';
  }

  function build() {
    if (S.ui) return S.ui;
    const style = el('style'); style.textContent = CSS; document.head.appendChild(style);

    const btn = el('button', { class: 'ptn-btn', type: 'button', title: '改善メモ（気づいたことを残す）' }, markSVG() + '<span>改善メモ</span><span class="ptn-count"></span>');
    place(btn, S.corner);
    btn.addEventListener('click', (e) => { e.preventDefault(); open(); });

    const wrap = el('div', { class: 'ptn-wrap', role: 'dialog', 'aria-label': '改善メモ' });
    const panel = el('div', { class: 'ptn-panel' });
    panel.innerHTML = `
      <div class="ptn-head">${markSVG()}<b>改善メモ</b><button class="ptn-x" type="button" aria-label="閉じる">×</button></div>
      <div class="ptn-sub"></div>`;
    const funRow = el('div', { class: 'ptn-row' }, '<span>楽しさ</span>');
    const funStars = starRow(() => S.fun, (v) => { S.fun = v; }); funRow.appendChild(funStars);
    const feelRow = el('div', { class: 'ptn-row' }, '<span>操作の手応え</span>');
    const feelStars = starRow(() => S.feel, (v) => { S.feel = v; }); feelRow.appendChild(feelStars);
    const tags = el('div', { class: 'ptn-tags' });
    for (const t of TAGS) {
      const b = el('button', { type: 'button' }, t);
      b.addEventListener('click', () => { S.tags.has(t) ? S.tags.delete(t) : S.tags.add(t); b.classList.toggle('on', S.tags.has(t)); });
      tags.appendChild(b);
    }
    const ta = el('textarea', { placeholder: '例: キックの反応が遅い／ジャンプの判定がシビア／勝った時の演出をもっと長く' });
    const ctx = el('div', { class: 'ptn-ctx' });
    const act = el('div', { class: 'ptn-act' });
    const bList = el('button', { type: 'button' }, '一覧');
    const bSave = el('button', { type: 'button', class: 'ptn-save' }, '保存');
    act.append(bList, bSave);
    const list = el('div', { class: 'ptn-list' });
    panel.append(funRow, feelRow, tags, ta, ctx, act, list);
    wrap.appendChild(panel);

    // パネル内のキー入力はゲームに渡さない
    for (const ev of ['keydown', 'keyup', 'keypress']) wrap.addEventListener(ev, (e) => { e.stopPropagation(); if (ev === 'keydown' && e.key === 'Escape') close(); });
    wrap.addEventListener('pointerdown', (e) => { if (e.target === wrap) close(); });
    panel.querySelector('.ptn-x').addEventListener('click', close);
    bSave.addEventListener('click', () => {
      const text = ta.value.trim();
      if (!text && !S.fun && !S.feel && !S.tags.size) { ta.focus(); return; }
      bSave.disabled = true; bSave.textContent = '保存中…';
      addNote({ fun: S.fun, feel: S.feel, tags: [...S.tags], text }, (ok, msg) => {
        // ok: true=共有の保存先に届いた / null=単体ページ（このブラウザだけ）/ false=届かなかった
        const label = ok === true ? '保存しました（共有の保存先にも送信）' : ok === null ? '保存しました（このブラウザ）' : '共有の保存先に届きませんでした。このブラウザには残っています。一覧→「Markdownでコピー」で送ってください';
        bSave.textContent = ok === false ? '保存（このブラウザのみ）' : label;
        ctx.textContent = ok === false ? label + (msg ? `（${msg}）` : '') : ctx.textContent;
        setTimeout(() => { bSave.disabled = false; bSave.textContent = '保存'; if (ok !== false) close(); }, ok === false ? 2500 : 900);
      });
      ta.value = ''; S.tags.clear(); tags.querySelectorAll('button').forEach((b) => b.classList.remove('on'));
      refreshCount();
    });
    bList.addEventListener('click', () => { list.classList.toggle('on'); renderList(); });

    const toast = el('div', { class: 'ptn-toast' });
    for (const ev of ['keydown', 'keyup']) toast.addEventListener(ev, (e) => e.stopPropagation());

    const mount = () => { document.body.append(btn, wrap, toast); };
    if (document.body) mount(); else addEventListener('DOMContentLoaded', mount);

    S.ui = { btn, wrap, panel, funStars, feelStars, ta, ctx, list, toast, sub: panel.querySelector('.ptn-sub') };
    refreshCount();
    return S.ui;
  }

  function refreshCount() {
    if (!S.ui) return;
    const n = loadAll().filter((x) => x.game === S.game).length;
    S.ui.btn.querySelector('.ptn-count').textContent = n ? String(n) : '';
  }

  function renderList() {
    const ui = S.ui; const mine = loadAll().filter((n) => n.game === S.game).slice(-20).reverse();
    ui.list.innerHTML = '';
    const tools = el('div', { class: 'ptn-act', style: 'margin:0 0 8px' });
    const bCopy = el('button', { type: 'button' }, 'Markdownでコピー（全ゲーム）');
    const bJson = el('button', { type: 'button' }, 'JSONで保存');
    tools.append(bCopy, bJson); ui.list.appendChild(tools);
    bCopy.addEventListener('click', async () => {
      const md = toMarkdown(loadAll());
      try { await navigator.clipboard.writeText(md); bCopy.textContent = 'コピーしました'; }
      catch (e) { ui.ta.value = md; ui.ta.select(); bCopy.textContent = '下の欄に出しました（手動でコピー）'; }
    });
    bJson.addEventListener('click', () => {
      try {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([JSON.stringify(loadAll(), null, 2)], { type: 'application/json' }));
        a.download = 'super-virtual-playtest-notes.json'; a.click();
      } catch (e) { bJson.textContent = '保存できませんでした'; }
    });
    if (!mine.length) { ui.list.appendChild(el('div', { class: 'ptn-item' }, 'このゲームのメモはまだありません。')); return; }
    for (const n of mine) {
      const d = new Date(n.at);
      const head = `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')} · ${n.input} · 楽しさ ${stars(n.fun)} · 手応え ${stars(n.feel)}${n.tags && n.tags.length ? ' · ' + n.tags.join(' ') : ''}`;
      const item = el('div', { class: 'ptn-item' }); item.textContent = head;
      if (n.text) { const q = document.createElement('q'); q.textContent = n.text; item.appendChild(q); }
      ui.list.appendChild(item);
    }
  }

  function open() {
    const ui = build();
    S.open = true;
    S.onToggle?.(true);
    ui.wrap.classList.add('on'); ui.toast.classList.remove('on');
    ui.sub.textContent = `${S.title || S.game} — 気づいたことをその場で。保存すると、入力方法と直近の結果、しきい値も一緒に残ります。`;
    ui.funStars._paint(); ui.feelStars._paint();
    const c = context();
    ui.ctx.textContent = `入力: ${c.input}${S.last ? ' · 直近の結果: ' + [S.last.score != null ? S.last.score : '', S.last.grade || '', S.last.summary || ''].filter((x) => x !== '').join(' ') : ''}`;
    setTimeout(() => ui.ta.focus(), 30);
  }
  function close() {
    if (!S.ui) return;
    S.open = false; S.ui.wrap.classList.remove('on');
    S.onToggle?.(false);
    S.ui.list.classList.remove('on');
    if (document.activeElement && S.ui.wrap.contains(document.activeElement)) document.activeElement.blur();
  }

  // リザルトのたびに「楽しさ」を一言だけ聞く（星を押すと保存、詳しく書くならパネルへ）
  let toastTimer = 0;
  function result(info) {
    S.last = Object.assign({ at: new Date().toISOString() }, info || {});
    const ui = build();
    if (inputMode() === 'demo' || S.open) return;
    S.fun = 0; S.feel = 0;
    ui.toast.innerHTML = '';
    ui.toast.append(el('span', null, 'いまのプレイ、楽しかった？'));
    const st = starRow(() => S.fun, (v) => {
      S.fun = v;
      addNote({ fun: v, feel: 0, tags: [], text: '', quick: true }); refreshCount();
      ui.toast.querySelector('span').textContent = 'ありがとう！ 気づいたことも書く？';
    });
    const more = el('button', { type: 'button', class: 'ptn-more' }, 'メモを書く');
    more.addEventListener('click', open);
    const x = el('button', { type: 'button', class: 'ptn-x', 'aria-label': '閉じる' }, '×');
    x.addEventListener('click', () => ui.toast.classList.remove('on'));
    ui.toast.append(st, more, x);
    requestAnimationFrame(() => ui.toast.classList.add('on'));
    clearTimeout(toastTimer); toastTimer = setTimeout(() => ui.toast.classList.remove('on'), 14000);
  }

  function init(opts) {
    opts = opts || {};
    S.game = String(opts.game || document.title || 'UNKNOWN').toUpperCase();
    S.title = opts.title || document.title || S.game;
    S.onToggle = opts.onToggle;  // 開閉が同じ描画フレーム内でも、入力の候補を持ち越さない
    if (opts.corner) S.corner = opts.corner;
    build();
    return api;
  }

  addEventListener('sv:result', (e) => result(e.detail || {}));

  const api = { init, result, open, close, isOpen: () => S.open, all: loadAll, toMarkdown, addNote };
  root.PlaytestNotes = api;
})(window);
