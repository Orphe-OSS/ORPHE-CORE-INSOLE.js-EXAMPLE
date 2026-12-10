// brand.js — ORPHE のロゴ・ループのマーク・シューズ CG を、この競技の中で使うための小さな部品。
//
// 形そのものは共通部品（../assets/js/orphe-brand.js の ORPHE_BRAND と ../assets/models/orphe-shoe-data.js）から取る。
// ここにあるのはスケートボード側の都合だけ:
//   - 看板・デッキ・横断幕の canvas に、その場で（同期で）ロゴを描く drawLogo()
//   - シューズを「アッパー」と「ソール」の 2 つの材質に分ける makeShoe()（ソールは入力に合わせて光らせる）
// 共通部品が読み込めなかったときは、文字の「ORPHE」と元の箱形の靴に戻る（ゲームは止めない）。
import * as THREE from 'three';

const BR = typeof window !== 'undefined' ? window.ORPHE_BRAND || null : null;
const BOX = { full: [0, 1116], mark: [0, 352], word: [432, 1116] };   // ロゴの viewBox（高さ 192）
const DISPLAY = '"Bebas Neue", "Arial Narrow", Impact, sans-serif';

export const hasBrand = () => !!BR;
export const hasShoe = () => !!(BR && window.ORPHE_SHOE_DATA && window.ORPHE_SHOE_DATA.L && window.ORPHE_SHOE_DATA.R);
/** 幅 ÷ 高さ。 */
export const logoAspect = (part = 'full') => (BOX[part][1] - BOX[part][0]) / 192;

const pathCache = {};
function logoPaths(part) {
  if (pathCache[part]) return pathCache[part];
  let list = [];
  try {
    if (part === 'mark' && BR.markPath2D) list = BR.markPath2D();
    else list = [...BR.logoSVG({ part }).matchAll(/ d="([^"]+)"/g)].map((m) => new Path2D(m[1]));
  } catch { list = []; }
  pathCache[part] = list;
  return list;
}

/**
 * ロゴを canvas に描く（中心 cx, cy・幅 w）。高さを返す。
 *   part: 'full'（マーク＋ORPHE）| 'mark'（ループのマークだけ）| 'word'
 *   glow: ネオン管のように光らせる色（null で光らせない）。rotate: ラジアン。
 *   outline: 塗らずに線で描く太さ（ロゴの座標系で。0 で塗り）。
 */
export function drawLogo(ctx, cx, cy, w, { part = 'full', color = '#ffffff', glow = null, blur = 18, rotate = 0, alpha = 1, outline = 0 } = {}) {
  const [x0, x1] = BOX[part] || BOX.full;
  const s = w / (x1 - x0), h = 192 * s;
  const list = BR ? logoPaths(part) : [];
  ctx.save();
  ctx.translate(cx, cy);
  if (rotate) ctx.rotate(rotate);
  ctx.globalAlpha *= alpha;
  if (!list.length) {
    // 共通部品なし: 文字で代える
    ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `400 ${Math.round(h * 1.15)}px ${DISPLAY}`;
    if (part !== 'mark') ctx.fillText('ORPHE', 0, h * 0.06, w);
    ctx.restore();
    return h;
  }
  ctx.translate(-w / 2 - x0 * s, -h / 2);
  ctx.scale(s, s);
  const paint = (c) => {
    if (outline) { ctx.strokeStyle = c; ctx.lineWidth = outline; ctx.lineJoin = 'round'; for (const p of list) ctx.stroke(p); }
    else { ctx.fillStyle = c; for (const p of list) ctx.fill(p); }
  };
  if (glow) {
    ctx.shadowColor = glow; ctx.shadowBlur = blur;
    paint(glow);
    ctx.shadowBlur = blur * 0.3;
    ctx.globalAlpha *= 0.85;
  }
  paint(color);
  ctx.restore();
  return h;
}

/** ロゴだけの透明なテクスチャ（床に置くループのマークなど）。 */
export function logoTexture({ part = 'full', color = '#ffffff', width = 512, pad = 0.06, outline = 0 } = {}) {
  const c = document.createElement('canvas');
  c.width = width; c.height = Math.round(width / logoAspect(part));
  drawLogo(c.getContext('2d'), c.width / 2, c.height / 2, c.width * (1 - pad * 2), { part, color, outline });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// ---------------------------------------------------------------- シューズ
// 共通部品の形（長さ 1.0・つま先 +Z・靴底 y=0・中心 x=z=0）を、三角形の高さで「アッパー」と「ソール」に分ける。
// ソールの上の線は、かかと側が少し高い（実物のミッドソールの形に近い線）。
const shoeGeo = {};
function splitGeometry(side) {
  if (shoeGeo[side]) return shoeGeo[side];
  const src = BR.shoeGeometry(THREE, side);
  const g = src.clone();
  const p = g.attributes.position, idx = g.index.array;
  const upper = [], sole = [];
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i], b = idx[i + 1], c = idx[i + 2];
    const y = (p.getY(a) + p.getY(b) + p.getY(c)) / 3, z = (p.getZ(a) + p.getZ(b) + p.getZ(c)) / 3;
    const line = 0.085 - 0.03 * (z + 0.5);
    (y < line ? sole : upper).push(a, b, c);
  }
  g.setIndex(upper.concat(sole));
  g.clearGroups();
  g.addGroup(0, upper.length, 0);
  g.addGroup(upper.length, sole.length, 1);
  shoeGeo[side] = g;
  return g;
}

/** ソールの材質。emissiveIntensity を上げると光る（その足のセンサーが反応したとき）。 */
export function makeSoleMaterial({ color = 0xdfe7ee, glow = 0x22e3ff, intensity = 0.22 } = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.45, emissive: glow, emissiveIntensity: intensity });
}
export function makeUpperMaterial({ color = 0xf6f6f2, emissive = 0x000000, intensity = 0 } = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.03, emissive, emissiveIntensity: intensity });
}

/**
 * ORPHE のシューズ（side: 'L' | 'R'）。長さ 1.0・つま先 +Z・靴底 y=0。共通部品がなければ null。
 * upper / sole に材質を渡すと、左右や場面ごとに光り方を変えられる。
 */
export function makeShoe(side, { upper = null, sole = null, cast = true } = {}) {
  if (!hasShoe()) return null;
  let geo;
  try { geo = splitGeometry(side === 'L' ? 'L' : 'R'); } catch (err) { console.warn('[skate] シューズの形を読めませんでした', err); return null; }
  const m = new THREE.Mesh(geo, [upper || makeUpperMaterial(), sole || makeSoleMaterial()]);
  m.name = `orphe-shoe-${side}`;
  m.castShadow = cast;
  return m;
}
