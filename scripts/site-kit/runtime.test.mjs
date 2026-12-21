import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { sdkSource as code } from './sdk-source.mjs';
function browser({ host = 'localhost', stored = {}, disabled = false, bluetooth, gpc = false, queue, page = 'GAME-PINGPONG', attrs = {}, enabled = true } = {}) {
  const calls = [], listeners = {}, storage = new Map(Object.entries(stored));
  const tag = { src: `https://${host}/dist/browser/orphe-core-insole-site.min.js`, getAttribute: key => ({ 'data-page': page, ...attrs })[key] || null };
  const doc = { currentScript: tag, querySelector: () => null, removeEventListener() {}, scripts: [], body: null, readyState: 'loading', documentElement: { lang: 'ja', getAttribute: () => null }, addEventListener: (event, fn) => { listeners['doc:' + event] = fn; } };
  const w = { location: { href: `https://${host}/ORPHE-CORE-INSOLE.js-EXAMPLE/GAME-PINGPONG/index.html?sitekit-debug=1&email=private#secret` }, document: doc, URL, Promise, navigator: { bluetooth, globalPrivacyControl: gpc, userAgent: 'test' },
    localStorage: { getItem: key => { if (disabled) throw Error('disabled'); return storage.get(key) ?? null; }, setItem: (key, value) => { if (disabled) throw Error('full'); storage.set(key, value); }, removeItem: key => storage.delete(key) },
    console: { info() {} }, removeEventListener() {}, fetch: (...args) => { calls.push(args); return Promise.resolve({ ok: true }); }, addEventListener: (event, fn) => { listeners[event] = fn; }, OrpheSite: { q: [...(enabled && host !== 'orphe-oss.github.io' ? [['configure', { enabled: true, analytics: false }]] : []), ...(queue || [])] } };
  w.window = w; w.parent = w;
  vm.createContext(w); vm.runInContext(code, w);
  return { w, api: w.OrpheSite, calls, storage, listeners, again: () => vm.runInContext(code, w) };
}
test('localhost is entirely silent, debug records expected paths, no second initialization', () => {
  const b = browser(); b.api.result({ outcome: 'finish', metrics: { score: 12 } }); b.api.track('tutorial-step', { email: 'never-transmitted' });
  assert.equal(b.calls.length, 0); assert.deepEqual(Array.from(b.api.debug.hits, h => h.path), ['/examples/game-pingpong', 'result/game-pingpong/finish', 'result/game-pingpong/score/10-lt-20', 'ev/game-pingpong/tutorial-step']);
  const previous = b.api; b.again(); assert.equal(b.w.OrpheSite, previous); assert.equal(b.api.debug.hits.length, 4);
  assert.ok(!JSON.stringify(b.api.debug.hits).includes('private'));
});
test('only the official host sends; transport strips sensitive URL and omits credentials', () => {
  const b = browser({ host: 'orphe-oss.github.io' }); assert.equal(b.calls.length, 1);
  for (const [url, opts] of b.calls) { const u = new URL(url); assert.equal(u.origin, 'https://kikyu.goatcounter.com'); assert.equal(u.searchParams.get('ns'), 'true'); assert.equal(opts.credentials, 'omit'); assert.equal(opts.referrerPolicy, 'no-referrer'); assert.ok(!url.includes('private')); }
  assert.equal(browser({ host: 'orphe-oss.github.io.attacker.test' }).calls.length, 0);
});
test('stored opt-out and GPC stop the very first request; results still save locally', () => {
  for (const options of [{ stored: { 'orphe.site.optout': 'true' } }, { gpc: true }]) {
    const b = browser({ host: 'orphe-oss.github.io', ...options }); assert.equal(b.calls.length, 0); assert.equal(b.api.optOut(), true);
    b.api.result({ metrics: { score: 42 } }); assert.equal(b.api.history().length, 1); assert.equal(b.calls.length, 0);
  }
  const b = browser({ host: 'orphe-oss.github.io', gpc: true }); assert.equal(b.api.optOut(false), true);
});
test('quota/disabled/malformed storage cannot break public methods', () => {
  for (const options of [{ disabled: true }, { stored: { 'orphe.site.results.v1': '{bad' } }]) {
    const b = browser(options); assert.doesNotThrow(() => b.api.result({ metrics: { score: 5 } })); assert.equal(b.api.history().length, 1);
    b.api.optOut(true); assert.equal(b.api.optOut(), true); assert.doesNotThrow(() => b.api.feedback.open({ kind: 'bug' }));
    assert.doesNotThrow(() => b.api.track({ get bad() { throw Error('bad'); } }));
    assert.doesNotThrow(() => b.api.result({ get metrics() { throw Error('bad'); } }));
  }
});
test('standalone never intercepts Bluetooth or counts its promises', async () => {
  const promise = Promise.resolve({name:'private'}), original = () => promise;
  const b = browser({ bluetooth: { requestDevice: original } });
  assert.equal(b.w.navigator.bluetooth.requestDevice, original);
  assert.equal(b.w.navigator.bluetooth.requestDevice(), promise);
  await promise;
  assert.ok(!b.api.debug.hits.some(h => h.path.startsWith('ble/')));
});
test('custom hosts are inert by default, including storage and UI', () => {
  const b = browser({ enabled: false });
  assert.equal(b.api.version, '0.6.0'); assert.equal(b.api.enabled, false);
  b.api.result({metrics:{score:3}}); assert.equal(b.api.history().length, 0);
  assert.equal(b.storage.size, 0); assert.equal(b.calls.length, 0);
  assert.equal(Object.keys(b.listeners).length, 0);
});
test('unknown events and game IDs aggregate to fixed vocabulary but keep local results', () => {
  // 'export-csv' and 'reactionMs' are names this site uses: the SDK lists them, so they are counted by name.
  const b = browser(); b.api.track('export-csv'); b.api.track('made-up-event'); b.api.result({game:'sprint',metrics:{score:3,reactionMs:100,madeUpKey:7}});
  assert.ok(b.api.debug.hits.some(h => h.path === 'ev/game-pingpong/export-csv'));
  assert.ok(b.api.debug.hits.some(h => h.path === 'ev/game-pingpong/custom'));
  assert.ok(b.api.debug.hits.some(h => h.path === 'result/other/finish'));
  assert.ok(b.api.debug.hits.some(h => /^result\/other\/reactionms\//.test(h.path)));
  assert.ok(!b.api.debug.hits.some(h => /madeupkey/.test(h.path)));
  assert.equal(b.api.history('sprint')[0].metrics.reactionMs, 100);
  assert.equal(b.api.history('sprint')[0].metrics.madeUpKey, 7);
});
test('write APIs return void; callers read records through history, and explicit tag language is honored', () => {
  const b = browser({ attrs: { 'data-lang': 'en' } });
  assert.equal(b.api.lang, 'en');
  assert.equal(b.api.track('start'), undefined);
  assert.equal(b.api.result({metrics:{score:7}}), undefined);
  assert.equal(b.api.push('result', {metrics:{score:8}}), undefined);
  assert.equal(b.api.history().length, 2);
  assert.equal(b.api.history()[0].metrics.score, 8);
});
test('persisted results are read newest first even if their old array is unsorted', () => {
  const rows = [1, 3, 2].map(at => ({game:'game-pingpong',outcome:'finish',at,metrics:{score:at}}));
  const b = browser({ stored: { 'orphe.site.results.v1': JSON.stringify(rows) } });
  assert.deepEqual(Array.from(b.api.history(), r => r.at), [3, 2, 1]);
});
test('legacy skipgc and queued opt-out block the first view; explicit opt-in clears skipgc', () => {
  for (const options of [{stored:{skipgc:'t'}}, {queue:[['optOut',true]]}]) {
    const b = browser({host:'orphe-oss.github.io',...options});
    assert.equal(b.calls.length, 0); assert.equal(b.api.debug.hits[0].optedOut, true);
    assert.equal(b.api.optOut(false), false); assert.equal(b.storage.has('skipgc'), false);
  }
});
test('readonly or unusual Bluetooth implementations give up without affecting the page', () => {
  const original = () => null, bluetooth = Object.freeze({ requestDevice: original });
  assert.doesNotThrow(() => browser({ bluetooth })); assert.equal(bluetooth.requestDevice, original);
  const error = Error('sync'), b = browser({ bluetooth: { requestDevice() { throw error; } } });
  assert.throws(() => b.w.navigator.bluetooth.requestDevice(), e => e === error);
});
test('queue drains, history caps and opt-out updates across tabs', () => {
  const b = browser({ queue: [['track', 'ready'], ['result', { game: 'A', metrics: { score: 1 } }]] });
  assert.equal(b.api.history('a').length, 1); for (let i = 0; i < 70; i++) b.api.result({ game: 'A', metrics: { score: i } });
  assert.equal(b.api.history('A').length, 50); assert.equal(b.api.history('A')[0].metrics.score, 69);
  assert.ok(b.api.debug.hits.length <= 60); b.storage.set('orphe.site.optout', 'true'); b.listeners.storage({ key: 'orphe.site.optout' }); assert.equal(b.api.optOut(), true);
});
test('error details stay local; stats count outcomes separately from metrics; clear empties both', () => {
  const b = browser(); b.listeners.error({ message: 'private error', filename: 'file.js?secret', lineno: 5 });
  b.api.result({ outcome: 'win', metrics: { score: 12, durationS: 30 } }); const s = b.api.stats();
  assert.equal(s.games[0].plays, 1); assert.equal(s.games[0].histograms.score['10-lt-20'], 1); assert.ok(!JSON.stringify(b.api.debug.hits).includes('private error'));
  assert.equal(b.api.clearHistory(), true); assert.equal(b.api.history().length, 0); assert.equal(b.api.stats().pages.length, 0);
});

test('quota errors retain new in-memory results even when old persisted results exist', () => {
  const old = [{ game: 'old', outcome: 'finish', at: Date.now(), metrics: { score: 1 } }];
  const b = browser({ stored: { 'orphe.site.results.v1': JSON.stringify(old) } });
  b.w.localStorage.setItem = () => { throw Error('quota'); };
  b.api.result({ game: 'new', metrics: { score: 12 } });
  assert.equal(b.api.history().length, 2); assert.equal(b.api.history()[0].game, 'new');
  assert.equal(b.api.clearHistory(), false); assert.equal(b.api.history().length, 0);
});
