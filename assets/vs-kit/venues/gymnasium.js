import { builder, define, option, seedOption, lightOption, bannerOption, rng, rig, v3, camera, stand, TAU } from './_shared.js';
import { glows, pool, shafts, contactShadow } from '../env/_art.js';
import particles from '../env/particles.js';

export const descriptor=define('venue-gymnasium','venue','学校の体育館','School gymnasium',
  '木の床、舞台、大きな窓のある体育館で、球技や練習を始められます。','A warm timber gym with layered court markings, folding hoops and a curtained stage.',
  ['indoor','court','wood'],[
    option('lines','コートの線','Court lines','select','all',{choices:['all','basketball','volleyball','badminton','none']}),
    option('time','時間帯','Time of day','select','morning',{choices:['morning','evening','night']}),
    option('bleachers','観客席を出す','Extend bleachers','boolean',true),
    option('hoopsFolded','ゴールを上げる','Fold hoops','boolean',false),
    option('cutaway','手前の壁を開く','Open near wall','boolean',false),bannerOption,lightOption,seedOption
  ],(T,o)=>{
    const b=builder(T,'venue-gymnasium'), random=rng(o.seed);
    const night=o.time==='night',evening=o.time==='evening';
    const plaster=b.mat('#c4c8b7',{roughness:.9}),wood=b.mat('#91623d',{roughness:.55}),dark=b.mat('#344950'),steel=b.mat('#829999',{metalness:.52,roughness:.4});
    const windowRays=[],lamps=[];
    const planks=b.canvas(512,512,(ctx,w,h)=>{
      ctx.fillStyle='#aa7646';ctx.fillRect(0,0,w,h);
      for(let row=0;row<32;row++){
        const y=row*16;ctx.fillStyle=`hsl(33 46% ${45+random()*13}%)`;ctx.fillRect(0,y,w,15);
        ctx.strokeStyle='rgba(85,48,24,.19)';ctx.lineWidth=0.6;
        for(let n=0;n<8;n++){const yy=y+2+random()*12;ctx.beginPath();ctx.moveTo(0,yy);ctx.bezierCurveTo(170,yy+random()*2,330,yy-1,w,yy);ctx.stroke();}
        ctx.fillStyle='rgba(58,39,24,.24)';for(let x=(row%3)*53;x<w;x+=160)ctx.fillRect(x,y,1,16);
      }
    });
    planks.texture.wrapS=planks.texture.wrapT=T.RepeatWrapping;planks.texture.repeat.set(2,3);
    const floor=new T.MeshStandardMaterial({map:planks.texture,roughness:0.23,metalness:0.13});b.materials.add(floor);
    b.box(wood,30,0.35,46,0,-0.21,0); b.box(floor,28,0.08,44,0,-0.04,0);
    b.box(plaster,28,11,0.35,0,5.5,22);b.box(wood,28,1.4,0.4,0,0.7,21.8);
    for(const s of [-1,1]) {
      b.box(wood,0.35,1.4,44,s*14,0.7,0);b.box(plaster,.3,3.35,44,s*14,9.17,0);
      if(s<0||!o.cutaway)b.box(plaster,0.24,2.5,44,s*14,2.65,0);
      for(let z=-18;z<=18;z+=6){
        b.box(steel,0.2,10.8,0.2,s*13.8,5.4,z);
        const glass=b.mat(night?'#263e5d':evening?'#b4836c':'#c8e5df',{basic:true,transparent:true,opacity:o.cutaway&&s>0?0.65:.94,side:T.DoubleSide});
        b.box(glass,0.06,3.2,5.4,s*13.9,5.8,z);
        for(const yy of [4.1,5.8,7.4])b.box(steel,0.16,0.07,5.8,s*13.75,yy,z);
        for(const zz of [-2.8,0,2.8])b.box(steel,0.15,3.3,0.06,s*13.75,5.8,z+zz);
        if(!night&&s===-1){
          windowRays.push({a:[-13.7,6.6,z],c:[evening?6:-3,.03,z+3],width:2.2});
        }

      }
      // The gallery is a continuous walkable strip; the near one is omitted in cutaway mode.
      if(s<0||!o.cutaway){b.box(wood,1.6,0.2,41,s*13,4.05,0); b.box(steel,0.06,0.06,41,s*12.15,5.1,0);for(let z=-20;z<=20;z+=2)b.box(steel,0.06,1.1,0.06,s*12.15,4.6,z);}
    }
    for(let z=-19;z<=19;z+=6.3){
      b.rod(dark,[-14,10.2,z],[0,11.8,z],0.075);b.rod(dark,[0,11.8,z],[14,10.2,z],0.075);b.rod(dark,[-14,10.2,z],[14,10.2,z],0.045);
      for(let x=-12;x<=12;x+=4){b.rod(steel,[x,10.2,z],[x+2,11.6-Math.abs(x+2)*.1,z],.025);}
      for(const x of [-7,0,7]){b.box(dark,2.2,0.2,0.8,x,10.1,z);b.box(b.mat(night?'#ffdfad':'#f2ebcf',{basic:true}),1.9,0.03,0.6,x,9.97,z);lamps.push([x,9.85,z]);}
    }
    // Inward-facing roof panels keep the player view enclosed while allowing an overhead cutaway.
    for(const s of [-1,1]){const roof=new T.Mesh(b.ownGeo(new T.PlaneGeometry(14.2,44)),b.mat('#a9b7b0',{side:T.FrontSide,emissive:'#607780',emissiveIntensity:.45,roughness:.95}));roof.rotation.set(Math.PI/2,-s*0.135,0);roof.position.set(s*7,10.95,0);b.object.add(roof);}
    const stage=b.mat('#815638',{roughness:.35}), curtain=b.mat('#682e3d',{roughness:1}), curtainLight=b.mat('#8e4351',{roughness:1});
    b.box(stage,17,0.85,4.5,0,0.425,19.4);b.box(dark,16,5.8,0.1,0,3.7,21.5);
    for(const s of [-1,1])for(let i=0;i<10;i++)b.cyl(i%2?curtain:curtainLight,0.2,5,s*(6+i*0.24),3.35,17.5,[],undefined,8);
    b.box(curtain,17.6,0.65,0.5,0,6.15,17.5);
    const trim=b.mat('#bc9158',{metalness:.22,roughness:.48});
    for(const x of [-9.1,9.1])b.box(wood,.6,6.7,1.2,x,3.35,17.65);b.box(wood,18.8,.5,1.1,0,6.65,17.65);b.box(trim,18.4,.12,1.14,0,6.38,17.65);
    for(let x=-7.8;x<=7.8;x+=.4)b.cyl(Math.round(x*5)%2?curtain:curtainLight,.25,5,x,3.35,21.25,[],undefined,8);
    for(let x=-12;x<=12;x+=.6)b.box(wood,.025,1.3,.05,x,.7,21.56);
    b.box(plaster,28,10.8,.3,0,5.4,-22);b.box(wood,28,1.4,.4,0,.7,-21.8);for(let i=0;i<3;i++)b.box(wood,2,0.25*(i+1),0.65,-9.6,0.125*(i+1),17.8+i*0.65);
    b.text(o.banner,9,1.05,[0,7.6,21.55],[0,Math.PI,0],{bg:'#e0d6b8',color:'#39494d',accent:'#8e4351'});
    for(const x of [-10.5,10.5]){b.box(dark,2,2.8,0.25,x,1.4,21.55);for(const dx of [-0.48,0.48]){b.box(wood,0.9,2.55,0.05,x+dx,1.3,21.39);b.box(steel,0.05,0.4,0.06,x+dx*0.25,1.1,21.34);}}
    for(let k=0;k<3;k++){const z=-8+k*3.4;b.box(wood,0.12,2.7,0.1,-13.55,1.4,z);b.box(wood,0.12,2.7,0.1,-13.55,1.4,z+2.5);for(let y=0.3;y<2.8;y+=0.28)b.rod(wood,[-13.45,y,z],[-13.45,y,z+2.5],0.035);}
    const blue=b.mat('#216784'), white=b.mat('#f2edd5'), yellow=b.mat('#e8bd38');
    function paintCircle(m,r,w,x,z){b.add(b.ownGeo(new T.RingGeometry(r-w/2,r+w/2,72)),m,[x,.018,z],[1,1,1],[-Math.PI/2,0,0]);}
    function court(w,d,m){b.rect(m,w,d,0,0,0.07);b.stripe(m,[-w/2,0],[w/2,0],0.07);}
    if(['all','basketball'].includes(o.lines)){
      court(15,28,white);paintCircle(white,1.8,.055,0,0);
      for(const s of [-1,1]){b.rect(white,4.9,5.8,0,s*11.1,0.06);paintCircle(white,1.8,.05,0,s*8.2);
        const arc=[];for(let i=0;i<=48;i++){const a=i/48*Math.PI;arc.push([Math.cos(a)*6.2,s*(12.3-Math.sin(a)*6.2)]);}b.path(white,arc,0.06);}
    }
    if(['all','volleyball'].includes(o.lines)){court(9,18,blue);for(const z of [-3,3])b.stripe(blue,[-4.5,z],[4.5,z],0.07,0.024);}
    if(['all','badminton'].includes(o.lines)){court(6.1,13.4,yellow);for(const z of [-1.98,1.98,-5.94,5.94])b.stripe(yellow,[-3.05,z],[3.05,z],0.045,0.032);for(const x of [-2.59,2.59])b.stripe(yellow,[x,-6.7],[x,6.7],0.045,0.032);b.stripe(yellow,[0,-6.7],[0,-1.98],0.045,0.032);b.stripe(yellow,[0,1.98],[0,6.7],0.045,0.032);}
    const hoops=[];
    for(const s of [-1,1]){
      const g=b.group('folding-hoop',[0,6.5,s*15.8]);g.rotation.x=o.hoopsFolded?s*Math.PI/2:0;hoops.push([g,s]);
      b.rod(steel,[-0.7,0,0],[-0.7,-2.6,-s*1.4],0.045,g);b.rod(steel,[0.7,0,0],[0.7,-2.6,-s*1.4],0.045,g);
      b.box(white,1.8,1.05,0.08,0,-2.85,-s*1.4,[0,0,0],g);b.box(dark,0.65,0.45,0.09,0,-3.05,-s*1.42,[0,0,0],g);b.box(white,0.57,0.37,0.1,0,-3.05,-s*1.43,[0,0,0],g);
      b.ring(b.mat('#de6948'),0.23,0.022,[0,-3.45,-s*1.73],[Math.PI/2,0,0],g,24);
      for(let i=0;i<8;i++){const a=i/8*TAU;b.rod(white,[Math.cos(a)*0.23,-3.45,-s*1.73+Math.sin(a)*0.23],[Math.cos(a)*0.12,-3.85,-s*1.73+Math.sin(a)*0.12],0.008,g);}
    }
    b.handlers.set('hoopsFolded',v=>{for(const [g,s]of hoops)g.rotation.x=v?s*Math.PI/2:0;});
    if(o.bleachers)stand(b,{x:11.2,z:0,rows:3,columns:36,direction:1});else b.box(wood,0.6,1.6,18,13.3,0.8,0);
    const score=b.text('00 : 00',3.8,1.2,[-13.65,6.2,0],[0,Math.PI/2,0],{color:'#b6ff3c'});b.handlers.set('text',v=>score.set(v));
    // Window reflections and shadows are local, soft paintings on the varnish.
    const reflection=b.canvas(256,256,(c,w,h)=>{const g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,'rgba(255,237,188,.02)');g.addColorStop(.2,'rgba(255,237,188,.4)');g.addColorStop(.65,'rgba(255,246,214,.62)');g.addColorStop(1,'rgba(255,237,188,0)');c.fillStyle=g;c.fillRect(12,0,w-24,h);c.clearRect(w/2-3,0,6,h);c.clearRect(0,h/2-2,w,5);});
    const reflectMat=new T.MeshBasicMaterial({map:reflection.texture,color:evening?'#ffc48f':'#fff0c9',transparent:true,opacity:night?.08:.43,depthWrite:false,blending:T.AdditiveBlending});b.materials.add(reflectMat);
    for(let z=-18;z<=18;z+=6)b.add(b.geom('window-reflection',()=>new T.PlaneGeometry(1,1)),reflectMat,[evening?0:-6,.008,z+2],[evening?21:14,4.8,1],[-Math.PI/2,0,-.08]);
    if(windowRays.length)shafts(b,windowRays,evening?'#ffc38b':'#ffedba',evening?.18:.12);
    glows(b,lamps,night?3.3:1.8,night?'#ffce8e':'#f4e5bc',night?.6:.16);
    if(night)for(const z of [-12,0,12])pool(b,0,z,19,12,'#f8ca8c',.1,.008);
    const dust=b.child(particles.create(T,{style:'motes',count:160,spread:23,color:'#f7e2b3',seed:o.seed}));dust.object.position.set(0,1,0);
    // A clock, stored equipment and low wall panels establish a school-sized room.
    const clock=b.group('wall-clock',[0,8.8,21.35]);
    b.cyl(dark,.58,.1,0,0,0,[Math.PI/2,0,0],clock,40);b.cyl(b.mat('#e6dfc6'),.51,.12,0,0,-.03,[Math.PI/2,0,0],clock,40);
    for(let i=0;i<12;i++){const a=i/12*TAU;b.box(dark,.035,.09,.02,Math.sin(a)*.43,Math.cos(a)*.43,-.1,[0,0,-a],clock);}
    b.rod(dark,[0,0,-.12],[-.26,.16,-.12],.018,clock);b.rod(dark,[0,0,-.12],[.1,.34,-.12],.012,clock);
    const matBlue=b.mat('#386c82',{roughness:.94}),matEdge=b.mat('#22434f',{roughness:.9});
    for(let i=0;i<5;i++){b.box(matBlue,2.8,.18,1.4,-11.7,.1+i*.19,14);b.box(matEdge,2.85,.03,1.43,-11.7,.03+i*.19,14);}
    const cage=b.mat('#739096',{metalness:.65,roughness:.35});
    b.box(cage,1.8,.1,1.3,11.5,.25,17);for(const x of [10.6,12.4])for(const z of [16.35,17.65]){b.rod(cage,[x,.2,z],[x,1.5,z],.035);b.sphere(dark,.1,x,.1,z);}
    for(let y=.45;y<1.6;y+=.26){b.rect(cage,1.8,1.3,11.5,17,.025,y);}for(let x=10.6;x<=12.4;x+=.25)for(const z of [16.35,17.65])b.rod(cage,[x,.25,z],[x,1.5,z],.012);
    for(let i=0;i<12;i++)b.sphere(b.mat(i%3?'#c27b3e':'#d4c39b',{roughness:.65}),.23,11+(i%3)*.45,.45+Math.floor(i/6)*.42,16.65+Math.floor(i%6/3)*.5);
    contactShadow(b,{x:11.5,z:17,width:3,depth:2,opacity:.5});contactShadow(b,{x:-11.7,z:14,width:4,depth:2.5,opacity:.5});contactShadow(b,{x:0,z:-9,width:1.2,depth:1,opacity:.4});
    for(const x of [-10.5,10.5])pool(b,x,19.5,2.5,4,night?'#ffbf72':'#ffedc7',.15);
    for(const s of [-1,1])b.box(b.mat(s<0?'#ff6b4a':'#22a7b5'),0.14,0.012,0.34,s*0.24,0.01,-9);
    if(o.lights)rig(b,o.time,'gymnasium');
    return b.finish({centre:v3(T),courtCorners:[v3(T,-7.5,0,-14),v3(T,7.5,0,-14),v3(T,7.5,0,14),v3(T,-7.5,0,14)],hoopA:v3(T,0,3.05,-14.07),hoopB:v3(T,0,3.05,14.07),stageFront:v3(T,0,0.85,17.15),spawn:v3(T,0,0,-9),scoreboard:v3(T,-13.65,6.2,0),sun:v3(T,evening?-34:-20,evening?12:38,-24).normalize(),cameraDefault:camera(T,[11.6,3.1,-19.5],[-1,3.6,8]),cameraPortrait:camera(T,[0,1.95,-13.3],[0,2.8,17]),cameraReverse:camera(T,[-10.8,3.1,15],[1,3,-14]),cameraPlayer:camera(T,[0,1.7,-9],[0,2,16]),cameraSide:camera(T,[11,2.4,-8],[0,1,0])},{radius:28,height:12});
  });
export default descriptor;
