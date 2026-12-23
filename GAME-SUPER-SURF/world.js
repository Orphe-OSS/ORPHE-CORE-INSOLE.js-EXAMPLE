// world.js — 夕焼けの空（1 回だけテクスチャに焼く）、太陽、遠くの島と岬、流れていく浜辺（ヤシ・灯り・ジャッジタワー）、カモメ。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLSL_NOISE } from './wave.js';

export const SUN_DIR = new THREE.Vector3(0.972, 0.112, -0.205).normalize();
export const SUN_COL = new THREE.Vector3(1.0, 0.56, 0.24);

const SKY_FRAG = /* glsl */`
  precision highp float;
  uniform vec3 uSunDir; uniform vec3 uSunCol;
  varying vec2 vUv;
  ${GLSL_NOISE}
  vec3 skyBase(vec3 d) {
    float h = clamp(d.y, 0.0, 1.0);
    float toSun = dot(normalize(d.xz + vec2(1e-5)), normalize(uSunDir.xz)) * 0.5 + 0.5;
    vec3 zen = vec3(0.03, 0.055, 0.2);
    vec3 mid = mix(vec3(0.15, 0.13, 0.38), vec3(0.62, 0.22, 0.4), pow(toSun, 1.6));
    vec3 hor = mix(vec3(0.4, 0.25, 0.42), vec3(1.3, 0.5, 0.14), pow(toSun, 2.2));
    vec3 c = mix(hor, mid, smoothstep(0.0, 0.2, h));
    c = mix(c, zen, smoothstep(0.1, 0.72, h));
    c += vec3(1.0, 0.72, 0.25) * exp(-h * 20.0) * pow(toSun, 7.0) * 0.8;
    float s = max(dot(d, uSunDir), 0.0);
    c += uSunCol * (pow(s, 5.0) * 0.2 + pow(s, 36.0) * 0.5 + pow(s, 420.0) * 1.5);
    return c;
  }
  void main() {
    float phi = vUv.x * 6.2831853, th = (1.0 - vUv.y) * 3.14159265;
    vec3 d = vec3(-cos(phi) * sin(th), cos(th), sin(phi) * sin(th));
    vec3 dd = vec3(d.x, abs(d.y), d.z);
    vec3 col = skyBase(dd);
    float s = max(dot(dd, uSunDir), 0.0);
    float toSun = dot(normalize(dd.xz + vec2(1e-5)), normalize(uSunDir.xz)) * 0.5 + 0.5;
    // 星（太陽の反対側の高い空だけ）
    vec2 sp = vec2(vUv.x * 900.0, vUv.y * 450.0);
    float star = step(0.9965, hash21(floor(sp))) * smoothstep(0.25, 0.6, dd.y) * (1.0 - toSun * 0.8);
    col += vec3(0.8, 0.85, 1.0) * star * 0.9;
    // 雲: 高い筋雲と、水平線近くの積雲の帯。夕日側のふちが燃える
    vec2 sunXZ = normalize(uSunDir.xz);
    vec2 cp = dd.xz / (dd.y + 0.09);
    vec2 cq = vec2(dot(cp, sunXZ), dot(cp, vec2(-sunXZ.y, sunXZ.x)));
    float c1 = fbm(cq * vec2(0.22, 0.9) + vec2(3.1, 7.7));
    float c1s = fbm((cq + vec2(0.5, 0.0)) * vec2(0.22, 0.9) + vec2(3.1, 7.7));
    float d1 = smoothstep(0.5, 0.78, c1) * smoothstep(0.03, 0.2, dd.y) * 0.85;
    float c2 = fbm(cq * vec2(0.55, 1.3) + vec2(11.0, 2.0));
    float c2s = fbm((cq + vec2(0.3, 0.0)) * vec2(0.55, 1.3) + vec2(11.0, 2.0));
    float d2 = smoothstep(0.52, 0.7, c2) * smoothstep(0.0, 0.05, dd.y) * (1.0 - smoothstep(0.1, 0.3, dd.y));
    float rim1 = clamp((c1 - c1s) * 5.0, 0.0, 1.0), rim2 = clamp((c2 - c2s) * 5.0, 0.0, 1.0);
    vec3 cloudDark = mix(vec3(0.12, 0.1, 0.26), vec3(0.34, 0.14, 0.26), toSun);
    vec3 cloudLit = mix(vec3(0.5, 0.32, 0.5), vec3(1.5, 0.62, 0.3), pow(toSun, 1.3));
    vec3 k1 = mix(cloudDark, cloudLit, clamp(0.35 + rim1 * 1.2 + pow(s, 6.0), 0.0, 1.0));
    vec3 k2 = mix(cloudDark * 0.8, cloudLit * 1.15, clamp(0.15 + rim2 * 1.5 + pow(s, 10.0) * 0.8, 0.0, 1.0));
    col = mix(col, k1, d1 * 0.9);
    col = mix(col, k2, d2 * 0.92);
    if (d.y < 0.0) col *= mix(1.0, 0.45, smoothstep(0.0, -0.12, d.y));
    gl_FragColor = vec4(col, 1.0);
  }
`;

/** 空を正距円筒図法のテクスチャに 1 回だけ描く（毎フレームのノイズ計算を省く）。 */
export function bakeSky(renderer, low) {
  const w = low ? 1024 : 2048, h = w / 2;
  const rt = new THREE.WebGLRenderTarget(w, h, {
    type: THREE.HalfFloatType, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter,
    wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, depthBuffer: false, generateMipmaps: false,
  });
  const mat = new THREE.ShaderMaterial({
    uniforms: { uSunDir: { value: SUN_DIR }, uSunCol: { value: SUN_COL } },
    defines: { OCT: 5 },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: SKY_FRAG, depthTest: false, depthWrite: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  const sc = new THREE.Scene(); sc.add(quad);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const prev = renderer.getRenderTarget();
  renderer.setRenderTarget(rt);
  renderer.render(sc, cam);
  renderer.setRenderTarget(prev);
  mat.dispose(); quad.geometry.dispose();
  return rt.texture;
}

function ridgeGeometry(r, a0, a1, hMax, seed, seg = 90) {
  const pos = [], uv = [];
  const hash = (i) => { const s = Math.sin(i * 91.7 + seed * 13.1) * 43758.5; return s - Math.floor(s); };
  const noise = (x) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return hash(i) + (hash(i + 1) - hash(i)) * u; };
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, a = a0 + (a1 - a0) * t;
    const env = Math.pow(Math.sin(Math.PI * t), 0.7);
    const hh = hMax * env * (0.35 + 0.65 * (noise(t * 5 + seed) * 0.6 + noise(t * 13 + seed * 3) * 0.28 + noise(t * 31) * 0.12));
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    pos.push(x, -4, z, x, hh, z);
    uv.push(t, 0, t, 1);
  }
  const idx = [];
  for (let i = 0; i < seg; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

function palmGeometry(seed) {
  const rnd = (() => { let s = seed * 9301 + 49297; return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; }; })();
  const parts = [];
  const hgt = 7 + rnd() * 4, bend = (rnd() - 0.5) * 3.2, bendZ = (rnd() - 0.5) * 1.6;
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0), new THREE.Vector3(bend * 0.15, hgt * 0.35, bendZ * 0.2),
    new THREE.Vector3(bend * 0.5, hgt * 0.72, bendZ * 0.6), new THREE.Vector3(bend, hgt, bendZ),
  ]);
  parts.push(new THREE.TubeGeometry(curve, 8, 0.2, 5, false));
  const top = new THREE.Vector3(bend, hgt, bendZ);
  const fronds = 9;
  for (let f = 0; f < fronds; f++) {
    const ang = (f / fronds) * Math.PI * 2 + rnd() * 0.5, len = 3.2 + rnd() * 1.4, droop = 0.9 + rnd() * 0.8;
    const p = [], seg = 5, wdt = 0.55;
    for (let s = 0; s <= seg; s++) {
      const t = s / seg, r = len * t, y = 0.9 * Math.sin(t * 1.4) - droop * t * t * 1.8;
      const w = wdt * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.1));
      const cx = Math.cos(ang) * r, cz = Math.sin(ang) * r, nx = -Math.sin(ang) * w, nz = Math.cos(ang) * w;
      p.push(top.x + cx + nx, top.y + y - Math.abs(w) * 0.3, top.z + cz + nz, top.x + cx - nx, top.y + y - Math.abs(w) * 0.3, top.z + cz - nz);
    }
    const idx = [];
    for (let s = 0; s < seg; s++) { const a = s * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    // TubeGeometry と属性をそろえる
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((seg + 1) * 4), 2));
    parts.push(g);
  }
  return mergeGeometries(parts);
}

function screenTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const draw = (line1 = 'SUPER VIRTUAL SURF', line2 = 'ORPHE CORE · MOVE TO PLAY', score = '') => {
    const gr = g.createLinearGradient(0, 0, 512, 256);
    gr.addColorStop(0, '#04111d'); gr.addColorStop(1, '#0a2a3a');
    g.fillStyle = gr; g.fillRect(0, 0, 512, 256);
    g.fillStyle = '#22e3ff'; g.fillRect(0, 0, 512, 10); g.fillStyle = '#b6ff3c'; g.fillRect(0, 246, 512, 10);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#ffffff'; g.font = '64px "Bebas Neue", Impact, sans-serif'; g.fillText(line1, 256, score ? 60 : 96);
    if (score) { g.fillStyle = '#ffd34d'; g.font = '120px "Bebas Neue", Impact, sans-serif'; g.fillText(score, 256, 150); }
    g.fillStyle = '#9befff'; g.font = '30px "Bebas Neue", Impact, sans-serif'; g.fillText(line2, 256, score ? 222 : 170);
    tex.needsUpdate = true;
  };
  draw();
  return { tex, draw };
}

export function createWorld({ scene, renderer, low }) {
  const skyTexture = bakeSky(renderer, low);

  // ---- 空のドーム（カメラについて動く）
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(8500, 48, 24),
    new THREE.MeshBasicMaterial({ map: skyTexture, side: THREE.BackSide, depthWrite: false, fog: false }),
  );
  dome.renderOrder = -10; dome.frustumCulled = false;
  scene.add(dome);

  // ---- 太陽（くっきりした円盤。ブルームでにじむ）
  const sun = new THREE.Mesh(
    new THREE.CircleGeometry(1, 48),
    new THREE.ShaderMaterial({
      uniforms: { uCol: { value: new THREE.Vector3(7.5, 3.6, 1.2) } },
      vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */`
        uniform vec3 uCol; varying vec2 vP;
        void main() {
          float r = length(vP);
          float a = 1.0 - smoothstep(0.93, 1.0, r);
          vec3 c = uCol * mix(1.25, 0.8, r * r) * mix(0.75, 1.1, smoothstep(-1.0, 1.0, vP.y));
          gl_FragColor = vec4(c, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      transparent: true, depthWrite: false, fog: false,
    }),
  );
  const SUN_DIST = 8000;
  sun.scale.setScalar(SUN_DIST * Math.tan(1.25 * Math.PI / 180));
  sun.renderOrder = -9; sun.frustumCulled = false;
  scene.add(sun);

  // ---- 遠景: 島と岬のシルエット（霞の色を高さで混ぜる）
  const far = new THREE.Group();
  const ridgeMat = (base, hazeCol, haze) => new THREE.ShaderMaterial({
    uniforms: { uBase: { value: new THREE.Color(base) }, uHaze: { value: new THREE.Color(hazeCol) }, uAmt: { value: haze } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */`
      uniform vec3 uBase; uniform vec3 uHaze; uniform float uAmt; varying vec2 vUv;
      void main() {
        vec3 c = mix(uBase, uHaze, clamp(uAmt + (1.0 - vUv.y) * 0.45, 0.0, 1.0));
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    side: THREE.DoubleSide, fog: false,
  });
  const sunAz = Math.atan2(SUN_DIR.z, SUN_DIR.x);
  // 太陽の左右に島（逆光のシルエット）
  far.add(new THREE.Mesh(ridgeGeometry(6600, sunAz - 0.42, sunAz - 0.13, 330, 3), ridgeMat(0x3a1c3a, 0xe06a2a, 0.62)));
  far.add(new THREE.Mesh(ridgeGeometry(6900, sunAz + 0.2, sunAz + 0.36, 210, 8), ridgeMat(0x3a1c3a, 0xe8742c, 0.66)));
  // 岸側の岬と山並み（+z 側）
  far.add(new THREE.Mesh(ridgeGeometry(5200, 0.2, 1.25, 620, 5), ridgeMat(0x1c1030, 0x8a3c50, 0.3)));
  far.add(new THREE.Mesh(ridgeGeometry(3600, 0.42, 1.9, 380, 11), ridgeMat(0x120a24, 0x6a2c48, 0.16)));
  far.add(new THREE.Mesh(ridgeGeometry(4300, 1.7, 3.3, 520, 17), ridgeMat(0x160d2c, 0x3c2550, 0.3)));
  scene.add(far);

  // ---- 浜辺（波が岬に沿って割れていくので、岸は横に流れていく）。同じ帯を 2 枚並べてつなぐ
  const TILE = 520, BEACH_Z = 235;
  const shore = new THREE.Group();
  const sandMat = new THREE.MeshStandardMaterial({ color: 0x9a6a55, roughness: 1 });
  const palmMat = new THREE.MeshStandardMaterial({ color: 0x0f1a16, roughness: 0.9, side: THREE.DoubleSide });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x17121f, roughness: 0.9 });
  const palmGeos = [palmGeometry(1), palmGeometry(2), palmGeometry(3)];
  const lampPos = [], lampCol = [];
  const screen = screenTexture();
  const tiles = [];
  for (let t = 0; t < 3; t++) {
    const tile = new THREE.Group();
    // 砂浜と、その奥の暗い林
    const sand = new THREE.Mesh(new THREE.PlaneGeometry(TILE, 150, 1, 1), sandMat);
    sand.rotation.x = -Math.PI / 2; sand.position.set(TILE / 2, 0.4, BEACH_Z + 70);
    tile.add(sand);
    const grove = new THREE.Mesh(new THREE.BoxGeometry(TILE, 9, 60), darkMat);
    grove.position.set(TILE / 2, 4, BEACH_Z + 150);
    tile.add(grove);
    if (t === 0) {
      // 灯り（電球の列・かがり火・小屋の窓）。位置はタイル内の相対座標でためておく
      const rnd = (() => { let s = 7; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; })();
      for (let i = 0; i < 70; i++) {
        const x = (i / 70) * TILE, z = BEACH_Z + 28 + Math.sin(i * 0.9) * 6;
        const sag = Math.abs(Math.sin(i * Math.PI / 5)) * 1.2;
        lampPos.push(x, 6.2 - sag, z); lampCol.push(3.2, 2.0, 0.8);
      }
      for (let i = 0; i < 9; i++) { const x = rnd() * TILE; lampPos.push(x, 1.2, BEACH_Z + 14 + rnd() * 20); lampCol.push(6, 2.2, 0.5); }
      for (let i = 0; i < 16; i++) { const x = rnd() * TILE; lampPos.push(x, 2.5 + rnd() * 2, BEACH_Z + 60 + rnd() * 50); lampCol.push(2.4, 1.6, 0.9); }
      // タワーの航空灯
      lampPos.push(300, 19.5, BEACH_Z + 20); lampCol.push(6, 0.6, 0.6);
    }
    // ヤシ
    const im = palmGeos.map((g) => new THREE.InstancedMesh(g, palmMat, 14));
    const dummy = new THREE.Object3D();
    const cnt = [0, 0, 0];
    for (let i = 0; i < 40; i++) {
      const h = Math.sin(i * 12.9898 + 4.1) * 43758.5453, r = h - Math.floor(h);
      const h2 = Math.sin(i * 78.233 + 1.7) * 43758.5453, r2 = h2 - Math.floor(h2);
      const v = i % 3;
      if (cnt[v] >= 14) continue;
      dummy.position.set((i / 40) * TILE + r * 9, 0.3, BEACH_Z + 22 + r2 * 85);
      dummy.rotation.y = r * 6.28; dummy.scale.setScalar(0.9 + r2 * 0.7);
      dummy.updateMatrix();
      im[v].setMatrixAt(cnt[v]++, dummy.matrix);
    }
    im.forEach((m, v) => { m.count = cnt[v]; m.instanceMatrix.needsUpdate = true; m.frustumCulled = false; tile.add(m); });
    // 小屋
    for (let i = 0; i < 5; i++) {
      const hut = new THREE.Mesh(new THREE.BoxGeometry(9, 4, 7), darkMat);
      hut.position.set(40 + i * 105 + (i % 2) * 22, 2.3, BEACH_Z + 58 + (i % 3) * 9);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(8, 3.2, 4), darkMat);
      roof.position.y = 3.6; roof.rotation.y = Math.PI / 4;
      hut.add(roof); tile.add(hut);
    }
    // ジャッジタワーと大型ビジョン
    const tower = new THREE.Group();
    const legGeo = new THREE.CylinderGeometry(0.22, 0.22, 14, 6);
    for (const [lx, lz] of [[-4, -3], [4, -3], [-4, 3], [4, 3]]) { const l = new THREE.Mesh(legGeo, darkMat); l.position.set(lx, 7, lz); tower.add(l); }
    const deck = new THREE.Mesh(new THREE.BoxGeometry(10, 0.5, 8), darkMat); deck.position.y = 12; tower.add(deck);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(9, 4, 6), darkMat); cab.position.y = 14.4; tower.add(cab);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(30, 15), new THREE.MeshBasicMaterial({ map: screen.tex, toneMapped: false, fog: false }));
    scr.position.set(26, 12, 0); scr.rotation.y = Math.PI + 0.25;
    const scrBack = new THREE.Mesh(new THREE.BoxGeometry(31, 16, 0.8), darkMat); scrBack.position.set(26, 12, 0.6); scrBack.rotation.y = 0.25;
    for (const px of [14, 38]) { const post = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 12, 6), darkMat); post.position.set(px, 4, 0.8); tower.add(post); }
    tower.add(scr, scrBack);
    tower.position.set(300, 0, BEACH_Z + 20);
    tile.add(tower);
    shore.add(tile); tiles.push(tile);
  }
  // 灯りは点スプライト（3 タイル分）
  const LN = lampPos.length / 3;
  const lp = new Float32Array(LN * 3 * 3), lc = new Float32Array(LN * 3 * 3), ls = new Float32Array(LN * 3);
  for (let t = 0; t < 3; t++) for (let i = 0; i < LN; i++) {
    const j = (t * LN + i) * 3;
    lp[j] = lampPos[i * 3]; lp[j + 1] = lampPos[i * 3 + 1]; lp[j + 2] = lampPos[i * 3 + 2];
    lc[j] = lampCol[i * 3]; lc[j + 1] = lampCol[i * 3 + 1]; lc[j + 2] = lampCol[i * 3 + 2];
    ls[t * LN + i] = t;
  }
  const lampGeo = new THREE.BufferGeometry();
  lampGeo.setAttribute('position', new THREE.BufferAttribute(lp, 3));
  lampGeo.setAttribute('aColor', new THREE.BufferAttribute(lc, 3));
  lampGeo.setAttribute('aTile', new THREE.BufferAttribute(ls, 1));
  const lampUniforms = { uScale: { value: 600 }, uTime: { value: 0 }, uTileX: { value: new THREE.Vector3() } };
  const lamps = new THREE.Points(lampGeo, new THREE.ShaderMaterial({
    uniforms: lampUniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: /* glsl */`
      attribute vec3 aColor; attribute float aTile; uniform float uScale; uniform float uTime; uniform vec3 uTileX; varying vec3 vColor;
      void main() {
        float ox = aTile < 0.5 ? uTileX.x : (aTile < 1.5 ? uTileX.y : uTileX.z);
        vec3 p = position + vec3(ox, 0.0, 0.0);
        float fl = 0.8 + 0.2 * sin(uTime * 9.0 + position.x * 3.7) * step(5.0, aColor.r);
        vColor = aColor * fl;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(0.55 * uScale / -mv.z, 1.5, 14.0);
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vColor;
      void main() {
        float a = 1.0 - smoothstep(0.0, 0.5, length(gl_PointCoord - 0.5));
        gl_FragColor = vec4(vColor * a * a, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  lamps.frustumCulled = false;
  shore.add(lamps);
  scene.add(shore);

  // ---- カモメ（羽ばたく V 字のシルエット）
  const BN = 14;
  const birdGeo = new THREE.BufferGeometry();
  const bp = new Float32Array(BN * 12 * 3);
  birdGeo.setAttribute('position', new THREE.BufferAttribute(bp, 3).setUsage(THREE.DynamicDrawUsage));
  const birds = new THREE.Mesh(birdGeo, new THREE.MeshBasicMaterial({ color: 0x1a0f1e, side: THREE.DoubleSide, fog: false }));
  birds.frustumCulled = false;
  scene.add(birds);
  const birdState = [];
  for (let i = 0; i < BN; i++) birdState.push({ x: 120 + i * 9 + Math.random() * 30, y: 16 + Math.random() * 14, z: -60 - Math.random() * 90 + (i % 3) * 14, ph: Math.random() * 6, sp: 5 + Math.random() * 2 });
  function updateBirds(dt, t, camX) {
    for (let i = 0; i < BN; i++) {
      const b = birdState[i];
      b.x -= b.sp * dt;
      if (b.x < camX - 80) { b.x = camX + 260 + Math.random() * 80; b.y = 14 + Math.random() * 16; }
      const flap = Math.sin(t * 5.2 + b.ph), w = 1.5, yy = b.y + Math.sin(t * 0.7 + b.ph) * 1.2;
      const o = i * 36;
      // 左右の翼（それぞれ 2 枚の三角形）
      const tipY = yy + flap * 0.75, midY = yy + flap * 0.28;
      const put = (k, x, y, z) => { bp[o + k * 3] = x; bp[o + k * 3 + 1] = y; bp[o + k * 3 + 2] = z; };
      put(0, b.x, yy, b.z); put(1, b.x - 0.35, midY, b.z - w * 0.5); put(2, b.x + 0.3, midY, b.z - w * 0.5);
      put(3, b.x - 0.35, midY, b.z - w * 0.5); put(4, b.x - 0.1, tipY, b.z - w); put(5, b.x + 0.3, midY, b.z - w * 0.5);
      put(6, b.x, yy, b.z); put(7, b.x + 0.3, midY, b.z + w * 0.5); put(8, b.x - 0.35, midY, b.z + w * 0.5);
      put(9, b.x - 0.35, midY, b.z + w * 0.5); put(10, b.x + 0.3, midY, b.z + w * 0.5); put(11, b.x - 0.1, tipY, b.z + w);
    }
    birdGeo.attributes.position.needsUpdate = true;
  }

  // ---- 光（サーファー・ボード・浜辺に当たる）
  const sunLight = new THREE.DirectionalLight(new THREE.Color(1.0, 0.58, 0.28), 3.4);
  sunLight.position.copy(SUN_DIR).multiplyScalar(100);
  scene.add(sunLight);
  const hemi = new THREE.HemisphereLight(new THREE.Color(0.5, 0.42, 0.75), new THREE.Color(0.04, 0.22, 0.24), 1.5);
  scene.add(hemi);
  const fill = new THREE.DirectionalLight(new THREE.Color(0.45, 0.55, 0.95), 0.9);
  fill.position.set(-0.4, 0.6, 0.8).multiplyScalar(100);
  scene.add(fill);
  scene.fog = new THREE.FogExp2(new THREE.Color(0.5, 0.26, 0.3), 0.0016);

  let travel = 0;
  return {
    skyTexture, sun, dome, lamps, screen,
    /** dx … この frame で波の枠が +x に進んだ距離（浜辺はその分だけ後ろへ流れる） */
    update(dt, t, camera, dx) {
      dome.position.copy(camera.position);
      far.position.set(camera.position.x, 0, camera.position.z);
      sun.position.copy(camera.position).addScaledVector(SUN_DIR, SUN_DIST);
      sun.lookAt(camera.position);
      travel += dx;
      const base = -(((travel % TILE) + TILE) % TILE);
      const ox = Math.floor((camera.position.x - 200) / TILE) * TILE;
      for (let i = 0; i < 3; i++) tiles[i].position.x = base + ox + i * TILE;
      lampUniforms.uTileX.value.set(tiles[0].position.x, tiles[1].position.x, tiles[2].position.x);
      lampUniforms.uTime.value = t;
      lampUniforms.uScale.value = renderer.domElement.height / (2 * Math.tan((camera.fov * Math.PI) / 360));
      updateBirds(dt, t, camera.position.x);
    },
  };
}
