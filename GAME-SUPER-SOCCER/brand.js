// brand.js — ORPHE らしさ（ロゴ・ループのマーク・シューズ CG）をこのゲームに入れるための補助。
//
//   素材は共通部品 ../assets/js/orphe-brand.js（グローバル ORPHE_BRAND）と ../assets/models/orphe-shoe-data.js から取る。
//   読み込めなかったとき（オフラインの古いキャッシュなど）は、何も出さずにゲームを続ける（どの関数も null / 0 を返す）。
//   置き方の約束は ../assets/SUPER-VIRTUAL-BRAND.md、このゲームでの置き場所は SPEC.md の「ORPHE らしさ」。
import * as THREE from 'three';

const brand = () => (typeof window !== 'undefined' && window.ORPHE_BRAND) || null;
const hasShoe = () => !!(brand() && window.ORPHE_SHOE_DATA);

// ---------------------------------------------------------------- logo
const pathCache = {};
/** ロゴの形を Path2D で（キャンバスへ同期で描くため）。part: 'full' | 'mark' | 'word' */
function logoPaths(part) {
  if (pathCache[part]) return pathCache[part];
  const b = brand();
  if (!b) return null;
  const svg = b.logoSVG({ part });
  const vb = /viewBox="(-?[\d.]+) (-?[\d.]+) (-?[\d.]+) (-?[\d.]+)"/.exec(svg);
  if (!vb) return null;
  const paths = [...svg.matchAll(/<path d="([^"]+)"/g)].map((m) => new Path2D(m[1]));
  return (pathCache[part] = { x0: Number(vb[1]), w: Number(vb[3]), h: Number(vb[4]), paths });
}
/**
 * キャンバスにロゴを描く（LED 看板用）。cx, cy = 中心、h = 高さ [px]、maxW = 幅の上限。
 * 戻り値は描いた幅（描けなかったら 0。呼ぶ側は文字で代用する）。
 */
export function drawLogo(ctx, { part = 'full', cx = 0, cy = 0, h = 64, maxW = 0, color = '#ffffff' } = {}) {
  const L = logoPaths(part);
  if (!L) return 0;
  let w = (h * L.w) / L.h;
  if (maxW && w > maxW) { w = maxW; h = (w * L.h) / L.w; }
  const s = h / L.h;
  ctx.save();
  ctx.translate(cx - w / 2 - L.x0 * s, cy - h / 2);
  ctx.scale(s, s);
  ctx.fillStyle = color;
  for (const p of L.paths) ctx.fill(p);
  ctx.restore();
  return w;
}
/** <img src> や CSS の background 用の data: URL（なければ空文字） */
export const logoURL = (opts) => (brand() ? brand().logoDataURL(opts) : '');
/** ロゴのテクスチャ（透明の地）。なければ null */
export const logoTexture = (opts) => (brand() ? brand().logoTexture(THREE, opts) : null);

// ---------------------------------------------------------------- shoe
// 靴の形は 1 枚のメッシュなので、ミッドソールとアウトソール（底）の色分けはシェーダーで行う。
// モデルの座標（長さ 1・つま先 +Z・靴底 y = 0）で、ソールの上端の高さを前後で少し変えている（かかとは厚く、つま先は反り上がる）。
const SOLE_GLSL = /* glsl */`
  float shoeSoleTop = 0.083 + 0.032 * smoothstep(0.05, 0.5, -vShoeP.z) + 0.03 * smoothstep(0.25, 0.5, vShoeP.z);
  float shoeSole = 1.0 - smoothstep(shoeSoleTop - 0.006, shoeSoleTop + 0.006, vShoeP.y);
  float shoeOutTop = 0.02 + 0.05 * smoothstep(0.28, 0.5, vShoeP.z);
  float shoeOut = 1.0 - smoothstep(shoeOutTop - 0.004, shoeOutTop + 0.004, vShoeP.y);
`;
/**
 * シューズの素材。upper = アッパー、sole = ミッドソール、outsole = 底の色。
 * material.userData.glow（THREE.Color）と glowK.value（0..）で、ミッドソールをうっすら光らせられる（助走ゲージの演出用）。
 * 共通部品のモデルはソールの側面の面の向きが裏返っているので、両面（DoubleSide）で描く。
 */
export function createShoeMaterial({ upper = 0xf3f4f6, sole = 0xd4d9e2, outsole = 0x111318, glow = 0x22e3ff, roughness = 0.52 } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: upper, roughness, metalness: 0.03, side: THREE.DoubleSide });
  const u = {
    uShoeSole: { value: new THREE.Color(sole) }, uShoeOut: { value: new THREE.Color(outsole) },
    uShoeGlow: { value: new THREE.Color(glow) }, uShoeGlowK: { value: 0 },
  };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vShoeP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvShoeP = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vShoeP;\nuniform vec3 uShoeSole;\nuniform vec3 uShoeOut;\nuniform vec3 uShoeGlow;\nuniform float uShoeGlowK;')
      .replace('#include <color_fragment>', `#include <color_fragment>\n${SOLE_GLSL}\ndiffuseColor.rgb = mix(mix(diffuseColor.rgb, uShoeSole, shoeSole), uShoeOut, shoeOut);`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uShoeGlow * uShoeGlowK * shoeSole * (1.0 - shoeOut);');
  };
  m.userData.glow = u.uShoeGlow.value;
  m.userData.glowK = u.uShoeGlowK;
  return m;
}
/**
 * ORPHE のシューズ（side: 'L' | 'R'）。長さ length [m]、つま先 +Z、靴底 y = 0。データがなければ null。
 */
export function createShoe(side, { length = 0.3, material = null } = {}) {
  if (!hasShoe()) return null;
  let mesh;
  try { mesh = brand().shoeMesh(THREE, { side, material: material || createShoeMaterial() }); } catch (e) { console.warn('[SOCCER] シューズの形を読めませんでした', e); return null; }
  mesh.scale.setScalar(length);
  return mesh;
}
/** 足首の穴の中心（モデルの座標、長さ 1 のとき）。人形の足首をここに合わせる。 */
export const SHOE_ANKLE = { x: 0.012, y: 0.3, z: -0.26 };

// ---------------------------------------------------------------- title exhibit
/**
 * タイトル画面の展示: ボールの横で、左右 1 足ずつの ORPHE のシューズがゆっくり回る。足元の芝にループのマーク。
 * ORPHE CORE をつなぐと回転が止まり、実際の足の傾き（SuperMotion.feet[i].euler）どおりに左右のシューズが動く
 * （リアルとバーチャルを行き来する）。
 */
export function createShoeExhibit({ length = 0.82 } = {}) {
  if (!hasShoe()) return null;
  const group = new THREE.Group();
  group.name = 'orphe-shoe-exhibit';
  const table = new THREE.Group();          // 回る台（見えない）
  group.add(table);
  const mat = createShoeMaterial();
  const shoes = [];
  for (let s = 0; s < 2; s++) {
    const shoe = createShoe(s === 0 ? 'L' : 'R', { length, material: mat });
    if (!shoe) return null;
    // 足首のあたりを中心に傾くように、入れ物の中でずらす。人が +Z を向くとき左足は +X
    const pivot = new THREE.Group();
    pivot.position.set((s === 0 ? 1 : -1) * length * 0.27, 0, 0);
    shoe.position.set(0, -SHOE_ANKLE.y * length * 0.45, -SHOE_ANKLE.z * length * 0.4);
    pivot.add(shoe);
    table.add(pivot);
    shoes.push(pivot);
  }
  // 芝の上のループのマーク（白・半透明）
  const tex = logoTexture({ part: 'mark', color: '#ffffff', width: 512, padding: 0.06 });
  let ring = null;
  if (tex) {
    const W = length * 2.5;
    ring = new THREE.Mesh(new THREE.PlaneGeometry(W, (W * 192) / 352),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.012;
    ring.renderOrder = 2;
    group.add(ring);
  }
  const st = { live: 0, spin: 0.6, e: [{ p: 0, r: 0 }, { p: 0, r: 0 }] };
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  return {
    group,
    /** time = 時計、feet = SuperMotion.feet（なければ回るだけ） */
    update(dt, time, feet) {
      const now = performance.now();
      const liveFoot = (f) => !!(f && f.connected && now - f.lastDataAt < 1500);
      const anyLive = !!feet && (liveFoot(feet[0]) || liveFoot(feet[1]));
      st.live += ((anyLive ? 1 : 0) - st.live) * (1 - Math.exp(-4 * dt));
      // つないでいないとき: ゆっくり回る。つないだら斜め前から見える向きで止まる
      st.spin += dt * 0.5 * (1 - st.live);
      const rest = 2.45;
      const d = Math.atan2(Math.sin(rest - st.spin), Math.cos(rest - st.spin));
      if (st.live > 0.01) st.spin += d * (1 - Math.exp(-3 * dt)) * st.live;
      table.rotation.y = st.spin;
      table.position.y = length * 0.62 + Math.sin(time * 1.1) * 0.03 * (1 - st.live);
      for (let s = 0; s < 2; s++) {
        const f = feet && feet[s], e = st.e[s];
        const on = liveFoot(f);
        // 軸の約束（super-motion.js）: pitch マイナス = つま先が上がる。roll は左右の足で符号が逆
        const tp = on ? clamp(f.euler.pitch, -1.1, 1.1) : 0;
        const tr = on ? clamp(f.euler.roll, -0.9, 0.9) : 0;
        const k = 1 - Math.exp(-14 * dt);
        e.p += (tp - e.p) * k; e.r += (tr - e.r) * k;
        // 展示の見ばえ: ふだんは少しつま先を下げ、左右をわずかに開く
        shoes[s].rotation.set(e.p + 0.1 * (1 - st.live), (s === 0 ? 1 : -1) * 0.1, e.r);
      }
      if (ring) ring.material.opacity = 0.42 + 0.1 * Math.sin(time * 1.6);
    },
  };
}
