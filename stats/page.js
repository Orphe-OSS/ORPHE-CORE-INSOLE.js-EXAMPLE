(function () {
  'use strict';
  var kit = window.OrpheSite;
  if (!kit || !kit.version) return;
  var root = document.documentElement, language = document.getElementById('language');
  root.dataset.lang = kit.lang; root.lang = kit.lang;
  function t(ja, en) { return root.lang === 'en' ? en : ja; }
  function setLanguage() {
    language.textContent = root.lang === 'ja' ? 'EN' : '日本語';
    language.setAttribute('aria-label', root.lang === 'ja' ? 'English' : '日本語');
    document.title = document.body.dataset.view === 'privacy' ? t('計測とプライバシー | ORPHE', 'Measurement & privacy | ORPHE') : t('このブラウザの記録 | ORPHE', 'Browser records | ORPHE');
  }
  setLanguage();
  language.onclick = function () {
    var next = root.lang === 'ja' ? 'en' : 'ja';
    // Reload with an explicit language so the shared dialog follows the same choice.
    var url = new URL(location.href); url.searchParams.set('lang', next); location.assign(url.href);
  };
  if (document.body.dataset.view === 'privacy') {
    var toggle = document.getElementById('optout'), status = document.getElementById('privacy-status');
    function syncPrivacy() {
      toggle.checked = kit.optOut(); toggle.disabled = kit.enabled === false || navigator.globalPrivacyControl === true;
      status.textContent = kit.enabled === false ? t('このサイトでは計測と結果保存は無効です。公式サイトで設定できます。', 'Measurement and result storage are disabled on this site. Use the official site to change settings.') : toggle.disabled ? t('Global Privacy Control により送信を停止しています。', 'Global Privacy Control is blocking analytics.') : toggle.checked ? t('利用状況の送信を停止しています。プレイの結果は端末に保存します。', 'Analytics are off. Play results still save locally.') : t('利用状況の送信を許可しています。', 'Analytics are enabled.');
    }
    toggle.onchange = function () { kit.optOut(toggle.checked); syncPrivacy(); }; syncPrivacy();
    window.addEventListener('storage', syncPrivacy); return;
  }
  var summary, history;
  function cell(tag, value, parent) { var el = document.createElement(tag); el.textContent = String(value); parent.appendChild(el); return el; }
  function table(id, labels, rows) {
    var table = document.getElementById(id); table.textContent = '';
    var header = document.createElement('thead'), tr = document.createElement('tr'); header.appendChild(tr); table.appendChild(header);
    labels.forEach(function (label) { cell('th', label, tr).scope = 'col'; });
    var body = document.createElement('tbody'); table.appendChild(body);
    if (!rows.length) { var empty = document.createElement('tr'); body.appendChild(empty); cell('td', t('記録はまだありません。', 'No records yet.'), empty).colSpan = labels.length; }
    rows.forEach(function (row) { var tr = document.createElement('tr'); body.appendChild(tr); row.forEach(function (value) { cell('td', value, tr); }); });
  }
  function binLabel(bin) { return bin.replace(/-lt-/g, '–<').replace(/^lt-/, '<').replace(/-plus$/, '+').replace(/neg/g, '−').replace(/p/g, '.'); }
  function distributions() { var rows = []; summary.games.forEach(function (g) { Object.keys(g.histograms).forEach(function (metric) { Object.keys(g.histograms[metric]).forEach(function (bin) { rows.push([g.game, metric, binLabel(bin), g.histograms[metric][bin]]); }); }); }); return rows; }
  function render() {
    summary = kit.stats(); history = kit.history();
    document.getElementById('views').textContent = summary.pages.reduce(function (n, p) { return n + p.views; }, 0);
    document.getElementById('plays').textContent = history.length;
    document.getElementById('games').textContent = summary.games.length;
    document.getElementById('empty').hidden = history.length > 0;
    table('page-table', [t('ページ', 'Page'), t('表示', 'Views'), t('はじめる', 'Start'), t('あそぶ', 'Play'), t('つくる', 'Build'), t('接続成功 / 試行', 'Connection OK / attempts'), t('成功率', 'Success rate'), t('報告を開く', 'Feedback opens')], summary.pages.map(function (p) { return [p.page, p.views, p.doors.start, p.doors.play, p.doors.build, p.ok + ' / ' + p.attempts, p.connectionRate === null ? '—' : (100 * p.connectionRate).toFixed(1) + '%', p.feedback]; }));
    table('game-table', [t('ゲーム', 'Game'), t('プレイ', 'Plays'), t('終了', 'Finish'), t('勝ち', 'Win'), t('負け', 'Lose'), t('中断', 'Quit'), t('時間切れ', 'Timeout')], summary.games.map(function (g) { return [g.game, g.plays, g.outcomes.finish, g.outcomes.win, g.outcomes.lose, g.outcomes.quit, g.outcomes.timeout]; }));
    table('bucket-table', [t('ゲーム', 'Game'), t('項目', 'Metric'), t('区間', 'Range'), t('回数', 'Count')], distributions());
    table('history-table', [t('日時', 'Time'), t('ゲーム', 'Game'), t('結果', 'Outcome'), t('モード', 'Mode'), t('数値', 'Numbers')], history.slice(0, 50).map(function (r) { return [new Date(r.at).toLocaleString(root.lang === 'ja' ? 'ja-JP' : 'en-US'), r.game, r.outcome, r.mode || '—', Object.keys(r.metrics).map(function (key) { return key + ': ' + r.metrics[key]; }).join(' / ')]; }));
  }
  render(); window.addEventListener('storage', render);
  document.getElementById('clear').onclick = function () {
    if (!window.confirm(t('このブラウザの結果と利用回数をすべて消しますか？ 元に戻せません。', 'Clear all results and activity counts in this browser? This cannot be undone.'))) return;
    var ok = kit.clearHistory(); render();
    document.getElementById('status').textContent = ok ? t('このブラウザの記録を消しました。', 'Browser records cleared.') : t('保存領域を更新できませんでした。ブラウザのサイトデータ設定を確認してください。', 'Storage could not be updated. Check your browser’s site data settings.');
  };
  document.getElementById('export').onclick = function () {
    render(); var rows = [['section', 'page_or_game', 'metric', 'value', 'detail']];
    summary.pages.forEach(function (p) { rows.push(['page', p.page, 'views', p.views, ''], ['page', p.page, 'ble-ok', p.ok, ''], ['page', p.page, 'ble-attempt', p.attempts, ''], ['page', p.page, 'connection-rate', p.connectionRate === null ? '' : p.connectionRate, ''], ['page', p.page, 'feedback-open', p.feedback, '']); ['start', 'play', 'build'].forEach(function (door) { rows.push(['page', p.page, 'door-' + door, p.doors[door], '']); }); });
    summary.games.forEach(function (g) { rows.push(['game', g.game, 'plays', g.plays, '']); Object.keys(g.outcomes).forEach(function (outcome) { rows.push(['game', g.game, outcome, g.outcomes[outcome], '']); }); });
    distributions().forEach(function (r) { rows.push(['bucket', r[0], r[1], r[3], r[2]]); });
    history.forEach(function (r) { rows.push(['result', r.game, r.outcome, new Date(r.at).toISOString(), JSON.stringify({ metrics: r.metrics, mode: r.mode || '' })]); });
    var csv = '\uFEFF' + rows.map(function (row) { return row.map(function (value) { var s = String(value); if (/^[=+@\-]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; }).join(','); }).join('\r\n');
    var url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })), a = document.createElement('a'); a.href = url; a.download = 'orphe-browser-records.csv'; a.click(); setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    document.getElementById('status').textContent = t('CSV の保存を開始しました。', 'CSV download started.');
  };
})();
