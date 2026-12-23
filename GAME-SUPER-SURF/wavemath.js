// wavemath.js — 砕ける波の「形」だけを決める純粋な計算（three.js に依存しない）。
//
// 座標は「波と一緒に動く枠」で考える（main.js のゲーム座標と同じ）。
//   x … 波の稜線に沿う向き。サーファーは +x に進む。x = breakX が「カール（巻いているところ）の先頭」。
//   y … 上。0 が静かな海面。
//   z … 岸の向きが +z、沖が -z。波のフェイス（斜面）は +z 側を向く。
//
// 1 本の断面（x を固定した z-y 平面の曲線）は 2 枚のシートでできている。
//   シート A … 手前の平らな海 → トラフ → フェイス → リップの先端（チューブの内側の面）
//   シート B … リップの先端 → リップの外側 → 波の頂上 → 波の背中 → 沖の平らな海
// フェイスは楕円の弧。角度 φ は弧の一番下が 0、垂直の壁が 90°、チューブの天井が 180°、
// 落ちてくるリップが 270° 以降。どこまで巻いているか（Φ）で、うねり → 切り立った波 → チューブ が連続して変わる。
// メッシュ（wave.js）とサーファーの位置（main.js）は、同じこの関数を使う。

export const DEG = Math.PI / 180;
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
/** smoothstep。a > b でもよい（下り）。 */
export const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export const WP = {
  H0: 3.7,                 // ポケットでの波の高さ [m]
  W0: 2.4,                 // 稜線の基準位置（z = -W0 に壁が立つ）
  ZF: 48, ZB: 52,          // メッシュの手前・奥の端（z = +ZF 〜 -ZB）
  X0: -120, X1: 190,       // メッシュの左右の端
  PHI_SHOULDER: 36 * DEG,  // 肩（まだ砕けていないうねり）の最大斜度
  PHI_POCKET: 85 * DEG,    // ポケット（リップが出始める）
  PHI_MAX: 318 * DEG,      // リップが落ちきったところ
  X_SHOULDER: 36,          // カール先頭からこの距離より先は肩
  X_PITCH: 9,              // ここからリップが前に飛び出す
  X_LAND: -5,              // ここでリップが水面に届く
  PHI_RIDE_TOP: 104 * DEG, // サーファーが登れるいちばん上（u = 1）
  FLAT_LEN: 7,             // u < 0 のとき、ボトムの先の平らな海を 1 あたり何 m 進むか
};

export function makeWaveState() {
  return {
    grow: 1,      // 波の高さの倍率（沖から来るあいだ 0 → 1）
    breakX: 0,    // カールの先頭の x（パドル中は遠く左にある＝まだ砕けていない）
    tube: 3,      // チューブが開いている長さ [m]（これより後ろはスープ＝白波）
    time: 0,
  };
}

function hash(i) { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }
/** なめらかな 1 次元ノイズ（0..1） */
export function n1(x) { const i = Math.floor(x), f = x - i; const u = f * f * (3 - 2 * f); return hash(i) + (hash(i + 1) - hash(i)) * u; }

const mcurl = (p) => 1 - 0.12 * sstep(150 * DEG, 318 * DEG, p);

/** x の断面のパラメーター（どこまで巻いているか・高さ・崩れ具合）を o に入れる。 */
export function columnParams(x, S, o) {
  const xe = x - S.breakX;
  let phi;
  if (xe >= WP.X_PITCH) {
    phi = lerp(WP.PHI_SHOULDER, WP.PHI_POCKET, sstep(WP.X_SHOULDER, WP.X_PITCH, xe));
  } else {
    const k = clamp((WP.X_PITCH - xe) / (WP.X_PITCH - WP.X_LAND), 0, 1);
    phi = WP.PHI_POCKET + (WP.PHI_MAX - WP.PHI_POCKET) * Math.pow(k, 1.55);
  }
  // リップのふちを少し不ぞろいにする
  const rag = (n1(x * 0.85 + S.time * 1.2) - 0.5) * 2;
  phi += rag * 8 * DEG * sstep(80 * DEG, 125 * DEG, phi) * (1 - sstep(240 * DEG, 310 * DEG, phi));
  const fade = sstep(WP.X1, WP.X1 - 70, x) * sstep(WP.X0, WP.X0 + 45, x);
  const H = WP.H0 * S.grow * (0.5 + 0.5 * sstep(64, 5, xe)) * fade * (1 + 0.035 * Math.sin(x * 0.13 + S.time * 0.7));
  o.xe = xe; o.phi = phi; o.H = Math.max(H, 0.001);
  o.c = sstep(-S.tube, -S.tube - 4.5, xe);
  return o;
}

/** Φ と H から楕円の中心と半径を出す（d に入れる）。 */
export function derive(phi, H, d) {
  const yT = -0.07 * H * sstep(30 * DEG, 120 * DEG, phi);
  const top = Math.min(phi, Math.PI);
  const Ry = (H - yT) / (1 - mcurl(top) * Math.cos(top));
  const Rz = Ry * lerp(1.0, 1.25, sstep(100 * DEG, 220 * DEG, phi));
  d.phi = phi; d.H = H; d.yT = yT; d.Ry = Ry; d.Rz = Rz;
  d.zc = Rz * Math.sin(Math.min(phi, Math.PI / 2)) - WP.W0;
  d.yc = yT + Ry;
  d.tau0 = 0.07 * H + 0.04;
  return d;
}

export const NA_FLAT = 14, NA_ARC = 46, NB_LIP = 22, NB_BACK = 18;
export const NA = NA_FLAT + NA_ARC, NB = NB_LIP + NB_BACK, NP = NA + NB;

/**
 * 1 断面ぶんの点列を作る。outZ / outY は長さ NP（先頭 NA 個がシート A、残りがシート B）。
 * outPhi にはその点の φ（弧の上にない点は -1）を入れる。
 */
export function buildProfile(d, outZ, outY, outPhi, off = 0) {
  const { phi, H, yT, Ry, Rz, zc, yc } = d;
  // --- シート A: 手前の平らな海
  const rf = Math.max(1.6, 1.15 * H);
  for (let k = 0; k < NA_FLAT; k++) {
    const t = k / NA_FLAT;
    const z = zc + (WP.ZF - zc) * Math.pow(1 - t, 2.4);
    const e = (z - zc) / rf;
    outZ[off + k] = z;
    outY[off + k] = yT * Math.exp(-e * e) * (1 - sstep(WP.ZF - 12, WP.ZF, z));
    outPhi[off + k] = -1;
  }
  // --- シート A: フェイスの弧（0 → Φ）
  for (let k = 0; k < NA_ARC; k++) {
    const p = phi * (k / (NA_ARC - 1));
    const m = mcurl(p);
    outZ[off + NA_FLAT + k] = zc - Rz * m * Math.sin(p);
    outY[off + NA_FLAT + k] = yc - Ry * m * Math.cos(p);
    outPhi[off + NA_FLAT + k] = p;
  }
  // --- シート B: リップの外側（Φ → φj）
  const phiJ = Math.min(phi, 165 * DEG);
  let jz = 0, jy = 0;
  for (let k = 0; k < NB_LIP; k++) {
    const p = lerp(phi, phiJ, k / (NB_LIP - 1));
    const m = mcurl(p);
    const tau = d.tau0 * (1 - Math.exp(-(phi - p) / 0.5));
    jz = zc - (Rz * m + tau) * Math.sin(p);
    jy = yc - (Ry * m + tau) * Math.cos(p);
    outZ[off + NA + k] = jz; outY[off + NA + k] = jy; outPhi[off + NA + k] = p;
  }
  // --- シート B: 頂上から背中へ（エルミート曲線）
  let psi;
  if (phi <= 60 * DEG) psi = phi;
  else if (phi < 165 * DEG) psi = lerp(60 * DEG, -15 * DEG, (phi - 60 * DEG) / (105 * DEG));
  else psi = -15 * DEG;
  // 背中は頂上から 6H+10 m で海面に戻り、その先は平ら
  const lb = 6 * H + 10;
  const ez = Math.max(jz - lb, -WP.ZB + 1), ey = 0;
  const dist = Math.hypot(ez - jz, ey - jy);
  const m0 = Math.min(dist * 0.45, 1.5 * H + 0.6), m1 = dist * 0.9;
  const t0z = -Math.cos(psi) * m0, t0y = Math.sin(psi) * m0;
  const t1z = -m1, t1y = 0;
  for (let k = 0; k < NB_BACK - 1; k++) {
    const t = Math.pow((k + 1) / (NB_BACK - 1), 1.7);
    const t2 = t * t, t3 = t2 * t;
    const h00 = 2 * t3 - 3 * t2 + 1, h10 = t3 - 2 * t2 + t, h01 = -2 * t3 + 3 * t2, h11 = t3 - t2;
    outZ[off + NA + NB_LIP + k] = h00 * jz + h10 * t0z + h01 * ez + h11 * t1z;
    outY[off + NA + NB_LIP + k] = h00 * jy + h10 * t0y + h01 * ey + h11 * t1y;
    outPhi[off + NA + NB_LIP + k] = -1;
  }
  outZ[off + NP - 1] = -WP.ZB; outY[off + NP - 1] = 0; outPhi[off + NP - 1] = -1;
}

const _c = {}, _d = {};
const _fp = { x: 0, y: 0, z: 0, tz: 0, ty: 1, phi: 0, phiTop: 1, xe: 0, colPhi: 0, H: 0, yT: 0 };

/**
 * サーファーが乗る面の上の点。u = 0 がボトム（トラフ）、u = 1 がリップ（または肩の頂上）。
 * u < 0 はボトムの先の平らな海。戻り値は使い回しのオブジェクト（すぐ読むこと）。
 *   x,y,z … 位置 / tz,ty … フェイスを登る向きの単位ベクトル（z-y 平面）/ phi … その点の斜度
 */
export function facePoint(x, u, S, out = _fp) {
  columnParams(x, S, _c);
  derive(_c.phi, _c.H, _d);
  const phiTop = Math.min(_c.phi, WP.PHI_RIDE_TOP);
  out.x = x; out.xe = _c.xe; out.colPhi = _c.phi; out.H = _c.H; out.yT = _d.yT; out.phiTop = phiTop;
  if (u >= 0) {
    const p = Math.min(u, 1.12) * phiTop;
    out.z = _d.zc - _d.Rz * Math.sin(p);
    out.y = _d.yc - _d.Ry * Math.cos(p);
    const tz = -_d.Rz * Math.cos(p), ty = _d.Ry * Math.sin(p), l = Math.hypot(tz, ty) || 1;
    out.tz = tz / l; out.ty = ty / l; out.phi = p;
  } else {
    const rf = Math.max(1.6, 1.15 * _c.H);
    const dz = -u * WP.FLAT_LEN, e = dz / rf;
    out.z = _d.zc + dz;
    out.y = _d.yT * Math.exp(-e * e);
    const slope = _d.yT * Math.exp(-e * e) * (-2 * e / rf);   // dy/dz
    const l = Math.hypot(1, slope);
    out.tz = -1 / l; out.ty = -slope / l; out.phi = 0;
  }
  // フェイスの長さ（u を 1 進めたときの道のり）。速度 → du/dt の換算に使う
  out.len = Math.max(1.2, 0.5 * (_d.Rz + _d.Ry) * phiTop);
  return out;
}

/** チューブの中心（カメラを入れる場所）。 */
export function tubeCenter(x, S, out = {}) {
  columnParams(x, S, _c);
  derive(_c.phi, _c.H, _d);
  out.z = _d.zc; out.y = _d.yc; out.Ry = _d.Ry; out.Rz = _d.Rz; out.phi = _c.phi; out.c = _c.c;
  return out;
}
