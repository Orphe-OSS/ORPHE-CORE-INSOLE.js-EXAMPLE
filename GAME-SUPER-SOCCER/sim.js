// sim.js — SUPER VIRTUAL SOCCER のルールと物理（three.js に依存しない。node でも動く）。
//
// 座標: ゴールラインが z = 0、ゴールの中心が x = 0。ピッチは +z 側、ゴール裏は -z 側。
//       キッカーは +z から -z へ蹴る（キッカーから見て右が +x）。単位は m / 秒 / ラジアン。
//
// ここにあるのは「何が起きたか」だけ。見た目（world.js / figures.js / fx.js）はこの結果を読んで描く。

export const BALL_R = 0.11;
export const GOAL = { halfW: 3.66, h: 2.44, postR: 0.06, topDepth: 0.9, botDepth: 2.0 };
export const BOARD_Z = -5.2;      // ゴール裏の LED 看板
export const BOARD_H = 0.95;
export const STAND_Z = -9.0;      // ゴール裏スタンドの最前列の壁
export const WALL_DIST = 9.15;
export const KEEPER_Z = 0.45;

const G = 9.81;
const DRAG_K = 0.0125;            // 空気抵抗 [1/m]:  a = -k |v| v
const MAGNUS = 0.0052;            // マグヌス力:      a = c (ω × v)
const NET_K = 900, NET_C = 30;    // ネットのばね・減衰（質量で割った値）

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** 平均 0・分散 1 の乱数（Box–Muller）。 */
export function gauss(rng) {
  const u = Math.max(1e-9, rng()), v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

// 背面ネットの面: (0, h, -topDepth) と (0, 0, -botDepth) を通る。外向きの法線。
const BACK_N = (() => {
  const ty = -GOAL.h, tz = -(GOAL.botDepth - GOAL.topDepth);
  const l = Math.hypot(ty, tz);
  // 接線 (0, ty, tz) に垂直で、ゴールの外（-z かつ上）を向く
  return { y: -tz / l, z: ty / l };
})();
/** 背面ネットの z（高さ y のとき）。 */
export const netBackZ = (y) => -lerp(GOAL.botDepth, GOAL.topDepth, clamp(y / GOAL.h, 0, 1));

// ---------------------------------------------------------------------------------------------
// ボール
export function createBall() {
  return {
    x: 0, y: BALL_R, z: 11, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0,
    state: 'idle',      // idle | fly | held | rest | dead
    t: 0,               // 蹴ってからの時間
    inGoal: false, out: false, crossed: null, restT: 0,
    touchedKeeper: false, touchedPost: false, touchedWall: false, touchedNet: false,
    maxSpeed: 0, launch: null,
  };
}
export function placeBall(b, x, z) {
  Object.assign(b, createBall(), { x, z });
}
/** 方位 az（-z 方向から +x へ）、仰角 el、速さ speed、回転 spin {x,y,z} [rad/s] で蹴り出す。 */
export function launchBall(b, speed, az, el, spin = {}) {
  const ce = Math.cos(el);
  b.vx = speed * Math.sin(az) * ce;
  b.vy = speed * Math.sin(el);
  b.vz = -speed * Math.cos(az) * ce;
  b.wx = spin.x || 0; b.wy = spin.y || 0; b.wz = spin.z || 0;
  b.state = 'fly'; b.t = 0; b.maxSpeed = speed;
  b.launch = { x: b.x, y: b.y, z: b.z, speed, az, el };
}

function accel(b, out) {
  const sp = Math.hypot(b.vx, b.vy, b.vz);
  const d = DRAG_K * sp;
  out.x = -d * b.vx + MAGNUS * (b.wy * b.vz - b.wz * b.vy);
  out.y = -G - d * b.vy + MAGNUS * (b.wz * b.vx - b.wx * b.vz);
  out.z = -d * b.vz + MAGNUS * (b.wx * b.vy - b.wy * b.vx);
  return out;
}
const _a = { x: 0, y: 0, z: 0 };

/** 障害物なし（地面だけ）で飛ばし、ゴールラインの面 z = 0 を通る点を返す。届かなければ null。 */
export function predictCross(b, maxT = 4) {
  const c = { ...b };
  const dt = 1 / 240;
  for (let t = 0; t < maxT; t += dt) {
    accel(c, _a);
    c.vx += _a.x * dt; c.vy += _a.y * dt; c.vz += _a.z * dt;
    const pz = c.z, px = c.x, py = c.y;
    c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
    if (c.y < BALL_R) { c.y = BALL_R; if (c.vy < 0) { c.vy = -c.vy * 0.55; c.vx *= 0.8; c.vz *= 0.8; } }
    if (pz > 0 && c.z <= 0) {
      const k = pz / (pz - c.z);
      return { x: px + (c.x - px) * k, y: py + (c.y - py) * k, t: t + dt * k, speed: Math.hypot(c.vx, c.vy, c.vz) };
    }
    if (Math.abs(c.vz) < 0.2 && c.y <= BALL_R + 0.01) return null;
  }
  return null;
}

/**
 * from から速さ speed・回転 spin で蹴って、ゴール面の (tx, ty) を通す方位と仰角を求める。
 * カーブをかけても「狙った所へ届く」ように、回転込みで数回なおす。
 */
export function solveShot(from, tx, ty, speed, spin = {}) {
  const dist = Math.hypot(tx - from.x, from.z);
  let az = Math.atan2(tx - from.x, from.z);
  let el = Math.atan2(ty - from.y + 0.5 * G * (dist / speed) ** 2, dist);
  const probe = createBall();
  for (let i = 0; i < 7; i++) {
    Object.assign(probe, { x: from.x, y: from.y, z: from.z });
    launchBall(probe, speed, az, el, spin);
    const c = predictCross(probe);
    if (!c) { el = Math.min(0.7, el + 0.08); continue; }
    az -= Math.atan2(c.x - tx, dist);
    el = clamp(el - Math.atan2(c.y - ty, dist) * 0.9, 0.0, 0.75);
  }
  return { az, el };
}

// ---------------------------------------------------------------------------------------------
// キーパー（ゴール面に平行な 2D の棒人間として扱う。見た目の人型はこの姿勢に合わせる）
export function createKeeper(o = {}) {
  return {
    x0: o.x0 || 0, z: o.z ?? KEEPER_Z,
    commitT: Infinity, tx: 0, ty: 1, Td: o.Td || 0.62, dir: 0,
  };
}
export function resetKeeper(k, x0 = 0) { k.x0 = x0; k.commitT = Infinity; k.tx = x0; k.ty = 1; k.dir = 0; }
/** 時刻 t に (tx, ty) へ手を伸ばし始める。Td は伸び切るまでの時間。 */
export function keeperCommit(k, t, tx, ty, Td) {
  if (k.commitT !== Infinity) return false;
  k.commitT = t;
  k.tx = clamp(tx, k.x0 - 3.45, k.x0 + 3.45);
  k.ty = clamp(ty, 0.14, 2.62);
  k.dir = Math.abs(k.tx - k.x0) < 0.35 ? 0 : Math.sign(k.tx - k.x0);
  if (Td) k.Td = Td;
  return true;
}
const HIP_Y = 0.88;
/**
 * 時刻 t の姿勢。e = 飛び込みの進み具合 0..1、(cx, cy) = 腰、(hx, hy) = 両手、(ax, ay) = 腰→手の向き。
 */
export function keeperPose(k, t, out = {}) {
  out.z = k.z;
  if (t < k.commitT) {
    out.e = 0; out.u = 0; out.cx = k.x0; out.cy = HIP_Y; out.hx = k.x0; out.hy = 1.0; out.ax = 0; out.ay = 1; out.fall = 0;
    out.dir = 0;
    return out;
  }
  const tau = t - k.commitT;
  const u = Math.min(1, tau / k.Td);
  const e = smooth(u);
  const dx = k.tx - k.x0, dy = k.ty - 0.6;
  const dl = Math.hypot(dx, dy) || 1;
  const ax1 = dx / dl, ay1 = dy / dl;
  const dist0 = Math.hypot(k.tx - k.x0, k.ty - HIP_Y);
  const L = Math.min(1.3, dist0 * 0.9);
  const c1x = k.tx - ax1 * L;
  const c1y = Math.max(0.24, k.ty - ay1 * L);
  let cx = lerp(k.x0, c1x, e);
  let cy = lerp(HIP_Y, c1y, e) + 0.22 * Math.sin(Math.PI * e) * Math.min(1, Math.abs(dx) / 2.5);
  const h0x = k.x0 + (dx >= 0 ? 0.45 : -0.45) * Math.min(1, Math.abs(dx) / 0.5), h0y = 1.0;
  let hx = lerp(h0x, k.tx, e), hy = lerp(h0y, k.ty, e);
  let fall = 0;
  if (tau > k.Td + 0.1) {
    const tf = tau - k.Td - 0.1;
    const drop = 0.5 * G * tf * tf;
    fall = Math.min(1, tf / 0.45);
    cy = Math.max(0.24, cy - drop); hy = Math.max(0.16, hy - drop);
  }
  const al = Math.hypot(hx - cx, hy - cy) || 1;
  out.e = e; out.u = u; out.cx = cx; out.cy = cy; out.hx = hx; out.hy = hy;
  out.ax = (hx - cx) / al; out.ay = (hy - cy) / al; out.fall = fall; out.dir = k.dir;
  return out;
}
const _kp = {};
/** 当たり判定用の球。out は {x, y, z, r, part} の配列（使い回す）。 */
export function keeperSpheres(k, t, out) {
  const p = keeperPose(k, t, _kp);
  out.length = 0;
  const z = k.z;
  const add = (x, y, r, part) => out.push({ x, y, z, r, part });
  if (p.e === 0) {
    add(p.cx, 1.6, 0.13, 'head'); add(p.cx, 1.25, 0.22, 'chest'); add(p.cx, HIP_Y, 0.2, 'hips');
    add(p.cx - 0.2, 0.48, 0.12, 'legs'); add(p.cx + 0.2, 0.48, 0.12, 'legs');
    add(p.cx - 0.24, 0.12, 0.11, 'legs'); add(p.cx + 0.24, 0.12, 0.11, 'legs');
    add(p.cx - 0.52, 1.0, 0.13, 'hands'); add(p.cx + 0.52, 1.0, 0.13, 'hands');
    return out;
  }
  const { cx, cy, hx, hy, ax, ay } = p;
  const reach = Math.hypot(hx - cx, hy - cy);
  const px = -ay, py = ax; // 体の軸に垂直
  add(hx + px * 0.09, hy + py * 0.09, 0.14, 'hands'); add(hx - px * 0.09, hy - py * 0.09, 0.14, 'hands');
  add(lerp(cx, hx, 0.72), lerp(cy, hy, 0.72), 0.1, 'arms');
  add(cx + ax * Math.min(0.68, reach * 0.55), cy + ay * Math.min(0.68, reach * 0.55), 0.13, 'head');
  add(cx + ax * 0.36, cy + ay * 0.36, 0.22, 'chest');
  add(cx, cy, 0.2, 'hips');
  // 脚は体の軸の反対へ流れる（立っているうちは真下）
  const lx = lerp(0, -ax, p.e), ly = lerp(-1, -ay, p.e);
  const ll = Math.hypot(lx, ly) || 1;
  const kx = lx / ll, ky = ly / ll;
  add(cx + kx * 0.42 + px * 0.1, Math.max(0.12, cy + ky * 0.42 + py * 0.1), 0.12, 'legs');
  add(cx + kx * 0.42 - px * 0.1, Math.max(0.12, cy + ky * 0.42 - py * 0.1), 0.12, 'legs');
  add(cx + kx * 0.84, Math.max(0.11, cy + ky * 0.84), 0.11, 'legs');
  return out;
}

// ---------------------------------------------------------------------------------------------
// 壁（フリーキック）
/** ボール位置と人数から壁の選手を並べる。near = 壁が守る側（+1 = +x 側のポスト）。 */
export function buildWall(bx, bz, count, near = 1) {
  // ボールから「near 側のポストの少し内側」へ向かう線上、9.15 m に中心を置く
  const aimX = near * 1.7;
  const dx = aimX - bx, dz = -bz;
  const l = Math.hypot(dx, dz);
  const ux = dx / l, uz = dz / l;
  const cx = bx + ux * WALL_DIST, cz = bz + uz * WALL_DIST;
  // 壁は蹴る方向に垂直に並ぶ
  const px = -uz, pz = ux;
  const gap = 0.56;
  const list = [];
  for (let i = 0; i < count; i++) {
    const o = (i - (count - 1) / 2) * gap;
    list.push({ x: cx + px * o, z: cz + pz * o, r: 0.25, h: 1.8, phase: i * 0.021, yaw: Math.atan2(-ux, -uz) });
  }
  return list;
}
/** 壁のジャンプ（蹴ってから t 秒）。 */
export function wallJump(t, phase = 0) {
  const u = (t - 0.14 - phase) / 0.52;
  return u <= 0 || u >= 1 ? 0 : 0.3 * 4 * u * (1 - u);
}

// ---------------------------------------------------------------------------------------------
// 1 ステップ
const _sph = [];
/**
 * env: { keeper, time（キーパーの時計）, walls, wallT（蹴ってからの時間） }
 * emit(type, data): 'bounce' | 'post' | 'bar' | 'keeper' | 'catch' | 'wall' | 'goal' | 'out' | 'net' | 'sidenet' | 'board' | 'crowd' | 'rest'
 */
export function stepBall(b, dt, env, emit) {
  if (b.state !== 'fly') return;
  b.t += dt;
  accel(b, _a);
  let ax = _a.x, ay = _a.y, az = _a.z;

  // ---- ネット（ばね面）
  if (b.inGoal) {
    const r = BALL_R;
    // 背面
    const sB = (b.y - GOAL.h) * BACK_N.y + (b.z + GOAL.topDepth) * BACK_N.z;
    let pen = sB + r;
    if (pen > 0) {
      const vn = b.vy * BACK_N.y + b.vz * BACK_N.z;
      const f = Math.min(0, -(NET_K * Math.min(pen, 1.1) + NET_C * vn));
      ay += f * BACK_N.y; az += f * BACK_N.z;
      netTouch(b, emit, 'back', vn);
      netGrip(b, dt);
    }
    // 天井
    pen = b.y - GOAL.h + r;
    if (pen > 0 && b.z < 0) {
      const f = Math.min(0, -(NET_K * Math.min(pen, 1.0) + NET_C * b.vy));
      ay += f;
      netTouch(b, emit, 'top', b.vy);
      netGrip(b, dt);
    }
    // 側面
    pen = Math.abs(b.x) - GOAL.halfW + r;
    if (pen > 0) {
      const s = Math.sign(b.x);
      const vn = b.vx * s;
      const f = Math.min(0, -(NET_K * Math.min(pen, 1.0) + NET_C * vn));
      ax += f * s;
      netTouch(b, emit, s > 0 ? 'right' : 'left', vn);
      netGrip(b, dt);
    }
  } else if (b.z < 0 && b.z > -GOAL.botDepth - 0.3) {
    // 外側からサイドネット／天井ネットに当たる（惜しいシュート）
    const r = BALL_R;
    const insideDepth = b.z > netBackZ(b.y) - 0.05;
    const gapX = Math.abs(b.x) - GOAL.halfW;
    if (gapX > 0 && gapX < r && b.y < GOAL.h + 0.05 && insideDepth) {
      const s = Math.sign(b.x);
      const vn = b.vx * s;
      const f = Math.max(0, NET_K * (r - gapX) - NET_C * vn);
      ax += f * s;
      if (!b.touchedNet) { b.touchedNet = true; emit('sidenet', { x: b.x, y: b.y, z: b.z, speed: Math.hypot(b.vx, b.vy, b.vz) }); }
      netGrip(b, dt);
    }
    const gapY = b.y - GOAL.h;
    if (gapY > 0 && gapY < r && Math.abs(b.x) < GOAL.halfW && b.z > -GOAL.topDepth) {
      const f = Math.max(0, NET_K * (r - gapY) - NET_C * b.vy);
      ay += f;
      if (!b.touchedNet) { b.touchedNet = true; emit('sidenet', { x: b.x, y: b.y, z: b.z, speed: Math.hypot(b.vx, b.vy, b.vz), top: true }); }
      netGrip(b, dt);
    }
  }

  b.vx += ax * dt; b.vy += ay * dt; b.vz += az * dt;
  const px = b.x, py = b.y, pz = b.z;
  b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
  const spinDecay = Math.max(0, 1 - 0.35 * dt);
  b.wx *= spinDecay; b.wy *= spinDecay; b.wz *= spinDecay;

  // ---- 地面
  if (b.y < BALL_R) {
    b.y = BALL_R;
    if (b.vy < 0) {
      const impact = -b.vy;
      if (impact > 1.2) {
        b.vy = impact * (b.inGoal ? 0.3 : 0.55);
        const fr = b.inGoal ? 0.6 : 0.82;
        b.vx *= fr; b.vz *= fr;
        if (impact > 2) emit('bounce', { x: b.x, z: b.z, speed: impact });
      } else b.vy = 0;
    }
    // 転がり抵抗
    const hs = Math.hypot(b.vx, b.vz);
    if (hs > 0) {
      const dec = (b.inGoal ? 5.5 : 1.9) * dt;
      const k = Math.max(0, hs - dec) / hs;
      b.vx *= k; b.vz *= k;
    }
    // 転がりに合わせた回転（見た目）
    b.wx = lerp(b.wx, b.vz / BALL_R, Math.min(1, dt * 8));
    b.wz = lerp(b.wz, -b.vx / BALL_R, Math.min(1, dt * 8));
    b.wy *= Math.max(0, 1 - 3 * dt);
  }

  // ---- ゴール枠（ポスト・バー）
  const PR = GOAL.postR, R2 = BALL_R + PR;
  if (b.y < GOAL.h + PR * 2 && Math.abs(b.z) < R2 + 0.02) {
    for (const s of [-1, 1]) {
      const cx = s * (GOAL.halfW + PR);
      const dx = b.x - cx, dz = b.z;
      const d = Math.hypot(dx, dz);
      if (d < R2 && d > 1e-6) {
        const nx = dx / d, nz = dz / d;
        b.x = cx + nx * R2; b.z = nz * R2;
        const vn = b.vx * nx + b.vz * nz;
        if (vn < 0) {
          b.vx -= 1.6 * vn * nx; b.vz -= 1.6 * vn * nz;
          b.touchedPost = true;
          emit('post', { x: cx, y: b.y, z: 0, speed: -vn, side: s });
        }
      }
    }
  }
  if (Math.abs(b.x) < GOAL.halfW + PR * 2 && Math.abs(b.z) < R2 + 0.02) {
    const cy = GOAL.h + PR;
    const dy = b.y - cy, dz = b.z;
    const d = Math.hypot(dy, dz);
    if (d < R2 && d > 1e-6) {
      const ny = dy / d, nz = dz / d;
      b.y = cy + ny * R2; b.z = nz * R2;
      const vn = b.vy * ny + b.vz * nz;
      if (vn < 0) {
        b.vy -= 1.6 * vn * ny; b.vz -= 1.6 * vn * nz;
        b.touchedPost = true;
        emit('bar', { x: b.x, y: cy, z: 0, speed: -vn });
      }
    }
  }

  // ---- 壁
  if (env.walls && !b.inGoal) {
    for (const w of env.walls) {
      const dx = b.x - w.x, dz = b.z - w.z;
      const d = Math.hypot(dx, dz);
      const jump = wallJump(env.wallT ?? b.t, w.phase);
      if (d < w.r + BALL_R && d > 1e-6 && b.y > jump - 0.02 && b.y < w.h + jump + BALL_R * 0.6) {
        const nx = dx / d, nz = dz / d;
        b.x = w.x + nx * (w.r + BALL_R); b.z = w.z + nz * (w.r + BALL_R);
        const vn = b.vx * nx + b.vz * nz;
        if (vn < 0) {
          const sp = -vn;
          b.vx -= 1.32 * vn * nx; b.vz -= 1.32 * vn * nz;
          b.vx *= 0.7; b.vz *= 0.7; b.vy = b.vy * 0.5 + 1.2;
          b.wy *= 0.3;
          if (!b.touchedWall) { b.touchedWall = true; emit('wall', { x: b.x, y: b.y, z: b.z, speed: sp, who: w }); }
        }
      }
    }
  }

  // ---- キーパー
  if (env.keeper && !b.inGoal && b.z < env.keeper.z + 1.2 && b.z > env.keeper.z - 0.8) {
    keeperSpheres(env.keeper, env.time, _sph);
    for (const s of _sph) {
      const dx = b.x - s.x, dy = b.y - s.y, dz = b.z - s.z;
      const d = Math.hypot(dx, dy, dz);
      if (d < s.r + BALL_R && d > 1e-6) {
        const nx = dx / d, ny = dy / d, nz = dz / d;
        const vn = b.vx * nx + b.vy * ny + b.vz * nz;
        if (vn >= 0) continue;
        const speed = Math.hypot(b.vx, b.vy, b.vz);
        const first = !b.touchedKeeper;
        b.touchedKeeper = true;
        const body = s.part === 'chest' || s.part === 'hips';
        const pose = keeperPose(env.keeper, env.time, _kp);
        // 正面の弱い球はキャッチ
        if ((s.part === 'hands' || body) && speed < 17.5 && pose.e < 0.75 && env.allowCatch !== false) {
          b.state = 'held'; b.vx = b.vy = b.vz = 0; b.wx = b.wy = b.wz = 0;
          emit('catch', { x: b.x, y: b.y, z: b.z, speed, part: s.part });
          return;
        }
        const rest = s.part === 'hands' ? 0.42 : s.part === 'arms' ? 0.35 : 0.28;
        b.x = s.x + nx * (s.r + BALL_R); b.y = s.y + ny * (s.r + BALL_R); b.z = s.z + nz * (s.r + BALL_R);
        b.vx -= (1 + rest) * vn * nx; b.vy -= (1 + rest) * vn * ny; b.vz -= (1 + rest) * vn * nz;
        // 手で弾くときは外へ・前へ押し出す
        if (s.part === 'hands' || s.part === 'arms') {
          b.vx += pose.dir * 2.2; b.vz = Math.max(b.vz, 2.2 + speed * 0.12); b.vy += 1.0;
        } else b.vz = Math.max(b.vz, 1.5);
        b.vx *= 0.8; b.vy *= 0.8; b.vz *= 0.8;
        b.wx *= 0.3; b.wy *= 0.3; b.wz *= 0.3;
        if (first) emit('keeper', { x: b.x, y: b.y, z: b.z, speed, part: s.part });
        break;
      }
    }
  }

  // ---- ゴールラインを越えた瞬間
  if (!b.crossed && pz > 0 && b.z <= 0) {
    const k = pz / (pz - b.z);
    const cx = px + (b.x - px) * k, cy = py + (b.y - py) * k;
    b.crossed = { x: cx, y: cy, t: b.t, speed: Math.hypot(b.vx, b.vy, b.vz) };
    if (Math.abs(cx) < GOAL.halfW && cy < GOAL.h) {
      b.inGoal = true;
      emit('goal', { ...b.crossed });
    } else {
      b.out = true;
      emit('out', { ...b.crossed });
    }
  }
  // ゴールの中から前へ出ない（ネットに押し返されても、ゴールは決まっている）
  if (b.inGoal && b.z > -BALL_R && b.vz > 0) { b.vz *= -0.2; b.z = -BALL_R; }

  // ---- ゴール裏の看板・スタンド
  if (!b.inGoal && b.z < BOARD_Z + BALL_R && pz >= BOARD_Z + BALL_R && b.y < BOARD_H + BALL_R) {
    b.z = BOARD_Z + BALL_R; b.vz = Math.abs(b.vz) * 0.3; b.vx *= 0.6; b.vy *= 0.6;
    emit('board', { x: b.x, y: b.y, z: b.z, speed: Math.abs(b.vz) / 0.3 });
  }
  if (b.z < STAND_Z + 0.3) {
    const surface = 2.2 + (STAND_Z - b.z) * 0.5;
    if (b.y < surface + BALL_R || b.z < STAND_Z - 30) {
      b.state = 'dead';
      emit('crowd', { x: b.x, y: b.y, z: b.z });
      return;
    }
  }
  if (Math.abs(b.x) > 44 || b.z > 80) { b.state = 'dead'; emit('crowd', { x: b.x, y: b.y, z: b.z }); return; }

  // ---- 止まった
  const sp = Math.hypot(b.vx, b.vy, b.vz);
  if (sp > b.maxSpeed) b.maxSpeed = sp;
  if (sp < 0.35 && b.y <= BALL_R + 0.02) {
    b.restT += dt;
    if (b.restT > 0.4) { b.state = 'rest'; b.vx = b.vy = b.vz = 0; emit('rest', {}); }
  } else b.restT = 0;
}
function netTouch(b, emit, panel, vn) {
  if (b.touchedNet) return;
  b.touchedNet = true;
  emit('net', { x: b.x, y: b.y, z: b.z, panel, speed: Math.max(0, vn) });
}
function netGrip(b, dt) {
  const k = Math.max(0, 1 - 7 * dt);
  b.vx *= k; b.vy *= k; b.vz *= k;
  const s = Math.max(0, 1 - 9 * dt);
  b.wx *= s; b.wy *= s; b.wz *= s;
}

// ---------------------------------------------------------------------------------------------
// キック → 打ち出し
export const SPEED_MIN = 15, SPEED_MAX = 32;   // m/s（54〜115 km/h）
export const kmh = (ms) => ms * 3.6;

/**
 * 入力（power 0..1.15, aim -1..1, height 0..1, curve -1..1）を、ゴール面の狙い点・速さ・回転に直す。
 * 強く蹴るほどコースがぶれる（rng を渡したとき）。
 */
export function planKick(from, input, rng) {
  const power = clamp(input.power, 0, 1.15);
  const speed = lerp(SPEED_MIN, SPEED_MAX, Math.min(power, 1)) * (power > 1 ? power : 1);
  const dist = Math.hypot(from.x, from.z);
  const scale = 1 + Math.max(0, dist - 11) / 11 * 0.45;
  let tx = clamp(input.aim, -1.25, 1.25) * 4.6;
  let ty = 0.3 + clamp(input.height, 0, 1.2) * 2.25;
  const over = Math.max(0, Math.min(power, 1) - 0.7) / 0.3;       // 0..1
  const over2 = Math.max(0, Math.min(power, 1) - 0.78) / 0.22;
  let ex = 0, ey = 0;
  if (rng) {
    ex = gauss(rng) * (0.16 + 0.5 * over * over) * scale;
    ey = gauss(rng) * (0.1 + 0.34 * over2 * over2) * scale + 0.3 * over2 * over2 * scale;
  }
  const curve = clamp(input.curve || 0, -1, 1);
  // 右へ曲がる（+x へ）カーブは、上から見て時計回り = wy が負。
  // 高い狙いほど縦回転（ドライブ）を強くかける: 壁を越えてから落ちる軌道になる
  const spin = { x: -(5 + 24 * clamp(input.height, 0, 1) * clamp((dist - 9) / 9, 0, 1)), y: -curve * 72, z: 0 };
  // 弱い球は高い狙いに届かないので、狙いの高さを抑える
  const reach = clamp((speed - 12) / 6, 0.35, 1);
  ty = Math.min(ty, 0.3 + 2.6 * reach);
  const sol = solveShot(from, tx + ex, ty + ey, speed, spin);
  return { speed, az: sol.az, el: sol.el, spin, tx: tx + ex, ty: ty + ey, aimX: tx, aimY: ty, curve, power };
}

// ---------------------------------------------------------------------------------------------
// CPU の判断
/** プレイヤーのシュートに対する CPU キーパー。cross = predictCross の結果（壁に当たりそうなら null）。 */
export function planKeeperAI(rng, { round = 1, mode = 'pk', cross, sudden = false }) {
  if (mode === 'fk') {
    // 壁でボールが見えるのが遅れる。見えてから正しい方へ飛ぶ
    const delay = lerp(0.34, 0.24, clamp((round - 1) / 4, 0, 1)) + rng() * 0.08;
    if (!cross) return { commitT: 0.6, tx: 0, ty: 1.0, Td: 0.7, read: false };
    return {
      commitT: delay, read: true,
      tx: cross.x + gauss(rng) * 0.22, ty: cross.y + gauss(rng) * 0.15, Td: Math.max(cross.y > 1.6 ? 0.7 : 0.62, cross.t - delay - 0.03),
    };
  }
  const pRead = clamp([0.3, 0.4, 0.5, 0.58, 0.65][Math.min(4, round - 1)] + (sudden ? 0.05 : 0), 0, 0.8);
  const r = rng();
  if (cross && r < pRead) {
    const commitT = -0.04 + rng() * 0.1;
    return {
      commitT, read: true,
      tx: cross.x + gauss(rng) * 0.3, ty: cross.y + gauss(rng) * 0.2, Td: Math.max(cross.y > 1.6 ? 0.69 : 0.62, cross.t - commitT - 0.03),
    };
  }
  const g = rng();
  if (g < 0.72) {
    // ヤマを張って左右どちらかへ
    const side = rng() < 0.5 ? -1 : 1;
    return { commitT: -0.06 + rng() * 0.08, read: false, tx: side * (2.0 + rng() * 1.1), ty: 0.5 + rng() * 1.3, Td: 0.62 };
  }
  // 見てから動く（遅い）
  const x = cross ? cross.x : 0, y = cross ? cross.y : 1;
  const commitT = 0.2 + rng() * 0.06;
  return { commitT, read: false, late: true, tx: x, ty: y, Td: Math.max(0.62, (cross ? cross.t : 0.6) - commitT - 0.03) };
}

/** CPU キッカーのシュート（プレイヤーがキーパーのとき）。 */
export function planCpuShot(rng, { round = 1, sudden = false }) {
  const lvl = clamp((round - 1) / 4, 0, 1);
  const side = rng() < 0.5 ? -1 : 1;
  const r = rng();
  let ax, h;
  if (r < 0.16) { ax = (rng() - 0.5) * 1.2; h = 0.1 + rng() * 0.5; }               // ほぼ正面
  else if (r < 0.16 + 0.5 - lvl * 0.15) { ax = side * (1.2 + rng() * 1.2); h = rng() * 0.55; }   // 中間
  else { ax = side * (2.5 + rng() * 0.75); h = rng() * 0.8; }                       // 隅
  const speed = lerp(17, 20.5, lvl) + rng() * 2 + (sudden ? 1 : 0);
  // たまに枠を外す・ポストに当てる
  const wild = rng() < 0.1;
  if (wild) { ax = side * (3.5 + rng() * 0.9); h = 0.3 + rng() * 0.9; }
  return { tx: ax, ty: 0.3 + h * 2.2, speed, curve: (rng() - 0.5) * 0.5, wild, side: Math.sign(ax) || side };
}

// ---------------------------------------------------------------------------------------------
// 採点
/** ゴールしたときのコースの点（0..500）と呼び名。keeperX = そのときのキーパーの腰の x。 */
export function placementScore(cross) {
  const fx = Math.abs(cross.x) / GOAL.halfW;        // 0 中央 .. 1 ポスト
  const fy = clamp(cross.y / GOAL.h, 0, 1);          // 0 地面 .. 1 バー
  const corner = fx > 0.72;
  const top = fy > 0.68, bottom = fy < 0.2;
  let pts = Math.round((fx * 330 + (top ? 170 : bottom ? 60 : fy * 80)) / 10) * 10;
  pts = Math.min(500, pts);
  let label = '';
  if (corner && top) { label = 'TOP CORNER'; pts = 500; }
  else if (corner && bottom) { label = 'BOTTOM CORNER'; pts = Math.max(pts, 400); }
  else if (corner) label = 'SIDE NETTING';
  else if (top) label = 'UNDER THE BAR';
  return { pts, label };
}
export const speedScore = (ms) => Math.round(clamp((kmh(ms) - 60) * 8, 0, 480) / 10) * 10;

export const GRADES = {
  pk: [['S', 12000], ['A', 9000], ['B', 6500], ['C', 4000], ['D', 0]],
  fk: [['S', 9000], ['A', 7000], ['B', 5000], ['C', 2500], ['D', 0]],
};
export function gradeFor(mode, score) {
  for (const [g, min] of GRADES[mode] || GRADES.pk) if (score >= min) return g;
  return 'D';
}

/** フリーキックの 5 本（ボール位置と壁の人数）。 */
export const FK_SPOTS = [
  { x: 0, z: 18, wall: 4 },
  { x: -3.5, z: 20, wall: 4 },
  { x: 5.5, z: 21.5, wall: 4 },
  { x: -7, z: 23, wall: 4 },
  { x: 2, z: 27, wall: 5 },
];
/** フリーキックの的（四隅のパネル）。 */
export const FK_PANELS = [
  { id: 0, x: -3.0, y: 2.0, w: 1.2, h: 0.8 },
  { id: 1, x: 3.0, y: 2.0, w: 1.2, h: 0.8 },
  { id: 2, x: -3.0, y: 0.45, w: 1.2, h: 0.8 },
  { id: 3, x: 3.0, y: 0.45, w: 1.2, h: 0.8 },
];
export function panelHit(cross, alive) {
  for (const p of FK_PANELS) {
    if (!alive[p.id]) continue;
    if (Math.abs(cross.x - p.x) < p.w / 2 + BALL_R * 0.5 && Math.abs(cross.y - p.y) < p.h / 2 + BALL_R * 0.5) return p;
  }
  return null;
}
