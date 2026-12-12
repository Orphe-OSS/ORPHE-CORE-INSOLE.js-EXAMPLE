// Instruments are built once per lesson. The page supplies a live frame or a sample at the
// replay cursor. The slower, roughly 10 Hz updates keep numbers and plot labels easy to read.
import { TARGETS, countsLanding } from './missions.js';
import { ZUPT_DEFAULTS } from './zupt.js';
import { clamp } from './vec.js';
import { drawCorrection, drawPhases, drawProfile, drawTilt, plotCanvas, positionError } from './plots.js';

const TUNING = Object.freeze({
  thresholdMin: 3, // °/s. A very low gate misses quiet moments in a real stride.
  thresholdMax: 500, // °/s. This admits much of a moving foot's rotation.
  sliderTicks: 1000, // Give the logarithmic threshold slider smooth pointer travel.
  tiltMax: 3, // degrees. Even a small tilt causes several metres of drift.
  tiltStep: 0.1, // degrees per keyboard step
});
const DASH = '–';
const number = (v, digits = 0) => Number.isFinite(v) ? v.toFixed(digits) : DASH;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function put(node, text) {
  if (node.textContent !== text) node.textContent = text;
}

function tiles(parent, count = 2) {
  const root = el('div', 'tiles gait-tiles');
  root.dataset.columns = String(count);
  parent.append(root);
  return (label, unit = '') => {
    const card = el('div', 'tile');
    const value = el('b', '', DASH), sub = el('small', 'gait-tile-sub');
    card.append(el('span', '', label), value, el('i', '', unit), sub);
    root.append(card);
    return (text, hint = '') => {
      put(value, text);
      put(sub, hint);
    };
  };
}

function readout(label, unit) {
  const root = el('div', 'readout big');
  const value = el('b', 'readout-value', DASH), sub = el('span', 'readout-sub');
  root.append(el('span', 'readout-label', label), value, el('span', 'readout-unit', unit), sub);
  return { root, value, sub };
}

function legend(parent, series) {
  const row = el('div', 'gait-plot-legend');
  for (const [name, color, dashed] of series) {
    const key = el('span'), swatch = el('i');
    swatch.style.setProperty('--swatch', 'var(--' + color + ')');
    if (dashed) swatch.className = 'dashed';
    key.append(swatch, document.createTextNode(name));
    row.append(key);
  }
  parent.append(row);
}

function headedPlot(root, title) {
  const canvas = plotCanvas(title);
  root.append(el('div', 'gait-caption', title), canvas);
  return canvas;
}

// The track is logarithmic for angular speed: a few degrees/s spans enough pixels to explore
// missing still periods. The output, marker and accessible value all use physical units.
function slider(root, t, option, onInput, def = ZUPT_DEFAULTS[option]) {
  const log = option === 'gyroThresholdDps';
  const min = log ? TUNING.thresholdMin : 0, max = log ? TUNING.thresholdMax : TUNING.tiltMax;
  const unit = log ? ' °/s' : '°', digits = log ? 0 : 1;
  const encode = value => log ? Math.round(Math.log(value / min) / Math.log(max / min) * TUNING.sliderTicks) : value;
  const decode = tick => log ? Math.round(min * (max / min) ** (tick / TUNING.sliderTicks)) : Number(tick);
  const format = value => number(value, digits) + unit;
  const block = el('div', 'gait-slider'), top = el('div', 'gait-slider-head');
  const label = el('label', '', t(log ? 'inst.threshold' : 'inst.tilt')), output = el('output');
  const track = el('div', 'gait-slider-track'), input = el('input');
  input.type = 'range';
  input.dataset.option = option;
  input.id = 'meter-' + option;
  input.min = String(log ? 0 : min);
  input.max = String(log ? TUNING.sliderTicks : max);
  input.step = String(log ? 1 : TUNING.tiltStep);
  label.htmlFor = input.id;
  output.setAttribute('for', input.id);
  top.append(label, output);
  const mark = el('i', 'gait-slider-tick');
  track.style.setProperty('--default-at', (100 * encode(def) / Number(input.max)) + '%');
  const bounds = el('div', 'gait-slider-bounds');
  const defButton = el('button', 'small ghost gait-slider-default', t('inst.default', { value: format(def) }));
  defButton.type = 'button';
  bounds.append(el('span', '', format(min)), defButton, el('span', '', format(max)));
  track.append(mark, input);
  block.append(top, track, bounds);
  root.append(block);
  function sync(value) {
    // Do not snap the thumb back to a different logarithmic tick during an active drag.
    if (decode(input.value) !== value) input.value = String(encode(value));
    const formatted = format(value);
    input.setAttribute('aria-valuetext', formatted);
    put(output, formatted);
  }
  function change(value) {
    sync(value);
    onInput({ [option]: value });
  }
  input.addEventListener('input', () => change(decode(input.value)));
  if (log) {
    // A single track tick can round back to the same integer at the low end. Arrow keys
    // always advance to a distinct physical value, even at 3 °/s.
    input.addEventListener('keydown', e => {
      const direction = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
      if (!direction) return;
      e.preventDefault();
      const v = decode(input.value);
      change(clamp(v + direction * Math.max(1, Math.round(v / 30)), min, max));
    });
  }
  defButton.addEventListener('click', () => change(def));
  sync(def);
  return sync;
}

function switcher(root, t, option, labels, onInput) {
  const group = el('div', 'segmented gait-switch');
  const buttons = labels.map((label, i) => {
    const button = el('button', 'seg', t('inst.' + label));
    button.type = 'button'; button.dataset.option = option; button.dataset.value = String(Boolean(i));
    button.addEventListener('click', () => onInput({ [option]: Boolean(i) }));
    group.append(button);
    return button;
  });
  root.append(group);
  return value => buttons.forEach((b, i) => {
    b.classList.toggle('selected', Boolean(i) === value);
    b.setAttribute('aria-pressed', String(Boolean(i) === value));
  });
}

/** Select the stride under the replay cursor. A lead-in shows the first stride for inspection. */
function strideAt(strides, index) {
  if (!strides.length) return null;
  if (index == null) return strides.at(-1);
  return strides.findLast(q => q.i0 <= index) ?? strides[0];
}

function stanceSwing(contactPct) {
  // Contact runs from heel strike to toe-off. The foot-flat interval is shorter.
  if (!Number.isFinite(contactPct)) return DASH;
  const contact = Math.round(contactPct);
  return contact + ' : ' + (100 - contact);
}

const meters = {
  a1(root, t) {
    const lamp = el('div', 'still-lamp');
    lamp.append(el('i'), el('strong', '', t('inst.still')));
    const hold = el('span', 'hold-time');
    lamp.append(hold); root.append(lamp);
    const tile = tiles(root);
    const acc = tile(t('inst.accMag'), 'G'), gyro = tile(t('inst.gyroMag'), '°/s');
    return ({ frame }) => {
      lamp.classList.toggle('on', Boolean(frame?.stance));
      const seconds = frame ? Math.min(TARGETS.standS, frame.stanceFor) : null;
      put(hold, t('inst.hold') + '  ' + number(seconds, 1) + ' / ' + TARGETS.standS + ' s');
      acc(number(frame?.accMag, 2)); gyro(number(frame?.gyroMag, 1));
    };
  },

  a2(root, t) {
    const count = readout(t('inst.landings'), '/ ' + TARGETS.walkStrides);
    const phase = el('span', 'gait-phase', DASH);
    count.sub.append(phase);
    const canvas = plotCanvas(t('inst.phaseStrip')); canvas.className = 'gait-phase-strip';
    const axis = el('div', 'gait-strip-axis');
    axis.append(el('span', '', t('inst.secondsAgo')), el('span', '', t('inst.now')));
    root.append(count.root, canvas, axis);
    return ({ frame, mission, index, reference, trail }) => {
      let n = mission?.info.strides ?? 0;
      if (index != null && reference) {
        n = reference.strides.filter(q => q.i1 <= index && countsLanding(q)).length;
      }
      put(count.value, String(n));
      put(phase, frame ? t(frame.stance ? 'inst.still' : 'inst.moving') : DASH);
      phase.classList.toggle('on', Boolean(frame?.stance));
      drawPhases(canvas, index == null ? trail : reference, frame?.t ?? 0);
    };
  },

  a3(root, t, hooks) {
    const adjust = slider(root, t, 'gyroThresholdDps', hooks.setOptions);
    const verdict = el('span', 'gait-verdict'), hint = el('p', 'inst-note gait-threshold-hint');
    root.append(verdict, hint);
    const tile = tiles(root), stops = tile(t('inst.stops'), t('inst.count')), distance = tile(t('inst.calculated'), 'm');
    return ({ walk, reference, verdict: rating }) => {
      const gate = walk.options.gyroThresholdDps;
      adjust(gate);
      let hintKey = null;
      if (gate === TUNING.thresholdMax && rating !== 'high') hintKey = 'inst.highGateHint';
      if (gate === TUNING.thresholdMin && rating !== 'low') hintKey = 'inst.lowGateHint';
      hint.hidden = !hintKey;
      if (hintKey) put(hint, t(hintKey));
      put(verdict, t('inst.' + rating)); verdict.dataset.verdict = rating;
      stops(number(walk.stances), t('inst.reference', { value: reference.stances }));
      distance(number(walk.distance, 2), t('inst.reference', { value: number(reference.distance, 2) + ' m' }));
    };
  },

  b1(root, t) {
    const delta = readout(t('inst.error'), 'm');
    delta.root.classList.add('drift-reading');
    const end = el('div', 'gait-end-error'), value = el('b');
    end.append(el('span', '', t('inst.endError')), value); root.append(delta.root, end);
    return ({ walk, reference, index }) => {
      put(delta.value, number(positionError(walk, reference, index ?? 0), 2));
      put(value, number(positionError(walk, reference, walk.n - 1), 2) + ' m');
    };
  },

  b2(root, t, hooks) {
    const adjust = slider(root, t, 'tiltErrorDeg', hooks.setOptions, hooks.tiltDefault);
    root.append(el('p', 'inst-note formula', t('inst.tiltFormula')));
    const canvas = headedPlot(root, t('inst.tiltPlot'));
    legend(root, [[t('inst.formula'), 'ink', true], [t('inst.computed'), 'lin']]);
    return ({ walk, plain, time }) => {
      adjust(walk.options.tiltErrorDeg);
      drawTilt(canvas, walk, plain, time, t);
    };
  },

  c1(root, t, hooks) {
    const select = switcher(root, t, 'zupt', ['zuptOff', 'zuptOn'], hooks.setOptions);
    const tile = tiles(root), distance = tile(t('inst.calculated'), 'm'), error = tile(t('inst.endError'), 'm');
    return ({ walk, reference }) => {
      select(walk.options.zupt); distance(number(walk.distance, 2));
      error(number(positionError(walk, reference, walk.n - 1), 2));
    };
  },

  c2(root, t, hooks) {
    const title = t('inst.correctionPlot');
    const header = el('div', 'correction-head');
    header.append(el('div', 'gait-caption', title));
    const select = switcher(header, t, 'dedrift', ['raw', 'fixed'], hooks.setOptions);
    const canvas = plotCanvas(title);
    canvas.classList.add('correction-plot');
    const table = el('table', 'stride-comparison');
    table.append(el('caption', 'gait-caption', t('inst.oneStride')));
    const headings = table.createTHead().insertRow();
    const values = table.createTBody().insertRow();
    for (const key of ['raw', 'fixed', 'change']) {
      const heading = el('th', '', t('inst.' + key));
      heading.scope = 'col';
      headings.append(heading);
      values.insertCell();
    }
    root.append(header, canvas, table);
    return ({ walk, raw, reference, time, index }) => {
      select(walk.options.dedrift);
      const fixedStride = strideAt(reference.strides.filter(q => !q.tiny), index);
      const rawStride = fixedStride && raw?.strides.find(q => q.i1 === fixedStride.i1);
      drawCorrection(canvas, raw, reference, rawStride, fixedStride, time, t, walk.options.dedrift);
      put(values.cells[0], number(rawStride?.length, 3) + ' m');
      put(values.cells[1], number(fixedStride?.length, 3) + ' m');
      const mm = rawStride && (fixedStride.length - rawStride.length) * 1000;
      put(values.cells[2], (mm > 0 ? '+' : '') + number(mm, 1) + ' mm');
    };
  },

  d1(root, t) {
    root.append(el('div', 'gait-caption', t('inst.lengths')));
    const bars = el('div', 'stride-bars');
    bars.setAttribute('role', 'list'); bars.setAttribute('aria-label', t('inst.lengths'));
    root.append(bars);
    const tile = tiles(root), avg = tile(t('inst.meanStride'), 'm'), distance = tile(t('inst.total'), 'm');
    let last = null, count = -1, active = -1;
    return ({ result, index, measuring, liveDistance }) => {
      const strides = result?.strides.filter(q => !q.tiny) ?? [];
      if (strides.at(-1) !== last || count !== strides.length) {
        const max = Math.max(0.1, ...strides.map(q => q.length));
        bars.replaceChildren(...strides.map((q, i) => {
          const item = el('div', 'stride-bar'); item.setAttribute('role', 'listitem');
          const value = number(q.length, 2);
          item.setAttribute('aria-label', t('inst.strideNo', { n: i + 1 }) + ', ' + value + ' m');
          item.style.setProperty('--length', (100 * q.length / max) + '%');
          item.append(el('b', '', value), el('i'), el('small', '', String(i + 1)));
          return item;
        }));
        last = strides.at(-1); count = strides.length; active = -1;
      }
      const cursor = strides.indexOf(strideAt(strides, index));
      if (cursor !== active) {
        bars.children[active]?.classList.remove('active');
        const current = bars.children[cursor];
        if (current) {
          current.classList.add('active');
          const left = current.offsetLeft, right = left + current.offsetWidth;
          if (right > bars.scrollLeft + bars.clientWidth) bars.scrollLeft = right - bars.clientWidth;
          else if (left < bars.scrollLeft) bars.scrollLeft = left;
        }
        active = cursor;
      }
      avg(number(result?.stats.length, 2));
      distance(number(result ? result.distance : measuring ? liveDistance : null, 2));
    };
  },

  d2(root, t) {
    const tile = tiles(root);
    const speed = tile(t('inst.speed'), 'm/s'), cadence = tile(t('inst.cadence'), t('inst.stepsMin'));
    const period = tile(t('inst.strideTime'), 's'), contact = tile(t('inst.stanceSwing'), '%');
    const table = el('table', 'gait-paces'), caption = el('caption', '', t('inst.paces'));
    const head = table.createTHead().insertRow();
    head.append(el('th'));
    for (const [label, unit] of [['speed', 'm/s'], ['length', 'm'], ['cadence', t('inst.stepsMin')]]) {
      const th = el('th', '', t('inst.' + label));
      th.scope = 'col'; th.append(el('small', '', unit)); head.append(th);
    }
    const body = table.createTBody();
    const rows = ['slowest', 'fastest'].map(key => {
      const row = body.insertRow(), th = el('th', '', t('inst.' + key)); th.scope = 'row'; row.append(th);
      const values = ['inst.speed', 'inst.length', 'inst.cadence'].map(label => {
        const td = row.insertCell();
        td.setAttribute('aria-label', t(label));
        return td;
      });
      return { label: th, values };
    });
    table.prepend(caption); root.append(table);
    return ({ result, paces }) => {
      const stats = result?.stats;
      const ms = stats?.speed;
      speed(number(ms, 2), Number.isFinite(ms) ? number(ms * 3.6, 1) + ' km/h' : '');
      cadence(number(stats?.cadence));
      period(number(stats?.strideS, 2));
      contact(stanceSwing(stats?.contactPct));
      const firstOnly = paces.slow && paces.slow === paces.fast;
      put(rows[0].label, t(firstOnly ? 'inst.firstWalk' : 'inst.slowest'));
      put(rows[1].label, firstOnly ? DASH : t('inst.fastest'));
      [paces.slow, firstOnly ? null : paces.fast].forEach((completed, i) => {
        const stats = completed?.stats;
        const values = [number(stats?.speed, 2), number(stats?.length, 2), number(stats?.cadence)];
        values.forEach((value, k) => put(rows[i].values[k], value));
      });
    };
  },

  d3(root, t, hooks) {
    // the lesson can be heard: the switch sits above the results, with one line on how to listen
    const sonify = el('div', 'gait-sonify'), button = el('button', 'small');
    button.type = 'button';
    const paint = () => {
      const on = hooks.sonify.enabled;
      put(button, t(on ? 'sonify.on' : 'sonify.off'));
      button.setAttribute('aria-pressed', String(on));
      sonify.classList.toggle('off', !on);
    };
    button.onclick = () => { hooks.sonify.toggle(); paint(); };
    paint();
    sonify.append(button, el('p', 'inst-note', t('sonify.hint')));
    root.prepend(sonify);
    const canvas = headedPlot(root, t('inst.profile'));
    const tile = tiles(root, 3), height = tile(t('inst.clearance'), 'cm'), strike = tile(t('inst.strike'), '°'), push = tile(t('inst.push'), '°');
    return ({ result }) => {
      drawProfile(canvas, result, t);
      const stride = result?.strides.findLast(q => !q.tiny);
      height(number(stride && stride.clearance * 100, 1));
      strike(number(stride?.strikeDeg, 1)); push(number(stride && Math.abs(stride.toeOffDeg), 1));
    };
  },

  d4(root, t) {
    const tile = tiles(root, 3), distance = tile(t('inst.total'), 'm'), gap = tile(t('inst.closure'), 'cm'), error = tile(t('inst.percentError'), '%');
    return ({ result, measuring, liveDistance }) => {
      const total = result?.distance;
      distance(number(result ? total : measuring ? liveDistance : null, 2));
      const closure = result && !result.limited ? result.closure : null;
      gap(number(closure == null ? null : 100 * closure, 1));
      error(number(total > 0 && closure != null ? 100 * closure / total : null, 1));
    };
  },

  d5(root, t) {
    const tile = tiles(root), length = tile(t('inst.length'), 'm'), speed = tile(t('inst.speed'), 'm/s');
    const cadence = tile(t('inst.cadence'), t('inst.stepsMin')), height = tile(t('inst.clearance'), 'cm');
    const code = el('pre', 'code');
    code.append(el('code', '', [
      'const { OrpheCoreInsole, coreProfile } = OrpheCoreInsoleJS;',
      'const profile = coreProfile();', 'const ble = new OrpheCoreInsole({ profile });',
      "ble.on('*', (sample) => {", '  const a = sample.converted_acc;  // G',
      '  const g = sample.converted_gyro; // °/s', '  if (a && g) console.log(a, g);', '});',
      "await ble.begin('SENSOR_VALUES');",
    ].join('\n')));
    const links = el('div', 'links');
    for (const [key, href] of [
      ['viewer', '../SENSOR-DASHBOARD/'],
      ['sdk', 'https://github.com/Orphe-OSS/ORPHE-CORE-INSOLE.js#readme'], ['examples', '../index.html'],
    ]) {
      const a = el('a', '', t('inst.' + key)); a.href = href; links.append(a);
    }
    root.append(el('div', 'gait-caption', t('inst.code')), code, links);
    return ({ result }) => {
      const stats = result?.stats;
      length(number(stats?.length, 2));
      speed(number(stats?.speed, 2));
      cadence(number(stats?.cadence));
      height(number(stats?.clearance == null ? null : stats.clearance * 100, 1));
    };
  },
};

/** Lab calculations and option visits belong to main, so a meter can never feed device data back
 * into the tracker. When the wearer has yet to record a walk, reveal the same prompt as the scene. */
export function createInstrument(name, root, t, hooks) {
  root.replaceChildren(); root.dataset.kind = name;
  if (!meters[name]) return () => {};
  const lab = ['a3', 'b1', 'b2', 'c1', 'c2'].includes(name);
  const prompt = el('p', 'gait-walk-prompt', t('scene.walk'));
  const body = el('div', 'gait-meter-body');
  const source = name.startsWith('d') ? el('div', 'gait-meter-source') : null;
  if (source) body.append(source);
  if (lab) root.append(prompt);
  root.append(body);
  const update = meters[name](body, t, hooks);
  let waiting;
  return view => {
    const empty = lab && (!view.walk || !view.reference);
    const changed = empty !== waiting;
    if (changed && lab) { prompt.hidden = !empty; body.hidden = empty; }
    waiting = empty;
    if (!empty && (view.slow || changed)) {
      if (source) {
        // A previous capture can still be available while the next walk is being measured.
        // The results of the walk before stay on screen while the next one is being measured: in the demo the
        // foot is walking most of the time, and a person coming back to the screen wants to compare.
        const result = view.reference;
        let label = '';
        if (view.measuring) {
          label = t(result ? 'inst.measuringPrevious' : 'inst.measuringNow', { m: number(view.liveDistance, 2) });
        } else if (result) {
          label = t(name === 'd5' ? 'inst.walkMeans' : 'inst.lastWalk');
          if (result.limited) label += ' · ' + t('inst.segment', { s: Math.round(result.duration) });
          if (name === 'd3') label += ' · ' + t('inst.newestStride');
        }
        source.hidden = !label;
        put(source, label);
        update({ ...view, result });
      } else update(view);
    }
  };
}
