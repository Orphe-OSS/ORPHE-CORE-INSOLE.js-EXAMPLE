// sim.js — SUPER VIRTUAL TABLE TENNIS のボールの物理・打球の計算・ルール・CPU の判断。
//   描画や音には触れない（node でもそのまま動く）。長さは m、時間は秒、回転は rad/s。
//   座標: 台の中心が原点（床は y = 0）。+z が自分側（カメラ側）、-z が CPU 側。+x は自分から見て右。
//   side は +1 = 自分（z > 0 のコート）、-1 = CPU。

export const TABLE = { L: 2.74, W: 1.525, H: 0.76, T: 0.03, NET_H: 0.1525, NET_X: 0.915 };
export const BALL_R = 0.026;                 // 見やすさのため実物（0.02）より少し大きい
const GRAV = 9.81;
const KD = 0.085;                            // 空気抵抗  a = -KD |v| v
const KM = 0.0028;                           // マグヌス力 a = KM (w × v)
const E_TABLE = 0.88, MU_TABLE = 0.22;       // 台の反発係数・摩擦係数
const E_FLOOR = 0.7, MU_FLOOR = 0.35;
export const SURF = TABLE.H + BALL_R;        // 台の上に乗ったボールの中心の高さ
export const NET_TOP = TABLE.H + TABLE.NET_H;

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** 正規分布っぽい乱数（-1..1 付近、標準偏差 ≒ 0.5） */
const gauss = (rng) => (rng() + rng() + rng() + rng() - 2) * 0.87;

export function createBall() {
  return { x: 0, y: 1, z: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, rest: false };
}
export function copyBall(src, dst = createBall()) {
  dst.x = src.x; dst.y = src.y; dst.z = src.z; dst.vx = src.vx; dst.vy = src.vy; dst.vz = src.vz;
  dst.wx = src.wx; dst.wy = src.wy; dst.wz = src.wz; dst.rest = src.rest;
  return dst;
}
export const ballSpeed = (b) => Math.hypot(b.vx, b.vy, b.vz);
/** 進行方向に対する上回転の量（+ = トップスピン / − = バックスピン）[rad/s] */
export function topSpinOf(b) {
  const h = Math.hypot(b.vx, b.vz);
  if (h < 0.05) return 0;
  // 上回転の軸 = ŷ × v̂h = (v̂z, 0, -v̂x)
  return (b.wx * b.vz - b.wz * b.vx) / h;
}

function bounce(b, surfY, e, mu) {
  const vn = -b.vy;
  b.y = surfY + (surfY - b.y) * e;
  // 接地点の速度（すべり）: v + w × (0, -R, 0)
  const ux = b.vx + BALL_R * b.wz, uz = b.vz - BALL_R * b.wx;
  const u = Math.hypot(ux, uz);
  if (u > 1e-6) {
    const j = Math.min(mu * (1 + e) * vn, 0.4 * u);      // すべり摩擦。転がりに達したらそこまで
    const dvx = (-j * ux) / u, dvz = (-j * uz) / u;
    b.vx += dvx; b.vz += dvz;
    b.wx += (-1.5 * dvz) / BALL_R; b.wz += (1.5 * dvx) / BALL_R;   // 中空球 I = 2/3 m R²
  }
  b.vy = vn * e;
  return vn;
}

/**
 * ボールを dt 進める。起きたこと（台・ネット・床）を ev に積む。
 *   {type:'table', side, x, z, vn} / {type:'net', kind:'cord'|'block', x, y, speed} / {type:'floor', x, z, vn}
 */
export function stepBall(b, dt, ev) {
  if (b.rest) return;
  const sp = Math.hypot(b.vx, b.vy, b.vz);
  const ax = -KD * sp * b.vx + KM * (b.wy * b.vz - b.wz * b.vy);
  const ay = -GRAV - KD * sp * b.vy + KM * (b.wz * b.vx - b.wx * b.vz);
  const az = -KD * sp * b.vz + KM * (b.wx * b.vy - b.wy * b.vx);
  const px = b.x, py = b.y, pz = b.z;
  b.vx += ax * dt; b.vy += ay * dt; b.vz += az * dt;
  b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
  const k = 1 - 0.1 * dt; b.wx *= k; b.wy *= k; b.wz *= k;

  // ネット（z = 0 の面）
  if (pz !== 0 && (pz > 0) !== (b.z > 0)) {
    const t = pz / (pz - b.z);
    const yc = py + (b.y - py) * t, xc = px + (b.x - px) * t;
    if (Math.abs(xc) < TABLE.NET_X && yc > TABLE.H - 0.02 && yc < NET_TOP + BALL_R * 0.8) {
      if (yc > NET_TOP - BALL_R * 0.3) {
        // ネットの上の縁をかすめて越える（ネットイン）
        b.vz *= 0.5; b.vx *= 0.7; b.vy = Math.abs(b.vy) * 0.25 + 0.75;
        b.y = Math.max(b.y, NET_TOP + BALL_R);
        b.wx *= 0.3; b.wy *= 0.3; b.wz *= 0.3;
        if (ev) ev.push({ type: 'net', kind: 'cord', x: xc, y: yc, speed: sp });
      } else {
        const s = Math.sign(pz);
        b.z = s * (BALL_R + 0.006); b.x = xc; b.y = yc;
        b.vz = -b.vz * 0.1; b.vx *= 0.3; b.vy *= 0.3;
        b.wx *= 0.2; b.wy *= 0.2; b.wz *= 0.2;
        if (ev) ev.push({ type: 'net', kind: 'block', x: xc, y: yc, speed: sp });
      }
    }
  }
  // 台
  if (b.vy < 0 && py >= SURF - 1e-6 && b.y < SURF && Math.abs(b.x) <= TABLE.W / 2 + 0.012 && Math.abs(b.z) <= TABLE.L / 2 + 0.012) {
    const vn = bounce(b, SURF, E_TABLE, MU_TABLE);
    if (b.vy < 0.3) { b.vy = 0; b.y = SURF + 1e-4; b.vx *= 0.9; b.vz *= 0.9; }   // 小さな弾みは転がりへ
    if (ev) ev.push({ type: 'table', side: b.z > 0 ? 1 : -1, x: b.x, z: b.z, vn });
  } else if (b.y < BALL_R && b.vy < 0) {
    const vn = bounce(b, BALL_R, E_FLOOR, MU_FLOOR);
    if (b.vy < 0.35) {
      b.vy = 0; b.y = BALL_R; b.vx *= 0.94; b.vz *= 0.94;
      if (Math.hypot(b.vx, b.vz) < 0.08) { b.rest = true; b.vx = b.vz = 0; }
    }
    if (ev && vn > 0.4) ev.push({ type: 'floor', x: b.x, z: b.z, vn });
    else if (ev) ev.push({ type: 'roll', x: b.x, z: b.z, vn });
  }
}

// ------------------------------------------------------------------------------------------
// 打球を解く（狙った落下点に落ちる初速を求める）

const tmp = createBall();
/** 台もネットも無いものとして飛ばし、高さ yStop まで落ちた点を返す（解を探すための軽い計算）。 */
function fly(p0, vx, vy, vz, wx, wy, wz, yStop) {
  const b = tmp;
  b.x = p0.x; b.y = p0.y; b.z = p0.z; b.vx = vx; b.vy = vy; b.vz = vz; b.wx = wx; b.wy = wy; b.wz = wz;
  const dt = 1 / 180;
  let netY = null, t = 0;
  for (let i = 0; i < 540; i++) {
    const sp = Math.hypot(b.vx, b.vy, b.vz);
    const ax = -KD * sp * b.vx + KM * (b.wy * b.vz - b.wz * b.vy);
    const ay = -GRAV - KD * sp * b.vy + KM * (b.wz * b.vx - b.wx * b.vz);
    const az = -KD * sp * b.vz + KM * (b.wx * b.vy - b.wy * b.vx);
    const pz = b.z, py = b.y, px = b.x;
    b.vx += ax * dt; b.vy += ay * dt; b.vz += az * dt;
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    t += dt;
    if (netY === null && pz !== 0 && (pz > 0) !== (b.z > 0)) netY = py + (b.y - py) * (pz / (pz - b.z));
    if (b.vy < 0 && b.y <= yStop) {
      const f = (py - yStop) / Math.max(1e-6, py - b.y);
      return { x: px + (b.x - px) * f, z: pz + (b.z - pz) * f, t: t - dt * (1 - f), netY, vy: b.vy, vx: b.vx, vz: b.vz };
    }
  }
  return { x: b.x, z: b.z, t, netY, vy: b.vy, vx: b.vx, vz: b.vz };
}
/** 進行方向 (ux, uz) に対する回転ベクトル。top + = 上回転、side + = 上から見て反時計回り */
function spinVec(ux, uz, top, side) {
  return { wx: top * uz, wy: side, wz: -top * ux };
}

function solveAt(p0, tx, tz, s, top, side) {
  let ax = tx, az = tz, best = null;
  for (let it = 0; it < 4; it++) {
    const dx = ax - p0.x, dz = az - p0.z, D = Math.hypot(dx, dz) || 1e-6, ux = dx / D, uz = dz / D;
    const w = spinVec(ux, uz, top, side);
    let lo = -10, hi = 9, r = null;
    for (let k = 0; k < 20; k++) {
      const mid = (lo + hi) / 2;
      r = fly(p0, ux * s, mid, uz * s, w.wx, w.wy, w.wz, SURF);
      const d = (r.x - p0.x) * ux + (r.z - p0.z) * uz;
      if (d < D) lo = mid; else hi = mid;
    }
    const vy = (lo + hi) / 2;
    r = fly(p0, ux * s, vy, uz * s, w.wx, w.wy, w.wz, SURF);
    best = { vx: ux * s, vy, vz: uz * s, wx: w.wx, wy: w.wy, wz: w.wz, landX: r.x, landZ: r.z, t: r.t, speed: s,
      clear: r.netY === null ? -1 : r.netY - (NET_TOP + BALL_R) };
    const ex = tx - r.x, ez = tz - r.z;
    if (Math.hypot(ex, ez) < 0.012) break;
    ax += ex; az += ez;
  }
  return best;
}
/**
 * p0 から (tx, tz) の台上に落ちる打球。speed は水平方向の初速の希望。
 * ネットを越えられない（低い打点から速すぎる）ときは、越えられるところまで遅くする（山なりになる）。
 */
export function solveShot(p0, tx, tz, speed, top = 0, side = 0, minClear = 0.03) {
  let s = speed, r = null;
  for (let i = 0; i < 14; i++) {
    r = solveAt(p0, tx, tz, s, top, side);
    if (r.clear >= minClear) break;
    s *= 0.9;
    if (s < 3.0) break;
  }
  return r;
}
/** 山なりの球（ロブ）: 頂点の高さ apex（台からの高さ）を指定して解く */
export function solveLob(p0, tx, tz, apex, top = 0) {
  let lo = 2.2, hi = 9, r = null;
  for (let k = 0; k < 14; k++) {
    const s = (lo + hi) / 2;
    r = solveAt(p0, tx, tz, s, top, 0);
    // 頂点の高さ ≒ p0.y + vy²/2g
    const top_y = p0.y + (r.vy > 0 ? (r.vy * r.vy) / (2 * GRAV) : 0) - TABLE.H;
    if (top_y > apex) lo = s; else hi = s;
  }
  return r;
}

/** フルの物理で少し先まで進め、出来事を時刻つきで返す（予測・サーブの計算用） */
export function trace(b0, maxT = 3, wantPath = false, dt = 1 / 240) {
  const b = copyBall(b0);
  const out = { events: [], path: wantPath ? [] : null };
  const ev = [];
  let t = 0;
  const n = Math.ceil(maxT / dt);
  for (let i = 0; i < n; i++) {
    stepBall(b, dt, ev);
    t += dt;
    if (wantPath) out.path.push({ t, x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz });
    if (ev.length) {
      for (const e of ev) { e.t = t; out.events.push(e); }
      ev.length = 0;
      if (out.events.length > 6) break;
    }
    if (b.rest) break;
  }
  out.end = b;
  return out;
}

/**
 * サーブ: p0 から打ち、まず自分のコートで 1 回、次に相手のコート (tx, tz) で弾む打球を解く。
 * side は打つ人（+1 = 自分）。
 */
export function solveServe(p0, side, tx, tz, top = 0, sideSpin = 0) {
  let bestAll = null;
  for (const zA of [0.6, 0.48, 0.74, 0.36]) {
    // 1 バウンド目の位置: p0 と落下点を結ぶ線の上、ネットから zA
    const az = side * zA;
    const f = (az - p0.z) / (tz - p0.z);
    const ax = p0.x + (tx - p0.x) * f;
    let lo = 2.4, hi = 9.5, best = null;
    for (let k = 0; k < 16; k++) {
      const s = (lo + hi) / 2;
      const r = solveAt(p0, ax, az, s, top, sideSpin);
      const b = createBall();
      b.x = p0.x; b.y = p0.y; b.z = p0.z; b.vx = r.vx; b.vy = r.vy; b.vz = r.vz; b.wx = r.wx; b.wy = r.wy; b.wz = r.wz;
      const tr = trace(b, 2.2, false, 1 / 200);
      const tb = tr.events.filter((e) => e.type === 'table');
      const net = tr.events.find((e) => e.type === 'net');
      let z2;
      if (net && net.kind === 'block') z2 = 0;                       // ネットにかかった → もっと速く
      else if (tb.length >= 2 && tb[1].side === -side) z2 = Math.abs(tb[1].z);
      else if (tb.length >= 2) z2 = 0;                                // 自分のコートで 2 回 → もっと速く
      else z2 = 9;                                                    // 台を越えた → もっと遅く
      best = { ...r, z2, x2: tb[1] ? tb[1].x : 0, ok: !net && tb.length >= 2 && tb[1].side === -side };
      if (z2 < Math.abs(tz)) lo = s; else hi = s;
    }
    if (best && best.ok && Math.abs(best.z2 - Math.abs(tz)) < 0.2) return best;
    if (!bestAll || (best.ok && !bestAll.ok)) bestAll = best;
  }
  return bestAll;
}

// ------------------------------------------------------------------------------------------
// 受ける側の計画: どこで弾み、いつ・どこで打つのが理想か

/**
 * いまのボールが side のコートで正しく 1 回弾むなら、その後の理想の打点を返す。
 *   zc = 打点の基準（台の中心からの距離。台の端 1.37 の少し後ろ）
 *   expectOwn = サーブ直後（打った側のコートでの 1 バウンドを先に待つ）
 */
export function planReceive(b0, side, zc = 1.58, expectOwn = false, maxT = 3.2) {
  const b = copyBall(b0);
  const dt = 1 / 240, ev = [];
  let t = 0, stage = expectOwn ? 0 : 1, tb = -1, bounceP = null, cord = false;
  const post = [];
  let t2 = -1, vnB = 0;
  const n = Math.ceil(maxT / dt);
  for (let i = 0; i < n; i++) {
    stepBall(b, dt, ev);
    t += dt;
    if (ev.length) {
      for (const e of ev) {
        if (e.type === 'net') { if (e.kind === 'cord') cord = true; else if (tb < 0) return { valid: false, why: 'net', t }; else t2 = t; }
        else if (e.type === 'table') {
          if (stage === 0) { if (e.side === -side) stage = 1; else return { valid: false, why: 'fault', t }; }
          else if (tb < 0) {
            if (e.side !== side) return { valid: false, why: 'own', t };
            tb = t; bounceP = { x: e.x, z: e.z }; vnB = e.vn;
          } else if (t2 < 0) t2 = t;
        } else if (e.type === 'floor' || e.type === 'roll') {
          if (tb < 0) return { valid: false, why: 'out', t };
          if (t2 < 0) t2 = t;
        }
      }
      ev.length = 0;
    }
    if (tb >= 0 && t2 < 0) post.push({ t, x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz });
    if (t2 >= 0) break;
  }
  if (tb < 0 || !post.length) return { valid: false, why: 'none', t };
  if (t2 < 0) t2 = t;
  // 弾んだあとの頂点
  let ia = 0;
  for (let i = 1; i < post.length; i++) if (post[i].y > post[ia].y) ia = i;
  const hA = post[ia].y - TABLE.H;
  const maxY = TABLE.H + 0.98;                      // これより高い球は落ちてくるのを待つ
  let ic = -1;
  for (let i = 0; i < post.length; i++) if (post[i].z * side >= zc) { ic = i; break; }
  let pick;
  if (ic >= 0 && post[ic].y - TABLE.H >= 0.13 && post[ic].y <= maxY) pick = ic;
  else if (ic >= 0 && post[ic].y > maxY) {
    pick = post.length - 1;
    for (let i = Math.max(ia, ic); i < post.length; i++) if (post[i].y <= maxY) { pick = i; break; }
  } else {
    // 短い球・低い球: 頂点を少し過ぎたところ（台の上まで踏み込んで打つ）
    const want = Math.max(0.1, hA * 0.82);
    pick = ia;
    const lim = ic >= 0 ? ic : post.length - 1;
    for (let i = ia; i <= lim; i++) { if (post[i].y - TABLE.H >= want) pick = i; else break; }
  }
  // 2 バウンド目の直前は打てない
  while (pick > 0 && post[pick].t > t2 - 0.03) pick--;
  const c = post[pick];
  return {
    valid: true, cord, tBounce: tb, bounce: bounceP, vnBounce: vnB, t: c.t, x: c.x, y: c.y, z: c.z, vx: c.vx, vy: c.vy, vz: c.vz,
    hRel: c.y - TABLE.H, t2, apex: hA, post,
  };
}
/** 計画の中で、時刻 t のボールの位置（打点の前後を読むため） */
export function planAt(plan, t) {
  const p = plan.post;
  if (!p || !p.length) return null;
  const i = clamp(Math.round((t - p[0].t) * 240), 0, p.length - 1);
  return p[i];
}

// ------------------------------------------------------------------------------------------
// ルール（1 ラリー）

export function createRally() {
  const R = {
    ball: createBall(), server: 1, lastHitter: 1, stage: 'idle', bounces: 0, netTouched: false, cord: false,
    over: false, winner: 0, reason: '', hits: 0, t: 0,
  };
  const point = (winner, reason) => { if (!R.over) { R.over = true; R.winner = winner; R.reason = reason; } };
  R.reset = (server) => {
    R.server = server; R.lastHitter = server; R.stage = 'idle'; R.bounces = 0; R.netTouched = false; R.cord = false;
    R.over = false; R.winner = 0; R.reason = ''; R.hits = 0; R.t = 0; R.ball.rest = false;
  };
  /** サーブを打った瞬間に呼ぶ */
  R.serve = () => { R.stage = 'serve0'; R.lastHitter = R.server; R.bounces = 0; R.netTouched = false; R.cord = false; R.hits = 1; };
  /** side が打ち返せる状態か */
  R.canHit = (side) => !R.over && R.stage === 'rally' && R.lastHitter !== side && R.bounces === 1;
  R.hit = (side) => { R.lastHitter = side; R.bounces = 0; R.netTouched = false; R.cord = false; R.hits++; };
  /** 空振り・届かず: そのままボールが落ちて決まる */
  R.onEvent = (e) => {
    if (R.over) return;
    if (e.type === 'net') {
      R.netTouched = true;
      if (e.kind === 'cord' && (R.stage === 'serve0' || R.stage === 'serve1')) R.cord = true;
      return;
    }
    const other = -R.lastHitter;
    if (e.type === 'table') {
      if (R.stage === 'serve0') {
        if (e.side === R.server) R.stage = 'serve1'; else point(-R.server, 'fault');
      } else if (R.stage === 'serve1') {
        if (e.side === R.server) point(-R.server, R.netTouched ? 'net' : 'fault');
        else if (R.cord) point(0, 'let');
        else { R.stage = 'rally'; R.bounces = 1; }
      } else if (R.stage === 'rally') {
        if (e.side === R.lastHitter) point(other, R.netTouched ? 'net' : 'own');
        else if (R.bounces === 0) R.bounces = 1;
        else point(R.lastHitter, 'double');
      }
    } else if (e.type === 'floor' || e.type === 'roll') {
      if (R.stage === 'idle') return;
      if (R.stage === 'rally' && R.bounces === 1) point(R.lastHitter, 'passed');
      else if (R.stage === 'serve0' || R.stage === 'serve1') point(-R.server, R.netTouched ? 'net' : 'fault');
      else point(other, R.netTouched ? 'net' : 'out');
    }
  };
  return R;
}

// ------------------------------------------------------------------------------------------
// 難易度

export const DIFFS = {
  easy:   { id: 'easy',   label: 'EASY',   ja: 'やさしい', tempo: 0.84, window: 0.25, good: 0.12, perfect: 0.055,
            cpuSpeed: 2.7, cpuReact: 0.22, cpuErr: 0.07, cpuErrK: 1.3, cpuPace: 0.86, cpuSmash: 0.3, cpuSmashMiss: 0.7, cpuAim: 0.42, bonus: 0.8 },
  normal: { id: 'normal', label: 'NORMAL', ja: 'ふつう',   tempo: 0.93, window: 0.2,  good: 0.1,  perfect: 0.048,
            cpuSpeed: 3.5, cpuReact: 0.16, cpuErr: 0.04,  cpuErrK: 1.0,  cpuPace: 1.0,  cpuSmash: 0.6, cpuSmashMiss: 0.5, cpuAim: 0.52, bonus: 1.0 },
  hard:   { id: 'hard',   label: 'HARD',   ja: 'つよい',   tempo: 1.0,  window: 0.165, good: 0.085, perfect: 0.042,
            cpuSpeed: 4.4, cpuReact: 0.1, cpuErr: 0.02, cpuErrK: 0.72, cpuPace: 1.12, cpuSmash: 0.9, cpuSmashMiss: 0.32, cpuAim: 0.6, bonus: 1.3 },
};

// ------------------------------------------------------------------------------------------
// 打球の種類と初速

export const SMASH_H = 0.4;                       // これより高い打点＋強い振りでスマッシュ
/**
 * 入力（強さ・振りの向き・コース・タイミングの良さ）から打球を作る。hitter = +1 自分 / -1 CPU。
 *   inp: { power 0..1, lift -1..1, aim -1..1, q: 'perfect'|'good'|'ok', hRel, step, inTop（来た球の上回転量） }
 * 返り値: ボールに入れる初速と回転、kind（'smash'|'drive'|'flat'|'cut'|'pop'）、speed
 */
export function makeShot(p0, hitter, inp, rng) {
  const power = clamp(inp.power, 0, 1), lift = clamp(inp.lift, -1, 1), q = inp.q || 'good';
  let kind;
  if (inp.hRel >= SMASH_H && power >= 0.55 && lift > -0.5) kind = 'smash';
  else if (lift > 0.3) kind = 'drive';
  else if (lift < -0.3) kind = 'cut';
  else kind = 'flat';
  let speed, top, depth, sx = 1, sv = 1;
  if (kind === 'smash') { speed = 11 + 7 * power + clamp((inp.hRel - SMASH_H) * 5, 0, 2.5); top = 30; depth = 0.82 + 0.3 * rng(); sx = 1.0; sv = 0.9; }
  else if (kind === 'drive') { speed = 5.6 + 4.6 * power; top = 140 + 230 * power * (0.5 + 0.5 * lift); depth = 0.92 + 0.22 * rng(); sx = 0.9; sv = 0.85; }
  else if (kind === 'cut') { speed = 4.5 + 2.4 * power; top = -(130 + 190 * power * (0.5 - 0.5 * lift)); depth = 0.72 + 0.3 * rng(); sx = 0.8; sv = 0.7; }
  else { speed = 5.0 + 5.0 * power; top = 25; depth = 0.86 + 0.26 * rng(); sx = 1.15; sv = 1.2; }
  if (q === 'perfect') speed *= 1.07;
  if (inp.step) speed *= 1.1;
  // タイミングの端で当てた球は、ときどき浮く（相手のチャンスボール）
  if (q === 'ok' && rng() < 0.38 && kind !== 'cut') kind = 'pop';
  const qs = q === 'perfect' ? 0.5 : q === 'good' ? 1 : 1.9;
  const pw = 1 + 0.75 * power * power;
  let tx = clamp(inp.aim, -1, 1) * 0.6 + gauss(rng) * 0.085 * qs * pw * sx;
  let tz = -hitter * (depth + gauss(rng) * 0.11 * qs * pw);
  let r;
  if (kind === 'pop') {
    tx = clamp(inp.aim, -1, 1) * 0.35 + gauss(rng) * 0.18;
    tz = -hitter * (0.75 + rng() * 0.35);
    r = solveLob(p0, tx, tz, 0.62 + rng() * 0.3, 0);
  } else {
    r = solveShot(p0, tx, tz, speed, top, 0, kind === 'smash' ? 0.02 : 0.035);
    // 縦のぶれ: タイミングが悪い・強く振りすぎると、ネットやオーバーが増える
    const ev = gauss(rng) * 0.15 * qs * pw * sv;
    r.vy += ev;
    // 下回転の球を持ち上げずに（フラット・カットで）強く打つと、ネットにかけやすい
    if ((inp.inTop || 0) < -120 && kind !== 'drive' && kind !== 'smash' && power > 0.45) r.vy -= 0.12 * power;
  }
  return { vx: r.vx, vy: r.vy, vz: r.vz, wx: r.wx, wy: r.wy, wz: r.wz, kind, speed: Math.hypot(r.vx, r.vy, r.vz), tx, tz };
}

// ------------------------------------------------------------------------------------------
// CPU

export function createCpu() {
  return { x: 0, z: -1.95, vx: 0, tx: 0, tz: -1.95, plan: null, decision: null, moveAt: 0, swingAt: -1, hand: 1 };
}
/**
 * 自分の打球に対して CPU がどうするかを、打った瞬間に決める。
 *   plan = planReceive(ball, -1)、cpu = いまの CPU、info = { speed, top, kind, rallyHits }
 * 返り値: { action: 'none'|'miss'|'error'|'weak'|'return'|'smash', ... }
 */
export function cpuDecide(plan, cpu, info, D, rng) {
  if (!plan.valid) return { action: 'none' };
  // 打点まで動けるか
  const fh = plan.x < cpu.x;                       // CPU は +z を向く。右手は −x 側
  const standX = plan.x + (fh ? 0.36 : -0.12);
  const need = Math.abs(standX - cpu.x);
  const avail = Math.max(0.05, plan.t - D.cpuReact) * D.cpuSpeed + 0.32;   // 腕の伸びを少し足す
  const stretch = need / avail;
  const sp = Math.hypot(plan.vx, plan.vy, plan.vz);
  const fast = clamp((info.speed - 7.5) / 9, 0, 1);
  const spin = clamp(Math.abs(info.top) / 380, 0, 1);
  const long = clamp((info.rallyHits - 7) * 0.014, 0, 0.2);
  const base = { fh, standX, stretch };
  if (stretch > 1.12) return { ...base, action: 'miss' };
  if (info.kind === 'smash' && rng() < D.cpuSmashMiss + 0.3 * fast) return { ...base, action: 'miss' };
  const pErr = D.cpuErr + D.cpuErrK * (0.2 * stretch * stretch + 0.2 * fast * fast + 0.05 * spin) + long;
  if (rng() < pErr) return { ...base, action: 'error', errKind: rng() < 0.5 ? 'net' : 'out' };
  const pWeak = clamp(0.055 + D.cpuErrK * (0.38 * stretch * stretch + 0.4 * fast + 0.08 * spin), 0, 0.8);
  if (rng() < pWeak) return { ...base, action: 'weak' };
  if (plan.hRel >= SMASH_H + 0.03 && rng() < D.cpuSmash) return { ...base, action: 'smash' };
  return { ...base, action: 'return', sp };
}
/** CPU の打球（decision に従う）。p0 = 打点 */
export function cpuShot(p0, decision, D, rng, myX = 0) {
  const a = decision.action;
  const pace = D.cpuPace;
  if (a === 'error') {
    // ネットかオーバー
    const tx = gauss(rng) * 0.4;
    if (decision.errKind === 'net') {
      const r = solveShot(p0, tx, 0.7, 6.5 * pace, 40, 0, 0.03);
      r.vy -= 0.55 + rng() * 0.35;
      return { ...r, kind: 'flat', speed: Math.hypot(r.vx, r.vy, r.vz) };
    }
    const r = solveShot(p0, tx * 1.3, 1.37 + 0.18 + rng() * 0.5, 7.5 * pace, 30, 0, 0.03);
    return { ...r, kind: 'flat', speed: Math.hypot(r.vx, r.vy, r.vz) };
  }
  if (a === 'weak') {
    const r = solveLob(p0, gauss(rng) * 0.3, 0.6 + rng() * 0.35, 0.72 + rng() * 0.4, 0);
    return { ...r, kind: 'pop', speed: Math.hypot(r.vx, r.vy, r.vz) };
  }
  if (a === 'smash') {
    const tx = (rng() < 0.5 ? -1 : 1) * (0.25 + rng() * 0.3);
    const r = solveShot(p0, tx, 0.85 + rng() * 0.25, (10.5 + rng() * 3) * pace, 30, 0, 0.02);
    return { ...r, kind: 'smash', speed: Math.hypot(r.vx, r.vy, r.vz) };
  }
  // ふつうの返球: ドライブ・フラット・カットを混ぜ、速さを変えてタイミングをずらしてくる
  const u = rng();
  const aimX = clamp(gauss(rng) * D.cpuAim * 1.3, -0.6, 0.6);
  let r, kind;
  if (u < 0.42) { kind = 'drive'; r = solveShot(p0, aimX, 0.85 + rng() * 0.3, (5.3 + rng() * 2.3) * pace, 150 + rng() * 140, 0, 0.04); }
  else if (u < 0.7) { kind = 'flat'; r = solveShot(p0, aimX, 0.8 + rng() * 0.3, (4.7 + rng() * 2.0) * pace, 20, 0, 0.04); }
  else { kind = 'cut'; r = solveShot(p0, aimX, 0.7 + rng() * 0.3, (4.1 + rng() * 1.2) * pace, -(130 + rng() * 120), 0, 0.045); }
  return { ...r, kind, speed: Math.hypot(r.vx, r.vy, r.vz) };
}

/** サーブの打球。hitter = +1 自分 / -1 CPU。inp: { power, lift, aim } */
export function makeServe(p0, hitter, inp, rng) {
  const power = clamp(inp.power, 0, 1), lift = clamp(inp.lift, -1, 1);
  const top = lift > 0.3 ? 110 + 90 * power : lift < -0.3 ? -(110 + 90 * power) : 20;
  const tx = clamp(inp.aim, -1, 1) * 0.5 + gauss(rng) * 0.05;
  const depth = lerp(0.55, 1.12, power) + gauss(rng) * 0.05;
  const r = solveServe(p0, hitter, tx, -hitter * depth, top, 0);
  const kind = lift > 0.3 ? 'drive' : lift < -0.3 ? 'cut' : 'flat';
  return { vx: r.vx, vy: r.vy, vz: r.vz, wx: r.wx, wy: r.wy, wz: r.wz, kind, speed: Math.hypot(r.vx, r.vy, r.vz), ok: r.ok };
}

// ------------------------------------------------------------------------------------------
// スコア

/** 次のサーブ権: 2 本交代、デュース（両者が target-1 以上）では 1 本交代 */
export function serverFor(you, cpu, target, first = 1) {
  const total = you + cpu;
  if (you >= target - 1 && cpu >= target - 1) {
    const base = 2 * (target - 1);
    const startOfDeuce = (Math.floor(base / 2) % 2 === 0) ? first : -first;
    return (total - base) % 2 === 0 ? startOfDeuce : -startOfDeuce;
  }
  return Math.floor(total / 2) % 2 === 0 ? first : -first;
}
export function matchOver(you, cpu, target) {
  if ((you >= target || cpu >= target) && Math.abs(you - cpu) >= 2) return you > cpu ? 1 : -1;
  return 0;
}
export function gradeFor(score, won) {
  if (won) return score >= 15000 ? 'S' : score >= 10500 ? 'A' : 'B';
  return score >= 9000 ? 'B' : score >= 5000 ? 'C' : 'D';
}
