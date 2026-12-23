// shoes.js — the ORPHE shoe on the figures' feet.
//
// The shape comes from the shared parts (assets/js/orphe-brand.js + assets/models/orphe-shoe-data.js,
// global ORPHE_BRAND): length 1.0, toe towards +z, sole on y = 0. This file only fits it to a foot:
//   - the player wears the full model (about 20,000 triangles a shoe); the friends wear a lighter copy
//     made here by merging nearby vertices, so seven pairs of shoes stay cheap to draw
//   - one material paints the upper, the midsole and a band of light along the sole (the sole lights
//     up with the rope's colour and flashes on every landing, like the LED sole of the first Orphe shoe)
// If the shared parts are missing, makeShoe() returns null and figure.js falls back to its plain shoe.
import * as THREE from 'three';

export const SHOE_LEN = 0.28;            // metres on a figure about 1.75 m tall
const ANKLE_Z = -0.25, ANKLE_X = 0.02;   // where the shin enters the shoe, in the model's own units

const brand = () => (typeof window !== 'undefined' ? window.ORPHE_BRAND : null);
export const shoesAvailable = () => !!(brand() && window.ORPHE_SHOE_DATA && brand().shoeGeometry);

const lodCache = {};
/**
 * A lighter copy of the shoe: vertices that fall in the same small cell (and face the same way) become one.
 * Normals are the average of the original ones (not recomputed from the merged faces), and each face is
 * wound to agree with them.
 */
function lightGeometry(side, cell = 0.028) {
  if (lodCache[side]) return lodCache[side];
  const src = brand().shoeGeometry(THREE, side);
  const P = src.attributes.position.array, Nn = src.attributes.normal.array, I = src.index.array;
  const ids = new Map(), remap = new Int32Array(P.length / 3), sum = [], nrm = [], cnt = [];
  for (let v = 0; v < remap.length; v++) {
    const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2];
    // the shoe is a shell with an inside and an outside: keep the two walls apart by also splitting on
    // which way the surface faces (its dominant axis), or they would merge into one inside-out sheet
    const nx = Nn[v * 3], ny = Nn[v * 3 + 1], nz = Nn[v * 3 + 2], ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
    const face = ax >= ay && ax >= az ? (nx > 0 ? 0 : 1) : ay >= az ? (ny > 0 ? 2 : 3) : (nz > 0 ? 4 : 5);
    const key = (Math.floor(x / cell) + 64) + (Math.floor(y / cell) + 64) * 128 + (Math.floor(z / cell) + 64) * 16384 + face * 2097152;
    let id = ids.get(key);
    if (id === undefined) { id = cnt.length; ids.set(key, id); sum.push(0, 0, 0); nrm.push(0, 0, 0); cnt.push(0); }
    sum[id * 3] += x; sum[id * 3 + 1] += y; sum[id * 3 + 2] += z; cnt[id]++;
    nrm[id * 3] += Nn[v * 3]; nrm[id * 3 + 1] += Nn[v * 3 + 1]; nrm[id * 3 + 2] += Nn[v * 3 + 2];
    remap[v] = id;
  }
  const n = cnt.length;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) pos[i * 3 + k] = sum[i * 3 + k] / cnt[i];
    const l = Math.hypot(nrm[i * 3], nrm[i * 3 + 1], nrm[i * 3 + 2]);
    if (l > 1e-4) for (let k = 0; k < 3; k++) nor[i * 3 + k] = nrm[i * 3 + k] / l; else nor[i * 3 + 1] = 1;
  }
  const idx = [], seen = new Set();
  for (let t = 0; t < I.length; t += 3) {
    const a = remap[I[t]];
    let b = remap[I[t + 1]], c = remap[I[t + 2]];
    if (a === b || b === c || a === c) continue;
    const lo = Math.min(a, b, c), hi = Math.max(a, b, c), mid = a + b + c - lo - hi;
    const key = lo * 4294967296 + mid * 65536 + hi;      // the same three corners twice: keep one
    if (seen.has(key)) continue;
    seen.add(key);
    const ux = pos[b * 3] - pos[a * 3], uy = pos[b * 3 + 1] - pos[a * 3 + 1], uz = pos[b * 3 + 2] - pos[a * 3 + 2];
    const vx = pos[c * 3] - pos[a * 3], vy = pos[c * 3 + 1] - pos[a * 3 + 1], vz = pos[c * 3 + 2] - pos[a * 3 + 2];
    const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
    const d = fx * (nor[a * 3] + nor[b * 3] + nor[c * 3]) + fy * (nor[a * 3 + 1] + nor[b * 3 + 1] + nor[c * 3 + 1]) + fz * (nor[a * 3 + 2] + nor[b * 3 + 2] + nor[c * 3 + 2]);
    if (d < 0) { const s = b; b = c; c = s; }
    idx.push(a, b, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setIndex(idx);
  g.computeBoundingBox(); g.computeBoundingSphere();
  lodCache[side] = g;
  return g;
}

/**
 * The shoe's material. upper: colour of the upper; sole: colour of the midsole;
 * glow: { value: THREE.Color } shared by a pair, the light along the sole (black = off).
 */
export function shoeMaterial({ upper = 0xf2f2f2, sole = 0xe6e6e3, glow = null, roughness = 0.5 } = {}) {
  const mat = new THREE.MeshStandardMaterial({ color: upper, roughness, metalness: 0.02 });
  const uSole = { value: new THREE.Color(sole) };
  const uGlow = glow || { value: new THREE.Color(0, 0, 0) };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uSoleColor = uSole;
    sh.uniforms.uSoleGlow = uGlow;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vShoeP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvShoeP = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vShoeP;\nuniform vec3 uSoleColor;\nuniform vec3 uSoleGlow;')
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
        float shoeLift = 0.055 * smoothstep(0.16, 0.5, vShoeP.z);                     // the toe curls up
        float shoeTop = mix(0.112, 0.150, smoothstep(0.22, -0.30, vShoeP.z)) + shoeLift * 0.6;   // top of the midsole (thicker at the heel)
        float shoeSole = 1.0 - smoothstep(shoeTop - 0.004, shoeTop + 0.004, vShoeP.y);
        diffuseColor.rgb = mix(diffuseColor.rgb, uSoleColor, shoeSole);`)
      .replace('#include <emissivemap_fragment>', /* glsl */`#include <emissivemap_fragment>
        float shoeBand = 1.0 - smoothstep(0.024, 0.085, vShoeP.y - shoeLift);         // light along the bottom of the sole
        totalEmissiveRadiance += uSoleGlow * shoeBand * shoeBand;`);
  };
  mat.customProgramCacheKey = () => 'orphe-shoe-v1';
  mat.userData.soleGlow = uGlow;
  return mat;
}

/**
 * A shoe ready to be added to an ankle joint that sits `footH` above the sole.
 * side: 'L' | 'R' (the wearer's own left / right). hero: the full model; otherwise the lighter copy.
 */
export function makeShoe(side, { upper, sole, glow = null, hero = false, footH = 0.07, length = SHOE_LEN } = {}) {
  if (!shoesAvailable()) return null;
  let geo;
  try { geo = hero ? brand().shoeGeometry(THREE, side) : lightGeometry(side); } catch (err) { console.warn('[JUMPROPE] ORPHE のシューズを読み込めませんでした', err); return null; }
  const m = new THREE.Mesh(geo, shoeMaterial({ upper, sole, glow }));
  m.name = `orphe-shoe-${side}`;
  m.scale.setScalar(length);
  m.position.set((side === 'L' ? ANKLE_X : -ANKLE_X) * length, -footH, -ANKLE_Z * length);
  m.castShadow = true;
  return m;
}
