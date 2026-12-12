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
    const local = new T.Matrix4().compose(new T.Vector3(...position), new T.Quaternion().setFromEuler(new T.Euler(...rotation)), new T.Vector3(...scale));
    if (parent) this.m.multiplyMatrices(parent.matrixWorld, local); else this.m.copy(local);
    this.normalMatrix.getNormalMatrix(this.m); this.c.set(color);
    const pos = geometry.attributes.position, nor = geometry.attributes.normal, uv = geometry.attributes.uv, index = geometry.index;
    const count = index ? index.count : pos.count;
    const boneId = this.rig ? this.rig.bones.indexOf(parent) : 0;
    for (let n = 0; n < count; n++) {
      const i = index ? index.getX(n) : n;
      this.v.fromBufferAttribute(pos, i).applyMatrix4(this.m); this.n.fromBufferAttribute(nor, i).applyMatrix3(this.normalMatrix).normalize();
      this.position.push(this.v.x, this.v.y, this.v.z); this.normal.push(this.n.x, this.n.y, this.n.z); this.color.push(this.c.r, this.c.g, this.c.b);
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
export function makeAtlas(THREE, options) {
  // The white corner tints all solid geometry; the lower half is a print label.
  if (typeof document === 'undefined' && typeof OffscreenCanvas === 'undefined') return { texture: null, expression() {} };
  const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : new OffscreenCanvas(512, 512);
  canvas.width = canvas.height = 512; const ctx = canvas.getContext('2d');
  if (!ctx) return { texture: null, expression() {} };
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 512, 512);
  ctx.fillStyle = '#f4f7ff'; ctx.fillRect(0, 256, 256, 256);
  ctx.fillStyle = '#0a0f1f'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = 'bold 110px system-ui, sans-serif'; ctx.fillText(options.number || '', 128, 355, 232);
  ctx.font = 'bold 28px system-ui, sans-serif'; ctx.fillText(options.nameText || '', 128, 445, 232);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  function expression(name) {
    ctx.fillStyle = options.skinTone; ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#201b25'; ctx.fillStyle = '#201b25'; ctx.lineCap = 'round'; ctx.lineWidth = 8;
    if (options.face !== 'none') {
      for (const x of [76, 180]) {
        ctx.fillStyle = '#fbf7ef'; ctx.beginPath(); ctx.ellipse(x, 110, 18, 11, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#201b25'; ctx.beginPath(); ctx.ellipse(x + 2, 110, 8, 10, 0, 0, Math.PI * 2); ctx.fill();
        if (options.face === 'detailed') {
          const inward = name === 'focus' || name === 'effort' ? (x < 128 ? 8 : -8) : 0;
          ctx.beginPath(); ctx.moveTo(x - 16, 82 - inward); ctx.lineTo(x + 16, 82 + inward); ctx.stroke();
        }
      }
      ctx.beginPath();
      if (name === 'smile') { ctx.moveTo(98, 174); ctx.quadraticCurveTo(128, 201, 158, 174); }
      else if (name === 'effort') { ctx.ellipse(128, 184, 13, 18, 0, 0, Math.PI * 2); }
      else { ctx.moveTo(109, 183); ctx.lineTo(147, name === 'focus' ? 180 : 183); }
      ctx.stroke();
    }
    texture.needsUpdate = true;
  }
  expression(options.expression || 'neutral');
  return { texture, expression, print(number, name = '') {
    ctx.fillStyle = '#f4f7ff'; ctx.fillRect(0, 256, 256, 256); ctx.fillStyle = '#0a0f1f';
    ctx.font = 'bold 110px system-ui, sans-serif'; ctx.fillText(String(number).slice(0, 3), 128, 355, 232);
    ctx.font = 'bold 28px system-ui, sans-serif'; ctx.fillText(String(name).slice(0, 12), 128, 445, 232); texture.needsUpdate = true;
  } };
}
