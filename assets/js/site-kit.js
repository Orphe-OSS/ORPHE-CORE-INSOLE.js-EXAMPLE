/* ORPHE Site Kit. Keep this file identical on the SDK and examples sites. */
(function () {
  'use strict';
  var CONFIG = {
    endpoint: 'https://kikyu.goatcounter.com/count',
    feedbackFormUrl: null, // HTTPS prefill URL; replace the field value with {report}.
    feedbackEndpoint: null, // HTTPS endpoint accepting text/plain JSON; responds {"ok":true}.
    maxHits: 60, perGame: 50, totalResults: 500, issueUrlLimit: 2000
  };
  var KEYS = { results: 'orphe.site.results.v1', activity: 'orphe.site.activity.v1', optOut: 'orphe.site.optout', debug: 'orphe.site.debug' };
  var OUTCOMES = ['finish', 'win', 'lose', 'quit', 'timeout'];
  function safe(fn, fallback) { return function () { try { return fn.apply(this, arguments); } catch (_) { return typeof fallback === 'function' ? fallback() : fallback; } }; }
  function slug(value) { return typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,63}$/i.test(value) && !/^(constructor|prototype|__proto__)$/i.test(value) ? value.toLowerCase() : ''; }
  function finite(value) { return typeof value === 'number' && isFinite(value) && Math.abs(value) <= 1e12; }
  function language(query, data, html, stored) {
    var values = [query, data, stored, html];
    for (var i = 0; i < values.length; i++) if (/^(ja|en)(-|$)/i.test(values[i] || '')) return values[i].slice(0, 2).toLowerCase();
    return 'ja';
  }
  function bucket(value, edges) {
    if (!finite(value)) return null;
    var valid = Array.isArray(edges) && edges.length > 0 && edges.length <= 24 && edges.every(function (n, i) { return finite(n) && (i === 0 || n > edges[i - 1]); });
    // Fixed edges make histograms comparable across games and sessions, including fractional values.
    edges = valid ? edges : [0, 1, 10, 20, 50, 100, 200, 500, 1000, 10000, 100000, 1000000];
    function label(n) { return String(n).replace(/-/g, 'neg').replace(/\./g, 'p'); }
    if (value < edges[0]) return 'lt-' + label(edges[0]);
    for (var i = 1; i < edges.length; i++) if (value < edges[i]) return label(edges[i - 1]) + '-lt-' + label(edges[i]);
    return label(edges[edges.length - 1]) + '-plus';
  }
  function path(type, page, action, detail) {
    page = slug(page); if (!page) return null;
    if (type === 'err') return 'err/' + page;
    if (type === 'out') return typeof action === 'string' && /^[a-z0-9.-]{1,253}$/.test(action) ? 'out/' + page + '/' + action : null;
    action = slug(action); if (!action) return null;
    if (type === 'door' && ['start', 'play', 'build'].indexOf(action) < 0) return null;
    if (type === 'ble' && ['attempt', 'ok', 'cancel', 'fail', 'unsupported'].indexOf(action) < 0) return null;
    if (type === 'feedback' && ['open', 'github', 'copy', 'form'].indexOf(action) < 0) return null;
    if (['ev', 'door', 'ble', 'result', 'feedback'].indexOf(type) < 0) return null;
    if (detail != null && !slug(detail)) return null;
    return type + '/' + page + '/' + action + (detail ? '/' + slug(detail) : '');
  }
  function limiter(max) {
    var seen = Object.create(null), count = 0;
    return function (key, now) {
      if (count >= max || (seen[key] !== undefined && now - seen[key] < 1000)) return false;
      seen[key] = now; count++; return true;
    };
  }
  function safeProps(input) {
    var out = {};
    if (!input || typeof input !== 'object' || Array.isArray(input)) return out;
    Object.keys(input).slice(0, 8).forEach(function (key) {
      if (!slug(key) || /device|serial|mac|email|user|name|id$/i.test(key)) return;
      var value = input[key]; if (finite(value) || typeof value === 'boolean') out[key] = value;
    });
    return out;
  }
  function validateResult(input, page, now) {
    if (!input || typeof input !== 'object') return null;
    var game = slug(input.game || page), outcome = input.outcome || 'finish';
    if (!game || OUTCOMES.indexOf(outcome) < 0) return null;
    var metrics = {}, buckets = {}, count = 0;
    Object.keys(input.metrics || {}).slice(0, 32).forEach(function (key) {
      var name = slug(key), n = input.metrics[key];
      if (!name || /device|serial|mac|email|user|name|id$/.test(name) || !finite(n) || count >= 12) return;
      metrics[key] = n; buckets[key] = bucket(n, input.buckets && input.buckets[key]); count++;
    });
    var result = { game: game, outcome: outcome, metrics: metrics, buckets: buckets, at: now };
    if (slug(input.mode)) result.mode = slug(input.mode);
    return result;
  }
  function capHistory(items, perGame, total) {
    var counts = Object.create(null), out = [];
    (Array.isArray(items) ? items : []).slice(0, 5000).forEach(function (item) {
      if (!item || typeof item.at !== 'number' || !isFinite(item.at) || item.at < 0 || item.at > 8640000000000000) return;
      var clean = validateResult(item, '', item.at); if (!clean) return;
      Object.keys(clean.buckets).forEach(function (key) { if (item.buckets && slug(item.buckets[key])) clean.buckets[key] = item.buckets[key]; });
      if ((counts[clean.game] || 0) >= perGame || out.length >= total) return;
      counts[clean.game] = (counts[clean.game] || 0) + 1; out.push(clean);
    });
    return out;
  }
  function wellFormed(value) { return String(value).replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]|[\uD800-\uDFFF]/g, function (s) { return s.length === 2 ? s : '\uFFFD'; }); }
  function issueURL(repo, title, body, limit) {
    repo = repo === 'sdk' ? 'ORPHE-CORE-INSOLE.js' : 'ORPHE-CORE-INSOLE.js-EXAMPLE';
    var base = 'https://github.com/Orphe-OSS/' + repo + '/issues/new?title=' + encodeURIComponent(wellFormed(wellFormed(title).slice(0, 100))) + '&body=';
    var text = wellFormed(body), suffix = '\n\n[Report shortened. Use Copy for the full report.]', maximum = limit || CONFIG.issueUrlLimit;
    if ((base + encodeURIComponent(text)).length <= maximum) return { url: base + encodeURIComponent(text), truncated: false };
    var lo = 0, hi = text.length;
    while (lo < hi) {
      var mid = Math.ceil((lo + hi) / 2);
      if ((base + encodeURIComponent(wellFormed(text.slice(0, mid)) + suffix)).length <= maximum) lo = mid;
      else hi = mid - 1;
    }
    return { url: base + encodeURIComponent(wellFormed(text.slice(0, lo)) + suffix), truncated: true };
  }
  function aggregate(rows) {
    var pages = Object.create(null), games = Object.create(null);
    function page(id) { return pages[id] || (pages[id] = { page: id, views: 0, doors: { start: 0, play: 0, build: 0 }, attempts: 0, ok: 0, cancel: 0, fail: 0, unsupported: 0, feedback: 0, errors: 0 }); }
    (rows || []).forEach(function (row) {
      var p = String(row.path || '').toLowerCase(), n = row.count;
      if (!finite(n) || n < 0) return;
      var bits = p.split('/'), item;
      if (/^\/(examples|sdk)\/[a-z0-9-]+$/.test(p)) { page(bits[2]).views += n; return; }
      if (!slug(bits[1])) return;
      if (bits[0] === 'result') {
        item = games[bits[1]] || (games[bits[1]] = { game: bits[1], plays: 0, outcomes: { finish: 0, win: 0, lose: 0, quit: 0, timeout: 0 }, histograms: {} });
        if (bits.length === 3 && OUTCOMES.indexOf(bits[2]) >= 0) { item.plays += n; item.outcomes[bits[2]] += n; }
        if (bits.length === 4 && slug(bits[2]) && slug(bits[3])) {
          var hist = item.histograms[bits[2]] || (item.histograms[bits[2]] = {});
          hist[bits[3]] = (hist[bits[3]] || 0) + n;
        }
        return;
      }
      if (['door', 'ble', 'feedback', 'err'].indexOf(bits[0]) < 0) return;
      item = page(bits[1]);
      if (bits[0] === 'door' && ['start', 'play', 'build'].indexOf(bits[2]) >= 0) item.doors[bits[2]] += n;
      if (bits[0] === 'ble') { if (bits[2] === 'attempt') item.attempts += n; else if (['ok', 'cancel', 'fail', 'unsupported'].indexOf(bits[2]) >= 0) item[bits[2]] += n; }
      if (bits[0] === 'feedback' && bits[2] === 'open') item.feedback += n;
      if (bits[0] === 'err') item.errors += n;
    });
    return { pages: Object.keys(pages).sort().map(function (key) { var p = pages[key]; p.connectionRate = p.attempts ? p.ok / p.attempts : null; return p; }), games: Object.keys(games).sort().map(function (key) { return games[key]; }) };
  }
  var logic = { slug: slug, language: language, bucket: bucket, path: path, limiter: limiter, safeProps: safeProps, validateResult: validateResult, capHistory: capHistory, issueURL: issueURL, aggregate: aggregate };
  if (typeof module === 'object' && module.exports) { module.exports = logic; return; }
  try { boot(); } catch (_) { /* Instrumentation must never stop the host page. */ }
  function boot() {
    var w = window, d = document, old = w.OrpheSite;
    if (old && old.version) return;
    var tag = d.currentScript || d.querySelector('script[src*="site-kit.js"]');
    function attr(key) { return (tag && tag.getAttribute(key)) || (d.body && d.body.getAttribute(key)) || d.documentElement.getAttribute(key) || ''; }
    function read(key, fallback) { try { var raw = w.localStorage.getItem(key); return raw === null ? fallback : JSON.parse(raw); } catch (_) { return fallback; } }
    function write(key, value) { try { w.localStorage.setItem(key, JSON.stringify(value)); return true; } catch (_) { return false; } }
    var url = new URL(w.location.href), site = attr('data-site') === 'sdk' || /\/ORPHE-CORE-INSOLE\.js(?:\/|$)/i.test(url.pathname) ? 'sdk' : 'examples';
    var dir = url.pathname.replace(/\/index\.html$/i, '/').split('/').filter(Boolean).pop();
    var page = slug(attr('data-page')) || slug((dir || '').replace(/[^a-z0-9-]/gi, '-')) || (site === 'sdk' ? 'sdk-home' : 'gallery');
    var resultsDirty = false;
    var history = capHistory(read(KEYS.results, []), CONFIG.perGame, CONFIG.totalResults);
    var activity = read(KEYS.activity, {}); if (!activity || typeof activity !== 'object' || Array.isArray(activity)) activity = {};
    var allow = limiter(CONFIG.maxHits), errors = [], events = [], connection = 'none', debug = { hits: [] }, memoryOut = read(KEYS.optOut, false) === true;
    var liveLanguage = null;
    var ui, hidden = false, ready = false, pendingOpen, previousFocus, restore = [];
    var debugEnabled = url.searchParams.get('sitekit-debug') === '1' || read(KEYS.debug, 0) == 1;
    function lang() { return liveLanguage || language(url.searchParams.get('lang'), d.documentElement.getAttribute('data-lang'), d.documentElement.lang, readLanguage()); }
    function readLanguage() { try { return w.localStorage.getItem('orphe-core-insole-examples-language'); } catch (_) { return ''; } }
    function optedOut() { return w.navigator.globalPrivacyControl === true || memoryOut || read(KEYS.optOut, false) === true; }
    function hit(p, event, props) {
      if (!p || !allow(p, Date.now())) return false;
      var blocked = optedOut(), entry = { path: p, event: event !== false, at: Date.now(), optedOut: blocked, sent: false };
      if (props && Object.keys(props).length) entry.props = props;
      events.push({ path: p, at: entry.at, props: entry.props }); if (events.length > 20) events.shift();
      if (!blocked) {
        if (Object.keys(activity).length < 500 || Object.prototype.hasOwnProperty.call(activity, p)) activity[p] = Math.min(1e9, (Number(activity[p]) || 0) + 1);
        write(KEYS.activity, activity);
      }
      if (!blocked && url.hostname === 'orphe-oss.github.io' && typeof w.fetch === 'function') {
        // No cookies, page query, referrer, title, screen size or device data leave this page.
        var countURL = CONFIG.endpoint + '?p=' + encodeURIComponent(p) + '&t=' + encodeURIComponent(p) + '&e=' + (entry.event ? 'true' : 'false') + '&ns=true&r=&rnd=' + Math.random().toString(36).slice(2);
        w.fetch(countURL, { mode: 'no-cors', credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: true }).catch(function () {});
        entry.sent = true;
      }
      if (debugEnabled) { debug.hits.push(entry); try { w.console.info('[OrpheSite]', entry); } catch (_) {} }
      return true;
    }
    var send = safe(function (type, action, detail, id, props) { return hit(path(type, id || page, action, detail), true, props); }, false);
    function refreshHistory() { if (!resultsDirty) history = capHistory(read(KEYS.results, history), CONFIG.perGame, CONFIG.totalResults); return history; }
    function historyRows() {
      var rows = Object.keys(activity).filter(function (p) { return p.indexOf('result/') !== 0; }).map(function (p) { return { path: p, count: activity[p] }; });
      refreshHistory().forEach(function (r) {
        rows.push({ path: path('result', r.game, r.outcome), count: 1 });
        Object.keys(r.buckets).forEach(function (metric) { rows.push({ path: path('result', r.game, metric, r.buckets[metric]), count: 1 }); });
      });
      return rows;
    }
    var api = {
      version: '1.0.0', page: page, site: site, debug: debug,
      track: safe(function (name, props) { if (!slug(name)) return false; return send('ev', name, null, null, safeProps(props)); }, false),
      result: safe(function (input) {
        var r = validateResult(input, page, Date.now()); if (!r) return null;
        history = capHistory([r].concat(refreshHistory()), CONFIG.perGame, CONFIG.totalResults); resultsDirty = !write(KEYS.results, history);
        send('result', r.outcome, null, r.game);
        Object.keys(r.buckets).forEach(function (metric) { send('result', metric, r.buckets[metric], r.game); });
        return JSON.parse(JSON.stringify(r));
      }, null),
      history: safe(function (game) { return JSON.parse(JSON.stringify(refreshHistory().filter(function (r) { return !game || r.game === slug(game); }))); }, function () { return []; }),
      stats: safe(function () { return aggregate(historyRows()); }, function () { return { pages: [], games: [] }; }),
      clearHistory: safe(function () { history = []; activity = {}; var resultsOK = write(KEYS.results, []), activityOK = write(KEYS.activity, {}); resultsDirty = !resultsOK; return resultsOK && activityOK; }, false),
      optOut: safe(function (value) { if (typeof value === 'boolean') { memoryOut = value; write(KEYS.optOut, value); } return optedOut(); }, true),
      feedback: {
        open: safe(function (options) { if (!ready) { pendingOpen = options || {}; return; } openDialog(options || {}); }),
        hide: safe(function () { hidden = true; visibility(); }),
        show: safe(function () { hidden = false; visibility(); }),
        isVisible: safe(function () { return !!(ui && !ui.button.hidden && ui.button.getClientRects().length && w.getComputedStyle(ui.button).visibility !== 'hidden'); }, false)
      },
      push: safe(function (command) {
        var args = Array.prototype.slice.call(arguments, 1);
        if (['track', 'result', 'optOut'].indexOf(command) >= 0) return api[command].apply(api, args);
        if (command === 'feedback.open') return api.feedback.open(args[0]);
        if (command === 'feedback.hide') return api.feedback.hide();
        if (command === 'feedback.show') return api.feedback.show();
      })
    };
    Object.defineProperty(api, 'lang', { enumerable: true, get: safe(lang, 'ja') });
    w.OrpheSite = api;
    safe(function () {
      w.addEventListener('error', safe(function (event) { rememberError(event.message, event.filename, event.lineno, event.error); }));
      w.addEventListener('unhandledrejection', safe(function (event) { var e = event.reason; rememberError(e && e.message || 'Unhandled rejection', '', 0, e); }));
      d.addEventListener('click', safe(function (event) {
        var a = event.target.closest && event.target.closest('a[href]');
        if (!a || a.closest('#orphe-sk-root')) return;
        var dest = new URL(a.href, w.location.href); if (!/^https?:$/.test(dest.protocol)) return;
        var door = a.getAttribute('data-door');
        if (!door && dest.origin === url.origin) {
          if (/\/start\/(?:index\.html)?$/.test(dest.pathname)) door = 'start';
          if (/\/play\/(?:index\.html)?$/.test(dest.pathname)) door = 'play';
          if (/\/develop\/(?:index\.html)?$/.test(dest.pathname)) door = 'build';
        }
        if (door) send('door', door);
        if (dest.hostname !== url.hostname) send('out', dest.hostname);
      }));
      w.addEventListener('storage', safe(function (event) {
        if (event.key === KEYS.optOut || event.key === null) memoryOut = read(KEYS.optOut, false) === true;
        if (event.key === KEYS.activity || event.key === null) activity = read(KEYS.activity, {});
        if (event.key === 'orphe-core-insole-examples-language') visibility();
      }));
    })();
    safe(function () { hit('/' + site + '/' + page, false); })();
    safe(wrapBluetooth)();
    if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', safe(start)); else safe(start)();
    if (old && Array.isArray(old.q)) old.q.slice(0, 60).forEach(safe(function (args) { api.push.apply(api, args); }));
    function rememberError(message, file, line, error) {
      // Diagnostics stay in memory until the visitor explicitly chooses a report action.
      function redact(text) { return String(text || '').replace(/https?:\/\/[^\s)]+/g, function (s) { return s.split(/[?#]/)[0]; }).replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/ig, '[email]').replace(/\b(?:[0-9a-f]{2}:){5}[0-9a-f]{2}\b/ig, '[address]').replace(/\b(?:CR|INSL)-[\w-]+\b/g, '[device]').slice(0, 500); }
      errors.push({ message: redact(message), file: redact(file), line: Number(line) || 0, stack: redact(error && error.stack).split('\n').slice(0, 3).join('\n') });
      if (errors.length > 3) errors.shift(); send('err');
    }
    function wrapBluetooth() {
      var bluetooth = w.navigator.bluetooth;
      if (!bluetooth || typeof bluetooth.requestDevice !== 'function') { connection = 'unsupported'; send('ble', 'unsupported'); return; }
      var original = bluetooth.requestDevice;
      function wrapped() {
        var promise;
        try { promise = original.apply(this, arguments); }
        catch (error) { connection = 'attempt'; send('ble', 'attempt'); safe(outcome)(error); throw error; }
        connection = 'attempt'; send('ble', 'attempt');
        // Observe the original promise without replacing it or delaying resolution for callers.
        safe(function () { if (promise instanceof w.Promise) w.Promise.prototype.then.call(promise, safe(function () { connection = 'ok'; send('ble', 'ok'); }), safe(outcome)); })();
        return promise;
      }
      function outcome(error) {
        var name = error && error.name;
        if (name === 'NotFoundError') { connection = 'cancel'; send('ble', 'cancel'); }
        else {
          // DOMException names only: arbitrary Error.name values may contain personal data.
          var known = ['AbortError', 'SecurityError', 'NotSupportedError', 'NetworkError', 'InvalidStateError', 'NotAllowedError', 'TypeError', 'UnknownError', 'OperationError'];
          name = known.indexOf(name) >= 0 ? name.toLowerCase() : 'error'; connection = 'fail/' + name; send('ble', 'fail', name);
        }
      }
      bluetooth.requestDevice = wrapped;
    }
    function t(ja, en) { return lang() === 'en' ? en : ja; }
    function el(name, cls, text, parent) { var e = d.createElement(name); if (cls) e.className = 'orphe-sk-' + cls; if (text) e.textContent = text; if (parent) parent.appendChild(e); return e; }
    function on(e, event, fn, capture) { e.addEventListener(event, safe(fn), !!capture); }
    function start() {
      if (ready) return; ready = true; buildUI(); visibility();
      on(w, 'load', visibility); on(w, 'orphe-site-visibility', visibility); on(d, 'fullscreenchange', visibility); on(d, 'webkitfullscreenchange', visibility); on(w, 'resize', visibility);
      if (w.visualViewport) on(w.visualViewport, 'resize', visibility);
      var observedLanguage = language(null, d.documentElement.getAttribute('data-lang'), d.documentElement.lang, null);
      if (w.MutationObserver) new w.MutationObserver(safe(function () {
        var next = language(null, d.documentElement.getAttribute('data-lang'), d.documentElement.lang, null);
        // A page's asynchronous initial render may reassign the same language; keep an explicit query choice.
        if (next !== observedLanguage) { observedLanguage = next; liveLanguage = next; }
        visibility();
      })).observe(d.documentElement, { attributes: true, attributeFilter: ['lang', 'data-lang'] });
      if (pendingOpen) { openDialog(pendingOpen); pendingOpen = null; }
    }
    function parentHasButton() {
      try { return w.parent !== w && w.parent.OrpheSite && w.parent.OrpheSite.feedback.isVisible(); } catch (_) { return false; }
    }
    function visibility() {
      if (!ui) return;
      var full = d.fullscreenElement || d.webkitFullscreenElement;
      try { if (w.parent !== w) full = full || w.parent.document.fullscreenElement || w.parent.document.webkitFullscreenElement; } catch (_) { /* Cross-origin parents are not inspected. */ }
      // Older examples omit viewport metadata. Scale only our overlay, never the game layout.
      var screenWidth = w.screen && w.screen.width || w.innerWidth;
      var scale = !d.querySelector('meta[name="viewport"]') && screenWidth < 600 ? Math.max(1, w.innerWidth / screenWidth) : 1;
      ui.root.style.setProperty('--orphe-sk-scale', scale);
      ui.root.style.setProperty('--orphe-sk-width', (w.innerWidth / scale) + 'px');
      ui.root.style.setProperty('--orphe-sk-height', (w.innerHeight / scale) + 'px');
      ui.root.setAttribute('data-compact', w.innerWidth / scale <= 480 ? 'true' : 'false');
      ui.button.hidden = hidden || attr('data-feedback') === 'off' || !!full || !!parentHasButton();
      ui.button.textContent = t('不具合・要望', 'Feedback');
      var corner = attr('data-feedback-position') || 'bottom-right';
      if (!/^(top|bottom)-(left|right)$/.test(corner)) corner = 'bottom-right';
      // Existing home buttons can opt into another corner; avoid sharing that corner.
      if (corner === (d.body.getAttribute('data-home-button') || 'top-left')) corner = corner.replace('right', 'LEFT').replace('left', 'right').replace('LEFT', 'left');
      ui.button.setAttribute('data-corner', corner);
      avoidControls(corner);
      if (full && !ui.overlay.hidden) closeDialog();
      Array.prototype.forEach.call(d.querySelectorAll('iframe'), safe(function (frame) { if (frame.contentWindow.OrpheSite) frame.contentWindow.dispatchEvent(new w.Event('orphe-site-visibility')); }));
    }
    function avoidControls(corner) {
      var button = ui.button;
      button.style.removeProperty('top'); button.style.removeProperty('bottom');
      if (button.hidden) return;
      var obstacles = [], seen = [];
      // Inspect only at setup, resize and visibility changes; never in a game's render loop.
      Array.prototype.slice.call(d.querySelectorAll('button,a[href],input,select,textarea,label,[role="button"]'), 0, 500).forEach(function (control) {
        if (ui.root.contains(control)) return;
        var rect = control.getBoundingClientRect(); if (!rect.width || !rect.height) return;
        var node = control, fixed = null;
        while (node && node !== d.body) {
          var css = w.getComputedStyle(node);
          if (css.visibility === 'hidden' || css.display === 'none' || Number(css.opacity) === 0) return;
          if (css.position === 'fixed') { fixed = node; break; }
          node = node.parentElement;
        }
        if (!fixed) { obstacles.push(rect); return; }
        if (seen.indexOf(fixed) >= 0) return;
        var bound = fixed.getBoundingClientRect();
        // A full-screen game layer is not itself an obstacle; its controls still are.
        if (bound.height > w.innerHeight * 0.4) bound = rect; else seen.push(fixed);
        obstacles.push(bound);
      });
      var scale = Number(ui.root.style.getPropertyValue('--orphe-sk-scale')) || 1, bottom = corner.indexOf('bottom') === 0;
      for (var i = 0; i < 6; i++) {
        var r = button.getBoundingClientRect(), next = null;
        obstacles.forEach(function (q) {
          if (q.width && q.height && q.right > r.left && q.left < r.right && q.bottom > r.top && q.top < r.bottom) {
            var y = bottom ? w.innerHeight - q.top + 8 * scale : q.bottom + 8 * scale;
            if (y + r.height < w.innerHeight - 8 * scale) next = next === null ? y : Math.max(next, y);
          }
        });
        if (next === null) break;
        button.style[bottom ? 'bottom' : 'top'] = next + 'px';
      }
    }
    function diagnostics() {
      var sdk = 'unknown';
      Array.prototype.forEach.call(d.scripts, function (s) { var m = s.src.match(/ORPHE-CORE-INSOLE\.js@([^/]+)\/dist\//i); if (m) sdk = m[1]; });
      return [
        'page: ' + page, 'url: ' + url.origin + url.pathname, 'time: ' + new Date().toISOString(),
        'browser: ' + w.navigator.userAgent, 'viewport: ' + w.innerWidth + 'x' + w.innerHeight,
        'language: ' + lang(), 'sdk: ' + sdk, 'bluetooth request: ' + connection,
        'errors: ' + (errors.length ? JSON.stringify(errors, null, 2) : 'none'),
        'last events: ' + (events.length ? events.map(function (e) { return new Date(e.at).toISOString() + ' ' + e.path + (e.props ? ' ' + JSON.stringify(e.props) : ''); }).join('\n') : 'none')
      ].join('\n');
    }
    function buildUI() {
      var root = el('div'); root.id = 'orphe-sk-root'; d.body.appendChild(root);
      var style = el('style', '', '', d.head); style.textContent = styles();
      var button = el('button', 'float', '', root); button.type = 'button'; button.setAttribute('aria-haspopup', 'dialog');
      var overlay = el('div', 'overlay', '', root); overlay.hidden = true;
      var dialog = el('section', 'dialog', '', overlay); dialog.setAttribute('role', 'dialog'); dialog.setAttribute('aria-modal', 'true'); dialog.setAttribute('aria-labelledby', 'orphe-sk-title'); dialog.tabIndex = -1;
      ui = { root: root, button: button, overlay: overlay, dialog: dialog };
      on(button, 'click', function () { openDialog({}); });
      on(overlay, 'click', function (event) { if (event.target === overlay) closeDialog(); event.stopPropagation(); });
      ['keydown', 'keyup', 'keypress'].forEach(function (type) {
        // Games often listen on document/window; intercept keys only while the report is open.
        on(w, type, function (event) {
          if (overlay.hidden) return;
          if (type === 'keydown' && event.key === 'Escape') { event.preventDefault(); closeDialog(); }
          if (type === 'keydown' && event.key === 'Tab') {
            var focusable = dialog.querySelectorAll('button:not([disabled]),a[href],input,textarea,select'), first = focusable[0], last = focusable[focusable.length - 1];
            if (event.shiftKey && (d.activeElement === first || !dialog.contains(d.activeElement))) { event.preventDefault(); last.focus(); }
            else if (!event.shiftKey && (d.activeElement === last || !dialog.contains(d.activeElement))) { event.preventDefault(); first.focus(); }
          }
          event.stopImmediatePropagation();
        }, true);
      });
      on(d, 'focusin', function (event) { if (!overlay.hidden && !dialog.contains(event.target)) dialog.focus(); });
    }
    function openDialog(options) {
      if (!ui || !ui.overlay.hidden) return;
      send('feedback', 'open'); previousFocus = d.activeElement;
      var dialog = ui.dialog; dialog.textContent = '';
      var head = el('div', 'head', '', dialog);
      var title = el('h2', '', t('不具合・要望を送る', 'Share your feedback'), head); title.id = 'orphe-sk-title';
      var close = el('button', '', '×', head); close.type = 'button'; close.setAttribute('aria-label', t('閉じる', 'Close')); on(close, 'click', closeDialog);
      el('p', 'note', t('送信前に内容を確認できます。氏名やデバイス番号などは書かないでください。GitHub の投稿は公開されます。', 'Review before sending. Do not include names or device identifiers. GitHub issues are public.'), dialog);
      if (connection === 'unsupported') el('p', 'note', t('このブラウザでは Bluetooth 接続を利用できません。PC・Android は Chrome / Edge、iOS は Bluefy で開いてください。', 'Bluetooth is unavailable here. Open this page in Chrome / Edge on desktop or Android, or Bluefy on iOS.'), dialog);
      function field(label, name, id) { var l = el('label', '', label, dialog); l.htmlFor = id; var f = el(name, '', '', dialog); f.id = id; return f; }
      var kind = field(t('種類', 'Kind'), 'select', 'orphe-sk-kind');
      [['bug', t('不具合', 'Bug')], ['request', t('要望', 'Request')], ['question', t('質問・その他', 'Question / other')]].forEach(function (pair) { var option = el('option', '', pair[1], kind); option.value = pair[0]; });
      if (['bug', 'request', 'question'].indexOf(options.kind) >= 0) kind.value = options.kind;
      var message = field(t('内容', 'Message'), 'textarea', 'orphe-sk-message'); message.rows = 3; message.maxLength = 6000;
      var context = field(t('報告に添える情報（編集・削除できます）', 'Sent with your report (editable)'), 'textarea', 'orphe-sk-context'); context.rows = 5; context.maxLength = 12000; context.value = diagnostics();
      var actions = el('div', 'actions', '', dialog);
      var github = el('a', 'primary', t('GitHub で報告する', 'Report on GitHub'), actions); github.target = '_blank'; github.rel = 'noopener noreferrer';
      var copy = el('button', '', t('コピーする', 'Copy'), actions); copy.type = 'button';
      var status = el('p', 'note', '', dialog); status.setAttribute('role', 'status');
      var privacy = el('a', 'privacy', t('計測とプライバシー', 'Measurement & privacy'), dialog);
      privacy.href = new URL('../../privacy/index.html', tag.src).href;
      function report() { return '[' + kind.value + '] ' + page + '\n\n' + message.value + '\n\n' + context.value; }
      function update() {
        var result = issueURL(site, '[' + kind.value + '] ' + page, report()); github.href = result.url;
        status.textContent = result.truncated ? t('GitHub に渡す文は短くなります。全文は「コピーする」で保存できます。', 'The GitHub prefill is shortened. Copy keeps the full report.') : t('GitHub で内容を確認してから投稿します。', 'Review and submit on GitHub.');
      }
      [kind, message, context].forEach(function (f) { on(f, 'input', update); }); update();
      on(github, 'click', function () { update(); send('feedback', 'github'); });
      function copied(ok) { status.textContent = ok ? t('全文をコピーしました。', 'Full report copied.') : t('コピーできませんでした。下の全文を選択してコピーしてください。', 'Copy was unavailable. Select and copy the full report below.'); }
      function fallbackCopy(text) {
        var area = dialog.querySelector('#orphe-sk-copy');
        if (!area) { var label = el('label', '', t('コピー用の全文', 'Full report to copy'), dialog); label.htmlFor = 'orphe-sk-copy'; area = el('textarea', '', '', dialog); area.id = 'orphe-sk-copy'; area.rows = 5; }
        area.value = text; area.focus(); area.select();
        var ok = false; try { ok = d.execCommand('copy'); } catch (_) {} copied(ok);
      }
      on(copy, 'click', function () {
        send('feedback', 'copy'); var text = report();
        if (w.navigator.clipboard && w.navigator.clipboard.writeText) w.navigator.clipboard.writeText(text).then(safe(function () { copied(true); }), safe(function () { fallbackCopy(text); }));
        else fallbackCopy(text);
      });
      if (CONFIG.feedbackFormUrl && /^https:\/\//.test(CONFIG.feedbackFormUrl)) {
        var form = el('a', '', t('フォームで送る', 'Open report form'), actions); form.target = '_blank'; form.rel = 'noopener noreferrer'; form.href = CONFIG.feedbackFormUrl;
        on(form, 'click', function () { form.href = CONFIG.feedbackFormUrl.replace(/\{report\}/g, encodeURIComponent(report())); send('feedback', 'form'); });
      }
      if (CONFIG.feedbackEndpoint && /^https:\/\//.test(CONFIG.feedbackEndpoint)) {
        var submit = el('button', '', t('送信する', 'Send report'), actions); submit.type = 'button';
        on(submit, 'click', function () {
          submit.disabled = true; status.textContent = t('送信しています…', 'Sending…'); send('feedback', 'form');
          w.fetch(CONFIG.feedbackEndpoint, { method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', headers: { 'Content-Type': 'text/plain;charset=UTF-8' }, body: JSON.stringify({ kind: kind.value, report: report() }) }).then(function (r) { if (!r.ok) throw new Error('send'); return r.json(); }).then(safe(function (r) {
            if (!r || r.ok !== true) { status.textContent = t('送信を確認できません。「コピーする」を使ってください。', 'Delivery is unconfirmed. Please use Copy.'); }
            else status.textContent = t('送信しました。', 'Report sent.'); submit.disabled = false;
          }), safe(function () { status.textContent = t('送信を確認できません。「コピーする」を使ってください。', 'Delivery is unconfirmed. Please use Copy.'); submit.disabled = false; }));
        });
      }
      ui.overlay.hidden = false; ui.button.setAttribute('aria-expanded', 'true');
      restore = [];
      Array.prototype.forEach.call(d.body.children, function (child) { if (child !== ui.root) { restore.push([child, child.inert]); child.inert = true; } });
      close.focus();
    }
    function closeDialog() {
      if (!ui || ui.overlay.hidden) return;
      ui.overlay.hidden = true; ui.button.setAttribute('aria-expanded', 'false');
      restore.forEach(function (pair) { pair[0].inert = pair[1]; }); restore = [];
      if (previousFocus && previousFocus.focus && previousFocus.isConnected) previousFocus.focus();
    }
  }
  function styles() {
    return '#orphe-sk-root{position:fixed;top:0;left:0;width:0;height:0;overflow:visible;z-index:2147483647;pointer-events:none;--bg:#04060f;--bg-2:#0a0f1f;--ink:#f4f7ff;--soft:#c9d4ea;--mute:#9fb0d0;--line:rgba(255,255,255,.14);--line-2:rgba(255,255,255,.3);--panel:rgba(255,255,255,.04);--cyan:#22e3ff;--lime:#b6ff3c;--pink:#ff6b8f;--grad:linear-gradient(90deg,var(--cyan),var(--lime));--display:"Bebas Neue","Arial Narrow",Impact,sans-serif;--body:"Noto Sans JP","Hiragino Sans","Hiragino Kaku Gothic ProN","Yu Gothic UI",Meiryo,system-ui,sans-serif;--mono:"JetBrains Mono",ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;color:var(--ink);font:400 15px/1.65 var(--body);text-align:left;color-scheme:dark}' +
      '#orphe-sk-root *{box-sizing:border-box}#orphe-sk-root [hidden]{display:none!important}#orphe-sk-root button,#orphe-sk-root a,#orphe-sk-root select,#orphe-sk-root textarea{font:inherit;color:var(--ink);letter-spacing:normal;text-transform:none}' +
      '#orphe-sk-root button,#orphe-sk-root a{display:inline-flex;justify-content:center;align-items:center;min-height:44px;padding:9px 16px;border:1px solid var(--line-2);border-radius:8px;background:var(--bg-2);cursor:pointer;text-decoration:none;line-height:1.5;margin:0;box-shadow:none;width:auto;height:auto;flex:none}' +
      '#orphe-sk-root :focus-visible{outline:3px solid var(--cyan)!important;outline-offset:3px}#orphe-sk-root button:hover,#orphe-sk-root a:hover{border-color:var(--cyan)}' +
      '#orphe-sk-root .orphe-sk-float{pointer-events:auto;position:fixed;z-index:2147483001;max-width:calc(100vw - 32px);font-size:13px;font-weight:700;border-radius:999px;transform:scale(var(--orphe-sk-scale,1));box-shadow:0 2px 16px #0008}' +
      '#orphe-sk-root [data-corner^="bottom"]{bottom:max(calc(16px * var(--orphe-sk-scale,1)),env(safe-area-inset-bottom));transform-origin:bottom right}#orphe-sk-root [data-corner^="top"]{top:max(calc(16px * var(--orphe-sk-scale,1)),env(safe-area-inset-top));transform-origin:top right}#orphe-sk-root [data-corner$="right"]{right:max(calc(16px * var(--orphe-sk-scale,1)),env(safe-area-inset-right))}#orphe-sk-root [data-corner$="left"]{left:max(calc(16px * var(--orphe-sk-scale,1)),env(safe-area-inset-left));transform-origin:bottom left}' +
      '#orphe-sk-root [data-corner="top-left"]{transform-origin:top left}#orphe-sk-root .orphe-sk-overlay{pointer-events:auto;position:fixed;top:0;left:0;width:var(--orphe-sk-width,100vw);height:var(--orphe-sk-height,100vh);transform:scale(var(--orphe-sk-scale,1));transform-origin:top left;z-index:2147483647;display:flex;align-items:center;justify-content:center;padding:16px;background:#04060fdd;isolation:isolate}' +
      '#orphe-sk-root .orphe-sk-dialog{display:block;position:relative;width:100%;max-width:640px;max-height:calc(var(--orphe-sk-height,100vh) - 32px);overflow:auto;overscroll-behavior:contain;padding:24px;background:var(--bg-2);border:1px solid var(--line-2);border-radius:16px;box-shadow:0 20px 100px #0008}' +
      '#orphe-sk-root .orphe-sk-head{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:12px}#orphe-sk-root h2{font:700 24px/1.4 var(--body);color:var(--ink);margin:0;padding:0;border:0}#orphe-sk-root .orphe-sk-head button{min-width:44px;width:44px;flex:0 0 44px;font-size:24px;padding:0}' +
      '#orphe-sk-root p{margin:12px 0}#orphe-sk-root .orphe-sk-note{color:var(--soft);font-size:13px;line-height:1.7}#orphe-sk-root label{display:block;font-weight:700;margin:16px 0 6px;color:var(--ink)}' +
      '#orphe-sk-root select,#orphe-sk-root textarea{display:block;width:100%;min-height:44px;border:1px solid var(--line-2);border-radius:6px;padding:10px;background:var(--bg);resize:vertical;font-size:16px;line-height:1.5;margin:0}#orphe-sk-root #orphe-sk-context{font:12px/1.7 var(--mono)}' +
      '#orphe-sk-root .orphe-sk-actions{display:flex;flex-wrap:wrap;gap:10px;margin-top:20px}#orphe-sk-root .orphe-sk-primary{background:var(--grad);color:var(--bg);font-weight:800;border-color:transparent}#orphe-sk-root .orphe-sk-privacy{background:transparent;border:0;color:var(--mute);padding:4px 0}' +
      '#orphe-sk-root[data-compact="true"] .orphe-sk-overlay{padding:8px}#orphe-sk-root[data-compact="true"] .orphe-sk-dialog{padding:16px;max-height:calc(var(--orphe-sk-height,100vh) - 16px)}#orphe-sk-root[data-compact="true"] h2{font-size:20px}#orphe-sk-root[data-compact="true"] .orphe-sk-actions>*{width:100%}@media(prefers-reduced-motion:reduce){#orphe-sk-root *{scroll-behavior:auto!important;animation:none!important;transition:none!important}}';
  }
})();
