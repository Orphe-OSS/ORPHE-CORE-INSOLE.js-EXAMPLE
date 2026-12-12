import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
const kit = readFileSync(new URL('../../assets/js/site-kit.js', import.meta.url), 'utf8');
test('preview configure is compatible with the old kit; local results work with zero analytics', () => {
  const calls = [], storage = new Map();
  const tag = { getAttribute: name => name === 'data-page' ? 'GAME-TEST' : null };
  const document = { currentScript: tag, querySelector: () => null, scripts: [], body: null, readyState: 'loading', documentElement: { lang: 'ja', getAttribute: () => null }, addEventListener() {} };
  const w = { document, URL, Promise, Date, navigator: { userAgent: 'synthetic' }, location: { href: 'http://localhost:8766/GAME-TEST/' },
    localStorage: { getItem: k => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, v) },
    console: { info() {} }, fetch: (...args) => { calls.push(args); return Promise.resolve({ ok: true }); }, addEventListener() {},
    OrpheSite: { q: [['configure', { enabled: true, analytics: false, feedback: { repo: 'Orphe-OSS/ORPHE-CORE-INSOLE.js-EXAMPLE' } }]] } };
  w.window = w; w.parent = w;
  vm.runInNewContext(kit, w);
  assert.equal(w.OrpheSite.version, '1.0.0');
  assert.equal(typeof w.OrpheSite.feedback.open, 'function');
  w.OrpheSite.result({ outcome: 'finish', metrics: { score: 3 } });
  assert.equal(w.OrpheSite.history().length, 1);
  assert.equal(calls.length, 0);
});
