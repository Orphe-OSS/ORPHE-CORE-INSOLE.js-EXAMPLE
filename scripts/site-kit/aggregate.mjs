// Pure report aggregation; the browser implementation lives in the SDK.
const OUTCOMES = ['finish', 'win', 'lose', 'quit', 'timeout'];
function finite(n) { return typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= 1e12; }
function slug(n) { return typeof n === 'string' && /^[a-z0-9][a-z0-9-]{0,63}$/i.test(n) && !/^(constructor|prototype|__proto__)$/i.test(n); }
export function aggregate(rows) {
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
