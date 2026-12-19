// assets/js/orphe-brand.js — SUPER VIRTUAL シリーズで ORPHE のロゴ・シューズ・モチーフを使うための共通部品
//
// 読み込み方（index.html、ゲームのスクリプトより前）:
//   <script src="../assets/js/orphe-brand.js"></script>
//   <script src="../assets/models/orphe-shoe-data.js"></script>   ← シューズの 3D を使うときだけ（約 500 KB）
//
// グローバル ORPHE_BRAND:
//   colors                         ブランドの基本色（黒・白・グレー）。差し色は各ゲームの世界の色を使う
//   logoSVG({color, part})         ロゴの SVG 文字列。part: 'full'（マーク＋ORPHE）| 'mark'（ループのマークだけ）| 'word'（ORPHE の文字だけ）
//   logoDataURL(opts)              同じものを data: URL で（<img src> や CSS の background に）
//   logoElement(opts)              <img> 要素を返す（alt="ORPHE"）
//   logoCanvas(opts) -> Promise<HTMLCanvasElement>
//                                  ロゴを描いたキャンバス（看板・旗・床のペイントなどのテクスチャ用）
//                                  opts: { part, color, bg, width, height, padding }
//   logoTexture(THREE, opts)       THREE.CanvasTexture をすぐ返す（描けた時点で needsUpdate される）
//   markPath2D()                   ループのマークを Path2D の配列で（キャンバスに直接描くとき。座標は 0..352 × 0..192）
//   shoeGeometry(THREE, side)      ORPHE のシューズの BufferGeometry（side: 'L' | 'R'）。orphe-shoe-data.js が必要
//                                  Y 上向き・つま先 +Z・長さ 1.0・靴底 y=0。scale で好きな大きさに
//   shoeMesh(THREE, {side, color, material}) -> THREE.Mesh（既定の材質は両面描画）
//   drawLogo(ctx, {part, color, x, y, height}) キャンバスにロゴをその場で描く（同期）
//
// デザインの約束（ORPHE らしさ）は assets/SUPER-VIRTUAL-BRAND.md を参照。
(function (root) {
  'use strict';

  // ORPHE のロゴ（assets/images/orphe.svg と同じ形）。viewBox 0 0 1116 192
  // マーク（2 つのループ）は x 0..352、文字 ORPHE は x 432..1116
  const MARK = [
    'M174.7,162H97c-36.22,0-66.44-28.76-67-65A66.07,66.07,0,0,1,96,30h38.35a1,1,0,0,0,.83-1.56L116.59.88A2,2,0,0,0,114.94,0H97.21C44.27,0,.39,42.34,0,95.27A96,96,0,0,0,96,192h98.12a1,1,0,0,0,.83-1.56l-18.59-27.56A2,2,0,0,0,174.7,162Z',
    'M254.79,0H157.88a1,1,0,0,0-.83,1.56l18.59,27.56a2,2,0,0,0,1.66.88H255c36.22,0,66.44,28.76,67,65a66.07,66.07,0,0,1-66,67H217.65a1,1,0,0,0-.83,1.56l18.59,27.56a2,2,0,0,0,1.65.88H256a96,96,0,0,0,96-96.73C351.61,42.34,307.73,0,254.79,0Z',
  ];
  const WORD = [
    'M496,32a64,64,0,1,0,64,64A64,64,0,0,0,496,32Zm0,106.67A42.67,42.67,0,1,1,538.67,96,42.72,42.72,0,0,1,496,138.67Z',
    'M681.08,113.91a1,1,0,0,1,.43-1.47A40,40,0,0,0,705,75.36C704.65,53.4,686.24,36,664.28,36H606a1,1,0,0,0-1,1V155a1,1,0,0,0,1,1h18a1,1,0,0,0,1-1V57a1,1,0,0,1,1-1h38.52c10.84,0,20.08,8.43,20.47,19.27A20,20,0,0,1,665,96H646.88a1,1,0,0,0-.83,1.56l38.83,57.56a2,2,0,0,0,1.65.88h21.06a1,1,0,0,0,.83-1.56Z',
    'M809.21,36H751a1,1,0,0,0-1,1V155a1,1,0,0,0,1,1h18a1,1,0,0,0,1-1V57a1,1,0,0,1,1-1h38.52c10.84,0,20.08,8.43,20.47,19.27A20,20,0,0,1,810,96H786.88a1,1,0,0,0-.83,1.56l11.85,17.56a2,2,0,0,0,1.65.88H810a40,40,0,0,0,40-39.22C850.42,54.36,831.64,36,809.21,36Z',
    'M1052,56h63a1,1,0,0,0,1-1V37a1,1,0,0,0-1-1h-83a1,1,0,0,0-1,1V155a1,1,0,0,0,1,1h83a1,1,0,0,0,1-1V137a1,1,0,0,0-1-1h-63a1,1,0,0,1-1-1V107a1,1,0,0,1,1-1h52.12a1,1,0,0,0,.83-1.56L1093.1,86.88a2,2,0,0,0-1.65-.88H1052a1,1,0,0,1-1-1V57A1,1,0,0,1,1052,56Z',
    'M886,36h18a1,1,0,0,1,1,1V155a1,1,0,0,1-1,1H886a1,1,0,0,1-1-1V37A1,1,0,0,1,886,36Z',
    'M984,36H966a1,1,0,0,0-1,1V85a1,1,0,0,1-1,1H916.88a1,1,0,0,0-.83,1.56l11.85,17.56a2,2,0,0,0,1.65.88H964a1,1,0,0,1,1,1v48a1,1,0,0,0,1,1h18a1,1,0,0,0,1-1V37A1,1,0,0,0,984,36Z',
  ];
  const BOX = { full: [0, 1116], mark: [0, 352], word: [432, 1116] };

  const colors = {
    black: '#0a0a0a',
    white: '#ffffff',
    gray: '#8a8f98',
    line: 'rgba(255,255,255,0.18)',
  };

  function paths(part) {
    return part === 'mark' ? MARK : part === 'word' ? WORD : MARK.concat(WORD);
  }

  function logoSVG(opts = {}) {
    const part = opts.part || 'full';
    const color = opts.color || colors.white;
    const [x0, x1] = BOX[part] || BOX.full;
    const d = paths(part).map((p) => `<path d="${p}"/>`).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x0} 0 ${x1 - x0} 192" fill="${color}">${d}</svg>`;
  }

  function logoDataURL(opts) {
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(logoSVG(opts));
  }

  function logoElement(opts = {}) {
    const img = document.createElement('img');
    img.src = logoDataURL(opts);
    img.alt = 'ORPHE';
    img.decoding = 'async';
    return img;
  }

  function markPath2D() {
    return MARK.map((p) => new Path2D(p));
  }

  function drawLogo(ctx, opts = {}) {
    const part = opts.part || 'full';
    const [x0] = BOX[part] || BOX.full;
    const s = (opts.height || 48) / 192;
    ctx.save();
    ctx.translate((opts.x || 0) - x0 * s, opts.y || 0);
    ctx.scale(s, s);
    ctx.fillStyle = opts.color || colors.white;
    for (const p of paths(part)) ctx.fill(new Path2D(p));
    ctx.restore();
    return ((BOX[part] || BOX.full)[1] - x0) * s; // 描いた幅
  }

  function logoCanvas(opts = {}) {
    const part = opts.part || 'full';
    const [x0, x1] = BOX[part] || BOX.full;
    const w = opts.width || 1024;
    const h = opts.height || Math.round(w * 192 / (x1 - x0));
    const pad = opts.padding == null ? 0.08 : opts.padding;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    if (opts.bg) { g.fillStyle = opts.bg; g.fillRect(0, 0, w, h); }
    // draw with Path2D directly: no image decode, works synchronously
    const s = Math.min((w * (1 - 2 * pad)) / (x1 - x0), (h * (1 - 2 * pad)) / 192);
    g.save();
    g.translate((w - (x1 - x0) * s) / 2 - x0 * s, (h - 192 * s) / 2);
    g.scale(s, s);
    g.fillStyle = opts.color || colors.white;
    for (const p of paths(part)) g.fill(new Path2D(p));
    g.restore();
    return Promise.resolve(c);
  }

  function logoTexture(THREE, opts = {}) {
    const part = opts.part || 'full';
    const [x0, x1] = BOX[part] || BOX.full;
    const w = opts.width || 1024;
    const h = opts.height || Math.round(w * 192 / (x1 - x0));
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const tex = new THREE.CanvasTexture(c);
    if ('colorSpace' in tex && THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    logoCanvas(Object.assign({}, opts, { width: w, height: h })).then((src) => {
      c.getContext('2d').drawImage(src, 0, 0);
      tex.needsUpdate = true;
    });
    return tex;
  }

  function b64(str) {
    const bin = atob(str);
    const u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return u8.buffer;
  }

  const geoCache = {};
  function shoeGeometry(THREE, side = 'R') {
    const data = root.ORPHE_SHOE_DATA;
    if (!data || !data[side]) throw new Error('ORPHE_BRAND.shoeGeometry: assets/models/orphe-shoe-data.js を読み込んでください');
    if (geoCache[side]) return geoCache[side];
    const d = data[side];
    const q = new Int16Array(b64(d.pos));
    const pos = new Float32Array(q.length);
    for (let i = 0; i < q.length; i++) pos[i] = q[i] * data.scale;
    const idx = d.indexType === 'u16' ? new Uint16Array(b64(d.idx)) : new Uint32Array(b64(d.idx));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeVertexNormals();
    g.computeBoundingBox();
    geoCache[side] = g;
    return g;
  }

  function shoeMesh(THREE, opts = {}) {
      // STL の面の向きが一部そろっていないので、既定は両面描画（靴底が抜けて見えないように）
    const mat = opts.material || new THREE.MeshStandardMaterial({
      color: opts.color || 0xf2f2f2, roughness: 0.55, metalness: 0.05, side: THREE.DoubleSide,
    });
    const m = new THREE.Mesh(shoeGeometry(THREE, opts.side || 'R'), mat);
    m.name = 'orphe-shoe-' + (opts.side || 'R');
    m.castShadow = true; m.receiveShadow = true;
    return m;
  }

  root.ORPHE_BRAND = { colors, drawLogo, logoSVG, logoDataURL, logoElement, logoCanvas, logoTexture, markPath2D, shoeGeometry, shoeMesh };
})(typeof window !== 'undefined' ? window : globalThis);
