// Read the gait page's CSS colours for the canvas plots and the shoe. Switching the theme
// refreshes this palette before the next frame.

export const THEMES = Object.freeze(['dark', 'light']);

const NAMES = {
  ink: '--ink', muted: '--muted', acc: '--acc', lin: '--lin', onAccent: '--on-accent',
  grid: '--plot-grid', baseline: '--plot-baseline',
  guideText: '--guide-text',
  sceneAccent: '--scene-accent', sceneStance: '--ok', sceneGhost: '--scene-ghost',
  sceneChip: '--scene-chip', scenePaper: '--scene-paper', sceneFloor: '--scene-floor',
  sceneGrid: '--scene-grid', sceneShadow: '--scene-shadow',
  shoeRubber: '--shoe-rubber', shoeFoam: '--shoe-foam', shoeUpper: '--shoe-upper',
  shoePanel: '--shoe-panel', shoeLace: '--shoe-lace', shoeCore: '--shoe-core',
};

let colours = null;

function read() {
  const style = getComputedStyle(document.documentElement);
  const get = (name) => style.getPropertyValue(name).trim();
  const out = { axis: [get('--axis-x'), get('--axis-y'), get('--axis-z')] };
  for (const [key, name] of Object.entries(NAMES)) out[key] = get(name);
  return out;
}

/** The colours of the current theme: { axis: [x, y, z], acc, lin, ink, muted, onAccent, grid, … }. */
export function palette() {
  colours ??= read();
  return colours;
}

/** @param {string} name one of THEMES (anything else means dark) */
export function applyTheme(name) {
  const theme = THEMES.includes(name) ? name : 'dark';
  document.documentElement.dataset.theme = theme;
  colours = read();
  return theme;
}

/** '#rrggbb' → 'rgba(r, g, b, alpha)' */
export function withAlpha(hex, alpha) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

// --part inherits from the lesson section. Read its resolved value on the canvas, since
// reading it on :root would ignore section changes. A theme switch replaces the base palette.
const sceneColors = new WeakMap();

/** Resolve the chapter accent on this canvas and reuse it until the theme or lesson changes. */
export function scenePalette(canvas) {
  const base = palette(), section = document.body.dataset.section;
  const cached = sceneColors.get(canvas);
  if (cached?.base === base && cached.section === section) return cached.colors;
  const part = getComputedStyle(canvas).getPropertyValue('--part').trim();
  const colors = { ...base, sceneAccent: /^#[\da-f]{6}$/i.test(part) ? part : base.sceneAccent };
  sceneColors.set(canvas, { base, section, colors });
  return colors;
}
