// Small lesson plots share one set of axes. The horizontal axis is elapsed time, except on the
// side view where it is distance projected along each stride's own direction of travel.
import { scenePalette, withAlpha } from './theme.js';
import { clamp, DEG } from './vec.js';

const PLOT = Object.freeze({
  left: 36, // Leave room for fractional speeds on the magnified correction scale.
  right: 15,
  top: 10,
  bottom: 22, // One line for the time or distance axis.
  dprMax: 2,
  phaseS: 6, // Match the live strip charts.
  font: '10px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
});

/** Create a labelled, theme-aware lesson plot. */
export function plotCanvas(label) {
  const canvas = document.createElement('canvas');
  canvas.className = 'gait-plot';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', label);
  return canvas;
}

function surface(canvas) {
  const box = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, PLOT.dprMax);
  if (!box.width || !box.height) return null;
  const w = Math.round(box.width * dpr), h = Math.round(box.height * dpr);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  // A larger text size magnifies the whole drawing (labels, margins and lines), and the stylesheet makes the
  // canvas taller by the same factor, so the plot keeps its proportions.
  const zoom = clamp(Number(document.documentElement.style.getPropertyValue('--ts')) || 1, 1, 2);
  const width = box.width / zoom, height = box.height / zoom;
  const g = canvas.getContext('2d');
  g.setTransform(dpr * zoom, 0, 0, dpr * zoom, 0, 0);
  g.clearRect(0, 0, width, height);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.font = PLOT.font;
  return { g, width, height, colors: scenePalette(canvas) };
}

function niceTop(value) {
  if (value <= 0) return 0;
  const power = 10 ** Math.floor(Math.log10(value));
  const step = [1, 1.25, 1.5, 1.6, 2, 2.5, 3, 4, 5, 6, 8, 10].find(v => v * power >= value) ?? 10;
  return step * power;
}

function stroke(g, points, color, weight = 1.5, dash = []) {
  if (!points.length) return;
  g.beginPath();
  g.moveTo(...points[0]);
  for (let i = 1; i < points.length; i++) g.lineTo(...points[i]);
  g.lineWidth = weight; g.strokeStyle = color; g.setLineDash(dash); g.stroke(); g.setLineDash([]);
}

function axes(s, maxX, minY, maxY, xTitle, unit, top = PLOT.top, bottom = s.height - PLOT.bottom) {
  const { g, width, colors } = s;
  const left = PLOT.left, right = width - PLOT.right;
  const x = v => left + v / maxX * (right - left);
  const y = v => bottom - (v - minY) / (maxY - minY) * (bottom - top);
  const tick = v => String(Number(v.toPrecision(3)));
  g.fillStyle = colors.muted;
  g.textAlign = 'right'; g.textBaseline = 'middle';
  for (const v of new Set([minY, 0, maxY])) {
    stroke(g, [[left, y(v)], [right, y(v)]], v === 0 ? colors.baseline : colors.grid, 1);
    if (v === 0 || Math.abs(y(v) - y(0)) >= 10) g.fillText(tick(v), left - 5, y(v));
  }
  if (xTitle) {
    g.textBaseline = 'top';
    g.textAlign = 'left'; g.fillText('0', left, bottom + 6);
    g.textAlign = 'center'; g.fillText(xTitle, (left + right) / 2, bottom + 6);
    g.textAlign = 'right'; g.fillText(tick(maxX) + ' ' + unit, right, bottom + 6);
  }
  return { x, y, top, bottom, right, left };
}

function cursor(s, axes, time) {
  if (!Number.isFinite(time)) return;
  const x = clamp(axes.x(time), axes.left, axes.right);
  stroke(s.g, [[x, axes.top], [x, axes.bottom]], s.colors.guideText, 1, [2, 3]);
}

/** Draw the most recent planted and airborne intervals at their measured durations. */
export function drawPhases(canvas, trail, now) {
  const s = surface(canvas);
  if (!s || !trail?.n) return;
  const { g, colors, width, height } = s;
  const since = now - PLOT.phaseS;
  // Find runs backwards from the cursor. A new recording leaves the unsampled part blank.
  let i = trail.n - 1;
  while (i >= 0 && trail.t[i] > now) i--;
  let end = now;
  while (i >= 0 && end > since) {
    const phase = trail.stance[i];
    while (i >= 0 && trail.stance[i] === phase && trail.t[i] > since) i--;
    const start = Math.max(since, i < 0 ? trail.t[0] : trail.t[i]);
    const x = (start - since) / PLOT.phaseS * width;
    g.fillStyle = phase ? colors.sceneStance : withAlpha(colors.sceneAccent, 0.5);
    g.fillRect(x, 0, (end - start) / PLOT.phaseS * width, height);
    end = start;
  }
}

/** Euclidean separation of two estimates from the same packet, in metres. */
export function positionError(a, b, i) {
  return Math.hypot(a.px[i] - b.px[i], a.py[i] - b.py[i], a.pz[i] - b.pz[i]);
}

/** Compare measured tilt-induced drift with the constant-acceleration prediction. */
export function drawTilt(canvas, walk, plain, time, t) {
  const s = surface(canvas);
  if (!s || !walk?.n || !plain) return;
  const duration = walk.duration, deg = walk.options.tiltErrorDeg;
  const predicted = seconds => 0.5 * 9.8 * Math.sin(deg * DEG) * seconds ** 2;
  const last = walk.n - 1;
  const max = niceTop(Math.max(0.1, predicted(duration), positionError(walk, plain, last)));
  const a = axes(s, duration, 0, max, t('inst.timeAxis'), 's');
  const formula = [], measured = [];
  const skip = Math.max(1, Math.ceil(walk.n / s.width));
  for (let i = 0; i <= last; i += skip) {
    const x = a.x(walk.t[i]);
    formula.push([x, a.y(predicted(walk.t[i]))]);
    measured.push([x, a.y(positionError(walk, plain, i))]);
  }
  formula.push([a.right, a.y(predicted(duration))]);
  measured.push([a.right, a.y(positionError(walk, plain, last))]);
  // The results nearly coincide: draw a dashed contrasting centre on the computed curve.
  stroke(s.g, measured, s.colors.lin, 3.5);
  stroke(s.g, formula, s.colors.ink, 1.5, [4, 4]);
  cursor(s, a, time);
}

const forwardSpeed = (walk, stride, i) => walk.vx[i] * stride.dir[0] + walk.vy[i] * stride.dir[1];
/** Signed speed still present at foot-flat along the chosen direction of travel (m/s). */
function forwardResidual(stride, dir) {
  return stride.residual[0] * dir[0] + stride.residual[1] * dir[1];
}

/** Compare forward velocity before / after distributing the foot-flat residual across the stride. */
export function drawCorrection(canvas, raw, fixed, before, stride, time, t, showFixed) {
  const s = surface(canvas);
  if (!s) return;
  if (!stride || !before) {
    canvas.setAttribute('aria-label', t('inst.correctionPlot'));
    return;
  }
  const { i0, i1 } = stride;
  // Both trackers write a planted velocity of zero on the final sample. Restore the velocity
  // recorded just before that reset to expose the quantity the correction actually removed.
  const rawValues = [], fixedValues = [];
  let low = 0, high = 0.1;
  for (let i = i0; i <= i1; i++) {
    const v0 = i === i1 ? forwardResidual(before, stride.dir) : forwardSpeed(raw, stride, i);
    const v1 = forwardSpeed(fixed, stride, i);
    rawValues.push(v0); fixedValues.push(v1);
    low = Math.min(low, v0, v1); high = Math.max(high, v0, v1);
  }
  // Leave a little room below zero for the residual point when it falls on the axis.
  low = -niceTop(Math.max(high * 0.15, -low));
  const a = axes(s, stride.swingS, low, niceTop(high), '', 's', PLOT.top, Math.round(s.height * 0.40));
  const points = series => series.map((v, j) => [a.x(fixed.t[i0 + j] - fixed.t[i0]), a.y(v)]);
  const old = points(rawValues), corrected = points(fixedValues), g = s.g;
  g.beginPath(); g.moveTo(...old[0]);
  for (const p of old) g.lineTo(...p);
  for (let i = corrected.length - 1; i >= 0; i--) g.lineTo(...corrected[i]);
  g.closePath(); g.fillStyle = withAlpha(s.colors.lin, 0.32); g.fill();
  const selected = showFixed ? corrected : old, other = showFixed ? old : corrected;
  stroke(g, selected, showFixed ? s.colors.sceneStance : s.colors.lin, 3.2);
  stroke(g, other, showFixed ? s.colors.lin : s.colors.sceneStance, 1.3, [4, 4]);
  for (const [line, color] of [[old, s.colors.lin], [corrected, s.colors.sceneStance]]) {
    g.beginPath(); g.arc(...line.at(-1), 3, 0, 2 * Math.PI); g.fillStyle = color; g.fill();
  }
  cursor(s, a, time - fixed.t[i0]);

  // A typical residual is hundredths of a metre per second against a 3–4 m/s swing.
  // Subtract the two measured curves and give the resulting wedge its own labelled y scale.
  const gap = rawValues.map((v, j) => v - fixedValues[j]);
  const minGap = Math.min(0, ...gap), maxGap = Math.max(0, ...gap);
  const lo = -niceTop(-minGap);
  const hi = niceTop(maxGap) || (lo === 0 ? 0.01 : 0);
  const detail = axes(s, stride.swingS, lo, hi, t('inst.timeAxis'), 's', a.bottom + 20);
  g.fillStyle = s.colors.muted; g.textAlign = 'left'; g.textBaseline = 'top';
  g.fillText(t('inst.speedDifference'), a.left, a.bottom + 5);
  const edge = gap.map((v, j) => [detail.x(fixed.t[i0 + j] - fixed.t[i0]), detail.y(v)]);
  g.beginPath(); g.moveTo(detail.left, detail.y(0));
  for (const p of edge) g.lineTo(...p);
  g.lineTo(detail.right, detail.y(0)); g.closePath();
  g.fillStyle = withAlpha(s.colors.lin, 0.23); g.fill();
  stroke(g, edge, s.colors.lin, 2);
  cursor(s, detail, time - fixed.t[i0]);
  // At foot-flat the corrected velocity is zero. This endpoint on the magnified plot equals
  // the forward component of the raw residual, including its sign.
  const [endX, endY] = edge.at(-1);
  g.beginPath();
  g.arc(endX, endY, 3, 0, 2 * Math.PI);
  g.fillStyle = s.colors.lin;
  g.fill();
  const residualLabel = t('inst.residual', { value: gap.at(-1).toFixed(3) });
  canvas.setAttribute('aria-label', t('inst.correctionPlot') + ' · ' + residualLabel);
  g.textAlign = 'right';
  g.textBaseline = 'middle';
  const labelY = endY < (detail.top + detail.bottom) / 2 ? endY + 10 : endY - 10;
  const labelWidth = g.measureText(residualLabel).width;
  g.fillStyle = s.colors.sceneChip;
  g.fillRect(endX - labelWidth - 8, labelY - 7, labelWidth + 6, 14);
  g.fillStyle = s.colors.lin;
  g.fillText(residualLabel, endX - 5, labelY);
}

function sideShoe(g, x, y, angle, colors) {
  g.save(); g.translate(x, y); g.rotate(-angle * DEG);
  g.beginPath(); g.moveTo(-10, -5); g.lineTo(-6, -4); g.lineTo(-4, -7);
  g.quadraticCurveTo(1, -3, 6, -2); g.quadraticCurveTo(15, -1, 13, 2);
  g.quadraticCurveTo(6, 5, -10, 3); g.closePath(); g.fillStyle = colors.shoeUpper; g.fill();
  g.strokeStyle = colors.shoeRubber; g.lineWidth = 1.3; g.stroke();
  stroke(g, [[-9, 1.5], [2, 2.5], [11, 1]], colors.shoeRubber, 1);
  g.fillStyle = colors.shoeCore; g.fillRect(-2, -5, 4, 2.5);
  g.restore();
}

/** Overlay each stride at its own foot-flat origin. The newest has the three shoe poses. */
export function drawProfile(canvas, walk, t) {
  const s = surface(canvas);
  if (!s || !walk?.strides.length) return;
  const strides = walk.strides.filter(q => !q.tiny && q.i0 >= 0);
  if (!strides.length) return;
  const maxX = niceTop(Math.max(0.1, ...strides.map(q => q.length)) * 1.04);
  const maxY = niceTop(Math.max(1, ...strides.map(q => q.clearance * 100)) * 1.12);
  const a = axes(s, maxX, 0, maxY, t('inst.forwardAxis'), 'm');
  for (const q of strides) {
    const points = [];
    for (let i = q.i0; i <= q.i1; i++) {
      const along = (walk.px[i] - q.from[0]) * q.dir[0] + (walk.py[i] - q.from[1]) * q.dir[1];
      points.push([a.x(along), a.y((walk.pz[i] - q.from[2]) * 100)]);
    }
    const newest = q === strides.at(-1);
    stroke(s.g, points, newest ? s.colors.sceneAccent : withAlpha(s.colors.muted, 0.48), newest ? 2.6 : 1.2);
    if (!newest) continue;
    for (const eventT of [q.tToeOff, (q.tToeOff + q.tStrike) / 2, q.tStrike]) {
      let i = q.i0;
      while (i < q.i1 && walk.t[i] < eventT) i++;
      const [x, y] = points[i - q.i0];
      const angle = eventT === q.tToeOff ? q.toeOffDeg : eventT === q.tStrike ? q.strikeDeg : walk.pitch?.[i];
      if (Number.isFinite(angle)) sideShoe(s.g, x, y, angle, s.colors);
    }
  }
}
