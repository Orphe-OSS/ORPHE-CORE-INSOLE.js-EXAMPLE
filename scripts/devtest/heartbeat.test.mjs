import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
const worker = readFileSync(new URL('./heartbeat.js', import.meta.url), 'utf8');
test('worker records stale main-thread age independently and stops on pagehide', () => {
  let now = 1000, tick, cleared = 0;
  const rows = [];
  const context = vm.createContext({ Date: { now: () => now }, setInterval(fn) { tick = fn; return 1; }, clearInterval() { cleared++; },
    fetch(url, req) { rows.push(JSON.parse(req.body)); return Promise.resolve(); } });
  context.self = context;
  vm.runInContext(worker, context);
  context.onmessage({ data: { identity: { session: 'synthetic-view', page: 'TEST', url: '/TEST/' } } });
  assert.equal(rows[0].performance.frameIntervalMs.p50, null);
  context.onmessage({ data: { lastMainThreadAt: now, counters: { errors: 1 }, performance: { longTaskMs: 0 } } });
  now += 30000; tick();
  assert.equal(rows.at(-1).staleMs, 30000);
  assert.equal(rows.at(-1).counters.errors, 1);
  assert.equal(rows.at(-1).session, 'synthetic-view');
  context.onmessage({ data: { stop: true } });
  assert.equal(cleared, 1);
  assert.equal(rows.at(-1).sequence, 3);
});
