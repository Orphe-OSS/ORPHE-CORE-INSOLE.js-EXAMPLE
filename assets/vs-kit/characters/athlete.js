import { createSkeleton } from './skeleton.js';
import { animations } from './motion.js';
import { controller } from './_controller.js';
import { label, option, optionsFor, rng, MeshBuilder, meshFrom, makeAtlas, measure, disposer } from './_shared.js';

export const skinTones = Object.freeze(['#f4d8c4', '#edc3a5', '#dca67f', '#c58b62', '#aa714d', '#885337', '#653c29', '#42291f']);
export const hairStyles = Object.freeze(['short', 'swept', 'bob', 'long', 'tied', 'braids', 'curly', 'shaved', 'cap']);
export const uniforms = Object.freeze(['track', 'team', 'boxing', 'training', 'futuristic']);
export const athleteOptions = [
  option('build', '体格', 'Build', 'select', 'standard', { choices: ['slim', 'standard', 'power'] }),
  option('height', '身長の倍率', 'Height scale', 'range', 1, { min: .8, max: 1.2, step: .01 }),
  option('skinTone', '肌の色', 'Skin tone', 'select', skinTones[3], { choices: skinTones }),
  option('hair', '髪型', 'Hair style', 'select', 'short', { choices: hairStyles }),
  option('hairColor', '髪の色', 'Hair color', 'color', '#201b25'),
  option('face', '顔の細かさ', 'Face detail', 'select', 'detailed', { choices: ['none', 'simple', 'detailed'] }),
  option('expression', '表情', 'Expression', 'select', 'neutral', { choices: ['neutral', 'focus', 'smile', 'effort'] }),
  option('uniform', 'ウェア', 'Uniform', 'select', 'track', { choices: uniforms }),
  option('primary', 'メインの色', 'Primary color', 'color', '#22cde8'),
  option('secondary', 'サブの色', 'Secondary color', 'color', '#132543'),
  option('accent', '差し色', 'Accent color', 'color', '#b6ff3c'),
  option('shoes', 'シューズの色', 'Shoe color', 'color', '#f4f7ff'),
  option('number', '背番号', 'Number', 'text', '07', { maxLength: 3 }),
  option('nameText', '短い名前', 'Short name', 'text', '', { maxLength: 12 }),
  option('headband', 'ヘッドバンド', 'Headband', 'boolean', false),
  option('wristbands', 'リストバンド', 'Wristbands', 'boolean', false),
  option('gloves', 'グローブ', 'Gloves', 'boolean', false),
  option('cap', 'キャップ', 'Cap', 'boolean', false),
  option('racket', '右手のラケット', 'Racket in right hand', 'boolean', false),
  option('coreShoes', '靴の ORPHE CORE', 'ORPHE CORE on shoes', 'boolean', true),
  option('coreHands', '手の ORPHE CORE', 'ORPHE CORE in hands', 'boolean', false),
  option('seed', '見た目のシード値', 'Appearance seed', 'seed', 1),
];

function hairShell(T) {
  const positions=[],indices=[],segments=24,rows=8;
  for(let row=0;row<=rows;row++)for(let i=0;i<=segments;i++){
    const phi=i/segments*Math.PI*2,theta=(.01+row/rows*.99)*(1.62-.44*Math.max(0,Math.sin(phi)));
    positions.push(-Math.cos(phi)*Math.sin(theta),Math.cos(theta),Math.sin(phi)*Math.sin(theta));
  }
  for(let r=0;r<rows;r++)for(let i=0;i<segments;i++){const a=r*(segments+1)+i,b=a+1,c=a+segments+1,d=c+1;indices.push(a,c,b,b,c,d);}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setIndex(indices);g.computeVertexNormals();return g;
}
function hair(b, o) {
  const T = b.T, color = o.hairColor, random = rng(o.seed);
  if (o.hair !== 'shaved') {
    b.add(hairShell(T), 'head', color, [0, .085, 0], [.116, .145, .112]);
    if (o.hair === 'swept') b.ball('head', color, [.018, .199, .035], [.096, .05, .08]);
    if (o.hair === 'bob' || o.hair === 'long') {
      const length = o.hair === 'long' ? .21 : .12;
      b.ball('head', color, [0, .07 - length * .4, -.074], [.115, length, .063]);
      for (const s of [-1, 1]) b.ball('head', color, [s * .09, .055, -.014], [.034, length * .7, .075]);
    }
    if (o.hair === 'tied') { b.ball('head', o.accent, [0, .14, -.113], [.031, .033, .023]); b.ball('head', color, [0, .10, -.151], [.06, .11, .055]); }
    if (o.hair === 'braids') for (const s of [-1, 1]) for (let i = 0; i < 5; i++) b.ball('head', color, [s * (.086 + .005 * i), .12 - i * .041, -.065], [.025, .029, .027], 0);
    if (o.hair === 'curly') for (let i = 0; i < 19; i++) {
      const angle = i * 2.39996, y = i / 19, radius = .10 * Math.sqrt(1 - y * y);
      b.ball('head', color, [Math.cos(angle) * radius, .11 + y * .13, Math.sin(angle) * radius - .01], [.04 + random() * .012, .04, .04], 0);
    }
  } else b.add(hairShell(T), 'head', color, [0, .085, 0], [.110, .138, .106]);
  if (o.cap || o.hair === 'cap') {
    b.add(new T.SphereGeometry(1, 12, 5, 0, Math.PI * 2, 0, Math.PI * .47), 'head', o.secondary, [0, .118, 0], [.12, .123, .112]);
    b.ball('head', o.primary, [0, .147, .108], [.13, .014, .10], 1);
  }
  if (o.headband) b.add(new T.CylinderGeometry(.122, .123, .028, 32, 1, true), 'head', o.accent, [0, .13, 0], [1, 1, .98]);
}
function corePod(b, bone, position, rotation = [0, 0, 0]) {
  b.box(bone, '#eaf3fa', position, [.029, .014, .045], rotation);
  b.box(bone, '#ff6b4a', [position[0], position[1] + .008, position[2]], [.014, .002, .025], rotation);
}
function torsoGeometry(T) {
  const rings = [[-.13,.135,.095],[0,.13,.09],[.16,.177,.11],[.29,.185,.10],[.35,.065,.064]], segments = 12;
  const positions = [], indices = [];
  for (const [y, x, z] of rings) for (let i = 0; i < segments; i++) { const a = i / segments * Math.PI * 2; positions.push(Math.cos(a)*x, y, Math.sin(a)*z); }
  for (let r = 0; r < rings.length-1; r++) for (let i = 0; i < segments; i++) { const a=r*segments+i,b=r*segments+(i+1)%segments,c=a+segments,d=b+segments; indices.push(a,c,b,b,c,d); }
  const geometry = new T.BufferGeometry(); geometry.setAttribute('position', new T.Float32BufferAttribute(positions,3)); geometry.setIndex(indices); geometry.computeVertexNormals(); return geometry;
}
function outfit(b, glow, o, width) {
  const T = b.T, suit = o.uniform === 'futuristic', full = suit || o.uniform === 'training', boxer = o.uniform === 'boxing';
  const bare = boxer, skin = o.skinTone;
  b.ball('hips', o.secondary, [0, -.017, 0], [.15 * width, .105, .108]);
  b.add(torsoGeometry(T), 'spine', bare ? skin : o.primary, [0, 0, 0], [width, 1, 1], [0, 0, 0], null, { to: 'chest', min: 1.07, max: 1.28, root: 'hips', rootMin: .90, rootMax: 1.07 });
  b.tube('neck', skin, [0, .025, 0], .043, .052, .10);
  const head = new T.SphereGeometry(1, 20, 14);
  if (o.face !== 'none') {
    const p = head.attributes.position, uv = head.attributes.uv;
    for (let i=0;i<p.count;i++) uv.setXY(i, p.getZ(i) > 0 ? (p.getX(i)+1)/2 : .02, p.getZ(i)>0 ? (p.getY(i)+1)/2 : .02);
  }
  b.add(head, 'head', o.face === 'none' ? skin : '#ffffff', [0,.085,0], [.106,.132,.10], [0,0,0], o.face === 'none' ? null : [0,.5,.5,.5]);
  for (const s of [-1, 1]) b.ball('head', skin, [s * .104, .075, -.004], [.022, .033, .019], 0);
  b.ball('head', skin, [0, .071, .10], [.016, .021, .018], 0);
  hair(b, o);
  if (!bare) {
    // Contrast panels and narrow piping read at both replay and gameplay distances.
    for (const s of [-1, 1]) b.box('chest', o.secondary, [s * .134 * width, .018, .080], [.022, .16, .012], [0, 0, s * -.12]);
    b.box('chest', o.accent, [0, .09, .100], [.18 * width, .017, .012]);
    if (o.number || o.nameText) b.add(new T.PlaneGeometry(.145 * width, .13, 2, 3), 'spine', '#ffffff', [0, .192, .145], [1, 1, 1], [0, 0, 0], [0, 0, .5, .5], { to: 'chest', min: 1.07, max: 1.28 });
  }
  b.add(new T.CylinderGeometry(.151,.151,.035,10,1), 'hips', o.accent, [0,.02,0], [width,1,.75]);
  for (const side of ['L', 'R']) {
    const sign = side === 'L' ? 1 : -1;
    const shoulder = 'shoulder' + side, elbow = 'elbow' + side, hand = 'hand' + side, hip = 'hip' + side, knee = 'knee' + side, foot = 'foot' + side;
    const upperRadius = .049 * width, lowerRadius = .034 * width;
    b.ball(shoulder, full || o.uniform === 'team' ? o.primary : skin, [0, -.01, 0], [.062 * width, .069, .061]);
    b.tube(shoulder, full ? o.primary : skin, [0, -.133, 0], upperRadius, lowerRadius + .004, .265);
    if (o.uniform === 'team') b.tube(shoulder, o.primary, [0, -.055, 0], .065 * width, .056 * width, .12);
    b.ball(elbow, full ? o.secondary : skin, [0, 0, 0], [.039 * width, .041, .039]);
    b.tube(elbow, full ? o.primary : skin, [0, -.12, 0], lowerRadius + .003, .025 * width, .24);
    b.ball(hand, skin, [0, -.029, .004], [.032 * width, .05, .03]);
    b.ball(hand, skin, [-sign * .028, -.012, .012], [.017, .027, .018], 0);
    if (o.wristbands) b.tube(elbow, o.accent, [0, -.225, 0], .029 * width, .029 * width, .043);
    if (o.gloves || boxer) { b.ball(hand, o.primary, [0, -.028, .019], [.062, .077, .065]); b.tube(hand, o.secondary, [0, .014, 0], .041, .045, .055); }
    b.tube(hip, full ? o.secondary : skin, [0, -.197, 0], .074 * width, .052 * width, .394);
    b.tube(hip, o.secondary, [0, -.09, 0], .088 * width, .074 * width, boxer ? .27 : .19);
    b.box(hip, o.accent, [sign * .075 * width, -.10, .005], [.013, boxer ? .21 : .15, .04]);
    b.ball(knee, full ? o.secondary : skin, [0, 0, 0], [.052 * width, .054, .048]);
    b.tube(knee, full ? o.secondary : skin, [0, -.198, -.004], .049 * width, .031 * width, .392);
    b.tube(knee, o.shoes, [0, -.365, 0], .034, .033, .082);
    b.ball(foot, o.shoes, [0, -.035, .049], [.059 * width, .045, .134], 1);
    b.box(foot, o.secondary, [0, -.074, .049], [.105 * width, .027, .235]);
    b.box(foot, o.accent, [0, -.056, .171], [.087 * width, .021, .015]);
    for (let i = 0; i < 3; i++) b.box(foot, '#eaf3fa', [0, .003 - i * .004, .035 + i * .018], [.047, .006, .006]);
    if (o.coreShoes) corePod(b, foot, [0, .010, .052]);
    if (o.coreHands) corePod(b, hand, [0, -.021, .039]);
    if (suit) { glow.box(shoulder, o.accent, [0, -.13, .045], [.013, .22, .012]); glow.box(hip, o.accent, [sign * .072, -.21, .018], [.012, .29, .016]); }
  }
  if (suit) for (const s of [-1, 1]) glow.box('chest', o.accent, [s * .11, -.01, .102], [.012, .18, .012], [0, 0, s * -.18]);
  if (o.racket) {
    b.tube('handR', o.secondary, [0, -.16, 0], .012, .012, .25);
    b.add(new T.TorusGeometry(.115, .009, 5, 20), 'handR', o.accent, [0, -.38, 0], [1, 1.3, 1]);
    for (let i = -3; i <= 3; i++) {
      const t = i * .027, extent = Math.sqrt(.107 ** 2 - t ** 2);
      b.box('handR', '#d2e6ee', [t, -.38, 0], [.002, extent * 2 * 1.3, .002]);
      b.box('handR', '#d2e6ee', [0, -.38 + t * 1.3, 0], [extent * 2, .002, .002]);
    }
  }
}
export function createAthlete(THREE, options = {}, extension = {}) {
  const o = optionsFor(descriptor, options), width = { slim: .88, standard: 1, power: 1.14 }[o.build];
  const object = new THREE.Group(); object.name = extension.name || 'character-athlete';
  const rig = createSkeleton(THREE, width); object.add(rig.anchors.hips); object.updateMatrixWorld(true);
  const body = new MeshBuilder(THREE, rig), glow = new MeshBuilder(THREE, rig);
  const atlas = makeAtlas(THREE, o);
  outfit(body, glow, atlas.texture ? o : { ...o, face: 'none' }, width); extension.build?.(body, glow, rig, o);
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, map: atlas.texture, roughness: .72, metalness: .02 });
  const mesh = meshFrom(THREE, body, material, rig); object.add(mesh);
  if (glow.position.length) object.add(meshFrom(THREE, glow, new THREE.MeshStandardMaterial({ vertexColors: true, emissive: o.accent, emissiveIntensity: .65, roughness: .4 }), rig));
  const control = controller(THREE, object, rig, extension.animations || animations, (name, value) => {
    if (name === 'expression' && ['neutral', 'focus', 'smile', 'effort'].includes(value)) { atlas.expression(value); return true; }
    return extension.setState?.(name, value, { atlas, rig, object }) ?? false;
  });
  object.scale.setScalar(o.height);
  const free = disposer(object, rig.skeleton);
  return { object, ...control, anchors: rig.anchors, bounds: { radius: 1.12 * o.height, height: 1.77 * o.height }, stats: measure(object), options: o,
    dispose() { control.stop(); free(); },
  };
}
export const descriptor = {
  id: 'character-athlete', kind: 'character', name: label('アスリート', 'Athlete'),
  summary: label('見た目と動きを選べる選手です。陸上、球技、ボクシングに使えます。', 'A configurable jointed athlete for track, court and boxing games.'),
  tags: ['sports', 'rigged', 'sensor', 'hero'], options: athleteOptions, create: createAthlete,
};
export default descriptor;
