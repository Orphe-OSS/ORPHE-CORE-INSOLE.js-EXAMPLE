// world.js — SUNSET ROOFTOP: a painted court on a city rooftop at magic hour.
// Everything is built in code: sky shader, a skyline with procedural windows, the roof with its
// parapet, fence, water tower, stair hut, speakers, string lights and an LED board.
// ORPHE motifs (shared parts, global ORPHE_BRAND): a partner banner tied to the back fence, the loop mark
// painted into the ring lettering of the jump circle, and the loop mark flashing on the floor (loopFlash).
import * as THREE from 'three';

export const SUN_DIR = new THREE.Vector3(-0.60, 0.115, -0.79).normalize();
const FONT = '"Bebas Neue", "Arial Narrow", Impact, sans-serif';
const JP = '"Hiragino Sans", "Noto Sans JP", "Yu Gothic UI", Meiryo, sans-serif';

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
const BRAND = () => (typeof window !== 'undefined' ? window.ORPHE_BRAND : null);

const SKY_FRAG = /* glsl */`
  varying vec3 vDir;
  uniform float uTime;
  uniform vec3 uSun;
  float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float noise(vec3 x) {
    vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float fbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * noise(p); p *= 2.03; a *= 0.5; } return s; }
  void main() {
    vec3 d = normalize(vDir);
    float h = max(d.y, 0.0);
    vec2 az = normalize(d.xz + 1e-5), saz = normalize(uSun.xz);
    float toward = max(dot(az, saz), 0.0);
    float sd = max(dot(d, uSun), 0.0);
    vec3 zen = vec3(0.020, 0.035, 0.150);
    vec3 mid = vec3(0.200, 0.105, 0.330);
    vec3 lowSun = vec3(1.05, 0.36, 0.20);
    vec3 lowFar = vec3(0.34, 0.20, 0.38);
    vec3 horSun = vec3(1.45, 0.72, 0.22);
    vec3 horFar = vec3(0.50, 0.30, 0.40);
    float t2 = pow(toward, 2.2);
    vec3 col = mix(mix(horFar, horSun, t2), mix(lowFar, lowSun, t2), smoothstep(0.0, 0.11, h));
    col = mix(col, mid, smoothstep(0.07, 0.36, h));
    col = mix(col, zen, smoothstep(0.26, 0.85, h));
    // the sun and its glow
    col += vec3(1.5, 0.62, 0.20) * pow(sd, 10.0) * 0.50;
    col += vec3(1.8, 1.0, 0.42) * pow(sd, 90.0) * 0.9;
    col += vec3(3.2, 2.2, 1.1) * smoothstep(0.99925, 0.99965, sd) * 2.6;
    // clouds: long streaks, lit from below
    vec3 cp = vec3(d.xz / (h + 0.12) * vec2(0.55, 1.5), 1.7) + vec3(uTime * 0.006, 0.0, 0.0);
    float cl = fbm(cp);
    float cm = smoothstep(0.50, 0.80, cl) * smoothstep(0.015, 0.14, h) * (1.0 - smoothstep(0.45, 0.9, h));
    vec3 cloudLit = mix(vec3(0.42, 0.20, 0.36), vec3(1.55, 0.60, 0.30), t2);
    vec3 cloudDark = mix(vec3(0.10, 0.07, 0.17), vec3(0.34, 0.14, 0.20), t2);
    float under = smoothstep(0.52, 0.86, fbm(cp + vec3(0.0, 0.10, 0.0)));
    col = mix(col, mix(cloudLit, cloudDark, under * 0.75), cm * 0.82);
    // first stars, away from the sun
    vec3 p = d * 210.0; vec3 ip = floor(p); vec3 fp = fract(p) - 0.5;
    float r = hash(ip);
    float tw = 0.6 + 0.4 * sin(uTime * (1.5 + r * 4.0) + r * 60.0);
    float star = step(0.9972, r) * (1.0 - smoothstep(0.0, 0.4, length(fp))) * tw;
    col += vec3(0.85, 0.9, 1.0) * star * smoothstep(0.25, 0.6, h) * (1.0 - cm) * (1.0 - toward * 0.8) * 1.2;
    // a thin moon
    vec3 md = normalize(vec3(0.55, 0.58, -0.35));
    float mdot = dot(d, md);
    float moon = smoothstep(0.99975, 0.99985, mdot) * (1.0 - smoothstep(0.99972, 0.99984, dot(d, normalize(md + vec3(0.006, 0.003, 0.0)))));
    col += vec3(1.0, 0.96, 0.88) * moon * 1.8;
    // below the horizon: city haze
    float below = smoothstep(0.0, -0.25, d.y);
    col = mix(col, mix(vec3(0.16, 0.10, 0.20), vec3(0.55, 0.24, 0.16), t2) * 0.7, below);
    gl_FragColor = vec4(col, 1.0);
  }`;

export function createWorld({ scene, renderer, quality = 'high' }) {
  const low = quality === 'low';
  const rng = mulberry32(20261209);
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const ENV = low ? 0 : 0.55;
  const tex = (canvas, { srgb = true, repeat = false } = {}) => {
    const t = new THREE.CanvasTexture(canvas);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = maxAniso;
    return t;
  };
  const std = (color, roughness = 0.7, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, envMapIntensity: ENV, ...extra });
  const group = new THREE.Group();
  scene.add(group);
  const add = (geo, mat, x = 0, y = 0, z = 0, { cast = true, receive = true, parent = group } = {}) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = receive;
    parent.add(m);
    return m;
  };

  scene.fog = new THREE.FogExp2(0x4a2c48, 0.0032);

  // ---------------------------------------------------------------- sky
  const skyUniforms = { uTime: { value: 0 }, uSun: { value: SUN_DIR } };
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyUniforms,
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: SKY_FRAG,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(10, 40, 20), skyMat);
  sky.frustumCulled = false; sky.renderOrder = -10;
  sky.onBeforeRender = (r, s, cam) => { sky.position.copy(cam.position); };
  scene.add(sky);
  if (!low) {
    // image-based light from the sky itself: glossy paint and skin pick up the sunset
    const envScene = new THREE.Scene();
    const envSky = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, uniforms: skyUniforms, fragmentShader: SKY_FRAG,
      vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    }));
    envScene.add(envSky);
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(envScene, 0.02, 0.1, 50).texture;
    pm.dispose();
  }

  // ---------------------------------------------------------------- lights
  const hemi = new THREE.HemisphereLight(0x8d84d8, 0x4a3020, low ? 1.25 : 0.8);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xff9a52, 3.0);
  sun.position.copy(SUN_DIR).multiplyScalar(60);
  sun.target.position.set(0, 0, 0);
  if (!low) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera;
    sc.left = -11; sc.right = 11; sc.top = 9; sc.bottom = -9; sc.near = 5; sc.far = 130;
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
  }
  scene.add(sun, sun.target);
  // cool sky fill from the front, so faces read against the backlight
  const fill = new THREE.DirectionalLight(0xa9c3ff, 0.75);
  fill.position.set(6, 9, 12);
  scene.add(fill);
  // court floodlight on the front-right pole (the practical key light on the player)
  const spot = new THREE.SpotLight(0xffe2bd, 95, 26, 0.62, 0.7, 1.6);
  spot.position.set(5.2, 5.6, 7.4);
  spot.target.position.set(0, 0.8, 0);
  scene.add(spot, spot.target);
  // warm glow of the string lights
  const bulbGlow = new THREE.PointLight(0xffb86a, 16, 18, 1.8);
  bulbGlow.position.set(0, 3.6, 0.5);
  scene.add(bulbGlow);

  // ---------------------------------------------------------------- floor
  const FW = 30, FD = 22, PXM = 68;
  function floorCanvases() {
    const W = Math.round(FW * PXM), H = Math.round(FD * PXM);
    const c = makeCanvas(W, H), r = makeCanvas(W, H);
    const g = c.getContext('2d'), rg = r.getContext('2d');
    const X = (m) => (m + FW / 2) * PXM, Z = (m) => (m + FD / 2) * PXM, S = (m) => m * PXM;
    // concrete
    g.fillStyle = '#62616b'; g.fillRect(0, 0, W, H);
    rg.fillStyle = '#d6d6d6'; rg.fillRect(0, 0, W, H);
    for (let i = 0; i < 52000; i++) {
      const x = rng() * W, y = rng() * H, v = rng();
      g.fillStyle = v < 0.5 ? `rgba(20,20,28,${0.05 + rng() * 0.1})` : `rgba(235,230,225,${0.04 + rng() * 0.07})`;
      g.fillRect(x, y, 1 + rng() * 2.4, 1 + rng() * 2.4);
    }
    for (let i = 0; i < 60; i++) {   // stains
      const x = rng() * W, y = rng() * H, rad = 30 + rng() * 150;
      const gr = g.createRadialGradient(x, y, 0, x, y, rad);
      gr.addColorStop(0, `rgba(30,28,36,${0.05 + rng() * 0.1})`); gr.addColorStop(1, 'rgba(30,28,36,0)');
      g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    g.strokeStyle = 'rgba(25,24,30,0.5)'; g.lineWidth = 2.5;
    for (let m = -14; m <= 14; m += 2) { g.beginPath(); g.moveTo(X(m), 0); g.lineTo(X(m), H); g.stroke(); }
    for (let m = -10; m <= 10; m += 2) { g.beginPath(); g.moveTo(0, Z(m)); g.lineTo(W, Z(m)); g.stroke(); }

    // painted court
    const cw = 7.2, cd = 4.7, rr = S(0.5);
    const path = (ctx, inset = 0) => {
      const x0 = X(-cw) + inset, y0 = Z(-cd) + inset, w = S(cw * 2) - inset * 2, h = S(cd * 2) - inset * 2;
      ctx.beginPath(); ctx.roundRect(x0, y0, w, h, rr); ctx.closePath();
    };
    const cg = g.createLinearGradient(0, Z(-cd), 0, Z(cd));
    cg.addColorStop(0, '#17355e'); cg.addColorStop(0.55, '#1b4470'); cg.addColorStop(1, '#16335a');
    path(g); g.fillStyle = cg; g.fill();
    path(rg); rg.fillStyle = '#8a8a8a'; rg.fill();
    // diagonal colour bands across the court
    g.save(); path(g); g.clip();
    g.globalAlpha = 0.9;
    const band = (x, w, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(X(x), Z(-cd)); g.lineTo(X(x + w), Z(-cd)); g.lineTo(X(x + w - 4.2), Z(cd)); g.lineTo(X(x - 4.2), Z(cd)); g.closePath(); g.fill(); };
    band(-6.6, 1.5, '#ff5a4d'); band(-4.9, 0.45, '#ffd34d'); band(9.2, 1.1, '#22b8d6'); band(10.5, 0.4, '#b6ff3c');
    g.globalAlpha = 1;
    // wear: paint scuffed by a thousand jumps
    for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(255,255,255,${rng() * 0.035})`; g.fillRect(X(-cw + rng() * cw * 2), Z(-cd + rng() * cd * 2), 1 + rng() * 5, 1); }
    g.restore();
    // lines
    g.strokeStyle = '#f3f1ea'; g.lineWidth = S(0.07); path(g, S(0.18)); g.stroke();
    rg.strokeStyle = '#767676'; rg.lineWidth = S(0.07); path(rg, S(0.18)); rg.stroke();
    // centre: the jump circle
    const ring = (rad, lw, col) => { g.strokeStyle = col; g.lineWidth = S(lw); g.beginPath(); g.arc(X(0), Z(0), S(rad), 0, 7); g.stroke(); };
    g.fillStyle = 'rgba(12,28,54,0.85)'; g.beginPath(); g.arc(X(0), Z(0), S(1.75), 0, 7); g.fill();
    ring(1.75, 0.07, '#f3f1ea'); ring(1.45, 0.025, 'rgba(243,241,234,0.55)');
    g.fillStyle = '#ff5a4d'; g.beginPath(); g.arc(X(0), Z(0), S(0.62), 0, 7); g.fill();
    ring(0.62, 0.04, '#f3f1ea');
    // ring text
    g.save(); g.translate(X(0), Z(0));
    g.fillStyle = '#f3f1ea'; g.font = `${S(0.3)}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    // the two separators are the ORPHE loop mark (two loops, like the rope going round), painted like the letters
    const ringText = 'SUPER VIRTUAL JUMP ROPE  ★  SUNSET ROOFTOP  ★  ';
    const loops = BRAND() ? BRAND().markPath2D() : null;
    for (let i = 0; i < ringText.length; i++) {
      const a = (i / ringText.length) * Math.PI * 2 - Math.PI / 2;
      g.save(); g.rotate(a); g.translate(0, -S(1.14));
      if (ringText[i] === '★' && loops) {
        const k = S(0.25) / 192;
        g.scale(k, k); g.translate(-176, -96);
        for (const lp of loops) g.fill(lp);
      } else g.fillText(ringText[i], 0, 0);
      g.restore();
    }
    // foot marks
    g.fillStyle = 'rgba(255,255,255,0.9)';
    for (const sx of [-1, 1]) { g.beginPath(); g.ellipse(sx * S(0.1), S(-0.04), S(0.05), S(0.13), 0, 0, 7); g.fill(); }
    g.restore();
    // side lettering
    g.fillStyle = 'rgba(243,241,234,0.92)'; g.font = `${S(1.15)}px ${FONT}`; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.fillText('JUMP', X(2.9), Z(3.95)); g.textAlign = 'right'; g.fillText('ROPE', X(-2.9), Z(-2.85));
    g.font = `${S(0.3)}px ${FONT}`; g.fillStyle = 'rgba(243,241,234,0.7)';
    g.textAlign = 'left'; g.fillText('ORPHE CORE · MOVE TO PLAY', X(-6.6), Z(4.2));
    // tick marks along the long sides
    g.fillStyle = 'rgba(243,241,234,0.75)';
    for (let m = -6; m <= 6; m++) { g.fillRect(X(m) - 2, Z(-cd + 0.32), 4, S(m % 2 ? 0.12 : 0.24)); }
    return { c, r };
  }
  const fc = floorCanvases();
  // Physical material only for specularIntensity: the sun sits almost on the horizon behind the court and
  // a plain standard material turns its reflection into a blown-out white patch across the paint.
  const floorMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 1, metalness: 0.0, envMapIntensity: ENV, specularIntensity: 0.38, map: tex(fc.c), roughnessMap: tex(fc.r, { srgb: false }) });
  const floor = add(new THREE.PlaneGeometry(FW, FD).rotateX(-Math.PI / 2), floorMat, 0, 0, 0, { cast: false });

  // ---------------------------------------------------------------- parapet, LED strip, fence
  const mWall = std(0x8a8790, 0.85), mCap = std(0x4a4852, 0.7), mDark = std(0x23242c, 0.6), mMetal = std(0x9aa0ac, 0.35, { metalness: 0.8 });
  const wall = (x, z, w, d) => {
    add(new THREE.BoxGeometry(w, 1.0, d), mWall, x, 0.5, z);
    add(new THREE.BoxGeometry(w + 0.12, 0.1, d + 0.12), mCap, x, 1.05, z);
  };
  wall(0, -FD / 2 + 0.2, FW, 0.4); wall(0, FD / 2 - 0.2, FW, 0.4);
  wall(-FW / 2 + 0.2, 0, 0.4, FD - 0.8); wall(FW / 2 - 0.2, 0, 0.4, FD - 0.8);
  const ledMats = [];
  const led = (x, z, w, d, col) => {
    const m = new THREE.MeshBasicMaterial({ color: col, fog: false });
    m.userData.base = col.clone();
    ledMats.push(m);
    add(new THREE.BoxGeometry(w, 0.05, d), m, x, 0.94, z, { cast: false, receive: false });
  };
  led(0, -FD / 2 + 0.43, FW - 1, 0.04, new THREE.Color(2.2, 0.45, 0.9));
  led(-FW / 2 + 0.43, 0, 0.04, FD - 1, new THREE.Color(0.3, 1.7, 2.2));
  led(FW / 2 - 0.43, 0, 0.04, FD - 1, new THREE.Color(0.3, 1.7, 2.2));
  {
    // chain-link fence on the back and the sides
    const fcv = makeCanvas(128, 128), g = fcv.getContext('2d');
    g.clearRect(0, 0, 128, 128);
    g.strokeStyle = 'rgba(200,205,215,0.95)'; g.lineWidth = 5;
    for (let i = -1; i < 3; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64 + 128, 128); g.stroke(); g.beginPath(); g.moveTo(i * 64 + 128, 0); g.lineTo(i * 64, 128); g.stroke(); }
    const ft = tex(fcv, { repeat: true });
    const panel = (x, z, len, rotY) => {
      const t = ft.clone(); t.needsUpdate = true; t.repeat.set(len / 0.22, 1.9 / 0.22);
      const m = new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: 0.25, side: THREE.DoubleSide, roughness: 0.5, metalness: 0.6, envMapIntensity: ENV, color: 0xb9bcc8 });
      const p = add(new THREE.PlaneGeometry(len, 1.9), m, x, 2.05, z, { cast: false, receive: false });
      p.rotation.y = rotY;
      add(new THREE.BoxGeometry(rotY ? 0.05 : len, 0.05, rotY ? len : 0.05), mMetal, x, 3.0, z, { cast: false });
    };
    panel(0, -FD / 2 + 0.2, FW, 0); panel(-FW / 2 + 0.2, 0, FD, Math.PI / 2); panel(FW / 2 - 0.2, 0, FD, Math.PI / 2);
    const postGeo = new THREE.CylinderGeometry(0.035, 0.035, 2.0, 8);
    for (let x = -15; x <= 15; x += 2.5) add(postGeo, mMetal, Math.max(-14.8, Math.min(14.8, x)), 2.05, -FD / 2 + 0.2);
    for (let z = -8.5; z <= 10; z += 2.5) { add(postGeo, mMetal, -FW / 2 + 0.2, 2.05, z); add(postGeo, mMetal, FW / 2 - 0.2, 2.05, z); }
  }

  // ---------------------------------------------------------------- ORPHE banner on the back fence
  // A black vinyl banner with the white logo, tied to the chain-link like a partner banner at any street court.
  // It hangs left of the LED board, where the play camera looks past the speaker.
  if (BRAND()) {
    const bw = 3.3, bh = 0.74, cw = 1024, ch = Math.round(cw * bh / bw);
    const bc = makeCanvas(cw, ch), g = bc.getContext('2d');
    g.fillStyle = '#0b0b0e'; g.fillRect(0, 0, cw, ch);
    g.strokeStyle = 'rgba(255,255,255,0.16)'; g.lineWidth = 3; g.strokeRect(12, 12, cw - 24, ch - 24);     // the hem
    for (const [x, y] of [[26, 26], [cw - 26, 26], [26, ch - 26], [cw - 26, ch - 26], [cw / 2, 26], [cw / 2, ch - 26]]) {  // eyelets
      g.fillStyle = '#b9bcc8'; g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill();
      g.fillStyle = '#050506'; g.beginPath(); g.arc(x, y, 4.5, 0, 7); g.fill();
    }
    const bt = tex(bc);
    BRAND().logoCanvas({ part: 'full', color: '#f6f4ee', width: 640, padding: 0 }).then((logo) => {
      g.drawImage(logo, (cw - logo.width) / 2, (ch - logo.height) / 2);
      bt.needsUpdate = true;
    });
    // lit by the court lights like everything else; a little of its own light keeps the logo readable against the sunset
    const bm = new THREE.MeshStandardMaterial({ map: bt, roughness: 0.82, envMapIntensity: ENV * 0.5, emissive: 0xffffff, emissiveMap: bt, emissiveIntensity: 0.22 });
    const banner = add(new THREE.PlaneGeometry(bw, bh), bm, -6.2, 2.42, -FD / 2 + 0.24, { cast: false });
    banner.rotation.x = -0.02;
    // cable ties to the fence
    const tie = new THREE.CylinderGeometry(0.008, 0.008, 0.09, 5);
    for (const sx of [-1, 0, 1]) for (const sy of [-1, 1]) add(tie, mMetal, -6.2 + sx * (bw / 2 - 0.08), 2.42 + sy * (bh / 2 + 0.01), -FD / 2 + 0.23, { cast: false, receive: false });
  }

  // ---------------------------------------------------------------- roof furniture
  {
    // water tower (back left): the classic silhouette against the sun
    const g = new THREE.Group(); g.position.set(-10.6, 0, -7.6); group.add(g);
    const wood = std(0x6a4630, 0.85), band = std(0x2a2422, 0.5, { metalness: 0.5 });
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) add(new THREE.BoxGeometry(0.16, 2.6, 0.16), mDark, x * 0.95, 1.3, z * 0.95, { parent: g });
    for (const y of [0.9, 2.0]) { add(new THREE.BoxGeometry(2.1, 0.08, 0.08), mDark, 0, y, -0.95, { parent: g }); add(new THREE.BoxGeometry(2.1, 0.08, 0.08), mDark, 0, y, 0.95, { parent: g }); add(new THREE.BoxGeometry(0.08, 0.08, 2.1), mDark, -0.95, y, 0, { parent: g }); add(new THREE.BoxGeometry(0.08, 0.08, 2.1), mDark, 0.95, y, 0, { parent: g }); }
    add(new THREE.CylinderGeometry(1.55, 1.55, 0.14, 24), mDark, 0, 2.65, 0, { parent: g });
    add(new THREE.CylinderGeometry(1.42, 1.36, 2.5, 28), wood, 0, 3.95, 0, { parent: g });
    for (const y of [3.1, 3.95, 4.8]) add(new THREE.CylinderGeometry(1.45, 1.45, 0.07, 28), band, 0, y, 0, { parent: g, cast: false });
    add(new THREE.ConeGeometry(1.62, 1.0, 28), std(0x3a3334, 0.6), 0, 5.7, 0, { parent: g });
    add(new THREE.CylinderGeometry(0.03, 0.03, 0.7, 6), mDark, 0, 6.5, 0, { parent: g });

    // stair hut (back right) with a lit door
    const h = new THREE.Group(); h.position.set(11.2, 0, -7.4); group.add(h);
    add(new THREE.BoxGeometry(4.2, 3.0, 3.6), std(0x9a8f88, 0.9), 0, 1.5, 0, { parent: h });
    add(new THREE.BoxGeometry(4.5, 0.16, 3.9), mCap, 0, 3.08, 0, { parent: h });
    add(new THREE.BoxGeometry(1.0, 2.1, 0.08), std(0x2f6f78, 0.5), -0.6, 1.05, 1.83, { parent: h });
    const doorGlow = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.7, 0.8), fog: false });
    add(new THREE.BoxGeometry(0.5, 0.3, 0.02), doorGlow, -0.6, 1.62, 1.88, { parent: h, cast: false });
    add(new THREE.BoxGeometry(0.34, 0.12, 0.16), mDark, -0.6, 2.45, 1.9, { parent: h });
    add(new THREE.SphereGeometry(0.09, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 2.6, 1.2), fog: false }), -0.6, 2.36, 1.95, { parent: h, cast: false });
    const lamp = new THREE.PointLight(0xffb060, 9, 8, 1.8); lamp.position.set(-0.6, 2.3, 2.3); h.add(lamp);
    // sign on the hut
    const sc = makeCanvas(256, 64), sg = sc.getContext('2d');
    sg.fillStyle = '#10141f'; sg.fillRect(0, 0, 256, 64); sg.fillStyle = '#ffd34d'; sg.font = `44px ${FONT}`; sg.textAlign = 'center'; sg.textBaseline = 'middle'; sg.fillText('ROOFTOP CLUB', 128, 35);
    add(new THREE.PlaneGeometry(1.8, 0.45), new THREE.MeshBasicMaterial({ map: tex(sc), fog: false }), 0.95, 2.2, 1.81, { parent: h, cast: false, receive: false });

    // air conditioners and a duct
    const ac = (x, z, s = 1) => {
      const a = new THREE.Group(); a.position.set(x, 0, z); a.scale.setScalar(s); group.add(a);
      add(new THREE.BoxGeometry(1.5, 1.1, 0.8), std(0xc9cbd0, 0.55), 0, 0.67, 0, { parent: a });
      add(new THREE.BoxGeometry(1.3, 0.12, 0.7), mDark, 0, 0.06, 0, { parent: a });
      const fan = add(new THREE.CylinderGeometry(0.42, 0.42, 0.04, 20), mDark, -0.3, 0.68, 0.41, { parent: a, cast: false });
      fan.rotation.x = Math.PI / 2;
      add(new THREE.TorusGeometry(0.42, 0.025, 6, 20), mMetal, -0.3, 0.68, 0.43, { parent: a, cast: false });
    };
    ac(5.2, -9.6); ac(7.0, -9.6); ac(-5.8, -9.7, 0.9);
    const duct = add(new THREE.CylinderGeometry(0.22, 0.22, 5.5, 12), mMetal, -13.6, 0.5, 2.5); duct.rotation.x = Math.PI / 2;
    // antenna mast with a red light
    add(new THREE.CylinderGeometry(0.05, 0.07, 6.5, 8), mDark, 13.2, 3.25, -9.9);
    for (const y of [4.6, 5.3, 6.0]) add(new THREE.BoxGeometry(1.2 - (y - 4.6) * 0.4, 0.04, 0.04), mDark, 13.2, y, -9.9, { cast: false });
    // planters along the sides
    const leaf = std(0x2f6a3c, 0.9), leaf2 = std(0x3f7d3a, 0.9), pot = std(0x5a4a44, 0.8);
    for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) {
      const x = sx * 13.3, z = -4 + i * 3.6;
      add(new THREE.BoxGeometry(1.0, 0.55, 2.4), pot, x, 0.28, z);
      for (let k = 0; k < 5; k++) add(new THREE.SphereGeometry(0.32 + rng() * 0.22, 10, 8), rng() < 0.5 ? leaf : leaf2, x + (rng() - 0.5) * 0.4, 0.75 + rng() * 0.3, z - 0.9 + k * 0.45);
    }
    // bench where the friends hang out
    const wood2 = std(0x8a5a36, 0.7);
    for (const bx of [-9.4, 9.4]) {
      add(new THREE.BoxGeometry(0.5, 0.07, 3.0), wood2, bx, 0.46, 0.5);
      for (const z of [-0.8, 1.8]) add(new THREE.BoxGeometry(0.42, 0.44, 0.08), mDark, bx, 0.22, z);
    }
  }

  // ---------------------------------------------------------------- speakers (pulse with the beat)
  const woofers = [];
  {
    const cab = std(0x16171d, 0.55), grille = std(0x08080b, 0.9);
    const coneGeo = new THREE.CircleGeometry(0.3, 24), ringGeo = new THREE.TorusGeometry(0.31, 0.022, 8, 32);
    for (const sx of [-1, 1]) {
      const s = new THREE.Group(); s.position.set(sx * 6.1, 0, -5.9); s.rotation.y = -sx * 0.42; group.add(s);
      add(new THREE.BoxGeometry(1.05, 1.5, 0.8), cab, 0, 0.75, 0, { parent: s });
      add(new THREE.BoxGeometry(0.95, 0.85, 0.7), cab, 0, 1.95, 0, { parent: s });
      for (const [y, sc] of [[0.42, 1], [1.08, 1], [1.95, 0.85]]) {
        const cone = add(coneGeo, grille, 0, y, 0.405, { parent: s, cast: false }); cone.scale.setScalar(sc);
        const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 1.6, 2.0), fog: false });
        const ring = add(ringGeo, m, 0, y, 0.41, { parent: s, cast: false, receive: false }); ring.scale.setScalar(sc);
        woofers.push({ cone, ring, m, sc });
      }
    }
  }

  // ---------------------------------------------------------------- LED board
  const signCanvas = makeCanvas(1024, 288);
  const signTex = tex(signCanvas);
  const signState = { key: '' };
  {
    const g = new THREE.Group(); g.position.set(0, 0, -9.7); group.add(g);
    for (const x of [-3.9, 3.9]) add(new THREE.BoxGeometry(0.16, 5.0, 0.16), mDark, x, 2.5, 0, { parent: g });
    add(new THREE.BoxGeometry(8.1, 0.12, 0.2), mDark, 0, 5.0, 0, { parent: g });
    add(new THREE.BoxGeometry(7.5, 2.3, 0.18), mDark, 0, 3.6, 0, { parent: g });
    const m = new THREE.MeshBasicMaterial({ map: signTex, fog: false });
    m.color.setScalar(1.7);
    add(new THREE.PlaneGeometry(7.3, 2.06), m, 0, 3.6, 0.1, { parent: g, cast: false, receive: false });
  }
  function drawSign({ big = '', small = '', sub = '', color = '#22e3ff', accent = '#b6ff3c' } = {}) {
    const key = `${big}|${small}|${sub}|${color}`;
    if (key === signState.key) return;
    signState.key = key;
    const g = signCanvas.getContext('2d'), W = 1024, H = 288;
    g.fillStyle = '#05070d'; g.fillRect(0, 0, W, H);
    const gr = g.createLinearGradient(0, 0, W, 0);
    gr.addColorStop(0, 'rgba(255,90,77,0.22)'); gr.addColorStop(0.5, 'rgba(34,227,255,0.08)'); gr.addColorStop(1, 'rgba(182,255,60,0.2)');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.textBaseline = 'middle';
    if (small) { g.fillStyle = accent; g.font = `58px ${FONT}`; g.textAlign = 'left'; g.fillText(small, 36, 52); }
    if (sub) { g.fillStyle = '#f4f7ff'; g.font = `600 34px ${JP}`; g.textAlign = 'right'; g.fillText(sub, W - 36, 52); }
    g.fillStyle = color; g.textAlign = 'center';
    let size = 210; g.font = `${size}px ${FONT}`;
    while (g.measureText(big).width > W - 70 && size > 60) { size -= 10; g.font = `${size}px ${FONT}`; }
    g.fillText(big, W / 2, small || sub ? 178 : 150);
    // LED dot mask
    g.fillStyle = 'rgba(0,0,0,0.28)';
    for (let y = 0; y < H; y += 6) g.fillRect(0, y, W, 2);
    for (let x = 0; x < W; x += 6) g.fillRect(x, 0, 2, H);
    signTex.needsUpdate = true;
  }
  drawSign({ big: 'SUPER VIRTUAL JUMP ROPE', small: 'SUNSET ROOFTOP', sub: 'なわとび' });

  // ---------------------------------------------------------------- string lights
  let bulbs = null;
  const bulbColor = new THREE.Color(3.4, 2.3, 1.1);
  {
    const poles = [[-7.9, -5.4], [7.9, -5.4], [7.9, 5.6], [-7.9, 5.6]];
    for (const [x, z] of poles) { add(new THREE.CylinderGeometry(0.05, 0.07, 4.6, 8), mDark, x, 2.3, z); add(new THREE.SphereGeometry(0.09, 8, 6), mDark, x, 4.62, z); }
    const spans = [[0, 1], [1, 2], [2, 3], [3, 0], [0, 2], [1, 3]];
    const pts = [], linePts = [];
    for (const [a, b] of spans) {
      const A = new THREE.Vector3(poles[a][0], 4.55, poles[a][1]), B = new THREE.Vector3(poles[b][0], 4.55, poles[b][1]);
      const len = A.distanceTo(B), sag = len * 0.075, n = Math.round(len / 0.62);
      let prev = null;
      for (let i = 0; i <= n; i++) {
        const s = i / n;
        const p = A.clone().lerp(B, s); p.y -= sag * 4 * s * (1 - s);
        if (prev) linePts.push(prev.x, prev.y, prev.z, p.x, p.y, p.z);
        prev = p;
        if (i > 0 && i < n) pts.push(p.clone().setY(p.y - 0.07));
      }
    }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(linePts, 3));
    group.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x15151a })));
    bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }), pts.length);
    const d = new THREE.Object3D();
    pts.forEach((p, i) => { d.position.copy(p); d.updateMatrix(); bulbs.setMatrixAt(i, d.matrix); bulbs.setColorAt(i, bulbColor); });
    bulbs.userData.n = pts.length;
    bulbs.frustumCulled = false;
    group.add(bulbs);
  }

  // ---------------------------------------------------------------- skyline
  const cityUniforms = { uTime: { value: 0 }, uSun: { value: SUN_DIR }, uCam: { value: new THREE.Vector3() }, uPulse: { value: 0 } };
  {
    const N = low ? 150 : 330;
    const geo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    const seeds = new Float32Array(N), dims = new Float32Array(N * 3);
    const mat = new THREE.ShaderMaterial({
      uniforms: cityUniforms, fog: false,
      vertexShader: /* glsl */`
        attribute float aSeed; attribute vec3 aDim;
        varying vec3 vLocal; varying vec3 vN; varying vec3 vWorld; varying float vSeed; varying vec3 vDim;
        void main() {
          vLocal = position * aDim; vDim = aDim; vSeed = aSeed;
          vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
          vWorld = wp.xyz;
          vN = normalize(mat3(modelMatrix * instanceMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uSun, uCam; uniform float uTime, uPulse;
        varying vec3 vLocal; varying vec3 vN; varying vec3 vWorld; varying float vSeed; varying vec3 vDim;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        void main() {
          vec3 n = normalize(vN);
          float dist = length(vWorld.xz - uCam.xz);
          vec3 base = mix(vec3(0.050, 0.050, 0.085), vec3(0.115, 0.095, 0.125), hash(vec2(vSeed, 3.0)));
          float ndl = max(dot(n, uSun), 0.0);
          vec3 col = base * (vec3(0.55, 0.45, 0.85) * (0.55 + 0.45 * n.y) + vec3(3.0, 1.25, 0.5) * ndl);
          if (abs(n.y) < 0.5) {
            vec2 uv = abs(n.x) > abs(n.z) ? vec2(vLocal.z, vLocal.y) : vec2(vLocal.x, vLocal.y);
            vec2 cs = vec2(2.1 + 1.5 * hash(vec2(vSeed, 7.0)), 3.2);
            vec2 cell = floor(uv / cs), f = fract(uv / cs);
            float win = step(0.16, f.x) * step(f.x, 0.84) * step(0.28, f.y) * step(f.y, 0.80);
            float r = hash(cell + vSeed * 91.0);
            float floorLit = step(0.82, hash(vec2(cell.y, vSeed * 13.0)));
            float lit = step(0.66 - 0.5 * floorLit, r);
            vec3 wc = mix(vec3(1.0, 0.72, 0.38), vec3(0.72, 0.88, 1.0), step(0.78, hash(cell * 1.7 + vSeed)));
            float far = smoothstep(170.0, 420.0, dist);
            float top = step(vDim.y - 3.4, vLocal.y);
            // lit rooms, and glass catching the sunset on the faces towards the sun
            col += win * lit * wc * (0.9 + 1.3 * hash(cell + 5.0)) * (1.0 - far) * (1.0 - top);
            col += lit * wc * 0.26 * far * (1.0 - top);
            col += win * (1.0 - lit) * vec3(1.5, 0.55, 0.22) * pow(ndl, 1.5) * 0.55 * (1.0 - far);
          }
          // aerial perspective into the colour of the sky behind
          vec3 vd = normalize(vWorld - uCam);
          float toward = pow(max(dot(normalize(vd.xz), normalize(uSun.xz)), 0.0), 2.2);
          vec3 haze = mix(vec3(0.40, 0.235, 0.37), vec3(1.25, 0.56, 0.22), toward);
          float fogF = 1.0 - exp(-dist * 0.0052);
          float low = exp(-max(vWorld.y + 40.0, 0.0) * 0.012);
          col = mix(col, haze, clamp(fogF * (0.55 + 0.45 * low), 0.0, 1.0));
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    const mesh = new THREE.InstancedMesh(geo, mat, N);
    const d = new THREE.Object3D();
    let i = 0, guard = 0;
    while (i < N && guard++ < 5000) {
      const ring = rng();
      const dist = 34 + Math.pow(ring, 1.7) * 430;
      let ang = rng() * Math.PI * 2;
      // more of the city behind the court (-z), where the camera looks
      if (rng() < 0.45) ang = Math.PI * 1.5 + (rng() - 0.5) * 2.4;
      const x = Math.cos(ang) * dist, z = Math.sin(ang) * dist;
      const w = 12 + rng() * 22, dp = 12 + rng() * 22;
      const tall = rng() < 0.16 ? 60 + rng() * 85 : rng() * 46 - 20;       // top above our roof [m]
      const top = tall + Math.min(60, dist * 0.06) * (rng() - 0.25);
      if (dist < 60 && top > 26) continue;
      const hgt = 110 + top;
      d.position.set(x, -110, z); d.rotation.y = rng() < 0.7 ? 0 : rng() * Math.PI; d.scale.set(w, hgt, dp); d.updateMatrix();
      mesh.setMatrixAt(i, d.matrix);
      seeds[i] = rng(); dims[i * 3] = w; dims[i * 3 + 1] = hgt; dims[i * 3 + 2] = dp;
      i++;
    }
    mesh.count = i;
    geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1));
    geo.setAttribute('aDim', new THREE.InstancedBufferAttribute(dims, 3));
    mesh.frustumCulled = false;
    scene.add(mesh);

    // street lights far below (seen from the high title / result cameras)
    const M = low ? 500 : 2200;
    const sp = new Float32Array(M * 3), scol = new Float32Array(M * 3), ss = new Float32Array(M);
    for (let k = 0; k < M; k++) {
      const a = rng() * Math.PI * 2, r = 30 + Math.pow(rng(), 0.7) * 520;
      const grid = rng() < 0.6;
      let x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (grid) { if (rng() < 0.5) x = Math.round(x / 46) * 46 + (rng() - 0.5) * 3; else z = Math.round(z / 46) * 46 + (rng() - 0.5) * 3; }
      sp[k * 3] = x; sp[k * 3 + 1] = -108 + rng() * 6; sp[k * 3 + 2] = z;
      const warm = rng() < 0.75;
      const b = 1.2 + rng() * 2.2;
      scol[k * 3] = b * (warm ? 1.0 : 0.6); scol[k * 3 + 1] = b * (warm ? 0.62 : 0.8); scol[k * 3 + 2] = b * (warm ? 0.3 : 1.0);
      ss[k] = 1.4 + rng() * 2.2;
    }
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    pg.setAttribute('aColor', new THREE.BufferAttribute(scol, 3));
    pg.setAttribute('aSize', new THREE.BufferAttribute(ss, 1));
    const pts = new THREE.Points(pg, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      vertexShader: 'attribute float aSize; attribute vec3 aColor; varying vec3 vC; void main(){ vC = aColor; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv; gl_PointSize = max(1.5, aSize * 420.0 / -mv.z); }',
      fragmentShader: 'varying vec3 vC; void main(){ float a = 1.0 - smoothstep(0.0, 0.5, length(gl_PointCoord - 0.5)); gl_FragColor = vec4(vC * a * a, 1.0); }',
    }));
    pts.frustumCulled = false;
    scene.add(pts);
    // dark ground under the city so the horizon is never see-through
    const gnd = new THREE.Mesh(new THREE.CircleGeometry(900, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x120c16, fog: false }));
    gnd.position.y = -112; scene.add(gnd);
  }
  // red aviation light on the mast
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 0.3, 0.2), fog: false }));
  beacon.position.set(13.2, 6.55, -9.9); group.add(beacon);

  // ---------------------------------------------------------------- timing ring + rope glow on the floor
  const cue = new THREE.Group(); scene.add(cue);
  const ringMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { uR: { value: 1.2 }, uColor: { value: new THREE.Color(0.2, 1.5, 1.8) }, uAlpha: { value: 0 }, uTarget: { value: 0.36 }, uHit: { value: 0 } },
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */`
      uniform float uR, uAlpha, uTarget, uHit; uniform vec3 uColor; varying vec2 vP;
      void main() {
        float r = length(vP);
        float ring = exp(-pow((r - uR) / 0.035, 2.0)) * uAlpha;
        float target = exp(-pow((r - uTarget) / 0.02, 2.0)) * (0.35 + uHit * 1.6);
        float fillc = smoothstep(uTarget, 0.0, r) * uHit * 0.5;
        gl_FragColor = vec4(uColor * (ring + target + fillc), 1.0);
      }`,
  });
  const ringMesh = new THREE.Mesh(new THREE.PlaneGeometry(5, 5).rotateX(-Math.PI / 2), ringMat);
  ringMesh.position.y = 0.012; ringMesh.renderOrder = 3;
  cue.add(ringMesh);

  // the ORPHE loop mark drawn in light on the floor (two loops: shown when the rope goes round twice — a double under)
  let loopMesh = null, loopT = 9;
  if (BRAND()) {
    const lt = BRAND().logoTexture(THREE, { part: 'mark', color: '#ffffff', width: 512, padding: 0.06 });
    const lm = new THREE.MeshBasicMaterial({ map: lt, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, color: 0x000000 });
    loopMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 2.9 * 279 / 512).rotateX(-Math.PI / 2), lm);
    loopMesh.position.y = 0.016; loopMesh.renderOrder = 3; loopMesh.visible = false;
    loopMesh.userData.color = new THREE.Color(1, 0.8, 0.3);
    cue.add(loopMesh);
  }

  // ---------------------------------------------------------------- API
  let t = 0, pulse = 0;
  const tmpC = new THREE.Color();
  return {
    group, sun, spot, floor, ring: ringMesh, ringUniforms: ringMat.uniforms, drawSign,
    /** Flash the ORPHE loop mark on the floor around the feet. color: THREE.Color (HDR is fine). */
    loopFlash(color) { if (!loopMesh) return; loopT = 0; if (color) loopMesh.userData.color.copy(color); loopMesh.visible = true; },
    /** kick the speakers / LEDs (call on each beat). */
    beat(strength = 1) { pulse = Math.max(pulse, strength); },
    setAccent(color) { for (const w of woofers) w.m.userData.target = color; this._accent = color; },
    update(dt, camera) {
      t += dt;
      skyUniforms.uTime.value = t;
      cityUniforms.uTime.value = t;
      cityUniforms.uCam.value.copy(camera.position);
      pulse = Math.max(0, pulse - dt * 4.2);
      const k = pulse * pulse;
      for (const w of woofers) {
        w.cone.position.z = 0.405 + 0.05 * k;
        w.ring.scale.setScalar(w.sc * (1 + 0.1 * k));
        const c = this._accent || tmpC.setRGB(0.2, 1.6, 2.0);
        w.m.color.setRGB(c.r * (0.35 + 1.4 * k), c.g * (0.35 + 1.4 * k), c.b * (0.35 + 1.4 * k));
      }
      for (const m of ledMats) m.color.copy(m.userData.base).multiplyScalar(0.7 + 0.9 * k);
      beacon.material.color.setRGB(5 * (0.25 + 0.75 * Math.max(0, Math.sin(t * 2.4))), 0.3, 0.2);
      bulbGlow.intensity = 16 * (0.92 + 0.08 * Math.sin(t * 7.1)) + 5 * k;
      if (loopMesh && loopMesh.visible) {
        loopT += dt;
        const u = loopT / 0.75;
        if (u >= 1) loopMesh.visible = false;
        else {
          const e = 1 - Math.pow(1 - u, 3);
          loopMesh.scale.setScalar(0.62 + 0.5 * e);
          loopMesh.material.color.copy(loopMesh.userData.color).multiplyScalar(1.5 * (1 - u) * (1 - u));
        }
      }
    },
  };
}
