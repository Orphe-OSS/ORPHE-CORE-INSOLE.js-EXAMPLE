/* Presentation only: never intercept Bluetooth, read sensor data, or alter game state. */
(function () {
  'use strict';
  var script = document.currentScript;
  if (!script || window.OrpheShell) return;
  var example = script.dataset.example || '';
  if (!/^[a-zA-Z0-9_-]+$/.test(example)) return;
  var rootURL = new URL('../../', script.src);
  var params = new URLSearchParams(location.search);
  var lang = params.get('lang') === 'en' ? 'en' : 'ja';
  var layout = script.dataset.layout === 'overlay' ? 'overlay' : 'stack';
  var entry = {}, guide = {}, catalog = [], playing = false, hub = false;
  var bar, drawer, resultDialog, footer, statusSlot, lastFocus;
  var pickerState = '', pickerAt = 0, hadConnection = false;
  var copy = {
    ja: { back: 'あそぶ', how: 'あそびかた', feedback: '不具合・要望', close: '閉じる', need: '用意するもの', wear: 'つけ方・持ち方', steps: '接続して、はじめる', controls: '動かし方', numbers: '表示の読み方', tips: 'うまくいかないとき', keyboard: 'キーボード', source: 'ソースコード', readme: 'README', retry: 'もう一度', next: 'つぎのゲームへ', choose: 'あそぶに戻る', ready: 'スイッチを入れて、センサーを選びます。', waiting: '接続操作中です。選択画面を確認してください。', selected: 'センサーを選択しました。接続完了は未確認です。', cancelled: '選択を取り消しました。スイッチからやり直せます。', failed: '接続できませんでした。あそびかたの対処方法をご覧ください。', unknown: '操作欄が有効です。接続完了は未確認です。', disconnected: '接続が終了しました。スイッチからつなぎ直せます。', unsupported: 'このブラウザではセンサーを接続できません。', browser: 'パソコン・Android は Chrome / Edge、iOS は Bluefy で開いてください。', insecure: '接続には HTTPS または localhost が必要です。', audio: '音が出ない場合は、ページを一度タップし、ブラウザの音声設定を確認してください。', missing: 'ガイドを読み込めませんでした。README をご覧ください。', kit: 'フィードバック機能は準備中です。', verification: 'カタログ：接続・受信の確認記録あり。FW・確認者・日付は未記載です。', pending: 'このページの実機確認は未完了です。', moreVerification: '追加の実機確認が必要とされています。', result: '今回の結果', catalogMissing: 'カタログ情報を取得できませんでした。', environment: '接続環境', details: '接続状況を見る' },
    en: { back: 'Play', how: 'How to', feedback: 'Feedback', close: 'Close', need: 'What you need', wear: 'Wear or hold', steps: 'Connect and start', controls: 'How to move', numbers: 'Read the display', tips: 'Troubleshooting', keyboard: 'Keyboard', source: 'Source code', readme: 'README', retry: 'Play again', next: 'Next game', choose: 'Back to Play', ready: 'Turn on a switch and choose your sensor.', waiting: 'Connecting. Check the device chooser.', selected: 'Sensor selected. Connection is not yet confirmed.', cancelled: 'Selection cancelled. Try the switch again.', failed: 'Could not connect. See troubleshooting in How to.', unknown: 'Controls enabled. Connection is not confirmed.', disconnected: 'Connection ended. Use the switch to reconnect.', unsupported: 'This browser cannot connect to sensors.', browser: 'Use Chrome / Edge on desktop or Android, or Bluefy on iOS.', insecure: 'Connecting requires HTTPS or localhost.', audio: 'No sound? Tap the page once and check your browser’s audio settings.', missing: 'The guide could not be loaded. Please read the README.', kit: 'Feedback is not available yet.', verification: 'Catalog: connection / streaming check recorded. Firmware, reviewer and date are not recorded.', pending: 'Device verification for this page is incomplete.', moreVerification: 'Further device verification is requested.', result: 'Your result', catalogMissing: 'Catalog information could not be loaded.', environment: 'Connection environment', details: 'Connection status' }
  };
  function t(key) { return copy[lang][key] || key; }
  function local(value) { return typeof value === 'string' ? value : value && (value[lang] || value.ja || value.en) || ''; }
  function safe(fn) { try { return fn(); } catch (_) { /* Shell failure must not stop an example. */ } }
  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }
  function button(text, action, cls) {
    var node = el('button', 'shell-button ' + (cls || ''), text);
    node.type = 'button';
    node.addEventListener('click', function () { safe(action); });
    return node;
  }
  function link(text, href, cls) { var a = el('a', cls || '', text); a.href = href; return a; }
  function playURL() {
    var url = new URL('play/', rootURL);
    url.searchParams.set('lang', lang);
    if (params.get('course')) url.searchParams.set('course', params.get('course').slice(0, 80));
    return url.href;
  }
  function github(file) { return 'https://github.com/Orphe-OSS/ORPHE-CORE-INSOLE.js-EXAMPLE/' + (file ? 'blob' : 'tree') + '/main/' + encodeURIComponent(example) + '/' + (file || ''); }
  function pictogram(kind) {
    var paths = {
      connect: 'M16 4v24l15-15-15-9v24l15-9-15-15M5 9l22 18M5 27L27 5',
      light: 'M13 25h10m-9 5h8M12 20a10 10 0 1 1 12 0l-1 5H13zM18 1v3M2 13h4m24 0h4',
      tilt: 'M12 8l16 5-7 22-16-5zM27 4a13 13 0 0 1 8 11m-6-3 6 3 1-7',
      foot: 'M13 3c-3 7 1 9 0 16-1 5-8 7-7 11 2 4 22 4 24 0 1-4-7-6-8-11-1-7 3-9 0-16M9 33h18',
      keyboard: 'M3 9h30v22H3zM8 15h3m4 0h3m4 0h3M8 21h3m4 0h3m4 0h3M10 26h16'
    };
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 38 38'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('class', 'shell-picto');
    var path = document.createElementNS(svg.namespaceURI, 'path');
    path.setAttribute('d', paths[kind] || paths.connect); svg.appendChild(path); return svg;
  }
  function metadata() {
    var categories = {
      'getting-started': ['はじめる', 'Get started'], 'sensor-basics': ['センサーの基礎', 'Sensor basics'],
      'gait-analysis': ['歩容解析', 'Gait analysis'], 'recording-analysis': ['記録・解析', 'Recording and analysis'],
      'virtual-sports': ['バーチャルスポーツ', 'Virtual sports'], 'playable-app': ['ゲーム', 'Games'],
      'creative-coding': ['表現をつくる', 'Creative coding'], 'research-integration': ['研究・連携', 'Research'],
      'workshop-archive': ['ワークショップ', 'Workshops'], 'developer-tool': ['開発ツール', 'Developer tools'],
      'internal-test': ['内部テスト', 'Internal tests']
    };
    var levels = { beginner: ['初級', 'Beginner'], intermediate: ['中級', 'Intermediate'], advanced: ['上級', 'Advanced'] };
    return [categories[entry.category], levels[entry.difficulty]].filter(Boolean).map(function (value) { return value[lang === 'ja' ? 0 : 1]; }).join(' / ');
  }
  function kitFeedback() {
    if (window.OrpheSite && window.OrpheSite.feedback && typeof window.OrpheSite.feedback.open === 'function') window.OrpheSite.feedback.open({ kind: 'bug' });
    else { openGuide(); drawer.querySelector('[data-kit-note]').hidden = false; }
  }
  function setLanguage(next) {
    lang = next;
    safe(function () { localStorage.setItem('orphe-core-insole-examples-language', lang); });
    safe(function () { var url = new URL(location.href); url.searchParams.set('lang', lang); history.replaceState(null, '', url); });
    renderBar(); renderGuide(); renderFooter(); refreshStatus(); document.getElementById('shell-language').focus();
  }
  function renderBar() {
    bar.replaceChildren(); bar.lang = lang;
    var back = link('←', playURL(), 'shell-back shell-button'); back.setAttribute('aria-label', t('back')); back.appendChild(el('span', 'shell-wide', t('back')));
    var identity = el('div', 'shell-identity');
    identity.appendChild(el('strong', '', entry.title || example));
    var chips = el('div', 'shell-chips');
    var device = { core: 'CORE', insole: 'INSOLE', both: 'CORE / INSOLE' }[entry.device];
    if (device) chips.appendChild(el('span', '', device + ' × ' + (entry.device_count || entry.devices || '—')));
    if (guide.placement) chips.appendChild(el('span', '', local(guide.placement)));
    chips.appendChild(el('span', '', 'Chrome / Edge · Bluefy'));
    identity.appendChild(chips);
    var actions = el('div', 'shell-actions');
    var language = button(lang === 'ja' ? 'EN' : 'JA', function () { setLanguage(lang === 'ja' ? 'en' : 'ja'); });
    language.setAttribute('aria-label', lang === 'ja' ? 'Switch shell to English' : 'シェルを日本語に切り替える');
    language.id = 'shell-language';
    var how = button('?', openGuide); how.id = 'shell-how'; how.setAttribute('aria-label', t('how')); how.setAttribute('aria-haspopup', 'dialog');
    how.appendChild(el('span', 'shell-wide', t('how')));
    var feedback = button('＋', kitFeedback); feedback.setAttribute('aria-label', t('feedback')); feedback.appendChild(el('span', 'shell-wide', t('feedback')));
    actions.append(language, how, feedback); bar.append(back, identity, actions);
  }
  function addSection(parent, heading, values, numbered) {
    if (!values || !values.length) return;
    var section = el('section', 'shell-guide-section'); section.appendChild(el('h3', '', heading));
    var list = el(numbered ? 'ol' : 'ul', numbered ? 'shell-steps' : 'shell-list');
    values.forEach(function (item) {
      var li = el('li');
      if (item.icon) li.appendChild(pictogram(item.icon));
      var content = el('div');
      if (item.title) content.appendChild(el('strong', '', local(item.title)));
      content.appendChild(el('p', '', local(item.text || item)));
      li.appendChild(content); list.appendChild(li);
    });
    section.appendChild(list); parent.appendChild(section);
  }
  function environment() {
    var text = [];
    if (!window.isSecureContext) text.push(t('insecure'));
    text.push(t('browser'));
    return text.join(' ');
  }
  function renderGuide() {
    drawer.replaceChildren(); drawer.lang = lang;
    var header = el('div', 'shell-dialog-head');
    header.appendChild(el('span', 'shell-eyebrow', 'HOW TO / ' + example));
    var close = button('×', function () { closeDialog(drawer); }); close.setAttribute('aria-label', t('close')); header.appendChild(close);
    drawer.appendChild(header);
    var title = el('h2', '', local(guide.title) || entry.title || example); title.id = 'shell-guide-title'; drawer.appendChild(title);
    if (metadata()) drawer.appendChild(el('p', 'shell-guide-meta', metadata()));
    drawer.appendChild(el('p', 'shell-guide-lead', local(guide.summary) || t('missing')));
    var notice = el('section', 'shell-environment'); notice.appendChild(el('h3', '', t('environment'))); notice.appendChild(el('p', '', environment()));
    if (guide.audio) notice.appendChild(el('p', '', t('audio')));
    var connection = el('p', 'shell-status', safe(observedStatus) || t('ready')); connection.dataset.shellConnection = ''; connection.setAttribute('role', 'status'); notice.prepend(connection);
    drawer.appendChild(notice);
    var kitNote = el('p', 'shell-environment', t('kit')); kitNote.dataset.kitNote = ''; kitNote.hidden = true; drawer.appendChild(kitNote);
    addSection(drawer, t('need'), guide.needs);
    addSection(drawer, t('wear'), guide.wear ? [guide.wear] : []);
    addSection(drawer, t('steps'), guide.steps, true);
    addSection(drawer, t('controls'), guide.controls);
    addSection(drawer, t('numbers'), guide.numbers);
    addSection(drawer, t('keyboard'), guide.keyboard ? [guide.keyboard] : []);
    addSection(drawer, t('tips'), guide.troubleshooting);
    drawer.appendChild(link(t('readme') + ' ↗', github('README.md'), 'shell-button'));
    drawer.appendChild(button(t('close'), function () { closeDialog(drawer); }, 'shell-primary'));
  }
  function openDialog(node) {
    lastFocus = document.activeElement;
    if (!node.open) node.showModal();
    node.querySelector('button').focus();
  }
  function closeDialog(node) { node.close(); }
  function openGuide() { openDialog(drawer); }
  function dialog(id, label) {
    var node = el('dialog', 'shell-dialog'); node.id = id; node.setAttribute('aria-labelledby', label);
    node.addEventListener('close', function () { if (lastFocus && lastFocus.isConnected) lastFocus.focus(); });
    // Keep game key handlers from reacting to shell controls, including Escape.
    node.addEventListener('keydown', function (event) { event.stopPropagation(); });
    node.addEventListener('click', function (event) { if (event.target === node) { var r = node.getBoundingClientRect(); if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) node.close(); } });
    document.body.appendChild(node); return node;
  }
  function renderFooter() {
    footer.replaceChildren(); footer.lang = lang;
    var nav = el('nav', 'shell-footer-links'); nav.setAttribute('aria-label', lang === 'ja' ? '関連リンク' : 'Related links');
    nav.append(link(t('source') + ' ↗', github()), link(t('readme') + ' ↗', github('README.md')), button(t('feedback'), kitFeedback), link('← ' + t('back'), playURL()));
    footer.appendChild(nav);
    var verified = Array.isArray(entry.validation) && entry.validation.indexOf('device-verified-connect-stream') !== -1;
    footer.appendChild(el('p', '', !entry.id ? t('catalogMissing') : (verified ? t('verification') : t('pending')) + (entry.needs_real_device_validation ? ' ' + t('moreVerification') : '')));
    footer.appendChild(el('small', 'shell-eyebrow', 'ORPHE-CORE-INSOLE.js / EXAMPLES'));
  }
  function observedStatus() {
    if (!navigator.bluetooth || !window.isSecureContext) return t('unsupported');
    var switches = Array.from(document.querySelectorAll('[id^="core_toolkit"] input[id^="switch_ble"], [id^="insole_toolkit"] input[id^="switch_ble"]'));
    var confirmed = switches.filter(function (sw) { var ui = document.getElementById('ui' + sw.value); return sw.checked && !sw.disabled && ui && ui.style.visibility === 'visible'; }).length;
    var pending = switches.some(function (sw) { return sw.checked && sw.disabled; });
    if (confirmed) {
      hadConnection = true;
      var connectedText = lang === 'ja' ? '接続UI：' + confirmed + ' 台が接続済みです。受信値は画面で確認してください。' : 'Connection UI: ' + confirmed + ' connected. Check the display for incoming values.';
      return connectedText + (pending ? ' ' + t('waiting') : '');
    }
    if (hadConnection && !pending) { hadConnection = false; pickerState = 'disconnected'; pickerAt = Date.now(); }
    if (pending) return t('waiting');
    if (pickerState && Date.now() - pickerAt < 15000) return t(pickerState);
    if (guide.connection && guide.connection.kind === 'optimistic-switch' && document.querySelector(guide.connection.selector + ':checked')) return t('unknown');
    return t('ready');
  }
  function refreshStatus() {
    var text = safe(observedStatus) || t('ready');
    var drawerLine = drawer && drawer.querySelector('[data-shell-connection]');
    if (drawerLine && drawerLine.textContent !== text) drawerLine.textContent = text;
    if (!statusSlot) return;
    var line = statusSlot.querySelector('[role="status"]');
    if (line.textContent !== text) line.textContent = text;
    statusSlot.lang = lang;
    statusSlot.querySelector('.shell-environment-copy').textContent = environment();
  }
  function chromeVisibility() {
    var hide = playing || !!document.fullscreenElement || hub;
    bar.hidden = hide;
    if (statusSlot) statusSlot.classList.toggle('shell-chrome-hidden', playing || !!document.fullscreenElement);
    footer.classList.toggle('shell-chrome-hidden', playing || !!document.fullscreenElement || hub);
  }
  function result(data) {
    data = data || {};
    playing = false; chromeVisibility();
    var metrics = {}, values = data.metrics || {};
    Object.keys(values).slice(0, 12).forEach(function (key) { if (/^[a-zA-Z][a-zA-Z0-9_]{0,31}$/.test(key) && typeof values[key] === 'number' && Number.isFinite(values[key])) metrics[key] = values[key]; });
    if (window.OrpheSite && window.OrpheSite.feedback) safe(function () { window.OrpheSite.feedback.show(); });
    var outcome = ['finish', 'win', 'lose', 'quit', 'timeout'].indexOf(data.outcome) >= 0 ? data.outcome : 'finish';
    safe(function () { if (window.OrpheSite && typeof window.OrpheSite.result === 'function') window.OrpheSite.result({ game: example, outcome: outcome, metrics: metrics }); });
    resultDialog.replaceChildren(); resultDialog.lang = lang;
    resultDialog.appendChild(el('p', 'shell-eyebrow', 'RESULT'));
    var h = el('h2', '', local(data.title) || t('result')); h.id = 'shell-result-title'; resultDialog.appendChild(h);
    var dl = el('dl', 'shell-result-metrics');
    Object.keys(metrics).forEach(function (key) { dl.append(el('dt', '', local(guide.metricLabels && guide.metricLabels[key]) || key), el('dd', '', String(metrics[key]))); }); resultDialog.appendChild(dl);
    resultDialog.appendChild(button(t('retry'), function () {
      closeDialog(resultDialog);
      // Prefer the existing retry action; otherwise restart the whole page explicitly.
      if (typeof data.onRetry === 'function') safe(data.onRetry);
      else location.reload();
    }, 'shell-primary'));
    var next = params.get('next');
    var target = catalog.find(function (item) { return item.id === next || item.path === next + '/'; });
    var href = playURL();
    if (target && /^[a-zA-Z0-9_-]+\/$/.test(target.path)) {
      var nextURL = new URL(target.path, rootURL); nextURL.searchParams.set('lang', lang);
      if (params.get('course')) nextURL.searchParams.set('course', params.get('course').slice(0, 80)); href = nextURL.href;
    }
    resultDialog.appendChild(link(target ? t('next') : t('choose'), href, 'shell-button'));
    resultDialog.appendChild(button(t('close'), function () { closeDialog(resultDialog); })); openDialog(resultDialog);
  }
  window.OrpheShell = {
    play: function (value) { safe(function () { playing = !!value; chromeVisibility(); if (window.OrpheSite && window.OrpheSite.feedback) window.OrpheSite.feedback[playing ? 'hide' : 'show'](); }); },
    result: function (data) { safe(function () { result(data); }); },
    guide: function () { safe(openGuide); }
  };
  async function readJSON(url) { var response = await fetch(url); if (!response.ok) throw new Error('Unavailable'); return response.json(); }
  async function start() {
    safe(function () { hub = window.parent !== window && !!window.parent.__orpheHub && window.parent.location.origin === location.origin; });
    document.body.classList.add('shell-mounted');
    document.body.classList.toggle('shell-in-hub', hub);
    document.body.classList.toggle('shell-no-bluetooth', !navigator.bluetooth || !window.isSecureContext);
    document.body.dataset.shellLayout = layout;
    bar = el('header', 'shell-bar'); bar.id = 'orphe-shell';
    bar.addEventListener('keydown', function (event) { event.stopPropagation(); }); document.body.appendChild(bar);
    drawer = dialog('shell-guide', 'shell-guide-title'); resultDialog = dialog('shell-result', 'shell-result-title');
    footer = el('footer', 'shell-footer');
    footer.addEventListener('keydown', function (event) { event.stopPropagation(); });
    document.body.appendChild(footer);
    renderBar(); renderGuide(); renderFooter(); chromeVisibility();
    document.addEventListener('click', function (event) { if (event.target.closest('[data-shell-guide]')) safe(openGuide); });
    document.addEventListener('fullscreenchange', function () { safe(chromeVisibility); });
    // Optional kit event. Never monkey-patch requestDevice or inspect its result object.
    window.addEventListener('orphe:bluetooth', function (event) {
      var state = event.detail && event.detail.outcome;
      pickerState = { attempt: 'waiting', ok: 'selected', cancelled: 'cancelled', failed: 'failed' }[state] || '';
      pickerAt = Date.now(); safe(refreshStatus);
    });
    var loaded = await Promise.allSettled([readJSON(new URL('catalog.json', rootURL)), readJSON(new URL('guide.json', location.href))]);
    if (loaded[0].status === 'fulfilled' && Array.isArray(loaded[0].value.entries)) { catalog = loaded[0].value.entries; entry = catalog.find(function (item) { return item.path === example + '/'; }) || {}; }
    if (loaded[1].status === 'fulfilled' && loaded[1].value.version === 1) guide = loaded[1].value;
    statusSlot = document.querySelector('[data-shell-notices]');
    if (statusSlot) {
      statusSlot.lang = lang; statusSlot.replaceChildren();
      var line = el('p', 'shell-status'); line.setAttribute('role', 'status'); line.setAttribute('aria-live', 'polite');
      statusSlot.append(line, el('p', 'shell-environment-copy')); safe(refreshStatus);
    }
    // checked is a property, not an attribute: low-frequency sampling also covers legacy UI.
    window.setInterval(function () { if (!document.hidden) safe(refreshStatus); }, 700);
    renderBar(); renderGuide(); renderFooter();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { start().catch(function () {}); });
  else start().catch(function () {});
})();
