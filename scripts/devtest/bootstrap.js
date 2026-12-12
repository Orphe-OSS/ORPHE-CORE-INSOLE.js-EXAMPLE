// Loaded before page scripts: a busy or broken page still has a visit and worker trace.
(function () {
  'use strict';
  if (window.__devtestBoot) return;
  var start = Date.now(), config = window.__devtestConfig || {};
  var session = typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : start.toString(36) + Math.random().toString(36).slice(2);
  var frames = new Uint32Array(2002), frameCount = 0, frameMax = 0, previous = null;
  var longMs = 0, longCount = 0, longMax = 0, drift = 0, driftMax = 0, timerAt = performance.now();
  var boot = window.__devtestBoot = { start: start, session: session, errors: [], errorCount: 0, worker: null };
  boot.addError = function (msg) {
    boot.errorCount++;
    boot.errors.push({ t: Math.round((Date.now() - start) / 1000), msg: String(msg).slice(0, 300) });
    if (boot.errors.length > 50) boot.errors.shift();
  };
  window.addEventListener('error', function (e) { boot.addError(e.message || 'Resource load error'); });
  window.addEventListener('unhandledrejection', function (e) { boot.addError('unhandled: ' + (e.reason && e.reason.message || e.reason)); });
  var original = console.error;
  console.error = function () {
    boot.addError(Array.prototype.map.call(arguments, function (x) { return x && x.message || String(x); }).join(' '));
    return original.apply(console, arguments);
  };
  function frame(at) {
    if (!document.hidden && previous !== null) {
      var ms = Math.max(0, at - previous);
      frames[Math.min(2001, Math.round(ms))]++; frameCount++; frameMax = Math.max(frameMax, ms);
    }
    previous = document.hidden ? null : at;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  document.addEventListener('visibilitychange', function () { previous = null; timerAt = performance.now(); });
  var longSupported = typeof PerformanceObserver === 'function' && (PerformanceObserver.supportedEntryTypes || []).includes('longtask');
  if (longSupported) {
    var observer = new PerformanceObserver(function (list) {
      list.getEntries().forEach(function (e) { longCount++; longMs += e.duration; longMax = Math.max(longMax, e.duration); });
    });
    observer.observe({ type: 'longtask', buffered: true });
  }
  function percentile(p) {
    if (!frameCount) return null;
    var sum = 0, target = Math.ceil(frameCount * p);
    for (var i = 0; i < frames.length; i++) { sum += frames[i]; if (sum >= target) return i; }
    return null;
  }
  boot.performance = function () {
    return { frameIntervalMs: { p50: percentile(.5), p95: percentile(.95), max: frameCount ? Math.round(frameMax * 10) / 10 : null, count: frameCount, histogramCapMs: 2001 },
      longTaskMs: longSupported ? Math.round(longMs) : null, longTaskCount: longSupported ? longCount : null, longTaskMaxMs: longSupported ? Math.round(longMax) : null,
      timerDriftMs: Math.round(drift), timerDriftMaxMs: Math.round(driftMax), visibility: document.visibilityState };
  };
  var identity = { session: session, sessionStart: new Date(start).toISOString(), page: location.pathname.replace(/\/index\.html$/, '/').split('/').filter(Boolean).pop() || '(top)', url: location.pathname + location.search };
  if (config.autosave !== false) {
    try {
      boot.worker = new Worker('/__devtest/heartbeat.js');
      boot.worker.postMessage({ identity: identity, performance: boot.performance(), counters: { devices: 0, connected: 0, errors: boot.errorCount, results: 0 }, lastMainThreadAt: Date.now() });
    } catch (e) { boot.addError('Heartbeat worker unavailable: ' + e.message); }
  }
  boot.pulse = function () {
    if (!boot.worker) return;
    var d = window.__devtest, counters = { devices: 0, connected: 0, errors: boot.errorCount, results: 0 };
    if (d) {
      counters.devices = d.devices.length;
      counters.connected = d.devices.filter(function (r) { return r.connects > 0 || r.samples > 0; }).length;
      counters.errors += d.devices.reduce(function (n, r) { return n + r.errors.length; }, 0);
      counters.results = d.playResults().length;
    }
    boot.worker.postMessage({ counters: counters, performance: boot.performance(), lastMainThreadAt: Date.now() });
  };
  setInterval(function () {
    var at = performance.now(); drift = Math.max(0, at - timerAt - 2000); timerAt = at;
    if (!document.hidden) driftMax = Math.max(driftMax, drift);
    boot.pulse();
  }, 2000);
  boot.pulse();
  window.addEventListener('pagehide', function () { if (boot.worker) boot.worker.postMessage({ stop: true }); });
  window.addEventListener('pageshow', function (e) { if (e.persisted && boot.worker) { boot.worker.postMessage({ resume: true }); boot.pulse(); } });
})();
