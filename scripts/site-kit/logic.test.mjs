import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { normalize } from '../apply-site-kit.mjs';
const { bucket, path, limiter, language, safeProps, validateResult, capHistory, issueURL } = createRequire(import.meta.url)('../../assets/js/site-kit.js');
test('buckets have stable half-open edges including fractional/negative/large values', () => {
  assert.equal(bucket(12), '10-lt-20'); assert.equal(bucket(19.999), '10-lt-20'); assert.equal(bucket(20), '20-lt-50');
  assert.equal(bucket(-1), 'lt-0'); assert.equal(bucket(.5), '0-lt-1'); assert.equal(bucket(1e9), '1000000-plus');
  assert.equal(bucket(NaN), null); assert.equal(bucket(Infinity), null); assert.equal(bucket('12'), null);
  assert.equal(bucket(10, [0, 10, 20, 50, 100]), '10-lt-20'); assert.equal(bucket(100, [0, 10, 100]), '100-plus');
  assert.equal(bucket(.1, [-1, .2, 1]), 'neg1-lt-0p2'); assert.equal(bucket(12, [20, 10]), bucket(12));
});
test('paths are lower case, strict, bounded, and never interpolate free text', () => {
  assert.equal(path('result', 'GAME-PINGPONG', 'score', '10-lt-20'), 'result/game-pingpong/score/10-lt-20');
  assert.equal(path('out', 'gallery', 'github.com'), 'out/gallery/github.com');
  assert.equal(path('ble', 'X', 'unsupported'), 'ble/x/unsupported');
  assert.equal(path('err', 'X'), 'err/x');
  for (const invalid of ['a/b', '私の名前', 'a?token=x', 'constructor', 'x'.repeat(65)]) assert.equal(path('ev', 'page', invalid), null);
  assert.equal(path('door', 'x', 'custom'), null); assert.equal(path('out', 'x', 'host/path'), null);
});
test('rate limit allows at most 60 and one identical path each second', () => {
  const accept = limiter(60); assert.equal(accept('a', 0), true); assert.equal(accept('a', 999), false); assert.equal(accept('a', 1000), true);
  for (let i = 0; i < 58; i++) assert.equal(accept(`p${i}`, 1000), true);
  assert.equal(accept('other', 10000), false);
});
test('language chooses explicit query, page setting, gallery choice, HTML, Japanese', () => {
  assert.equal(language('en', 'ja', 'ja', 'ja'), 'en'); assert.equal(language(null, 'en', 'ja', 'ja'), 'en');
  assert.equal(language(null, '', 'ja', 'en'), 'en'); assert.equal(language('', '', 'en-US', ''), 'en'); assert.equal(language('', '', 'fr', ''), 'ja');
});
test('result validation strips identity-like metrics, retains numbers and caps payload', () => {
  const r = validateResult({ game: 'GAME-PINGPONG', outcome: 'win', mode: '2p', metrics: { score: 12, durationS: 63.2, serial: 123, deviceId: 3, name: 4, bad: Infinity, text: 'secret' } }, 'x', 1);
  assert.deepEqual(r.metrics, { score: 12, durationS: 63.2 }); assert.equal(r.buckets.score, '10-lt-20'); assert.equal(r.mode, '2p');
  assert.equal(validateResult({ outcome: 'unknown' }, 'x', 1), null);
  assert.equal(validateResult({ game: 'private/path' }, 'x', 1), null);
  assert.equal(Object.keys(validateResult({ metrics: Object.fromEntries(Array.from({ length: 50 }, (_, i) => [`n${i}`, i])) }, 'x', 1).metrics).length, 12);
});
test('history validation caps per game and total, preserving recent custom buckets', () => {
  const input = Array.from({ length: 700 }, (_, i) => ({ game: `g${i % 6}`, outcome: 'finish', at: 1000 - i, metrics: { score: 3 }, buckets: { score: '0-lt-5' } }));
  const h = capHistory(input, 50, 250);
  assert.equal(h.length, 250); assert.equal(h[0].at, 1000); assert.equal(h[0].buckets.score, '0-lt-5');
  for (let i = 0; i < 6; i++) assert.ok(h.filter(r => r.game === `g${i}`).length <= 50);
  assert.deepEqual(capHistory([null, { game: 'x', at: 'bad' }], 50, 500), []);
});
test('issue URLs bound encoded length, preserve Unicode and select repo', () => {
  const short = issueURL('sdk', '質問', 'Hello'); assert.ok(short.url.includes('/ORPHE-CORE-INSOLE.js/issues/new?')); assert.equal(short.truncated, false);
  const long = issueURL('examples', '要望', '歩容と👟'.repeat(4000));
  assert.ok(long.url.length <= 2000); assert.equal(long.truncated, true); assert.match(new URL(long.url).searchParams.get('body'), /Report shortened/);
  assert.doesNotThrow(() => issueURL('examples', 'a'.repeat(99) + '👟', '\ud800'.repeat(500)));
});
test('tag normalization is idempotent and preserves existing page/newline contents', () => {
  const html = '<head>\r\n<script src="../assets/js/site-analytics.js"></script>\r\n</head>\r\n<body>hi</body>';
  const once = normalize(html, 'GAME-PINGPONG/index.html', 'GAME-PINGPONG');
  assert.equal(normalize(once, 'GAME-PINGPONG/index.html', 'GAME-PINGPONG'), once);
  assert.equal(once.split('\n').length, html.split('\n').length);
  assert.ok(once.endsWith('</head>\r\n<body>hi</body>'));
  assert.match(once, /data-page="GAME-PINGPONG" defer/);
  assert.equal((normalize(once + once, 'GAME-PINGPONG/index.html', 'GAME-PINGPONG').match(/src=.*site-kit/g) || []).length, 1);
});

test('diagnostic props only retain small numeric/boolean values with no identity keys', () => {
  assert.deepEqual(safeProps({ step: 3, ready: true, name: 12, email: 'private', text: 'free text', nested: { x: 1 }, bad: Infinity }), { step: 3, ready: true });
  assert.equal(Object.keys(safeProps(Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`n${i}`, i])))).length, 8);
});
