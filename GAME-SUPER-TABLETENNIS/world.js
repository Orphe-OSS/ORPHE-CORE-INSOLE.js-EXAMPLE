// world.js — 夜のアリーナ「ORPHE ARENA」: コート・卓球台・ネット・LED の囲い・客席・照明・大型ビジョン。
//   すべてコードで作る（外部の画像なし）。座標は sim.js と同じ（台の中心が原点、+z が自分側）。
import * as THREE from 'three';
import { TABLE } from './sim.js';

const FONT = '"Bebas Neue", "Arial Narrow", Impact, sans-serif';
const C = { cyan: '#22e3ff', lime: '#b6ff3c', gold: '#ffd34d', hot: '#ff3d6e', ink: '#f4f7ff' };

function canvasTex(w, h, draw, { srgb = true, repeat = false } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.userData.redraw = () => { g.clearRect(0, 0, w, h); draw(g, w, h); t.needsUpdate = true; };
  return t;
}
const brand = () => (typeof window !== 'undefined' && window.ORPHE_BRAND) || null;
/** キャンバスに ORPHE のロゴ（中心 cx, cy・高さ h）。描けなければ文字で代用。 */
function drawLogo(g, part, cx, cy, h, color = '#ffffff') {
  const b = brand();
  if (b && b.drawLogo) {
    const w = (part === 'mark' ? 352 : part === 'word' ? 684 : 1116) * (h / 192);
    b.drawLogo(g, { part, color, x: cx - w / 2, y: cy - h / 2, height: h });
    return w;
  }
  g.fillStyle = color; g.font = `${h * 1.1}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('ORPHE', cx, cy);
  return h * 3;
}

export function createWorld({ scene, low = false }) {
  const api = { group: new THREE.Group() };
  const root = api.group;
  scene.add(root);
  scene.background = new THREE.Color(0x03040c);
  scene.fog = new THREE.FogExp2(0x05071a, 0.018);
  const redraws = [];

  // ---------------------------------------------------------------- lights
  const hemi = new THREE.HemisphereLight(0x8fa8ff, 0x2a1020, 0.55);
  root.add(hemi);
  const key = new THREE.DirectionalLight(0xfff1dd, 2.5);
  key.position.set(2.6, 9, 3.4);
  key.target.position.set(0, 0.6, 0);
  key.castShadow = !low;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -4.2, right: 4.2, top: 4.6, bottom: -4.6, near: 2, far: 18 });
  key.shadow.bias = -0.0004; key.shadow.normalBias = 0.012; key.shadow.radius = 3;
  root.add(key, key.target);
  const rimA = new THREE.DirectionalLight(0x22d8ff, 1.5); rimA.position.set(-6, 5, -7); root.add(rimA);
  const rimB = new THREE.DirectionalLight(0xff4d86, 1.0); rimB.position.set(6, 4, -6); root.add(rimB);
  const fill = new THREE.DirectionalLight(0x9db8ff, 0.7); fill.position.set(0, 4, 9); root.add(fill);
  const pool = new THREE.PointLight(0xffffff, 26, 9, 1.6); pool.position.set(0, 3.6, 0); root.add(pool);

  // ---------------------------------------------------------------- floor & court mat
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), new THREE.MeshStandardMaterial({ color: 0x070912, roughness: 0.6, metalness: 0.1 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
  root.add(floor);
  const COURT = { hx: 3.1, hz: 5.4 };
  const matTex = canvasTex(1024, 2048, (g, w, h) => {
    const grd = g.createRadialGradient(w / 2, h / 2, 40, w / 2, h / 2, h * 0.62);
    grd.addColorStop(0, '#8e2038'); grd.addColorStop(0.55, '#641428'); grd.addColorStop(1, '#3a0b1a');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    // 細かなざらつき
    for (let i = 0; i < 5200; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '0,0,0'},${Math.random() * 0.05})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    // 外周のライン
    g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 7; g.strokeRect(26, 26, w - 52, h - 52);
    // ORPHE のループのマークを床のペイントに（台の両脇・うっすら）
    g.globalAlpha = 0.17;
    drawLogo(g, 'mark', w / 2, h * 0.5, 430);
    g.globalAlpha = 0.5;
    drawLogo(g, 'full', w / 2, h * 0.905, 44);
    g.save(); g.translate(w / 2, h * 0.095); g.rotate(Math.PI); drawLogo(g, 'full', 0, 0, 44); g.restore();
    g.globalAlpha = 1;
  });
  const mat = new THREE.Mesh(new THREE.PlaneGeometry(COURT.hx * 2, COURT.hz * 2), new THREE.MeshStandardMaterial({ map: matTex, roughness: 0.42, metalness: 0.05 }));
  mat.rotation.x = -Math.PI / 2; mat.position.y = 0.004; mat.receiveShadow = true;
  root.add(mat);
  redraws.push(matTex);

  // ---------------------------------------------------------------- table
  const table = new THREE.Group();
  root.add(table);
  const topTex = canvasTex(512, 1024, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, '#0a3f73'); grd.addColorStop(0.5, '#0d5391'); grd.addColorStop(1, '#0a3f73');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.03})`; g.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5); }
    g.fillStyle = '#f6fbff';
    const ex = (0.02 / TABLE.W) * w, ey = (0.02 / TABLE.L) * h;      // 2 cm の白線
    g.fillRect(0, 0, w, ey); g.fillRect(0, h - ey, w, ey);
    g.fillRect(0, 0, ex, h); g.fillRect(w - ex, 0, ex, h);
    g.fillRect(w / 2 - 1.2, 0, 2.4, h);         // センターライン
    // 手前と奥のコートに、うっすらループのマーク
    g.globalAlpha = 0.1;
    drawLogo(g, 'mark', w / 2, h * 0.75, 96);
    g.save(); g.translate(w / 2, h * 0.25); g.rotate(Math.PI); drawLogo(g, 'mark', 0, 0, 96); g.restore();
    g.globalAlpha = 1;
  });
  redraws.push(topTex);
  const top = new THREE.Mesh(new THREE.BoxGeometry(TABLE.W, TABLE.T, TABLE.L), [
    new THREE.MeshStandardMaterial({ color: 0x06203d, roughness: 0.5 }), new THREE.MeshStandardMaterial({ color: 0x06203d, roughness: 0.5 }),
    new THREE.MeshStandardMaterial({ map: topTex, roughness: 0.3, metalness: 0.08 }), new THREE.MeshStandardMaterial({ color: 0x04101f, roughness: 0.7 }),
    new THREE.MeshStandardMaterial({ color: 0x06203d, roughness: 0.5 }), new THREE.MeshStandardMaterial({ color: 0x06203d, roughness: 0.5 }),
  ]);
  top.position.y = TABLE.H - TABLE.T / 2; top.castShadow = true; top.receiveShadow = true;
  table.add(top);
  // エプロン（台の縁の下の板）。手前と奥の面に ORPHE のロゴ
  const apronMat = new THREE.MeshStandardMaterial({ color: 0x0a0d16, roughness: 0.45, metalness: 0.3 });
  const apH = 0.075;
  const apronLogo = canvasTex(1024, 64, (g, w, h) => {
    g.fillStyle = '#0a0d16'; g.fillRect(0, 0, w, h);
    drawLogo(g, 'full', w / 2, h / 2, 26, '#ffffff');
  });
  redraws.push(apronLogo);
  const apronLogoMat = new THREE.MeshStandardMaterial({ map: apronLogo, roughness: 0.45, metalness: 0.2, emissive: 0xffffff, emissiveMap: apronLogo, emissiveIntensity: 0.55 });
  for (const s of [-1, 1]) {
    const a = new THREE.Mesh(new THREE.BoxGeometry(TABLE.W - 0.06, apH, 0.02), [apronMat, apronMat, apronMat, apronMat, s > 0 ? apronLogoMat : apronMat, s > 0 ? apronMat : apronLogoMat]);
    a.position.set(0, TABLE.H - TABLE.T - apH / 2, s * (TABLE.L / 2 - 0.03)); a.castShadow = true; table.add(a);
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.02, apH, TABLE.L - 0.06), apronMat);
    b.position.set(s * (TABLE.W / 2 - 0.03), TABLE.H - TABLE.T - apH / 2, 0); b.castShadow = true; table.add(b);
  }
  // 脚: 弓なりの台座 2 本＋発光のライン
  const legMat = new THREE.MeshStandardMaterial({ color: 0x10131d, roughness: 0.35, metalness: 0.7 });
  const glowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x22e3ff).multiplyScalar(2.2) });
  for (const s of [-1, 1]) {
    const z = s * 0.78;
    const beam = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.05, 0.09), legMat); beam.position.set(0, TABLE.H - TABLE.T - 0.11, z); table.add(beam);
    for (const sx of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, TABLE.H - 0.16, 0.09), legMat);
      leg.position.set(sx * 0.52, (TABLE.H - 0.16) / 2 + 0.02, z); leg.rotation.z = sx * 0.1; leg.castShadow = true; table.add(leg);
    }
    const foot = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.04, 0.12), legMat); foot.position.set(0, 0.02, z); foot.castShadow = true; table.add(foot);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.012, 0.012), glowMat); strip.position.set(0, TABLE.H - TABLE.T - 0.14, z + s * 0.05); table.add(strip);
  }
  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 1.6), legMat); spine.position.set(0, TABLE.H - TABLE.T - 0.11, 0); table.add(spine);
  // 台の下の光（床に落ちるシアンの明かり）
  const under = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 3.9), new THREE.MeshBasicMaterial({
    map: canvasTex(128, 128, (g, w, h) => { const r = g.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2); r.addColorStop(0, 'rgba(34,227,255,0.5)'); r.addColorStop(1, 'rgba(34,227,255,0)'); g.fillStyle = r; g.fillRect(0, 0, w, h); }),
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.5,
  }));
  under.rotation.x = -Math.PI / 2; under.position.y = 0.012; root.add(under);

  // ネット
  const netTex = canvasTex(256, 32, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.strokeStyle = 'rgba(225,235,255,0.55)'; g.lineWidth = 1;
    for (let x = 0; x <= w; x += 4) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let y = 0; y <= h; y += 4) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    g.fillStyle = 'rgba(8,12,24,0.35)'; g.fillRect(0, 0, w, h);
  });
  const netW = TABLE.NET_X * 2;
  const netMat = new THREE.MeshBasicMaterial({ map: netTex, transparent: true, side: THREE.DoubleSide, depthWrite: false });
  const netGeo = new THREE.PlaneGeometry(netW, TABLE.NET_H - 0.012, 24, 1);
  const net = new THREE.Mesh(netGeo, netMat);
  net.position.set(0, TABLE.H + (TABLE.NET_H - 0.012) / 2, 0); net.renderOrder = 3;
  root.add(net);
  const tape = new THREE.Mesh(new THREE.BoxGeometry(netW, 0.014, 0.008), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, emissive: 0xffffff, emissiveIntensity: 0.25 }));
  tape.position.set(0, TABLE.H + TABLE.NET_H - 0.007, 0); root.add(tape);
  for (const s of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, TABLE.NET_H + 0.02, 10), legMat);
    post.position.set(s * TABLE.NET_X, TABLE.H + TABLE.NET_H / 2 - 0.01, 0); post.castShadow = true; root.add(post);
    const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, 0.04), legMat);
    clamp.position.set(s * (TABLE.NET_X - 0.08), TABLE.H - 0.02, 0); root.add(clamp);
  }
  const netBase = netGeo.attributes.position.array.slice();
  const netShake = { amp: 0, x: 0, t: 0 };

  // ---------------------------------------------------------------- LED の囲い（フェンス）
  const boardDesigns = [
    (g, x, w, h) => { g.fillStyle = '#05070f'; g.fillRect(x, 0, w, h); drawLogo(g, 'full', x + w / 2, h / 2, h * 0.36); },
    (g, x, w, h) => {
      const grd = g.createLinearGradient(x, 0, x + w, 0); grd.addColorStop(0, C.cyan); grd.addColorStop(1, C.lime);
      g.fillStyle = grd; g.fillRect(x, 0, w, h);
      g.fillStyle = '#04121a'; g.font = `${h * 0.56}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('SUPER VIRTUAL', x + w / 2, h * 0.36);
      g.font = `${h * 0.3}px ${FONT}`; g.fillText('TABLE TENNIS', x + w / 2, h * 0.76);
    },
    (g, x, w, h) => {
      g.fillStyle = '#0a0f24'; g.fillRect(x, 0, w, h);
      g.fillStyle = '#ffffff'; g.font = `${h * 0.5}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('ORPHE CORE', x + w / 2, h * 0.4);
      g.fillStyle = C.cyan; g.font = `${h * 0.24}px ${FONT}`; g.fillText('SWING  TO  PLAY', x + w / 2, h * 0.78);
    },
    (g, x, w, h) => { g.fillStyle = '#12061a'; g.fillRect(x, 0, w, h); drawLogo(g, 'mark', x + w / 2, h / 2, h * 0.5, C.gold); },
  ];
  function boardTex(n, offset) {
    const t = canvasTex(512 * n, 256, (g, w, h) => {
      for (let i = 0; i < n; i++) {
        boardDesigns[(i + offset) % boardDesigns.length](g, i * 512, 512, h);
        g.fillStyle = '#000'; g.fillRect(i * 512, 0, 5, h); g.fillRect(i * 512 + 507, 0, 5, h);
        g.fillStyle = 'rgba(255,255,255,0.14)'; g.fillRect(i * 512, 0, 512, 5);
      }
    });
    redraws.push(t);
    return t;
  }
  const bH = 0.76, bZ = COURT.hz + 0.15, bX = COURT.hx + 0.15;
  const ledBoost = low ? 1.15 : 1.5;
  function board(w, n, offset, pos, rotY) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, bH), new THREE.MeshBasicMaterial({ map: boardTex(n, offset), color: new THREE.Color(ledBoost, ledBoost, ledBoost) }));
    m.position.copy(pos); m.rotation.y = rotY;
    const back = new THREE.Mesh(new THREE.BoxGeometry(w, bH, 0.06), new THREE.MeshStandardMaterial({ color: 0x0a0c14, roughness: 0.6 }));
    back.position.set(0, 0, -0.035); m.add(back);
    root.add(m);
    return m;
  }
  board(bX * 2, 4, 0, new THREE.Vector3(0, bH / 2, -bZ), 0);                    // 奥（CPU の後ろ）
  board(bX * 2, 4, 2, new THREE.Vector3(0, bH / 2, bZ), Math.PI);               // 手前（自分の後ろ）
  board(bZ * 2, 7, 1, new THREE.Vector3(-bX, bH / 2, 0), Math.PI / 2);          // 左
  board(bZ * 2, 7, 3, new THREE.Vector3(bX, bH / 2, 0), -Math.PI / 2);          // 右
  // 床に落ちる LED の照り返し
  const spillTex = canvasTex(64, 64, (g, w, h) => { const l = g.createLinearGradient(0, 0, 0, h); l.addColorStop(0, 'rgba(120,220,255,0.42)'); l.addColorStop(1, 'rgba(120,220,255,0)'); g.fillStyle = l; g.fillRect(0, 0, w, h); });
  const spillMat = new THREE.MeshBasicMaterial({ map: spillTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.55 });
  for (const [w, x, z, r] of [[bX * 2, 0, -bZ + 0.75, 0], [bX * 2, 0, bZ - 0.75, Math.PI], [bZ * 2, -bX + 0.75, 0, Math.PI / 2], [bZ * 2, bX - 0.75, 0, -Math.PI / 2]]) {
    const s = new THREE.Mesh(new THREE.PlaneGeometry(w, 1.5), spillMat);
    s.rotation.set(-Math.PI / 2, 0, r); s.position.set(x, 0.01, z); root.add(s);
  }

  // 審判台とスコア（右のサイド）
  // 細い脚の台（大きな箱にすると暗いかたまりに見える）
  const umpMat = new THREE.MeshStandardMaterial({ color: 0x1a2238, roughness: 0.45, metalness: 0.55 });
  const umpTop = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.84), umpMat);
  umpTop.position.set(2.32, 0.78, 0); umpTop.castShadow = true; root.add(umpTop);
  for (const sz of [-0.36, 0.36]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.76, 0.05), umpMat);
    leg.position.set(2.32, 0.38, sz); leg.castShadow = true; root.add(leg);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.03, 0.06), umpMat);
    foot.position.set(2.32, 0.015, sz); root.add(foot);
  }
  const umpEdge = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.022, 0.84), new THREE.MeshBasicMaterial({ color: 0x35c8f0 }));
  umpEdge.position.set(2.106, 0.78, 0); root.add(umpEdge);
  const flipTex = canvasTex(256, 128, () => {});
  const flip = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.31), new THREE.MeshBasicMaterial({ map: flipTex }));
  flip.position.set(2.09, 0.99, 0); flip.rotation.y = -Math.PI / 2; root.add(flip);
  const flipBack = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.34, 0.66), new THREE.MeshStandardMaterial({ color: 0x0c101c })); flipBack.position.set(2.11, 0.99, 0); root.add(flipBack);

  // ---------------------------------------------------------------- 客席
  const standMat = new THREE.MeshStandardMaterial({ color: 0x0a0d1a, roughness: 0.9 });
  const fasciaMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x1c7fa8) });
  const ROWS = low ? 9 : 13;
  const seats = [];
  // side: 0 = 奥, 1 = 手前, 2 = 左, 3 = 右
  function buildStand(side) {
    const along = side < 2 ? 26 : 30, base = side < 2 ? COURT.hz + 2.1 : COURT.hx + 2.3;
    const g = new THREE.Group();
    for (let r = 0; r < ROWS; r++) {
      const d = base + r * 0.95, y = 0.55 + r * 0.52;
      const step = new THREE.Mesh(new THREE.BoxGeometry(along + r * 1.9, 0.52, 0.95), standMat);
      step.position.set(0, y - 0.26, -d - 0.475); g.add(step);
      if (r % 4 === 0) { const f = new THREE.Mesh(new THREE.BoxGeometry(along + r * 1.9, 0.05, 0.02), fasciaMat); f.position.set(0, y - 0.03, -d + 0.005); g.add(f); }
      const n = Math.floor((along + r * 1.9) / 0.62);
      for (let i = 0; i < n; i++) {
        if (Math.random() < 0.1) continue;
        const u = (i + 0.5) / n - 0.5;
        if (Math.abs(((u + 0.5) * 5) % 1 - 0.5) > 0.47) continue;      // 通路
        seats.push({ side, x: u * (along + r * 1.9) + (Math.random() - 0.5) * 0.1, y, d: d + 0.5, r });
      }
    }
    const wall = new THREE.Mesh(new THREE.BoxGeometry(along + ROWS * 2, 9, 0.5), standMat);
    wall.position.set(0, 4.5 + ROWS * 0.3, -(base + ROWS * 0.95 + 0.6)); g.add(wall);
    g.rotation.y = [0, Math.PI, Math.PI / 2, -Math.PI / 2][side];
    root.add(g);
    return g;
  }
  for (let s = 0; s < 4; s++) buildStand(s);
  // 観客（1 人 = 胴＋頭。インスタンスで描き、頂点シェーダーで少し揺らす）
  const crowdU = { uTime: { value: 0 }, uCheer: { value: 0 } };
  const palette = [0x2de0ff, 0xb6ff3c, 0xffd34d, 0xff5d8f, 0x9a7bff, 0xf4f7ff, 0x3a66ff, 0xff8a3c, 0x1d2540, 0x26304f, 0x1a2036];
  function crowdMesh(geo, yOff, colorFn) {
    const m = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: 0xffffff }), seats.length);
    const ph = new Float32Array(seats.length);
    const dummy = new THREE.Object3D(), col = new THREE.Color();
    const rotY = [0, Math.PI, Math.PI / 2, -Math.PI / 2];
    seats.forEach((s, i) => {
      const a = rotY[s.side];
      const lx = s.x, lz = -s.d;
      dummy.position.set(lx * Math.cos(a) + lz * Math.sin(a), s.y + yOff, -lx * Math.sin(a) + lz * Math.cos(a));
      dummy.rotation.y = a; dummy.scale.setScalar(0.9 + Math.random() * 0.2); dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
      colorFn(col, s, i); m.setColorAt(i, col);
      ph[i] = (s.seed ??= Math.random() * 6.283);
    });
    geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(ph, 1));
    m.material.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, crowdU);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aPhase;\nuniform float uTime;\nuniform float uCheer;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float cw = sin(uTime * (1.6 + fract(aPhase * 3.7) * 1.4) + aPhase);
          float jump = max(0.0, sin(uTime * (5.0 + fract(aPhase * 1.9) * 3.0) + aPhase * 2.0));
          transformed.y += cw * 0.012 + jump * uCheer * (0.1 + 0.16 * fract(aPhase * 5.3));`);
    };
    m.instanceMatrix.needsUpdate = true; m.frustumCulled = false;
    root.add(m);
    return m;
  }
  const tint = new THREE.Color();
  // 胴は肩の丸いカプセル（箱に見えないように）。客席は暗めにして、台とボールを主役にする
  const bodyGeo = new THREE.CapsuleGeometry(0.17, 0.26, low ? 2 : 3, low ? 6 : 10);
  bodyGeo.scale(1.28, 1, 0.72);
  crowdMesh(bodyGeo, 0.3, (c, s) => {
    c.setHex(palette[Math.floor(Math.random() * palette.length)]);
    const k = (0.1 + 0.17 * Math.random()) * (1 - s.r / (ROWS * 1.4));
    c.multiplyScalar(k); c.lerp(tint.setHex(0x0c1330), 0.35);
  });
  crowdMesh(new THREE.SphereGeometry(0.125, low ? 6 : 8, low ? 4 : 6), 0.72, (c, s) => {
    c.setHex([0xe8b48f, 0xc98f68, 0xf2c9a8, 0x8f5d3c, 0xdba87f][Math.floor(Math.random() * 5)]);
    c.multiplyScalar((0.2 + 0.13 * Math.random()) * (1 - s.r / (ROWS * 1.6)));
  });
  // 客席のフラッシュ（スマホやカメラ）
  const flashN = low ? 90 : 220;
  const fpos = new Float32Array(flashN * 3), fph = new Float32Array(flashN);
  for (let i = 0; i < flashN; i++) {
    const s = seats[Math.floor(Math.random() * seats.length)];
    const a = [0, Math.PI, Math.PI / 2, -Math.PI / 2][s.side];
    fpos[i * 3] = s.x * Math.cos(a) - s.d * Math.sin(a); fpos[i * 3 + 1] = s.y + 0.85; fpos[i * 3 + 2] = -s.x * Math.sin(a) - s.d * Math.cos(a);
    fph[i] = Math.random() * 100;
  }
  const fgeo = new THREE.BufferGeometry();
  fgeo.setAttribute('position', new THREE.BufferAttribute(fpos, 3));
  fgeo.setAttribute('aPhase', new THREE.BufferAttribute(fph, 1));
  const flashU = { uTime: { value: 0 }, uCheer: { value: 0 }, uScale: { value: 600 } };
  const flashes = new THREE.Points(fgeo, new THREE.ShaderMaterial({
    uniforms: flashU, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    vertexShader: `attribute float aPhase; uniform float uTime, uCheer, uScale; varying float vA;
      void main() {
        float sp = 0.22 + fract(aPhase * 0.37) * 0.5 + uCheer * 1.4;
        float s = fract(uTime * sp + aPhase);
        vA = smoothstep(0.0, 0.02, s) * (1.0 - smoothstep(0.02, 0.1, s));
        vA += 0.22 * step(0.72, fract(aPhase * 7.13));         // 点けっぱなしのライト
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = (0.18 + vA * 0.5) * uScale / -mv.z; gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `varying float vA; void main() { float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d); gl_FragColor = vec4(vec3(1.0, 0.96, 0.88) * (0.5 + vA * 3.0), a * a * min(1.0, vA + 0.25)); }`,
  }));
  flashes.frustumCulled = false; root.add(flashes);

  // ---------------------------------------------------------------- 大型ビジョン（奥の壁）
  const screen = { you: 0, cpu: 0, label: 'FIRST TO 5', sub: 'SUPER VIRTUAL TABLE TENNIS', serve: 0 };
  const screenTex = canvasTex(1024, 384, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, 0, h); grd.addColorStop(0, '#081226'); grd.addColorStop(1, '#03060f');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(34,227,255,0.06)'; for (let y = 0; y < h; y += 4) g.fillRect(0, y, w, 1);
    const lg = g.createLinearGradient(0, 0, w, 0); lg.addColorStop(0, C.cyan); lg.addColorStop(1, C.lime);
    g.fillStyle = lg; g.fillRect(0, 0, w, 8);
    g.textBaseline = 'middle'; g.textAlign = 'center';
    g.fillStyle = '#9fb0d0'; g.font = `44px ${FONT}`; g.fillText(screen.sub, w / 2, 52);
    g.font = `250px ${FONT}`;
    g.fillStyle = C.cyan; g.fillText(String(screen.you), w * 0.3, 214);
    g.fillStyle = '#ff6b7e'; g.fillText(String(screen.cpu), w * 0.7, 214);
    g.fillStyle = '#5b6a8c'; g.font = `120px ${FONT}`; g.fillText('-', w / 2, 204);
    g.font = `50px ${FONT}`;
    g.fillStyle = C.cyan; g.fillText('YOU', w * 0.3, 344);
    g.fillStyle = '#ff6b7e'; g.fillText('CPU', w * 0.7, 344);
    g.fillStyle = C.gold; g.font = `40px ${FONT}`; g.fillText(screen.label, w / 2, 340);
    if (screen.serve) { g.fillStyle = C.gold; g.beginPath(); g.arc(w * (screen.serve > 0 ? 0.12 : 0.88), 214, 16, 0, 6.3); g.fill(); }
    drawLogo(g, 'full', w - 110, 52, 24, '#ffffff');
  });
  redraws.push(screenTex);
  const bigScreen = new THREE.Mesh(new THREE.PlaneGeometry(11, 4.1), new THREE.MeshBasicMaterial({ map: screenTex, color: new THREE.Color(ledBoost, ledBoost, ledBoost) }));
  bigScreen.position.set(0, 9.2, -(COURT.hz + 2.1 + ROWS * 0.95 + 0.2)); root.add(bigScreen);
  const screenFrame = new THREE.Mesh(new THREE.BoxGeometry(11.5, 4.6, 0.3), new THREE.MeshStandardMaterial({ color: 0x0a0c14, roughness: 0.5 }));
  screenFrame.position.copy(bigScreen.position); screenFrame.position.z -= 0.18; root.add(screenFrame);
  function drawFlip() {
    const c = flipTex.image, g = c.getContext('2d');
    g.fillStyle = '#04060c'; g.fillRect(0, 0, 256, 128);
    g.font = `110px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#ff6b7e'; g.fillText(String(screen.cpu), 66, 70);
    g.fillStyle = C.cyan; g.fillText(String(screen.you), 190, 70);
    g.fillStyle = '#39445f'; g.fillRect(126, 14, 4, 100);
    flipTex.needsUpdate = true;
  }
  drawFlip();

  // ---------------------------------------------------------------- 天井の照明（トラス＋ビーム）
  const trussMat = new THREE.MeshStandardMaterial({ color: 0x0c0f1a, roughness: 0.5, metalness: 0.6 });
  const TY = 10.5;
  for (const [w, d, x, z] of [[9, 0.25, 0, -6.5], [9, 0.25, 0, 6.5], [0.25, 13, -4.5, 0], [0.25, 13, 4.5, 0]]) {
    const t = new THREE.Mesh(new THREE.BoxGeometry(w, 0.25, d), trussMat); t.position.set(x, TY, z); root.add(t);
  }
  const haloTex = canvasTex(128, 128, (g, w, h) => {
    const r = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.18, 'rgba(255,250,235,0.75)'); r.addColorStop(0.5, 'rgba(180,210,255,0.16)'); r.addColorStop(1, 'rgba(180,210,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, w, h);
  });
  const beamMat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(0xbfd6ff) }, uK: { value: low ? 0.05 : 0.075 } },
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    // y は必ず 0〜1 に丸める: 円すいのふちでは補間した vUv.y がわずかに負になり（MSAA だと大きくはみ出す）、
    // pow(負の値) が NaN になる GPU では、床に黒い点が出る（2026-12 実機レビューの「割れ線」の原因とみている。実機の GPU では未確認）。
    // 0〜1 の範囲では、丸める前と同じ値になる。
    fragmentShader: 'uniform vec3 uColor; uniform float uK; varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ float y = clamp(vUv.y, 0.0, 1.0); float edge = pow(abs(dot(normalize(vN), normalize(vV))), 1.6); float a = edge * smoothstep(0.0, 0.2, y) * pow(y, 1.5) * uK; gl_FragColor = vec4(uColor * a, a); }',
  });
  const lamps = [];
  const lampSpots = [[-4.5, -5], [-4.5, 0], [-4.5, 5], [4.5, -5], [4.5, 0], [4.5, 5], [-2, -6.5], [2, -6.5], [-2, 6.5], [2, 6.5]];
  for (const [x, z] of lampSpots) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, blending: THREE.AdditiveBlending, depthWrite: false, color: new THREE.Color(2.2, 2.2, 2.4), fog: false }));
    s.position.set(x, TY - 0.3, z); s.scale.setScalar(2.6); root.add(s); lamps.push(s);
    const from = new THREE.Vector3(x, TY - 0.3, z), to = new THREE.Vector3(x * 0.12, 0, z * 0.2);
    const len = from.distanceTo(to);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(2.3, len, 24, 1, true), beamMat);
    cone.position.copy(from).lerp(to, 0.5);
    cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), from.clone().sub(to).normalize());
    root.add(cone);
  }
  // 四隅の投光器（客席の上）
  for (const [x, z] of [[-17, -19], [17, -19], [-17, 19], [17, 19]]) {
    for (let i = 0; i < 6; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, blending: THREE.AdditiveBlending, depthWrite: false, color: new THREE.Color(1.8, 1.9, 2.3), fog: false }));
      s.position.set(x + (i % 3 - 1) * 1.3 * Math.sign(-x) * 0.6, 13.5 + Math.floor(i / 3) * 1.1, z + (i % 3 - 1) * 1.3 * Math.sign(z) * 0.2); s.scale.setScalar(3.2); root.add(s); lamps.push(s);
    }
  }
  // 空気中のちり
  const dustN = low ? 120 : 420;
  const dpos = new Float32Array(dustN * 3);
  for (let i = 0; i < dustN; i++) { dpos[i * 3] = (Math.random() - 0.5) * 12; dpos[i * 3 + 1] = Math.random() * 7; dpos[i * 3 + 2] = (Math.random() - 0.5) * 16; }
  const dgeo = new THREE.BufferGeometry(); dgeo.setAttribute('position', new THREE.BufferAttribute(dpos, 3));
  const dust = new THREE.Points(dgeo, new THREE.PointsMaterial({ map: haloTex, size: 0.05, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, color: 0xbfd6ff }));
  root.add(dust);

  // ---------------------------------------------------------------- API
  let time = 0, cheer = 0, cheerTarget = 0;
  Object.assign(api, {
    COURT, key,
    setScore(you, cpu, label, serve = 0) {
      if (screen.you === you && screen.cpu === cpu && screen.label === label && screen.serve === serve) return;
      screen.you = you; screen.cpu = cpu; screen.label = label; screen.serve = serve;
      screenTex.userData.redraw(); drawFlip();
    },
    /** フォントが読めたあとに文字を描き直す */
    refreshText() { for (const t of redraws) t.userData.redraw(); drawFlip(); },
    cheer(v) { cheerTarget = Math.max(cheerTarget, v); },
    shakeNet(x, amp) { netShake.amp = Math.min(0.05, amp); netShake.x = x; netShake.t = 0; },
    setSize(h, fovDeg) { flashU.uScale.value = h / (2 * Math.tan((fovDeg * Math.PI) / 360)); },
    update(dt) {
      time += dt;
      cheer += (cheerTarget - cheer) * (1 - Math.exp(-(cheerTarget > cheer ? 9 : 1.4) * dt));
      cheerTarget = Math.max(0, cheerTarget - dt * 0.55);
      crowdU.uTime.value = time; crowdU.uCheer.value = cheer;
      flashU.uTime.value = time; flashU.uCheer.value = cheer;
      dust.rotation.y = time * 0.01;
      for (let i = 0; i < lamps.length; i++) lamps[i].material.rotation = time * 0.05 + i;
      glowMat.color.setRGB(0.13 * 2.2, 0.89 * 2.2, 1.0 * 2.2).multiplyScalar(0.85 + 0.15 * Math.sin(time * 2.2) + cheer * 0.6);
      if (netShake.amp > 0.0004) {
        netShake.t += dt;
        const p = netGeo.attributes.position.array;
        for (let i = 0; i < p.length; i += 3) {
          const hx = netBase[i], top = (netBase[i + 1] + (TABLE.NET_H - 0.012) / 2) / (TABLE.NET_H - 0.012);
          const d = Math.exp(-Math.pow((hx - netShake.x) * 3.2, 2));
          p[i + 2] = Math.sin(netShake.t * 38) * netShake.amp * d * (0.4 + 0.6 * top) * Math.exp(-netShake.t * 5);
        }
        netGeo.attributes.position.needsUpdate = true;
        if (netShake.t > 1.2) netShake.amp = 0;
      }
    },
  });
  return api;
}
