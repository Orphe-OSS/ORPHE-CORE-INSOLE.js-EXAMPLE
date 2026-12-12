import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
const source = readFileSync(new URL('./overlay.js', import.meta.url), 'utf8');
function environment({ autosave = true, role = null, name = 'CR-3-SYNTHETIC', channels = [] } = {}) {
  class Device {
    constructor() { this.id = 0; this.profile = { kind: 'insole', streaming_mode: 4 }; this.transport = { device: name ? { name } : null }; this.firmware = name ? { releaseDate: 20000101, name: 'synthetic' } : null; this.sharedBridgeRole = role; this.connectionState = 'connected'; this.handlers = {}; }
    on(name, cb) { this.handlers[name] = cb; }
    onEvent() {}
    begin() { return Promise.resolve(); }
  }
  const calls = [], intervals = [], events = {}, start = Date.now();
  const node = () => ({ style: {}, className: '', querySelector: () => ({ textContent: '', value: '' }) });
  const context = vm.createContext({ console, setTimeout() {}, setInterval(fn, ms) { intervals.push({ fn, ms }); }, clearInterval() {}, Promise, Blob, Date, performance: { now: () => 100 },
    document: { body: null, createElement: node, scripts: [], querySelector: () => ({ dataset: { page: 'GAME-TEST' } }), addEventListener(name, cb) { events[name] = cb; } },
    location: { pathname: '/GAME-TEST/', search: '' }, localStorage: { getItem: () => null, setItem() {} }, navigator: { userAgent: 'synthetic', sendBeacon(url, body) { calls.push({ url, beacon: true, body }); return true; } },
    addEventListener(name, cb) { events[name] = cb; }, OrpheCoreInsoleJS: { OrpheCoreInsole: Device },
    OrpheSite: { history: () => [{ game: 'game-test', at: start + 1, outcome: 'finish' }, { game: 'other', at: start + 1 }, { game: 'game-test', at: start - 1000 }] },
    __devtestConfig: { autosave }, __devtestBoot: { start, session: 'synthetic-session-' + channels.length, errors: [], performance: () => ({ longTaskMs: 0 }), pulse() {} },
    fetch(url, req) { calls.push({ url, body: JSON.parse(req.body) }); return Promise.resolve({ ok: true, json: async () => ({ file: '/tmp/view-test.json' }) }); },
    BroadcastChannel: class { constructor() { channels.push(this); } postMessage(data) { channels.forEach(c => { if (c !== this && c.onmessage) c.onmessage({ data }); }); } }
  });
  context.window = context;
  vm.runInContext(source, context);
  return { context, Device, calls, intervals, events };
}
test('BLE name wins over toolkit kind; FW and performance are recorded', async () => {
  const { context, Device, calls } = environment();
  await new Device().begin('SENSOR_VALUES');
  const row = context.__devtest.snapshot();
  assert.equal(row.devices[0].kind, 'core');
  assert.equal(row.devices[0].model, 'CORE 3.0');
  assert.equal(row.devices[0].fw, '2000.01.01');
  assert.equal(row.tester, '');
  assert.equal(row.results.length, 1);
  assert.equal(row.performance.longTaskMs, 0);
  assert.ok(calls.some(c => c.body.reason === 'connected'));
});
test('secondary gets underlying metadata from the instrumented primary', async () => {
  const channels = [];
  const first = environment({ role: 'primary', channels });
  await new first.Device().begin();
  const second = environment({ role: 'secondary', name: null, channels });
  await new second.Device().begin();
  const d = second.context.__devtest.snapshot().devices[0];
  assert.equal(d.name, 'CR-3-SYNTHETIC');
  assert.equal(d.fw, '2000.01.01');
  assert.equal(d.kind, 'core');
  assert.equal(d.metadataSource, 'devtest-primary');
});
test('unobserved secondary stays unknown, not INSOLE', async () => {
  const { context, Device } = environment({ role: 'secondary', name: null });
  await new Device().begin();
  const d = context.__devtest.snapshot().devices[0];
  assert.equal(d.kind, '?');
  assert.equal(d.fw, null);
  assert.equal(d.metadataSource, 'unavailable');
});
test('autosave defaults to 20s; pagehide uses beacon; off keeps manual save', async () => {
  const on = environment();
  await new on.Device().begin();
  assert.ok(on.intervals.some(i => i.ms === 20000));
  on.events.pagehide();
  assert.ok(on.calls.some(c => c.beacon));
  const off = environment({ autosave: false });
  await new off.Device().begin();
  off.events.pagehide();
  assert.equal(off.calls.length, 0);
  await off.context.__devtest.save();
  assert.equal(off.calls[0].body.autosave, false);
});
test('empty visits do not autosave a snapshot; page errors do', () => {
  const { context, calls } = environment();
  context.OrpheSite.history = () => [];
  assert.equal(context.__devtest.autosave('interval'), false);
  context.__devtest.errors.push({ msg: 'synthetic' });
  assert.equal(context.__devtest.autosave('interval'), true);
  assert.equal(calls.length, 1);
});

test('results survive site history eviction without being duplicated', () => {
  const { context } = environment();
  assert.equal(context.__devtest.playResults().length, 1);
  assert.equal(context.__devtest.playResults().length, 1);
  context.OrpheSite.history = () => [];
  assert.equal(context.__devtest.playResults().length, 1);
  context.OrpheSite.history = () => { throw new Error('synthetic history error'); };
  assert.equal(context.__devtest.playResults().length, 1);
});

test('late pagehide quit results trigger a newer beacon and preserve result return value', () => {
  const { context, calls, events } = environment();
  const history = [];
  context.OrpheSite.history = () => history;
  context.OrpheSite.result = value => { history.push({game:'game-test',at:Date.now(),...value}); return 'unchanged'; };
  events.DOMContentLoaded();
  events.pagehide();
  assert.equal(context.OrpheSite.result({outcome:'quit'}), 'unchanged');
  assert.equal(context.__devtest.playResults().length, 1);
  assert.ok(calls.some(call => call.beacon));
});
