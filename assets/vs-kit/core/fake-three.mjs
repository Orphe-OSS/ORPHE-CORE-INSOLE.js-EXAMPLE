// Structural test double only: geometry and transforms are deliberately reduced.
// Never use these values for visual, numeric-budget or performance assertions.
class Vector3 {
  constructor(x = 0, y = 0, z = 0) { this.isVector3 = true; this.set(x, y, z); }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  setScalar(s) { return this.set(s, s, s); }
  copy(v) { return this.set(v.x, v.y, v.z); }
  clone() { return new this.constructor().copy(this); }
  fromArray(a, i = 0) { return this.set(a[i], a[i + 1], a[i + 2]); }
  toArray(a = [], i = 0) { a[i] = this.x; a[i + 1] = this.y; a[i + 2] = this.z; return a; }
  add(v) { this.x += v.x; this.y += v.y; this.z += v.z; return this; }
  sub(v) { this.x -= v.x; this.y -= v.y; this.z -= v.z; return this; }
  multiplyScalar(s) { this.x *= s; this.y *= s; this.z *= s; return this; }
  addScaledVector(v, s) { this.x += v.x * s; this.y += v.y * s; this.z += v.z * s; return this; }
  lengthSq() { return this.x ** 2 + this.y ** 2 + this.z ** 2; }
  length() { return Math.sqrt(this.lengthSq()); }
  normalize() { return this.multiplyScalar(1 / (this.length() || 1)); }
  dot(v) { return this.x * v.x + this.y * v.y + this.z * v.z; }
  distanceTo(v) { return Math.hypot(this.x - v.x, this.y - v.y, this.z - v.z); }
  lerp(v, t) { this.x += (v.x - this.x) * t; this.y += (v.y - this.y) * t; this.z += (v.z - this.z) * t; return this; }
  fromBufferAttribute(a, i) { return this.set(a.getX(i), a.getY(i), a.getZ(i)); }
  applyMatrix4(m) { return this.add(m.p || { x: 0, y: 0, z: 0 }); }
  applyMatrix3() { return this; } applyQuaternion() { return this; }
  setFromMatrixPosition(m) { return this.copy(m.p); }
}
class Euler extends Vector3 { constructor(...args) { super(...args); this.isEuler = true; this.order = 'XYZ'; } setFromQuaternion() { return this; } }
class Quaternion extends Vector3 {
  constructor(x = 0, y = 0, z = 0, w = 1) { super(x, y, z); this.w = w; this.isQuaternion = true; }
  set(x, y, z, w = 1) { super.set(x, y, z); this.w = w; return this; }
  copy(q) { super.copy(q); this.w = q.w; return this; }
  slerp() { return this; } setFromEuler() { return this; } setFromUnitVectors() { return this; } invert() { return this; } multiplyQuaternions() { return this; } multiply() { return this; }
}
class Matrix4 {
  constructor() { this.p = new Vector3(); this.elements = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; }
  clone() { return new this.constructor().copy(this); } copy(m) { this.p.copy(m.p); return this; }
  compose(p) { this.p.copy(p); return this; } setPosition(x, y, z) { this.p.copy(typeof x === 'object' ? x : new Vector3(x, y, z)); return this; }
  makeTranslation(x, y, z) { return this.setPosition(x, y, z); }
  makeScale() { return this; } multiplyMatrices(a, b) { this.p.copy(a.p).add(b.p); return this; }
  getNormalMatrix() { return this; } invert() { return this; } identity() { this.p.set(0, 0, 0); return this; }
}
class Object3D {
  constructor() { this.isObject3D = true; this.children = []; this.position = new Vector3(); this.rotation = new Euler(); this.quaternion = new Quaternion(); this.scale = new Vector3(1, 1, 1); this.matrix = new Matrix4(); this.matrixWorld = new Matrix4(); this.visible = true; this.userData = {}; }
  add(...children) { for (const child of children) { child.parent = this; this.children.push(child); } return this; }
  remove(child) { this.children = this.children.filter(c => c !== child); child.parent = null; return this; }
  clear() { for (const c of this.children) c.parent = null; this.children = []; }
  removeFromParent() { this.parent?.remove(this); }
  getObjectByName(name) { if(this.name===name)return this;for(const child of this.children){const found=child.getObjectByName(name);if(found)return found;} }
  traverse(fn) { fn(this); for (const child of this.children) child.traverse(fn); }
  updateMatrix() { this.matrix.compose(this.position); }
  updateMatrixWorld() { this.updateMatrix(); this.matrixWorld.copy(this.matrix); if (this.parent) this.matrixWorld.p.add(this.parent.matrixWorld.p); for (const child of this.children) child.updateMatrixWorld(); }
  updateWorldMatrix() { this.updateMatrixWorld(); }
  getWorldScale(target) { return target.copy(this.scale); }
  getWorldPosition(target) { return target.copy(this.matrixWorld.p); } getWorldQuaternion(target) { return target.copy(this.quaternion); }
  worldToLocal(v) { return v.sub(this.matrixWorld.p); } localToWorld(v) { return v.add(this.matrixWorld.p); } lookAt() {} dispose() { this.disposed = true; }
}
class Attribute {
  constructor(array, itemSize = 1) { this.array = ArrayBuffer.isView(array) ? array.slice() : Array.from(array); this.itemSize = itemSize; this.count = this.array.length / itemSize; }
  getX(i) { return this.array[i * this.itemSize] || 0; } getY(i) { return this.array[i * this.itemSize + 1] || 0; } getZ(i) { return this.array[i * this.itemSize + 2] || 0; }
  getW(i) { return this.array[i * this.itemSize + 3] || 0; }
  setUsage(value) { this.usage = value; return this; }
  clone() { return new this.constructor(this.array, this.itemSize); }
  setX(i,x) { this.array[i*this.itemSize]=x; return this; }
  setY(i,y) { this.array[i*this.itemSize+1]=y; return this; }
  setZ(i,z) { this.array[i*this.itemSize+2]=z; return this; }
  setXY(i, x, y) { this.array[i * this.itemSize] = x; this.array[i * this.itemSize + 1] = y; return this; }
  setXYZ(i, x, y, z) { this.setXY(i, x, y); this.array[i * this.itemSize + 2] = z; return this; }
}
class Geometry {
  constructor() { this.userData = {}; this.isBufferGeometry = true; this.attributes = { position: new Attribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3), normal: new Attribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3), uv: new Attribute([0, 0, 1, 0, 0, 1], 2) }; this.groups = []; this.index = new Attribute([0, 1, 2]); }
  setAttribute(key, value) { this.attributes[key] = value; return this; } setIndex(value) { this.index = Array.isArray(value) ? new Attribute(value) : value; return this; }
  computeVertexNormals() { this.attributes.normal = new Attribute(new Array(this.attributes.position.count * 3).fill(0), 3); }
  computeBoundingSphere() {} computeBoundingBox() { const p=this.attributes.position;this.boundingBox={min:new Vector3(Infinity,Infinity,Infinity),max:new Vector3(-Infinity,-Infinity,-Infinity)};for(let i=0;i<p.count;i++)for(const [key,method] of [['x','getX'],['y','getY'],['z','getZ']]){this.boundingBox.min[key]=Math.min(this.boundingBox.min[key],p[method](i));this.boundingBox.max[key]=Math.max(this.boundingBox.max[key],p[method](i));} } toNonIndexed() {
    if (!this.index) return this;
    const g = new Geometry(); g.index = null; g.attributes = {};
    for (const [key, a] of Object.entries(this.attributes)) {
      const values = [];
      for (const i of this.index.array) for (let k = 0; k < a.itemSize; k++) values.push(a.array[i * a.itemSize + k]);
      g.setAttribute(key, new a.constructor(values, a.itemSize));
    }
    g.groups = this.groups.map(group => ({ ...group }));
    g.userData = { ...this.userData }; return g;
  } translate() { return this; } rotateX() { return this; } rotateY() { return this; } rotateZ() { return this; } scale() { return this; } dispose() { this.disposed = true; }
}
class Color {
  constructor(value) { this.set(value); }
  set() { this.r = this.g = this.b = .5; return this; } setRGB(r, g, b) { this.r = r; this.g = g; this.b = b; return this; }
  copy(c) { return this.setRGB(c.r, c.g, c.b); } clone() { return new Color().copy(this); }
  lerp() { return this; } multiplyScalar(s) { this.r *= s; this.g *= s; this.b *= s; return this; }
  toArray(a = [], i = 0) { a[i] = this.r; a[i + 1] = this.g; a[i + 2] = this.b; return a; }
}
class Material { constructor(options = {}) { Object.assign(this, options); this.color = new Color(options.color); this.emissive = new Color(); } dispose() { this.disposed = true; } }
class Mesh extends Object3D { constructor(geometry, material) { super(); this.isMesh = true; this.geometry = geometry; this.material = material; } }
class InstancedMesh extends Mesh { constructor(g, m, count) { super(g, m); this.isInstancedMesh = true; this.count = count; this.instanceMatrix = {}; } setMatrixAt() {} setColorAt() { this.instanceColor = {}; } }
class Bone extends Object3D { constructor() { super(); this.isBone = true; } }
class SkinnedMesh extends Mesh { constructor(...args) { super(...args); this.isSkinnedMesh = true; this.bindMatrix = new Matrix4(); this.bindMatrixInverse = new Matrix4(); } bind(skeleton, matrix = new Matrix4()) { this.skeleton = skeleton; this.bindMatrix.copy(matrix); this.bindMatrixInverse.copy(matrix).invert(); } }
class Points extends Mesh { constructor(...args) { super(...args); this.isMesh = false; this.isPoints = true; } }
class LineSegments extends Points { constructor(...args) { super(...args); this.isPoints = false; this.isLine = true; } }
class Light extends Object3D { constructor(color, intensity = 1) { super(); this.isLight = true; this.color = new Color(color); this.intensity = intensity; this.target = new Object3D(); this.shadow = { mapSize: { set() {} }, camera: {} }; } }
class Texture { constructor(image) { this.isTexture = true; this.image = image; this.repeat = new Vector3(); this.offset=new Vector3(); this.center=new Vector3(); } dispose() { this.disposed = true; } }
class Shape { quadraticCurveTo() { return this; } bezierCurveTo() { return this; } moveTo() { return this; } lineTo() { return this; } absarc() { return this; } closePath() { return this; } }
class Skeleton { constructor(bones, inverses) { this.bones = bones.slice(); this.boneInverses = inverses || bones.map(() => new Matrix4()); this.boneMatrices = new Float32Array(bones.length * 16); } update() {} dispose() { this.disposed = true; } }
export const fakeTHREE = { Vector2: Vector3, Vector3, CatmullRomCurve3: class { constructor(points){this.points=points;} }, Euler, Quaternion, Matrix4, Matrix3: Matrix4, Object3D, Group: Object3D, Bone, Skeleton, Mesh, InstancedMesh, SkinnedMesh, Points, LineSegments, Color, Shape,
  BufferGeometry: Geometry, BufferAttribute: Attribute, Float32BufferAttribute: class extends Attribute { constructor(a,s) { super(new Float32Array(a),s); } }, Uint16BufferAttribute: class extends Attribute { constructor(a,s) { super(new Uint16Array(a),s); } }, CanvasTexture: Texture, DataTexture: Texture,
  SRGBColorSpace: 'srgb', BackSide: 1, FrontSide: 0, DoubleSide: 2, RepeatWrapping: 1000 };
for (const name of ['Box', 'Cone', 'Cylinder', 'Icosahedron', 'Octahedron', 'Plane', 'Sphere', 'Torus', 'Shape', 'Extrude', 'Tube', 'Lathe', 'Circle', 'Ring']) fakeTHREE[`${name}Geometry`] = Geometry;
for (const name of ['MeshBasic', 'MeshStandard', 'MeshLambert', 'LineBasic', 'Points']) fakeTHREE[`${name}Material`] = Material;
for (const name of ['Directional', 'Hemisphere', 'Spot', 'Point']) fakeTHREE[`${name}Light`] = Light;
fakeTHREE.IcosahedronGeometry = class extends Geometry { constructor(){super();const f=(1+Math.sqrt(5))/2;const p=[-1,f,0,1,f,0,-1,-f,0,1,-f,0,0,-1,f,0,1,f,0,-1,-f,0,1,-f,f,0,-1,f,0,1,-f,0,-1,-f,0,1];this.attributes.position=new Attribute(p,3);} };
export function installCanvasDouble() {
  const context = new Proxy({ createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4),width:w,height:h}) }, { get: (target, key) => key in target ? target[key] : key.startsWith('create') ? () => ({ addColorStop() {} }) : () => {} });
  globalThis.document = { createElement: () => ({ width: 512, height: 512, getContext: () => context }) };
}
