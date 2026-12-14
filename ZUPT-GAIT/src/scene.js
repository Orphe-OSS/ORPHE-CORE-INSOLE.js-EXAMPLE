// The tracker reports sensor displacement from its standing height. Thus the sensor is at z=0
// in stance, and the physical floor is one sensor height below that. All geometry uses metres.
import { clamp, DEG, dot, QID, qrot, unit } from './vec.js';
import { scenePalette, withAlpha } from './theme.js';
import { SHOE } from './shoe.js';

const FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", "Hiragino Sans", sans-serif';
const S = Object.freeze({
  azimuth: 24 * DEG, elevation: 21 * DEG, floor: -0.06, grid: 0.5,
  span: 2.45,            // metres along the walking line, enough for one full brisk stride
  floorY: 0.65,          // leave room below the shoe for its dimension line
  opticalCenter: 0.75,   // keep the last pair of footprints in view after landing
  maxLagM: 0.26,         // cap tracking lag so the swinging toe stays in frame
  cameraRate: 9,
  resolutionCap: 2, pulseTime: 0.70, pulseStart: 0.08, pulseEnd: 0.35,
  speedThreshold: 0.05, speedKnee: 3, velocityScale: 0.19, pitchThreshold: 3,
  pixelStep: 0.85, ageOpacity: [1, 1, 0.88, 0.72, 0.47, 0.28, 0.19],
  detailSpan: 0.40, chipHeight: 23, margin: 9, dimOffset: 0.32,
  shadowLength: 0.175, shadowWidth: 0.086, shadowSpread: 2.7, shadowMaxLift: 0.38,
  pitchReach: 0.19, ghostOpacity: 0.86, idleOpacity: 0.59,
});
const DETAIL = Object.freeze({
  panelWidth: 0.55, withMapWidth: 0.50, maxWidth: 374, maxHeight: 0.32,
  minCanvasHeight: 340, // the floor and the measurement labels take priority on short panels
  aspect: 0.75, sidePad: 10, topPad: 21, bottomPad: 20, scaleBar: 0.05, modelDiameter: 0.280,
});
const X = [1, 0], ORIGIN = [0, 0, 0];
const REST = { p: ORIGIN, qFoot: QID, stance: true, toe: null };
const LIGHT = unit([-0.28, -0.53, 0.80]);
const CA = Math.cos(S.azimuth), SA = Math.sin(S.azimuth);
const CE = Math.cos(S.elevation), SE = Math.sin(S.elevation);
const TAU = 2 * Math.PI;

function segment(ctx, a, b, color, width = 1, dash = []) {
  ctx.beginPath();
  ctx.moveTo(a[0], a[1]);
  ctx.lineTo(b[0], b[1]);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.setLineDash(dash);
  ctx.stroke();
  ctx.setLineDash([]);
}

function dotAt(ctx, x, y, radius, color) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TAU);
  ctx.fillStyle = color;
  ctx.fill();
}

function arrowhead(ctx, x, y, dx, dy, color, size) {
  const length = Math.hypot(dx, dy);
  if (!length) return;
  dx /= length;
  dy /= length;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x - size * (dx + 0.45 * dy), y - size * (dy - 0.45 * dx));
  ctx.lineTo(x - size * (dx - 0.45 * dy), y - size * (dy + 0.45 * dx));
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

function basisFor(heading) {
  const [hx, hy] = heading;
  // Look towards the toe and the lateral side of a right shoe. +Y is medial on the model.
  const rx = CA * hx - SA * hy, ry = CA * hy + SA * hx;
  const nx = SA * hx + CA * hy, ny = SA * hy - CA * hx;
  return { right: [rx, ry, 0], down: [SE * nx, SE * ny, -CE], depth: [CE * nx, CE * ny, SE] };
}

/** Build the world → CSS-pixel transform once. Its scalar coefficients also serve the trail loop. */
function cameraFor(heading, focus, w, h, interest) {
  const basis = basisFor(heading);
  const scale = w / (S.span * CA);
  const ax = scale * basis.right[0], ay = scale * basis.right[1];
  const bx = scale * basis.down[0], by = scale * basis.down[1], bz = -scale * CE;
  let ox = w * S.opticalCenter - ax * focus[0] - ay * focus[1];
  if (interest) {
    // Make room for a nearby second estimate or a velocity arrow. Once drift exceeds
    // the field of view, keep following the measured foot and show an edge indicator.
    const x = ox + ax * interest[0] + ay * interest[1];
    const shift = clamp(x, 0.08 * w, 0.92 * w) - x;
    ox += clamp(shift, -0.25 * w, 0.05 * w);
  }
  const oy = h * S.floorY - bx * focus[0] - by * focus[1] - bz * S.floor;
  const at = (x, y, z = S.floor) => [ox + ax * x + ay * y, oy + bx * x + by * y + bz * z];
  return { ...basis, scale, ax, ay, bx, by, bz, ox, oy, at, w, h };
}

function pathRange(path) {
  if (!path?.n) return [0, 0];
  const n = Math.min(path.n, path.px.length, path.py.length);
  return [clamp(path.from ?? 0, 0, n), clamp(path.to ?? n, 0, n)];
}

function overlaps(a, b, gap = 3) {
  return a.x < b.x + b.w + gap && b.x < a.x + a.w + gap &&
    a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;
}

/** Higher-priority measurements claim space first. The same check includes the visible shoe,
 * inset and older dimensions, so making the panel narrow simply removes less important labels. */
function labelLayer(ctx, P, w, h) {
  const occupied = [];
  function place(text, positions, color, { plain = false, angle, leader, fade = 1, strong = false, fit = false, stamp } = {}) {
    if (!text) return false;
    ctx.font = (plain ? '500 11px ' : '600 12px ') + FONT;
    const textW = ctx.measureText(text).width;
    const iconWidth = stamp ? 40 : angle == null ? 0 : 15;
    const bw = textW + (plain ? 4 : 16) + iconWidth;
    const bh = stamp ? 32 : plain ? 16 : S.chipHeight;
    for (const candidate of positions) {
      const cx = fit ? clamp(candidate[0], S.margin + bw / 2, w - S.margin - bw / 2) : candidate[0];
      const cy = fit ? clamp(candidate[1], S.margin + bh / 2, h - S.margin - bh / 2) : candidate[1];
      const box = { x: cx - bw / 2, y: cy - bh / 2, w: bw, h: bh };
      if (box.x < S.margin || box.y < S.margin || box.x + bw > w - S.margin ||
        box.y + bh > h - S.margin || occupied.some(b => overlaps(box, b))) continue;
      occupied.push(box);
      ctx.save();
      ctx.globalAlpha *= fade;
      if (leader) {
        const end = [clamp(leader[0], box.x, box.x + bw), clamp(leader[1], box.y, box.y + bh)];
        segment(ctx, leader, end, withAlpha(color, 0.58));
      }
      if (!plain) {
        ctx.beginPath();
        ctx.roundRect(box.x, box.y, bw, bh, bh / 2);
        ctx.fillStyle = strong ? color : P.sceneChip;
        ctx.fill();
        ctx.lineWidth = 1;
        ctx.strokeStyle = withAlpha(color, strong ? 0.8 : 0.48);
        ctx.stroke();
      }
      const ink = strong ? P.onAccent : color;
      if (stamp) {
        const [x0, y0, x1, y1] = stamp.bounds;
        const scale = Math.min(33 / (x1 - x0), 23 / (y1 - y0));
        stamp.draw(ctx, [box.x + 24 - (x0 + x1) * scale / 2, cy - (y0 + y1) * scale / 2], scale);
      }
      if (angle != null) {
        const x = box.x + 13, dx = Math.cos(angle), dy = Math.sin(angle);
        segment(ctx, [x - dx * 4, cy - dy * 4], [x + dx * 4, cy + dy * 4], ink, 1.3);
        arrowhead(ctx, x + dx * 5, cy + dy * 5, dx, dy, ink, 4.2);
      }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = ink;
      ctx.fillText(text, cx + iconWidth / 2, cy + 0.5);
      ctx.restore();
      return true;
    }
    return false;
  }
  return { place, occupied };
}

function rgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}

/** Rasterize the physically sized shoe once per pose. The large inspection view and the small
 * shoe on the ruler are two draws of the same image. This also composites a ghost as one object. */
function shoeStamp() {
  const image = document.createElement('canvas'), g = image.getContext('2d');
  let lastKey = '', bounds;
  const points = new Float64Array(3 * SHOE.vertices.length);
  function prepare(foot, heading, cam, P, tint, resolution) {
    const toe = foot.toe ?? heading, q = foot.qFoot ?? QID;
    const key = [resolution, ...heading, ...toe, ...q, P.shoeUpper, P.shoeCore, tint].join(',');
    if (key === lastKey) return;
    lastKey = key;
    if (image.width !== resolution || image.height !== resolution) {
      image.width = resolution;
      image.height = resolution;
    }
    const scale = resolution / S.detailSpan;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, resolution, resolution);
    g.setTransform(scale, 0, 0, scale, resolution / 2, resolution / 2);
    const basis = [qrot(q, [toe[0], toe[1], 0]), qrot(q, [-toe[1], toe[0], 0]), qrot(q, [0, 0, 1])];
    const screenX = basis.map(v => dot(v, cam.right)), screenY = basis.map(v => dot(v, cam.down));
    const depth = basis.map(v => dot(v, cam.depth)), light = basis.map(v => dot(v, LIGHT));
    bounds = [Infinity, Infinity, -Infinity, -Infinity];
    SHOE.vertices.forEach((v, i) => {
      const x = dot(v, screenX), y = dot(v, screenY);
      points[3 * i] = x;
      points[3 * i + 1] = y;
      bounds[0] = Math.min(bounds[0], x); bounds[2] = Math.max(bounds[2], x);
      bounds[1] = Math.min(bounds[1], y); bounds[3] = Math.max(bounds[3], y);
    });
    const faces = [];
    for (const f of SHOE.faces) {
      if (dot(f.normal, depth) > 0.0001) faces.push({ f, z: dot(f.center, depth) });
    }
    faces.sort((a, b) => a.z - b.z);
    const colors = {};
    const tintColor = tint && rgb(tint);
    for (const { f } of faces) {
      const base = colors[f.material] ??= rgb(P[f.material]);
      const lightness = 0.72 + 0.30 * Math.max(0, dot(f.normal, light));
      const color = base.map((c, i) => {
        const v = tintColor ? (0.25 + (base[0] + base[1] + base[2]) / 1020) * tintColor[i] : c;
        return Math.round(v * lightness);
      });
      g.fillStyle = g.strokeStyle = `rgb(${color.join(',')})`;
      g.beginPath();
      const k = 3 * f.indices[0];
      g.moveTo(points[k], points[k + 1]);
      for (let i = 1; i < f.indices.length; i++) {
        const j = 3 * f.indices[i];
        g.lineTo(points[j], points[j + 1]);
      }
      g.closePath();
      g.fill();
      // Overpaint half a device pixel to seal antialiasing seams shared by adjacent facets.
      g.lineWidth = 0.6 / scale;
      g.lineJoin = 'round';
      g.stroke();
    }
  }
  function draw(ctx, center, pixelsPerMetre, opacity = 1) {
    const size = S.detailSpan * pixelsPerMetre;
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.drawImage(image, center[0] - size / 2, center[1] - size / 2, size, size);
    ctx.restore();
    return {
      x: center[0] + bounds[0] * pixelsPerMetre, y: center[1] + bounds[1] * pixelsPerMetre,
      w: (bounds[2] - bounds[0]) * pixelsPerMetre, h: (bounds[3] - bounds[1]) * pixelsPerMetre,
    };
  }
  return { prepare, draw, get bounds() { return bounds; } };
}

function background(ctx, P, w, h) {
  ctx.fillStyle = P.scenePaper;
  ctx.fillRect(0, 0, w, h);
}

/** Invert the two floor axes to get the exact range of grid lines that intersects the panel.
 * Both the grid and the ruler stay fixed to the initial sample while the camera moves. */
function ground(ctx, P, cam, origin, ruler) {
  const { w, h, at, scale } = cam;
  const base = at(origin[0], origin[1]);
  const along = (s, t) => [base[0] + scale * (CA * s + SA * t),
    base[1] + scale * SE * (SA * s - CA * t)];
  const corners = [[0, 0], [w, 0], [0, h], [w, h]].map(([x, y]) => {
    const r = (x - base[0]) / scale, near = (y - base[1]) / (scale * SE);
    return [CA * r + SA * near, SA * r - CA * near];
  });
  const lo = [0, 1].map(k => Math.floor(Math.min(...corners.map(p => p[k])) / S.grid) * S.grid);
  const hi = [0, 1].map(k => Math.ceil(Math.max(...corners.map(p => p[k])) / S.grid) * S.grid);
  const surface = ctx.createLinearGradient(0, h * 0.28, 0, h);
  surface.addColorStop(0, withAlpha(P.sceneFloor, 0));
  surface.addColorStop(0.64, withAlpha(P.sceneFloor, 0.87));
  surface.addColorStop(1, P.sceneFloor);
  ctx.fillStyle = surface;
  ctx.fillRect(0, 0, w, h);
  const grid = ctx.createLinearGradient(0, h * 0.35, 0, h);
  grid.addColorStop(0, withAlpha(P.sceneGrid, 0));
  grid.addColorStop(0.33, withAlpha(P.sceneGrid, 0.10));
  grid.addColorStop(0.66, withAlpha(P.sceneGrid, 0.26));
  grid.addColorStop(1, withAlpha(P.sceneGrid, 0.34));
  ctx.beginPath();
  const rule = (a, b) => { ctx.moveTo(...a); ctx.lineTo(...b); };
  for (let s = lo[0]; s <= hi[0]; s += S.grid) rule(along(s, lo[1]), along(s, hi[1]));
  for (let t = lo[1]; t <= hi[1]; t += S.grid) rule(along(lo[0], t), along(hi[0], t));
  ctx.lineWidth = 1;
  ctx.strokeStyle = grid;
  ctx.stroke();

  const labels = [];
  if (ruler) {
    segment(ctx, along(lo[0], 0), along(hi[0], 0), withAlpha(P.sceneGrid, 0.75));
    for (let s = lo[0]; s <= hi[0]; s += S.grid) {
      const major = Number.isInteger(s);
      const a = along(s, 0), b = along(s, major ? 0.14 : 0.07);
      segment(ctx, a, b, withAlpha(P.muted, major ? 0.85 : 0.55), major ? 1.3 : 1);
      if (major) {
        const p = along(s, 0.19);
        labels.push({ text: s + ' m', positions: [[p[0], p[1] - 7], [p[0], p[1] - 20]] });
      }
    }
  }
  return labels;
}

function shadow(ctx, P, cam, foot, heading, dim) {
  const [x, y, z] = foot.p, at = cam.at(x, y);
  const toe = foot.toe ?? heading;
  const forward = qrot(foot.qFoot ?? QID, [toe[0], toe[1], 0]);
  const headingXY = Math.hypot(forward[0], forward[1]) || 1;
  const fx = forward[0] / headingXY, fy = forward[1] / headingXY;
  const stretch = 1 + S.shadowSpread * clamp(z, 0, S.shadowMaxLift);
  ctx.save();
  ctx.transform((cam.ax * fx + cam.ay * fy) * S.shadowLength * stretch,
    (cam.bx * fx + cam.by * fy) * S.shadowLength * stretch,
    (cam.ay * fx - cam.ax * fy) * S.shadowWidth * stretch,
    (cam.by * fx - cam.bx * fy) * S.shadowWidth * stretch, at[0], at[1]);
  const paint = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  const alpha = (dim ? 0.4 : 0.72) / (stretch * stretch);
  paint.addColorStop(0, withAlpha(P.sceneShadow, alpha));
  paint.addColorStop(0.5, withAlpha(P.sceneShadow, alpha * 0.62));
  paint.addColorStop(1, withAlpha(P.sceneShadow, 0));
  ctx.fillStyle = paint;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

function outcode(x, y, w, h) {
  return (x < -3 ? 1 : x > w + 3 ? 2 : 0) | (y < -3 ? 4 : y > h + 3 ? 8 : 0);
}

/** Walk backwards to fade by actual foot-flat events. Only visible, pixel-distinct vertices
 * enter canvas paths. Nothing is cached by array identity: dedrift may rewrite a completed stride. */
function trail(ctx, P, cam, path, curtain, tint) {
  const [from, to] = pathRange(path);
  if (from >= to) return;
  const { ax, ay, bx, by, bz, ox, oy, w, h } = cam;
  let run = [], age = 0, phase, style, alpha;
  function flush() {
    if (!run.length) return;
    if (curtain && !phase && !tint && run.length > 1) {
      ctx.beginPath();
      ctx.moveTo(run[0][0], run[0][1]);
      for (const p of run) ctx.lineTo(p[0], p[1]);
      for (let i = run.length - 1; i >= 0; i--) ctx.lineTo(run[i][0], run[i][2]);
      ctx.closePath();
      ctx.fillStyle = withAlpha(style, alpha * 0.15);
      ctx.fill();
    }
    if (run.length > 1) {
      ctx.beginPath();
      ctx.moveTo(run[0][0], run[0][1]);
      for (let i = 1; i < run.length; i++) ctx.lineTo(run[i][0], run[i][1]);
      ctx.strokeStyle = withAlpha(style, alpha);
      ctx.lineWidth = tint ? 1.7 : 2.25;
      ctx.stroke();
    }
    if (phase && !tint) dotAt(ctx, run[0][0], run[0][1], 2.5, withAlpha(style, alpha));
    run = [];
  }
  let lastX, lastY, lastFloor, lastCode = 0;
  for (let i = to - 1; i >= from; i--) {
    const x = ox + ax * path.px[i] + ay * path.py[i];
    const baseY = oy + bx * path.px[i] + by * path.py[i];
    const y = baseY + bz * path.pz[i], floorY = baseY + bz * S.floor;
    let code = outcode(x, y, w, h);
    if (curtain) code &= outcode(x, floorY, w, h);
    const stance = Boolean(path.stance?.[i]);
    const change = phase !== stance;
    if (change) {
      if (phase != null && !phase) age++;
      flush();
      phase = stance;
      style = tint || (stance ? P.sceneStance : P.sceneAccent);
      alpha = S.ageOpacity[Math.min(age, S.ageOpacity.length - 1)] * (tint ? 0.72 : 1);
      if (i < to - 1 && !(lastCode & code)) run.push([lastX, lastY, lastFloor]);
    }
    if (code & lastCode) {
      flush();
    } else {
      if (!run.length && i < to - 1) run.push([lastX, lastY, lastFloor]);
      const p = run[run.length - 1];
      if (!p || change || code || i === from || Math.abs(x - p[0]) + Math.abs(y - p[1]) >= S.pixelStep) {
        run.push([x, y, floorY]);
      }
    }
    lastX = x; lastY = y; lastFloor = floorY; lastCode = code;
  }
  flush();
}

function footprint(ctx, cam, p, dir, color, active) {
  const [x, y] = cam.at(p[0], p[1]);
  const r = cam.scale * 0.18;
  if (x < -r || x > cam.w + r || y < -r || y > cam.h + r) return;
  const [dx, dy] = dir;
  ctx.save();
  ctx.transform(cam.ax * dx + cam.ay * dy, cam.bx * dx + cam.by * dy,
    cam.ay * dx - cam.ax * dy, cam.by * dx - cam.bx * dy, x, y);
  ctx.beginPath();
  SHOE.outline.forEach(([s, t], i) => i ? ctx.lineTo(s, t) : ctx.moveTo(s, t));
  ctx.closePath();
  ctx.restore();
  ctx.fillStyle = withAlpha(color, active ? 0.22 : 0.09);
  ctx.fill();
  ctx.lineWidth = active ? 1.4 : 1;
  ctx.strokeStyle = withAlpha(color, active ? 0.95 : 0.51);
  ctx.stroke();
}

function strideLayer(ctx, P, cam, strides, heading, show) {
  const dimensions = [];
  if (!show.footprints && !show.dims) return dimensions;
  // Prefer the active stride's impression at a footprint shared by two successive strides.
  const impressions = new Map();
  for (let i = strides.length - 1; i >= 0; i--) {
    const { from, to, label, active } = strides[i];
    const n = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const dir = n ? [(to[0] - from[0]) / n, (to[1] - from[1]) / n] : heading;
    if (show.footprints) {
      for (const p of [to, from]) {
        const key = p[0] + ',' + p[1];
        if (!impressions.has(key) || active) impressions.set(key, { p, dir, active });
      }
    }
    if (!show.dims || !n) continue;
    // Offset normal to this particular stride, always on the side facing the camera.
    let nx = dir[1], ny = -dir[0];
    if (nx * cam.depth[0] + ny * cam.depth[1] < 0) { nx = -nx; ny = -ny; }
    const offset = (p, d) => cam.at(p[0] + nx * d, p[1] + ny * d);
    const a = offset(from, S.dimOffset), b = offset(to, S.dimOffset);
    if (outcode(...a, cam.w, cam.h) & outcode(...b, cam.w, cam.h)) continue;
    const ink = active ? P.sceneAccent : P.muted;
    const color = withAlpha(ink, active ? 0.9 : 0.58);
    segment(ctx, a, b, color);
    for (const p of [from, to]) {
      segment(ctx, offset(p, S.dimOffset - 0.065), offset(p, S.dimOffset + 0.065), color, 1.3);
      segment(ctx, offset(p, 0.105), offset(p, S.dimOffset - 0.08), withAlpha(ink, 0.27), 1, [2, 4]);
    }
    dimensions.push({ label, active, ink, pos: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] });
  }
  for (const { p, dir, active } of impressions.values()) footprint(ctx, cam, p, dir, P.sceneStance, active);
  return dimensions;
}

function metricText(label, value) {
  return label ? label + '  ' + value : value;
}

/** Endpoint of the velocity arrow in world coordinates. Long arrows compress after the knee. */
function velocityTip(foot) {
  const v = foot.v ?? ORIGIN;
  const magnitude = Math.hypot(...v);
  const speed = foot.speed ?? magnitude;
  if (speed < S.speedThreshold || magnitude === 0) return null;
  const length = S.velocityScale * (Math.min(speed, S.speedKnee) + Math.log1p(Math.max(0, speed - S.speedKnee)));
  return foot.p.map((p, i) => p + length * v[i] / magnitude);
}

function measureFoot(ctx, P, cam, foot, show, labels, tags, soleBounds, velocityEnd) {
  const [x, y, z] = foot.p;
  const sensor = cam.at(x, y, z), floor = cam.at(x, y);
  if (velocityEnd) {
    const tip = cam.at(...velocityEnd);
    const dx = tip[0] - sensor[0], dy = tip[1] - sensor[1];
    segment(ctx, sensor, tip, P.sceneAccent, 2.5);
    if (Math.hypot(dx, dy) < 4) dotAt(ctx, ...tip, 3, P.sceneAccent);
    else arrowhead(ctx, ...tip, dx, dy, P.sceneAccent, Math.min(8, Math.hypot(dx, dy) * 0.6));
    const [tx, ty] = tip;
    const speed = foot.speed ?? Math.hypot(...foot.v);
    tags.place(metricText(labels.speed, speed.toFixed(2) + ' m/s'),
      [[tx, ty - 18], [tx, ty + 18], [tx, ty - 38], [tx, ty + 38]], P.sceneAccent, { fit: true });
  }
  // a foot standing on the floor has no height worth a label (and the stride's dimension pill sits there)
  if (show.height && z >= 0.01) {
    const stance = cam.at(x, y, 0);
    // The lower dotted section is the sensor's standing height; clearance is measured above that tick.
    segment(ctx, stance, floor, withAlpha(P.muted, 0.75), 1, [2, 2]);
    segment(ctx, sensor, stance, P.sceneAccent, 1.25, [3, 2]);
    segment(ctx, [stance[0] - 3, stance[1]], [stance[0] + 3, stance[1]], P.sceneAccent);
    const midY = (sensor[1] + stance[1]) / 2;
    const text = metricText(labels.height, Math.round(z * 100) + ' cm');
    tags.place(text, [[sensor[0] - 68, midY + 17], [sensor[0] + 66, midY + 18],
      [sensor[0] - 59, midY - 23], [sensor[0], soleBounds.y + soleBounds.h + 31]], P.sceneAccent, { leader: stance, fit: true });
  }
}

function pitchArc(ctx, P, cam, foot, heading, center, scale, tags, frame) {
  const toe = foot.toe ?? heading;
  const sole = qrot(foot.qFoot ?? QID, [toe[0], toe[1], 0]);
  const length = Math.hypot(sole[0], sole[1]);
  const u = length > 0.001 ? [sole[0] / length, sole[1] / length, 0] : [...toe, 0];
  // Measure in the vertical plane of the foot, not by subtracting two angles on the screen.
  const flat = Math.atan2(dot(u, cam.down), dot(u, cam.right));
  const lifted = Math.atan2(dot(sole, cam.down), dot(sole, cam.right));
  const delta = Math.atan2(Math.sin(lifted - flat), Math.cos(lifted - flat));
  const reach = scale * S.pitchReach, radius = reach * 0.83;
  const tip = (a, r) => [center[0] + r * Math.cos(a), center[1] + r * Math.sin(a)];
  const color = P.sceneAccent;
  segment(ctx, tip(flat, 0.40 * reach), tip(flat, reach), withAlpha(color, 0.58), 1, [2, 3]);
  segment(ctx, tip(lifted, 0.74 * reach), tip(lifted, reach), withAlpha(color, 0.8));
  ctx.beginPath();
  ctx.arc(...center, radius, flat, flat + delta, delta < 0);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.7;
  ctx.stroke();
  const at = tip(flat + delta / 2, radius);
  const side = Math.cos(flat) >= 0 ? 1 : -1;
  const value = (foot.pitchDeg > 0 ? '+' : '−') + Math.abs(Math.round(foot.pitchDeg)) + '°';
  const positions = [[at[0] + side * 26, at[1]], [at[0], at[1] + 20], [at[0], at[1] - 20]];
  if (frame) {
    ctx.font = '600 12px ' + FONT;
    const marginX = (ctx.measureText(value).width + 16) / 2 + 5;
    for (const p of positions) {
      p[0] = clamp(p[0], frame.x + marginX, frame.x + frame.w - marginX);
      p[1] = clamp(p[1], frame.y + 22, frame.y + frame.h - 25);
    }
  }
  tags.place(value, positions, color);
}

function detailLayout(cam, inset) {
  const { w, h } = cam;
  const margin = clamp(w * 0.045, 14, 32);
  const dw = Math.min(w * (inset ? DETAIL.withMapWidth : DETAIL.panelWidth), DETAIL.maxWidth, h * DETAIL.maxHeight / DETAIL.aspect);
  const dh = dw * DETAIL.aspect;
  const left = margin, top = Math.max(margin, h * 0.085);
  // A single optical scale fits the shoe's longest diagonal in any pose. A pitch change
  // then changes only the silhouette, even at toe-off when the shoe is nearly upright.
  const scale = Math.min(dw - 2 * DETAIL.sidePad, dh - DETAIL.topPad - DETAIL.bottomPad) / DETAIL.modelDiameter;
  return { x: left, y: top, w: dw, h: dh, scale: Math.max(8, scale),
    center: [left + dw * 0.49, top + dh * 0.53] };
}

/** Magnify the shoe on its own scale so the laces, CORE and pitch stay readable. */
function drawDetail(ctx, P, detail, stamp, dim, cam, sensor) {
  const { x, y, w, h, center, scale } = detail;
  const corner = Math.min(12, h * 0.09), right = x + w, bottom = y + h;
  const fade = dim ? 0.63 : 1;
  // The enlarged detail has its own field. In particular, an erroneous drifting trajectory
  // that crosses the top of the panel must never appear to pass through this separate shoe.
  ctx.fillStyle = P.scenePaper;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 3);
  ctx.fill();
  ctx.save();
  ctx.globalAlpha = fade;
  const cornerInk = withAlpha(P.sceneGrid, 0.52);
  ctx.beginPath();
  for (const [cx, cy, dx, dy] of [[x, y, 1, 1], [right, y, -1, 1], [x, bottom, 1, -1], [right, bottom, -1, -1]]) {
    ctx.moveTo(cx + corner * dx, cy);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx, cy + corner * dy);
  }
  ctx.lineWidth = 1;
  ctx.strokeStyle = cornerInk;
  ctx.stroke();
  // One fine projection line ties the magnification to the measured shoe on the floor.
  const start = [clamp(sensor[0] - 30, x + 2 * corner, right - 2 * corner), bottom];
  const bendY = Math.min(sensor[1] - 22, bottom + Math.max(10, (sensor[1] - bottom) * 0.24));
  ctx.beginPath();
  ctx.moveTo(...start); ctx.lineTo(start[0], bendY);
  ctx.lineTo(sensor[0], sensor[1] - 4);
  ctx.strokeStyle = withAlpha(P.sceneGrid, 0.48);
  ctx.lineWidth = 1;
  ctx.setLineDash([2, 4]);
  ctx.stroke();
  ctx.setLineDash([]);

  const box = stamp.draw(ctx, center, scale, fade);
  // Leader terminates on the top of the CORE, which is centred on the model origin.
  const caption = [x + 10, y + 11];
  ctx.font = '600 11px ' + FONT;
  ctx.fillStyle = P.muted;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText('ORPHE CORE', ...caption);
  const labelEnd = caption[0] + ctx.measureText('ORPHE CORE').width;
  const dx = center[0] - labelEnd;
  if (dx > 14) {
    ctx.beginPath();
    ctx.moveTo(labelEnd + 7, caption[1]); ctx.lineTo(labelEnd + dx * 0.58, caption[1]);
    ctx.lineTo(center[0], center[1] - 5);
    ctx.strokeStyle = withAlpha(P.muted, 0.62);
    ctx.stroke();
  }
  // The optical ratio is separate from, and does not change, the floor scale.
  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  ctx.font = '500 11px ' + FONT;
  ctx.fillText('×' + (scale / cam.scale).toFixed(1), right - 9, bottom - 5);
  const length = scale * DETAIL.scaleBar, bx = x + 10, by = bottom - 9;
  segment(ctx, [bx, by], [bx + length, by], P.muted);
  for (const sx of [bx, bx + length]) segment(ctx, [sx, by - 3], [sx, by], P.muted);
  ctx.textAlign = 'left';
  ctx.fillText('5 cm', bx + length + 6, bottom - 5);
  ctx.restore();
  return box;
}

function pulse(ctx, P, cam, event, now, reduced) {
  const u = (now - event.t) / S.pulseTime;
  if (u < 0 || u >= 1) return;
  const [x, y] = cam.at(event.p[0], event.p[1]);
  const r = cam.scale * (reduced ? 0.20 : S.pulseStart + (S.pulseEnd - S.pulseStart) * (1 - (1 - u) ** 2));
  const alpha = reduced ? 0.86 : 1 - u;
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * SE, 0, 0, TAU);
  ctx.fillStyle = withAlpha(P.sceneStance, alpha * 0.08);
  ctx.fill();
  ctx.strokeStyle = withAlpha(P.sceneStance, alpha);
  ctx.lineWidth = 1.7;
  ctx.stroke();
  return {
    positions: [[x + 44, y - 39], [x - 43, y - 38], [x, y - 53], [x, y + 39]],
    style: { strong: true, fit: true, fade: reduced ? 1 : clamp((1 - u) * 4), leader: [x, y - 4] },
  };
}

function driftTag(ctx, cam, main, other, ghost, color, tags, closeStamp) {
  const dx = other[0] - main[0], dy = other[1] - main[1];
  const angle = Math.atan2(dy, dx);
  const outside = other[0] < 0 || other[0] > cam.w || other[1] < 0 || other[1] > cam.h;
  if (outside) {
    ctx.font = '600 12px ' + FONT;
    const mx = Math.min(cam.w / 2, S.margin + (ctx.measureText(ghost.label || '').width + 35) / 2);
    const my = S.margin + S.chipHeight / 2 + 2;
    const edge = Math.min(dx > 0 ? (cam.w - mx - main[0]) / dx : dx < 0 ? (mx - main[0]) / dx : Infinity,
      dy > 0 ? (cam.h - my - main[1]) / dy : dy < 0 ? (my - main[1]) / dy : Infinity);
    const x = clamp(main[0] + dx * edge, mx, cam.w - mx);
    const y = clamp(main[1] + dy * edge, my, cam.h - my);
    if (tags.place(ghost.label, [[x, y]], color, { angle, fit: true })) return;
    const candidates = [];
    // The locator and optical detail can occupy practically the entire top edge on a phone.
    // Try both ends of every edge, then its interior, nearest to the true exit point first.
    for (const cy of [my, cam.h - my]) {
      candidates.push([cam.w - mx, cy], [x, cy]);
      for (let cx = mx; cx <= cam.w - mx; cx += S.chipHeight / 2) candidates.push([cx, cy]);
    }
    for (const cx of [mx, cam.w - mx]) {
      candidates.push([cx, cam.h - my], [cx, y]);
      for (let cy = my; cy <= cam.h - my; cy += S.chipHeight / 2) candidates.push([cx, cy]);
    }
    const distance = ([cx, cy]) => (cx - x) ** 2 + (cy - y) ** 2;
    candidates.sort((a, b) => distance(a) - distance(b));
    tags.place(ghost.label, candidates, color, { angle, fit: true });
  } else {
    // The two projections can overlap even when the estimates differ by several centimetres.
    // A thumbnail identifies the second shoe; its leader points at the true sensor position.
    const [x, y] = other;
    const side = dx < 0 ? -1 : 1;
    tags.place(ghost.label, [[x + side * 30, y - 49], [x - side * 40, y - 49], [x, y + 45],
      [x + side * 67, y - 20], [x, y - 75], [x, y + 74]], color,
      { leader: other, stamp: closeStamp, fit: true });
  }
}

function flags(ctx, P, cam, marks) {
  const labels = [];
  for (const { p, label, kind } of marks) {
    const a = cam.at(p[0], p[1]);
    if (outcode(...a, cam.w, cam.h)) continue;
    const ink = kind === 'start' ? P.sceneStance : P.sceneAccent;
    const top = [a[0], a[1] - 25];
    segment(ctx, a, top, withAlpha(ink, 0.83));
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.moveTo(...top); ctx.lineTo(top[0] + 10, top[1] + 2.5);
    ctx.lineTo(top[0], top[1] + 6); ctx.fill();
    labels.push({ label, ink, positions: [[top[0] + 15, top[1] - 10], [top[0] - 24, top[1] + 2]] });
  }
  return labels;
}

/** Canvas 2D orthographic scene. The supplied monotonic time is the only clock, so a paused
 * replay is an exact still image. reset() drops the camera history and the last contact event. */
export function createScene(canvas) {
  const ctx = canvas.getContext('2d');
  const map = createMapRenderer(ctx), mainStamp = shoeStamp(), otherStamp = shoeStamp();
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let width = -1, height = -1, dpr = 1;
  let focus, speed, lastTime, wasStanding, landing;
  function reset() {
    focus = null;
    speed = [0, 0];
    lastTime = undefined;
    wasStanding = undefined;
    landing = null;
    map.reset();
  }
  reset();

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const ratio = Math.min(window.devicePixelRatio || 1, S.resolutionCap);
    if (width === rect.width && height === rect.height && ratio === dpr) return;
    width = rect.width; height = rect.height; dpr = ratio;
    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));
  }

  function render(view) {
    resize();
    if (width < 2 || height < 2) return;
    if (!view.foot) {
      // A disconnected caller may still hold the last capture.
      view = { ...view, mode: 'follow', path: null, strides: [], marks: [], ghost: null, inset: null };
    }
    const P = scenePalette(canvas), heading = view.heading ?? X, foot = view.foot ?? REST;
    const show = view.show ?? {}, labels = view.labels ?? {}, now = view.now;
    if (now < lastTime) reset();
    const dt = lastTime == null ? 0 : Math.max(0, now - lastTime);
    lastTime = now;
    if (view.foot?.stance && wasStanding === false) landing = { t: now, p: [...foot.p] };
    wasStanding = view.foot ? !!foot.stance : undefined;
    if (!view.foot || (landing && now - landing.t >= S.pulseTime)) landing = null;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    background(ctx, P, width, height);
    if (view.mode === 'map') {
      focus = null;
      map.draw(view, P, { x: 0, y: 0, w: width, h: height }, false, dt);
      return;
    }

    const target = foot.p.slice(0, 2);
    if (!focus || !view.foot) { focus = target; speed = [0, 0]; }
    else {
      // Analytic critically damped response, stable for any interval between two render calls.
      const decay = Math.exp(-S.cameraRate * dt);
      for (let k = 0; k < 2; k++) {
        const offset = focus[k] - target[k], c = speed[k] + S.cameraRate * offset;
        focus[k] = target[k] + (offset + c * dt) * decay;
        speed[k] = (speed[k] - S.cameraRate * c * dt) * decay;
      }
      const lag = Math.hypot(target[0] - focus[0], target[1] - focus[1]);
      if (lag > S.maxLagM) {
        for (let k = 0; k < 2; k++) focus[k] = target[k] + (focus[k] - target[k]) * S.maxLagM / lag;
      }
    }
    const ghost = view.ghost, other = ghost?.foot;
    const velocityEnd = show.velocity ? velocityTip(foot) : null;
    const cam = cameraFor(heading, focus, width, height, other?.p ?? velocityEnd);
    const origin = view.path?.n ? [view.path.px[0], view.path.py[0]] : ORIGIN;
    const rulerLabels = ground(ctx, P, cam, origin, show.ruler);
    const tags = labelLayer(ctx, P, width, height);
    const sensor = cam.at(...foot.p), dim = !view.foot;
    const inset = view.inset === 'map', detail = detailLayout(cam, inset);
    const roomForDetail = height >= DETAIL.minCanvasHeight && detail.scale > cam.scale;
    const dots = Math.ceil(Math.max(cam.scale, roomForDetail ? detail.scale : 0) * S.detailSpan * dpr);
    mainStamp.prepare(foot, heading, cam, P, null, dots);
    // Keep the toes, pull tab and collar inside the optical frame through arbitrary 3D rotations.
    const [x0, y0, x1, y1] = mainStamp.bounds;
    detail.center[0] = clamp(detail.center[0], detail.x + DETAIL.sidePad - x0 * detail.scale, detail.x + detail.w - DETAIL.sidePad - x1 * detail.scale);
    detail.center[1] = clamp(detail.center[1], detail.y + DETAIL.topPad - y0 * detail.scale, detail.y + detail.h - DETAIL.bottomPad - y1 * detail.scale);
    const ghostInk = ghost?.kind === 'wrong' ? P.lin : P.sceneGhost;
    // Match the chart legend when plain integration is compared with corrected positions.
    const measured = ghost?.kind === 'wrong' ? { ...P, sceneAccent: P.muted } : P;
    if (show.shadow) shadow(ctx, P, cam, foot, heading, dim);
    const dims = strideLayer(ctx, measured, cam, view.strides ?? [], heading, show);
    if (show.trail) trail(ctx, measured, cam, view.path, show.curtain, null);
    if (ghost?.path) trail(ctx, P, cam, ghost.path, false, ghostInk);
    const pins = flags(ctx, P, cam, view.marks ?? []);
    const zero = show.zero && landing && pulse(ctx, P, cam, landing, now, reduced.matches);

    let otherPoint = null, ghostBox = null;
    if (other) {
      otherPoint = cam.at(...other.p);
      segment(ctx, sensor, otherPoint, withAlpha(ghostInk, 0.77), 1.2, [4, 4]);
      if (!outcode(...otherPoint, width, height)) {
        otherStamp.prepare(other, heading, cam, P, ghostInk, Math.ceil(cam.scale * S.detailSpan * dpr));
        ghostBox = otherStamp.draw(ctx, otherPoint, cam.scale, S.ghostOpacity);
        tags.occupied.push(ghostBox);
      }
    }
    const locator = { w: Math.min(width * 0.32, 154), h: Math.min(height * 0.19, 94) };
    locator.x = width - locator.w - detail.x;
    locator.y = detail.y;
    if (inset) tags.occupied.push(locator);
    // A drifting estimate can land exactly under the magnifier. Give the two real trajectory
    // positions priority, suppressing the enlarged copy while it would hide the second shoe.
    const inspect = roomForDetail && (!ghostBox || !overlaps(detail, ghostBox));
    const pitched = show.pitch && view.foot && Math.abs(foot.pitchDeg) > S.pitchThreshold;
    if (inspect) {
      const heroBox = drawDetail(ctx, P, detail, mainStamp, dim, cam, sensor);
      tags.occupied.push(heroBox);
      if (pitched) pitchArc(ctx, P, cam, foot, heading, detail.center, detail.scale, tags, detail);
      tags.occupied.push(detail);
    }
    const shoeBox = mainStamp.draw(ctx, sensor, cam.scale, dim ? S.idleOpacity : 1);
    tags.occupied.push(shoeBox);
    if (otherPoint) {
      const close = ghostBox && overlaps(shoeBox, ghostBox, 8);
      if (close) {
        dotAt(ctx, ...otherPoint, 3.5, P.sceneChip);
        dotAt(ctx, ...otherPoint, 2.3, ghostInk);
      }
      driftTag(ctx, cam, sensor, otherPoint, ghost, ghostInk, tags, close ? otherStamp : null);
    }
    if (!dim) {
      if (zero) tags.place(labels.zero, zero.positions, P.sceneStance, zero.style);
      if (pitched && !inspect) pitchArc(ctx, P, cam, foot, heading, sensor, cam.scale, tags);
      measureFoot(ctx, P, cam, foot, show, labels, tags, shoeBox, velocityEnd);
    }
    for (const { label, ink, pos, active } of dims.sort((a, b) => Number(b.active) - Number(a.active))) {
      tags.place(label, [pos], ink, { fade: active ? 1 : 0.85 });
    }
    for (const pin of pins) tags.place(pin.label, pin.positions, pin.ink, { plain: true });
    for (const l of rulerLabels) tags.place(l.text, l.positions, P.muted, { plain: true });
    if (inset) map.draw(view, P, locator, true, dt);
  }
  return { render, reset };
}

// Map coordinates have the first stride to the right, as in the side view.
// The same drawing becomes a small locator by leaving out the individual soles and labels.
const MAP = Object.freeze({
  majorPx: 74, insetMajorPx: 36, minSpanM: 1.1, fitTimeS: 0.18, pixelStep: 1,
  framePx: 18, insetPadPx: 12, radiusPx: 12, marginX: 0.13, marginY: 0.16,
  arrowGapPx: 70, arrowSizePx: 4, shoeMinPxPerM: 90, printMinPxPerM: 23,
  labelHeight: 23, barHeight: 5, dotRadius: 3.2,
});

/** Nearest legible metric division, even as a walk grows from centimetres to kilometres. */
function mapGridMetres(ideal) {
  const power = 10 ** Math.floor(Math.log10(ideal));
  const digit = ideal / power;
  return (digit < Math.SQRT2 ? 1 : digit < Math.sqrt(10) ? 2 : digit < Math.sqrt(50) ? 5 : 10) * power;
}

function createMapRenderer(ctx) {
  let lastFit = null;

  function draw(view, P, rect, inset, dt) {
    const { x, y, w, h } = rect;
    if (w < 2 || h < 2) return;
    const [hx, hy] = view.heading ?? [1, 0];
    const main = view.path;
    const ghost = view.ghost;
    const ghostInk = ghost?.kind === 'wrong' ? P.lin : P.sceneGhost;
    const originX = main?.n > 0 ? main.px[0] : 0;
    const originY = main?.n > 0 ? main.py[0] : 0;
    const frame = inset ? 0 : Math.min(MAP.framePx, w * 0.035, h * 0.05);
    const left = x + frame, top = y + frame, right = x + w - frame, bottom = y + h - frame;
    const plotW = right - left, plotH = bottom - top;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    function include(worldX, worldY) {
      const dx = worldX - originX, dy = worldY - originY;
      const u = dx * hx + dy * hy, v = dy * hx - dx * hy;
      if (u < minX) minX = u;
      if (u > maxX) maxX = u;
      if (v < minY) minY = v;
      if (v > maxY) maxY = v;
    }
    for (const path of [main, ghost?.path]) {
      const [first, end] = pathRange(path);
      for (let i = first; i < end; i++) include(path.px[i], path.py[i]);
    }
    const footPoint = view.foot?.p ?? [0, 0, 0];
    include(footPoint[0], footPoint[1]);
    if (ghost?.foot) include(ghost.foot.p[0], ghost.foot.p[1]);
    for (const m of view.marks ?? []) include(m.p[0], m.p[1]);
    if (view.closure) {
      include(view.closure.from[0], view.closure.from[1]);
      include(view.closure.to[0], view.closure.to[1]);
    }
    if (view.show?.footprints && !inset) {
      for (const s of view.strides ?? []) {
        include(s.from[0], s.from[1]);
        include(s.to[0], s.to[1]);
      }
    }
    const spanX = Math.max(MAP.minSpanM, maxX - minX), spanY = Math.max(MAP.minSpanM, maxY - minY);
    const padX = inset ? Math.min(MAP.insetPadPx, plotW / 4) : plotW * MAP.marginX;
    const padY = inset ? Math.min(MAP.insetPadPx, plotH / 4) : plotH * MAP.marginY;
    const targetScale = Math.max(0.01, Math.min((plotW - 2 * padX) / spanX, (plotH - 2 * padY) / spanY));
    const targetX = (minX + maxX) / 2, targetY = (minY + maxY) / 2;
    if (!lastFit || lastFit.inset !== inset || lastFit.w !== w || lastFit.h !== h) {
      lastFit = { u: targetX, v: targetY, k: targetScale, inset, w, h };
    }
    const fit = lastFit;
    const ease = -Math.expm1(-Math.max(dt, 0) / MAP.fitTimeS);
    fit.u += (targetX - fit.u) * ease;
    fit.v += (targetY - fit.v) * ease;
    fit.k += (targetScale - fit.k) * ease;
    // Keep a new point inside the frame while the camera eases toward its roomier fit.
    const edgeX = Math.max(maxX - fit.u, fit.u - minX, 0.001);
    const edgeY = Math.max(maxY - fit.v, fit.v - minY, 0.001);
    const k = Math.min(fit.k, (plotW - padX) / (2 * edgeX), (plotH - padY) / (2 * edgeY));
    const ox = left + plotW / 2 - fit.u * k, oy = top + plotH / 2 + fit.v * k;
    const pos = ([wx, wy]) => [ox + k * ((wx - originX) * hx + (wy - originY) * hy),
      oy - k * ((wy - originY) * hx - (wx - originX) * hy)];
    const circle = (p, r, color) => dotAt(ctx, p[0], p[1], r, color);

    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.roundRect(left, top, plotW, plotH, inset ? MAP.radiusPx : 3);
    if (inset) { ctx.fillStyle = P.sceneChip; ctx.fill(); }
    ctx.strokeStyle = withAlpha(P.muted, inset ? 0.38 : 0.21);
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.clip();

    const majorM = mapGridMetres((inset ? MAP.insetMajorPx : MAP.majorPx) / k);
    const spacing = majorM * k;
    function grid(step, color) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.beginPath();
      const x0 = left + ((ox - left) % step + step) % step;
      const y0 = top + ((oy - top) % step + step) % step;
      for (let xx = x0; xx < right; xx += step) {
        const crisp = Math.floor(xx) + 0.5;
        ctx.moveTo(crisp, top); ctx.lineTo(crisp, bottom);
      }
      for (let yy = y0; yy < bottom; yy += step) {
        const crisp = Math.floor(yy) + 0.5;
        ctx.moveTo(left, crisp); ctx.lineTo(right, crisp);
      }
      ctx.stroke();
    }
    if (!inset) grid(spacing / 2, withAlpha(P.muted, 0.074));
    grid(spacing, withAlpha(P.muted, inset ? 0.13 : 0.15));

    // Arrays can change in place after a ZUPT. Read the latest samples and emit only pixel-sized moves.
    function trace(path, color, isGhost) {
      const [first, end] = pathRange(path);
      if (first === end) return;
      const arrowheads = [];
      ctx.beginPath();
      let lastX, lastY, untilArrow = MAP.arrowGapPx / 2;
      for (let i = first; i < end; i++) {
        const u = path.px[i] - originX, v = path.py[i] - originY;
        const tx = ox + k * (u * hx + v * hy), ty = oy - k * (v * hx - u * hy);
        if (i === first) {
          ctx.moveTo(tx, ty);
        } else {
          const dx = tx - lastX, dy = ty - lastY;
          if (i !== end - 1 && dx * dx + dy * dy < MAP.pixelStep ** 2) continue;
          ctx.lineTo(tx, ty);
          if (!isGhost && !inset) {
            const len = Math.hypot(dx, dy);
            for (; untilArrow < len; untilArrow += MAP.arrowGapPx) {
              arrowheads.push([lastX + dx * untilArrow / len, lastY + dy * untilArrow / len, dx / len, dy / len]);
            }
            untilArrow -= len;
          }
        }
        lastX = tx; lastY = ty;
      }
      ctx.strokeStyle = isGhost ? withAlpha(color, 0.7) : color;
      ctx.lineWidth = inset ? 1.8 : 2.3;
      if (isGhost) ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = color;
      ctx.beginPath();
      for (const [ax, ay, dx, dy] of arrowheads) {
        const r = MAP.arrowSizePx;
        ctx.moveTo(ax + dx * r, ay + dy * r);
        ctx.lineTo(ax - dx * r - dy * r, ay - dy * r + dx * r);
        ctx.lineTo(ax - dx * r + dy * r, ay - dy * r - dx * r);
        ctx.closePath();
      }
      ctx.fill();
    }
    if (ghost?.path) trace(ghost.path, ghostInk, true);
    trace(main, P.sceneAccent, false);

    const occupied = inset ? [] : [[left + 8, bottom - 37, left + spacing + 16, bottom - 8]];
    function shoeAt(p, toe, q, isPrint, active, ghostShoe = false) {
      const anchor = pos(p);
      const factor = Math.max(isPrint ? MAP.printMinPxPerM : MAP.shoeMinPxPerM, k);
      const side = [-toe[1], toe[0], 0];
      const ahead = [toe[0], toe[1], 0];
      const bx = q ? qrot(q, ahead) : ahead, by = q ? qrot(q, side) : side;
      const bz = q ? qrot(q, [0, 0, S.floor]) : [0, 0, 0];
      const dx = v => factor * (v[0] * hx + v[1] * hy);
      const dy = v => factor * (v[0] * hy - v[1] * hx);
      const at = (a, b) => [anchor[0] + dx(bz) + a * dx(bx) + b * dx(by),
        anchor[1] + dy(bz) + a * dy(bx) + b * dy(by)];
      const color = ghostShoe ? ghostInk : isPrint ? (active ? P.sceneStance : P.muted) : P.ink;
      ctx.beginPath();
      SHOE.outline.forEach(([a, b], i) => {
        const v = at(a, b);
        if (i) ctx.lineTo(...v); else ctx.moveTo(...v);
      });
      ctx.closePath();
      ctx.fillStyle = isPrint || ghostShoe ? P.sceneChip : color;
      ctx.fill();
      ctx.strokeStyle = isPrint ? withAlpha(color, active ? 0.95 : 0.65) : color;
      ctx.lineWidth = isPrint ? 1 : 1.3;
      ctx.stroke();
      if (isPrint) return;
      if (!ghostShoe) {
        const collar = at(-0.064, 0);
        circle(collar, Math.min(3.5, factor * 0.016), P.sceneChip);
        circle(anchor, Math.min(4, factor * 0.017), P.sceneAccent);
      }
      const corners = [at(-0.12, 0.055), at(-0.12, -0.055), at(0.15, 0.055), at(0.15, -0.055)];
      occupied.push([Math.min(...corners.map(a => a[0])), Math.min(...corners.map(a => a[1])),
        Math.max(...corners.map(a => a[0])), Math.max(...corners.map(a => a[1]))]);
    }
    if (!inset && view.show?.footprints) {
      let previous;
      for (const stride of view.strides ?? []) {
        const sx = stride.to[0] - stride.from[0], sy = stride.to[1] - stride.from[1];
        const length = Math.hypot(sx, sy);
        const toe = length ? [sx / length, sy / length] : [hx, hy];
        if (stride.active || !previous || previous[0] !== stride.from[0] || previous[1] !== stride.from[1]) {
          shoeAt(stride.from, toe, null, true, stride.active);
        }
        shoeAt(stride.to, toe, null, true, stride.active);
        previous = stride.to;
      }
    }
    const connector = (a, b, color) => segment(ctx, a, b, color, 1.25, [4, 4]);
    const here = pos(footPoint);
    const otherFoot = ghost?.foot;
    if (otherFoot) {
      const other = pos(otherFoot.p);
      if (inset) circle(other, MAP.dotRadius, ghostInk);
      else {
        shoeAt(otherFoot.p, otherFoot.toe ?? [hx, hy], otherFoot.qFoot, false, false, true);
        connector(here, other, withAlpha(ghostInk, 0.68));
      }
    }
    const closure = view.closure;
    if (closure && !inset) connector(pos(closure.from), pos(closure.to), P.lin);

    const [first, end] = pathRange(main);
    const marks = [...(view.marks ?? [])];
    if (end > first) {
      if (!marks.some(m => m.kind === 'start')) marks.push({ p: [main.px[first], main.py[first]], kind: 'start' });
      if (end > first + 1 && !marks.some(m => m.kind === 'end')) {
        marks.push({ p: [main.px[end - 1], main.py[end - 1]], kind: 'end' });
      }
    }
    for (const mark of marks) {
      const at = pos(mark.p);
      const r = inset ? 2.7 : 4;
      if (!inset) occupied.push([at[0] - r, at[1] - r, at[0] + r, at[1] + r]);
      circle(at, r + 1, P.sceneChip);
      circle(at, r, mark.kind === 'start' ? P.sceneStance : P.sceneAccent);
      if (mark.kind === 'start') circle(at, r * 0.54, P.sceneChip);
    }
    if (inset) {
      circle(here, MAP.dotRadius + 2, P.sceneChip);
      circle(here, MAP.dotRadius, view.foot ? P.sceneAccent : P.muted);
    } else {
      ctx.globalAlpha = view.foot ? 1 : 0.6;
      shoeAt(footPoint, view.foot?.toe ?? [hx, hy], view.foot?.qFoot, false, false);
      ctx.globalAlpha = 1;
    }

    // Keep the leaders attached at the measured coordinates when two marks coincide at the end of a loop.
    function tag(text, at, color, below, beside = false) {
      if (!text || inset) return;
      ctx.font = `600 11px ${FONT}`;
      const tw = Math.min(plotW - 12, ctx.measureText(text).width + 18), th = MAP.labelHeight;
      if (tw <= 0) return;
      const side = below ? 1 : -1;
      const candidates = [[0, side * 29], [0, -side * 29], [tw / 2 + 16, side * 16],
        [-tw / 2 - 16, side * 16], [0, side * 57], [0, -side * 57], [tw / 2 + 16, -side * 38]];
      // A near-vertical closure needs its value beside the segment, clear of both landings.
      if (beside) candidates.unshift([-tw / 2 - 12, 0], [tw / 2 + 12, 0],
        [-tw / 2 - 25, 0], [tw / 2 + 25, 0]);
      for (const [offX, offY] of candidates) {
        const tx = Math.max(left + 6, Math.min(right - 6 - tw, at[0] + offX - tw / 2));
        const ty = Math.max(top + 6, Math.min(bottom - 6 - th, at[1] + offY - th / 2));
        if (occupied.some(([a, b, c, d]) => tx < c + 3 && tx + tw > a - 3 && ty < d + 3 && ty + th > b - 3)) continue;
        occupied.push([tx, ty, tx + tw, ty + th]);
        ctx.beginPath(); ctx.moveTo(...at);
        ctx.lineTo(Math.max(tx + 5, Math.min(tx + tw - 5, at[0])), Math.max(ty, Math.min(ty + th, at[1])));
        ctx.strokeStyle = withAlpha(color, 0.62); ctx.lineWidth = 1; ctx.stroke();
        ctx.beginPath(); ctx.roundRect(tx, ty, tw, th, th / 2);
        ctx.fillStyle = P.sceneChip; ctx.fill(); ctx.strokeStyle = withAlpha(color, 0.45); ctx.stroke();
        ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(text, tx + tw / 2, ty + th / 2 + 0.5, tw - 8);
        break;
      }
    }
    if (closure) {
      const a = pos(closure.from), b = pos(closure.to);
      const beside = Math.abs(b[1] - a[1]) > Math.abs(b[0] - a[0]);
      tag(closure.label, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], P.lin, false, beside);
    }
    for (const m of marks) tag(m.label, pos(m.p), m.kind === 'start' ? P.sceneStance : P.sceneAccent, m.kind === 'start');
    if (otherFoot) {
      const other = pos(otherFoot.p);
      tag(ghost.label, [(here[0] + other[0]) / 2, (here[1] + other[1]) / 2], ghostInk, true);
    }
    if (!inset) {
      const barX = left + 12, barY = bottom - 12;
      ctx.lineWidth = 1.5; ctx.strokeStyle = P.muted;
      ctx.beginPath(); ctx.moveTo(barX, barY - MAP.barHeight); ctx.lineTo(barX, barY);
      ctx.lineTo(barX + spacing, barY); ctx.lineTo(barX + spacing, barY - MAP.barHeight); ctx.stroke();
      ctx.font = `600 11px ${FONT}`; ctx.fillStyle = P.muted;
      ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
      ctx.fillText(`${Number(majorM.toPrecision(4))} m`, barX, barY - MAP.barHeight - 2);
    }
    ctx.restore();
  }
  return { draw, reset() { lastFit = null; } };
}
