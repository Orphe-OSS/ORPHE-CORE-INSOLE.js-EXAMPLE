import { createSkeleton, measurements } from './skeleton.js';
import { animations } from './motion.js';
import { controller } from './_controller.js';
import { label, option, optionsFor, rng, MeshBuilder, meshFrom, makeAtlas, measure, disposer, rimMaterial, contactShadow, profileGeometry } from './_shared.js';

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
  option('primary', 'メインの色', 'Primary color', 'color', '#22e3ff'),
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
  option('coreLed', 'ORPHE CORE の光', 'ORPHE CORE LED', 'color', '#22e3ff'),
  option('rim', '輪郭の光', 'Soft rim light', 'boolean', true),
  option('seed', '見た目のシード値', 'Appearance seed', 'seed', 1),
];

function hairShell(T, style) {
  const positions = [], indices = [], segments = 16, rows = 6;
  for (let row = 0; row <= rows; row++) for (let i = 0; i <= segments; i++) {
    const phi = i / segments * Math.PI * 2, front = Math.max(0, Math.sin(phi));
    const theta = (.015 + row / rows * .985) * (1.85 - .57 * front + (style === 'swept' ? .13 * Math.cos(phi) * front : 0));
    positions.push(-Math.cos(phi) * Math.sin(theta), Math.cos(theta), Math.sin(phi) * Math.sin(theta));
  }
  for (let r = 0; r < rows; r++) for (let i = 0; i < segments; i++) { const a = r * (segments + 1) + i, c = a + segments + 1; indices.push(a, c, a + 1, a + 1, c, c + 1); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(positions, 3)); g.setIndex(indices); g.computeVertexNormals(); return g;
}
function hair(b, o) {
  const T = b.T, color = o.hairColor, random = rng(o.seed), shaved = o.hair === 'shaved', capped=o.cap||o.hair==='cap';
  b.add(hairShell(T, o.hair), 'head', color, [0, .105, -.004], shaved ? [.134, .151, .121] : [.145, .171, .131]);
  if (o.hair === 'short' && !capped) for (let i = 0; i < 2; i++) b.ball('head', color, [-.042 + i * .07, .247 + i * .008, .022], [.075, .039, .079], 1);
  if (o.hair === 'swept' && !capped) { b.ball('head', color, [.026, .253, .04], [.123, .059, .10]); b.ball('head', color, [-.065, .217, .085], [.058, .062, .05], 0); }
  if (o.hair === 'bob' || o.hair === 'long') {
    const long = o.hair === 'long', length = long ? .22 : .13;
    b.loft('head', color, [[.17,.14,.095], [.06,.157,.09], [.06-length,.14,.068], [.04-length,.12,.06]], [0,0,-.056]);
    for (const s of [-1, 1]) b.loft('head', color, [[.18,.027,.07], [.08,.045,.075], [.06-length,.038,.052], [.04-length,.013,.032]], [s*.127,0,.015]);
  }
  if (o.hair === 'tied') { b.ball('head', o.accent, [0,.17,-.133], [.036,.032,.026], 0); b.ball('head', color, [0,.11,-.181], [.07,.145,.065]); }
  if (o.hair === 'braids') for (const s of [-1,1]) for (let i=0;i<5;i++) b.ball('head', i===4?o.accent:color, [s*(.128+.004*i), .15-i*.045, -.066], [.032,.035,.036], 0);
  if (o.hair === 'curly') for (let i=0;i<(capped?8:24);i++) {
    const angle=i*2.39996, y=i/24, r=.123*Math.sqrt(1-y*y);
    b.ball('head', color, [Math.cos(angle)*r,.14+y*.14,Math.sin(angle)*r-.008], [.05+random()*.012,.049,.05], 0);
  }
  if (o.cap || o.hair === 'cap') {
    b.add(new T.SphereGeometry(1, 12, 5, 0, Math.PI*2, 0, Math.PI*.48), 'head', o.secondary, [0,.145,0], [.154,.143,.14]);
    b.ball('head', o.primary, [0,.172,.137], [.158,.017,.112], 1);
    b.box('head', o.accent, [0,.229,.118], [.038,.024,.01]);
  }
  if (o.headband) b.add(new T.CylinderGeometry(capped?.154:.146,capped?.157:.149,.033,20,1,true), 'head', o.accent, [0,capped?.177:.19,0], [1,1,.92]);
}
function corePod(b, glow, bone, position, o, onHand = false) {
  const [x,y,z]=position, rotation=onHand?[Math.PI/2,0,0]:[0,0,0];
  const at=(yy,zz=0)=>onHand?[x,y-zz,z+yy]:[x,y+yy,z+zz];
  // The complete pod envelope is 29 × 14 × 45 mm, including its light lens.
  b.loft(bone, '#dce9ef', [[0,.012,.019],[.003,.0145,.0225],[.011,.0145,.0225],[.013,.011,.018]], position, [1,1,1], rotation, null, 8);
  b.box(bone, '#263c50', at(.0133), [.012,.0004,.024],rotation);
  glow.box(bone, o.coreLed, at(.01375,.004), [.008,.0005,.011],rotation);
}
function shoe(b, bone, o, width) {
  const T=b.T;
  const upper=profileGeometry(T,[[-.064,.064*width,.138,.065],[-.042,.068*width,.141,.065],[-.004,.055*width,.108,.043],[.017,.028*width,.061,.016]],12);
  const sole=profileGeometry(T,[[-.087,.059*width,.134,.065],[-.079,.066*width,.143,.065],[-.062,.065*width,.14,.065]],12);
  for(const [g,isSole] of [[upper,false],[sole,true]]) {
    const p=g.attributes.position;
    for(let i=0;i<p.count;i++) p.setY(i,p.getY(i)+Math.max(0,(p.getZ(i)-.065)/.14)**2*.018);
    g.computeVertexNormals();b.add(g,bone,isSole?o.secondary:o.shoes);
  }
  for(const side of [-1,1]) b.box(bone,o.accent,[side*.061*width,-.027,.071],[.009,.019,.11],[0,0,side*-.18]);
  b.box(bone,o.secondary,[0,.008,.021],[.051,.008,.058]);
  for(let i=0;i<3;i++) b.box(bone,'#dfe8e9',[0,.015-i*.004,.015+i*.017],[.045,.006,.006]);
  b.box(bone,o.accent,[0,-.022,-.071],[.04,.043,.009]);
}
function outfit(skin, cloth, glow, o, width, gear) {
  const T=skin.T, full=o.uniform==='training'||o.uniform==='futuristic', suit=o.uniform==='futuristic', boxer=o.uniform==='boxing', team=o.uniform==='team';
  const depth=o.build==='power'?1.14:o.build==='slim'?.92:1;
  const torso=[[ -.11,.153,.105,0,.92],[0,.128,.092],[.13,.17,.111],[.25,.207,.118],[.31,.19,.102],[.355,.075,.067]];
  const blend={to:'chest',min:1.08,max:1.29,root:'hips',rootMin:.90,rootMax:1.03};
  skin.loft('spine',o.skinTone,torso,[0,0,0],[width,1,depth],[0,0,0],blend);
  skin.loft('neck',o.skinTone,[[-.035,.061,.055,0,.85],[.025,.055,.05],[.075,.064,.052]],[0,0,0]);
  const head=new T.SphereGeometry(1,18,12), p=head.attributes.position, uv=head.attributes.uv;
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    // A flatter jaw and generous cheeks keep the face readable in a wide game camera.
    p.setXYZ(i,x*(y<-.3?.90:1),y,z*(z>0?1:.94));
    if(o.face!=='none') uv.setXY(i,z>0?(x+1)/2:.02,z>0?(y+1)/2:.02);
  }
  head.computeVertexNormals();
  skin.add(head,'head',o.face==='none'?o.skinTone:'#ffffff',[0,.105,0],[.132,.15,.122],[0,0,0],o.face==='none'?null:[0,.5,.5,.5]);
  for(const sign of [-1,1]) {skin.ball('head',o.skinTone,[sign*.129,.09,-.002],[.024,.037,.024],0); skin.ball('head',o.skinTone,[sign*.137,.091,.012],[.011,.022,.011],0);}
  skin.ball('head',o.skinTone,[0,.08,.12],[.021,.026,.025],0); hair(cloth,o);
  if(!boxer) {
    const shirt=torso.map(r=>[r[0]-.005,r[1]+.009,r[2]+.008,r[3]||0,r[4]||1]);
    // The track vest leaves the outer shoulders bare; separate straps bridge its arm openings.
    if(o.uniform==='track') { shirt.splice(4); shirt.push([.275,.165,.115],[.29,.14,.106]); }
    cloth.loft('spine',o.primary,shirt,[0,0,0],[width,1,depth],[0,0,0],blend);
    if(o.uniform==='track') for(const sign of [-1,1]) {
      cloth.loft('chest',o.primary,[[.025,.037,.112],[.09,.04,.093],[.125,.027,.068]],[sign*.116*width,0,0]);
      cloth.box('chest',o.accent,[sign*.139*width,.035,.112*depth],[.013,.10,.008],[0,0,sign*-.15]);
    }
    else {
      cloth.add(new T.TorusGeometry(.071,.012,4,16),'neck',o.secondary,[0,-.009,0],[1,1,.86],[Math.PI/2,0,0]);
      if(o.uniform==='training') { cloth.box('spine',o.secondary,[0,.12,.124*depth],[.019,.31,.009]); cloth.box('chest',o.accent,[.04,.04,.13*depth],[.035,.028,.01]); }
    }
    for(const sign of [-1,1]) cloth.box('spine',o.secondary,[sign*.12*width,.095,.106*depth],[.024,.15,.009],[0,0,sign*-.09]);
    if(o.number||o.nameText) cloth.add(new T.PlaneGeometry(.176*width,.158,2,3),'spine','#ffffff',[0,.175,.133*depth],[1,1,1],[0,0,0],[0,0,.5,.5],blend);
  }
  cloth.loft('hips',o.secondary,[[-.11,.19,.112],[-.045,.198,.119],[.025,.17,.111],[.075,.153,.102]],[0,0,0],[width,1,depth]);
  cloth.loft('hips',boxer?o.primary:o.accent,[[.05,.167,.112],[boxer?.11:.077,.155,.105]],[0,0,0],[width,1,depth]);
  const U=measurements.upperArm,F=measurements.forearm,L=measurements.thigh,S=measurements.shin;
  for(const side of ['L','R']) {
    const sign=side==='L'?1:-1, shoulder='shoulder'+side, elbow='elbow'+side, hand='hand'+side, hip='hip'+side,knee='knee'+side,foot='foot'+side;
    const arm=full?cloth:skin, leg=full?cloth:skin, armColor=full?o.primary:o.skinTone,legColor=full?o.secondary:o.skinTone;
    arm.loft(shoulder,armColor,[[.052,.026,.034],[.041,.057,.061],[.014,.077,.076],[ -.07,.073,.072],[-.17,.061,.058],[-U,.046,.045],[-U-.035,.015,.022,0,.84]],[0,0,0],[width,1,depth]);
    arm.loft(elbow,armColor,[[.036,.012,.02],[.008,.048,.046,0,.9],[-.07,.058,.052],[-.17,.043,.04],[-F,.03,.031],[-F-.022,.016,.017]],[0,0,0],[width,1,depth]);
    if(team) { cloth.loft(shoulder,o.primary,[[.065,.027,.038],[.052,.065,.069],[.018,.089,.085],[-.12,.073,.072],[-.14,.071,.069]],[0,0,0],[width,1,depth]);cloth.loft(shoulder,o.secondary,[[-.143,.073,.071],[-.124,.075,.073]],[0,0,0],[width,1,depth]); }
    skin.loft(hand,o.skinTone,[[.02,.028,.03],[-.025,.044,.035],[-.067,.04,.031],[-.086,.024,.021]],[0,0,.005],[width,1,1]);
    skin.ball(hand,o.skinTone,[-sign*.039,-.025,.02],[.02,.033,.023],0);
    if(o.wristbands) cloth.loft(elbow,o.accent,[[-F+.045,.037,.038],[-F+.003,.033,.035]],[0,0,0],[width,1,1]);
    if(o.gloves||boxer) {
      gear.loft(hand,o.primary,[[.01,.038,.046],[-.025,.07,.073,.02],[-.088,.068,.068,.023],[-.112,.035,.04,.02]]);
      gear.ball(hand,o.primary,[-sign*.066,-.035,.045],[.033,.05,.039],1);
      gear.loft(hand,o.secondary,[[.036,.043,.045],[-.006,.046,.048]]);gear.box(hand,o.accent,[0,.015,.049],[.045,.015,.008]);
    }
    leg.loft(hip,legColor,[[.025,.07,.078],[-.03,.093,.098],[-.14,.096,.097],[-.28,.074,.073],[-L,.059,.057],[-L-.044,.014,.022,0,.84]],[0,0,0],[width,1,depth]);
    leg.loft(knee,legColor,[[.046,.015,.024],[0,.060,.058,0,.9],[-.095,.067,.068,-.013],[-.21,.051,.052,-.009],[-S,.032,.033],[-S-.026,.016,.019]],[0,0,0],[width,1,depth]);
    const hem=boxer?.29:team?.235:.19;
    if(!full) {cloth.loft(hip,o.secondary,[[.06,.072,.086],[.025,.10,.108],[-.075,.114,.118],[-hem,.106,.108]],[0,0,0],[width,1,depth]); cloth.loft(hip,o.accent,[[-hem-.006,.108,.111],[-hem+.012,.108,.111]],[0,0,0],[width,1,depth]);}
    else {cloth.loft(hip,o.secondary,[[.06,.072,.086],[.025,.10,.108],[-.18,.10,.104],[-.30,.077,.078]],[0,0,0],[width,1,depth]);}
    cloth.box(hip,o.accent,[sign*.106*width,-.105,.025],[.013,full?.22:hem*.7,.048]);
    cloth.loft(knee,o.shoes,[[-S+.11,.049,.052],[-S+.01,.037,.039]],[0,0,0],[width,1,depth]);
    cloth.loft(knee,o.accent,[[-S+.09,.05,.052],[-S+.075,.048,.05]],[0,0,0],[width,1,depth]);
    shoe(gear,foot,o,width);
    if(o.coreShoes) corePod(gear,glow,foot,[0,.016,.037],o);
    if(o.coreHands) corePod(gear,glow,hand,[0,-.035,o.gloves||boxer?.096:.042],o,true);
    if(suit) {
      glow.box(shoulder,o.accent,[0,-.12,.072*depth],[.014,.22,.009]);
      glow.box(hip,o.accent,[sign*.079*width,-.21,.064*depth],[.014,.26,.009]);
      cloth.loft(shoulder,o.secondary,[[.046,.046,.062],[.012,.089,.085],[-.075,.082,.077]],[0,0,0],[width,1,depth]);
    }
  }
  if(suit) for(const sign of [-1,1]) glow.box('chest',o.accent,[sign*.11*width,.016,.13*depth],[.014,.15,.01],[0,0,sign*-.22]);
  if(o.racket) {
    gear.tube('handR',o.secondary,[0,-.19,0],.015,.015,.26);
    gear.add(new T.TorusGeometry(.12,.012,5,20),'handR',o.accent,[0,-.40,0],[1,1.3,1]);
    for(let i=-3;i<=3;i++) {const t=i*.028,extent=Math.sqrt(.11**2-t*t);gear.box('handR','#b8cdd4',[t,-.40,0],[.003,extent*2*1.3,.003]);gear.box('handR','#b8cdd4',[0,-.40+t*1.3,0],[extent*2,.003,.003]);}
  }
}
export function createAthlete(THREE, options = {}, extension = {}) {
  const o=optionsFor(descriptor,options),width={slim:.82,standard:1,power:1.22}[o.build];
  const object=new THREE.Group();object.name=extension.name||'character-athlete';
  const rig=createSkeleton(THREE,width);object.add(rig.anchors.hips);object.updateMatrixWorld(true);
  const skin=new MeshBuilder(THREE,rig),body=new MeshBuilder(THREE,rig),glow=new MeshBuilder(THREE,rig),gear=new MeshBuilder(THREE,rig),atlas=makeAtlas(THREE,o);
  outfit(skin,body,glow,atlas.texture?o:{...o,face:'none'},width,gear);extension.build?.(body,glow,rig,o);
  const skinMaterial=rimMaterial(THREE,{vertexColors:true,map:atlas.texture,roughness:.57,metalness:0},o.rim);
  const applyRim=skinMaterial.onBeforeCompile;
  // A small albedo-coloured bounce keeps every skin tone warm in strongly blue stadium rigs.
  skinMaterial.onBeforeCompile=shader=>{applyRim(shader);shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * .28;');};
  skinMaterial.customProgramCacheKey=()=>`orphe-skin-fill-v1-${o.rim}`;
  object.add(meshFrom(THREE,skin,skinMaterial,rig));
  object.add(meshFrom(THREE,body,rimMaterial(THREE,{vertexColors:true,map:atlas.texture,roughness:.82,metalness:.015},o.rim),rig));
  object.add(meshFrom(THREE,gear,rimMaterial(THREE,{vertexColors:true,map:atlas.texture,roughness:.38,metalness:.09},o.rim),rig));
  if(glow.position.length) {const m=meshFrom(THREE,glow,new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false}),rig);m.name='luminous-trim';object.add(m);}
  if(extension.shadow!==false) object.add(contactShadow(THREE,.46*width));
  const control=controller(THREE,object,rig,extension.animations||animations,(name,value)=>{
    if(name==='expression'&&['neutral','focus','smile','effort'].includes(value)){atlas.expression(value);return true;}
    return extension.setState?.(name,value,{atlas,rig,object})??false;
  });
  object.scale.setScalar(o.height);const free=disposer(object,rig.skeleton);
  return {object,...control,anchors:rig.anchors,bounds:{radius:1.15*o.height,height:1.80*o.height},stats:measure(object),options:o,dispose(){control.stop();free();}};
}
export const descriptor={
  id:'character-athlete',kind:'character',rig:'full',name:label('アスリート','Athlete'),
  summary:label('見た目と動きを選べる選手です。陸上、球技、ボクシングに使えます。','A configurable jointed athlete for track, court and boxing games.'),
  tags:['sports','rigged','sensor','hero'],options:athleteOptions,create:createAthlete,
};
export default descriptor;
