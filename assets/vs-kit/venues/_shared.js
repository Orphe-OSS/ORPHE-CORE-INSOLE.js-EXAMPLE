// Private to the venue/prop/environment family. No renderer or scene globals.
export const TAU = Math.PI * 2;
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, Number.isFinite(+v) ? +v : lo));
export const label = (ja, en) => ({ ja, en });
export const option = (key, ja, en, type, value, extra = {}) => ({ key, label: label(ja, en), type, default: value, ...extra });
export const seedOption = option('seed', '配置の種', 'Seed', 'seed', 1);
export const lightOption = option('lights', '照明', 'Lights', 'boolean', true);
export const bannerOption = option('banner', '看板の文字', 'Banner text', 'text', 'ORPHE', { maxLength: 32 });
export function rng(seed = 1) {
  let a = Number(seed) >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function optionsFor(spec, input) {
  const out = { ...input };
  for (const s of spec) {
    let v = input[s.key] ?? s.default;
    if (s.type === 'select' && !s.choices.includes(v)) v = s.default;
    if (s.type === 'range') v = clamp(v, s.min, s.max);
    if (s.type === 'seed') v = Number(v) >>> 0;
    if (s.type === 'boolean') v = v !== false;
    if (s.type === 'text') v = String(v).slice(0, s.maxLength || 32);
    if (s.type === 'color' && !/^#[0-9a-f]{6}$/i.test(v)) v = s.default;
    out[s.key] = v;
  }
  return out;
}
export function define(id, kind, ja, en, summaryJa, summaryEn, tags, options, build) {
  return { id, kind, name: label(ja, en), summary: label(summaryJa, summaryEn), tags, options,
    create(THREE, input = {}) { return build(THREE, optionsFor(options, input)); } };
}

// Scale unit primitives and batch by geometry/material. Repeated seats, trusses and
// paint marks cost one draw per material rather than one draw per object.
export function builder(T, name) {
  const object = new T.Group(); object.name = name;
  const geometries = new Set(), materials = new Set(), textures = new Set();
  const geometryCache = new Map(), materialCache = new Map(), batches = new Map();
  const children = [], updates = [], handlers = new Map();
  const temp = new T.Object3D();
  let disposed = false;
  const ownGeo = g => (geometries.add(g), g);
  function geom(key, make) { if (!geometryCache.has(key)) geometryCache.set(key, ownGeo(make())); return geometryCache.get(key); }
  function mat(color, extra = {}) {
    const key = JSON.stringify([color, extra]);
    if (!materialCache.has(key)) {
      const { basic, ...rest } = extra;
      const m = basic ? new T.MeshBasicMaterial({ color, ...rest }) : new T.MeshStandardMaterial({ color, roughness: 0.72, metalness: 0.06, ...rest });
      materials.add(m); materialCache.set(key, m);
    }
    return materialCache.get(key);
  }
  function add(g, m, p = [0, 0, 0], s = [1, 1, 1], r = [0, 0, 0], parent = null) {
    if (parent) {
      const mesh = new T.Mesh(g, m); mesh.position.set(...p); mesh.scale.set(...s); mesh.rotation.set(r[0] || 0, r[1] || 0, r[2] || 0);
      mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh;
    }
    let list = batches.get(g); if (!list) { list = new Map(); batches.set(g, list); }
    if (!list.has(m)) list.set(m, []);
    temp.position.set(...p); temp.scale.set(...s); temp.rotation.set(r[0] || 0, r[1] || 0, r[2] || 0); temp.updateMatrix();
    list.get(m).push(temp.matrix.clone());
  }
  const box = (m, w, h, d, x = 0, y = h / 2, z = 0, r = [0, 0, 0], parent) => add(geom('box', () => new T.BoxGeometry(1, 1, 1)), m, [x, y, z], [w, h, d], r, parent);
  const cyl = (m, radius, height, x = 0, y = height / 2, z = 0, r = [0, 0, 0], parent, segments = 12) => add(geom('cyl' + segments, () => new T.CylinderGeometry(1, 1, 1, segments)), m, [x, y, z], [radius, height, radius], r, parent);
  const cone = (m, radius, height, x = 0, y = height / 2, z = 0, parent) => add(geom('cone', () => new T.ConeGeometry(1, 1, 10)), m, [x, y, z], [radius, height, radius], [0, 0, 0], parent);
  const sphere = (m, radius, x = 0, y = radius, z = 0, scale = [1, 1, 1], parent) => add(geom('sphere', () => new T.SphereGeometry(1, 12, 8)), m, [x, y, z], scale.map(v => v * radius), [0, 0, 0], parent);
  function rod(m, a, c, radius = 0.035, parent) {
    const av = new T.Vector3(...a), cv = new T.Vector3(...c), delta = cv.clone().sub(av), length = delta.length();
    temp.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), delta.normalize());
    const e = new T.Euler().setFromQuaternion(temp.quaternion);
    return cyl(m, radius, length, (a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2, [e.x, e.y, e.z], parent, 6);
  }
  function ring(m, radius, tube, p = [0, 0, 0], r = [Math.PI / 2, 0, 0], parent, segments = 64) {
    return add(geom(`ring${radius}/${tube}/${segments}`, () => new T.TorusGeometry(radius, tube, 4, segments)), m, p, [1, 1, 1], r, parent);
  }
  function stripe(m, a, c, width = 0.05, y = 0.012) {
    const dx = c[0] - a[0], dz = c[1] - a[1];
    return box(m, width, 0.008, Math.hypot(dx, dz), (a[0] + c[0]) / 2, y, (a[1] + c[1]) / 2, [0, Math.atan2(dx, dz), 0]);
  }
  function path(m, points, width = 0.05, y = 0.012) { for (let i = 1; i < points.length; i++) stripe(m, points[i - 1], points[i], width, y); }
  function rect(m, w, d, x = 0, z = 0, width = 0.05, y = 0.012) {
    path(m, [[x-w/2,z-d/2],[x+w/2,z-d/2],[x+w/2,z+d/2],[x-w/2,z+d/2],[x-w/2,z-d/2]], width, y);
  }
  function wire(points, color = '#d5e0e9', opacity = 1, parent) {
    const g=ownGeo(new T.BufferGeometry());g.setAttribute('position',new T.Float32BufferAttribute(points,3));
    const m=new T.LineBasicMaterial({color,transparent:opacity<1,opacity});materials.add(m);
    const mesh=new T.LineSegments(g,m);(parent||object).add(mesh);return mesh;
  }
  function canvas(w, h, draw) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const ctx = c.getContext('2d'); draw(ctx, w, h);
    const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4; textures.add(tex);
    return { canvas: c, ctx, texture: tex };
  }
  function text(content, w, h, p, r = [0, 0, 0], config = {}, parent) {
    const draw = (ctx, cw, ch, value) => {
      ctx.clearRect(0, 0, cw, ch);
      ctx.fillStyle = config.bg || '#0a0f1f'; ctx.fillRect(0, 0, cw, ch);
      ctx.fillStyle = config.color || '#f4f7ff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = `700 ${Math.floor(ch * 0.64)}px "Arial Narrow", "Hiragino Sans", sans-serif`;
      ctx.fillText(String(value).slice(0, 64), cw / 2, ch / 2, cw * 0.88);
      if (config.rule !== false) { ctx.fillStyle = config.accent || '#22e3ff'; ctx.fillRect(cw * 0.04, ch * 0.89, cw * 0.92, ch * 0.025); }
    };
    const c = canvas(512, 128, (ctx, cw, ch) => draw(ctx, cw, ch, content));
    const m = new T.MeshBasicMaterial({ map: c.texture, side: T.DoubleSide, toneMapped: false, transparent: config.transparent === true, depthWrite: config.transparent !== true }); materials.add(m);
    const mesh = new T.Mesh(geom('plane', () => new T.PlaneGeometry(1, 1)), m);
    mesh.position.set(...p); mesh.rotation.set(...r); mesh.scale.set(w, h, 1); (parent || object).add(mesh);
    return { mesh, set(value) { draw(c.ctx, 512, 128, value); c.texture.needsUpdate = true; } };
  }
  function group(name, p = [0, 0, 0]) { const g = new T.Group(); g.name = name; g.position.set(...p); object.add(g); return g; }
  function child(asset) { object.add(asset.object); children.push(asset); return asset; }
  function finish(anchors, bounds, extra = {}) {
    for (const [g, materialGroups] of batches) for (const [m, transforms] of materialGroups) {
      const mesh = new T.InstancedMesh(g, m, transforms.length);
      for (let i = 0; i < transforms.length; i++) mesh.setMatrixAt(i, transforms[i]);
      mesh.instanceMatrix.needsUpdate = true; mesh.castShadow = true; mesh.receiveShadow = true;
      object.add(mesh);
    }
    batches.clear();
    const stats = { triangles: 0, drawCalls: 0 };
    object.traverse(o => { if (o.isMesh || o.isPoints || o.isLine) {
      const n = o.isInstancedMesh ? o.count : 1;
      if (o.isMesh) stats.triangles += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3 * n;
      stats.drawCalls += Array.isArray(o.material) ? o.material.length : 1;
    } });
    return { object, anchors, bounds, stats,
      update(dt, t) { if (disposed) return; for (const u of updates) u(dt, t); for (const c of children) if (c.update) c.update(dt, t); },
      setState(name, value) { if (!disposed && handlers.has(name)) handlers.get(name)(value); },
      dispose() {
        if (disposed) return; disposed = true;
        for (const c of children) c.dispose();
        object.traverse(o => { if (o.isInstancedMesh && o.dispose) o.dispose(); if (o.isLight && o.dispose) o.dispose(); });
        for (const g of geometries) g.dispose(); for (const m of materials) m.dispose(); for (const t of textures) t.dispose();
        object.removeFromParent(); object.clear(); updates.length = 0; handlers.clear();
        geometries.clear(); materials.clear(); textures.clear(); geometryCache.clear(); materialCache.clear(); children.length = 0;
      }, ...extra };
  }
  return { T, object, mat, geom, ownGeo, add, box, cyl, cone, sphere, rod, ring, stripe, path, rect, wire, canvas, text, group, child, finish, updates, handlers, materials, textures };
}
export const v3 = (T, x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
export const camera = (T, position, lookAt = [0, 0, 0]) => ({ position: new T.Vector3(...position), lookAt: new T.Vector3(...lookAt) });
export function rig(b, time = 'night', type = 'stadium') {
  const T = b.T, g = b.group('light-rig');
  const day = ['day', 'morning'].includes(time), warm = ['sunset', 'evening'].includes(time);
  const indoor = type === 'gymnasium', future = type === 'future';
  const hemi = new T.HemisphereLight(day ? 0xd6edff : indoor ? 0xa6b6ce : 0x8daee2, indoor ? 0xa36c3d : 0x28364c, day ? 1.35 : .85);
  const key = new T.DirectionalLight(warm ? 0xffb36b : indoor ? 0xffe3b4 : 0xffebd7, day ? 2.6 : indoor ? 2.1 : 2.5);
  key.name='key-light';
  key.position.set(warm ? -34 : -20, warm ? 12 : 38, -24);
  const fill = new T.DirectionalLight(future ? 0x70cfff : 0x9bd6ff, day ? .45 : .85); fill.position.set(26, 16, 15);
  const rim = new T.DirectionalLight(indoor ? 0xffd19a : 0x7ce3ff, day ? .6 : 1.2); rim.position.set(-12,12,38);
  g.add(hemi, key, key.target, fill, fill.target, rim, rim.target); return g;
}
export function arch(b, x, z, width, height, text = 'ORPHE', color = '#22e3ff') {
  const frame = b.mat('#17243b'), glow = b.mat(color, { basic: true });
  for (const s of [-1, 1]) { b.box(frame, 0.3, height, 0.5, x+s*width/2, height/2, z); b.box(glow, 0.06, height-0.3, 0.52, x+s*width/2, height/2, z); }
  b.box(frame, width+0.6, 0.7, 0.5, x, height, z); b.text(text, width*0.85, 0.5, [x,height,z-0.26], [0,Math.PI,0]);
}
export function stand(b, { x, z = 0, rows = 8, columns = 64, spacing = 0.58, direction = -1, seats = true }) {
  const concrete = b.mat('#28384d'), seat = b.mat('#274e6f',{side:b.T.DoubleSide}), accent = b.mat('#34bcca',{side:b.T.DoubleSide}), rail = b.mat('#9aaabb');
  const chair=b.geom('stand-chair',()=>{const g=new b.T.BufferGeometry();g.setAttribute('position',new b.T.Float32BufferAttribute([
    -0.25,0.18,-0.215, 0.25,0.18,0.215, 0.25,0.18,-0.215, -0.25,0.18,-0.215, -0.25,0.18,0.215, 0.25,0.18,0.215,
    0.25,0.18,-0.215, 0.25,0.63,-0.215, 0.25,0.63,0.215, 0.25,0.18,-0.215, 0.25,0.63,0.215, 0.25,0.18,0.215
  ],3));g.computeVertexNormals();return g;});
  const positions = [];
  for (let r = 0; r < rows; r++) {
    const px = x + direction * r * 0.9, y = 0.5 + r * 0.52;
    b.box(concrete, 0.92, y, columns*spacing, px, y/2, z);
    for (let c = 0; c < columns; c++) {
      const pz = z + (c-(columns-1)/2)*spacing;
      if (c % 18 >= 16) { b.box(rail, 0.07, 0.015, spacing*0.8, px-direction*0.4,y+0.014,pz); continue; }
      if (seats) b.add(chair,(c+r)%7===0?accent:seat,[px,y,pz],[1,1,1],[0,direction<0?Math.PI:0,0]);
      positions.push([px, y+0.22,pz]);
    }
  }
  b.box(rail, 0.06,0.07,columns*spacing,x-direction*0.5,1.3,z);
  return positions;
}
export function net(b, width, height, p = [0,0,0], cell = 0.25, color = '#d5e0e9') {
  const [x,y,z] = p, points=[];
  for (let u = -width/2; u <= width/2+0.001; u += cell) points.push(x+u,y,z,x+u,y+height,z);
  for (let v = 0; v <= height+0.001; v += cell) points.push(x-width/2,y+v,z,x+width/2,y+v,z);
  return b.wire(points,color);
}
