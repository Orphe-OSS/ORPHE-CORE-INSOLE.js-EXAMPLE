// course.js — コース定義と地形の高さ関数。
//
// THREE にも DOM にも依存しない純粋なロジック。ルール（sim.js）・デモ AI（ai.js）・
// 見た目（world.js）が同じ関数を使うので、「見えている雪面」と「判定に使う雪面」がずれない。
//
// 座標: x = 右が +、y = 上が +、進行方向は -z。コース上の位置は s = -z [m]（スタート = 0）。
// コースの中心線は cx(s) で左右にゆるく蛇行する。ゲート・キッカーは中心線からのオフセットで置く。

const DEG = Math.PI / 180;

export const PISTE_HALF = 15;   // 圧雪バーンの半幅 [m]
export const SOFT_EDGE = 20;    // ここから外は深雪で減速する
export const WALL = 26;         // 中心線からこれ以上は外に出られない（林の手前）
export const G_AIR = 15.5;      // 空中の重力 [m/s^2]。現実より強めにして滞空を 1.2〜2.3 秒に収める

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- noise（見た目と判定で共通の決定的ノイズ）
function hash2(ix, iy) {
  let h = (ix * 374761393 + iy * 668265263) | 0;
  h = (h ^ (h >>> 13)) * 1274126177 | 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function noise2(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y);
  let fx = x - ix, fy = y - iy;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy), b = hash2(ix + 1, iy), c = hash2(ix, iy + 1), d = hash2(ix + 1, iy + 1);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy; // 0..1
}
export function fbm2(x, y, oct = 4) {
  let a = 0.5, s = 0, n = 0;
  for (let i = 0; i < oct; i++) { s += a * noise2(x, y); n += a; x = x * 2.03 + 17.1; y = y * 2.03 - 9.7; a *= 0.5; }
  return s / n; // 0..1
}

/** バーンの外の土手の高さ（d = バーンの端からの距離）。world.js の遠景も同じ式を使う。 */
export const bank = (d) => (0.012 * d * d) / (1 + 0.06 * d);

/** 制御点 [s, v] を smoothstep でつなぐ（各制御点で傾き 0）。 */
function curve(points) {
  return (s) => {
    if (s <= points[0][0]) return points[0][1];
    for (let i = 1; i < points.length; i++) {
      if (s <= points[i][0]) {
        const [s0, v0] = points[i - 1], [s1, v1] = points[i];
        return lerp(v0, v1, smoothstep(s0, s1, s));
      }
    }
    return points[points.length - 1][1];
  };
}

// ---------------------------------------------------------------- キッカーの形
const KICKER_SIZES = {
  M: { Hp: 0.8, Hk: 2.0, ramp: 12, table: 8, land: 22, halfW: 5.0, mult: 1.0, label: 'KICKER' },
  L: { Hp: 1.2, Hk: 3.0, ramp: 14, table: 10, land: 27, halfW: 5.5, mult: 1.2, label: 'BIG KICKER' },
  XL: { Hp: 1.8, Hk: 4.3, ramp: 17, table: 13, land: 36, halfW: 6.5, mult: 1.5, label: 'BIG AIR' },
};
const LIP_DROP = 1.0;   // リップの先で落ちる高さ（テーブルはリップより低い）
const LIP_WALL = 0.9;   // その落差をつける距離

function makeKicker(lip, size, index) {
  const k = { ...KICKER_SIZES[size], size, lip, index };
  k.s0 = lip - k.ramp;            // ランプの始まり
  k.app0 = k.s0 - 26;             // アプローチの盛り上がりの始まり
  k.tableEnd = lip + k.table;
  k.landEnd = k.tableEnd + k.land;
  k.top = k.Hp + k.Hk;            // リップの高さ（基準斜面から）
  return k;
}
/** キッカー k が基準斜面に足す高さ。dx = キッカー中心からの横ずれ。 */
function kickerAdd(k, dx, s) {
  if (s < k.app0 || s > k.landEnd) return 0;
  const ax = Math.abs(dx);
  let hgt, half;
  if (s < k.s0) {                       // アプローチ: ゆるく盛り上がる
    hgt = k.Hp * smoothstep(k.app0, k.s0, s); half = k.halfW + 5;
  } else if (s <= k.lip) {              // ランプ: 2 次曲線で立ち上がる
    const t = (s - k.s0) / k.ramp;
    hgt = k.Hp + k.Hk * t * t; half = k.halfW;
    // ランプの外側はアプローチの高さの台が続く
    const side = k.Hp * (1 - smoothstep(k.halfW + 5, k.halfW + 9, ax));
    const w = 1 - smoothstep(half, half + 1.6, ax);
    return side + (hgt - k.Hp) * w;
  } else if (s < k.lip + LIP_WALL) {    // リップの壁
    const t = (s - k.lip) / LIP_WALL;
    const inner = k.top - LIP_DROP * smoothstep(0, 1, t);
    const w = 1 - smoothstep(k.halfW, k.halfW + 1.6, ax);
    const outer = k.top - LIP_DROP;
    hgt = lerp(outer, inner, w); half = k.halfW + 5;
    return hgt * (1 - smoothstep(half, half + 4, ax));
  } else if (s <= k.tableEnd) {         // テーブル
    hgt = k.top - LIP_DROP; half = k.halfW + 5;
  } else {                              // ランディング: テーブルから基準斜面へ
    hgt = (k.top - LIP_DROP) * (1 - smoothstep(k.tableEnd - 2, k.landEnd, s)); half = k.halfW + 5;
  }
  return hgt * (1 - smoothstep(half, half + 4, ax));
}

// ---------------------------------------------------------------- コース本体
/**
 * fast = true で短いコース（デモの早回し・動作確認用）。
 * 返り値の height(x, s) が雪面の高さ。|x - cx(s)| が 60 m 程度までは判定にも見た目にも使える。
 */
export function buildCourse({ fast = false } = {}) {
  let slopePts, cxPts, gateDefs, kickerDefs, finish, sections;
  if (!fast) {
    slopePts = [
      [-300, 2], [-80, 4], [-12, 8], [12, 27], [50, 21], [100, 14.5], [420, 13.5],
      [452, 10.5], [504, 10.5], [520, 15], [600, 14.5], [880, 14],
      [902, 11], [934, 11], [950, 15], [1010, 13], [1028, 11], [1054, 11], [1070, 15.5], [1140, 15],
      [1400, 14], [1424, 11.5], [1474, 11.5], [1494, 19], [1560, 12], [1600, 5], [1680, 0], [1900, -4],
    ];
    cxPts = [[-400, 0], [0, 0], [260, -18], [500, 0], [760, 20], [930, 6], [1050, 6], [1260, -18], [1470, 0], [2200, 0]];
    // ゲートは [s, 中心線からのオフセット]。実際に横へ動く量は「オフセットの差 + 中心線 cx の蛇行ぶん」になる。
    // 蛇行と同じ向きに振るゲートは、オフセットが同じでも横移動が大きくなる（2026-12 実機レビュー: 青と赤の間隔が広くて
    // 届かないときがある）。いちばん広かった組だけ内側に寄せ、連続するゲートの横移動を 16 m 以下にそろえた
    // （変更前の最大 19.9 m → 15.9 m。確認は node で gates[i].x - gates[i-1].x を見る）。
    gateDefs = [
      // SLALOM A — 幅広でゆったり
      [112, -4.5], [156, 5.5], [200, -5.5], [244, 6.5], [288, -5.5], [332, 6], [376, -6], [416, 4],
      // SLALOM B — 間隔が詰まる
      [600, 5], [640, -5.5], [680, 5], [720, -7], [760, 6], [800, -6.5], [840, 5.5],
      // SLALOM C — 高速
      [1150, -6.5], [1195, 6], [1240, -5], [1285, 7.5], [1330, -6.5], [1372, 3.5],
    ];
    kickerDefs = [[500, 'M'], [930, 'L'], [1050, 'M'], [1470, 'XL']];
    finish = 1590;
    sections = [
      { name: 'SLALOM', ja: 'スラローム', from: 90, to: 420 },
      { name: 'KICKER', ja: 'キッカー', from: 440, to: 560 },
      { name: 'SLALOM', ja: 'スラローム', from: 580, to: 850 },
      { name: 'JUMP LINE', ja: '連続キッカー', from: 880, to: 1110 },
      { name: 'SLALOM', ja: 'スラローム', from: 1130, to: 1390 },
      { name: 'BIG AIR', ja: 'ビッグエア', from: 1410, to: 1540 },
    ];
  } else {
    slopePts = [
      [-300, 2], [-80, 4], [-12, 8], [12, 27], [50, 21], [90, 14.5], [150, 14],
      [170, 10.5], [204, 10.5], [220, 15.5], [262, 13], [276, 11.5], [324, 11.5], [344, 19], [400, 12], [440, 5], [520, 0], [760, -4],
    ];
    cxPts = [[-400, 0], [0, 0], [110, -8], [200, 0], [320, 0], [2200, 0]];
    gateDefs = [[64, -4.5], [100, 5.5], [136, -3.5]];
    kickerDefs = [[200, 'M'], [320, 'XL']];
    finish = 430;
    sections = [
      { name: 'SLALOM', ja: 'スラローム', from: 50, to: 160 },
      { name: 'KICKER', ja: 'キッカー', from: 170, to: 250 },
      { name: 'BIG AIR', ja: 'ビッグエア', from: 270, to: 390 },
    ];
  }

  const slopeDeg = curve(slopePts);
  const cx = curve(cxPts);
  const sMin = -300, sMax = finish + 330;

  // 基準斜面の高さ: 勾配を 1 m 刻みで積分しておく
  const N = Math.ceil(sMax - sMin) + 2;
  const table = new Float32Array(N);
  let zeroIdx = Math.round(-sMin);
  for (let i = 1; i < N; i++) {
    const s = sMin + i - 0.5;
    table[i] = table[i - 1] - Math.tan(slopeDeg(s) * DEG);
  }
  const y0 = table[zeroIdx];
  for (let i = 0; i < N; i++) table[i] -= y0;
  function baseY(s) {
    const f = clamp(s - sMin, 0, N - 1.001);
    const i = Math.floor(f);
    return lerp(table[i], table[i + 1], f - i);
  }

  const kickers = kickerDefs.map(([lip, size], i) => {
    const k = makeKicker(lip, size, i);
    k.x = cx(lip);
    return k;
  });
  const gates = gateDefs.map(([s, off], i) => ({
    index: i, s, x: cx(s) + off, off, half: 4.0,
    color: i % 2 === 0 ? 'red' : 'blue',
    turn: off < 0 ? -1 : 1,
  }));

  /** 雪面の高さ。 */
  function height(x, s) {
    const c = cx(s);
    const dx = x - c;
    const ax = Math.abs(dx);
    let h = baseY(s);
    // バーンの外は土手のように少しずつ上がる
    const d = ax - PISTE_HALF;
    if (d > 0) h += bank(d);
    // うねり: バーン上はごく小さく、外は新雪のコブ
    const off = smoothstep(PISTE_HALF - 2, PISTE_HALF + 9, ax);
    h += (noise2(x * 0.09 + 31.7, s * 0.055) - 0.5) * 0.22 * (1 - off * 0.5);
    if (off > 0) h += (fbm2(x * 0.11, s * 0.11 + 5.3, 3) - 0.5) * 1.5 * off;
    for (const k of kickers) h += kickerAdd(k, x - k.x, s);
    return h;
  }
  /** 進行方向（+s）の雪面の傾き dy/ds。下りはマイナス。 */
  function slopeS(x, s, e = 0.6) { return (height(x, s + e) - height(x, s - e)) / (2 * e); }
  function slopeX(x, s, e = 0.6) { return (height(x + e, s) - height(x - e, s)) / (2 * e); }

  return {
    fast, finish, sMin, sMax, gates, kickers, sections,
    cx, baseY, height, slopeS, slopeX,
    slopeDeg,
    startS: 0,
  };
}
