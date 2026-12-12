// fx.js — HDR post-processing and particles (landing dust, rope sparks, confetti, fireworks, motes).
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';

const FinalShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 }, uSpeed: { value: 0 }, uHit: { value: 0 }, uFlash: { value: 0 }, uGold: { value: 0 },
    uFade: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) },
  },
  vertexShader: VERT,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform float uTime, uSpeed, uHit, uFlash, uGold, uFade;
    uniform vec2 uRes;
    varying vec2 vUv;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec2 c = vUv - 0.5;
      float r = length(c * vec2(uRes.x / uRes.y, 1.0));
      // radial streaks at the edge of the frame when the rope is flying
      float blur = (uSpeed * 0.035 + uHit * 0.03) * smoothstep(0.15, 0.9, r);
      vec3 col = vec3(0.0); float tot = 0.0;
      for (int i = 0; i < 6; i++) {
        float t = float(i) / 5.0;
        float w = 1.0 - t * 0.5;
        col += texture2D(tDiffuse, 0.5 + c * (1.0 - blur * t)).rgb * w;
        tot += w;
      }
      col /= tot;
      float ab = (0.0010 + uSpeed * 0.0012 + uHit * 0.010) * r;
      col.r = mix(col.r, texture2D(tDiffuse, 0.5 + c * (1.0 + ab)).r, 0.6);
      col.b = mix(col.b, texture2D(tDiffuse, 0.5 + c * (1.0 - ab)).b, 0.6);
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(lum), col, 1.12);
      // dusk grade: cool shadows, warm highlights
      col *= mix(vec3(0.93, 0.95, 1.10), vec3(1.06, 1.0, 0.93), smoothstep(0.0, 0.7, lum));
      float vig = 1.0 - smoothstep(0.35, 1.1, r);
      col *= mix(1.0, vig, 0.55);
      col += vec3(0.95, 0.08, 0.12) * uHit * smoothstep(0.35, 1.0, r) * 0.8;
      col += vec3(1.0, 0.8, 0.35) * uGold * smoothstep(0.25, 1.0, r) * 0.5;
      col += vec3(uFlash);
      col *= 1.0 - uFade;
      col += (hash(vUv * uRes + fract(uTime) * 100.0) - 0.5) * 0.022 * (0.4 + lum);
      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }`,
};
const SanitizeShader = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: VERT,
  fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb; if (!(c.r >= 0.0 && c.g >= 0.0 && c.b >= 0.0)) c = vec3(0.0); gl_FragColor = vec4(min(c, vec3(40.0)), 1.0); }',
};

export function createFx({ renderer, scene, camera, quality = 'high' }) {
  const low = quality === 'low';
  let time = 0;
  let composer = null, U = { uFlash: { value: 0 }, uHit: { value: 0 }, uSpeed: { value: 0 }, uFade: { value: 0 }, uGold: { value: 0 }, uTime: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) } };
  if (!low) {
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    composer = new EffectComposer(renderer, rt);
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(new ShaderPass(SanitizeShader));
    composer.addPass(new UnrealBloomPass(new THREE.Vector2(4, 4), 0.44, 0.6, 1.0));
    const finalPass = new ShaderPass(FinalShader);
    composer.addPass(finalPass);
    composer.addPass(new OutputPass());
    U = finalPass.uniforms;
  }

  // ---------------------------------------------------------------- additive point particles
  const MAX = low ? 1500 : 4500;
  const sp = {
    pos: new Float32Array(MAX * 3), col: new Float32Array(MAX * 3), size: new Float32Array(MAX),
    vel: new Float32Array(MAX * 3), base: new Float32Array(MAX * 3),
    life: new Float32Array(MAX), max: new Float32Array(MAX), drag: new Float32Array(MAX), grav: new Float32Array(MAX),
    bsize: new Float32Array(MAX), grow: new Float32Array(MAX), twinkle: new Float32Array(MAX), next: 0,
  };
  const spGeo = new THREE.BufferGeometry();
  spGeo.setAttribute('position', new THREE.BufferAttribute(sp.pos, 3).setUsage(THREE.DynamicDrawUsage));
  spGeo.setAttribute('aColor', new THREE.BufferAttribute(sp.col, 3).setUsage(THREE.DynamicDrawUsage));
  spGeo.setAttribute('aSize', new THREE.BufferAttribute(sp.size, 1).setUsage(THREE.DynamicDrawUsage));
  const pointUniforms = { uScale: { value: 500 } };
  const pointShader = {
    uniforms: pointUniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: /* glsl */`
      attribute float aSize; attribute vec3 aColor; uniform float uScale; varying vec3 vColor;
      void main() {
        vColor = aColor;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = aSize > 0.0 ? max(1.5, aSize * uScale / -mv.z) : 0.0;
      }`,
    fragmentShader: 'varying vec3 vColor; void main(){ float a = 1.0 - smoothstep(0.0, 0.5, length(gl_PointCoord - 0.5)); gl_FragColor = vec4(vColor * a * a, 1.0); }',
  };
  const sparks = new THREE.Points(spGeo, new THREE.ShaderMaterial(pointShader));
  sparks.frustumCulled = false; sparks.renderOrder = 6;
  scene.add(sparks);
  function spark(x, y, z, vx, vy, vz, r, g, b, life, size, drag = 1, grav = 9.8, twinkle = 0, grow = 0) {
    const i = sp.next; sp.next = (sp.next + 1) % MAX;
    sp.pos[i * 3] = x; sp.pos[i * 3 + 1] = y; sp.pos[i * 3 + 2] = z;
    sp.vel[i * 3] = vx; sp.vel[i * 3 + 1] = vy; sp.vel[i * 3 + 2] = vz;
    sp.base[i * 3] = r; sp.base[i * 3 + 1] = g; sp.base[i * 3 + 2] = b;
    sp.life[i] = life; sp.max[i] = life; sp.bsize[i] = size; sp.drag[i] = drag; sp.grav[i] = grav; sp.twinkle[i] = twinkle; sp.grow[i] = grow;
  }
  function updateSparks(dt, t) {
    for (let i = 0; i < MAX; i++) {
      if (sp.life[i] <= 0) { if (sp.size[i] !== 0) sp.size[i] = 0; continue; }
      sp.life[i] -= dt;
      const k = Math.max(0, 1 - sp.drag[i] * dt);
      const j = i * 3;
      sp.vel[j] *= k; sp.vel[j + 1] = sp.vel[j + 1] * k - sp.grav[i] * dt; sp.vel[j + 2] *= k;
      sp.pos[j] += sp.vel[j] * dt; sp.pos[j + 1] += sp.vel[j + 1] * dt; sp.pos[j + 2] += sp.vel[j + 2] * dt;
      if (sp.pos[j + 1] < 0.01 && sp.grav[i] > 0) { sp.pos[j + 1] = 0.01; sp.vel[j + 1] *= -0.35; }
      const f = Math.max(0, sp.life[i] / sp.max[i]);
      let a = f * f * (3 - 2 * f);
      if (sp.twinkle[i] > 0) a *= 0.35 + 0.65 * Math.abs(Math.sin(t * 38 * sp.twinkle[i] + i));
      sp.col[j] = sp.base[j] * a; sp.col[j + 1] = sp.base[j + 1] * a; sp.col[j + 2] = sp.base[j + 2] * a;
      sp.size[i] = sp.life[i] > 0 ? sp.bsize[i] * (sp.grow[i] > 0 ? 1 + sp.grow[i] * (1 - f) : 0.45 + 0.55 * f) : 0;
    }
    spGeo.attributes.position.needsUpdate = true;
    spGeo.attributes.aColor.needsUpdate = true;
    spGeo.attributes.aSize.needsUpdate = true;
  }

  // fireworks over the skyline
  const shells = [];
  const FW_COLORS = [[1.0, 0.82, 0.3], [0.2, 0.9, 1.0], [1.0, 0.3, 0.5], [0.7, 1.0, 0.25], [0.8, 0.5, 1.0], [1.0, 1.0, 1.0]];
  const api = { onFireworkBurst: null };
  function burst(x, y, z, color, scale = 1) {
    const n = low ? 70 : 170;
    const speed = (13 + Math.random() * 8) * scale;
    for (let i = 0; i < n; i++) {
      const th = Math.acos(2 * Math.random() - 1), ph = Math.random() * Math.PI * 2;
      const s = speed * (0.82 + Math.random() * 0.3);
      const c = Math.random() < 0.18 ? [1, 1, 1] : color;
      spark(x, y, z, Math.sin(th) * Math.cos(ph) * s, Math.cos(th) * s, Math.sin(th) * Math.sin(ph) * s,
        c[0] * 5, c[1] * 5, c[2] * 5, 1.4 + Math.random() * 1.1, 1.3 * scale, 1.25, 3.2, Math.random() < 0.3 ? 1 : 0);
    }
    if (api.onFireworkBurst) api.onFireworkBurst(x, y, z);
  }
  function updatePyro(dt) {
    for (let i = shells.length - 1; i >= 0; i--) {
      const s = shells[i];
      s.vy -= 11 * dt; s.y += s.vy * dt; s.x += s.vx * dt;
      spark(s.x, s.y, s.z, (Math.random() - 0.5) * 1.5, -2, (Math.random() - 0.5) * 1.5, 3.5, 2.6, 1.4, 0.5, 0.7, 1, 2);
      if (s.vy < 3) { burst(s.x, s.y, s.z, s.color, s.scale); shells.splice(i, 1); }
    }
  }

  // ---------------------------------------------------------------- confetti
  const CN = low ? 250 : 800;
  const confetti = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.06, 0.11),
    new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.4, metalness: 0.15, emissive: 0xffffff, emissiveIntensity: 0.12 }),
    CN,
  );
  confetti.frustumCulled = false;
  confetti.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const cf = { pos: new Float32Array(CN * 3), vel: new Float32Array(CN * 3), axis: new Float32Array(CN * 3), ang: new Float32Array(CN), spin: new Float32Array(CN), life: new Float32Array(CN), seed: new Float32Array(CN), next: 0, live: 0 };
  const CF_COLORS = [0xffd34d, 0xffffff, 0x22e3ff, 0xb6ff3c, 0xff5a4d, 0xff8a3c, 0xb06bff].map((c) => new THREE.Color(c));
  const dummy = new THREE.Object3D(), axisV = new THREE.Vector3();
  dummy.scale.setScalar(0); dummy.updateMatrix();
  for (let i = 0; i < CN; i++) { confetti.setMatrixAt(i, dummy.matrix); confetti.setColorAt(i, CF_COLORS[i % CF_COLORS.length]); }
  scene.add(confetti);
  function emitConfetti(x, y, z, n, { vx = 0, vy = 6, vz = 0, spread = 3 } = {}) {
    for (let k = 0; k < n; k++) {
      const i = cf.next; cf.next = (cf.next + 1) % CN;
      cf.pos[i * 3] = x + (Math.random() - 0.5) * 0.5; cf.pos[i * 3 + 1] = y + Math.random() * 0.4; cf.pos[i * 3 + 2] = z + (Math.random() - 0.5) * 0.5;
      cf.vel[i * 3] = vx + (Math.random() - 0.5) * spread * 2; cf.vel[i * 3 + 1] = vy * (0.5 + Math.random() * 0.8); cf.vel[i * 3 + 2] = vz + (Math.random() - 0.5) * spread * 2;
      axisV.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
      cf.axis[i * 3] = axisV.x; cf.axis[i * 3 + 1] = axisV.y; cf.axis[i * 3 + 2] = axisV.z;
      cf.ang[i] = Math.random() * 6; cf.spin[i] = 4 + Math.random() * 12; cf.life[i] = 6 + Math.random() * 5; cf.seed[i] = Math.random() * 100;
    }
    cf.live = Math.max(cf.live, 12);
  }
  function updateConfetti(dt, t) {
    if (cf.live <= 0) return;
    cf.live -= dt;
    for (let i = 0; i < CN; i++) {
      if (cf.life[i] <= 0) continue;
      cf.life[i] -= dt;
      const j = i * 3;
      if (cf.pos[j + 1] > 0.015) {
        const k = Math.max(0, 1 - 1.6 * dt);
        cf.vel[j] = cf.vel[j] * k + Math.sin(t * 3.1 + cf.seed[i]) * 2.2 * dt;
        cf.vel[j + 1] = cf.vel[j + 1] * k - 5.2 * dt;
        cf.vel[j + 2] = cf.vel[j + 2] * k + Math.cos(t * 2.7 + cf.seed[i]) * 2.2 * dt;
        cf.pos[j] += cf.vel[j] * dt; cf.pos[j + 1] += cf.vel[j + 1] * dt; cf.pos[j + 2] += cf.vel[j + 2] * dt;
        cf.ang[i] += cf.spin[i] * dt;
        if (cf.pos[j + 1] <= 0.015) { cf.pos[j + 1] = 0.012; cf.axis[j] = 1; cf.axis[j + 1] = 0; cf.axis[j + 2] = 0; cf.ang[i] = Math.PI / 2; }
      }
      dummy.position.set(cf.pos[j], cf.pos[j + 1], cf.pos[j + 2]);
      axisV.set(cf.axis[j], cf.axis[j + 1], cf.axis[j + 2]);
      dummy.quaternion.setFromAxisAngle(axisV, cf.ang[i]);
      dummy.scale.setScalar(cf.life[i] > 0 ? Math.min(1, cf.life[i] * 2) : 0);
      dummy.updateMatrix();
      confetti.setMatrixAt(i, dummy.matrix);
    }
    confetti.instanceMatrix.needsUpdate = true;
  }

  // ---------------------------------------------------------------- motes drifting in the low sun
  {
    const MN = low ? 150 : 600;
    const mp = new Float32Array(MN * 3), mc = new Float32Array(MN * 3), ms = new Float32Array(MN);
    for (let i = 0; i < MN; i++) {
      mp[i * 3] = (Math.random() - 0.5) * 26; mp[i * 3 + 1] = 0.2 + Math.random() * 5; mp[i * 3 + 2] = (Math.random() - 0.5) * 20;
      const b = 0.2 + Math.random() * 0.5;
      mc[i * 3] = b * 1.2; mc[i * 3 + 1] = b * 0.8; mc[i * 3 + 2] = b * 0.5;
      ms[i] = 0.015 + Math.random() * 0.03;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(mp, 3));
    g.setAttribute('aColor', new THREE.BufferAttribute(mc, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(ms, 1));
    const motes = new THREE.Points(g, new THREE.ShaderMaterial(pointShader));
    motes.frustumCulled = false;
    scene.add(motes);
    api._motes = motes;
  }

  let w = 1, h = 1;
  Object.assign(api, {
    uniforms: U,
    setSize(width, height, pixelRatio) {
      w = width; h = height;
      renderer.setPixelRatio(pixelRatio);
      renderer.setSize(width, height, false);
      if (composer) { composer.setPixelRatio(pixelRatio); composer.setSize(width, height); }
      U.uRes.value.set(width * pixelRatio, height * pixelRatio);
    },
    render() {
      U.uTime.value = time;
      pointUniforms.uScale.value = (h * renderer.getPixelRatio()) / (2 * Math.tan((camera.fov * Math.PI) / 360));
      if (composer) composer.render(); else renderer.render(scene, camera);
    },
    update(dt) {
      time += dt;
      api._motes.rotation.y = time * 0.01;
      updatePyro(dt);
      updateSparks(dt, time);
      updateConfetti(dt, time);
    },
    confetti: emitConfetti,
    firework(x, z, y0 = 4, scale = 1) {
      shells.push({ x, y: y0, z, vx: (Math.random() - 0.5) * 4, vy: 24 + Math.random() * 8, scale, color: FW_COLORS[Math.floor(Math.random() * FW_COLORS.length)] });
    },
    /** Landing: a ring of dust lit by the low sun, kicked outwards along the floor. */
    dust(x, z, strength = 1) {
      const n = Math.round((low ? 7 : 16) * (0.6 + strength));
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, v = (0.7 + Math.random() * 1.3) * (0.6 + strength * 0.7);
        const b = 0.09 + Math.random() * 0.08;
        spark(x + Math.cos(a) * 0.1, 0.03 + Math.random() * 0.05, z + Math.sin(a) * 0.1, Math.cos(a) * v, 0.25 + Math.random() * 0.5 * strength, Math.sin(a) * v,
          b * 1.5, b * 1.05, b * 0.7, 0.4 + Math.random() * 0.35, 0.22 + Math.random() * 0.2, 3.2, -0.4, 0, 2.2);
      }
    },
    /** The rope slapping the floor: a few hot sparks along the contact line. */
    ropeTick(x, z, half, color, strength = 1) {
      const n = Math.round((low ? 4 : 9) * strength);
      for (let i = 0; i < n; i++) {
        const px = x + (Math.random() * 2 - 1) * half;
        spark(px, 0.02, z + (Math.random() - 0.5) * 0.1, (Math.random() - 0.5) * 1.6, 0.6 + Math.random() * 1.8, -(0.5 + Math.random() * 2.5),
          color.r * 2.2, color.g * 2.2, color.b * 2.2, 0.16 + Math.random() * 0.22, 0.035, 1.5, 9, 0);
      }
    },
    /** A star burst around the player (perfect / double under). */
    burstAt(x, y, z, color, n = 24, speed = 3.5, size = 0.06) {
      n = low ? Math.ceil(n / 2) : n;
      for (let i = 0; i < n; i++) {
        const th = Math.acos(2 * Math.random() - 1), ph = Math.random() * Math.PI * 2;
        const s = speed * (0.5 + Math.random() * 0.8);
        spark(x, y, z, Math.sin(th) * Math.cos(ph) * s, Math.cos(th) * s * 0.8 + 1.0, Math.sin(th) * Math.sin(ph) * s,
          color.r * 3, color.g * 3, color.b * 3, 0.35 + Math.random() * 0.5, size, 2.2, 4, Math.random() < 0.4 ? 1 : 0);
      }
    },
    burst,
    reset() {
      shells.length = 0;
      sp.life.fill(0); cf.life.fill(0); cf.live = 0.1;
      for (let i = 0; i < CN; i++) confetti.setMatrixAt(i, dummy.matrix);
      confetti.instanceMatrix.needsUpdate = true;
    },
  });
  return api;
}
