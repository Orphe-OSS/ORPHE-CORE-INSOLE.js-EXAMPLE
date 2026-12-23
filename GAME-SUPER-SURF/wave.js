// wave.js — 砕ける波のメッシュと、海の見た目（シェーダー）。
// 形は wavemath.js が決める。ここは毎フレームその形を頂点に書き込み、色を塗る。
import * as THREE from 'three';
import {
  WP, DEG, clamp, lerp, sstep, n1, columnParams, derive, buildProfile,
  NA, NB, NP, NA_FLAT, NA_ARC, NB_LIP,
} from './wavemath.js';

// ---------------------------------------------------------------- 共有する GLSL
export const GLSL_NOISE = /* glsl */`
  float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  float fbm(vec2 p) {
    float a = 0.5, s = 0.0;
    for (int i = 0; i < OCT; i++) { s += a * vnoise(p); p = p * 2.03 + vec2(17.3, 9.1); a *= 0.5; }
    return s;
  }
`;
/** 焼いた空（正距円筒図法のテクスチャ）を方向で引く。継ぎ目は -x（進行方向の真後ろ）。 */
export const GLSL_SKYLOOKUP = /* glsl */`
  uniform sampler2D uSky;
  vec3 skyTex(vec3 d) {
    float u = atan(d.z, -d.x) / 6.2831853; if (u < 0.0) u += 1.0;
    float v = 1.0 - acos(clamp(d.y, -1.0, 1.0)) / 3.14159265;
    return texture2D(uSky, vec2(u, v)).rgb;
  }
`;

const WATER_VERT = /* glsl */`
  #ifdef WAVE_MESH
  attribute vec4 aData;   // x: 流れの座標 q / y: 泡 / z: 薄さ（光が透ける） / w: チューブの中
  attribute vec2 aData2;  // x: フェイス（流れに沿って模様を伸ばす） / y: 予備
  #endif
  uniform vec2 uFlow;
  varying vec3 vWorld; varying vec3 vN; varying vec4 vData; varying vec2 vData2; varying vec2 vTex;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    #ifdef WAVE_MESH
      vN = normal; vData = aData; vData2 = aData2;
      vTex = vec2(w.x + uFlow.x, aData.x - uFlow.y);
    #else
      vN = vec3(0.0, 1.0, 0.0); vData = vec4(0.0); vData2 = vec2(0.0);
      vTex = vec2(w.x + uFlow.x, ${WP.ZF.toFixed(1)} - w.z - uFlow.y);
    #endif
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

const WATER_FRAG = /* glsl */`
  precision highp float;
  uniform float uTime; uniform vec3 uSunDir; uniform vec3 uSunCol; uniform float uDusk;
  uniform vec3 uSurfer; uniform float uWake;
  varying vec3 vWorld; varying vec3 vN; varying vec4 vData; varying vec2 vData2; varying vec2 vTex;
  ${GLSL_NOISE}
  ${GLSL_SKYLOOKUP}

  float hgt(vec2 p) {
    float t = uTime;
    float h = vnoise(p * 0.55 + vec2(t * 0.16, t * 0.1)) * 0.9
            + vnoise(p * 1.9 + vec2(-t * 0.4, t * 0.3)) * 0.34;
    #ifndef LOWQ
    h += vnoise(p * 5.3 + vec2(t * 0.7, -t * 0.55)) * 0.11;
    #endif
    return h;
  }

  void main() {
    vec3 toCam = cameraPosition - vWorld;
    float dist = length(toCam);
    vec3 V = toCam / dist;
    vec3 N = normalize(vN);
    float face = vData2.x, thin = vData.z, shade = vData.w, fo = vData.y;

    // さざ波（細かい法線）。フェイスでは流れの向きに模様を引き伸ばす
    float stretch = mix(1.0, 0.36, face);
    vec2 p = vTex * vec2(1.0, stretch);
    float e = 0.12;
    float h0 = hgt(p);
    vec2 grad = vec2(hgt(p + vec2(e, 0.0)) - h0, hgt(p + vec2(0.0, e)) - h0) / e;
    // 沖から続くうねりの筋（波の枠で止まって見える＝次の波）
    #ifndef WAVE_MESH
    grad.y += 0.22 * cos(vWorld.z * 0.105 + 1.3) * smoothstep(-40.0, -90.0, vWorld.z) + 0.1 * cos(vWorld.z * 0.31);
    #endif
    float amp = mix(0.3, 0.1, smoothstep(20.0, 500.0, dist)) * (1.0 - 0.45 * shade) * (1.0 - 0.3 * face);
    vec3 Tq = normalize(cross(N, vec3(1.0, 0.0, 0.0)));
    vec3 Tx = cross(Tq, N);
    vec3 Nd = normalize(N - (Tx * grad.x + Tq * grad.y * stretch) * amp);
    float ndv = max(dot(Nd, V), 0.0);

    // 反射
    vec3 R = reflect(-V, Nd);
    float vis = max(1.0 - shade, smoothstep(0.5, 0.95, R.x));   // チューブの中では出口の向きだけ空が映る
    if (shade < 0.3) R.y = abs(R.y);
    vec3 env = skyTex(normalize(vec3(R.x, max(R.y, 0.015), R.z)));
    float fres = 0.02 + 0.98 * pow(1.0 - ndv, 5.0);
    fres *= mix(1.0, 0.72, face);

    // 水の色。フェイスの上のほう（薄いところ）は夕日が透けてエメラルドに光る
    float fwd = pow(max(dot(-V, uSunDir), 0.0), 3.0);
    vec3 deep = vec3(0.004, 0.03, 0.055);
    vec3 mid = vec3(0.008, 0.11, 0.13);
    vec3 body = mix(deep, mid, clamp(face * 0.55 + thin * 0.6, 0.0, 1.0));
    vec3 sssCol = mix(vec3(0.03, 0.55, 0.42), vec3(0.45, 0.85, 0.35), thin * fwd);
    body += sssCol * thin * (0.2 + 1.9 * fwd) * (0.6 + 0.4 * uDusk) * (1.0 - 0.6 * shade);   // チューブの中は白く飛ばさず、エメラルドを残す
    float ndl = max(dot(N, uSunDir), 0.0);
    body += vec3(0.3, 0.17, 0.07) * ndl * 0.3;
    vec3 tubeDark = vec3(0.006, 0.07, 0.075) + sssCol * thin * 0.42;
    env = mix(tubeDark, env, vis);

    // 太陽のきらめき
    float sd = max(dot(R, uSunDir), 0.0);
    vec3 spec = uSunCol * (pow(sd, 260.0) * 9.0 + pow(sd, 28.0) * 0.32) * vis;

    vec3 col = mix(body, env, fres) + spec;

    // 泡。fo が大きいほど白い。境目はノイズでちぎる
    float n = fbm(p * 0.85 + vec2(0.0, uTime * 0.05));
    float lace = smoothstep(0.58, 0.72, fbm(vTex * vec2(0.3, 0.3 * mix(1.0, 0.3, face)) + 3.7)) * 0.2 * (1.0 - 0.7 * shade);
    float nn = clamp((n - 0.22) / 0.5, 0.0, 1.0);
    float foam = smoothstep(0.0, 0.18, fo * 1.3 + nn - 1.0) * step(0.004, fo);
    // サーファーの航跡（ボードの後ろに伸びる泡）
    foam = clamp(max(foam, lace), 0.0, 1.0);
    float lightAmt = clamp(0.3 + 0.55 * ndl + 0.5 * max(N.y, 0.0) + fwd * (0.4 + thin) * 0.9, 0.0, 1.6);
    vec3 foamCol = mix(vec3(0.34, 0.33, 0.5), vec3(1.25, 0.98, 0.76), clamp(lightAmt, 0.0, 1.0)) * (0.72 + 0.5 * n);
    foamCol += vec3(1.0, 0.55, 0.25) * fwd * thin * 0.9;
    foamCol *= mix(1.0, 0.5, shade * (1.0 - vis)) * (1.0 - 0.25 * shade);
    col = mix(col, foamCol, foam);

    // 遠くは水平線の色に溶ける
    float haze = 1.0 - exp(-dist / 1500.0);
    vec3 hz = skyTex(normalize(vec3(-V.x, 0.012, -V.z)));
    col = mix(col, hz, haze);

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function makeWaterUniforms(skyTexture, sunDir, sunCol) {
  return {
    uTime: { value: 0 }, uFlow: { value: new THREE.Vector2() },
    uSunDir: { value: sunDir.clone() }, uSunCol: { value: sunCol.clone() }, uDusk: { value: 1 },
    uSky: { value: skyTexture }, uSurfer: { value: new THREE.Vector3() }, uWake: { value: 0 },
  };
}

function waterMaterial(uniforms, { waveMesh, low }) {
  const defines = { OCT: low ? 3 : 4 };
  if (waveMesh) defines.WAVE_MESH = 1;
  if (low) defines.LOWQ = 1;
  return new THREE.ShaderMaterial({ uniforms, defines, vertexShader: WATER_VERT, fragmentShader: WATER_FRAG });
}

// ---------------------------------------------------------------- メッシュ
function columnXs(dense) {
  const xs = [];
  const a = -26, b = 36;
  for (let x = a; x <= b + 1e-6; x += dense) xs.push(x);
  let step = dense, x = b;
  while (x < WP.X1) { step = Math.min(step * 1.2, 9); x = Math.min(WP.X1, x + step); xs.push(x); }
  step = dense; x = a;
  while (x > WP.X0) { step = Math.min(step * 1.2, 9); x = Math.max(WP.X0, x - step); xs.unshift(x); }
  return xs;
}

export class Wave {
  constructor({ uniforms, low = false }) {
    this.xs = columnXs(low ? 0.8 : 0.5);
    const nx = this.nx = this.xs.length;
    const nv = nx * NP;
    this.pos = new Float32Array(nv * 3);
    this.nor = new Float32Array(nv * 3);
    this.data = new Float32Array(nv * 4);
    this.data2 = new Float32Array(nv * 2);
    const geo = this.geometry = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aData', new THREE.BufferAttribute(this.data, 4).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aData2', new THREE.BufferAttribute(this.data2, 2).setUsage(THREE.DynamicDrawUsage));
    const idx = [];
    for (let i = 0; i < nx - 1; i++) {
      for (let j = 0; j < NP - 1; j++) {
        if (j === NA - 1) continue;   // シート A と B はつながない（リップの先端で折り返す）
        const a = i * NP + j, b = (i + 1) * NP + j, c = a + 1, d = b + 1;
        idx.push(a, b, c, b, d, c);
      }
    }
    geo.setIndex(idx);
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(30, 0, 0), 400);
    this.mesh = new THREE.Mesh(geo, waterMaterial(uniforms, { waveMesh: true, low }));
    this.mesh.frustumCulled = false;

    // まわりの海（メッシュの四角い範囲を抜いた大きな板）
    const R = 9000, x0 = WP.X0, x1 = WP.X1, z0 = -WP.ZB, z1 = WP.ZF;
    const quads = [
      [-R, -R, R, z0], [-R, z1, R, R], [-R, z0, x0, z1], [x1, z0, R, z1],
    ];
    const op = [];
    for (const [ax, az, bx, bz] of quads) op.push(ax, 0, az, ax, 0, bz, bx, 0, az, bx, 0, az, ax, 0, bz, bx, 0, bz);
    const og = new THREE.BufferGeometry();
    og.setAttribute('position', new THREE.BufferAttribute(new Float32Array(op), 3));
    this.ocean = new THREE.Mesh(og, waterMaterial(uniforms, { waveMesh: false, low }));
    this.ocean.frustumCulled = false;

    this._c = {}; this._d = {}; this._d2 = {};
    this._z2 = new Float32Array(NP); this._y2 = new Float32Array(NP); this._p2 = new Float32Array(NP);
    this._z = new Float32Array(NP); this._y = new Float32Array(NP); this._p = new Float32Array(NP);
    this.group = new THREE.Group();
    this.group.add(this.mesh, this.ocean);
  }

  /** 波の状態 S の形を頂点に書き込む。 */
  update(S) {
    const { xs, nx, pos, nor, data, data2 } = this;
    const c = this._c, d = this._d, d2 = this._d2;
    const Z = this._z, Y = this._y, P = this._p, Z2 = this._z2, Y2 = this._y2, P2 = this._p2;
    for (let i = 0; i < nx; i++) {
      const x = xs[i];
      columnParams(x, S, c);
      derive(c.phi, c.H, d);
      buildProfile(d, Z, Y, P);
      const col = c.c;
      if (col > 0.001) {
        // スープ（崩れた白波の山）と混ぜる
        derive(66 * DEG, c.H * 0.56, d2);
        buildProfile(d2, Z2, Y2, P2);
        for (let k = 0; k < NP; k++) {
          const bump = (n1(x * 0.55 + k * 0.31 + S.time * 1.7) - 0.5) * 0.7 * c.H * 0.2;
          Z[k] = lerp(Z[k], Z2[k], col);
          Y[k] = lerp(Y[k], Y2[k] + bump * sstep(0, 0.3, Y2[k]), col);
        }
      }
      const phi = c.phi, xe = c.xe;
      const tubeDepth = sstep(4, -5, xe) * (1 - col);
      const pitch = sstep(88 * DEG, 135 * DEG, phi);
      const shoulder = sstep(40 * DEG, 85 * DEG, phi);
      const landZ = d.zc + d.Rz * 0.82;
      let q = 0, o = i * NP;
      for (let k = 0; k < NP; k++) {
        const j = o + k;
        pos[j * 3] = x; pos[j * 3 + 1] = Y[k]; pos[j * 3 + 2] = Z[k];
        // 流れの座標 q（道のり）
        let foam = 0, thin = 0, shade = 0, face = 0;
        const p = P[k];
        if (k < NA) {
          if (k > 0) q += Math.hypot(Z[k] - Z[k - 1], Y[k] - Y[k - 1]);
          if (k < NA_FLAT) {
            // 手前の海: スープの前に広がる泡、リップが落ちる場所の泡
            foam = col * sstep(d.zc + 16, d.zc + 2, Z[k]) * 0.95;
            const land = sstep(300 * DEG, 318 * DEG, phi) * (1 - col);
            foam = Math.max(foam, land * Math.exp(-Math.pow((Z[k] - landZ) / 1.3, 2)) * 1.1);
            shade = tubeDepth * 0.75 * sstep(landZ + 0.5, landZ - 1.0, Z[k]) * sstep(250 * DEG, 300 * DEG, phi);
          } else {
            face = sstep(4 * DEG, 30 * DEG, p);
            thin = (sstep(20 * DEG, 100 * DEG, p) * 0.55 + sstep(100 * DEG, 215 * DEG, p) * 0.45) * (0.35 + 0.65 * shoulder);
            shade = tubeDepth * sstep(12 * DEG, 70 * DEG, p);
            // リップのふちと、落ちていくカーテンの泡
            foam = pitch * sstep(phi - 26 * DEG, phi, p) * 0.8;
            foam = Math.max(foam, sstep(205 * DEG, 300 * DEG, p) * 0.62);
            foam = Math.max(foam, col);
          }
          data[j * 4] = q;
        } else {
          const kb = k - NA;
          if (kb === 0) { this._qTip = q; q = 0; } else q += Math.hypot(Z[k] - Z[k - 1], Y[k] - Y[k - 1]);
          let qq;
          if (kb < NB_LIP) {
            qq = this._qTip - q; this._qJ = qq; this._qLipLen = q;
            thin = 1;
            foam = Math.max(pitch * 0.85, col);
            face = 1;
          } else {
            const back = q - this._qLipLen;
            qq = this._qJ + back;
            thin = (0.7 * shoulder + 0.25) * Math.exp(-back / (0.5 * c.H + 0.3));
            foam = Math.max(pitch * Math.exp(-back / (0.55 * c.H + 0.2)) * 0.9, col * sstep(22, 6, back));
            // 沖の端では、まわりの海の模様に合わせる
            const planar = WP.ZF - Z[k];
            qq = lerp(qq, planar, sstep(8, 30, back));
            face = Math.exp(-back / 3);
          }
          data[j * 4] = qq;
        }
        data[j * 4 + 1] = clamp(foam, 0, 1.2);
        data[j * 4 + 2] = clamp(thin, 0, 1);
        data[j * 4 + 3] = clamp(shade, 0, 1);
        data2[j * 2] = face; data2[j * 2 + 1] = 0;
      }
    }
    // 法線: 断面の向き（j）と稜線の向き（x）の外積
    for (let i = 0; i < nx; i++) {
      const il = i > 0 ? i - 1 : i, ir = i < nx - 1 ? i + 1 : i;
      for (let k = 0; k < NP; k++) {
        const sheetStart = k < NA ? 0 : NA, sheetEnd = k < NA ? NA - 1 : NP - 1;
        const kd = Math.max(sheetStart, k - 1), ku = Math.min(sheetEnd, k + 1);
        const a = (i * NP + kd) * 3, b = (i * NP + ku) * 3;
        let ty = pos[b + 1] - pos[a + 1], tz = pos[b + 2] - pos[a + 2];
        if (ty * ty + tz * tz < 1e-9) {
          // リップの外側がつぶれている断面（まだ巻いていない）: 背中の出だしの向きを使う
          const a2 = (i * NP + NA + NB_LIP - 1) * 3, b2 = a2 + 3;
          ty = pos[b2 + 1] - pos[a2 + 1]; tz = pos[b2 + 2] - pos[a2 + 2];
        }
        const l = (il * NP + k) * 3, r = (ir * NP + k) * 3;
        const sx = pos[r] - pos[l], sy = pos[r + 1] - pos[l + 1], sz = pos[r + 2] - pos[l + 2];
        // n = s × t （t = (0, ty, tz)）
        let nx_ = sy * tz - sz * ty, ny_ = -sx * tz, nz_ = sx * ty;
        const len = Math.hypot(nx_, ny_, nz_) || 1;
        const j = (i * NP + k) * 3;
        nor[j] = nx_ / len; nor[j + 1] = ny_ / len; nor[j + 2] = nz_ / len;
      }
    }
    const g = this.geometry.attributes;
    g.position.needsUpdate = true; g.normal.needsUpdate = true; g.aData.needsUpdate = true; g.aData2.needsUpdate = true;
  }
}
