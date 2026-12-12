import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { aggregate, fetchHits, formatReport, rowsFromResponses } from '../analytics-report.mjs';
const fixture = JSON.parse(readFileSync(new URL('./fixtures/hits.json', import.meta.url)));
test('aggregation computes rates, outcomes and distributions without double counting', () => {
  const rows = rowsFromResponses(fixture), s = aggregate(rows), page = s.pages.find(p => p.page === 'game-pingpong');
  assert.equal(rows.length, 15); assert.equal(page.connectionRate, .6); assert.equal(page.feedback, 2); assert.equal(page.errors, 1);
  assert.equal(s.games[0].plays, 6); assert.equal(s.games[0].outcomes.lose, 2); assert.deepEqual(s.games[0].histograms.score, { '10-lt-20': 5, '20-lt-50': 1 });
  assert.equal(s.pages.find(p => p.page === 'gallery').views, 40); assert.equal(s.pages.find(p => p.page === 'sdk-start').connectionRate, null);
  assert.match(formatReport(s), /60.0%/); assert.match(formatReport(s), /game-pingpong\t6\t0\t4\t2/);
});
test('API pagination uses excluded IDs, read-only auth, bounded retries; never contacts real API', async () => {
  const calls = [], pauses = []; let index = 0;
  const rows = await fetchHits({ token: 'fixture-token', start: '2026-01-01T00:00:00Z', end: '2026-01-02T00:00:00Z', pause: async n => pauses.push(n), fetcher: async (url, opts) => {
    calls.push([url, opts]); return { ok: true, status: 200, json: async () => fixture[index++] };
  } });
  assert.equal(rows.length, 15); assert.equal(calls.length, 2); assert.equal(calls[1][0].searchParams.get('exclude_paths'), '1,2,3,4,5,6,7,8'); assert.equal(calls[0][1].headers.Authorization, 'Bearer fixture-token'); assert.deepEqual(pauses, [300]);
});
test('API errors do not leak token or response bodies', async () => {
  await assert.rejects(fetchHits({ token: '' }), /GOATCOUNTER_TOKEN/);
  await assert.rejects(fetchHits({ token: 'secret', start: 'x', end: 'y', fetcher: async () => ({ ok: false, status: 403 }) }), { message: 'GoatCounter HTTP 403' });
  await assert.rejects(fetchHits({ token: 'secret', start: 'x', end: 'y', pause: async () => {}, fetcher: async () => ({ ok: true, status: 200, json: async () => ({ hits: [], more: true }) }) }), /no progress/);
});
