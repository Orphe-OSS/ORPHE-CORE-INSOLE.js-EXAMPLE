// rope.js — the glowing rope: a tube that bends, scrapes the floor and leaves a fan of light behind it.
//
// The rope hangs between two ends A and B (the player's handles, or the two turners' hands) that lie
// roughly along x. It bulges away from the A–B axis in the direction (0, -cos φ, -sin φ):
//   φ = 0  under the feet,  φ = π/2 behind,  φ = π over the head,  φ = 3π/2 in front.
// The middle lags behind the ends in proportion to the speed (that is the "whip"), and whatever
// would go below the floor slides along it.
import * as THREE from 'three';

const TAU = Math.PI * 2;
const smooth = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };

export class Rope {
  /**
   * reach: how far the middle of the rope is from the A–B axis [m]
   * power: shape of the bow (0.5 = round U of a short rope, 1 = long rope)
   */
  constructor({ segments = 56, radius = 0.011, reach = 1.08, power = 0.5, trailRows = 9, floorY = 0 } = {}) {
    this.N = segments; this.radius = radius; this.reach = reach; this.power = power; this.floorY = floorY; this.K = trailRows;
    const N = segments, M = 6;
    this.M = M;
    this.center = new Float32Array((N + 1) * 3);
    this.group = new THREE.Group();

    // tube
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array((N + 1) * M * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    const idx = [];
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
      const a = i * M + j, b = i * M + (j + 1) % M, c = (i + 1) * M + j, d = (i + 1) * M + (j + 1) % M;
      idx.push(a, c, b, b, c, d);
    }
    geo.setIndex(idx);
    this.color = new THREE.Color(0.3, 2.6, 3.0);
    this.mat = new THREE.MeshBasicMaterial({ color: this.color.clone(), fog: false });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.group.add(this.mesh);

    // fan of light behind the rope (analytic motion trail: the rope drawn at earlier phases)
    const K = trailRows;
    const tg = new THREE.BufferGeometry();
    this.tpos = new Float32Array((K + 1) * (N + 1) * 3);
    const ta = new Float32Array((K + 1) * (N + 1));
    for (let k = 0; k <= K; k++) for (let i = 0; i <= N; i++) ta[k * (N + 1) + i] = Math.pow(1 - k / K, 1.8) * Math.pow(Math.sin(Math.PI * i / N), 0.6);
    tg.setAttribute('position', new THREE.BufferAttribute(this.tpos, 3).setUsage(THREE.DynamicDrawUsage));
    tg.setAttribute('aAlpha', new THREE.BufferAttribute(ta, 1));
    const tidx = [];
    for (let k = 0; k < K; k++) for (let i = 0; i < N; i++) {
      const a = k * (N + 1) + i, b = a + 1, c = a + (N + 1), d = c + 1;
      tidx.push(a, c, b, b, c, d);
    }
    tg.setIndex(tidx);
    this.trailUniforms = { uColor: { value: new THREE.Color(0.1, 0.8, 1.0) }, uOpacity: { value: 0 } };
    this.trail = new THREE.Mesh(tg, new THREE.ShaderMaterial({
      uniforms: this.trailUniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
      vertexShader: 'attribute float aAlpha; varying float vA; void main(){ vA = aAlpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 uColor; uniform float uOpacity; varying float vA; void main(){ gl_FragColor = vec4(uColor * vA * uOpacity, 1.0); }',
    }));
    this.trail.frustumCulled = false;
    this.trail.renderOrder = 4;
    this.group.add(this.trail);

    this.light = new THREE.PointLight(0x5fe8ff, 0, 4.5, 1.6);
    this.group.add(this.light);

    this.low = new THREE.Vector3();      // lowest point (where the rope touches the floor)
    this.mid = new THREE.Vector3();
    this.contact = 0;                    // 0..1 how much of the rope lies on the floor
    this._row = new Float32Array((N + 1) * 3);
    this.lag = 0;
    this.glow = 1;
  }

  setColor(r, g, b) { this.color.setRGB(r, g, b); }

  /** Centre line for one phase into `out`. */
  _curve(out, A, B, phase, lag, limp, limpZ) {
    const N = this.N, fy = this.floorY + this.radius;
    for (let i = 0; i <= N; i++) {
      const s = i / N;
      const w = Math.sin(Math.PI * s);
      const p = Math.pow(w, this.power);
      const ph = phase - lag * w * w;
      const r = this.reach * p;
      let x = A.x + (B.x - A.x) * s;
      let y = A.y + (B.y - A.y) * s - Math.cos(ph) * r;
      let z = A.z + (B.z - A.z) * s - Math.sin(ph) * r;
      if (limp > 0) {
        // falling in a heap around the feet
        const e = limp * limp;
        y = y + (fy - y) * Math.min(1, e * 1.4) * Math.min(1, p * 3);
        z = z + (limpZ + 0.1 * Math.sin(s * 23) * w - z) * smooth(limp) * p;
        x += 0.05 * Math.sin(s * 31 + 1) * smooth(limp) * w;
      }
      if (y < fy) y = fy;
      out[i * 3] = x; out[i * 3 + 1] = y; out[i * 3 + 2] = z;
    }
  }

  /**
   * A, B: world positions of the two ends. rs: { state, phase, omega, since } from the conductor.
   * limpZ: where the rope falls when caught (z of the feet).
   */
  update(A, B, rs, dt, limpZ = -0.12) {
    const N = this.N, M = this.M;
    const spinning = rs.state === 'spin' || rs.state === 'swing';
    const omega = spinning ? rs.omega : 0;
    const lagTarget = Math.min(0.75, omega * 0.03);
    this.lag += (lagTarget - this.lag) * Math.min(1, dt * 14);
    const limp = rs.state === 'limp' ? Math.min(1, rs.since / 0.38) : rs.state === 'done' ? Math.min(1, rs.since / 0.5) : 0;
    this._curve(this.center, A, B, rs.phase, this.lag, limp, limpZ);

    // tube rings
    const c = this.center, pos = this.pos, rad = this.radius;
    let lowY = 1e9, onFloor = 0;
    const fy = this.floorY + this.radius + 1e-4;
    for (let i = 0; i <= N; i++) {
      const i0 = Math.max(0, i - 1) * 3, i1 = Math.min(N, i + 1) * 3;
      let tx = c[i1] - c[i0], ty = c[i1 + 1] - c[i0 + 1], tz = c[i1 + 2] - c[i0 + 2];
      const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
      // any vector not parallel to the tangent gives a frame; the tube is thin, twist does not show
      let ux = 0, uy = 1, uz = 0;
      if (Math.abs(ty) > 0.9) { ux = 0; uy = 0; uz = 1; }
      let bx = ty * uz - tz * uy, by = tz * ux - tx * uz, bz = tx * uy - ty * ux;
      const bl = Math.hypot(bx, by, bz) || 1; bx /= bl; by /= bl; bz /= bl;
      const nx = by * tz - bz * ty, ny = bz * tx - bx * tz, nz = bx * ty - by * tx;
      const cx = c[i * 3], cy = c[i * 3 + 1], cz = c[i * 3 + 2];
      if (cy < lowY) { lowY = cy; }
      if (cy <= fy) onFloor++;
      for (let j = 0; j < M; j++) {
        const a = (j / M) * TAU, ca = Math.cos(a) * rad, sa = Math.sin(a) * rad;
        const o = (i * M + j) * 3;
        pos[o] = cx + nx * ca + bx * sa; pos[o + 1] = cy + ny * ca + by * sa; pos[o + 2] = cz + nz * ca + bz * sa;
      }
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
    const m = (N >> 1) * 3;
    this.mid.set(c[m], c[m + 1], c[m + 2]);
    this.low.copy(this.mid);
    this.contact = onFloor / (N + 1);

    // trail: the same curve at earlier phases
    const K = this.K;
    const step = spinning ? Math.min(0.085, omega * 0.011) : 0;
    const tp = this.tpos;
    tp.set(c, 0);
    for (let k = 1; k <= K; k++) {
      this._curve(this._row, A, B, rs.phase - step * k, this.lag * (1 - 0.3 * k / K), 0, limpZ);
      tp.set(this._row, k * (N + 1) * 3);
    }
    this.trail.geometry.attributes.position.needsUpdate = true;
    const want = spinning ? Math.min(1, omega / 9) * 0.55 : 0;
    this.trailUniforms.uOpacity.value += (want - this.trailUniforms.uOpacity.value) * Math.min(1, dt * 10);
    this.trail.visible = this.trailUniforms.uOpacity.value > 0.01;

    // colour and light
    const g = this.glow;
    this.mat.color.setRGB(this.color.r * g, this.color.g * g, this.color.b * g);
    this.trailUniforms.uColor.value.setRGB(this.color.r * 0.3, this.color.g * 0.3, this.color.b * 0.3);
    this.light.position.set(this.mid.x, Math.max(0.12, this.mid.y), this.mid.z);
    const mx = Math.max(this.color.r, this.color.g, this.color.b) || 1;
    this.light.color.setRGB(this.color.r / mx, this.color.g / mx, this.color.b / mx);
    this.light.intensity = (limp > 0 ? 0.6 : 2.2) * g;
  }
}
