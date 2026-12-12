import { jointIndex as J, ROOT } from './skeleton.js';
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, Number.isFinite(v) ? v : lo));
export const smooth = v => { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); };
const tau = Math.PI * 2;
const cycle = v => ((v % 1) + 1) % 1;
const limbNames = {
  L: { hip: 'hipL', knee: 'kneeL', foot: 'footL', shoulder: 'shoulderL', elbow: 'elbowL' },
  R: { hip: 'hipR', knee: 'kneeR', foot: 'footR', shoulder: 'shoulderR', elbow: 'elbowR' },
};
const emptyState = Object.freeze({});
export const animations = Object.freeze(['idle', 'ready', 'walk', 'jog', 'run', 'sprint', 'crouchStart', 'jump', 'hurdle', 'longJump', 'stampInPlace', 'sidestepL', 'sidestepR', 'duck', 'guard', 'jabL', 'jabR', 'straightL', 'straightR', 'hookL', 'hookR', 'uppercutL', 'uppercutR', 'kickL', 'kickR', 'throw', 'swingForehand', 'swingBackhand', 'serve', 'cheer', 'victory', 'defeat', 'bow', 'wave', 'tired', 'knockdown', 'getUp']);
export const officialAnimations = Object.freeze(['signalStart', 'flagUp', 'count', 'point', 'whistle']);
export const locomotion = Object.freeze({ walk: [110, 1.15, .62, .055], jog: [150, 2.25, .47, .12], run: [180, 3.3, .38, .20], sprint: [220, 4.6, .30, .28], sidestepL: [130, .5, .62, .08], sidestepR: [130, .5, .62, .08] });
export const durations = Object.freeze({ idle: 3.4, ready: 2, crouchStart: 2.5, jump: 1.5, hurdle: 1.1, longJump: 1.8, duck: 1.1, jabL: .55, jabR: .55, straightL: .8, straightR: .8, hookL: .85, hookR: .85, uppercutL: .9, uppercutR: .9, kickL: 1.1, kickR: 1.1, throw: 1.4, swingForehand: 1.1, swingBackhand: 1.1, serve: 1.8, bow: 2.6, knockdown: 1.6, getUp: 2.2, signalStart: 2, count: 1, point: 2, whistle: 1.4 });
export function rotation(p, name, x = 0, y = 0, z = 0) {
  const i = J[name] * 3; p[i] = x; p[i + 1] = y; p[i + 2] = z;
}
function leg(p, side, hip, knee, ankle = -hip - knee, spread = 0) {
  const names = limbNames[side];
  rotation(p, names.hip, hip, 0, spread); rotation(p, names.knee, knee); rotation(p, names.foot, ankle);
}
function arm(p, side, x, bend, spread = 0, twist = 0) {
  const names = limbNames[side];
  rotation(p, names.shoulder, x, twist, spread); rotation(p, names.elbow, -bend);
}
// Two equal leg segments: positive knee bends backwards for a +Z-facing figure.
export function legIK(p, side, y, z, spread = 0) {
  const distance = clamp(Math.hypot(y, z), .09, .8098);
  const knee = 2 * Math.acos(distance / .81);
  const hip = Math.atan2(-z, -y) - knee * .5;
  leg(p, side, hip, knee, -hip - knee, spread);
}
function planted(p, depth = 0, zL = .03, zR = -.03) {
  p[ROOT + 1] = -depth;
  legIK(p, 'L', -.81 + depth, zL); legIK(p, 'R', -.81 + depth, zR);
}
function guard(p) {
  planted(p, .065, .16, -.16);
  rotation(p, 'spine', .09, .12); rotation(p, 'chest', .04, .1);
  arm(p, 'L', -.47, 1.82, .18, -.12); arm(p, 'R', -.26, 1.95, -.18, .12);
  rotation(p, 'head', -.06, -.2);
}
const footScratch = new Float64Array(6);
export function locomotionTargets(out, name, u, state = emptyState) {
  const settings = locomotion[name];
  const cadence = clamp(state.cadence ?? settings[0], 0, 300), speed = clamp(state.speed ?? settings[1], 0, 12) / (state.scale || 1);
  const stance = settings[2], period = cadence > 0 ? 120 / cadence : 0, stride = Math.min(speed * period * stance, name.startsWith('sidestep') ? .32 : 1.05);
  let bodyY = .845 + .015 * Math.cos(4 * Math.PI * u);
  for (let s = 0; s < 2; s++) {
    const q = cycle(u + s * .5); let z, lift;
    if (q < stance) { z = stride * (.5 - q / stance); lift = 0; }
    else { const f = (q - stance) / (1 - stance); z = stride * (-.5 + smooth(f)); lift = settings[3] * Math.sin(Math.PI * f) ** 2; }
    if (cadence === 0 || speed === 0) { z = 0; lift = 0; }
    out[s*3] = (s ? -1 : 1) * (name.startsWith('sidestep') ? .20 : .095) + (name === 'sidestepL' ? z : name === 'sidestepR' ? -z : 0); out[s*3+1] = .09 + lift; out[s*3+2] = name.startsWith('sidestep') ? 0 : z;
    bodyY = Math.min(bodyY, .09 + lift + Math.sqrt(Math.max(.01, .802 ** 2 - z ** 2)));
  }
  return bodyY;
}
export function sampleMotion(p, name, u, state = emptyState) {
  p.fill(0);
  u = clamp(u, 0, 1);
  const phi = u * tau, sway = Math.sin(phi), pulse = Math.sin(Math.PI * u);
  arm(p, 'L', .02, .12, .10); arm(p, 'R', -.02, .12, -.10);
  if (locomotion[name]) {
    const bodyY = locomotionTargets(footScratch, name, u, state);
    p[ROOT + 1] = bodyY - .90; p[ROOT] = .012 * sway;
    for (let s = 0; s < 2; s++) {
      const side = s ? 'R' : 'L', q = cycle(u + s * .5), swing = Math.sin(tau * (q - locomotion[name][2] * .5));
      legIK(p, side, footScratch[s * 3 + 1] - bodyY, footScratch[s * 3 + 2]);
      arm(p, side, -.48 * swing, name === 'walk' ? .25 : 1.22 - .16 * swing, s ? -.10 : .10);
    }
    if (name.startsWith('sidestep')) { arm(p, 'L', -.2, .7, .26); arm(p, 'R', -.2, .7, -.26); }
    rotation(p, 'hips', 0, .055 * sway);
    rotation(p, 'spine', name === 'walk' ? .035 : .13, -.11 * sway);
    rotation(p, 'chest', .025, -.06 * sway); rotation(p, 'head', -.07, .08 * sway);
    return p;
  }
  switch (name) {
    case 'idle':
      planted(p, .014, .015, -.015); rotation(p, 'spine', .015 * sway, .025 * sway, -.018);
      rotation(p, 'chest', -.01 * sway); rotation(p, 'head', -.02, .04 * Math.sin(phi + .5));
      arm(p, 'L', .04 + .025 * sway, .15, .12); arm(p, 'R', -.035 - .025 * sway, .12, -.12); break;
    case 'ready': planted(p, .085, .12, -.12); rotation(p, 'spine', .18); arm(p, 'L', -.3, .65, .13); arm(p, 'R', .2, .8, -.13); break;
    case 'hover':
      p[ROOT + 1] = .045 * sway; rotation(p, 'spine', .03 * Math.cos(phi), .06 * sway); arm(p, 'L', -.25, .6, .23); arm(p, 'R', -.25, .6, -.23); break;
    case 'punchPad':
      arm(p, 'L', -.55, 1.55, .36); arm(p, 'R', -.55, 1.55, -.36); rotation(p, 'chest', 0, .07 * sway); rotation(p, 'handL', 2.1); rotation(p, 'handR', 2.1); break;
    case 'demonstrate': arm(p, 'L', -1, .4, .25); arm(p, 'R', -.3, 1.2, -.25); break;
    case 'bounce':
      planted(p, .08 * (1 - Math.cos(phi)) / 2); p[ROOT + 1] += .18 * Math.max(0, Math.sin(phi));
      arm(p, 'L', -.5 * sway, .35, .4); arm(p, 'R', -.5 * sway, .35, -.4); break;
    case 'dance':
      planted(p, .045); p[ROOT] = .09 * sway; rotation(p, 'spine', .1, .25 * sway, .12 * sway);
      arm(p, 'L', -1.1 - .6 * sway, .5, .5); arm(p, 'R', -1.1 + .6 * sway, .5, -.5);
      legIK(p, 'L', -.765 + .12 * Math.max(0,sway),0); legIK(p,'R',-.765 + .12 * Math.max(0,-sway),0); break;
    case 'guard': guard(p); break;
    case 'stampInPlace':
      planted(p, .045);
      for (let s = 0; s < 2; s++) { const f = Math.max(0, Math.sin(phi + s * Math.PI)); legIK(p, s ? 'R' : 'L', -.765 + .20 * f * f, .04); }
      rotation(p, 'chest', .06, -.08 * sway); arm(p, 'L', .3 * sway, .9, .1); arm(p, 'R', -.3 * sway, .9, -.1); break;
    case 'crouchStart': {
      const rise = smooth(u / .45), drive = smooth((u - .58) / .42);
      const depth = (.54 - .18 * rise) * (1 - drive);
      planted(p, depth, .30 * (1 - drive), -.28 * (1 - drive));
      rotation(p, 'spine', (.85 + .20 * rise) * (1 - drive) + .25 * drive); rotation(p, 'chest', (.4 + .1 * rise) * (1 - drive));
      rotation(p, 'head', -.52 * (1 - drive));
      arm(p, 'L', -(1.25 + .3 * rise) * (1 - drive) - .8 * drive, .03 + .9 * drive, .13);
      arm(p, 'R', -(1.25 + .3 * rise) * (1 - drive) + .65 * drive, .03 + .9 * drive, -.13);
      if (drive > 0) { legIK(p, 'L', -.81 + depth + .25 * drive, .30 + .05 * drive); legIK(p, 'R', -.81 + depth, -.28 * (1-drive)); }
      break;
    }
    case 'jump': case 'hurdle': case 'longJump': {
      const prep = Math.sin(Math.PI * clamp(u / .24, 0, 1));
      const flight = clamp((u - .24) / .52, 0, 1), air = Math.sin(Math.PI * flight);
      const land = Math.sin(Math.PI * clamp((u - .76) / .24, 0, 1));
      const height = clamp(state.jumpHeight ?? .45, .05, 1.4);
      planted(p, .22 * prep + .18 * land);
      p[ROOT + 1] += height * 4 * flight * (1 - flight);
      rotation(p, 'spine', .30 * prep + .28 * land + .10 * air);
      arm(p, 'L', .65 * prep - 2.5 * air - .35 * land, .28 + .2 * air, .16);
      arm(p, 'R', .65 * prep - 2.35 * air - .35 * land, .32, -.16);
      if (flight > 0 && flight < 1) {
        if (name === 'hurdle') {
          leg(p, 'L', -1.45 * air, .18 + .15 * air); leg(p, 'R', .30 * air, 1.8 * air, -.3, -.8 * air);
          rotation(p, 'spine', .5 * air); arm(p, 'L', -1.2 * air, .6, .15); arm(p, 'R', .7 * air, 1.2, -.4);
        } else if (name === 'longJump') {
          const reach = smooth((flight - .35) / .4) * air;
          leg(p, 'L', -1.4 * reach, .40 * air); leg(p, 'R', -1.25 * reach, .5 * air);
          rotation(p, 'spine', .42 * reach);
        } else { leg(p, 'L', -.22 * air, .5 * air); leg(p, 'R', -.22 * air, .5 * air); }
      }
      break;
    }
    case 'duck': guard(p); planted(p, .065 + .30 * pulse * pulse, .16, -.16); rotation(p, 'spine', .10 + .25 * pulse); break;
    case 'jabL': case 'jabR': case 'straightL': case 'straightR': case 'hookL': case 'hookR': case 'uppercutL': case 'uppercutR': {
      guard(p);
      const side = name.endsWith('L') ? 'L' : 'R', sign = side === 'L' ? 1 : -1;
      const hit = smooth(u / .32) * (1 - smooth((u - .40) / .6));
      const hook = name.startsWith('hook'), upper = name.startsWith('uppercut'), straight = name.startsWith('straight');
      rotation(p, 'chest', .06, .12 - sign * hit * (hook ? .6 : straight ? .43 : .25));
      rotation(p, 'spine', .1, .08 - sign * hit * .12);
      arm(p, side, -.45 - hit * (upper ? .95 : hook ? .9 : 1.10), 1.85 - hit * (upper ? .2 : 1.75), sign * (hook ? .65 * hit + .12 : .12));
      if (hook) rotation(p, limbNames[side].elbow, -1.85 * (1-hit), 0, -sign * 1.2 * hit);
      rotation(p, 'head', -.07, sign * .2 * hit); break;
    }
    case 'kickL': case 'kickR': {
      guard(p); const side = name.endsWith('L') ? 'L' : 'R', hit = Math.sin(Math.PI * u) ** 2;
      const names = limbNames[side], h = J[names.hip] * 3, k = J[names.knee] * 3, f = J[names.foot] * 3;
      leg(p, side, p[h] * (1-hit) - 1.45 * hit, p[k] * (1-hit) + 1.7 * hit * (1-smooth((u-.1)/.4)), p[f] * (1-hit) - .15 * hit);
      rotation(p, 'spine', -.15 * hit, side === 'L' ? -.15 : .15); break;
    }
    case 'throw': {
      planted(p, .05, .16, -.16); const wind = Math.sin(Math.PI * Math.min(1, u / .6)); const release = smooth((u - .4) / .3);
      rotation(p, 'chest', .22 * release, -.45 * wind + .5 * release);
      arm(p, 'R', -2.5 * wind + .3 * release, .9 * wind + .2, -.25, -.35 * wind);
      arm(p, 'L', -1.1 * wind, .3, .2); break;
    }
    case 'swingForehand': case 'swingBackhand': {
      planted(p, .075, .1, -.1); const direction = name === 'swingForehand' ? 1 : -1;
      const sweep = direction * (-.65 + 1.3 * smooth(u));
      rotation(p, 'spine', .08, .25 * sweep); rotation(p, 'chest', .07, sweep);
      arm(p, 'R', -1.10, .35, -.35, sweep); arm(p, 'L', -.45, .8, .25); break;
    }
    case 'serve': {
      planted(p, .1 * pulse, .12, -.12);
      const toss = Math.sin(Math.PI * clamp(u / .7, 0, 1));
      const hit = Math.sin(Math.PI * clamp((u - .3) / .7, 0, 1));
      arm(p, 'L', -2.8 * toss, .15, .14); arm(p, 'R', -2.9 * hit, .1 + 1.1 * (1 - hit), -.2);
      rotation(p, 'spine', -.2 * toss + .35 * hit, .15 * hit); break;
    }
    case 'cheer': case 'victory':
      planted(p, .025 + .018 * (1 - Math.cos(2 * phi)));
      arm(p, 'L', -2.7 + .15 * sway, .3 + .1 * sway, .3); arm(p, 'R', -2.55 - .15 * sway, .35, -.32);
      rotation(p, 'chest', -.05, .08 * sway); rotation(p, 'head', -.08); break;
    case 'defeat': planted(p, .045); rotation(p, 'spine', .18); rotation(p, 'chest', .18); rotation(p, 'head', .3); arm(p, 'L', -.22, .08, .1); arm(p, 'R', -.22, .08, -.1); break;
    case 'bow': planted(p, .02); rotation(p, 'spine', .55 * pulse * pulse); rotation(p, 'chest', .30 * pulse * pulse); rotation(p, 'head', -.1 * pulse); arm(p, 'L', -.35 * pulse, .1, .12); arm(p, 'R', -.35 * pulse, .1, -.12); break;
    case 'wave': planted(p, .02); arm(p, 'L', -2.45, .4, .45 + .25 * sway); rotation(p, 'handL', 0, 0, .3 * sway); rotation(p, 'chest', 0, .06 * sway); break;
    case 'tired': planted(p, .13); rotation(p, 'spine', .45 + .025 * sway); rotation(p, 'chest', .10); rotation(p, 'head', -.18); arm(p, 'L', -.25, .14, .08); arm(p, 'R', -.25, .14, -.08); break;
    case 'getUp': {
      let end = 1; while (end < getUpKeys.length-1 && u > getUpKeys[end][0]) end++;
      const a=getUpKeys[end-1], b=getUpKeys[end], mix=smooth((u-a[0])/(b[0]-a[0]));
      for(let i=0;i<p.length;i++)p[i]=a[1][i]+(b[1][i]-a[1][i])*mix;
      break;
    }
    case 'knockdown': {
      const fall = smooth(u);
      p[ROOT + 1] = -.74 * fall; p[ROOT + 2] = -.25 * fall;
      rotation(p, 'hips', -Math.PI / 2 * fall); rotation(p, 'spine', .12 * fall);
      leg(p, 'L', -.3 * fall, .6 * fall); leg(p, 'R', -.45 * fall, .9 * fall);
      arm(p, 'L', -.3 * fall, .6 * fall, .55 * fall); arm(p, 'R', -.5 * fall, .4 * fall, -.5 * fall); break;
    }
    case 'signalStart': case 'flagUp': arm(p, 'R', -Math.PI * smooth(u / .55), .04, -.16); rotation(p, 'head', -.15 * smooth(u / .55)); break;
    case 'point': arm(p, 'R', -Math.PI / 2 * smooth(u / .4), .03, -.15); rotation(p, 'head', 0, -.2); break;
    case 'count': arm(p, 'R', -1.2, .35, -.2); rotation(p, 'handR', -.3 * pulse); rotation(p, 'head', .05); break;
    case 'whistle': arm(p, 'R', -.95, 2.1, -.12); rotation(p, 'head', .1); break;
  }
  return p;
}

// Recovery is authored as support changes, rather than reversing the fall.
const getUpKeys = (() => {
  const keys = [], p0 = new Float64Array(ROOT+3); sampleMotion(p0, 'knockdown', 1); keys.push([0,p0]);
  const sit = new Float64Array(ROOT+3); planted(sit,.63,.47,.44); sit[ROOT+2]=-.22; rotation(sit,'spine',.18); rotation(sit,'chest',.10); arm(sit,'L',.15,.25,.4); arm(sit,'R',.15,.25,-.4); keys.push([.30,sit]);
  const kneel = new Float64Array(ROOT+3); planted(kneel,.43,.25,-.28); kneel[ROOT+2]=-.12; rotation(kneel,'spine',.48); rotation(kneel,'chest',.10); rotation(kneel,'head',-.20); arm(kneel,'L',-.6,.4,.13); arm(kneel,'R',-.3,.25,-.13); keys.push([.57,kneel]);
  const rise = new Float64Array(ROOT+3); planted(rise,.16,.13,-.13); rotation(rise,'spine',.25); arm(rise,'L',-.2,.35,.1); arm(rise,'R',.2,.2,-.1); keys.push([.82,rise]);
  const stand = new Float64Array(ROOT+3); sampleMotion(stand,'idle',0);keys.push([1,stand]);return keys;
})();
