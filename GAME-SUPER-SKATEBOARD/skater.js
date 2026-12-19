// skater.js — the rider and the board.
//
// A jointed figure posed every frame from a handful of numbers (pelvis height, lean, where the
// hands and feet are); legs and arms are solved with two-bone IK so the feet stay on the board
// whatever the board does. The board flips and pitches by itself; the feet follow its deck.
// Local frame: the board's nose points to -z, the rider stands sideways and faces +x
// (regular stance: left foot = front foot).
import * as THREE from 'three';
import { drawLogo, makeShoe, makeSoleMaterial } from './brand.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0), XA = V(1, 0, 0), ZA = V(0, 0, 1);
const DECK = 0.105;          // top of the deck above the ground
const ANKLE = 0.085;         // ankle above the sole
const FOOT_Z = 0.27;
const THIGH = 0.43, SHIN = 0.43, UPPER = 0.29, FORE = 0.27;

//            pelvis height / toe-side offset / forward lean / side lean / shoulder twist / hands [fwd, up, out] / feet lift
const POSES = {
  ride:   { ph: 0.80, px: 0.03, lean: 0.30, side: 0.00, twist: 0.45, aF: [0.10, -0.44, 0.20], aB: [0.16, -0.40, 0.24], fy: 0.00, look: 0.9 },
  fast:   { ph: 0.68, px: 0.06, lean: 0.52, side: -0.06, twist: 0.55, aF: [0.16, -0.36, 0.26], aB: [0.06, -0.30, 0.34], fy: 0.00, look: 0.9 },
  crouch: { ph: 0.50, px: 0.08, lean: 0.70, side: 0.00, twist: 0.35, aF: [0.26, -0.26, 0.30], aB: [0.22, -0.30, 0.32], fy: 0.00, look: 0.9 },
  air:    { ph: 0.52, px: 0.04, lean: 0.50, side: 0.00, twist: 0.40, aF: [0.06, 0.14, 0.50], aB: [0.00, 0.22, 0.50], fy: 0.00, look: 0.8 },
  flip:   { ph: 0.72, px: 0.02, lean: 0.34, side: 0.00, twist: 0.40, aF: [0.04, 0.22, 0.52], aB: [0.00, 0.28, 0.52], fy: 0.27, look: 0.5 },
  grind:  { ph: 0.60, px: 0.02, lean: 0.42, side: 0.00, twist: 0.30, aF: [0.02, 0.04, 0.60], aB: [0.02, 0.10, 0.60], fy: 0.00, look: 0.9 },
  push:   { ph: 0.74, px: 0.05, lean: 0.36, side: -0.10, twist: 1.05, aF: [0.22, -0.34, 0.16], aB: [-0.20, -0.36, 0.22], fy: 0.00, look: 0.5 },
  idle:   { ph: 0.86, px: 0.00, lean: 0.10, side: 0.00, twist: 0.70, aF: [0.04, -0.52, 0.12], aB: [0.04, -0.52, 0.12], fy: 0.00, look: 0.2 },
  win:    { ph: 0.86, px: 0.00, lean: 0.02, side: 0.00, twist: 1.10, aF: [0.08, 0.50, 0.22], aB: [0.08, 0.50, 0.22], fy: 0.00, look: 0.3 },
  bail:   { ph: 0.30, px: 0.00, lean: 0.20, side: 0.00, twist: 0.20, aF: [0.30, 0.30, 0.30], aB: [0.30, 0.20, 0.40], fy: 0.00, look: 0.0 },
};
const KEYS = ['ph', 'px', 'lean', 'side', 'twist', 'fy', 'look'];

const SHOE_LEN = 0.32;       // the ORPHE shoe on the rider's feet (the shared model is 1.0 long)

/** The graphic under the deck: the street's cyan-to-lime gradient with the ORPHE logo down the middle. */
function deckTexture() {
  const W = 256, H = 1024;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, '#22e3ff'); gr.addColorStop(0.5, '#3a6bff'); gr.addColorStop(1, '#b6ff3c');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(4,6,15,0.9)';
  for (let i = 0; i < 7; i++) { const y = i * 140; g.beginPath(); g.moveTo(0, 120 + y); g.lineTo(W, 40 + y); g.lineTo(W, 80 + y); g.lineTo(0, 160 + y); g.fill(); }
  // a dark panel between the trucks so the logo reads at a glance when the board flips
  g.fillStyle = 'rgba(4,6,15,0.94)'; g.fillRect(0, 232, W, 560);
  g.fillStyle = 'rgba(255,255,255,0.85)'; g.fillRect(0, 232, W, 5); g.fillRect(0, 787, W, 5);
  drawLogo(g, W / 2, H / 2, 470, { part: 'full', color: '#ffffff', rotate: -Math.PI / 2 });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}
function gripTexture() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#15161b'; g.fillRect(0, 0, 64, 256);
  for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.09})`; g.fillRect(Math.random() * 64, Math.random() * 256, 1, 1); }
  g.fillStyle = '#b6ff3c'; g.fillRect(27, 0, 10, 256);
  g.fillStyle = '#15161b'; g.fillRect(0, 96, 64, 5);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function blobTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(0,0,0,0.75)'); gr.addColorStop(0.6, 'rgba(0,0,0,0.3)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/** The skateboard: deck (grip on top, graphic underneath), trucks, glowing wheels. Nose toward -z, deck top at y = DECK. */
export function buildBoard({ low = false } = {}) {
  const board = new THREE.Group();
  const deckGeo = new THREE.BoxGeometry(0.205, 0.013, 0.8, 2, 1, 14);
  {
    const p = deckGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const z = p.getZ(i), x = p.getX(i);
      const k = Math.max(0, Math.abs(z) - 0.27);
      p.setY(i, p.getY(i) + k * k * 3.2 + x * x * 0.5);                 // kicked nose and tail, a little concave
      if (Math.abs(z) > 0.34) p.setX(i, x * (1 - (Math.abs(z) - 0.34) * 5.5));   // rounded ends
    }
    deckGeo.computeVertexNormals();
  }
  const graphic = deckTexture();
  const mWood = new THREE.MeshStandardMaterial({ color: 0xc9a36a, roughness: 0.6 });
  const mGrip = new THREE.MeshStandardMaterial({ map: gripTexture(), roughness: 0.95 });
  const mGraphic = new THREE.MeshStandardMaterial({ map: graphic, roughness: 0.4, emissive: 0xffffff, emissiveMap: graphic, emissiveIntensity: 0.55 });
  const deck = new THREE.Mesh(deckGeo, [mWood, mWood, mGrip, mGraphic, mWood, mWood]);
  deck.castShadow = !low;
  deck.position.y = DECK - 0.0065;
  board.add(deck);
  const mTruck = new THREE.MeshStandardMaterial({ color: 0xb8bec8, metalness: 0.8, roughness: 0.3 });
  const mWheel = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 2.3, 2.7) });
  for (const z of [-0.24, 0.24]) {
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.03, 0.05), mTruck); t.position.set(0, DECK - 0.035, z); board.add(t);
    for (const x of [-0.1, 0.1]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.036, 14), mWheel);
      w.rotation.z = Math.PI / 2; w.position.set(x, 0.03, z); board.add(w);
    }
  }
  return { board, deck, graphic };
}

export function createSkater({ scene, low = false }) {
  const root = new THREE.Group();        // on the ground under the board: slope and banking
  const spinG = new THREE.Group();       // heading (spins, switch stance, boardslide)
  const body = new THREE.Group();        // everything of the rider; origin at the pelvis
  const { board, graphic } = buildBoard({ low });
  root.add(spinG); spinG.add(body, board);
  scene.add(root);

  // ---------------------------------------------------------------- materials
  const mHood = new THREE.MeshStandardMaterial({ color: 0xf1f3f8, roughness: 0.85 });
  const mPants = new THREE.MeshStandardMaterial({ color: 0x1b2140, roughness: 0.8 });
  const mSkin = new THREE.MeshStandardMaterial({ color: 0xd9a47f, roughness: 0.6 });
  const mShoe = new THREE.MeshStandardMaterial({ color: 0xf6f6f2, roughness: 0.5 });
  const mSole = new THREE.MeshStandardMaterial({ color: 0x23252c, roughness: 0.7 });
  const mHelmet = new THREE.MeshStandardMaterial({ color: 0xb6ff3c, roughness: 0.35, emissive: 0x2c4a00 });
  const mAccent = new THREE.MeshStandardMaterial({ color: 0xff3d6e, roughness: 0.7 });
  const coreMats = [0, 1].map(() => new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 1.6, 2.0) }));

  const cast = (m) => { m.castShadow = !low; return m; };
  const limb = (rA, rB, mat) => { const m = cast(new THREE.Mesh(new THREE.CylinderGeometry(rB, rA, 1, 10), mat)); body.add(m); return m; };
  const ball = (r, mat, sy = 1) => { const m = cast(new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), mat)); m.scale.y = sy; body.add(m); return m; };

  const torso = limb(0.165, 0.205, mHood);
  const hips = ball(0.175, mPants, 0.8);
  const chest = ball(0.212, mHood, 0.82);
  const hood = ball(0.13, mHood, 0.8);
  const neck = limb(0.05, 0.05, mSkin);
  const head = ball(0.118, mSkin, 1.06);
  const helmet = cast(new THREE.Mesh(new THREE.SphereGeometry(0.132, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), mHelmet));
  const brim = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.014, 0.1), mHelmet);
  brim.position.set(0, 0.03, -0.14); helmet.add(brim);
  // dark glasses under the brim: they show which way the rider is looking
  const shades = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.04, 0.07), new THREE.MeshStandardMaterial({ color: 0x0b0d14, roughness: 0.2, metalness: 0.4 }));
  shades.position.set(0, -0.03, -0.085); helmet.add(shades);
  body.add(helmet);
  const pocket = cast(new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.05, 0.2), mAccent)); body.add(pocket);

  const legs = [0, 1].map(() => ({ thigh: limb(0.092, 0.072, mPants), shin: limb(0.07, 0.056, mPants), knee: ball(0.073, mPants) }));
  const arms = [0, 1].map(() => ({ upper: limb(0.062, 0.052, mHood), fore: limb(0.052, 0.045, mHood), elbow: ball(0.054, mHood), hand: ball(0.052, mSkin), sh: ball(0.075, mHood) }));
  // The feet wear ORPHE shoes (the shared CG model). Regular stance: front foot (0) = left, back foot (1) = right;
  // goofy mirrors the whole rider, which turns the left shoe into a right one by itself.
  // The sole is a second material so it can light up, like the CORE on the instep, when that foot's sensor fires.
  const soleMats = [0, 1].map(() => makeSoleMaterial());
  const shoes = [0, 1].map((i) => {
    const g = new THREE.Group();
    const orphe = makeShoe(i === 0 ? 'L' : 'R', { upper: mShoe, sole: soleMats[i], cast: !low });
    if (orphe) {
      // model: toe +z, sole y = 0, centred. Here the toe points to +x and the ankle sits over the heel half.
      orphe.scale.setScalar(SHOE_LEN); orphe.rotation.y = Math.PI / 2; orphe.position.set(0.065, 0, 0);
      g.add(orphe);
    } else {
      // fallback (shared model not loaded): the plain boxy sneaker
      const up = cast(new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.075, 0.1), mShoe)); up.position.set(0.045, 0.058, 0);
      const toe = cast(new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), mShoe)); toe.scale.set(1.3, 0.72, 0.96); toe.position.set(0.16, 0.05, 0);
      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.022, 0.108), mSole); sole.position.set(0.055, 0.011, 0);
      g.add(up, toe, sole);
    }
    const cuff = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.06, 0.06, 10), mPants)); cuff.position.set(-0.01, 0.11, 0);
    // the ORPHE CORE on the instep: lights up when that foot's sensor fires
    const core = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.022, 0.05), coreMats[i]);
    if (orphe) { core.position.set(0.1, 0.112, 0); core.rotation.z = -0.36; } else { core.position.set(0.09, 0.105, 0); core.rotation.z = -0.25; }
    g.add(cuff, core);
    body.add(g);
    return g;
  });

  // ---------------------------------------------------------------- the board (built by buildBoard above)
  const under = new THREE.PointLight(0x35d8ff, 5, 4.5, 1.8);
  under.position.set(0, 0.25, 0);
  spinG.add(under);

  const blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  blob.rotation.x = -Math.PI / 2; blob.renderOrder = 3;
  scene.add(blob);

  // ---------------------------------------------------------------- posing
  const cur = { ...POSES.idle, aF: [...POSES.idle.aF], aB: [...POSES.idle.aB] };
  function toward(name, k) {
    const p = POSES[name];
    for (const key of KEYS) cur[key] += (p[key] - cur[key]) * k;
    for (let i = 0; i < 3; i++) { cur.aF[i] += (p.aF[i] - cur.aF[i]) * k; cur.aB[i] += (p.aB[i] - cur.aB[i]) * k; }
  }
  const _d = V(), _p = V(), _m = V();
  function setLimb(m, a, b) {
    _d.subVectors(b, a); const len = _d.length() || 1e-4;
    m.position.addVectors(a, b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(UP, _d.multiplyScalar(1 / len));
    m.scale.set(1, len, 1);
  }
  /** Two-bone IK: the middle joint between a and t (t is pulled in if out of reach). */
  function ik2(a, t, l1, l2, pole, out) {
    _d.subVectors(t, a); let d = _d.length() || 1e-4;
    const max = l1 + l2 - 0.002;
    _d.multiplyScalar(1 / d);
    if (d > max) { d = max; t.copy(a).addScaledVector(_d, d); }
    const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
    const h = Math.sqrt(Math.max(0, l1 * l1 - along * along));
    _p.copy(pole).addScaledVector(_d, -pole.dot(_d));
    if (_p.lengthSq() < 1e-6) _p.set(1, 0, 0);
    _p.normalize();
    out.copy(a).addScaledVector(_d, along).addScaledVector(_p, h);
  }

  let time = 0, pushT = -1, pushFoot = 1, squash = 0, popT = 9, slideYaw = 0, bank = 0, slopeS = 0, armWave = 0, flipSpin = 0;
  const flash = [0, 0];
  const qYaw = new THREE.Quaternion(), qInv = new THREE.Quaternion(), qPitch = new THREE.Quaternion(), qFeet = new THREE.Quaternion(), qRoll = new THREE.Quaternion();
  const P = V(), C = V(), F = V(), L = V(), dir = V(), hip = V(), knee = V(), ankle = V(), sh = V(), el = V(), hand = V(), pole = V(), H = V();
  const footBase = [V(), V()];

  /**
   * v: { x, y, z, groundY, yaw, mode, speed, lean, slope, crouch, idle, win,
   *      air: { vy, t, flipping, flipAngle, drop } | null, grind: { bal, slide } | null, bailT }
   */
  function update(dt, v) {
    time += dt;
    const k = (r) => 1 - Math.exp(-dt * r);
    squash = Math.max(0, squash - dt * 3.2);
    popT += dt;
    for (let i = 0; i < 2; i++) {
      flash[i] = Math.max(0, flash[i] - dt * 3.5);
      coreMats[i].color.setRGB(0.3 + flash[i] * 5, 1.6 + flash[i] * 5, 2.0 + flash[i] * 3);
      soleMats[i].emissiveIntensity = 0.22 + flash[i] * 2.6;      // the sole lights up with the CORE
    }

    // ---- which pose
    const bailing = v.mode === 'bail';
    let pose = 'ride', rate = 12;
    if (bailing) { pose = 'bail'; rate = 14; }
    else if (v.win) { pose = 'win'; rate = 6; }
    else if (v.idle) { pose = 'idle'; rate = 6; }
    else if (v.mode === 'air') {
      pose = v.air && v.air.flipping ? 'flip' : (v.air && v.air.drop ? 'ride' : 'air'); rate = 16;
      if (popT < 0.1) { pose = 'ride'; rate = 30; }          // the legs snap straight at the pop
    } else if (v.mode === 'grind') { pose = 'grind'; rate = 14; }
    else if (v.crouch || squash > 0.35) { pose = 'crouch'; rate = 22; }
    else if (pushT >= 0) { pose = 'push'; rate = 18; }
    else if (v.speed > 9.5) { pose = 'fast'; rate = 6; }
    toward(pose, k(rate));
    if (pushT >= 0) { pushT += dt / 0.4; if (pushT >= 1) pushT = -1; }

    // ---- root: position, slope, banking, heading
    root.position.set(v.x, v.y, v.z);
    slopeS += ((v.mode === 'air' || bailing ? 0 : v.slope) - slopeS) * k(16);
    const grindLean = v.grind ? v.grind.bal : 0;
    bank += ((v.mode === 'grind' ? -grindLean * 0.4 : -v.lean * 0.2) - bank) * k(9);
    root.rotation.set(Math.atan(slopeS), 0, bank);
    slideYaw += ((v.grind && v.grind.slide ? Math.PI / 2 : 0) - slideYaw) * k(14);
    const yaw = v.yaw + slideYaw;
    spinG.rotation.y = yaw;

    // ---- the board: pitch about the street's x axis whatever the heading, flip about its own long axis
    let pitch = 0, lift = 0;
    if (v.mode === 'air' && v.air && !v.air.drop) {
      pitch = Math.max(-0.22, Math.min(0.55, v.air.vy * 0.13)) * Math.min(1, v.air.t * 14);
      lift = 0.04;
    }
    if (v.crouch && v.mode === 'ground') pitch = 0.0;
    qYaw.setFromAxisAngle(UP, yaw); qInv.copy(qYaw).invert();
    qPitch.setFromAxisAngle(XA, pitch);
    qFeet.copy(qInv).multiply(qPitch).multiply(qYaw);
    const flipAngle = v.air ? v.air.flipAngle : 0;
    flipSpin = flipAngle;
    qRoll.setFromAxisAngle(ZA, flipSpin);
    if (!bailing) {
      board.quaternion.copy(qFeet).multiply(qRoll);
      board.position.set(0, lift + (v.air && v.air.flipping ? 0.05 : 0), 0);
    } else {
      // the board shoots away, tumbling, and comes back when the rider is up again
      const t = v.bailT, out = Math.min(1, t / 0.4), back = Math.max(0, (t - 0.95) / 0.3);
      const away = out * (1 - Math.min(1, back));
      board.position.set(1.5 * away, 0.25 * Math.sin(Math.min(1, t / 0.5) * Math.PI) , -1.2 * away);
      board.rotation.set(t * 9 * (1 - back), t * 5 * (1 - back), t * 13 * (1 - back));
    }

    // ---- joints (pelvis space)
    const bob = v.mode === 'ground' && !v.idle ? Math.sin(time * 9) * 0.006 * Math.min(1, v.speed / 6) : Math.sin(time * 1.8) * 0.008;
    const ph = cur.ph - squash * 0.2 + bob;
    P.set(cur.px, DECK + ph + (v.mode === 'air' ? lift : 0), 0);
    for (let i = 0; i < 2; i++) {
      // where the board's deck is under each foot
      footBase[i].set(0, DECK + ANKLE, i === 0 ? -FOOT_Z : FOOT_Z).applyQuaternion(qFeet);
      footBase[i].y += board.position.y + cur.fy * (i === 0 ? 1 : 0.85);
    }
    if (bailing) {
      const t = v.bailT, down = Math.min(1, t / 0.35), up = Math.max(0, Math.min(1, (t - 0.85) / 0.4));
      const e = down * (1 - up);
      body.position.set(0, DECK + 0.8 - 0.55 * e + 0.25 * Math.sin(Math.min(1, t / 0.45) * Math.PI), -0.5 * e);
      body.rotation.set(-1.45 * e - Math.sin(t * 7) * 0.12 * e, 0.5 * e, 0.3 * e);
    } else {
      body.position.copy(P);
      body.rotation.set(0, 0, 0);
    }

    // torso
    const lean = cur.lean + squash * 0.2, side = cur.side + (v.mode === 'grind' ? 0 : 0);
    dir.set(Math.sin(lean), Math.cos(lean), Math.sin(side)).normalize();
    C.copy(dir).multiplyScalar(0.5);
    const tw = cur.twist;
    F.set(Math.cos(tw), 0, -Math.sin(tw));      // where the chest faces
    L.set(-Math.sin(tw), 0, -Math.cos(tw));     // toward the front (left) shoulder
    _m.set(0, 0, 0);
    setLimb(torso, _m, C);
    hips.position.set(0, 0, 0);
    chest.position.copy(C).addScaledVector(dir, -0.04);
    pocket.position.copy(dir).multiplyScalar(0.36).addScaledVector(F, 0.2);
    pocket.quaternion.setFromUnitVectors(XA, F);
    hood.position.copy(C).addScaledVector(dir, 0.05).addScaledVector(F, -0.15);
    H.copy(C).addScaledVector(dir, 0.27).addScaledVector(F, 0.03);
    _m.copy(C).addScaledVector(dir, 0.1);
    setLimb(neck, _m, H);
    head.position.copy(H);
    helmet.position.copy(H).addScaledVector(dir, 0.02);
    // the head looks down the street (toward -z in the world), so undo the heading
    const lookYaw = -yaw * cur.look + (1 - cur.look) * (Math.PI / 2 - tw) * -1 + Math.PI * 0;
    helmet.rotation.set(-0.15, cur.look > 0.4 ? -yaw : -(tw - Math.PI / 2) , 0);
    void lookYaw;

    // legs
    for (let i = 0; i < 2; i++) {
      const sgn = i === 0 ? -1 : 1;
      hip.set(0, -0.04, sgn * 0.105);
      if (bailing) ankle.set(0.25 + i * 0.25, -0.55 + i * 0.2 + Math.sin(time * 9 + i * 2) * 0.12, sgn * 0.3);
      else {
        ankle.copy(footBase[i]);
        if (pushT >= 0 && i === pushFoot) {
          // the pushing foot: down beside the board, sweeps back, comes home
          const w = Math.min(1, pushT / 0.18) * Math.min(1, (1 - pushT) / 0.22);
          _m.set(0.3, ANKLE + 0.01 + (1 - w) * 0.12, -0.2 + pushT * 0.95);
          ankle.lerp(_m, w);
        }
        if (v.idle || v.win) { if (i === 1) { ankle.set(0.34, ANKLE, 0.16); } }     // one foot on the ground at the start line
        ankle.sub(P);
      }
      pole.set(1, 0.1, sgn * 0.45);
      ik2(hip, ankle, THIGH, SHIN, pole, knee);
      setLimb(legs[i].thigh, hip, knee);
      setLimb(legs[i].shin, knee, ankle);
      legs[i].knee.position.copy(knee);
      const shoe = shoes[i];
      shoe.position.copy(ankle); shoe.position.y -= ANKLE;
      if (bailing) shoe.rotation.set(0, 0, -0.6);
      else if (pushT >= 0 && i === pushFoot) shoe.quaternion.setFromAxisAngle(UP, Math.PI / 2 * Math.min(1, pushT * 5) * Math.min(1, (1 - pushT) * 5));
      else if (cur.fy > 0.04) shoe.rotation.set(0, 0, -0.25);
      else shoe.quaternion.copy(qFeet);
    }

    // arms
    armWave += dt * (v.mode === 'grind' ? 9 : v.win ? 7 : 3);
    for (let i = 0; i < 2; i++) {
      const sgn = i === 0 ? 1 : -1, a = i === 0 ? cur.aF : cur.aB;
      sh.copy(C).addScaledVector(L, sgn * 0.2).addScaledVector(dir, 0.04);
      let wob = 0, wobUp = 0;
      if (v.mode === 'grind') { wob = Math.sin(armWave + i * 2) * 0.06; wobUp = grindLean * sgn * 0.28; }
      if (v.win) wobUp = Math.sin(armWave + i * 1.3) * 0.12;
      if (v.mode === 'air') wobUp = Math.sin(armWave * 2 + i) * 0.03;
      hand.copy(sh).addScaledVector(F, a[0] + wob).addScaledVector(UP, a[1] + wobUp).addScaledVector(L, sgn * a[2]);
      pole.copy(UP).multiplyScalar(-1).addScaledVector(F, -0.6).addScaledVector(L, sgn * 0.5);
      ik2(sh, hand, UPPER, FORE, pole, el);
      setLimb(arms[i].upper, sh, el);
      setLimb(arms[i].fore, el, hand);
      arms[i].elbow.position.copy(el); arms[i].hand.position.copy(hand); arms[i].sh.position.copy(sh);
    }

    // ---- light under the board and the blob shadow
    under.intensity = v.idle ? 3 : 5 + Math.min(4, v.speed * 0.3);
    const hgt = Math.max(0, v.y - v.groundY);
    blob.position.set(v.x, v.groundY + 0.015, v.z);
    const bs = 1.15 + hgt * 0.5;
    blob.scale.set(bs, bs * 1.25, 1);
    blob.material.opacity = Math.max(0.12, 0.85 - hgt * 0.45) * (low ? 1 : 0.65);
  }

  return {
    root, body, board,
    update,
    push(foot = 1) { pushT = 0; pushFoot = 1; flash[foot ? 1 : 0] = 1; },
    pop() { popT = 0; squash = 0; },
    land(hard = 3) { squash = Math.min(1, 0.45 + hard * 0.09); },
    flashFoot(i, v = 1) { flash[i ? 1 : 0] = v; },
    /** 1 = regular, -1 = goofy (the whole rider is mirrored). The deck graphic is flipped back so the logo never reads mirrored. */
    setMirror(m) {
      root.scale.x = m < 0 ? -1 : 1;
      graphic.repeat.x = m < 0 ? -1 : 1; graphic.offset.x = m < 0 ? 1 : 0;
    },
    /** World position of a point on the rider, for the camera and the effects. */
    chestWorld(out) { return out.copy(C).applyMatrix4(body.matrixWorld); },
  };
}
