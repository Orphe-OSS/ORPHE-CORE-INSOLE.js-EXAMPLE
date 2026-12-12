import { createSkeleton, builds, buildAliases, proportions } from './skeleton.js';
import { animations } from './motion.js';
import { controller } from './_controller.js';
import { label, option, optionsFor, rng, MeshBuilder, SkinSurface, meshFrom, makeAtlas, measure, disposer, rimMaterial, contactShadow, profileGeometry } from './_shared.js';
export const skinTones=Object.freeze(['#f4d8c4','#edc3a5','#dca67f','#c58b62','#aa714d','#885337','#653c29','#42291f']);
export const hairStyles=Object.freeze(['short','swept','bob','long','tied','braids','curly','shaved','cap','fade','afro','ponytail','buzz']);
export const uniforms=Object.freeze(['track','team','boxing','training','futuristic','sprint','singlet','crop','distance','throwing','swim','gymnast','court']);
export const athleteOptions=[
  option('build','競技に合う体格','Event physique','select','sprinter',{choices:[...builds,...Object.keys(buildAliases)]}),
  option('presentation','体の形','Presentation','select','male',{choices:['female','male']}),
  option('height','身長（m・0は体格の標準値）','Height (m; 0 = build default)','range',0,{min:0,max:2.2,step:.01}),
  option('muscle','筋肉の輪郭','Muscle definition','range',.65,{min:0,max:1,step:.05}),
  option('skinTone','肌の色','Skin tone','select',skinTones[3],{choices:skinTones}),
  option('hair','髪型','Hair style','select','short',{choices:hairStyles}),
  option('hairColor','髪の色','Hair color','color','#201b25'),
  option('face','顔の細かさ','Face detail','select','detailed',{choices:['none','simple','detailed']}),
  option('expression','表情','Expression','select','focus',{choices:['neutral','focus','smile','effort']}),
  option('uniform','ウェア','Competition kit','select','track',{choices:uniforms}),
  ...[['primary','メインの色','Primary color','#22e3ff'],['secondary','サブの色','Secondary color','#132543'],['accent','差し色','Accent color','#b6ff3c'],['shoes','シューズの色','Shoe color','#f4f7ff'],['coreLed','ORPHE CORE の光','ORPHE CORE LED','#22e3ff']].map(([k,ja,en,v])=>option(k,ja,en,'color',v)),
  option('number','背番号','Number','text','07',{maxLength:3}),option('nameText','短い名前','Short name','text','',{maxLength:12}),
  ...[['headband','ヘッドバンド','Headband'],['wristbands','リストバンド','Wristbands'],['gloves','グローブ','Gloves'],['cap','キャップ','Cap'],['swimCap','スイムキャップ','Swim cap'],['goggles','頭に上げたゴーグル','Goggles above eyes'],['tape','肩のテープ','Shoulder tape'],['racket','右手のラケット','Racket in right hand'],['coreHands','手の ORPHE CORE','ORPHE CORE in hands']].map(([k,ja,en])=>option(k,ja,en,'boolean',false)),
  option('sleeve','片腕のスリーブ','Arm sleeve','select','none',{choices:['none','left','right']}),
  option('coreShoes','靴の ORPHE CORE','ORPHE CORE on shoes','boolean',true),
  option('rim','輪郭の光','Soft rim light','boolean',true),option('seed','見た目のシード値','Appearance seed','seed',1),
];
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const mix=(a,b,t)=>a+(b-a)*t;
function blend(a,b,t){t=clamp(t);return {[a]:1-t,[b]:t};}
function kitName(o){return {track:'singlet',team:'court'}[o.uniform]||o.uniform;}
function trunkWeights(y,p){const H=p.height;if(y<.61*H)return blend('hips','spine',(y-p.hipHeight)/(.61*H-p.hipHeight));if(y<.755*H)return blend('spine','chest',(y-.61*H)/(.145*H));if(y<.855*H)return blend('chest','neck',(y-.82*H)/(.035*H));return blend('neck','head',(y-.855*H)/(.025*H));}
function surfaceColor(o,p,part,y,x,z){
  const H=p.height,u=kitName(o),f=o.presentation==='female',h=y/H;
  const full=['training','futuristic'].includes(u), unit=['sprint','gymnast'].includes(u), crop=u==='crop'||(u==='boxing'&&f);
  let dressed=false;
  if(part==='trunk'){
    if(h<.586&&['singlet','distance','court','throwing','boxing'].includes(u))return o.secondary;
    dressed=full||unit||u==='court'||u==='singlet'||u==='distance'||u==='throwing'||crop||(u==='swim'&&f);
    if(h>.805|| (h>.767&&Math.abs(x)<.048*H&&z>0))dressed=false;
    if(crop&&h<.685)dressed=false;
    if(['singlet','distance','court','throwing'].includes(u)&&h<.574)dressed=false;
    if(u==='swim'&&!f)dressed=false;
  } else if(part==='arm') dressed=full||(o.sleeve==='left'&&x>0)||(o.sleeve==='right'&&x<0);
  else if(part==='leg'){
    const hem=u==='sprint'?.365:u==='gymnast'?(f?.478:.395):u==='swim'?(f?.478:.325):u==='crop'?.433:.47;
    dressed=full||h>hem;
    if(['singlet','distance','court','throwing','boxing'].includes(u))dressed=h>p.hipHeight/H-({singlet:.112,distance:.088,court:.210,throwing:.145,boxing:.183}[u]);
  }
  if(!dressed)return o.skinTone;
  if(part==='trunk'){
    if(Math.abs(x)>p.waistWidth*.44&&h<.77)return o.secondary;
    if(h>.751&&h<.767)return o.accent;
    return o.primary;
  }
  if(part==='arm')return u==='futuristic'?o.secondary:o.primary;
  return Math.abs(x)>p.hipX+.027*H?o.primary:o.secondary;
}
function bodySurface(T,rig,o){
  const p=rig.measurements,H=p.height,s=new SkinSurface(T,rig),N=16,f=o.presentation==='female';
  const chest=p.shoulderWidth*.435, waist=p.waistWidth/2,hip=p.hipWidth/2,d=p.depth;
  // Shoulder girdle, chest, lats and waist are part of the same skin as the limbs.
  const rows=[
    [p.hipHeight-.048*H,hip*.88,.057*H*d,-.007*H],
    [p.hipHeight,hip,.065*H*d,-.008*H],
    [.578*H,mix(hip,waist,.60),.054*H*d,-.003*H],
    [.610*H,waist,.047*H*d,0],
    [.674*H,mix(waist,chest,.55),.055*H*d,.003*H],
    [.741*H,chest,.065*H*d,.003*H],
    [.783*H,chest*1.01,.061*H*d,0],
    [.827*H,chest*.96,.048*H*d,-.005*H],
    [.837*H,p.neckRadius*1.34,.030*H*d,-.006*H],
    [.853*H,p.neckRadius,.026*H,-.003*H],
    [H-p.headHeight,p.neckRadius*.90,.026*H,.004*H],
  ];
  const torso=[],holeLow=rows.findIndex(r=>r[0]===.741*H),holeHigh=rows.findIndex(r=>r[0]===.827*H);
  for(let row=0;row<rows.length;row++){
    const [y,rx,rz,cz]=rows[row],ring=[];
    for(let j=0;j<N;j++){
      const a=j/N*Math.PI*2,x=Math.cos(a)*rx;let z=Math.sin(a)*rz+cz;
      if(y>=.741*H&&y<=.783*H&&z>0)z+=.006*H*p.muscle*(f?.55:1)*Math.sin(a)*Math.min(1,Math.abs(Math.cos(a))*3);
      ring.push(s.vertex([x,y,z],surfaceColor(o,p,'trunk',y,x,z),trunkWeights(y,p),[.99,.99],y===.610*H?'waist':'trunk'));
    }torso.push(ring);
    if(row>0){const prev=torso[row-1],hole=row>holeLow&&row<=holeHigh;
      for(let j=0;j<N;j++){if(hole&&[14,15,0,1,6,7,8,9].includes(j))continue;const k=(j+1)%N,ids=[prev[j],prev[k],ring[k],ring[j]],c=s.centre(ids);const color=surfaceColor(o,p,'trunk',c[1],c[0],c[2]);s.face(ids[0],ids[1],ids[2],[c[0],0,c[2]],color);s.face(ids[0],ids[2],ids[3],[c[0],0,c[2]],color);}
    }
  }
  // Chin → crown: a small angular jaw and calm, adult face, without toy cheeks.
  const headRows=[[0,.025,.027,.012],[.10,.034,.038,.012],[.23,.041,.044,.007],[.43,.044,.048,.001],[.65,.044,.047,-.002],[.83,.037,.041,-.004],[.95,.022,.025,-.005],[1,.001,.001,-.005]];
  let prev=torso.at(-1);
  for(const [t,rx,rz,cz] of headRows){const ring=[],y=H-p.headHeight+t*p.headHeight;
    for(let j=0;j<N;j++){const a=j/N*Math.PI*2,x=Math.cos(a)*rx*H,z=Math.sin(a)*rz*H+cz*H,front=Math.sin(a)>.05;
      const uv=o.face!=='none'&&front?[(x/(.088*H)+.5)*.5,.5+t*.5]:[.99,.99];
      ring.push(s.vertex([x,y,z],o.face!=='none'&&front?'#ffffff':o.skinTone,blend('neck','head',t*8+.5),uv,'head'));
    }s.bridge(prev,ring);prev=ring;
  }s.cap(prev,o.skinTone,{head:1},1,'head');
  for(const side of ['L','R']){
    const sign=side==='L'?1:-1,offset=side==='L'?0:8;
    const col=i=>(i+offset+N)%N;
    const boundary=[...[-2,-1,0,1,2].map(i=>torso[holeLow][col(i)]),torso[holeLow+1][col(2)],... [2,1,0,-1,-2].map(i=>torso[holeHigh][col(i)]),torso[holeLow+1][col(-2)]];
    const center=s.centre(boundary),angles=boundary.map(i=>{const a=s.point(i);return Math.atan2(a[2]/(.06*H),-(a[1]-center[1])/(.038*H));});
    const shoulder='shoulder'+side,elbow='elbow'+side,hand='hand'+side,sh=p.shoulderY,ey=sh-p.upperArm,wy=ey-p.forearm,ax=sign*p.shoulderWidth/2;
    let last=boundary;
    // The elbow is a continuous three-ring crease, never two overlapping cylinders.
    const armRows=[
      [sh-.019*H,.035,.036,1.05],[sh-.036*H,.038,.038,.55],[sh-.052*H,.033,.035,.10],[sh-.085*H,.029,.031,0],
      [ey+.030*H,.022,.025,0],[ey+.012*H,.019,.022,0],[ey,.018,.020,0],[ey-.012*H,.019,.021,0],
      [ey-.043*H,.024,.025,0],[ey-.085*H,.020,.021,0],[wy+.022*H,.013,.014,0],[wy,.012,.014,0],
      [wy-.020*H,.019,.014,0],[wy-.049*H,.020,.013,0],[wy-p.hand*.82,.016,.011,0],[wy-p.hand,.009,.007,0],
    ];
    for(let ri=0;ri<armRows.length;ri++){
      const [y,rx,rz,tilt]=armRows[ri],isHand=y<wy,bulk=isHand?1:p.girth;
      let weights=y>sh-.052*H?blend('chest',shoulder,(sh+.004*H-y)/(.056*H)):y>ey+.023*H?{[shoulder]:1}:y>ey-.023*H?blend(shoulder,elbow,(ey+.023*H-y)/(.046*H)):y>wy+.014*H?{[elbow]:1}:blend(elbow,hand,(wy+.014*H-y)/(.025*H));
      const ring=angles.map(a=>{
        const x=ax-sign*Math.cos(a)*rx*H*bulk*Math.cos(tilt),yy=y-Math.cos(a)*rx*H*bulk*Math.sin(tilt),z=Math.sin(a)*rz*H*bulk-.008*H;
        return s.vertex([x,yy,z],isHand?o.skinTone:surfaceColor(o,p,'arm',y,x,z),weights,[.99,.99],isHand?'hand'+side:'arm'+side);
      });s.bridge(last,ring,c=>isHand?o.skinTone:surfaceColor(o,p,'arm',c[1],c[0],c[2]));last=ring;
    }s.cap(last,o.skinTone,{[hand]:1},-1,'hand'+side);
  }
  // Shared crotch seam splits the pelvis into two closed, connected leg branches.
  const crotch=s.vertex([0,p.hipHeight-.073*H,0],o.secondary,{hips:1});
  for(const side of ['L','R']){
    const sign=side==='L'?1:-1,hipBone='hip'+side,knee='knee'+side,foot='foot'+side;
    const start=side==='L'?12:4,boundary=Array.from({length:9},(_,i)=>torso[0][(start+i)%16]);boundary.push(crotch);
    const cx=sign*p.hipX,angles=boundary.map(i=>{const v=s.point(i);return Math.atan2(v[2]/(.057*H*p.depth),(v[0]-cx)/(.048*H*p.girth));});
    let last=boundary;const ky=p.hipHeight-p.thigh,ay=p.sole;
    const rings=[
      [p.hipHeight-.093*H,.046,.054,-.008], [p.hipHeight-.145*H,.044,.049,-.003],
      [ky+.060*H,.031,.035,.004],[ky+.023*H,.024,.025,.005],[ky,.0215,.023,.004],
      [ky-.023*H,.023,.025,0],[ky-.067*H,.029,.032,-.008],[ky-.109*H,.026,.029,-.008],
      [ay+.074*H,.018,.022,-.005],[ay+.025*H,.013,.016,0],[ay-.008*H,.013,.017,.005],
    ];
    for(const [y,rx,rz,cz] of rings){
      let weights=y>p.hipHeight-.115*H?blend('hips',hipBone,(p.hipHeight-.034*H-y)/(.081*H)):y>ky+.027*H?{[hipBone]:1}:y>ky-.027*H?blend(hipBone,knee,(ky+.027*H-y)/(.054*H)):y>ay+.023*H?{[knee]:1}:blend(knee,foot,(ay+.023*H-y)/(.031*H));
      const ring=angles.map(a=>{const x=cx+Math.cos(a)*rx*H*p.girth,z=Math.sin(a)*rz*H*p.girth+cz*H;return s.vertex([x,y,z],surfaceColor(o,p,'leg',y,x,z),weights,[.99,.99],'leg'+side);});s.bridge(last,ring,c=>surfaceColor(o,p,'leg',c[1],c[0],c[2]));last=ring;
    }s.cap(last,o.skinTone,{[foot]:1},-1,'leg'+side);
  }
  return s.geometry();
}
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
function remapPart(builder,start,pivot,scale,offset=[0,0,0]){
  for(let i=start;i<builder.position.length;i+=3){
    let len=0;for(let k=0;k<3;k++){builder.position[i+k]=pivot[k]+(builder.position[i+k]-pivot[k])*scale[k]+offset[k];builder.normal[i+k]/=scale[k];len+=builder.normal[i+k]**2;}
    len=Math.sqrt(len);for(let k=0;k<3;k++)builder.normal[i+k]/=len;
  }
}
function dress(body,gear,glow,rig,o){
  const T=body.T,p=rig.measurements,H=p.height,u=kitName(o),female=o.presentation==='female',v=new T.Vector3();
  const h=p.headHeight/.30,headBase=H-p.headHeight;
  const hairOptions={...o,hair:{fade:'short',afro:'curly',ponytail:'tied',buzz:'shaved'}[o.hair]||o.hair};
  const start=body.position.length;
  if(!o.swimCap){hair(body,hairOptions);remapPart(body,start,[0,headBase,0],[h*.88,h,h],[0,.045*h,0]);}
  else {
    body.add(new T.SphereGeometry(1,16,6,0,Math.PI*2,0,Math.PI*.60),'head',o.primary,[0,p.headHeight*.64,-.004*H],[.047*H,p.headHeight*.43,.049*H]);
  }
  for(const sign of [-1,1])body.ball('head',o.skinTone,[sign*.045*H,p.headHeight*.41,0],[.009*H,.017*H,.009*H],0);
  body.ball('head',o.skinTone,[0,p.headHeight*.40,.050*H],[.008*H,.012*H,.009*H],0);
  if(o.goggles){
    for(const sign of [-1,1]){
      gear.ball('head',o.secondary,[sign*.022*H,p.headHeight*.77,.041*H],[.019*H,.010*H,.008*H],1);
      gear.ball('head','#78c4d1',[sign*.022*H,p.headHeight*.77,.047*H],[.015*H,.007*H,.003*H],0);
    }gear.box('head',o.accent,[0,p.headHeight*.77,.049*H],[.012*H,.004*H,.004*H]);
  }
  const torsoBare=(u==='boxing'&&!female)||(u==='swim'&&!female);
  if((o.number||o.nameText)&&!torsoBare){
    const y=(u==='crop'||u==='boxing'?.728:.718)*H,z=.070*H*p.depth+.006*H;
    body.add(new T.PlaneGeometry(.099*H,.076*H,2,3),'spine','#ffffff',[0,y-.610*H,z],[1,1,1],[0,0,0],[0,0,.5,.5],{to:'chest',min:.61*H,max:.755*H});
  }
  const loose=['singlet','distance','court','throwing','boxing'].includes(u),hem={singlet:.112,distance:.088,court:.210,throwing:.145,boxing:.183}[u]||0;
  if(loose){
    body.loft('hips',o.secondary,[[.055*H,p.waistWidth*.57,.057*H*p.depth],[0,p.hipWidth*.514,.067*H*p.depth],[-.045*H,p.hipWidth*.48,.059*H*p.depth]], [0,0,-.005*H]);
    body.loft('hips',u==='boxing'?o.primary:o.accent,[[.041*H,p.waistWidth*.58,.058*H*p.depth],[.055*H,p.waistWidth*.58,.058*H*p.depth]], [0,0,-.005*H]);
  }
  for(const side of ['L','R']){
    const sign=side==='L'?1:-1,hip='hip'+side,shoulder='shoulder'+side,elbow='elbow'+side,hand='hand'+side,knee='knee'+side,foot='foot'+side;
    if(loose){
      const extra=u==='distance'?.002:u==='court'?.009:.005;
      body.loft(hip,o.secondary,[[-.030*H,(.047*p.girth+extra)*H,(.057*p.girth+extra)*H],[-.075*H,(.049*p.girth+extra)*H,(.056*p.girth+extra)*H],[-hem*H,(.042*p.girth+extra)*H,(.045*p.girth+extra)*H]], [0,0,-.004*H], [1,1,1], [0,0,0], {to:'hips',min:p.hipHeight-.10*H,max:p.hipHeight+.01*H},12);
      body.loft(hip,o.accent,[[-(hem-.005)*H,(.043*p.girth+extra)*H,(.046*p.girth+extra)*H],[-hem*H,(.043*p.girth+extra)*H,(.046*p.girth+extra)*H]],[0,0,-.004*H], [1,1,1], [0,0,0],null,12);
      // A narrow split seam replaces the previous thick block on the outside of each thigh.
      body.box(hip,o.primary,[sign*(.047*p.girth+extra)*H,-hem*H*.65,0],[.004*H,hem*H*.60,.020*H]);
    }
    body.ball(hand,o.skinTone,[-sign*.018*H,-.027*H,.010*H],[.009*H,.023*H,.010*H],1);
    if(o.wristbands)body.loft(elbow,o.accent,[[-p.forearm+.022*H,.015*H,.016*H],[-p.forearm+.005*H,.014*H,.016*H]],[0,0,-.008*H]);
    if(o.tape){body.box(shoulder,o.accent,[sign*.028*H,-.031*H,.025*H],[.007*H,.052*H,.002*H],[0,0,sign*.18]);}
    if(o.gloves||u==='boxing'){
      gear.loft(hand,o.primary,[[.012*H,.023*H,.027*H],[-.026*H,.036*H,.038*H],[-.084*H,.034*H,.034*H],[-.100*H,.018*H,.022*H]],[0,0,.002*H]);
      gear.ball(hand,o.primary,[-sign*.032*H,-.034*H,.019*H],[.017*H,.026*H,.020*H],1);
      gear.loft(hand,o.secondary,[[.018*H,.024*H,.026*H],[.002*H,.026*H,.028*H]]);
    }
    if(u==='boxing'){
      gear.loft(foot,o.shoes,[[.105*H,.025*H,.029*H],[.07*H,.021*H,.025*H],[0,.016*H,.023*H]], [0,0,0]);
      for(let i=0;i<4;i++)gear.box(foot,o.accent,[0,(.03+i*.017)*H,.027*H],[.025*H,.003*H,.004*H]);
    }else if(u!=='swim'&&u!=='gymnast'){
      body.loft(knee,o.shoes,[[-p.shin+.035*H,.015*H,.018*H],[-p.shin+.003*H,.014*H,.017*H]]);
    }
    const at=gear.position.length;
    if(u==='swim')gear.loft(foot,o.skinTone,[[-p.sole,.028*H,.072*H,.026*H],[-p.sole+.014*H,.027*H,.075*H,.028*H],[-.005*H,.015*H,.042*H,.012*H]], [0,0,0], [1,1,1], [0,0,0],null,12);
    else shoe(gear,foot,o,1);rig.anchors[foot].getWorldPosition(v);
    if(u!=='swim')remapPart(gear,at,v.toArray(),[H*.053/.136,p.sole/.087,H*.15/.286]);
    if(o.coreShoes)corePod(gear,glow,foot,[0,.012*H,.028*H],o);
    if(o.coreHands)corePod(gear,glow,hand,[0,-.031*H,(o.gloves||u==='boxing'?.043:.016)*H],o,true);
    if(u==='futuristic'){
      glow.box(shoulder,o.accent,[0,-.075*H,.030*H*p.girth],[.006*H,.105*H,.003*H]);
      glow.box(hip,o.accent,[sign*.029*H,-.14*H,.037*H*p.girth],[.006*H,.16*H,.003*H]);
    }
  }
  if(o.racket){
    gear.tube('handR',o.secondary,[0,-p.hand-.11,0],.012,.012,.24);
    gear.add(new T.TorusGeometry(.12,.009,5,20),'handR',o.accent,[0,-p.hand-.30,0],[1,1.3,1]);
    for(let i=-3;i<=3;i++){const t=i*.028,e=Math.sqrt(.11**2-t*t);gear.box('handR','#b8cdd4',[t,-p.hand-.30,0],[.002,e*2*1.3,.002]);gear.box('handR','#b8cdd4',[0,-p.hand-.30+t*1.3,0],[e*2,.002,.002]);}
  }
}
export function createAthlete(THREE,options={},extension={}){
  const o=optionsFor(descriptor,options),p=proportions(o);o.build=p.build;o.height=p.height;
  const object=new THREE.Group();object.name=extension.name||'character-athlete';
  const rig=createSkeleton(THREE,o,p);object.add(rig.anchors.hips);object.updateMatrixWorld(true);
  const body=new MeshBuilder(THREE,rig),gear=new MeshBuilder(THREE,rig),glow=new MeshBuilder(THREE,rig),atlas=makeAtlas(THREE,o);
  const geometry=bodySurface(THREE,rig,atlas.texture?o:{...o,face:'none'});
  const material=rimMaterial(THREE,{vertexColors:true,map:atlas.texture,roughness:.67,metalness:0},o.rim);
  const surface=new THREE.SkinnedMesh(geometry,material);surface.name='athlete-surface';surface.bind(rig.skeleton,new THREE.Matrix4());surface.frustumCulled=false;surface.castShadow=surface.receiveShadow=true;object.add(surface);
  dress(body,gear,glow,rig,o);extension.build?.(body,glow,rig,o);
  object.add(meshFrom(THREE,body,rimMaterial(THREE,{vertexColors:true,map:atlas.texture,roughness:.78,metalness:0},o.rim),rig));
  object.add(meshFrom(THREE,gear,rimMaterial(THREE,{vertexColors:true,roughness:.48,metalness:.035},o.rim),rig));
  if(glow.position.length){const m=meshFrom(THREE,glow,new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false}),rig);m.name='luminous-trim';object.add(m);}
  if(extension.shadow!==false)object.add(contactShadow(THREE,.24*p.height));
  const control=controller(THREE,object,rig,extension.animations||animations,(name,value)=>{
    if(name==='expression'&&['neutral','focus','smile','effort'].includes(value)){atlas.expression(value);return true;}
    return extension.setState?.(name,value,{atlas,rig,object})??false;
  });
  const free=disposer(object,rig.skeleton);
  return {object,...control,anchors:rig.anchors,bounds:{radius:p.height*.68+(o.racket?.30:0),height:p.height*1.055},stats:measure(object),options:o,measurements:p,dispose(){control.stop();free();}};
}
export const descriptor={id:'character-athlete',kind:'character',rig:'full',name:label('アスリート','Athlete'),summary:label('8つの競技体型とウェアを選べる選手です。手足をセンサーで動かせます。','Eight event physiques with fitted competition kits and sensor-ready limbs.'),tags:['sports','rigged','sensor','hero'],options:athleteOptions,create:createAthlete};
export default descriptor;
