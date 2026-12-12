import { builder,define,option,seedOption,lightOption,bannerOption,rig,v3,camera,rng,clamp,TAU } from './_shared.js';
import sky from '../env/sky.js';
import particles from '../env/particles.js';
import { glows,pool,shafts,liveScreen,gradientGeometry,contactShadow,horizonHaze } from '../env/_art.js';

export const descriptor=define('venue-future-arena','venue','未来のアリーナ','Future arena',
  '光る床やリングが動きに応え、足踏みや対戦のゲームを演出します。','A layered floating sports stage with reactive grids, holographic rings and a light audience.',
  ['future','emissive','interactive'],[
    option('layout','ステージの形','Stage layout','select','ring',{choices:['ring','lane','court']}),
    option('palette','光の色','Light palette','select','orphe',{choices:['orphe','sunset','ultraviolet','monochrome','mono']}),
    option('backdrop','背景','Backdrop','select','stars',{choices:['stars','skyline']}),bannerOption,lightOption,seedOption
  ],(T,o)=>{
    const b=builder(T,'venue-future-arena'),random=rng(o.seed);
    const colors={orphe:['#22e3ff','#b6ff3c','#122e4d','#263f66'],sunset:['#ffac73','#ffe2a1','#40253b','#85536c'],ultraviolet:['#b3a0ff','#79d8ff','#231c48','#534776'],monochrome:['#ddeaff','#91abc9','#1d2b40','#54687f'],mono:['#ddeaff','#91abc9','#1d2b40','#54687f']}[o.palette];
    const ring=o.layout==='ring',lane=o.layout==='lane',width=lane?10:24,depth=lane?65:24;
    const metal=b.mat('#354e6b',{metalness:.3,roughness:.42,emissive:colors[2],emissiveIntensity:.18}),edge=b.mat(colors[2],{metalness:.28,roughness:.6}),glow=b.mat(colors[0],{basic:true}),accent=b.mat(colors[1],{basic:true});
    const surface=b.canvas(1024,1024,(c,w,h)=>{
      const g=c.createRadialGradient(w/2,h/2,20,w/2,h/2,w*.72);g.addColorStop(0,colors[2]);g.addColorStop(.6,'#122137');g.addColorStop(1,'#080e1e');c.fillStyle=g;c.fillRect(0,0,w,h);
      c.lineWidth=1;c.strokeStyle='rgba(130,188,223,.11)';for(let i=0;i<64;i++){c.beginPath();c.moveTo(i*16,0);c.lineTo(i*16,h);c.moveTo(0,i*16);c.lineTo(w,i*16);c.stroke();}
      for(let i=0;i<3600;i++){c.fillStyle=`rgba(160,200,225,${random()*.055})`;c.fillRect(random()*w,random()*h,2,2);}
      c.strokeStyle=colors[0];c.globalAlpha=.24;c.lineWidth=3;c.strokeRect(22,22,w-44,h-44);c.globalAlpha=1;
    });
    const floor=new T.MeshStandardMaterial({map:surface.texture,color:'#b1c2d5',roughness:.42,metalness:.32});b.materials.add(floor);
    const coreGeo=b.geom('faceted-plinth',()=>gradientGeometry(b,new T.CylinderGeometry(15,13.8,1.7,80),'#0e172a',colors[3]));
    if(ring){b.add(coreGeo,b.mat('#ffffff',{vertexColors:true,metalness:.38,roughness:.4}),[0,-.92,0]);b.cyl(floor,14.8,.07,0,-.035,0,[],undefined,80);b.ring(glow,15,.065,[0,-.25,0]);b.ring(accent,14.2,.035,[0,.026,0]);b.ring(glow,13.8,.022,[0,.025,0]);}
    else {b.box(metal,width+4,1.4,depth+4,0,-.75,0);b.box(floor,width+3.7,.08,depth+3.7,0,-.04,0);b.rect(glow,width+4,depth+4,0,0,.065,-.28);b.rect(accent,width+1,depth+1,0,0,.045,.026);}
    const grid=b.mat(colors[0],{basic:true,transparent:true,opacity:.3,depthWrite:false});
    grid.name='reactive-floor-grid';
    for(let i=-32;i<=32;i+=2){
      if(ring&&Math.abs(i)<14){const d=Math.sqrt(14*14-i*i);b.stripe(grid,[i,-d],[i,d],.025,.018);b.stripe(grid,[-d,i],[d,i],.025,.018);}
      else if(!ring){if(Math.abs(i)<=width/2)b.stripe(grid,[i,-depth/2],[i,depth/2],.025,.018);if(Math.abs(i)<=depth/2)b.stripe(grid,[-width/2,i],[width/2,i],.025,.018);}
    }
    if(lane){for(const x of [-3,0,3])b.stripe(glow,[x,-depth/2],[x,depth/2],.035,.026);for(const z of [-depth/2+3,depth/2-3])b.stripe(accent,[-width/2,z],[width/2,z],.14,.025);}
    else if(!ring){b.rect(glow,18,18);b.stripe(accent,[-9,0],[9,0],.05);b.ring(glow,2,.035,[0,.03,0]);}
    else {b.ring(accent,4,.025,[0,.03,0]);for(let i=0;i<12;i++){const a=i/12*TAU;b.stripe(glow,[Math.sin(a)*12,Math.cos(a)*12],[Math.sin(a)*13.3,Math.cos(a)*13.3],.08,.03);}}
    // A misty outer deck has a painted depth falloff, so there is no hard island edge.
    const gridMap=b.canvas(512,512,(c,w,h)=>{
      c.clearRect(0,0,w,h);c.strokeStyle=colors[0];c.lineWidth=1;for(let i=0;i<=32;i++){c.beginPath();c.moveTo(i*16,0);c.lineTo(i*16,h);c.moveTo(0,i*16);c.lineTo(w,i*16);c.stroke();}
      c.globalCompositeOperation='destination-in';const g=c.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2);g.addColorStop(0,'rgba(255,255,255,.7)');g.addColorStop(.3,'rgba(255,255,255,.24)');g.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=g;c.fillRect(0,0,w,h);
    });
    const mistGrid=new T.MeshBasicMaterial({map:gridMap.texture,transparent:true,opacity:.24,depthWrite:false,side:T.DoubleSide});b.materials.add(mistGrid);b.add(b.geom('outer-grid',()=>new T.PlaneGeometry(260,260)),mistGrid,[0,-1.8,0],[1,1,1],[-Math.PI/2,0,0]);
    const pylonGlow=[],pylonGroups=[],pylons=ring?8:6;
    for(let i=0;i<pylons;i++){
      const a=(i+.5)/pylons*TAU,x=ring?Math.cos(a)*20:(i%2?1:-1)*(width/2+5),z=ring?Math.sin(a)*20:(Math.floor(i/2)-1)*depth/2;
      b.cyl(edge,1.2,.45,x,.2,z,[],undefined,6);b.cyl(metal,.65,7.4,x,3.8,z,[],undefined,6);b.cyl(edge,.85,.6,x,7.5,z,[],undefined,6);
      for(const side of [-1,1])b.box(glow,.055,6.8,.35,x+side*.64,3.9,z);b.ring(accent,.84,.045,[x,7.65,z],undefined,undefined,32);
      const g=b.group('travelling-energy',[x,0,z]);b.ring(glow,.75,.055,[0,0,0],undefined,g,24);pylonGroups.push(g);pylonGlow.push([x,7.8,z]);
    }
    glows(b,pylonGlow,6,colors[0],.6);
    const halo=b.group('holographic-halo',[0,9,0]),haloR=ring?11:lane?6:10;
    b.ring(glow,haloR,.055,[0,0,0],[Math.PI/2,0,0],halo,80);b.ring(accent,haloR+1,.035,[0,.8,0],[Math.PI/2+.05,0,0],halo,80);
    const holo=b.mat(colors[0],{basic:true,transparent:true,opacity:.08,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending});
    b.add(b.geom('hologram-curtain',()=>new T.CylinderGeometry(haloR,haloR,1.5,80,1,true)),holo,[0,.7,0],[1,1,1],[0,0,0],halo);
    for(let i=0;i<5;i++)b.ring(holo,haloR+.025,.022,[0,i*.28,0],[Math.PI/2,0,0],halo,80);
    for(let i=0;i<16;i++){const a=i/16*TAU;b.box(i%4?glow:accent,.12,.12,.85,Math.cos(a)*(haloR+.4),0,Math.sin(a)*(haloR+.4),[0,-a,0],halo);}
    const screenZ=lane?depth/2+6:22;
    const board=liveScreen(b,{title:o.banner,width:13,height:3.5,position:[0,6.5,screenZ-.2],accent:colors[1]});
    b.box(metal,14,4.1,.3,0,6.5,screenZ);for(const x of [-7,7]){b.box(glow,.06,4.15,.34,x,6.5,screenZ);b.box(accent,1.5,.06,.34,x-Math.sign(x)*.75,8.55,screenZ);}
    const screens=[board];
    for(const s of [-1,1]){const g=b.group('floating-screen',[s*(width/2+7),5,5]);g.rotation.y=-s*.65;b.box(metal,6,2.8,.2,0,0,0,[],g);b.box(glow,6,.035,.23,0,-1.4,0,[],g);screens.push(liveScreen(b,{title:o.banner,width:5.6,height:2.3,position:[0,0,-.12],accent:colors[0],parent:g}));}
    b.handlers.set('text',v=>screens.forEach(s=>s.set(v)));b.handlers.set('screen',v=>screens.forEach(s=>s.set(v)));
    b.group('light-audience');
    const audienceGeo=b.geom('audience-shard',()=>gradientGeometry(b,new T.ConeGeometry(.22,1.1,4),'#172b46',colors[0]));const audienceSurface=b.mat('#ffffff',{basic:true,vertexColors:true});
    const audienceCount=600,mesh=new T.InstancedMesh(audienceGeo,audienceSurface,audienceCount);b.object.add(mesh);mesh.name='light-audience-shards';mesh.frustumCulled=false;const temp=new T.Object3D(),audienceData=new Float32Array(audienceCount*4);
    for(let i=0;i<audienceCount;i++){const tier=Math.floor(i/150),a=(i%150)/150*TAU,r=27+tier*2.1,x=Math.cos(a)*(lane?width/2+13+tier*2.1:r),z=Math.sin(a)*(lane?depth/2+11+tier*2.1:r);audienceData.set([x,tier*.9,z,random()*TAU],i*4);b.box(edge,.6,.15,.7,x,tier*.9-.1,z,[0,-a,0]);}
    // Depth is encoded per layer; distant structures become the horizon colour.
    for(let layer=0;layer<3;layer++){
      const geo=b.geom('skyline-'+layer,()=>gradientGeometry(b,new T.BoxGeometry(1,1,1),colors[2],layer===2?'#52617c':colors[3]));const m=b.mat('#ffffff',{basic:true,vertexColors:true});
      const n=o.backdrop==='skyline'?52:30;
      for(let i=0;i<n;i++){const a=(i+random()*.6)/n*TAU,r=72+layer*42+random()*15,h=7+random()*(layer===0?27:40),x=Math.cos(a)*r,z=Math.sin(a)*r;b.add(geo,m,[x,h/2-5,z],[3+random()*6,h,4+random()*6],[0,a*.3,0]);if(layer===0){b.box(glow,.07,h*.58,1,x,h*.48-3,z-2.5);b.box(accent,2,.04,1,x,h*.66-2,z-2.6);}}
    }
    const floats=[];
    for(let i=0;i<9;i++){const a=i/9*TAU,r=42+random()*27,g=b.group('floating-architecture',[Math.cos(a)*r,14+random()*12,Math.sin(a)*r]);b.cyl(edge,3+random()*3,.7,0,0,0,[],g,6);b.ring(glow,3,.035,[0,-.4,0],undefined,g,36);floats.push(g);}
    b.child(sky.create(T,{style:o.palette==='sunset'?'dusk':o.palette==='ultraviolet'?'city-glow':'night',radius:360,seed:o.seed}));
    const motes=b.child(particles.create(T,{style:'motes',count:180,spread:55,color:colors[0],seed:o.seed}));motes.object.position.y=2;
    shafts(b,[{a:[-20,25,12],c:[-8,-1,8],width:8},{a:[23,28,25],c:[8,-1,15],width:9}],colors[0],.09);
    pool(b,0,0,width*1.6,depth*1.15,colors[0],.095,.006);contactShadow(b,{x:0,z:lane?-depth/2+4:-8,width:1.3,depth:1,opacity:.5,y:.04});
    const pulse=b.group('footstep-ripple'),ripple=b.mat(colors[1],{basic:true,transparent:true,opacity:0,depthWrite:false});b.ring(ripple,1,.045,[0,.045,0],[Math.PI/2,0,0],pulse,48);
    let energy=0,age=10,excitement=.3;
    b.handlers.set('excitement',v=>{excitement=clamp(v,0,1);});b.handlers.set('pulse',v=>{energy=clamp(v,0,1);});
    b.handlers.set('footstep',v=>{if(!v)return;let x=clamp(v.x,-width/2,width/2),z=clamp(v.z,-depth/2,depth/2);if(ring&&Math.hypot(x,z)>13){const k=13/Math.hypot(x,z);x*=k;z*=k;}pulse.position.set(x,0,z);age=0;energy=1;});
    b.updates.push((dt,t)=>{
      dt=clamp(dt,0,.1);energy=Math.max(0,energy-dt*1.2);grid.opacity=.28+energy*.6;halo.rotation.y=t*.035;age+=dt;const s=.15+age*3;pulse.scale.set(s,1,s);ripple.opacity=Math.max(0,.85-age);
      for(let i=0;i<pylonGroups.length;i++)pylonGroups[i].position.y=.7+(t*.9+i*.7)%6.2;
      for(let i=0;i<floats.length;i++)floats[i].rotation.y=t*.03+i;
      for(let i=0;i<audienceCount;i++){const k=i*4,h=.45+excitement*(.7+.4*Math.sin(t*3+audienceData[k+3]));temp.position.set(audienceData[k],audienceData[k+1]+h*.55,audienceData[k+2]);temp.scale.set(1,h,1);temp.rotation.set(0,t*.15+audienceData[k+3],0);temp.updateMatrix();mesh.setMatrixAt(i,temp.matrix);}mesh.instanceMatrix.needsUpdate=true;
    });
    horizonHaze(b,{radius:68,height:42,color:colors[3],opacity:.36});
    if(o.lights)rig(b,'night','future');
    const spawnZ=lane?-depth/2+4:-8;
    const result=b.finish({screen:board.mesh,centre:v3(T),spawn:v3(T,0,0,spawnZ),startLine:v3(T,0,0,spawnZ),finishLine:v3(T,0,0,lane?depth/2-3:8),scoreboard:v3(T,0,6.5,screenZ),sun:v3(T,-20,38,-24).normalize(),courtCorners:[v3(T,-width/2,0,-depth/2),v3(T,width/2,0,-depth/2),v3(T,width/2,0,depth/2),v3(T,-width/2,0,depth/2)],cameraDefault:camera(T,[lane?22:27,14,lane?-47:-33],[0,4,lane?4:0]),cameraPlayer:camera(T,[0,1.7,spawnZ],[0,3,screenZ]),cameraPortrait:camera(T,[0,12,lane?-55:-40],[0,4,lane?8:0]),cameraReverse:camera(T,[-18,6,lane?33:27],[0,3,0]),cameraSide:camera(T,[width/2+9,5,0],[0,1,0])},{radius:lane?58:38,height:28});result.update(0,0);return result;
  });
export default descriptor;
