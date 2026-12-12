// figure.js — procedural jointed characters (the player, the friends, the rope turners).
//
// A figure faces +z. Pose angles are "natural": positive = the usual direction of that joint.
//   leg.hip    thigh swings forward        leg.knee   shin folds back
//   leg.ankle  toes point down             leg.splay  leg opens sideways
//   arm.sx     upper arm swings forward    arm.sz     upper arm lifts sideways
//   arm.ry     upper arm turns outwards    arm.elbow  forearm folds up
import * as THREE from 'three';
import { makeShoe } from './shoes.js';

export const HIP_Y = 0.92;
const THIGH = 0.43, SHIN = 0.42, FOOT_H = 0.07, UPPER = 0.28, FORE = 0.25;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (t) => Math.min(1, Math.max(0, t));
const smooth = (t) => { t = clamp01(t); return t * t * (3 - 2 * t); };

const geoCache = new Map();
function cached(key, make) { if (!geoCache.has(key)) geoCache.set(key, make()); return geoCache.get(key); }
const limbGeo = (rTop, rBot, len) => cached(`l${rTop}:${rBot}:${len}`, () => new THREE.CylinderGeometry(rTop, rBot, len, 12, 1).translate(0, -len / 2, 0));
const ballGeo = (r) => cached(`b${r}`, () => new THREE.SphereGeometry(r, 18, 12));
const boxGeo = (w, h, d) => cached(`x${w}:${h}:${d}`, () => new THREE.BoxGeometry(w, h, d));

export function newPose() {
  return {
    y: 0, hipsY: HIP_Y, lean: 0, twist: 0, tilt: 0, headX: 0, headY: 0, yaw: 0,
    legs: [{ hip: 0, splay: 0, knee: 0, ankle: 0, roll: 0 }, { hip: 0, splay: 0, knee: 0, ankle: 0, roll: 0 }],
    arms: [{ sx: 0, sz: 0.08, ry: 0, elbow: 0.15 }, { sx: 0, sz: 0.08, ry: 0, elbow: 0.15 }],
    pony: 0,
  };
}
export function lerpPose(out, a, b, t) {
  for (const k of ['y', 'hipsY', 'lean', 'twist', 'tilt', 'headX', 'headY', 'yaw', 'pony']) out[k] = lerp(a[k], b[k], t);
  for (let s = 0; s < 2; s++) {
    for (const k of ['hip', 'splay', 'knee', 'ankle', 'roll']) out.legs[s][k] = lerp(a.legs[s][k], b.legs[s][k], t);
    for (const k of ['sx', 'sz', 'ry', 'elbow']) out.arms[s][k] = lerp(a.arms[s][k], b.arms[s][k], t);
  }
  return out;
}
export function copyPose(out, a) { return lerpPose(out, a, a, 0); }

/** Both feet flat on the floor with the knees bent by k: sets the legs and the hip height. */
function crouchLegs(P, k, splay = 0.03) {
  for (let s = 0; s < 2; s++) { const L = P.legs[s]; L.hip = k / 2; L.knee = k; L.ankle = -k / 2; L.splay = splay; }
  P.hipsY = THIGH * Math.cos(k / 2) + SHIN * Math.cos(k / 2) + FOOT_H;
}

/**
 * Tilt a planted foot the way the real foot tilts (real <-> virtual: the ORPHE CORE on the instep).
 * pitch: + heel up (toes down), - toes up [rad]; roll: the sole tips sideways [rad].
 * The knee bends a little more so the low edge of the sole stays on the floor instead of sinking into it.
 * Call after a standing pose (crouchLegs) has set the leg.
 */
export function poseFootTilt(P, s, pitch, roll = 0) {
  if (Math.abs(pitch) < 0.004 && Math.abs(roll) < 0.004) return P;
  const L = P.legs[s];
  const rise = (pitch > 0 ? 0.17 : 0.07) * Math.sin(Math.abs(pitch)) + 0.045 * Math.sin(Math.abs(roll));
  const c = Math.cos(L.knee / 2) - rise / (THIGH + SHIN);
  const k = 2 * Math.acos(Math.min(1, Math.max(0.6, c)));
  L.hip = k / 2; L.knee = k; L.ankle = -k / 2 + pitch; L.roll = roll;
  return P;
}

// ---------------------------------------------------------------- poses
export function poseStand(P, t, seed = 0) {
  const b = Math.sin(t * 1.7 + seed);
  crouchLegs(P, 0.08 + 0.02 * b, 0.05);
  P.y = 0; P.lean = 0.02; P.twist = 0; P.tilt = 0; P.headX = 0.02 * b; P.headY = 0; P.pony = 0;
  for (let s = 0; s < 2; s++) { const A = P.arms[s]; A.sx = 0.02 * b; A.sz = 0.1; A.ry = 0; A.elbow = 0.2; }
  return P;
}
/** Arms holding the rope handles. phase: rope phase, amp: 0 (still) .. 1 (turning). cross: 0..1 arms crossed. */
export function poseRopeArms(P, phase, amp = 1) {
  for (let s = 0; s < 2; s++) {
    const A = P.arms[s];
    A.sx = -0.12 + 0.07 * amp * Math.sin(phase);
    A.sz = 0.2;
    A.ry = 1.05;
    A.elbow = 1.12 + 0.13 * amp * Math.cos(phase);
  }
  return P;
}
/**
 * A rope jump. h: height of the feet above the floor [m], v: -1..1 (rising .. falling),
 * land: 0..1 landing squash, tuck: 0..1 knees up (high jumps).
 */
export function poseHop(P, h, v, land, tuck = 0) {
  const air = clamp01(h / 0.05);
  const k = 0.1 + 0.55 * land + (0.28 + 0.7 * tuck) * air * (1 - Math.abs(v) * 0.4);
  crouchLegs(P, k, 0.03);
  if (air > 0) {
    // in the air the hips do not sink with the knee bend: the feet come up instead
    P.hipsY = lerp(P.hipsY, HIP_Y - 0.01, air);
    for (let s = 0; s < 2; s++) { const L = P.legs[s]; L.ankle = lerp(L.ankle, 0.55 - 0.2 * tuck, air); L.hip = lerp(L.hip, k * 0.62, air); }
  }
  P.y = h;
  P.lean = 0.05 + 0.1 * land + 0.06 * tuck * air;
  P.headX = -0.04 - 0.05 * land;
  P.pony = -v * 0.5 * air + land * 0.5;
  return P;
}
/** Running on the spot (speed step). phi advances π per step; lift: 0..1. */
export function poseJog(P, phi, lift = 1, h = 0) {
  P.y = h + 0.035 * lift * Math.abs(Math.sin(phi));
  P.hipsY = HIP_Y - 0.03;
  for (let s = 0; s < 2; s++) {
    const p = phi + s * Math.PI;
    const up = Math.max(0, Math.sin(p));            // this leg is the one in the air
    const L = P.legs[s];
    L.hip = 0.12 + 0.75 * lift * up;
    L.knee = 0.25 + 1.25 * lift * up;
    L.ankle = -0.1 + 0.55 * up;
    L.splay = 0.03;
  }
  P.lean = 0.12; P.twist = 0.1 * lift * Math.sin(phi); P.headX = -0.08; P.pony = 0.3 * Math.sin(phi * 2);
  return P;
}
/** Bouncing on the beat and clapping. beat: 0..1 phase within a beat, hype: 0..1. */
export function poseClap(P, beat, hype = 0, seed = 0) {
  const bounce = Math.pow(Math.abs(Math.sin(Math.PI * beat)), 1.5);
  crouchLegs(P, 0.12 + 0.22 * (1 - bounce) * (0.5 + hype * 0.5), 0.07);
  P.y = 0.04 * hype * bounce;
  const clap = Math.pow(Math.max(0, Math.cos(Math.PI * 2 * (beat - 0.5))), 3);  // hands meet on the off-beat
  for (let s = 0; s < 2; s++) {
    const A = P.arms[s];
    A.sx = lerp(1.0, 1.15, clap) + 0.6 * hype * (0.5 + 0.5 * Math.sin(seed * 7 + s));
    A.sz = lerp(0.42, 0.02, clap);
    A.ry = lerp(0.2, -0.45, clap);
    A.elbow = lerp(1.2, 1.5, clap) - 0.5 * hype;
  }
  P.lean = 0.04; P.twist = 0.05 * Math.sin(seed + beat * 6.28); P.headX = -0.05 - 0.1 * hype; P.tilt = 0.03 * Math.sin(seed * 3 + beat * 3.14);
  P.pony = 0.3 * (0.5 - bounce);
  return P;
}
/** Arms up, jumping for joy. t: seconds. */
export function poseCheer(P, t, seed = 0) {
  const ph = (t * 2.3 + seed) % 1;
  const h = Math.max(0, Math.sin(Math.PI * ph)) * 0.16;
  crouchLegs(P, 0.12 + 0.4 * (1 - clamp01(h / 0.03)) * Math.abs(Math.cos(Math.PI * ph)), 0.08);
  if (h > 0.01) { P.hipsY = HIP_Y - 0.01; for (const L of P.legs) { L.ankle = 0.5; L.knee = 0.3; L.hip = 0.15; } }
  P.y = h;
  for (let s = 0; s < 2; s++) { const A = P.arms[s]; A.sx = 2.7 + 0.15 * Math.sin(t * 9 + s * 2 + seed); A.sz = 0.45; A.ry = 0; A.elbow = 0.25 + 0.2 * Math.sin(t * 9 + s); }
  P.lean = -0.06; P.headX = -0.22; P.twist = 0; P.tilt = 0; P.pony = Math.cos(Math.PI * ph) * 0.5;
  return P;
}
/** Finish pose: one fist up, the other on the hip, breathing. */
export function poseVictory(P, t) {
  const b = Math.sin(t * 3.2);
  crouchLegs(P, 0.1 + 0.03 * b, 0.12);
  P.y = 0; P.lean = -0.05; P.twist = 0.12; P.tilt = -0.03; P.headX = -0.16; P.headY = 0; P.pony = 0.1 * b;
  P.arms[1].sx = 2.85 + 0.04 * b; P.arms[1].sz = 0.28; P.arms[1].ry = 0; P.arms[1].elbow = 0.12;
  P.arms[0].sx = -0.25; P.arms[0].sz = 0.55; P.arms[0].ry = 0.4; P.arms[0].elbow = 1.5;
  return P;
}
/** Caught by the rope: a stagger. u: 0..1. */
export function poseStumble(P, u) {
  const w = Math.sin(Math.PI * clamp01(u));
  const wob = Math.sin(u * 14) * (1 - u);
  crouchLegs(P, 0.15 + 0.5 * w, 0.1);
  P.legs[0].hip += 0.5 * w; P.legs[0].knee += 0.7 * w; P.legs[0].ankle = 0.2 * w;
  P.y = 0; P.lean = 0.32 * w + 0.05 * wob; P.twist = 0.25 * wob; P.tilt = 0.12 * wob; P.headX = 0.2 * w;
  for (let s = 0; s < 2; s++) { const A = P.arms[s]; A.sx = 0.5 * w + 0.3 * wob * (s ? 1 : -1); A.sz = 0.3 + 0.75 * w; A.ry = 0.3; A.elbow = 0.5 + 0.4 * w; }
  P.pony = wob;
  return P;
}
/** Turning the long rope with the arm on the given side (0 = left). phase: rope phase. */
export function poseTurner(P, phase, side, effort = 1) {
  crouchLegs(P, 0.2 + 0.08 * Math.cos(phase), 0.16);
  const A = P.arms[side], B = P.arms[1 - side];
  // the hand draws a circle in front of the chest; the rope end follows it
  A.sx = 1.3 + 0.42 * effort * Math.cos(phase);
  A.sz = 0.1 - 0.38 * effort * Math.sin(phase) * (side ? -1 : 1) * -1;
  A.ry = 0; A.elbow = 0.3 + 0.2 * Math.sin(phase);
  B.sx = -0.2; B.sz = 0.3; B.ry = 0.3; B.elbow = 0.9;
  P.y = 0; P.lean = 0.1 + 0.05 * Math.cos(phase); P.twist = (side ? 1 : -1) * 0.12 * Math.sin(phase); P.tilt = 0; P.headX = -0.05; P.pony = 0.2 * Math.sin(phase);
  return P;
}

// ---------------------------------------------------------------- the figure
export const LOOKS = [
  { skin: 0xe7b895, top: 0xff5a4d, bottom: 0x1d2233, shoes: 0xf4f4f0, hair: 0x2a1c14, style: 'pony' },
  { skin: 0x9a6a4a, top: 0x35c8ff, bottom: 0x141821, shoes: 0xffd34d, hair: 0x120d0a, style: 'short' },
  { skin: 0xf0c9a8, top: 0xffd34d, bottom: 0x2b3350, shoes: 0xff5a4d, hair: 0x5a3418, style: 'bun' },
  { skin: 0x6b4630, top: 0xf2f2ee, bottom: 0x7a2bd1, shoes: 0x35c8ff, hair: 0x0c0a09, style: 'afro' },
  { skin: 0xd9a47f, top: 0xb06bff, bottom: 0x11141c, shoes: 0xf4f4f0, hair: 0x1a1512, style: 'cap', cap: 0xff5a4d },
  { skin: 0xf2d3b6, top: 0x2de0a5, bottom: 0x1d2233, shoes: 0xff8a3c, hair: 0xc9a25a, style: 'pony' },
  { skin: 0xb98562, top: 0xff8a3c, bottom: 0x10131a, shoes: 0xb6ff3c, hair: 0x100c0a, style: 'short' },
  { skin: 0xe2b08c, top: 0x4d7cff, bottom: 0xf2f2ee, shoes: 0x141821, hair: 0x3a2416, style: 'bun' },
];
export const PLAYER_LOOK = { skin: 0xe9bd9b, top: 0xb6ff3c, bottom: 0x10141f, shoes: 0xd6d7da, hair: 0x18120e, style: 'short', accent: 0x22e3ff, band: 0xb6ff3c, handles: true, hero: true };

export class Figure {
  constructor(look = {}) {
    const L = { skin: 0xd9a47f, top: 0x1560ff, bottom: 0x111318, shoes: 0xff4a1c, hair: 0x1c1410, style: 'short', accent: 0x22e3ff, ...look };
    this.look = L;
    const std = (color, roughness = 0.62, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });
    const mSkin = std(L.skin, 0.58), mTop = std(L.top, 0.72), mBottom = std(L.bottom, 0.7), mShoes = std(L.shoes, 0.42), mHair = std(L.hair, 0.85);
    const mSock = std(0xf4f4f0, 0.8), mSole = std(0x191b22, 0.6), mEye = std(0x0b0b10, 0.25);
    this.coreMat = new THREE.MeshStandardMaterial({ color: 0x06090c, roughness: 0.3, emissive: L.accent, emissiveIntensity: L.handles ? 2.2 : 0.9 });
    this.soleGlow = { value: new THREE.Color(0, 0, 0) };   // light along the soles of this figure's shoes (shoes.js)
    this.shoes = [];
    const add = (parent, geo, material, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => {
      const m = new THREE.Mesh(geo, material);
      m.position.set(x, y, z); m.scale.set(sx, sy, sz);
      m.castShadow = true;
      parent.add(m);
      return m;
    };
    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.body);
    this.hips = new THREE.Group();
    this.body.add(this.hips);
    add(this.hips, ballGeo(0.125), mBottom, 0, -0.02, 0, 1.22, 0.85, 0.92);
    this.torso = new THREE.Group();
    this.hips.add(this.torso);
    const chestGeo = cached('chest', () => new THREE.CapsuleGeometry(0.122, 0.24, 6, 16));
    add(this.torso, chestGeo, mTop, 0, 0.265, 0, 1.2, 1, 0.76);
    add(this.torso, limbGeo(0.044, 0.05, 0.09), mSkin, 0, 0.585, 0);
    this.head = new THREE.Group();
    this.head.position.set(0, 0.585, 0);
    this.torso.add(this.head);
    const R = 0.118;
    add(this.head, ballGeo(R), mSkin, 0, 0.115, 0.005, 0.93, 1.05, 0.98);
    add(this.head, ballGeo(0.014), mEye, -0.04, 0.125, 0.104, 1, 1.5, 0.6);
    add(this.head, ballGeo(0.014), mEye, 0.04, 0.125, 0.104, 1, 1.5, 0.6);
    add(this.head, ballGeo(0.022), mSkin, -0.108, 0.11, 0, 0.5, 1, 0.8);
    add(this.head, ballGeo(0.022), mSkin, 0.108, 0.11, 0, 0.5, 1, 0.8);
    const hairGeo = cached('hair', () => new THREE.SphereGeometry(R * 1.05, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.56));
    this.pony = null;
    if (L.style === 'afro') {
      add(this.head, ballGeo(R * 1.32), mHair, 0, 0.15, -0.02, 1, 0.95, 1);
    } else {
      const cap = add(this.head, hairGeo, L.style === 'cap' ? std(L.cap ?? 0xff5a4d, 0.6) : mHair, 0, 0.125, -0.004, 0.97, 1.08, 1.02);
      cap.rotation.x = -0.32;
      if (L.style === 'cap') {
        const visor = add(this.head, cached('visor', () => new THREE.CylinderGeometry(0.1, 0.1, 0.012, 16, 1, false, -Math.PI / 2, Math.PI)), std(L.cap ?? 0xff5a4d, 0.6), 0, 0.165, 0.075, 1, 1, 1.25);
        visor.rotation.x = 0.12;
        add(this.head, ballGeo(0.07), mHair, 0, 0.08, -0.07, 1.2, 0.9, 0.7);
      }
      if (L.style === 'bun') add(this.head, ballGeo(0.055), mHair, 0, 0.235, -0.07);
      if (L.style === 'pony') {
        this.pony = new THREE.Group();
        this.pony.position.set(0, 0.19, -0.1);
        this.head.add(this.pony);
        add(this.pony, ballGeo(0.03), std(L.top, 0.6), 0, 0, 0);
        const tail = add(this.pony, cached('tail', () => new THREE.CapsuleGeometry(0.036, 0.17, 4, 10).translate(0, -0.11, 0)), mHair, 0, 0, -0.01, 1, 1, 0.8);
        tail.rotation.x = -0.5;
      }
    }
    if (L.band) {
      const band = add(this.head, cached('band', () => new THREE.TorusGeometry(R * 0.97, 0.012, 6, 28)), new THREE.MeshStandardMaterial({ color: 0x0a0f08, emissive: L.band, emissiveIntensity: 1.6, roughness: 0.4 }), 0, 0.165, 0.002, 1, 1, 1.02);
      band.rotation.x = Math.PI / 2 - 0.2;
    }

    this.arms = [];
    this.legs = [];
    this.hands = [];
    this.feet = [];
    this.cores = [];
    for (const side of [-1, 1]) {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.19, 0.455, 0);
      this.torso.add(shoulder);
      add(shoulder, ballGeo(0.058), mTop);
      add(shoulder, limbGeo(0.047, 0.039, UPPER), mSkin);
      add(shoulder, limbGeo(0.055, 0.05, 0.13), mTop);
      const elbow = new THREE.Group();
      elbow.position.y = -UPPER;
      shoulder.add(elbow);
      add(elbow, ballGeo(0.039), mSkin);
      add(elbow, limbGeo(0.037, 0.028, FORE), mSkin);
      const hand = new THREE.Group();
      hand.position.y = -FORE - 0.03;
      elbow.add(hand);
      add(hand, ballGeo(0.042), mSkin, 0, 0, 0, 0.85, 1.1, 1);
      if (L.handles) {
        // rope handle: sticks out of the fist, pointing away from the body
        const h = add(hand, cached('handle', () => new THREE.CylinderGeometry(0.014, 0.017, 0.15, 10)), std(0x12151c, 0.4), 0, 0, 0.03);
        h.rotation.x = Math.PI / 2;
        const tip = new THREE.Group();
        tip.position.set(0, 0, 0.11);
        hand.add(tip);
        this.hands.push(tip);
      } else this.hands.push(hand);
      this.arms.push({ shoulder, elbow, side });

      const hip = new THREE.Group();
      hip.position.set(side * 0.088, -0.02, 0);
      this.hips.add(hip);
      add(hip, limbGeo(0.078, 0.055, THIGH), mSkin);
      add(hip, limbGeo(0.086, 0.074, 0.2), mBottom);
      const knee = new THREE.Group();
      knee.position.y = -THIGH;
      hip.add(knee);
      add(knee, ballGeo(0.054), mSkin);
      add(knee, limbGeo(0.051, 0.034, SHIN), mSkin);
      add(knee, limbGeo(0.04, 0.037, 0.11), mSock, 0, -SHIN + 0.12, 0);
      const ankle = new THREE.Group();
      ankle.position.y = -SHIN;
      knee.add(ankle);
      // the ORPHE shoe (shoes.js). The figure faces +z, so the foot at x < 0 is its own right foot.
      const orphe = makeShoe(side < 0 ? 'R' : 'L', { upper: L.shoes, glow: this.soleGlow, hero: !!L.hero, footH: FOOT_H });
      if (orphe) { ankle.add(orphe); this.shoes.push(orphe); } else {
        // the shared shoe model did not load: a plain shoe
        const shoe = add(ankle, cached('shoe', () => new THREE.CapsuleGeometry(0.046, 0.15, 5, 12).rotateX(Math.PI / 2)), mShoes, 0, -0.022, 0.055, 1, 0.82, 1);
        shoe.castShadow = true;
        add(ankle, boxGeo(0.088, 0.02, 0.25), mSole, 0, -0.058, 0.055);
      }
      // the ORPHE CORE on the instep
      const core = add(ankle, boxGeo(0.05, 0.016, 0.062), this.coreMat, 0, 0.022, 0.085);
      core.rotation.x = 0.28;
      this.cores.push(core);
      this.feet.push(ankle);
      this.legs.push({ hip, knee, ankle, side });
    }
    this.pose = newPose();
    this.apply();
  }

  apply(P = this.pose) {
    this.body.position.y = P.y;
    this.body.rotation.y = P.yaw;
    this.hips.position.y = P.hipsY;
    this.hips.rotation.y = P.twist * 0.4;
    this.torso.rotation.set(P.lean, P.twist * 0.6, P.tilt);
    this.head.rotation.set(P.headX, P.headY, 0);
    if (this.pony) this.pony.rotation.x = P.pony;
    for (let s = 0; s < 2; s++) {
      const L = this.legs[s], l = P.legs[s];
      L.hip.rotation.set(-l.hip, 0, L.side * l.splay);
      L.knee.rotation.x = l.knee;
      L.ankle.rotation.x = l.ankle;
      L.ankle.rotation.z = l.roll || 0;
      const A = this.arms[s], a = P.arms[s];
      A.shoulder.rotation.set(-a.sx, A.side * a.ry, A.side * a.sz, 'ZYX');
      A.elbow.rotation.x = -a.elbow;
    }
  }
  /** World position of a hand (0 = left, 1 = right). Call after the scene matrices are up to date. */
  handWorld(side, out) { return this.hands[side].getWorldPosition(out); }
  footWorld(side, out) { return this.feet[side].getWorldPosition(out); }
  setCoreGlow(v) { this.coreMat.emissiveIntensity = v; }
  /** Light along the soles: color (any brightness, only its hue is used) × k. */
  setSoleGlow(color, k = 1) {
    const mx = Math.max(color.r, color.g, color.b, 1e-4);
    this.soleGlow.value.setRGB(color.r / mx * k, color.g / mx * k, color.b / mx * k);
  }
}

export { lerp, smooth, clamp01 };
