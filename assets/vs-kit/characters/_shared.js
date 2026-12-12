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
  function kit() {
    const u={track:'singlet',team:'court'}[options.uniform]||options.uniform;
    const female=options.presentation==='female',full=['training','futuristic'].includes(u);
    const bare=(u==='boxing'||u==='swim')&&!female,crop=u==='crop'||(u==='boxing'&&female);
    const x=t=>(.501+t*.47)*512,y=h=>(1-(.065+(h-.48)/.4*.92))*512;
    ctx.save();ctx.beginPath();ctx.rect(256,0,242,484);ctx.clip();ctx.fillStyle=options.skinTone;ctx.fillRect(256,0,242,484);
    if(!bare){
      ctx.fillStyle=options.primary;ctx.beginPath();
      const hem=crop?.687:['singlet','distance','throwing','court'].includes(u)?.577:.48;
      const top=full?[[0,.842],[1,.842]]:[[0,.741],[.07,.785],[.12,.842],[.165,.841],[.18,.806],[.25,.792],[.32,.806],[.335,.841],[.38,.842],[.43,.785],[.5,.741],[.61,.775],[.69,.842],[.73,.839],[.75,.822],[.77,.839],[.81,.842],[.89,.775],[1,.741]];
      ctx.moveTo(x(top[0][0]),y(top[0][1]));
      for(let i=1;i<top.length;i++){const a=top[i-1],b=top[i];ctx.quadraticCurveTo(x((a[0]+b[0])/2),y(a[1]),x(b[0]),y(b[1]));}
      ctx.lineTo(x(1),y(hem+.008));ctx.quadraticCurveTo(x(.75),y(hem-.012),x(.5),y(hem+.008));ctx.quadraticCurveTo(x(.25),y(hem-.012),x(0),y(hem+.008));ctx.closePath();ctx.fill();
      ctx.save();ctx.clip();
      // Sweeping side insets and fine piping follow the cylindrical fabric UVs.
      for(const side of [0,.5,1]){
        ctx.fillStyle=options.secondary;ctx.beginPath();ctx.moveTo(x(side-.105),y(.80));ctx.bezierCurveTo(x(side-.095),y(.73),x(side-.028),y(.65),x(side-.065),y(.49));ctx.lineTo(x(side+.065),y(.49));ctx.bezierCurveTo(x(side+.028),y(.65),x(side+.095),y(.73),x(side+.105),y(.80));ctx.closePath();ctx.fill();
        ctx.strokeStyle=options.accent;ctx.lineWidth=1.4;ctx.stroke();
      }
      ctx.strokeStyle=options.accent;ctx.lineWidth=2.4;
      ctx.beginPath();ctx.moveTo(x(.10),y(.765));ctx.quadraticCurveTo(x(.25),y(.748),x(.40),y(.765));ctx.stroke();
      ctx.beginPath();ctx.moveTo(x(.60),y(.770));ctx.quadraticCurveTo(x(.75),y(.735),x(.90),y(.770));ctx.stroke();
      ctx.restore();
    }
    if(['singlet','distance','court','throwing','boxing'].includes(u)){
      ctx.fillStyle=options.secondary;ctx.fillRect(256,y(.566),242,484-y(.566));
    }
    ctx.restore();texture.needsUpdate=true;
  }
  function expression(name) {
    ctx.fillStyle = options.skinTone; ctx.fillRect(0, 0, 256, 256);
    // This tile is projected only on the front of the head, leaving the hair independent.
    const shade = ctx.createLinearGradient(0, 50, 0, 256); shade.addColorStop(0, 'rgba(140,71,40,0)'); shade.addColorStop(1, 'rgba(92,39,26,.14)');
    ctx.fillStyle = shade; ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#30242b'; ctx.lineCap = 'round'; ctx.lineWidth = 4;
    if (options.face !== 'none') {
      for (const x of [78,178]) {
        // Dark almond-shaped eyes carry one quiet catchlight, never circular outlines.
        ctx.fillStyle='#342824';ctx.beginPath();ctx.moveTo(x-17,126);ctx.quadraticCurveTo(x-3,116,x+17,124);ctx.quadraticCurveTo(x+3,132,x-17,126);ctx.fill();
        ctx.fillStyle='#d8c3ad';ctx.beginPath();ctx.ellipse(x-7,124,4.5,2.1,0,0,Math.PI*2);ctx.fill();
        ctx.fillStyle='#f1ede1';ctx.fillRect(x+1,122,2.4,2.4);
        if(options.face==='detailed'){
          const tilt=name==='focus'||name==='effort'?(x<128?3:-3):0;
          ctx.lineWidth=5;ctx.strokeStyle=options.hairColor||'#30242b';ctx.beginPath();ctx.moveTo(x-18,109-tilt);ctx.quadraticCurveTo(x,104,x+16,110+tilt);ctx.stroke();
          ctx.strokeStyle='rgba(84,42,29,.18)';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x-13,136);ctx.quadraticCurveTo(x,141,x+14,136);ctx.stroke();
        }
      }
      ctx.strokeStyle='rgba(73,33,24,.65)';ctx.lineWidth=2.6;ctx.beginPath();
      ctx.moveTo(110,183);ctx.quadraticCurveTo(128,name==='smile'?191:name==='effort'?181:184,146,183);ctx.stroke();
      ctx.strokeStyle='rgba(244,180,147,.30)';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(115,188);ctx.quadraticCurveTo(128,191,141,188);ctx.stroke();
      if(options.face==='detailed'){
        ctx.strokeStyle='rgba(75,35,25,.28)';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(120,155);ctx.quadraticCurveTo(128,160,136,155);ctx.stroke();
      }
    }
    texture.needsUpdate = true;
  }
  kit();print(options.number || '', options.nameText || ''); expression(options.expression || 'neutral');
  return { texture, expression, print };
}

// A connected indexed surface. Adjacent branches share boundary vertices and weights,
// so elbow/knee/shoulder flexion cannot open a crack between separate primitives.
export class SkinSurface {
  constructor(T,rig){this.T=T;this.rig=rig;this.p=[];this.c=[];this.uv=[];this.si=[];this.sw=[];this.faces=[];this.faceColors=[];this.parts={};this.color=new T.Color();}
  vertex(p,color,weights,uv=[.99,.99],part='body'){
    const id=this.p.length/3;this.p.push(...p);this.color.set(color);this.c.push(this.color.r,this.color.g,this.color.b);this.uv.push(...uv);
    const entries=Object.entries(weights).filter(([,w])=>w>0),sum=entries.reduce((s,[,w])=>s+w,0);
    for(let i=0;i<4;i++){this.si.push(entries[i]?this.rig.bones.indexOf(this.rig.anchors[entries[i][0]]):0);this.sw.push(entries[i]?entries[i][1]/sum:0);}
    (this.parts[part]??=[]).push(id);return id;
  }
  point(i){return this.p.slice(i*3,i*3+3);}
  centre(ids){const c=[0,0,0];for(const i of ids)for(let k=0;k<3;k++)c[k]+=this.p[i*3+k]/ids.length;return c;}
  face(a,b,c,out,color=null){
    const p=this.point(a),q=this.point(b),r=this.point(c),u=q.map((x,i)=>x-p[i]),v=r.map((x,i)=>x-p[i]);
    const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
    if(n.reduce((s,x,i)=>s+x*out[i],0)<0)this.faces.push(a,c,b);else this.faces.push(a,b,c);this.faceColors.push(color);
  }
  bridge(a,b,colorAt=null){
    const ca=this.centre(a),cb=this.centre(b),center=ca.map((x,i)=>(x+cb[i])/2);
    for(let j=0;j<a.length;j++){const k=(j+1)%a.length,ids=[a[j],a[k],b[k],b[j]],mid=this.centre(ids),out=mid.map((x,i)=>x-center[i]);const color=colorAt?.(mid);this.face(ids[0],ids[1],ids[2],out,color);this.face(ids[0],ids[2],ids[3],out,color);}
  }
  cap(ring,color,weights,sign,part){const p=this.centre(ring),id=this.vertex(p,color,weights,[.99,.99],part);for(let j=0;j<ring.length;j++)this.face(id,ring[j],ring[(j+1)%ring.length],[0,sign,0]);}
  geometry(){
    // Complex shoulder branches need a consistent winding even where a local radial
    // normal is ambiguous. Propagate orientation over shared edges before averaging.
    const edges=new Map(),links=Array.from({length:this.faces.length/3},()=>[]);
    for(let f=0;f<links.length;f++)for(let k=0;k<3;k++){
      const a=this.faces[f*3+k],b=this.faces[f*3+(k+1)%3],key=a<b?`${a}/${b}`:`${b}/${a}`;
      if(edges.has(key)){const e=edges.get(key),same=e.a===a;links[f].push([e.f,same]);links[e.f].push([f,same]);}else edges.set(key,{a,f});
    }
    const flips=new Int8Array(links.length);flips.fill(-1);flips[0]=0;const todo=[0];
    while(todo.length){const f=todo.pop();for(const [n,same] of links[f])if(flips[n]<0){flips[n]=flips[f]^(same?1:0);todo.push(n);}}
    for(let f=0;f<flips.length;f++)if(flips[f]===1){const at=f*3,t=this.faces[at+1];this.faces[at+1]=this.faces[at+2];this.faces[at+2]=t;}
    let volume=0;for(let i=0;i<this.faces.length;i+=3){const a=this.point(this.faces[i]),b=this.point(this.faces[i+1]),c=this.point(this.faces[i+2]);volume+=a[0]*(b[1]*c[2]-b[2]*c[1])+a[1]*(b[2]*c[0]-b[0]*c[2])+a[2]*(b[0]*c[1]-b[1]*c[0]);}
    if(volume<0)for(let i=0;i<this.faces.length;i+=3){const t=this.faces[i+1];this.faces[i+1]=this.faces[i+2];this.faces[i+2]=t;}
    const T=this.T,g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(this.p,3));g.setAttribute('color',new T.Float32BufferAttribute(this.c,3));g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2));g.setAttribute('skinIndex',new T.Uint16BufferAttribute(this.si,4));g.setAttribute('skinWeight',new T.Float32BufferAttribute(this.sw,4));g.setIndex(this.faces);g.computeVertexNormals();
    // Split only colour seams; coincident vertices retain identical normals and bone weights.
    const out=g.toNonIndexed(),colors=out.attributes.color,uv=out.attributes.uv,parts={};
    const names=new Map();for(const [name,ids] of Object.entries(this.parts))for(const id of ids)names.set(id,name);
    for(let i=0;i<this.faces.length;i++){
      const part=names.get(this.faces[i]);(parts[part]??=[]).push(i);
      const color=this.faceColors[Math.floor(i/3)];if(color){this.color.set(color);colors.setXYZ(i,this.color.r,this.color.g,this.color.b);uv.setXY(i,.99,.99);}
    }
    // Unwrap the single body seam at +X without duplicating deforming topology.
    for(let i=0;i<uv.count;i+=3){
      const us=[uv.getX(i),uv.getX(i+1),uv.getX(i+2)];
      if(us.every(u=>u>=.5009&&u<=.9711)&&Math.max(...us)-Math.min(...us)>.235)
        for(let j=0;j<3;j++)if(us[j]<.736)uv.setX(i+j,us[j]+.47);
    }
    const normals=out.attributes.normal;
    for(let i=0;i<colors.count;i++){
      const part=names.get(this.faces[i]),p=this.point(this.faces[i]),H=this.rig.measurements?.height||1.8;
      let shade=.96+.04*Math.max(0,normals.getY(i));
      if(part==='head'&&p[1]<H*.89)shade*=.92;
      if((part?.startsWith('arm')||part?.startsWith('deltoid'))&&p[0]*normals.getX(i)<0)shade*=.94;
      if(part?.startsWith('leg')&&p[0]*normals.getX(i)<0)shade*=.95;
      colors.setXYZ(i,colors.getX(i)*shade,colors.getY(i)*shade,colors.getZ(i)*shade);
    }
    out.userData.parts=parts;out.computeBoundingSphere();g.dispose();return out;
  }
}
