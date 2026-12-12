// brand.js — ORPHE らしさ（ロゴ・ループのマーク・シューズ CG）をこのゲームに置くための部品。
//
// 素材は共通部品から取る（このフォルダには画像を足さない）:
//   ../assets/js/orphe-brand.js        … グローバル ORPHE_BRAND（ロゴの SVG・テクスチャ、シューズの形）
//   ../assets/models/orphe-shoe-data.js … シューズの 3D 形状
// どれも「無くても遊べる」。共通部品が読めなかったときは何も足さず、null を返す。
//
// ここにあるもの:
//   mountLogos()        … data-orphe-logo="full|mark|word" の要素にロゴの SVG を入れる（タイトル・カウントダウン・リザルト）
//   stickerTexture()    … ボードやジャージに貼るロゴのテクスチャ
//   createBuoy()        … ラインナップに浮かぶ大会のマーカーブイ（ロゴ入り）
//   createShoeStage()   … タイトルの「浜辺に脱いだシューズ」。足の傾き・足踏みどおりに動く
import * as THREE from 'three';

const B = (typeof window !== 'undefined' && window.ORPHE_BRAND) || null;
export const hasBrand = !!B;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// ---------------------------------------------------------------- DOM のロゴ
/** data-orphe-logo の付いた要素に、ロゴの SVG をそのまま入れる（色とアニメーションは CSS で決める）。 */
export function mountLogos(root = document) {
  if (!B) return;
  root.querySelectorAll('[data-orphe-logo]').forEach((n) => {
    n.innerHTML = B.logoSVG({ part: n.dataset.orpheLogo || 'full', color: '#fff' });
    n.classList.add('has-logo');
    if (!n.hasAttribute('aria-hidden') && !n.hasAttribute('aria-label')) { n.setAttribute('role', 'img'); n.setAttribute('aria-label', 'ORPHE'); }
  });
}

// ---------------------------------------------------------------- ステッカー（ボード・ジャージ）
function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
  g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r);
  g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y);
  g.closePath();
}

/**
 * ロゴ 1 つのテクスチャ。bg を渡すと角の丸い下地（ステッカーの台紙）を敷く。下地の外は透明。
 * part: 'full' | 'mark' | 'word'
 */
export function stickerTexture({ part = 'full', color = '#ffffff', bg = null, width = 512, height = 128, padding = 0.14, radius = 0.5 } = {}) {
  if (!B) return null;
  const c = document.createElement('canvas'); c.width = width; c.height = height;
  const g = c.getContext('2d');
  if (bg) { g.fillStyle = bg; roundRect(g, 0, 0, width, height, Math.min(width, height) * radius * 0.5); g.fill(); }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  B.logoCanvas({ part, color, width, height, padding }).then((src) => { g.drawImage(src, 0, 0); tex.needsUpdate = true; });
  return tex;
}

// ---------------------------------------------------------------- 大会のマーカーブイ
/**
 * テイクオフゾーンの目印のブイ（黒い胴にロゴを白で）。サーフィンの大会で海に浮かべるスポンサー入りのマーカーにならう。
 * 戻り値: { group, update(t) }。位置（x, y, z）は main.js が水面の高さに合わせて決める。
 */
export function createBuoy() {
  if (!B) return null;
  const R = 0.4, H = 1.18;
  const group = new THREE.Group();
  const sway = new THREE.Group();          // 揺れはこの中で（水面の位置は group）
  group.add(sway);

  // 胴の柄: 1 周ぶん（2πR × H）。正面と裏にマーク、その下に ORPHE の文字
  const TW = 1024, TH = 512;
  const c = document.createElement('canvas'); c.width = TW; c.height = TH;
  const g = c.getContext('2d');
  g.fillStyle = '#0a0d14'; g.fillRect(0, 0, TW, TH);
  g.fillStyle = 'rgba(255,255,255,0.9)'; g.fillRect(0, 36, TW, 7); g.fillRect(0, TH - 43, TW, 7);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; tex.wrapS = THREE.RepeatWrapping;
  const pxU = TW / (2 * Math.PI * R), pxV = TH / H;       // 1 m あたりの画素数（横・縦）
  const markW = 0.52, markH = markW * 192 / 352, wordW = 0.52, wordH = wordW * 192 / 684;
  Promise.all([
    B.logoCanvas({ part: 'mark', color: '#ffffff', width: 512, padding: 0 }),
    B.logoCanvas({ part: 'word', color: '#ffffff', width: 512, padding: 0 }),
  ]).then(([mark, word]) => {
    for (const u of [0.25, 0.75]) {
      const cx = u * TW;
      g.drawImage(mark, cx - markW * pxU / 2, TH * 0.22, markW * pxU, markH * pxV);
      g.drawImage(word, cx - wordW * pxU / 2, TH * 0.22 + (markH + 0.085) * pxV, wordW * pxU, wordH * pxV);
    }
    tex.needsUpdate = true;
  });

  const dark = new THREE.MeshStandardMaterial({ color: 0x0a0d14, roughness: 0.5, metalness: 0.05 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(R, R, H, 28, 1, true), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.48, metalness: 0.05 }));
  body.position.y = H / 2 - 0.18;                          // 少し沈めて浮かべる
  // ふくらませたブイの丸い天面（半球をつぶした形）
  const cap = new THREE.Mesh(new THREE.SphereGeometry(R, 28, 8, 0, Math.PI * 2, 0, Math.PI / 2), dark);
  cap.scale.y = 0.42;
  cap.position.y = body.position.y + H / 2;
  const collar = new THREE.Mesh(new THREE.TorusGeometry(R + 0.03, 0.085, 10, 28), new THREE.MeshStandardMaterial({ color: 0xf4f2ea, roughness: 0.6 }));
  collar.rotation.x = Math.PI / 2; collar.position.y = 0.04;
  // てっぺんの灯り（ボードのレールや足首のバンドと同じ「バーチャル」の色。ブルームでにじむ）
  const lampMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.25, 1.6, 2.0), fog: false });
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), lampMat);
  lamp.position.y = cap.position.y + R * 0.42 + 0.05;
  sway.add(body, cap, collar, lamp);

  return {
    group,
    /** t: ゲームの時刻。ゆっくり揺れ、灯りが点滅する。 */
    update(t) {
      sway.rotation.z = Math.sin(t * 1.15) * 0.07;
      sway.rotation.x = Math.sin(t * 0.83 + 1.3) * 0.055;
      sway.position.y = Math.sin(t * 1.4 + 0.6) * 0.045;
      const k = 0.55 + 0.45 * Math.max(0, Math.sin(t * 2.6));
      lampMat.color.setRGB(0.25 * k, 1.6 * k, 2.0 * k);
    },
    /** ロゴの正面（u = 0.25 の向き）を (dx, dz) に向ける。 */
    face(dx, dz) { group.rotation.y = Math.atan2(-dz, dx); },
  };
}

// ---------------------------------------------------------------- タイトルの「浜辺に脱いだシューズ」
/**
 * 小さな別キャンバスに、夕日の砂浜に置いた ORPHE のシューズ 1 足を描く（ゆっくり回る）。
 * 波の上のサーファーは裸足。そのかわり、現実の足（CORE を付けたシューズ）の動きをここに映す:
 *   update(dt, pitchL, pitchR) … 足のピッチ [rad]（+ = かかとが上がる）。その足のシューズが同じだけ傾く
 *   kick(foot)                  … 足踏み（0 = 左, 1 = 右）。そのシューズが小さく跳ねる
 * メインの描画（波・ポストプロセス）とは別の WebGL コンテキストなので、ゲーム側の描画には影響しない。
 */
export function createShoeStage({ canvas, low = false } = {}) {
  if (!B || !window.ORPHE_SHOE_DATA || !canvas) return null;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  } catch (e) { return null; }
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(25, 1.8, 0.1, 30);
  camera.position.set(0, 0.8, 2.85);
  camera.lookAt(-0.08, 0.16, 0);

  // 光はゲームの世界と同じ組み合わせ（低い夕日・紫がかった空・青い補助光）
  const sun = new THREE.DirectionalLight(new THREE.Color(1.0, 0.58, 0.28), 3.3);
  sun.position.set(2.6, 1.35, -1.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(low ? 512 : 1024, low ? 512 : 1024);
  Object.assign(sun.shadow.camera, { left: -1.7, right: 1.7, top: 1.7, bottom: -1.7, near: 0.5, far: 8 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.012; sun.shadow.radius = 3;
  scene.add(sun);
  scene.add(new THREE.HemisphereLight(new THREE.Color(0.5, 0.42, 0.75), new THREE.Color(0.34, 0.2, 0.16), 1.35));
  const fill = new THREE.DirectionalLight(new THREE.Color(0.45, 0.55, 0.95), 0.85);
  fill.position.set(-1.4, 1.5, 2.4);
  scene.add(fill);

  // 砂: ふちが透けて消える円。細かい粒と、足あとのようなくぼみを少し
  const sc = document.createElement('canvas'); sc.width = sc.height = 256;
  const sg = sc.getContext('2d');
  const gr = sg.createRadialGradient(128, 128, 20, 128, 128, 128);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.92)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  sg.fillStyle = gr; sg.fillRect(0, 0, 256, 256);
  sg.globalCompositeOperation = 'source-atop';
  let seed = 11; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 900; i++) { sg.fillStyle = rnd() < 0.5 ? 'rgba(90,60,50,0.10)' : 'rgba(255,240,220,0.10)'; sg.fillRect(rnd() * 256, rnd() * 256, 1.5, 1.5); }
  const sandTex = new THREE.CanvasTexture(sc); sandTex.colorSpace = THREE.SRGBColorSpace;
  const sand = new THREE.Mesh(
    new THREE.CircleGeometry(1.75, 48).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0xc7a085, map: sandTex, transparent: true, roughness: 1, depthWrite: false }),
  );
  sand.receiveShadow = true;
  scene.add(sand);

  // シューズ 1 足。つま先 +Z・上 +Y なので、履く人の左は +X
  const pair = new THREE.Group();
  scene.add(pair);
  const feet = [];
  const ringGeo = new THREE.RingGeometry(0.86, 1, 40).rotateX(-Math.PI / 2);
  for (const [side, x, z, yaw] of [['L', 0.235, 0.05, 0.16], ['R', -0.235, -0.05, -0.2]]) {
    const holder = new THREE.Group();                    // 置き場所と向き
    holder.position.set(x, 0, z); holder.rotation.y = yaw;
    const mesh = B.shoeMesh(THREE, { side, color: 0xf3f2ee });
    mesh.material.roughness = 0.62;
    holder.add(mesh);
    const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 1.5, 1.9), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    ring.position.set(x, 0.012, z);
    pair.add(holder, ring);
    feet.push({ mesh, ring, y: 0, vy: 0, ringT: 1, pitch: 0 });
  }

  let w = 0, h = 0, skip = false, spin = -0.55;
  function fit() {
    const cw = canvas.clientWidth, ch = canvas.clientHeight;
    if (!cw || !ch) return false;
    if (cw !== w || ch !== h) {
      w = cw; h = ch;
      renderer.setPixelRatio(low ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h, false);
      camera.aspect = w / h; camera.updateProjectionMatrix();
    }
    return true;
  }

  return {
    /** 足踏み: そのシューズが小さく跳ねる。 */
    kick(foot) { const f = feet[foot === 1 ? 1 : 0]; if (f.y < 0.02) f.vy = 1.7; },
    /**
     * dt: 実時間 [秒]。pitchL / pitchR: 足のピッチ [rad]（+ = かかとが上がる）。
     * 1 回おきにだけ描く（タイトルの波の描画を重くしないため）。
     */
    update(dt, pitchL = 0, pitchR = 0) {
      dt = Math.min(dt, 0.1);
      spin += dt * 0.3;
      pair.rotation.y = spin;
      const target = [pitchL, pitchR];
      for (let i = 0; i < 2; i++) {
        const f = feet[i];
        // 跳ねる
        if (f.vy !== 0 || f.y > 0) {
          f.vy -= 15 * dt; f.y += f.vy * dt;
          if (f.y <= 0) { f.y = 0; f.vy = 0; f.ringT = 0; }
        }
        // 傾く: かかとが上がるときはつま先を、つま先が上がるときはかかとを地面に残す
        f.pitch += (clamp(target[i], -0.5, 0.6) - f.pitch) * (1 - Math.exp(-14 * dt));
        const a = f.pitch, pz = a >= 0 ? 0.3 : -0.4;
        f.mesh.rotation.x = a;
        f.mesh.position.set(0, pz * Math.sin(a) + f.y, pz * (1 - Math.cos(a)));
        // 着地の輪
        if (f.ringT < 1) {
          f.ringT = Math.min(1, f.ringT + dt / 0.55);
          const s = 0.22 + 0.5 * f.ringT;
          f.ring.scale.set(s, 1, s);
          f.ring.material.opacity = 0.75 * (1 - f.ringT) ** 2;
        } else f.ring.material.opacity = 0;
      }
      skip = !skip;
      if (skip || !fit()) return;
      renderer.render(scene, camera);
    },
    dispose() { renderer.dispose(); },
  };
}
