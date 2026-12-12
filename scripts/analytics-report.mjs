#!/usr/bin/env node
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
const { aggregate } = createRequire(import.meta.url)('../assets/js/site-kit.js');
export { aggregate };
export function rowsFromResponses(responses) {
  const seen = new Set(), rows = [];
  for (const response of responses) {
    if (!Array.isArray(response.hits)) throw new Error('Invalid GoatCounter hits response');
    for (const hit of response.hits) {
      if (seen.has(hit.path_id)) continue;
      if (!Number.isSafeInteger(hit.path_id) || typeof hit.path !== 'string' || !Number.isFinite(hit.count)) throw new Error('Invalid GoatCounter hit');
      seen.add(hit.path_id); rows.push({ path: hit.path, count: hit.count });
    }
  }
  return rows;
}
export async function fetchHits({ token, start, end, fetcher = fetch, pause = ms => new Promise(r => setTimeout(r, ms)) }) {
  if (!token) throw new Error('Set GOATCOUNTER_TOKEN in the environment (read-only API permission).');
  const responses = [], excluded = new Set();
  for (let page = 0; page < 100; page++) {
    const url = new URL('https://kikyu.goatcounter.com/api/v0/stats/hits');
    url.searchParams.set('start', start); url.searchParams.set('end', end); url.searchParams.set('limit', '100');
    // The API uses excluded path IDs, not an offset/page number.
    if (excluded.size) url.searchParams.set('exclude_paths', [...excluded].join(','));
    let response;
    for (let retry = 0; retry < 3; retry++) {
      response = await fetcher(url, { headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(20000) });
      if (response.status !== 429) break;
      await pause(Math.min(60000, Math.max(1000, Number(response.headers.get('X-Rate-Limit-Reset') || 1) * 1000)));
    }
    if (!response.ok) throw new Error(`GoatCounter HTTP ${response.status}`);
    const data = await response.json(); rowsFromResponses([data]); responses.push(data);
    const before = excluded.size; data.hits.forEach(hit => excluded.add(hit.path_id));
    if (!data.more) return rowsFromResponses(responses);
    if (excluded.size === before) throw new Error('GoatCounter pagination made no progress');
    await pause(300);
  }
  throw new Error('Too many paths; narrow the date range.');
}
export function formatReport(summary) {
  const lines = ['PAGE\tVIEWS\tSTART\tPLAY\tBUILD\tBLE OK/ATTEMPT\tSUCCESS\tFEEDBACK OPENS\tERRORS'];
  for (const p of summary.pages) lines.push([p.page, p.views, p.doors.start, p.doors.play, p.doors.build, `${p.ok}/${p.attempts}`, p.connectionRate === null ? '—' : `${(p.connectionRate * 100).toFixed(1)}%`, p.feedback, p.errors].join('\t'));
  lines.push('', 'GAME\tPLAYS\tFINISH\tWIN\tLOSE\tQUIT\tTIMEOUT');
  for (const g of summary.games) lines.push([g.game, g.plays, ...['finish', 'win', 'lose', 'quit', 'timeout'].map(k => g.outcomes[k])].join('\t'));
  lines.push('', 'GAME\tMETRIC\tBUCKET\tCOUNT');
  for (const g of summary.games) for (const [metric, bins] of Object.entries(g.histograms)) for (const [bin, n] of Object.entries(bins)) lines.push([g.game, metric, bin, n].join('\t'));
  return lines.join('\n');
}
function dateHour(value, fallback) {
  const date = value ? new Date(value) : fallback;
  if (!Number.isFinite(date.getTime())) throw new Error('Use an ISO date/time for --start and --end.');
  date.setUTCMinutes(0, 0, 0); return date.toISOString();
}
async function main() {
  const args = process.argv.slice(2), options = {};
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--json') options.json = true;
    else if (['--start', '--end', '--fixture'].includes(args[i]) && args[i + 1]) options[args[i].slice(2)] = args[++i];
    else throw new Error('Usage: node scripts/analytics-report.mjs [--start ISO] [--end ISO] [--json] [--fixture file]');
  }
  const end = dateHour(options.end, new Date()), start = dateHour(options.start, new Date(Date.parse(end) - 7 * 86400000));
  if (start >= end) throw new Error('--start must precede --end.');
  const rows = options.fixture ? rowsFromResponses(JSON.parse(readFileSync(options.fixture, 'utf8'))) : await fetchHits({ token: process.env.GOATCOUNTER_TOKEN, start, end });
  const summary = aggregate(rows);
  console.log(options.json ? JSON.stringify(summary, null, 2) : `ORPHE site kit | ${start} → ${end}\nNew kit paths only; legacy URL counts excluded. Bluetooth = device selection outcome.\n\n${formatReport(summary)}`);
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(error => { console.error(error.message); process.exitCode = 1; });
