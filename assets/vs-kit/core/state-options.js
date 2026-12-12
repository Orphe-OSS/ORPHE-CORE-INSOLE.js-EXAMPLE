// Optional viewer adapters for states verified in these kit modules. The generic
// command input remains available for modules that do not declare a schema.
const option = (key, ja, en, type, value, extra = {}) => ({ key, label: { ja, en }, type, default: value, ...extra });
const range = (key, ja, en, value, min, max, step) => option(key, ja, en, 'range', value, { min, max, step });
const bool = (key, ja, en, value) => option(key, ja, en, 'boolean', value);
const text = (key, ja, en, value) => option(key, ja, en, 'text', value, { maxLength: 64 });
const character = [range('cadence', 'テンポ（歩/分）', 'Cadence (steps/min)', 160, 0, 300, 5), range('speed', '移動速度', 'Travel speed', 3, 0, 12, .1), range('jumpHeight', 'ジャンプの高さ', 'Jump height', .45, .05, 1.4, .05), bool('autoMove', '前へ進む', 'Move forward', false)];
export function stateOptions(id) {
  if (['character-athlete', 'character-official', 'character-robot', 'character-mascot', 'character-rival-hologram'].includes(id)) return character;
  if (id === 'character-crowd-person') return [option('pose', '姿勢', 'Pose', 'select', 'standing', { choices: ['standing', 'seated', 'cheering', 'wave'] })];
  if (id === 'env-crowd') return [range('excitement', '応援の強さ', 'Excitement', .5, 0, 1, .05), bool('wave', 'ウェーブ', 'Wave', false)];
  if (/^env-light-(?!beams)/.test(id)) return [range('intensity', '照明の倍率', 'Intensity multiplier', 1, 0, 4, .1)];
  if (id === 'env-light-beams') return [range('intensity', '光の濃さ', 'Beam opacity', .1, 0, .25, .01)];
  if (id === 'env-ground-fog') return [range('density', '霧の濃さ', 'Fog density', .2, 0, .6, .02)];
  if (id === 'env-camera-flashes') return [range('intensity', 'フラッシュの強さ', 'Flash intensity', .5, 0, 1, .05)];
  if (['env-weather', 'env-particles'].includes(id)) return [bool('running', '動かす', 'Running', true)];
  if (['prop-scoreboard', 'prop-led-screen'].includes(id)) return [text('text', '表示する文字', 'Display text', 'ORPHE'), range('timer', 'タイマー開始秒', 'Timer start seconds', 0, 0, 600, 1), bool('running', 'タイマーを動かす', 'Run timer', false)];
  if (['prop-hurdle', 'prop-high-jump'].includes(id)) return [bool('knocked', '倒す', 'Knocked down', false)];
  if (id === 'prop-finish-tape') return [bool('broken', 'テープを切る', 'Break tape', false)];
  if (id === 'prop-countdown-lights') return [range('count', 'カウント（0でGO）', 'Count (0 is GO)', 3, 0, 3, 1)];
  if (id === 'prop-camera-crane') return [range('pan', '旋回角（ラジアン）', 'Pan (radians)', 0, -Math.PI, Math.PI, .1)];
  if (id === 'prop-checkpoint-ring') return [bool('active', '表示', 'Visible', true), bool('collected', '取得する', 'Collected', false)];
  return [];
}
