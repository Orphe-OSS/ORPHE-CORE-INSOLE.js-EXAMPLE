// Worker fetch continues during main-thread stalls. No BLE data or external endpoint.
'use strict';
var identity, latest = {}, sequence = 0, timer;
function beat() {
  if (!identity) return;
  var at = Date.now();
  var data = Object.assign({}, identity, latest, { sequence: ++sequence, at: at, staleMs: Math.max(0, at - (latest.lastMainThreadAt || at)) });
  fetch('/__devtest/heartbeat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data), keepalive: true }).catch(function () {});
}
self.onmessage = function (event) {
  var data = event.data;
  if (data.identity) {
    identity = data.identity;
    latest = { lastMainThreadAt: data.lastMainThreadAt || Date.now(), counters: data.counters || {}, performance: data.performance || { frameIntervalMs: { p50: null, p95: null, max: null, count: 0 }, longTaskMs: null, longTaskCount: null, longTaskMaxMs: null, timerDriftMs: null, timerDriftMaxMs: null } };
    timer = setInterval(beat, 5000); beat();
  }
  else if (data.stop) { beat(); clearInterval(timer); }
  else if (data.resume) { clearInterval(timer); timer = setInterval(beat, 5000); }
  else latest = data;
};
