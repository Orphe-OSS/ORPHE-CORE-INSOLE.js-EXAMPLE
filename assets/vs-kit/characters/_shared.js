export function rng(seed = 1) {
  let n = Number(seed) >>> 0;
  return () => { n = (n + 0x6d2b79f5) >>> 0; let t = n; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
export const label = (ja, en) => ({ ja, en });
export const option = (key, ja, en, type, value, extra = {}) => ({ key, label: label(ja, en), type, default: value, ...extra });
export function optionsFor(descriptor, input) {
  const out = {};
  for (const d of descriptor.options) {
    let v = input[d.key] ?? d.default;
    if (d.type === 'select' && !d.choices.includes(v)) v = d.default;
    if (d.type === 'boolean') v = typeof v === 'boolean' ? v : d.default;
    if (d.type === 'color' && !(typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v))) v = d.default;
    if (d.type === 'text') v = String(v).replace(/[\u0000-\u001f\u007f]/g, '').slice(0, d.maxLength || 16);
    if (d.type === 'range' || d.type === 'seed') { v = Number(v); v = Number.isFinite(v) ? Math.max(d.min ?? 0, Math.min(d.max ?? 4294967295, v)) : d.default; }
    out[d.key] = v;
  }
  return out;
}
// Pack rigid parts into one skinned draw. Primitive buffers are disposed immediately.
export class MeshBuilder {
  constructor(THREE, rig = null) {
    this.T = THREE; this.rig = rig; this.position = []; this.normal = []; this.color = []; this.uv = []; this.skinIndex = []; this.skinWeight = [];
    this.v = new THREE.Vector3(); this.n = new THREE.Vector3(); this.c = new THREE.Color(); this.m = new THREE.Matrix4(); this.normalMatrix = new THREE.Matrix3();
  }
  add(geometry, bone, color, position = [0, 0, 0], scale = [1, 1, 1], rotation = [0, 0, 0], tile = null, blend = null) {
    const T = this.T, parent = this.rig?.anchors[bone];
    if (this.rig && !parent) { geometry.dispose(); throw new Error(`Unknown character joint: ${bone}`); }
    const local = new T.Matrix4().compose(new T.Vector3(...position), new T.Quaternion().setFromEuler(new T.Euler(...rotation)), new T.Vector3(...scale));
    if (parent) this.m.multiplyMatrices(parent.matrixWorld, local); else this.m.copy(local);
    this.normalMatrix.getNormalMatrix(this.m); this.c.set(color);
    const pos = geometry.attributes.position, nor = geometry.attributes.normal, uv = geometry.attributes.uv, index = geometry.index;
    const count = index ? index.count : pos.count;
    const boneId = this.rig ? this.rig.bones.indexOf(parent) : 0;
    for (let n = 0; n < count; n++) {
      const i = index ? index.getX(n) : n;
      this.v.fromBufferAttribute(pos, i).applyMatrix4(this.m); this.n.fromBufferAttribute(nor, i).applyMatrix3(this.normalMatrix).normalize();
      this.position.push(this.v.x, this.v.y, this.v.z); this.normal.push(this.n.x, this.n.y, this.n.z); const shade = tile ? 1 : (.82 + .16 * Math.max(0, this.n.y) + .06 * Math.max(0, this.n.z)) * (geometry.attributes.color?.getX(i) ?? 1);
      this.color.push(this.c.r * shade, this.c.g * shade, this.c.b * shade);
      this.uv.push(tile && uv ? tile[0] + uv.getX(i) * tile[2] : .99, tile && uv ? tile[1] + uv.getY(i) * tile[3] : .99);
      let weight = blend ? Math.max(0, Math.min(1, (this.v.y - blend.min) / (blend.max - blend.min))) : 0;
      let second = blend ? this.rig.bones.indexOf(this.rig.anchors[blend.to]) : 0;
      if (blend?.root && this.v.y < blend.rootMax) {
        weight = Math.max(0, Math.min(1, (blend.rootMax-this.v.y)/(blend.rootMax-blend.rootMin)));
        second = this.rig.bones.indexOf(this.rig.anchors[blend.root]);
      }
      this.skinIndex.push(boneId, second, 0, 0); this.skinWeight.push(1 - weight, weight, 0, 0);
    }
    geometry.dispose(); return this;
  }
  box(bone, color, p, scale, rotation, tile) { return this.add(new this.T.BoxGeometry(1, 1, 1), bone, color, p, scale, rotation, tile); }
  ball(bone, color, p, scale, detail = 1) { return this.add(new this.T.IcosahedronGeometry(1, detail), bone, color, p, scale); }
  tube(bone, color, p, top, bottom, length, rotation = [0, 0, 0], segments = 8) {
    return this.add(new this.T.CylinderGeometry(top, bottom, length, segments, 1), bone, color, p, [1, 1, 1], rotation);
  }
  loft(bone, color, rings, position = [0, 0, 0], scale = [1, 1, 1], rotation = [0, 0, 0], blend = null, segments = 10) {
    return this.add(profileGeometry(this.T, rings, segments), bone, color, position, scale, rotation, null, blend);
  }
  geometry() {
    const T = this.T, g = new T.BufferGeometry();
    for (const key of ['position', 'normal', 'color']) g.setAttribute(key, new T.Float32BufferAttribute(this[key], 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
    if (this.rig) { g.setAttribute('skinIndex', new T.Uint16BufferAttribute(this.skinIndex, 4)); g.setAttribute('skinWeight', new T.Float32BufferAttribute(this.skinWeight, 4)); }
    g.computeBoundingSphere(); return g;
  }
}
export function meshFrom(THREE, builder, material, rig = null) {
  const mesh = rig ? new THREE.SkinnedMesh(builder.geometry(), material) : new THREE.Mesh(builder.geometry(), material);
  mesh.castShadow = true; mesh.receiveShadow = true;
  if (rig) { mesh.bind(rig.skeleton, new THREE.Matrix4()); mesh.frustumCulled = false; }
  return mesh;
}
export function measure(object) {
  let triangles = 0, drawCalls = 0;
  object.traverse(o => { if (!o.isMesh) return; const count = o.isInstancedMesh ? o.count : 1; triangles += ((o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3) * count; drawCalls += Array.isArray(o.material) ? Math.max(1, o.geometry.groups.length) : 1; });
  return { triangles, drawCalls };
}
export function disposer(object, skeleton = null, extra = []) {
  let disposed = false;
  return () => {
    if (disposed) return; disposed = true;
    const geometries = new Set(), materials = new Set(), textures = new Set(extra);
    object.traverse(o => {
      if (o.geometry) geometries.add(o.geometry);
      if (o.material) for (const m of Array.isArray(o.material) ? o.material : [o.material]) materials.add(m);
      if (o.isInstancedMesh) o.dispose();
    });
    for (const m of materials) for (const value of Object.values(m)) if (value?.isTexture) textures.add(value);
    for (const g of geometries) g.dispose(); for (const m of materials) m.dispose(); for (const t of textures) t.dispose();
    skeleton?.dispose(); object.removeFromParent(); object.clear();
  };
}
// Elliptical profiles give clothing and muscle a designed outline without separate joint balls.
export function profileGeometry(T, source, segments = 12) {
  const rings = [...source].sort((a, b) => a[0] - b[0]), positions = [], uv = [], indices = [], colors = [];
  const bottom = rings[0][0], height = rings[rings.length - 1][0] - bottom || 1;
  for (const [y, x, z, center = 0, shade = 1] of rings) for (let i = 0; i <= segments; i++) {
    const angle = i / segments * Math.PI * 2;
    positions.push(Math.cos(angle) * x, y, Math.sin(angle) * z + center);
    colors.push(shade, shade, shade); uv.push(i / segments, (y - bottom) / height);
  }
  for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < segments; i++) {
    const a = r * (segments + 1) + i, b = a + 1, c = a + segments + 1, d = c + 1;
    indices.push(a, c, b, b, c, d);
  }
  for (const row of [0, rings.length - 1]) {
    const center = positions.length / 3; positions.push(0, rings[row][0], rings[row][3] || 0); uv.push(.5, .5); colors.push(.8, .8, .8);
    for (let i = 0; i < segments; i++) {
      const a = row * (segments + 1) + i;
      if (row === 0) indices.push(center, a, a + 1); else indices.push(center, a + 1, a);
    }
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  g.setIndex(indices); g.computeVertexNormals(); return g;
}
export function rimMaterial(T, settings, enabled = true) {
  const material = new T.MeshStandardMaterial(settings);
  // Only standard varyings are used: this remains compatible with r150–r160 and adds no draw.
  if (enabled) {
    material.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <dithering_fragment>',
        'gl_FragColor.rgb += vec3(0.10, 0.19, 0.21) * pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 3.0);\n#include <dithering_fragment>');
    };
    material.customProgramCacheKey = () => 'orphe-character-rim-v1';
  }
  return material;
}
export function contactShadow(T, radius = .48, opacity = .28) {
  // Vertex alpha is unavailable on older versions; a tiny procedural texture works on both.
  const size = 64, bytes = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const d = Math.hypot((x + .5 - size / 2) / (size / 2), (y + .5 - size / 2) / (size / 2));
    const i = (y * size + x) * 4; bytes[i] = 10; bytes[i + 1] = 15; bytes[i + 2] = 31; bytes[i + 3] = Math.round(Math.max(0, 1 - d) ** 2 * 255);
  }
  const texture = new T.DataTexture(bytes, size, size); texture.needsUpdate = true;
  texture.magFilter = texture.minFilter = T.LinearFilter;
  const mesh = new T.Mesh(new T.PlaneGeometry(radius * 2, radius * 1.4), new T.MeshBasicMaterial({ map: texture, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }));
  mesh.name = 'contact-shadow'; mesh.rotation.x = -Math.PI / 2; mesh.position.y = .003; mesh.renderOrder = 1; return mesh;
}
export function makeAtlas(THREE, options) {
  if (typeof document === 'undefined' && typeof OffscreenCanvas === 'undefined') return { texture: null, expression() {} };
  const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : new OffscreenCanvas(512, 512);
  canvas.width = canvas.height = 512; const ctx = canvas.getContext('2d');
  if (!ctx) return { texture: null, expression() {} };
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 512, 512);
  const texture = new THREE.CanvasTexture(canvas);
  if ('colorSpace' in texture) texture.colorSpace = THREE.SRGBColorSpace; else texture.encoding = THREE.sRGBEncoding;
  texture.anisotropy = 4;
  function print(number, name = '') {
    ctx.fillStyle = '#e7edf0'; ctx.fillRect(0, 256, 256, 256);
    ctx.fillStyle = options.secondary || '#132543'; ctx.fillRect(12, 268, 232, 31);
    ctx.fillStyle = options.accent || '#b6ff3c'; ctx.fillRect(12, 478, 232, 10);
    ctx.fillStyle = '#15253b'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '900 118px system-ui, sans-serif'; ctx.fillText(String(number).slice(0, 3), 128, 369, 224);
    ctx.font = 'bold 28px system-ui, sans-serif'; ctx.fillText(String(name).slice(0, 12), 128, 450, 224); texture.needsUpdate = true;
  }
  function expression(name) {
    ctx.fillStyle = options.skinTone; ctx.fillRect(0, 0, 256, 256);
    // This tile is projected only on the front of the head, leaving the hair independent.
    const shade = ctx.createLinearGradient(0, 50, 0, 256); shade.addColorStop(0, 'rgba(140,71,40,0)'); shade.addColorStop(1, 'rgba(92,39,26,.14)');
    ctx.fillStyle = shade; ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#30242b'; ctx.lineCap = 'round'; ctx.lineWidth = 7;
    if (options.face !== 'none') {
      for (const x of [77, 179]) {
        ctx.fillStyle = '#f3eee0'; ctx.beginPath(); ctx.ellipse(x, 123, 23, name === 'focus' ? 12 : 17, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#554037'; ctx.beginPath(); ctx.ellipse(x + 1, 123, 12, 15, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#24252d'; ctx.beginPath(); ctx.ellipse(x + 1, 123, 7, 11, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#f3f8ed'; ctx.beginPath(); ctx.arc(x - 4, 117, 4.5, 0, Math.PI * 2); ctx.fill();
        if (options.face === 'detailed') {
          const inward = name === 'focus' || name === 'effort' ? (x < 128 ? 7 : -7) : 0;
          ctx.beginPath(); ctx.moveTo(x - 21, 94 - inward); ctx.quadraticCurveTo(x, 89, x + 21, 94 + inward); ctx.stroke();
          ctx.fillStyle = 'rgba(200,88,73,.14)'; ctx.beginPath(); ctx.ellipse(x, 148, 23, 8, 0, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.beginPath();
      if (name === 'smile') { ctx.moveTo(98, 177); ctx.quadraticCurveTo(128, 203, 158, 177); ctx.quadraticCurveTo(128, 185, 98, 177); ctx.fillStyle = '#6f3935'; ctx.fill(); }
      else if (name === 'effort') { ctx.ellipse(128, 182, 15, 14, 0, 0, Math.PI * 2); ctx.fillStyle = '#693b38'; ctx.fill(); }
      else { ctx.moveTo(110, 181); ctx.quadraticCurveTo(128, name === 'focus' ? 177 : 186, 146, 180); ctx.stroke(); }
    }
    texture.needsUpdate = true;
  }
  print(options.number || '', options.nameText || ''); expression(options.expression || 'neutral');
  return { texture, expression, print };
}
