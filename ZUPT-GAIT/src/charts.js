// The two panels use the same time axis as the shoe. Live samples scroll past;
// a replay keeps the entire measured walk in view while the playhead moves.
import { scenePalette, withAlpha } from './theme.js';
import { ZUPT_DEFAULTS } from './zupt.js';

/** Width of the moving live chart in seconds. Replays show the complete capture. */
export const WINDOW_S = 6;
const PLOT = Object.freeze({
  capacity: 2048, // more than six seconds at the CORE's 200 Hz
  maxDpr: 2,
  left: 32, // Space for vertical tick values.
  top: 12,
  bottom: 24, // Space for the time axis.
  labelGap: 14, // End labels can land at the same height when the foot is still.
  labelGutter: 17,
  headroom: 1.08, // Keep peaks clear of the top edge.
  shrinkS: 2.5, // Allow a quiet interval before shrinking a live range.
  numberMs: 100, // An easier reading rate than the animation clock.
  keyboardS: 0.1, // Time moved by one arrow-key press.
  touchSlop: 6, // Distinguish a tap from a vertical page scroll.
  bandOpacity: 0.13, // Let the traces remain visible through the stance bands.
  font: '11px -apple-system, BlinkMacSystemFont, "Segoe UI", "Hiragino Sans", sans-serif',
});
const PANELS = Object.freeze({
  intro: ['acc', 'gyro'], a1: ['acc', 'gyro'], a2: ['acc', 'gyro'], a3: ['gyroMag', 'acc'],
  b1: ['speed', 'distance'], b2: ['speed', 'distance'], c1: ['speed', 'distance'], c2: ['speed', 'height'],
  d1: ['speed', 'height'], d2: ['speed', 'height'], d3: ['height', 'pitch'], d4: ['speed', 'distance'], d5: ['speed', 'height'],
});
const METRICS = Object.freeze({
  // Use the raw-sensor ranges of the first lesson in the series. A planted foot's small
  // tremor should look small next to the angular speeds it will reach when walking.
  acc: { unit: 'G', min: 2, decimals: 2, signed: true },
  gyro: { unit: '°/s', min: 250, decimals: 1, signed: true },
  gyroMag: { unit: '°/s', min: 5, decimals: 1 },
  speed: { unit: 'm/s', min: 0.5, decimals: 2 },
  distance: { unit: 'm', min: 1, decimals: 2 },
  height: { unit: 'cm', min: 5, decimals: 1 },
  pitch: { unit: '°', min: 10, decimals: 1, signed: true },
});
const CHANNELS = ['t', 'ax', 'ay', 'az', 'accMag', 'gx', 'gy', 'gz', 'gyroMag', 'gyroRawMag', 'speed', 'height', 'distance', 'pitch', 'stance'];

/** Keep the plotted columns contiguous so decimation and seeking can use the same code as a Walk. */
function liveHistory() {
  const data = { n: 0 };
  for (const key of CHANNELS) data[key] = new Float64Array(2 * PLOT.capacity);
  return {
    data,
    clear() { data.n = 0; },
    push(f, origin) {
      if (data.n === data.t.length) {
        for (const key of CHANNELS) data[key].copyWithin(0, PLOT.capacity);
        data.n -= PLOT.capacity;
      }
      const i = data.n++;
      data.t[i] = f.t;
      [data.ax[i], data.ay[i], data.az[i]] = f.acc;
      [data.gx[i], data.gy[i], data.gz[i]] = f.gyro;
      data.accMag[i] = f.accMag;
      data.gyroMag[i] = f.gyroMag;
      data.gyroRawMag[i] = f.gyroRawMag;
      data.speed[i] = f.speed;
      data.height[i] = 100 * f.p[2];
      data.distance[i] = Math.hypot(f.p[0] - origin[0], f.p[1] - origin[1]);
      data.pitch[i] = f.pitchDeg;
      data.stance[i] = Number(f.stance);
    },
  };
}

// Walk.distance is the sum of stride lengths. This chart measures displacement
// from the starting point, so on a return walk the line comes back towards zero.
const columns = new WeakMap();
function replayColumns(walk) {
  if (!columns.has(walk)) {
    const distance = walk.px.map((x, i) => Math.hypot(x - walk.px[0], walk.py[i] - walk.py[0]));
    const gyroRawMag = walk.gx.map((x, i) => Math.hypot(x, walk.gy[i], walk.gz[i]));
    columns.set(walk, { ...walk, distance, gyroRawMag, height: walk.pz.map(z => 100 * z) });
  }
  return columns.get(walk);
}

/** First sample at the target time, or first strictly after it (for a replay cursor). */
function bound(times, n, target, after = false) {
  let lo = 0, hi = n;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (times[mid] < target || (after && times[mid] === target)) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

function comparisonMode(id, walk, reference) {
  if (!walk) return 'single';
  if (id === 'c2') return walk.options.dedrift ? 'fixed' : 'raw';
  if (id === 'c1' && walk.options.zupt) return 'zupt';
  if (reference && ['b1', 'b2', 'c1'].includes(id)) return 'compare';
  return 'single';
}

/** Series definitions supply the same labels, units and colours to the canvas and its HTML legend. */
function seriesFor(metric, mode, t) {
  function series(channel, label, color, css, extra = {}) {
    return { channel, label, color, css, ...extra };
  }
  if (metric === 'acc' || metric === 'gyro') {
    const prefix = metric === 'acc' ? 'a' : 'g';
    return [
      ...['x', 'y', 'z'].map((axis, i) => series(prefix + axis, axis.toUpperCase(), p => p.axis[i], `--axis-${axis}`)),
      series(metric === 'gyro' ? 'gyroRawMag' : 'accMag', t('chart.mag'), p => p.ink, '--ink', { short: prefix === 'a' ? '|a|' : '|ω|', magnitude: true }),
    ];
  }
  if (mode === 'compare') return [
    series(metric, t('chart.zupt'), p => p.muted, '--muted', { reference: true }),
    series(metric, t('chart.plain'), p => p.lin, '--lin'),
  ];
  const label = mode === 'single' ? t('chart.' + metric) : t('chart.' + mode);
  return [series(metric, label, mode === 'raw' ? p => p.lin : p => p.sceneAccent, mode === 'raw' ? '--lin' : '--part',
    { short: metric === 'gyroMag' ? '|ω|' : label })];
}

function niceRange(peak, cfg) {
  // Pick a readable tick interval first (200, 400, 600… on the gyro chart).
  const divisions = cfg.signed ? 2 : 4;
  const interval = Math.max(peak * PLOT.headroom, cfg.min) / divisions;
  const decade = 10 ** Math.floor(Math.log10(interval));
  const step = [1, 1.5, 2, 2.5, 3, 4, 5, 8, 10].find(v => v * decade >= interval);
  return Number((step * decade * divisions).toPrecision(6));
}

function line(ctx, x0, y0, x1, y1, color, width = 1) {
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
}

/** Every pixel column keeps its extremes in time order, including single-sample heel impacts. */
function curve(ctx, data, s, first, xAt, yAt, palette) {
  const values = data[s.channel];
  ctx.beginPath();
  let i = first;
  while (i < data.n) {
    const x = Math.floor(xAt(data.t[i])) + 0.5;
    const start = i++;
    let min = start, max = start;
    while (i < data.n && xAt(data.t[i]) < x + 0.5) {
      if (values[i] < values[min]) min = i;
      if (values[i] > values[max]) max = i;
      i++;
    }
    if (start === first) ctx.moveTo(x, yAt(values[start]));
    else ctx.lineTo(x, yAt(values[start]));
    if (min !== max) {
      ctx.lineTo(x, yAt(values[Math.min(min, max)]));
      ctx.lineTo(x, yAt(values[Math.max(min, max)]));
    }
    if (i > start + 1) ctx.lineTo(x, yAt(values[i - 1]));
  }
  ctx.lineJoin = 'round';
  ctx.strokeStyle = s.magnitude ? withAlpha(palette.ink, 0.27) : s.color(palette);
  ctx.lineWidth = s.magnitude ? 6 : s.reference ? 1.5 : 1.8;
  ctx.stroke();
}

function stillBands(ctx, data, first, xAt, y0, y1, palette) {
  ctx.fillStyle = withAlpha(palette.sceneStance, PLOT.bandOpacity);
  let i = first;
  while (i < data.n) {
    if (!data.stance[i++]) continue;
    const left = xAt(data.t[i - 1]);
    while (i < data.n && data.stance[i]) i++;
    const right = xAt(data.t[Math.min(i, data.n - 1)]);
    ctx.fillRect(left, y0, Math.max(1, right - left), y1 - y0);
  }
}

function printNumber(value, digits) {
  if (!Number.isFinite(value)) return '–';
  const result = value.toFixed(digits);
  return Number(result) === 0 ? (0).toFixed(digits) : result;
}

/** Move crowded labels apart while keeping the stack inside both plot edges. */
function endLabels(ctx, ends, right, top, bottom, gutter, p) {
  ends.sort((a, b) => a.y - b.y);
  const gap = Math.min(PLOT.labelGap, (bottom - top) / Math.max(1, ends.length - 1));
  for (let i = 0; i < ends.length; i++) {
    ends[i].at = Math.max(ends[i].y, i ? ends[i - 1].at + gap : top);
  }
  for (let i = ends.length - 1; i >= 0; i--) {
    const e = ends[i];
    e.at = Math.min(e.at, i === ends.length - 1 ? bottom : ends[i + 1].at - gap);
    line(ctx, right, e.y, right + 7, e.at, e.color);
    ctx.fillStyle = p.ink;
    ctx.fillText(e.label, right + 10, e.at, gutter - 12);
  }
}

function createStripChart(root, seek) {
  const canvas = root.querySelector('canvas'), ctx = canvas.getContext('2d');
  // A walk and its full chart stay unchanged as the playhead advances. Redraw
  // the backing only after a new analysis, theme, language or size change.
  const image = document.createElement('canvas'), pen = image.getContext('2d');
  const legend = root.querySelector('[data-legend]'), windowLabel = root.querySelector('[data-window]');
  const rangeLabel = root.querySelector('[data-range]');
  let id, metric, t, mode, series, lastData, lastRef, lastExtra, extraLabel, lastColors, viewport;
  let range = 0, calmSince = 0, readouts = [], lastNumberAt = -Infinity, lastCount = -1, lastLiveT = -1;
  let width = 0, height = 0, dpr = 1, replaying = false, drag = null, cursor = 0;

  function open(step, name, translate) {
    id = step; metric = name; t = translate; mode = null; range = 0; lastData = null; viewport = null;
    root.dataset.chart = metric;
    const title = document.createElement('span'), unit = document.createElement('small');
    title.textContent = t('chart.' + metric);
    unit.textContent = METRICS[metric].unit;
    root.querySelector('h3').replaceChildren(title, ' ', unit);
    canvas.setAttribute('aria-label', title.textContent);
    lastLiveT = -1;
    buildLegend('single');
  }

  function buildLegend(nextMode, thirdLabel) {
    mode = nextMode;
    extraLabel = thirdLabel;
    series = seriesFor(metric, mode, t);
    if (thirdLabel) series.push({ channel: metric, label: thirdLabel, color: p => p.ink, css: '--ink', extra: true });
    root.classList.toggle('single-series', series.length === 1);
    legend.replaceChildren();
    readouts = series.map(s => {
      const item = document.createElement('span');
      item.className = 'key';
      if (series.length > 1) {
        const swatch = document.createElement('i');
        swatch.style.background = `var(${s.css})`;
        swatch.style.opacity = s.magnitude ? '0.45' : '1';
        swatch.style.height = s.magnitude ? '6px' : '3px';
        item.append(swatch, s.label);
      }
      const value = document.createElement('b');
      value.style.width = metric.startsWith('gyro') ? '3.6em' : '3.2em';
      value.textContent = '–';
      item.append(value);
      legend.append(item);
      return value;
    });
    lastNumberAt = -Infinity; lastData = null;
  }

  function seekAt(e) {
    if (!replaying || !viewport) return;
    const x = e.clientX - canvas.getBoundingClientRect().left;
    const share = (x - PLOT.left) / (viewport.right - PLOT.left);
    seek(Math.max(0, Math.min(1, share)) * viewport.span);
  }
  canvas.addEventListener('pointerdown', e => {
    if (!replaying || e.button !== 0 || !e.isPrimary) return;
    // A thumb often starts a vertical page scroll on the first chart to reach the
    // second. Wait for a tap or horizontal intent before pausing the replay.
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, pending: e.pointerType === 'touch' };
    if (!drag.pending) {
      e.preventDefault(); canvas.focus({ preventScroll: true });
      canvas.setPointerCapture(e.pointerId); seekAt(e);
    }
  });
  canvas.addEventListener('pointermove', e => {
    if (drag?.id !== e.pointerId) return;
    if (drag.pending) {
      const dx = Math.abs(e.clientX - drag.x), dy = Math.abs(e.clientY - drag.y);
      if (Math.max(dx, dy) < PLOT.touchSlop) return;
      if (dy > dx) { drag = null; return; }
      drag.pending = false;
    }
    seekAt(e);
  });
  canvas.addEventListener('pointerup', e => {
    if (drag?.id !== e.pointerId) return;
    seekAt(e); drag = null;
  });
  const cancel = e => { if (drag?.id === e.pointerId) drag = null; };
  canvas.addEventListener('lostpointercapture', cancel);
  canvas.addEventListener('pointercancel', cancel);
  canvas.addEventListener('keydown', e => {
    if (!replaying || !viewport) return;
    const jump = { Home: 0, End: viewport.span, ArrowLeft: cursor - PLOT.keyboardS, ArrowRight: cursor + PLOT.keyboardS };
    if (!Object.hasOwn(jump, e.key)) return;
    e.preventDefault(); seek(Math.max(0, Math.min(viewport.span, jump[e.key])));
  });

  function configureInput(on, span) {
    canvas.style.cursor = on ? 'crosshair' : '';
    canvas.style.touchAction = on ? 'pan-y' : '';
    canvas.tabIndex = on ? 0 : -1;
    canvas.setAttribute('role', on ? 'slider' : 'img');
    canvas.setAttribute('aria-label', on ? t('chart.seek', { name: t('chart.' + metric) }) : t('chart.' + metric));
    if (on) {
      canvas.setAttribute('aria-valuemin', '0'); canvas.setAttribute('aria-valuemax', span.toFixed(2));
    } else {
      for (const key of ['aria-valuemin', 'aria-valuemax', 'aria-valuenow', 'aria-valuetext']) canvas.removeAttribute(key);
    }
  }

  function drawBase(data, walk, colors, now) {
    const cfg = METRICS[metric];
    const span = walk?.duration || WINDOW_S, end = walk ? span : data.t[data.n - 1] || 0;
    const since = end - span, first = bound(data.t, data.n, since);
    const threshold = metric === 'gyroMag' ? (walk?.options.gyroThresholdDps ?? ZUPT_DEFAULTS.gyroThresholdDps) : undefined;
    const marker = metric === 'acc' ? 1 : threshold;
    pen.setTransform(dpr, 0, 0, dpr, 0, 0); pen.clearRect(0, 0, width, height);
    pen.font = PLOT.font;
    const gutter = Math.min(width * 0.31, PLOT.labelGutter + Math.max(...series.map(s => pen.measureText(s.short ?? s.label).width)));
    const right = width - gutter, top = PLOT.top, bottom = height - PLOT.bottom;
    if (bottom <= top || right <= PLOT.left) return;
    const previous = lastData === data;
    let peak = marker ?? 0;
    for (const s of series) {
      const values = s.columns[s.channel];
      for (let i = first; i < data.n; i++) peak = Math.max(peak, Math.abs(values[i]));
    }
    const needed = niceRange(peak, cfg);
    if (walk || needed >= range || !previous || now - calmSince >= PLOT.shrinkS * 1000) {
      range = needed; calmSince = now;
    }
    const floor = cfg.signed ? -range : 0;
    const xAt = time => PLOT.left + (right - PLOT.left) * (time - since) / span;
    const yAt = val => bottom - (val - floor) / (range - floor) * (bottom - top);
    viewport = { right, top, bottom, span };
    if (!['intro', 'a1'].includes(id)) stillBands(pen, data, first, xAt, top, bottom, colors);
    pen.textBaseline = 'middle'; pen.textAlign = 'right';
    for (let k = 0; k <= 4; k++) {
      const value = floor + (range - floor) * k / 4, y = Math.round(yAt(value)) + 0.5;
      line(pen, PLOT.left, y, right, y, value === 0 ? colors.baseline : colors.grid);
      pen.fillStyle = colors.muted; pen.fillText(String(Number(value.toFixed(2))), PLOT.left - 4, y);
    }
    pen.textBaseline = 'top'; pen.textAlign = 'center'; pen.fillStyle = colors.muted;
    const ticks = walk ? [0, span / 2, span] : [-WINDOW_S, -WINDOW_S / 2, 0];
    ticks.forEach((time, k) => {
      const x = PLOT.left + (right - PLOT.left) * k / 2;
      pen.fillText(`${Number(time.toFixed(1))} s`, x, bottom + 6);
    });
    pen.save(); pen.beginPath(); pen.rect(PLOT.left, top - 1, right - PLOT.left, bottom - top + 2); pen.clip();
    for (const s of [...series].sort((a, b) => Number(!!b.magnitude) - Number(!!a.magnitude))) {
      curve(pen, s.columns, s, first, xAt, yAt, colors);
    }
    pen.restore();
    if (marker !== undefined) {
      const y = yAt(marker), color = metric === 'acc' ? colors.acc : colors.sceneStance;
      pen.setLineDash([4, 4]); line(pen, PLOT.left, y, right, y, color); pen.setLineDash([]);
      pen.textAlign = 'left'; pen.textBaseline = 'middle';
      const text = metric === 'acc' ? t('chart.onegee') : t('chart.threshold', { v: Math.round(marker) });
      const w = pen.measureText(text).width;
      const labelY = Math.max(top + 7, y - 9);
      pen.fillStyle = colors.sceneChip; pen.fillRect(PLOT.left + 2, labelY - 7, w + 6, 14);
      pen.fillStyle = color; pen.fillText(text, PLOT.left + 5, labelY);
    }
    pen.textAlign = 'left'; pen.textBaseline = 'middle';
    if (data.n) endLabels(pen, series.map(s => ({
      label: s.short ?? s.label, color: s.color(colors), y: Math.max(top, Math.min(bottom, yAt(s.columns[s.channel][data.n - 1]))),
    })), right, top, bottom, gutter, colors);
    const label = t('chart.range', { v: (cfg.signed ? '±' : '0–') + range, unit: cfg.unit });
    if (rangeLabel.textContent !== label) rangeLabel.textContent = label;
  }

  function render(live, { walk, reference, comparison, time }) {
    const data = walk ? replayColumns(walk) : live;
    const ref = reference && walk ? replayColumns(reference) : null;
    const colors = scenePalette(canvas), now = performance.now();
    const nextMode = comparisonMode(id, walk, ref);
    // Named charts can add a third aligned Walk, for example an untilted integration
    // alongside the tilted integration and ZUPT. All three replay the same raw packets.
    const extra = walk && comparison?.walk && !['acc', 'gyro'].includes(metric) ? replayColumns(comparison.walk) : null;
    const thirdLabel = extra ? comparison.label : undefined;
    if (mode !== nextMode || extraLabel !== thirdLabel) buildLegend(nextMode, thirdLabel);
    for (const s of series) s.columns = s.extra ? extra : s.reference ? ref : data;
    const rect = canvas.getBoundingClientRect(), nextDpr = Math.min(window.devicePixelRatio || 1, PLOT.maxDpr);
    const resized = rect.width !== width || rect.height !== height || dpr !== nextDpr;
    if (resized) {
      width = rect.width; height = rect.height; dpr = nextDpr;
      canvas.width = image.width = Math.max(1, Math.round(width * dpr));
      canvas.height = image.height = Math.max(1, Math.round(height * dpr));
    }
    if (replaying !== Boolean(walk) || lastData !== data) {
      replaying = Boolean(walk); configureInput(replaying, walk?.duration ?? WINDOW_S);
      windowLabel.textContent = walk ? t('chart.replay', { s: walk.duration.toFixed(1) }) : t('chart.window', { s: WINDOW_S });
    }
    const last = data.t[data.n - 1];
    if (resized || colors !== lastColors || data !== lastData || ref !== lastRef || extra !== lastExtra ||
        (!walk && (last !== lastLiveT || data.n !== lastCount))) {
      drawBase(data, walk, colors, now);
      lastData = data; lastRef = ref; lastExtra = extra; lastColors = colors; lastCount = data.n; lastLiveT = last;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.drawImage(image, 0, 0);
    let i = data.n - 1;
    if (walk && viewport) {
      cursor = Math.max(0, Math.min(walk.duration, time));
      // Use the last sample at or before the cursor, exactly as the shoe and meters do.
      i = Math.max(0, bound(data.t, data.n, cursor, true) - 1);
      const { right, top, bottom } = viewport;
      const x = PLOT.left + (right - PLOT.left) * cursor / walk.duration;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      line(ctx, x, top, x, bottom, withAlpha(colors.ink, 0.7));
      ctx.fillStyle = colors.ink; ctx.beginPath(); ctx.moveTo(x - 3, top - 5); ctx.lineTo(x + 3, top - 5); ctx.lineTo(x, top); ctx.fill();
    }
    if (now - lastNumberAt >= PLOT.numberMs) {
      series.forEach((s, j) => {
        const value = printNumber(s.columns[s.channel][i], METRICS[metric].decimals);
        if (readouts[j].textContent !== value) readouts[j].textContent = value;
      });
      if (walk) {
        canvas.setAttribute('aria-valuenow', cursor.toFixed(2)); canvas.setAttribute('aria-valuetext', `${cursor.toFixed(1)} s`);
      }
      lastNumberAt = now;
    }
  }
  return { open, render };
}

/** Opening a lesson rebuilds both legends but preserves the rolling sensor history. */
export function createCharts(root, seek) {
  const history = liveHistory();
  const panels = Array.from(root.querySelectorAll('[data-chart]'), node => createStripChart(node, seek));
  return {
    open(id, t) { panels.forEach((panel, i) => panel.open(id, PANELS[id][i], t)); },
    push: history.push, clear: history.clear,
    render(view = {}) { for (const chart of panels) chart.render(history.data, view); },
  };
}
