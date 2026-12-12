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
  return o.secondary;
}
function bodySurface(T,rig,o){
  const p=rig.measurements,H=p.height,s=new SkinSurface(T,rig),N=16,f=o.presentation==='female';
  const chest=p.shoulderWidth*.432,waist=p.waistWidth/2,hip=p.hipWidth/2,d=p.depth;
  const shoulderRoof=p.shoulderY+.005*H;
  const neckBase=shoulderRoof+Math.tan(p.trapSlope*Math.PI/180)*(chest*.99-p.neckRadius);
  // A shallow lumbar curve, paired glutes and pectoral planes survive a side silhouette.
  const rows=[
    [p.hipHeight-.048*H,hip*.88,.059*H*d,-.010*H],
    [p.hipHeight,hip,.069*H*d,-.013*H],
    [.578*H,mix(hip,waist,.60),.052*H*d,-.003*H],
    [.610*H,waist,.043*H*d,.006*H],
    [.662*H,mix(waist,chest,.46),.055*H*d,.003*H],
    [.704*H,chest*.91,.065*H*d,.001*H],
    [.741*H,chest,.073*H*d,.001*H],
    [.783*H,chest*1.01,.065*H*d,-.003*H],
    [shoulderRoof,chest*.99,.045*H*d,-.007*H],
    [neckBase,p.neckRadius,.030*H,-.005*H],
    [(neckBase+H-p.headHeight)/2,p.neckRadius*.98,.029*H,-.002*H],
    [H-p.headHeight,p.neckRadius*.91,.027*H,.003*H],
  ];
  const torso=[],holeLow=6,holeHigh=8;
  for(let row=0;row<rows.length;row++){
    const [y,rx,rz,cz]=rows[row],ring=[];
    for(let j=0;j<N;j++){
      const a=j/N*Math.PI*2,co=Math.cos(a),sn=Math.sin(a),x=co*rx;
      let yy=y,z=sn*rz+cz;
      if(row===8)yy+=.007*H*(1-Math.abs(co));
      if(row===6||row===7){
        // Pectoral pairs are broad planes, with a restrained sternum groove.
        if(sn>0)z+=.009*H*(.35+.65*p.muscle)*(f?.92:1)*sn*Math.sin(Math.min(1,Math.abs(co)*1.7)*Math.PI*.6);
        else z-=.003*H*p.muscle*Math.abs(co)*(-sn);
      }
      if(row<=1&&sn<0)z-=.009*H*p.girth*(-sn)*Math.sin(Math.min(1,Math.abs(co)*1.7)*Math.PI*.65);
      let weights=trunkWeights(yy,p);
      if(row>=6&&row<=8){
        const side=co>0?'L':'R',amount=Math.pow(Math.abs(co),5)*(row===8?.42:row===7?.25:.07);
        weights={chest:1-amount,['shoulder'+side]:amount};
      }else if(row===9)weights={chest:.42,neck:.58};
      const part=row===3?'waist':row===6?'chestSection':row===8?'acromionSurface':row===9?'neckBase':row===10?'neckSection':'trunk';
      const uv=[.501+j/N*.47,.065+clamp((yy/H-.48)/.4)*.92];
      ring.push(s.vertex([x,yy,z],o._atlas?'#ffffff':surfaceColor(o,p,'trunk',yy,x,z),weights,o._atlas?uv:[.99,.99],part));
    }torso.push(ring);
    if(row>0){const prev=torso[row-1],hole=row>holeLow&&row<=holeHigh;
      for(let j=0;j<N;j++){if(hole&&[14,15,0,1,6,7,8,9].includes(j))continue;const k=(j+1)%N,ids=[prev[j],prev[k],ring[k],ring[j]],c=s.centre(ids),color=o._atlas?null:surfaceColor(o,p,'trunk',c[1],c[0],c[2]);
        s.face(ids[0],ids[1],ids[2],[c[0],0,c[2]],color);s.face(ids[0],ids[2],ids[3],[c[0],0,c[2]],color);
      }
    }
  }
  // Jaw, cheek, eye socket and brow levels give the face a readable adult profile.
  const headRows=[[0,.026,.027,.010],[.10,.034,.036,.013],[.22,.040,.041,.008],[.37,.044,.046,.001],[.48,.043,.045,-.001],[.57,.043,.048,-.002],[.72,.043,.046,-.004],[.87,.035,.038,-.005],[.96,.021,.023,-.005],[1,.001,.001,-.005]];
  let prev=torso.at(-1);
  for(const [t,rx,rz,cz] of headRows){const ring=[],y=H-p.headHeight+t*p.headHeight;
    for(let j=0;j<N;j++){const a=j/N*Math.PI*2,co=Math.cos(a),sn=Math.sin(a),x=Math.sign(co)*Math.pow(Math.abs(co),t<.37?(f?.90:.78):1)*rx*H;let z=Math.sign(sn)*Math.pow(Math.abs(sn),t<.37?.82:1)*rz*H+cz*H;
      if(sn>0){if(t===.37)z+=.003*H*Math.abs(co);if(t===.48)z-=.0035*H*Math.abs(co);if(t===.57)z+=.002*H*Math.abs(co);}
      const uv=o.face!=='none'&&sn>.05?[(x/(.088*H)+.5)*.5,.5+t*.5]:[.99,.99];
      ring.push(s.vertex([x,y,z],o.face!=='none'&&sn>.05?'#ffffff':o.skinTone,blend('neck','head',t*10+.65),uv,'head'));
    }s.bridge(prev,ring,t===0?()=>o.skinTone:c=>c[2]<.002*H?o.skinTone:null);prev=ring;
  }s.cap(prev,o.skinTone,{head:1},1,'head');
  for(const side of ['L','R']){
    const sign=side==='L'?1:-1,offset=side==='L'?0:8,col=i=>(i+offset+N)%N;
    const boundary=[...[-2,-1,0,1,2].map(i=>torso[holeLow][col(i)]),torso[holeLow+1][col(2)],...[2,1,0,-1,-2].map(i=>torso[holeHigh][col(i)]),torso[holeLow+1][col(-2)]];
    const center=s.centre(boundary),angles=boundary.map(i=>{const a=s.point(i);return Math.atan2(a[2]/(.06*H),-(a[1]-center[1])/(.038*H));});
    const shoulder='shoulder'+side,elbow='elbow'+side,hand='hand'+side,sh=p.shoulderY,ey=sh-p.upperArm,wy=ey-p.forearm,ax=sign*p.shoulderWidth/2;
    let last=boundary;
    // Deltoid peaks below the acromion; biceps/triceps have separate front/back fullness.
    const armRows=[
      [sh-.022*H,.026,.032,.60],[sh-.042*H,.034,.037,.10],[sh-.070*H,.030,.034,0],
      [sh-.091*H,.028,.032,0],[ey+.040*H,.024,.027,0],[ey+.015*H,.018,.020,0],
      [ey,.017,.019,0],[ey-.016*H,.019,.022,0],[ey-.043*H,.024,.026,0],
      [ey-.073*H,.022,.022,0],[wy+.025*H,.013,.014,0],[wy,.011,.013,0],
      [wy-.022*H,.013,.020,0],[wy-.049*H,.013,.021,0],[wy-p.hand*.78,.012,.019,0],
      [wy-p.hand*.94,.010,.016,0],[wy-p.hand,.006,.009,0],
    ];
    for(let ri=0;ri<armRows.length;ri++){
      const [y,rx,rz,tilt]=armRows[ri],isHand=y<wy,bulk=isHand?1:p.girth;
      const weights=y>sh-.052*H?blend('chest',shoulder,(sh+.008*H-y)/(.060*H)):y>ey+.023*H?{[shoulder]:1}:y>ey-.023*H?blend(shoulder,elbow,(ey+.023*H-y)/(.046*H)):y>wy+.014*H?{[elbow]:1}:blend(elbow,hand,(wy+.014*H-y)/(.025*H));
      const ring=angles.map(a=>{
        const along=clamp((sh-y)/p.upperArm),hang=-.006*H*Math.sin(Math.PI*along),curl=isHand?clamp((wy-y)/p.hand-.4)*.016*H:0;
        const x=ax+sign*hang-sign*Math.cos(a)*rx*H*bulk*Math.cos(tilt)-sign*curl;
        const yy=y-Math.cos(a)*rx*H*bulk*Math.sin(tilt);
        let z=Math.sin(a)*rz*H*bulk-.008*H;
        if(y>ey&&y<sh-.045*H)z+=(Math.sin(a)>0?.003:-.002)*H*p.muscle*Math.sin(Math.PI*along);
        return s.vertex([x,yy,z],isHand?o.skinTone:surfaceColor(o,p,'arm',y,x,z),weights,[.99,.99],isHand?'hand'+side:ri===1?'deltoid'+side:'arm'+side);
      });
      if(ri===0){
        const mid=ring.map((id,j)=>{const a=s.point(boundary[j]),b=s.point(id),q=a.map((v,k)=>mix(v,b[k],.52));q[0]+=sign*.002*H;q[1]-=Math.cos(angles[j])*.002*H;q[2]+=Math.sin(angles[j])*.002*H;return s.vertex(q,surfaceColor(o,p,'arm',q[1],q[0],q[2]),{chest:.53,[shoulder]:.47},[.99,.99],'arm'+side);});
        s.bridge(last,mid,c=>surfaceColor(o,p,'arm',c[1],c[0],c[2]));last=mid;
      }
      s.bridge(last,ring,c=>isHand?o.skinTone:surfaceColor(o,p,'arm',c[1],c[0],c[2]));last=ring;
    }s.cap(last,o.skinTone,{[hand]:1},-1,'hand'+side);
  }
  const crotch=s.vertex([0,p.hipHeight-.073*H,0],o.secondary,{hips:1});
  for(const side of ['L','R']){
    const sign=side==='L'?1:-1,hipBone='hip'+side,knee='knee'+side,foot='foot'+side;
    const start=side==='L'?12:4,boundary=Array.from({length:9},(_,i)=>torso[0][(start+i)%16]);boundary.push(crotch);
    const cx=sign*p.hipX,angles=boundary.map(i=>{const v=s.point(i);return Math.atan2(v[2]/(.057*H*p.depth),(v[0]-cx)/(.048*H*p.girth));});
    let last=boundary;const ky=p.hipHeight-p.thigh,ay=p.sole;
    const rings=[
      [p.hipHeight-.093*H,.047,.056,-.008],[p.hipHeight-.145*H,.043,.049,-.002],
      [ky+.060*H,.031,.035,.004],[ky+.030*H,.025,.027,.006],[ky+.009*H,.021,.024,.007],[ky-.010*H,.020,.023,.004],
      [ky-.040*H,.026,.030,-.004],[ky-.075*H,.029,.033,-.009],[ky-.112*H,.025,.028,-.010],
      [ay+.074*H,.017,.021,-.008],[ay+.031*H,.012,.015,-.003],[ay-.008*H,.012,.016,.004],
    ];
    for(const [y,rx,rz,cz] of rings){
      const weights=y>p.hipHeight-.115*H?blend('hips',hipBone,(p.hipHeight-.034*H-y)/(.081*H)):y>ky+.027*H?{[hipBone]:1}:y>ky-.027*H?blend(hipBone,knee,(ky+.027*H-y)/(.054*H)):y>ay+.023*H?{[knee]:1}:blend(knee,foot,(ay+.023*H-y)/(.031*H));
      const ring=angles.map(a=>{const co=Math.cos(a),sn=Math.sin(a),calf=y<ky-.02*H&&y>ay+.06*H,quad=y>ky+.01*H&&y<ky+.07*H;
        const asym=calf?(1-.10*sign*co):quad?(1-.07*sign*co):1;
        const x=cx+co*rx*H*p.girth*asym,z=sn*rz*H*p.girth+cz*H;
        return s.vertex([x,y,z],surfaceColor(o,p,'leg',y,x,z),weights,[.99,.99],'leg'+side);
      });s.bridge(last,ring,c=>surfaceColor(o,p,'leg',c[1],c[0],c[2]));last=ring;
    }s.cap(last,o.skinTone,{[foot]:1},-1,'leg'+side);
  }
  return s.geometry();
}
function hair(b,o,p){
  const T=b.T,H=p.height,hh=p.headHeight,style={fade:'short',afro:'curly',ponytail:'tied',buzz:'shaved'}[o.hair]||o.hair;
  const capped=o.cap||style==='cap',short=style==='shaved',positions=[],indices=[],N=16,R=8,random=rng(o.seed);
  const skull=[[.2,.040,.041,.008],[.37,.044,.046,.001],[.48,.043,.045,-.001],[.57,.043,.048,-.002],[.72,.043,.046,-.004],[.87,.035,.038,-.005],[.96,.021,.023,-.005],[1,0,0,-.005]];
  for(let r=0;r<=R;r++)for(let j=0;j<=N;j++){
    const a=j/N*Math.PI*2,sn=Math.sin(a),co=Math.cos(a),front=Math.max(0,sn);
    const edge=.42+.30*front+(style==='swept'?.065*co*front:0),t=mix(edge,1.016,Math.cos(r/R*Math.PI/2));
    const at=clamp(t,.2,1),upper=skull.findIndex(v=>v[0]>=at),hi=skull[Math.max(1,upper)],lo=skull[Math.max(0,upper-1)],q=clamp((at-lo[0])/(hi[0]-lo[0]));
    const margin=short?.0046:.0042,rx=mix(lo[1],hi[1],q)+margin,rz=mix(lo[2],hi[2],q)+margin,cz=mix(lo[3],hi[3],q);
    const lift=short?0:style==='swept'?.028*(1+co)*front*Math.sin(Math.PI*r/R):.009*Math.sin(Math.PI*r/R);
    positions.push(co*rx*H,hh*(t+lift),sn*rz*H+cz*H);
  }
  for(let r=0;r<R;r++)for(let j=0;j<N;j++){const a=r*(N+1)+j,c=a+N+1;indices.push(a,a+1,c,a+1,c+1,c);}
  const crown=positions.length/3;positions.push(0,hh*1.018,-.005*H);for(let j=0;j<N;j++)indices.push(crown,j+1,j);
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setIndex(indices);g.computeVertexNormals();b.add(g,'head',short?new T.Color(o.skinTone).lerp(new T.Color(o.hairColor),.72):o.hairColor);
  if(style==='bob'||style==='long'){
    const bottom=style==='long'?-.28*hh:.08*hh;
    b.loft('head',o.hairColor,[[bottom,.040*H,.016*H],[.16*hh,.048*H,.023*H],[.52*hh,.046*H,.025*H]],[0,0,-.033*H], [1,1,1],[0,0,0],null,12);
    for(const sign of [-1,1])b.loft('head',o.hairColor,[[bottom+.06*hh,.008*H,.016*H],[.25*hh,.014*H,.022*H],[.70*hh,.010*H,.022*H]],[sign*.039*H,0,-.004*H]);
  }
  if(style==='tied'){
    b.ball('head',o.hairColor,[0,.64*hh,-.058*H],[.021*H,.025*H,.026*H],1);
    b.loft('head',o.hairColor,[[.02*hh,.012*H,.014*H],[.30*hh,.022*H,.018*H],[.64*hh,.014*H,.016*H]],[0,0,-.064*H]);
    b.tube('head',o.accent,[0,.50*hh,-.064*H],.016*H,.017*H,.007*H);
  }
  if(style==='braids')for(const sign of [-1,1]){
    for(let i=0;i<4;i++)b.loft('head',i===3?o.accent:o.hairColor,[[0,.006*H,.007*H],[.015*H,.009*H,.009*H],[.032*H,.007*H,.008*H]],[sign*(.043+.001*i)*H,(.43-i*.20)*hh,-.025*H],[1,1,1],[0,0,sign*.06],null,6);
  }
  if(style==='curly')for(let i=0;i<(capped?6:18);i++){
    const a=i*2.39996,t=i/18,r=.043*H*Math.sqrt(1-t*t),size=(.014+random()*.004)*H;
    b.ball('head',o.hairColor,[Math.cos(a)*r,hh*(.63+t*.41),Math.sin(a)*r-.004*H],[size,size*.82,size],0);
  }
  if(capped){
    b.add(new T.SphereGeometry(1,16,5,0,Math.PI*2,0,Math.PI*.49),'head',o.secondary,[0,.61*hh,-.003*H],[.048*H,.054*H,.051*H]);
    b.loft('head',o.primary,[[.60*hh,.045*H,.026*H],[.607*hh,.046*H,.027*H]],[0,0,.057*H],[1,1,1],[0,0,0],null,12);
  }
  if(o.headband)b.add(new T.CylinderGeometry(.047*H,.048*H,.009*H,20,1,true),'head',o.accent,[0,.66*hh,-.002*H],[1,1,1.05]);
}
function noseGeometry(T,H){
  // A narrow bridge widens into two nostril planes; its tip is a wedge, not a bead.
  const p=[-.004,.066,.044, .004,.066,.044, -.008,.043,.046, .008,.043,.046, 0,.044,.060, 0,.038,.047];
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p.map(v=>v*H),3));g.setIndex([0,2,4,0,4,1,1,4,3,2,5,4,3,4,5,0,1,3,0,3,2,2,3,5]);g.computeVertexNormals();return g;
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
function chestBib(body,surface,p){
  const H=p.height,a=surface.attributes,xmin=-.048*H,xmax=.048*H,ymin=.7135*H,ymax=.7785*H;
  const vertex=i=>({p:[a.position.getX(i),a.position.getY(i),a.position.getZ(i)],n:[a.normal.getX(i),a.normal.getY(i),a.normal.getZ(i)],w:Array.from({length:17},(_,bone)=>{let w=0;for(let k=0;k<4;k++)if(a.skinIndex.array[i*4+k]===bone)w+=a.skinWeight.array[i*4+k];return w;})});
  const interpolate=(a,b,t)=>({p:a.p.map((v,i)=>mix(v,b.p[i],t)),n:a.n.map((v,i)=>mix(v,b.n[i],t)),w:a.w.map((v,i)=>mix(v,b.w[i],t))});
  function clip(poly,axis,bound,sign){
    const out=[];for(let i=0;i<poly.length;i++){
      const a=poly[i],b=poly[(i+1)%poly.length],inside=(a.p[axis]-bound)*sign>=0,next=(b.p[axis]-bound)*sign>=0;
      if(inside)out.push(a);if(inside!==next)out.push(interpolate(a,b,(bound-a.p[axis])/(b.p[axis]-a.p[axis])));
    }return out;
  }
  function append(v){
    const length=Math.hypot(...v.n)||1,n=v.n.map(x=>x/length);
    body.position.push(...v.p.map((x,i)=>x+n[i]*.0011*H));body.normal.push(...n);body.color.push(1,1,1);
    body.uv.push((v.p[0]-xmin)/(xmax-xmin)*.5,(v.p[1]-ymin)/(ymax-ymin)*.5);
    const weights=v.w.map((w,i)=>[i,w]).filter(([,w])=>w>0).sort((a,b)=>b[1]-a[1]).slice(0,4),sum=weights.reduce((s,[,w])=>s+w,0);
    for(let k=0;k<4;k++){body.skinIndex.push(weights[k]?.[0]||0);body.skinWeight.push(weights[k]?weights[k][1]/sum:0);}
  }
  // Clip the actual chest triangles: sampling a rectangular grid cuts through convex
  // pectoral planes between samples and makes a ragged bib even in the bind pose.
  for(let i=0;i<a.position.count;i+=3){
    if(a.position.getZ(i)<0||a.normal.getZ(i)<.15)continue;
    const ys=[0,1,2].map(k=>a.position.getY(i+k)),xs=[0,1,2].map(k=>a.position.getX(i+k));
    if(Math.max(...ys)<ymin||Math.min(...ys)>ymax||Math.max(...xs)<xmin||Math.min(...xs)>xmax)continue;
    let poly=[vertex(i),vertex(i+1),vertex(i+2)];
    for(const [axis,bound,sign] of [[0,xmin,1],[0,xmax,-1],[1,ymin,1],[1,ymax,-1]])poly=clip(poly,axis,bound,sign);
    for(let j=1;j<poly.length-1;j++){append(poly[0]);append(poly[j]);append(poly[j+1]);}
  }
}
function dress(body,gear,glow,rig,o,surface){
  const T=body.T,p=rig.measurements,H=p.height,u=kitName(o),female=o.presentation==='female',v=new T.Vector3();
  if(!o.swimCap)hair(body,o,p);
  else body.add(new T.SphereGeometry(1,16,6,0,Math.PI*2,0,Math.PI*.60),'head',o.primary,[0,p.headHeight*.60,-.004*H],[.047*H,p.headHeight*.43,.049*H]);
  for(const sign of [-1,1]){
    body.loft('head',o.skinTone,[[.28*p.headHeight,.004*H,.005*H],[.39*p.headHeight,.007*H,.008*H],[.52*p.headHeight,.006*H,.006*H],[.55*p.headHeight,.002*H,.003*H]],[sign*.044*H,0,-.002*H], [1,1,1],[0,0,sign*.11],null,6);
  }
  body.add(noseGeometry(T,H),'head',o.skinTone);
  if(o.goggles){
    for(const sign of [-1,1]){
      gear.ball('head',o.secondary,[sign*.022*H,p.headHeight*.77,.041*H],[.019*H,.010*H,.008*H],1);
      gear.ball('head','#78c4d1',[sign*.022*H,p.headHeight*.77,.047*H],[.015*H,.007*H,.003*H],0);
    }gear.box('head',o.accent,[0,p.headHeight*.77,.049*H],[.012*H,.004*H,.004*H]);
  }
  const torsoBare=(u==='boxing'&&!female)||(u==='swim'&&!female);
  if((o.number||o.nameText)&&!torsoBare){
    chestBib(body,surface,p);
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
    body.loft(hand,o.skinTone,[[-.049*H,.005*H,.006*H],[-.032*H,.008*H,.010*H],[-.012*H,.007*H,.010*H]],[-sign*.010*H,0,.020*H],[1,1,1],[sign*.20,0,-sign*.18],null,8);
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
  const geometry=bodySurface(THREE,rig,atlas.texture?{...o,_atlas:true}:{...o,face:'none'});
  const material=rimMaterial(THREE,{vertexColors:true,map:atlas.texture,roughness:.67,metalness:0},o.rim);
  const surface=new THREE.SkinnedMesh(geometry,material);surface.name='athlete-surface';surface.bind(rig.skeleton,new THREE.Matrix4());surface.frustumCulled=false;surface.castShadow=surface.receiveShadow=true;object.add(surface);
  dress(body,gear,glow,rig,o,geometry);extension.build?.(body,glow,rig,o);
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
