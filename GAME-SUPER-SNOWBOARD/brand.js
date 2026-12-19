// brand.js — ORPHE のロゴ・ループのマーク・シューズ CG を、このゲームの中で使うための小さな部品。
//
// 素材そのものは共通部品（../assets/js/orphe-brand.js = window.ORPHE_BRAND、../assets/models/orphe-shoe-data.js）にあり、
// ここは「雪山の中のどの面に、どう置くか」だけを受け持つ。置き方の約束は ../assets/SUPER-VIRTUAL-BRAND.md。
//   drawLogo(ctx, …)        看板・旗・板の柄などのキャンバスに、ロゴを同期で描く（テクスチャを作る側で使う）
//   mountDomLogos()         タイトル上・リザルト下・読み込み中・カウントダウンの DOM にロゴ／ループのマークを入れる
//   createShoeWidget()      「あなたの足」— 実際の足の傾きどおりに動く小さなシューズ（接続パネルと HUD）
// 共通部品が読み込めなかったときは、どれも何もしない（ゲームはそのまま遊べる）。
import * as THREE from 'three';

const B = window.ORPHE_BRAND || null;
export const hasBrand = !!B;
export const hasShoe = !!(B && window.ORPHE_SHOE_DATA);

// ---------------------------------------------------------------- ロゴをキャンバスに描く
const pathCache = {};
/** ロゴの形（Path2D）と寸法。part: 'full'（マーク＋文字）| 'mark'（ループのマーク）| 'word'（文字）。 */
function logoPaths(part = 'full') {
  if (!B) return null;
  if (pathCache[part]) return pathCache[part];
  const svg = B.logoSVG({ part });
  const vb = /viewBox="([-\d.]+) ([-\d.]+) ([-\d.]+) ([-\d.]+)"/.exec(svg);
  const ds = [...svg.matchAll(/\sd="([^"]+)"/g)].map((m) => m[1]);
  if (!vb || !ds.length) return null;
  return (pathCache[part] = { x0: Number(vb[1]), w: Number(vb[3]), h: Number(vb[4]), ds, paths: ds.map((d) => new Path2D(d)) });
}
/** 幅 ÷ 高さ。full ≈ 5.81、mark ≈ 1.83、word ≈ 3.56。 */
export function logoAspect(part = 'full') { const p = logoPaths(part); return p ? p.w / p.h : 5.8; }

/**
 * ctx に、中心 (cx, cy)・高さ h でロゴを描く。rot はラジアン（縦の旗などに）。描いた幅を返す。
 * 共通部品がないときは、同じ場所に文字で ORPHE と書く。
 */
export function drawLogo(ctx, { part = 'full', color = '#ffffff', cx = 0, cy = 0, h = 64, rot = 0, alpha = 1 } = {}) {
  const p = logoPaths(part);
  ctx.save();
  ctx.translate(cx, cy);
  if (rot) ctx.rotate(rot);
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = color;
  let w;
  if (p) {
    const s = h / p.h;
    w = p.w * s;
    ctx.translate(-w / 2, -h / 2);
    ctx.scale(s, s);
    ctx.translate(-p.x0, 0);
    for (const path of p.paths) ctx.fill(path);
  } else {
    ctx.font = `${Math.round(h * 1.25)}px "Bebas Neue", "Arial Narrow", Impact, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const text = part === 'mark' ? '' : 'ORPHE';
    w = ctx.measureText(text).width;
    ctx.fillText(text, 0, h * 0.06);
  }
  ctx.restore();
  return w;
}

// ---------------------------------------------------------------- DOM（タイトル・リザルト・読み込み中・カウントダウン）
/** data-orphe-logo="full|mark|word" の <img> にロゴを入れ、カウントダウンの輪（ループのマーク）の形を作る。 */
export function mountDomLogos() {
  if (!B) return;
  for (const img of document.querySelectorAll('img[data-orphe-logo]')) {
    img.src = B.logoDataURL({ part: img.dataset.orpheLogo || 'full', color: img.dataset.color || '#ffffff' });
    if (!img.alt) img.alt = 'ORPHE';
    img.hidden = false;
  }
  // カウントダウンの数字を囲む 2 つの輪。GO で左右に分かれるので、輪を 1 つずつ別の <path> にする
  const loop = document.getElementById('count-loop');
  const mark = logoPaths('mark');
  if (loop && mark) {
    loop.setAttribute('viewBox', `-6 -6 ${mark.w + 12} ${mark.h + 12}`);
    loop.innerHTML = mark.ds.map((d, i) => `<path class="loop-${i ? 'b' : 'a'}" d="${d}"/>`).join('');
  }
}

// ---------------------------------------------------------------- 「あなたの足」: 実際の足の傾きどおりに動くシューズ
const DEG = Math.PI / 180;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/**
 * 小さなシューズ 2 足を、別の小さな WebGL キャンバスに描き、見えている 2D キャンバス（接続パネル／HUD）に写す。
 * 並べ方はスノーボードの足そのもの: つま先は板の横、前足が奥・後ろ足が手前（滑走中のカメラと同じ向きから見る）。
 * レギュラーはつま先が画面の右、グーフィーは左を向く（HEEL — TOE のメーターと同じ向き）。
 *
 *   widget.update(dt, { pitch: [L, R], roll: [L, R], yaw: [L, R], goofy, hop })   角度はラジアン。pitch + = かかとが上がる
 *   widget.attach(canvas2d)   写す先を足す（見えていないキャンバスには描かない）
 */
export function createShoeWidget({ lowQuality = false } = {}) {
  if (!hasShoe) return null;
  const W = 300, H = 200;
  const glCanvas = document.createElement('canvas');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: glCanvas, alpha: true, antialias: !lowQuality, powerPreference: 'low-power' });
  } catch (err) { return null; }
  renderer.setPixelRatio(1);
  renderer.setSize(W, H, false);
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.NoToneMapping;

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8fa6c8, 1.5));
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(-1.5, 3, 2);
  scene.add(key);
  const camera = new THREE.PerspectiveCamera(20, W / H, 0.1, 30);

  // 足もとの影（雪の上でも形が読めるように）
  const shadowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 2, 32, 32, 31);
    gr.addColorStop(0, 'rgba(4,14,36,0.55)'); gr.addColorStop(1, 'rgba(4,14,36,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  const STANCE = 0.5;                         // 2 足の間隔の半分（靴の長さ = 1）
  const CAM_R = 3.75, CAM_ELEV = 30 * DEG, CAM_SKEW = 0.32;
  const feet = [];
  for (let i = 0; i < 2; i++) {
    const side = i === 0 ? 'L' : 'R';
    const slot = new THREE.Group();           // 足の置き場所（つま先 +Z。左足は +X 側）
    slot.position.x = i === 0 ? STANCE : -STANCE;
    const tilt = new THREE.Group();           // 傾き（つま先／かかとを支点に回す）
    const mesh = B.shoeMesh(THREE, { side, material: new THREE.MeshStandardMaterial({ color: 0xf6f8fc, roughness: 0.6, metalness: 0.0 }) });
    mesh.castShadow = mesh.receiveShadow = false;
    tilt.add(mesh);
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 1.25).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
    shadow.position.y = 0.002;
    slot.add(shadow, tilt);
    scene.add(slot);
    feet.push({ slot, tilt, mesh, shadow, p: 0, r: 0, y: 0 });
  }

  const targets = [];
  const st = { acc: 1, goofyK: 0, hop: 0, dirty: true, lost: false };
  glCanvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); st.lost = true; });
  glCanvas.addEventListener('webglcontextrestored', () => { st.lost = false; st.dirty = true; });
  const visible = (c) => c.isConnected && c.offsetParent !== null && getComputedStyle(c).visibility !== 'hidden';

  function update(dt, { pitch = [0, 0], roll = [0, 0], yaw = [0, 0], goofy = false, hop = false } = {}) {
    const k = 1 - Math.exp(-dt * 16);
    for (let i = 0; i < 2; i++) {
      const f = feet[i];
      const p = clamp(pitch[i] || 0, -32 * DEG, 40 * DEG), r = clamp(roll[i] || 0, -25 * DEG, 25 * DEG), y = clamp(yaw[i] || 0, -70 * DEG, 70 * DEG);
      if (Math.abs(p - f.p) + Math.abs(r - f.r) + Math.abs(y - f.y) > 0.002) st.dirty = true;
      f.p += (p - f.p) * k; f.r += (r - f.r) * k; f.y += (y - f.y) * k;
    }
    if (hop) st.hop = 1;
    if (st.hop > 0) { st.hop = Math.max(0, st.hop - dt * 2.6); st.dirty = true; }
    const gk = goofy ? 1 : 0;
    if (Math.abs(gk - st.goofyK) > 0.001) { st.goofyK += (gk - st.goofyK) * (1 - Math.exp(-dt * 7)); st.dirty = true; }
    st.acc += dt;
    if (st.lost || st.acc < 1 / 30 || !st.dirty) return;
    const shown = targets.filter(visible);
    if (!shown.length) return;
    st.acc = 0; st.dirty = false;

    const lift = Math.sin(Math.PI * (1 - st.hop)) * (st.hop > 0 ? 0.3 : 0);     // ホップで 2 足とも少し浮く
    for (let i = 0; i < 2; i++) {
      const f = feet[i];
      // かかとが上がる（pitch +）ときはつま先のつけ根、つま先が上がるときはかかとを支点にする
      const zp = f.p >= 0 ? 0.26 : -0.36;
      f.tilt.rotation.set(f.p, 0, -f.r * (i === 0 ? 1 : -1), 'YXZ');
      f.tilt.position.set(0, zp * Math.sin(f.p) + lift, zp * (1 - Math.cos(f.p)));
      f.slot.rotation.y = f.y;
      f.shadow.material.opacity = 0.9 - lift * 1.6;
    }
    // カメラ: 進行方向の後ろ・少し上から。滑走中のカメラと同じ向きなので、レギュラーはつま先が画面の右、
    // グーフィーは左を向く。真後ろから少しかかと側にずらし、2 足が重ならないようにする。切り替えは回り込む
    const g = st.goofyK;
    const phi = Math.PI * (1 - g) + CAM_SKEW * (1 - 2 * g);        // レギュラー: π + skew → グーフィー: -skew
    const rc = CAM_R * Math.cos(CAM_ELEV);
    camera.position.set(Math.cos(phi) * rc, CAM_R * Math.sin(CAM_ELEV) + 0.2, Math.sin(phi) * rc);
    camera.lookAt(0, 0.2, 0);
    renderer.render(scene, camera);
    for (const c of shown) {
      const c2 = c.getContext('2d');
      c2.clearRect(0, 0, c.width, c.height);
      c2.drawImage(glCanvas, 0, 0, c.width, c.height);
    }
  }
  return {
    update,
    attach(canvas) { if (canvas && !targets.includes(canvas)) { canvas.width = W; canvas.height = H; targets.push(canvas); st.dirty = true; } },
    redraw() { st.dirty = true; st.acc = 1; },
  };
}
