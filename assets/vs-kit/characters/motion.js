import { skeleton, jointIndex as J, ROOT } from './skeleton.js';
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, Number.isFinite(v) ? v : lo));
export const smooth = v => { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); };
const tau = Math.PI * 2, cycle = v => ((v % 1) + 1) % 1;
const mix = (a, b, t) => a + (b - a) * t;
const ramp = (u, a, b) => smooth((u - a) / (b - a));
const envelope = (u, a, b, c, d) => ramp(u, a, b) * (1 - ramp(u, c, d));
const sides = ['L', 'R'];
const limbs = sides.map(s => ({ hip: 'hip' + s, knee: 'knee' + s, foot: 'foot' + s, shoulder: 'shoulder' + s, elbow: 'elbow' + s }));
const emptyState = Object.freeze({}), supportAction = /^(jab|straight|hook|uppercut|kick)/;

// Read the rig at module/instance creation; meshes may change proportions independently.
export function measureRig(anchors) {
  const position = name => anchors ? anchors[name].position : skeleton[J[name]].position;
  const axis = (name, i) => { const v = position(name); return anchors ? v[['x','y','z'][i]] : v[i]; };
  const length = name => Math.hypot(axis(name, 0), axis(name, 1), axis(name, 2));
  const upperLeg = length('kneeL'), lowerLeg = length('footL'), hipHeight = axis('hips', 1);
  return Object.freeze({ hipHeight, upperLeg, lowerLeg, legLength: upperLeg + lowerLeg,
    ankleY: hipHeight + axis('hipL', 1) + axis('kneeL', 1) + axis('footL', 1),
    hipX: axis('hipL', 0), upperArm: length('elbowL'), lowerArm: length('handL') });
}
export const dimensions = measureRig();
export const animations = Object.freeze(['idle', 'ready', 'walk', 'jog', 'run', 'sprint', 'crouchStart', 'jump', 'hurdle', 'longJump', 'stampInPlace', 'sidestepL', 'sidestepR', 'duck', 'guard', 'jabL', 'jabR', 'straightL', 'straightR', 'hookL', 'hookR', 'uppercutL', 'uppercutR', 'kickL', 'kickR', 'throw', 'swingForehand', 'swingBackhand', 'serve', 'cheer', 'victory', 'defeat', 'bow', 'wave', 'tired', 'knockdown', 'getUp']);
export const officialAnimations = Object.freeze(['signalStart', 'flagUp', 'count', 'point', 'whistle']);
// [combined steps/min, metres/s, stance fraction, swing clearance / leg length].
export const locomotion = Object.freeze({ walk: [110, 1.15, .64, .09], jog: [150, 2.25, .45, .30], run: [180, 3.3, .34, .47], sprint: [220, 4.6, .24, .64], stampInPlace: [160, 0, .56, .32], sidestepL: [130, .5, .64, .10], sidestepR: [130, .5, .64, .10] });
export const durations = Object.freeze({ idle: 3.4, ready: 2, guard: 2.4, crouchStart: 2.5, jump: 1.5, hurdle: 1.1, longJump: 1.8, duck: 1.1, jabL: .55, jabR: .55, straightL: .8, straightR: .8, hookL: .85, hookR: .85, uppercutL: .9, uppercutR: .9, kickL: 1.1, kickR: 1.1, throw: 1.4, swingForehand: 1.1, swingBackhand: 1.1, serve: 1.8, cheer: 1.4, victory: 2.8, defeat: 4, tired: 2.4, wave: 2.1, bow: 2.6, knockdown: 1.6, getUp: 2.2, signalStart: 2, count: 1, point: 2, whistle: 1.4 });
export const loopAnimations = Object.freeze(['idle','ready','guard',...Object.keys(locomotion),'cheer','victory','defeat','wave','tired','hover','bounce','dance','punchPad','demonstrate']);
const footEvents = Object.freeze([{name:'footstrikeL',phase:0}, {name:'footstrikeR',phase:.5}]);
const jumpEvents = Object.freeze([{name:'takeoff',phase:.24}, {name:'apex',phase:.50}, {name:'footstrikeL',phase:.76}, {name:'footstrikeR',phase:.76}]);
const punchEvents = Object.freeze([{name:'contact',phase:.32}]);
const kickEvents = Object.freeze([{name:'contact',phase:.42}]);
export const clipEvents = Object.freeze(Object.fromEntries(animations.map(name => [name,
  locomotion[name] ? footEvents : ['jump','hurdle','longJump'].includes(name) ? jumpEvents : /^(jab|straight|hook|uppercut)/.test(name) ? punchEvents : /^kick/.test(name) ? kickEvents :
  name === 'crouchStart' ? [{name:'set',phase:.46},{name:'drive',phase:.64}] : name === 'throw' ? [{name:'contact',phase:.48}] : name.startsWith('swing') ? [{name:'contact',phase:.46}] : name === 'serve' ? [{name:'contact',phase:.60}] : name === 'knockdown' ? [{name:'contact',phase:.68}] : []])));

export function rotation(p, name, x = 0, y = 0, z = 0) { const i = J[name] * 3; p[i] = x; p[i + 1] = y; p[i + 2] = z; }
function leg(p, side, hip, knee, ankle = -hip - knee, spread = 0, twist = 0) {
  const names = limbs[side === 'L' ? 0 : 1];
  rotation(p, names.hip, hip, twist, spread); rotation(p, names.knee, knee); rotation(p, names.foot, ankle);
}
function arm(p, side, x, bend, spread = 0, twist = 0) {
  const names = limbs[side === 'L' ? 0 : 1];
  rotation(p, names.shoulder, x, twist, spread); rotation(p, names.elbow, -bend);
}
// Unequal lengths are allowed. Positive knee flexion always puts the knee toward +Z.
export function legIK(p, side, y, z, spread = 0, rig = dimensions) {
  const a = rig.upperLeg, b = rig.lowerLeg, distance = clamp(Math.hypot(y, z), Math.abs(a - b) + .0001, a + b - .0001);
  const knee = Math.PI - Math.acos(clamp((a*a + b*b - distance*distance) / (2*a*b), -1, 1));
  const hip = Math.atan2(-z, -y) - Math.acos(clamp((a*a + distance*distance - b*b) / (2*a*distance), -1, 1));
  leg(p, side, hip, knee, -hip-knee, spread);
}
function planted(p, depth = 0, zL = .02, zR = -.02, rig = dimensions) {
  p[ROOT + 1] = -depth;
  legIK(p, 'L', -rig.legLength + depth, zL, 0, rig); legIK(p, 'R', -rig.legLength + depth, zR, 0, rig);
}
function guard(p, rig, breath = 0) {
  planted(p, rig.legLength * (.09 + .006 * breath), rig.legLength * .20, -rig.legLength * .20, rig);
  rotation(p, 'spine', .10, .16); rotation(p, 'chest', .025, .10);
  arm(p, 'L', -.62, 2.14, .18, -.12); arm(p, 'R', -.48, 2.30, -.18, .12);
  rotation(p, 'head', -.09, -.24);
}
// Continuous style interpolation avoids a speed threshold changing the strike phase.
const gaitOrder = ['walk','jog','run','sprint'];
export function gaitSettings(out, name, state = emptyState) {
  const base = locomotion[name] || locomotion.walk;
  for (let i=0;i<4;i++) out[i] = base[i];
  if (state.gaitBlend && gaitOrder.includes(name) && state.speed != null) {
    const v=clamp(state.speed,0,12)/(state.scale || 1);let j=0;
    while(j<2 && v>locomotion[gaitOrder[j+1]][1])j++;
    const a=locomotion[gaitOrder[j]],b=locomotion[gaitOrder[j+1]],f=smooth((v-a[1])/(b[1]-a[1]));
    for(let i=0;i<4;i++)out[i]=mix(a[i],b[i],f);
  }
  return out;
}
const settingsScratch = new Float64Array(4);
// out: cadence, speed (model m/s), stance, lift, period, stride, contact stroke.
export function gaitMetrics(out, name, state = emptyState) {
  const rig=state.rig || dimensions, settings=gaitSettings(settingsScratch,name,state);
  const cadence=clamp(state.cadence ?? settings[0],0,300), scale=clamp(state.scale ?? 1,.001,100);
  const requested=name==='stampInPlace'?0:clamp(state.speed ?? settings[1]*scale,0,12)/scale;
  const period=cadence>0?120/cadence:0, maxStroke=rig.legLength*(name.startsWith('sidestep')?.37:1.06);
  const stroke=Math.min(requested*period*settings[2],maxStroke);
  out[0]=cadence;out[1]=period?stroke/(period*settings[2]):0;out[2]=settings[2];out[3]=settings[3];out[4]=period;out[5]=period?out[1]*period:0;out[6]=stroke;
  return out;
}
const footScratch=new Float64Array(6), metricsScratch=new Float64Array(7);
export function locomotionTargets(out, name, u, state = emptyState) {
  const rig=state.rig||dimensions, m=gaitMetrics(metricsScratch,name,state), stance=m[2], stroke=m[6];
  const stamp=name==='stampInPlace', lateral=name.startsWith('sidestep'), moving=m[0]>0&&(stamp||m[1]>0);
  let bodyY=rig.hipHeight-rig.legLength*.045 + (moving?rig.legLength*(stamp?.018:.025)*Math.cos(2*tau*(u-stance*.55)):0);
  for(let s=0;s<2;s++) {
    const q=cycle(u+s*.5);let z=0,lift=0;
    if(moving) {
      if(q<stance) z=stroke*(.5-q/stance);
      else {
        const f=(q-stance)/(1-stance);
        // The heel recovers before the knee drives through; the return meets the contact velocity.
        const h=f*f*(3-2*f), tangent=-(1-stance)/stance;
        z=stroke*(-.5+h+tangent*f*(1-f)*(1-2*f));
        const early=Math.pow(f,.72);lift=rig.legLength*m[3]*Math.sin(Math.PI*early)**2;
        if(stamp) z=rig.legLength*.08*Math.sin(Math.PI*f)**2;
      }
    }
    out[s*3]=(s?-1:1)*(rig.hipX+(lateral?rig.legLength*.12:0))+(lateral?(name==='sidestepL'?z:-z):0);
    out[s*3+1]=rig.ankleY+lift;out[s*3+2]=lateral?0:z;
    // A small reserve covers pelvis yaw, lateral shift and mesh changes without stretching a limb.
    const reachOffset=Math.abs(z)+(lateral?rig.legLength*.12:0);
    bodyY=Math.min(bodyY,rig.ankleY+lift+Math.sqrt(Math.max(.01,(rig.legLength*.975)**2-reachOffset*reachOffset)));
  }
  return bodyY;
}

export function gaitFootPitch(name,phase,stance) {
  const f=clamp((cycle(phase)-stance)/(1-stance),0,1);
  return (name==='stampInPlace'?.12:.42)*Math.sin(Math.PI*f)*Math.cos(Math.PI*f);
}
// Fixed support targets let hip-driven actions turn above their feet, rather than drag them.
export function supportTargets(out,name,state=emptyState) {
  const rig=state.rig||dimensions,L=rig.legLength;
  let left=0,right=0,mask=3;
  if(name==='guard'||name==='duck'||supportAction.test(name)){left=L*.20;right=-left;if(name==='kickL')mask=2;if(name==='kickR')mask=1;}
  else if(name==='throw'){left=L*.22;right=-left;}
  else if(name.startsWith('swing')){left=L*.14;right=-left;}
  else if(name==='serve'){left=L*.16;right=-left;}
  else return 0;
  out[0]=rig.hipX;out[1]=rig.ankleY;out[2]=left;out[3]=-rig.hipX;out[4]=rig.ankleY;out[5]=right;
  return mask;
}

export function sampleMotion(p, name, u, state = emptyState) {
  p.fill(0);u=clamp(u,0,1);
  const rig=state.rig||dimensions,L=rig.legLength,phi=u*tau,sway=Math.sin(phi),pulse=Math.sin(Math.PI*u);
  arm(p,'L',.03,.16,.12);arm(p,'R',-.03,.13,-.12);
  if(locomotion[name]) {
    const bodyY=locomotionTargets(footScratch,name,u,state),m=gaitMetrics(metricsScratch,name,state),stamp=name==='stampInPlace',lateral=name.startsWith('sidestep');
    const effort=stamp?.75:clamp((m[3]-.09)/.55,0,1),lean=stamp?.08:.035+.19*effort;
    const moving=m[0]>0&&(stamp||m[1]>0);
    p[ROOT+1]=bodyY-rig.hipHeight;p[ROOT]=moving?L*(stamp?.025:.012)*sway:0;
    for(let s=0;s<2;s++) {
      const q=cycle(u+s*.5),drive=Math.cos(tau*(q+effort*.27)),side=sides[s];
      legIK(p,side,footScratch[s*3+1]-bodyY,footScratch[s*3+2],0,rig);p[J[limbs[s].foot]*3]+=gaitFootPitch(name,q,m[2]);
      arm(p,side,moving?-.10+(.35+.65*effort)*drive:-.10,mix(.35,1.43,effort)+(moving?.16*Math.sin(tau*q-.35):0),s?-.13:.13);
    }
    if(lateral){arm(p,'L',-.60,1.9,.2);arm(p,'R',-.45,2.1,-.2);}
    rotation(p,'hips',0,moving?(.04+.065*effort)*sway:0,moving?.025*Math.sin(phi+.2):0);
    rotation(p,'spine',lean,moving?-(.07+.10*effort)*sway:0);rotation(p,'chest',.02,moving?-.07*Math.sin(phi-.15):0);
    rotation(p,'neck',-lean*.35);rotation(p,'head',-lean*.65-.02,moving?.07*Math.sin(phi-.18):0);
    return p;
  }
  switch(name) {
    case 'idle':
      planted(p,L*.018,L*.025,-L*.025,rig);p[ROOT]=L*.009*sway;
      rotation(p,'spine',.012*Math.sin(phi-.2),.018*sway,-.018-.008*sway);rotation(p,'chest',-.012*sway);
      rotation(p,'head',-.018+.012*Math.sin(phi-.5),.045*Math.sin(phi+.7));
      arm(p,'L',.04+.03*Math.sin(phi-.25),.17,.14);arm(p,'R',-.04-.02*sway,.13,-.12);break;
    case 'ready':
      planted(p,L*(.10+.012*Math.sin(phi)**2),L*.12,-L*.12,rig);rotation(p,'spine',.18, .04*sway);rotation(p,'head',-.13);
      arm(p,'L',-.65+.035*sway,1.0,.16);arm(p,'R',.25-.035*sway,1.35,-.14);break;
    case 'guard':guard(p,rig,sway);break;
    case 'crouchStart': {
      const set=ramp(u,.22,.46),drive=ramp(u,.64,1),depth=L*(.55-.17*set)*(1-drive);
      planted(p,depth,L*(.31-.10*set)*(1-drive),-L*(.35+.10*set)*(1-drive),rig);
      rotation(p,'spine',mix(1.14+.16*set,.48,drive));rotation(p,'chest',.18*(1-drive));rotation(p,'head',-.68*(1-drive)-.28*drive);
      // Hands hang toward the track from the forward-pitched shoulder line.
      arm(p,'L',-(1.30+.16*set)*(1-drive)-1.15*drive,.06+1.03*drive,.12);
      arm(p,'R',-(1.30+.16*set)*(1-drive)+.75*drive,.06+1.43*drive,-.12);
      if(drive>0){
        const h=p[J.hipL*3],k=p[J.kneeL*3];leg(p,'L',mix(h,-1.16,drive),mix(k,1.6,drive));
        p[ROOT+1]-=L*.04*drive;legIK(p,'R',-L-p[ROOT+1],-L*.38*(1-.2*drive),0,rig);
      }
      break;
    }
    case 'jump':case 'hurdle':case 'longJump': {
      const prep=envelope(u,0,.13,.15,.24),flight=clamp((u-.24)/.52,0,1),air=Math.sin(Math.PI*flight),land=envelope(u,.76,.84,.86,1);
      const height=clamp(state.jumpHeight??.45,.05,1.4);
      planted(p,L*(.26*prep+.24*land),L*.035,-L*.035,rig);p[ROOT+1]+=height*4*flight*(1-flight);
      rotation(p,'spine',.40*prep+.38*land+.08*air);rotation(p,'head',-.24*prep-.25*land-.05*air);
      arm(p,'L',.7*prep-2.65*air-.7*land,.24+.18*air,.20);arm(p,'R',.78*prep-2.50*air-.6*land,.29,-.18);
      if(flight>0&&flight<1){
        if(name==='hurdle'){
          const lead=state.leadLeg==='R'?'R':'L',trail=lead==='L'?'R':'L',sign=lead==='L'?1:-1;
          leg(p,lead,-1.50*air,.12+.24*(1-air),.12*air);leg(p,trail,-.15*air,2.05*air,-.25*air,-sign*.95*air,-sign*.40*air);
          rotation(p,'spine',.53*air);rotation(p,'head',-.34*air);arm(p,lead,.50*air,1.55,.25*sign);arm(p,trail,-1.42*air,.40,-.20*sign);
        }else if(name==='longJump'){
          const hang=Math.sin(Math.PI*clamp(flight/.65,0,1)),reach=envelope(flight,.35,.68,.86,1);
          leg(p,'L',.30*hang-1.48*reach,.62*hang+.12*reach);leg(p,'R',.23*hang-1.48*reach,.78*hang+.12*reach);
          rotation(p,'spine',-.12*hang+.50*reach);arm(p,'L',-2.65*hang-.90*reach,.24,.22);arm(p,'R',-2.45*hang-.95*reach,.3,-.2);
        }else{leg(p,'L',-.56*air,1.04*air);leg(p,'R',-.51*air,.95*air);}
      }
      break;
    }
    case 'duck':guard(p,rig);planted(p,L*(.09+.34*pulse*pulse),L*.20,-L*.20,rig);rotation(p,'spine',.10+.28*pulse,.16,.13*Math.sin(phi));rotation(p,'head',-.09-.12*pulse,-.24);break;
    case 'jabL':case 'jabR':case 'straightL':case 'straightR':case 'hookL':case 'hookR':case 'uppercutL':case 'uppercutR': {
      guard(p,rig);const side=name.endsWith('L')?'L':'R',sign=side==='L'?1:-1;
      const wind=envelope(u,0,.14,.18,.32),hit=envelope(u,.18,.32,.34,1),hip=envelope(u,.12,.27,.32,.90);
      const hook=name.startsWith('hook'),upper=name.startsWith('uppercut'),straight=name.startsWith('straight');
      const power=straight?1:hook?1.05:upper?.9:.55;
      const names=limbs[side==='L'?0:1],baseX=p[J[names.shoulder]*3],baseB=-p[J[names.elbow]*3],baseY=p[J[names.shoulder]*3+1];
      p[ROOT]=sign*L*(.018*wind-.035*hip);p[ROOT+2]=L*.035*power*hip;
      rotation(p,'hips',0,sign*(.08*wind-.16*power*hip));rotation(p,'spine',.1-.035*wind+.055*hit,.16+sign*(.12*wind-.25*power*hip));
      rotation(p,'chest',.025+(upper?-.10*hit:.04*hit),.10+sign*(.18*wind-.38*power*hit));rotation(p,'head',-.09,-.24+sign*.18*hit);
      if(hook){
        arm(p,side,baseX-1.0*hit,baseB-1.8*hit,sign*(.18+.43*hit+.18*wind),baseY-sign*.38*hit);
        rotation(p,names.elbow,-baseB*(1-hit)-.26*hit,0,-sign*1.32*hit);
      }else if(upper){
        arm(p,side,baseX+.25*wind-.85*hit,baseB-.55*wind-.55*hit,sign*(.18+.08*wind),baseY);
        p[ROOT+1]-=L*.055*wind;
      }else arm(p,side,baseX+.16*wind-.89*hit,baseB-(baseB-.15)*hit,sign*(.18-.08*hit),baseY);
      break;
    }
    case 'kickL':case 'kickR': {
      guard(p,rig);const side=name.endsWith('L')?'L':'R',sign=side==='L'?1:-1;
      const names=limbs[side==='L'?0:1],chamber=envelope(u,.05,.24,.48,.85),hit=envelope(u,.26,.42,.45,.72),weight=envelope(u,0,.22,.65,1);
      p[ROOT]=-sign*L*.09*weight;leg(p,side,p[J[names.hip]*3]*(1-weight)-1.22*chamber-.22*hit,p[J[names.knee]*3]*(1-weight)+1.95*chamber-1.82*hit,p[J[names.foot]*3]*(1-weight)-.12*chamber);
      rotation(p,'spine',.1-.28*hit,.16-sign*.22*weight);rotation(p,'chest',.025,.10-sign*.15*hit);
      arm(p,side,(side==='L'?-.62:-.48)+.9*hit,(side==='L'?2.14:2.30)-.6*hit,sign*(.18+.20*hit),side==='L'?-.12:.12);break;
    }
    case 'throw': {
      const wind=envelope(u,0,.28,.30,.48),hit=envelope(u,.30,.48,.58,1),follow=envelope(u,.48,.68,.72,1);
      planted(p,L*(.06+.045*wind),L*.22,-L*.22,rig);rotation(p,'hips',0,-.22*wind+.28*hit);
      rotation(p,'spine',-.10*wind+.20*hit,-.22*wind+.28*hit);rotation(p,'chest',-.08*wind+.23*follow,-.30*wind+.35*hit);
      arm(p,'R',-2.15*wind-1.70*hit+.7*follow,.18+1.25*wind+.30*follow,-.35*wind-.13*hit,-.55*wind);
      arm(p,'L',-1.15*wind-.20*hit,.3+.8*hit,.2);rotation(p,'head',.04*wind-.13*hit,.20*wind-.28*hit);break;
    }
    case 'swingForehand':case 'swingBackhand': {
      const sign=name==='swingForehand'?1:-1,wind=envelope(u,0,.24,.28,.46),hit=envelope(u,.27,.46,.55,1),follow=envelope(u,.46,.66,.76,1);
      planted(p,L*(.09+.02*wind),L*.14,-L*.14,rig);rotation(p,'hips',0,sign*(-.20*wind+.28*hit));rotation(p,'spine',.12,sign*(-.28*wind+.36*hit));rotation(p,'chest',.04,sign*(-.45*wind+.48*hit));
      arm(p,'R',-.78-.25*wind-.55*hit-.6*follow,.65-.35*hit+.55*follow,-.18-sign*.42*wind+sign*.40*follow,sign*(-.55*wind+.35*follow));
      arm(p,'L',-.40-.30*wind,.95,.27+.14*wind);rotation(p,'head',-.10,sign*(.25*wind-.30*hit));break;
    }
    case 'serve': {
      const toss=envelope(u,.02,.28,.32,.58),load=envelope(u,.12,.38,.40,.60),hit=envelope(u,.40,.60,.64,1),follow=envelope(u,.60,.78,.84,1);
      planted(p,L*(.045+.12*load+.04*follow),L*.16,-L*.16,rig);rotation(p,'hips',0,-.12*load+.20*hit);rotation(p,'spine',-.26*load+.36*follow,-.17*load+.24*hit);
      arm(p,'L',-2.95*toss-.6*hit,.14,.17);arm(p,'R',-1.45*load-3.0*hit+2.3*follow,.18+1.8*load,-.30*load-.16*hit);
      rotation(p,'head',-.32*toss+.12*follow,.12*load);break;
    }
    case 'cheer':case 'victory': {
      const win=name==='victory';planted(p,L*(.035+.025*(1-Math.cos(2*phi))),L*.03,-L*.05,rig);p[ROOT]=L*.035*sway;
      arm(p,'L',-2.70+.18*Math.sin(phi-.2),.35+.20*Math.sin(phi),.38);arm(p,'R',win?-1.1-.22*Math.sin(phi+.6):-2.45-.22*sway,win?1.65:.40,-.40);
      rotation(p,'spine',-.04, .10*sway,-.035*sway);rotation(p,'chest',-.07,.06*Math.sin(phi-.3));rotation(p,'head',-.10,.08*Math.sin(phi-.6));break;
    }
    case 'defeat':planted(p,L*.06,L*.03,-L*.04,rig);p[ROOT]=L*.018;rotation(p,'spine',.20+.012*sway,0,-.04);rotation(p,'chest',.16+.014*Math.sin(phi-.2));rotation(p,'head',.30,.06);arm(p,'L',-.22,.1,.12);arm(p,'R',-.16,.15,-.1);break;
    case 'bow': {
      const down=envelope(u,.08,.36,.63,.94);planted(p,L*.02,L*.02,-L*.02,rig);rotation(p,'spine',.62*down);rotation(p,'chest',.26*down);rotation(p,'head',-.12*down);arm(p,'L',-.55*down,.12,.14);arm(p,'R',-.55*down,.13,-.13);break;
    }
    case 'wave':planted(p,L*.025,L*.02,-L*.03,rig);p[ROOT]=L*.015*sway;arm(p,'L',-2.45,.65+.12*Math.sin(phi),.50+.15*sway);rotation(p,'handL',0,0,.32*Math.sin(phi-.35));rotation(p,'chest',0,.05*sway,-.03);rotation(p,'head',-.03,.08*Math.sin(phi-.3));break;
    case 'tired':planted(p,L*.13,L*.03,-L*.04,rig);rotation(p,'spine',.48+.035*sway);rotation(p,'chest',.12+.018*Math.sin(phi-.3));rotation(p,'head',-.22+.02*Math.sin(phi-.6));arm(p,'L',-.35,.2,.12);arm(p,'R',-.31,.18,-.12);break;
    case 'knockdown': {
      guard(p,rig);const recoil=ramp(u,0,.2),fall=ramp(u,.16,.68),settle=envelope(u,.68,.76,.80,1);
      p[ROOT+1]=-L*.09*(1-fall)-rig.hipHeight*.83*fall+L*.025*settle;p[ROOT+2]=-L*.30*fall;
      rotation(p,'hips',-Math.PI/2*fall);rotation(p,'spine',-.12*recoil*(1-fall)+.12*fall);rotation(p,'head',.20*recoil-.08*fall);
      leg(p,'L',mix(p[J.hipL*3],-.24,fall),mix(p[J.kneeL*3],.52,fall));leg(p,'R',mix(p[J.hipR*3],-.42,fall),mix(p[J.kneeR*3],.84,fall));arm(p,'L',mix(-.62,-.35,fall),mix(2.14,.65,fall),mix(.18,.50,fall));arm(p,'R',mix(-.48,-.50,fall),mix(2.30,.45,fall),mix(-.18,-.55,fall));break;
    }
    case 'getUp': {
      let k=1;while(k<recoveryPhases.length-1&&u>recoveryPhases[k])k++;
      recoveryPose(recoveryA,k-1,rig,state);recoveryPose(recoveryB,k,rig,state);
      const amount=ramp(u,recoveryPhases[k-1],recoveryPhases[k]);
      for(let i=0;i<p.length;i++)p[i]=mix(recoveryA[i],recoveryB[i],amount);
      break;
    }
    case 'hover':p[ROOT+1]=L*.055*sway;rotation(p,'spine',.03*Math.cos(phi),.06*sway);arm(p,'L',-.25,.6,.23);arm(p,'R',-.25,.6,-.23);break;
    case 'punchPad':arm(p,'L',-.55,1.55,.36);arm(p,'R',-.55,1.55,-.36);rotation(p,'chest',0,.07*sway);rotation(p,'handL',2.1);rotation(p,'handR',2.1);break;
    case 'demonstrate':arm(p,'L',-1,.4,.25);arm(p,'R',-.3,1.2,-.25);break;
    case 'bounce':planted(p,L*.10*(1-Math.cos(phi))/2,0,0,rig);p[ROOT+1]+=L*.22*Math.max(0,sway);arm(p,'L',-.5*sway,.35,.4);arm(p,'R',-.5*sway,.35,-.4);break;
    case 'dance':planted(p,L*.055,0,0,rig);p[ROOT]=L*.11*sway;rotation(p,'spine',.1,.25*sway,.12*sway);arm(p,'L',-1.1-.6*sway,.5,.5);arm(p,'R',-1.1+.6*sway,.5,-.5);legIK(p,'L',-L*.945+L*.15*Math.max(0,sway),0,0,rig);legIK(p,'R',-L*.945+L*.15*Math.max(0,-sway),0,0,rig);break;
    case 'signalStart':case 'flagUp':arm(p,'R',-Math.PI*smooth(u/.55),.04,-.16);rotation(p,'head',-.15*smooth(u/.55));break;
    case 'point':arm(p,'R',-Math.PI/2*smooth(u/.4),.03,-.15);rotation(p,'head',0,-.2);break;
    case 'count':arm(p,'R',-1.2,.35,-.2);rotation(p,'handR',-.3*pulse);rotation(p,'head',.05);break;
    case 'whistle':arm(p,'R',-.95,2.1,-.12);rotation(p,'head',.1);break;
  }
  return p;
}

const recoveryPhases=[0,.28,.57,.82,1];
const recoveryA=new Float64Array(ROOT+3),recoveryB=new Float64Array(ROOT+3);
function recoveryPose(p,key,rig,state) {
  if(key===0){sampleMotion(p,'knockdown',1,state);return;}
  if(key===4){sampleMotion(p,'idle',0,state);return;}
  p.fill(0);const L=rig.legLength;
  if(key===1){
    planted(p,L*.76,L*.60,L*.55,rig);p[ROOT+2]=-L*.25;
    rotation(p,'spine',.18);arm(p,'L',.30,.20,.4);arm(p,'R',.40,.2,-.42);
  }else if(key===2){
    planted(p,L*.47,L*.35,-L*.35,rig);p[ROOT+2]=-L*.12;
    rotation(p,'spine',.5);rotation(p,'head',-.25);arm(p,'L',-.65,.55,.16);arm(p,'R',-.30,.30,-.14);
  }else{
    planted(p,L*.16,L*.13,-L*.13,rig);rotation(p,'spine',.25);rotation(p,'head',-.15);
    arm(p,'L',-.20,.35,.14);arm(p,'R',.15,.25,-.14);
  }
}
