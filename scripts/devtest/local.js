(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var lang = new URLSearchParams(location.search).get('lang') === 'en' ? 'en' : 'ja', rows = [];
  var isIndex = document.body.dataset.view === 'index';
  var tr = function (ja, en) { return lang === 'ja' ? ja : en; };
  var normal = function (s) { return String(s || '').normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 96); }).replace(/[-_\s]/g, ''); };
  var labels = { 'not opened': ['未訪問', 'Not opened'], opened: ['開きました', 'Opened'], connected: ['接続記録あり', 'Connected'], errors: ['エラーあり', 'Errors'], results: ['ゲーム結果あり', 'Results'], 'manual OK': ['手動 OK', 'Manual OK'], 'manual NG': ['手動 NG', 'Manual NG'] };
  function badge(s) { var l = labels[s] || [s, s]; return '<span class="badge ' + (s.includes('NG') || s === 'errors' ? 'ng' : s === 'manual OK' ? 'ok' : '') + '">' + esc(tr(l[0], l[1])) + '</span>'; }
  function needs(r) {
    if (r.requiresDevice === false) return tr('デバイス不要', 'No device required');
    var d = { core: 'ORPHE CORE', insole: 'ORPHE INSOLE', both: 'ORPHE CORE / ORPHE INSOLE' }[r.device];
    return (d || tr('未確認', 'Unconfirmed')) + (r.count != null ? ' × ' + r.count : '') + (r.device === 'both' ? tr('（詳細はページ内）', ' (see page)') : '');
  }
  function num(n) { return typeof n === 'number' && Number.isFinite(n) ? String(Math.round(n * 10) / 10) : tr('未計測', 'Unavailable'); }
  function report(r) {
    var p = r.performance || {}, f = p.frameIntervalMs || {}, hb = r.heartbeat || {};
    var dev = (r.devices || []).map(function (d) { return '<li><b>' + esc(d.model || d.kind) + '</b> · ' + esc(d.name || tr('名前未取得', 'Name unavailable')) + ' · FW ' + esc(d.fw || '?') + ' · ' + esc(d.role || 'direct') + ' · ' + esc(d.metadataSource || '') + '<br>' + esc(d.state) + ' / ' + num(d.peakHz) + ' Hz / ' + tr('欠損 ', 'Lost ') + num(d.lost) + (d.errors || []).map(function (e) { return '<p class="ng">' + esc(e) + '</p>'; }).join('') + '</li>'; }).join('');
    var manual = (r.manual || []).map(function (m) { return '<li class="' + (m.ok === false ? 'ng' : m.ok === true ? 'ok' : 'muted') + '">' + (m.ok === true ? 'OK' : m.ok === false ? 'NG' : '…') + ' · ' + esc(m.label) + (m.carriedOver ? tr('（前回の判定）', ' (previous visit)') : '') + '</li>'; }).join('');
    var results = (r.results || []).map(function (x) { return '<li>' + esc(x.game) + ' · ' + esc(x.outcome) + ' · <code>' + esc(JSON.stringify(x.metrics || {})) + '</code></li>'; }).join('');
    return '<article class="record"><p class="eyebrow">' + (r.recordType === 'heartbeat-only' ? 'HEARTBEAT / TRACE' : r.autosave ? 'AUTOSAVED' : 'MANUAL SAVE') + '</p><h2>' + esc(r.sourcePage || r.page) + '</h2><p class="muted">' + esc(r.savedAt || r.receivedAt) + ' · ' + esc(r.reason || '') + '<br>' + esc(r.tester || tr('確認者未記入', 'Tester not entered')) + ' · ' + esc(r.git && (r.git.branch + ' ' + r.git.commit)) + '</p>' +
      '<div class="facts"><div class="fact">' + tr('フレーム間隔 p50 / p95 / 最大', 'Frame interval p50 / p95 / max') + '<strong>' + num(f.p50) + ' / ' + num(f.p95) + ' / ' + num(f.max) + ' ms</strong><small>' + tr('表示中のみ・累計 ', 'Visible frames · ') + num(f.count) + tr(' フレーム', ' frames') + '</small></div><div class="fact">' + tr('長時間処理の合計', 'Long-task total') + '<strong>' + num(p.longTaskMs) + ' ms</strong><small>' + num(p.longTaskCount) + tr(' 回 / 最大 ', ' tasks / max ') + num(p.longTaskMaxMs) + ' ms</small></div><div class="fact">' + tr('タイマー遅延の最大 / 最終応答から', 'Max timer drift / since last response') + '<strong>' + num(p.timerDriftMaxMs) + ' / ' + num(hb.staleMs) + ' ms</strong><small>' + esc(p.visibility || '') + ' · ' + tr('heartbeat時点の値', 'At latest heartbeat') + '</small></div></div>' +
      '<h3>' + tr('デバイス', 'Devices') + '</h3>' + (dev ? '<ul>' + dev + '</ul>' : '<p class="muted">' + tr('接続記録はありません。', 'No device record.') + '</p>') + '<h3>' + tr('ゲーム結果', 'Game results') + '</h3>' + (results ? '<ul>' + results + '</ul>' : '<p class="muted">' + tr('このページを開いてからの結果はありません。', 'No results since opening this page.') + '</p>') + '<p class="note">' + esc(r.note) + '</p>' + (r.errors || []).map(function (e) { return '<p class="ng">' + esc(e.msg || e) + '</p>'; }).join('') +
      '<details><summary>' + tr('手動・自動チェック', 'Manual and automatic checks') + '</summary><ul>' + manual + (r.auto || []).map(function (c) { return '<li>' + (c.ok === true ? '✓' : c.ok === false ? '✗' : '…') + ' ' + esc(c.label) + '</li>'; }).join('') + '</ul></details><small>' + esc(r._file) + '</small></article>';
  }
  function render() {
    document.documentElement.lang = lang;
    document.querySelectorAll('[data-ja]').forEach(function (el) { el.textContent = el.dataset[lang]; });
    $('lang').textContent = lang === 'ja' ? 'English' : '日本語';
    var q = normal($('search').value);
    var filtered = rows.filter(function (r) { return normal(isIndex ? r.directory + ' ' + (r.title || '') : (r.sourcePage || r.page)).includes(q); });
    $('status').textContent = tr(rows.length + ' 件中 ' + filtered.length + ' 件', filtered.length + ' of ' + rows.length);
    if (isIndex) $('content').innerHTML = '<div class="table-scroll"><table><thead><tr><th>' + tr('フォルダ / 開く', 'Folder / Open') + '</th><th>' + tr('必要なデバイス', 'Devices') + '</th><th>' + tr('これまでの記録', 'Recorded status') + '</th></tr></thead><tbody>' + filtered.map(function (r) { return '<tr><td data-label="DIRECTORY"><a href="' + esc(r.url) + '"><code>' + esc(r.directory) + '</code> ↗</a>' + (r.navigation === 'hidden' ? '<br><small>' + tr('公開一覧では非表示', 'Hidden from public navigation') + '</small>' : '') + '</td><td data-label="DEVICE">' + esc(needs(r)) + '</td><td data-label="STATUS"><div class="badges">' + r.status.map(badge).join('') + '</div><small>' + r.visits + tr(' 回の訪問 · ', ' visits · ') + r.views + tr(' 件の記録', ' records') + '</small></td></tr>'; }).join('') + '</tbody></table></div>';
    else {
      $('content').innerHTML = filtered.map(report).join('');
      $('pr').value = '| Page | Saved | Devices | Results | Errors | Frame p95 ms | Long tasks ms |\n|---|---|---|---|---|---|---|\n' + filtered.map(function (r) { return '| ' + [r.page, r.savedAt || r.receivedAt, (r.devices || []).length, (r.results || []).length, (r.errors || []).length, num((r.performance || {}).frameIntervalMs && r.performance.frameIntervalMs.p95), num((r.performance || {}).longTaskMs)].map(function (x) { return String(x || '').replace(/[|\n\r]/g, ' '); }).join(' | ') + ' |'; }).join('\n');
    }
    if (!filtered.length) $('content').innerHTML = '<p>' + tr('一致する記録がありません。検索をクリアするか、一覧からページを開いてください。', 'No matches. Clear the search or open a page from the index.') + '</p>';
  }
  function updateURL() { var url = new URL(location.href); url.searchParams.set('lang', lang); if ($('search').value) url.searchParams.set('q', $('search').value); else url.searchParams.delete('q'); history.replaceState(null, '', url); }
  function load() { fetch('/__devtest/' + (isIndex ? 'index.json' : 'results')).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (data) { rows = data; render(); }).catch(function (e) { $('status').textContent = tr('取得できませんでした: ', 'Could not load: ') + e.message; }); }
  $('search').value = new URLSearchParams(location.search).get('q') || '';
  document.querySelector('form').addEventListener('submit', function (e) { e.preventDefault(); });
  $('search').addEventListener('input', function () { updateURL(); render(); });
  $('clear').addEventListener('click', function () { $('search').value = ''; updateURL(); render(); $('search').focus(); });
  $('lang').addEventListener('click', function () { lang = lang === 'ja' ? 'en' : 'ja'; updateURL(); render(); });
  $('reload').addEventListener('click', load);
  render(); load();
})();
