import { builder, define, option, seedOption, lightOption, bannerOption, rig, v3, camera, stand, arch, TAU, rng, clamp } from './_shared.js';
import crowd from '../env/crowd.js';
import sky from '../env/sky.js';
import flashes from '../env/camera-flashes.js';
import { glows, pool, shafts, liveScreen, grain, contactShadow, horizonHaze } from '../env/_art.js';

const laneWidth=1.22, innerRadius=36.5, halfStraight=42.195;
export const descriptor=define('venue-athletics-stadium','venue','陸上スタジアム','Athletics stadium',
  '8レーンのトラックと観客席を備え、短距離走や跳躍のゲームに使えます。','An eight-lane stadium for sprinting, relay and jumping games; illustrative, not a certified competition plan.',
  ['outdoor','track','night'],[
    option('layout','トラックの形','Track layout','select','oval',{choices:['straight100','curve','oval']}),
    option('time','時間帯','Time of day','select','night',{choices:['day','sunset','night']}),
    option('standSize','観客席の大きさ','Stand size','select','medium',{choices:['small','medium','large']}),
    option('trackColor','トラックの色','Track colour','select','red',{choices:['red','blue','mint']}),
    option('crowdDensity','観客の多さ','Crowd density','range',0.82,{min:0,max:1,step:0.05}),
    option('soccerLines','芝生のサッカー線','Soccer pitch lines','boolean',true),bannerOption,lightOption,seedOption
  ],(T,o)=>{
    const b=builder(T,'venue-athletics-stadium'),random=rng(o.seed);
    const night=o.time==='night',sunset=o.time==='sunset';
    const trackMap=grain(b,random,{base:'#c3b7ac',light:'#f1e0ce',repeat:42});
    const palette={red:['#a84240','#af4b47'],blue:['#286d9b','#307ca5'],mint:['#31877e','#3b9487']}[o.trackColor];
    const grass=b.mat('#315e4c'), grass2=b.mat('#376754'), asphalt=b.mat('#162634'), white=b.mat('#f2ead9'), concrete=b.mat('#334357'), steel=b.mat('#61758e');
    const cyan=b.mat('#22e3ff',{basic:true,side:T.DoubleSide}), lime=b.mat('#b6ff3c',{basic:true,side:T.DoubleSide});
    const oval=o.layout==='oval',curve=o.layout==='curve',h=oval?halfStraight:0;
    const extent=oval?103:curve?69:76;
    b.cyl(b.mat(night?'#152337':sunset?'#3d4550':'#536975'),320,.3,0,-.5,0,[],undefined,96);
    b.box(asphalt,172,0.5,extent*2+35,0,-0.4,0);
    if(!oval){b.box(grass,60,0.04,110,-35,-0.09,0);for(let z=-48;z<49;z+=12)b.box(grass2,55,0.012,6,-35,-0.062,z);}
    function loop(radius) {
      const points=[];
      if(curve) { for(let i=0;i<=96;i++) { const a=-Math.PI/2+i/96*Math.PI; points.push([Math.cos(a)*radius,Math.sin(a)*radius]); } }
      else { points.push([radius,-h],[radius,h]); for(let i=1;i<=64;i++) { const a=i/64*Math.PI; points.push([Math.cos(a)*radius,h+Math.sin(a)*radius]); } points.push([-radius,-h]); for(let i=1;i<=64;i++) { const a=Math.PI+i/64*Math.PI; points.push([Math.cos(a)*radius,-h+Math.sin(a)*radius]); } }
      return points;
    }
    function ribbon(a,c,m) {
      const pos=[],uv=[]; for(let i=1;i<a.length;i++) { const p=a[i-1],q=a[i],r=c[i-1],s=c[i]; pos.push(p[0],0,p[1],q[0],0,q[1],r[0],0,r[1],q[0],0,q[1],s[0],0,s[1],r[0],0,r[1]); }
      const g=b.ownGeo(new T.BufferGeometry());g.setAttribute('position',new T.Float32BufferAttribute(pos,3));for(let i=0;i<pos.length;i+=3)uv.push(pos[i]/120,pos[i+2]/120);g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.computeVertexNormals();
      b.add(g,m);
    }
    if(oval){
      const edge=loop(innerRadius-0.12),pos=[];
      for(let i=1;i<edge.length;i++)pos.push(0,-0.06,0,edge[i][0],-0.06,edge[i][1],edge[i-1][0],-0.06,edge[i-1][1]);
      const g=b.ownGeo(new T.BufferGeometry());g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.computeVertexNormals();b.add(g,grass);
      for(let z=-66;z<=66;z+=12){const far=Math.max(0,Math.abs(z)+3-halfStraight),w=2*Math.sqrt((innerRadius-0.5)**2-far*far);b.box(grass2,w,0.012,6,0,-0.032,z);}
    }
    const lanes=[];
    for(let lane=0;lane<8;lane++) {
      const mat=b.mat(palette[lane%2],{side:T.DoubleSide,map:trackMap,roughness:.89,metalness:0});
      if(oval||curve) { ribbon(loop(innerRadius+lane*laneWidth),loop(innerRadius+(lane+1)*laneWidth),mat); lanes.push(loop(innerRadius+(lane+0.5)*laneWidth).map(p=>v3(T,p[0],0,p[1]))); }
      else { const x=(lane-3.5)*laneWidth; b.box(mat,laneWidth,0.04,120,x,-0.02,0);lanes.push([v3(T,x,0,-50),v3(T,x,0,50)]); }
    }
    for(let lane=0;lane<=8;lane++) {
      if(oval||curve) b.path(white,loop(innerRadius+lane*laneWidth),0.05,0.035);
      else b.stripe(white,[(lane-4)*laneWidth,-60],[(lane-4)*laneWidth,60]);
    }
    const trackX=oval?innerRadius+laneWidth*4:0, startZ=oval?-37:curve?-innerRadius-4.88:-50,finishZ=oval?37:curve?innerRadius+4.88:50;
    if(!curve) {
      b.stripe(white,[trackX-4.88,startZ],[trackX+4.88,startZ],0.12);b.stripe(white,[trackX-4.88,finishZ],[trackX+4.88,finishZ],0.12);
      for(let i=0;i<8;i++) { const x=trackX+(i-3.5)*laneWidth; b.text(String(i+1),0.72,1.15,[x,0.023,startZ-1.6],[-Math.PI/2,0,Math.PI],{bg:'rgba(0,0,0,0)',rule:false,transparent:true}); }
      for(const z of [startZ+20,startZ+40,startZ+60]) for(let i=0;i<8;i++) b.stripe(lime,[trackX+(i-3.7)*laneWidth,z],[trackX+(i-3.3)*laneWidth,z],0.09,0.02);
      arch(b,trackX,finishZ+3,11,5.5,o.banner);arch(b,trackX,startZ-5,11,4.6,o.banner,'#b6ff3c');
    } else {
      b.stripe(white,[0,-innerRadius],[0,-innerRadius-8*laneWidth],0.12); b.stripe(white,[0,innerRadius],[0,innerRadius+8*laneWidth],0.12);
      for(let i=0;i<8;i++) b.text(String(i+1),0.6,0.9,[1.5,0.024,-innerRadius-(i+0.5)*laneWidth],[-Math.PI/2,0,Math.PI/2],{bg:'rgba(0,0,0,0)',rule:false,transparent:true});
      arch(b,0,finishZ+4,11,5,o.banner);
    }
    const fieldX=oval?0:-30;
    if(o.soccerLines) {
      b.rect(white,42,68,fieldX,0,0.08); b.stripe(white,[fieldX-21,0],[fieldX+21,0],0.08);
      const circle=Array.from({length:65},(_,i)=>[fieldX+8*Math.cos(i/64*TAU),8*Math.sin(i/64*TAU)]); b.path(white,circle,0.08);
      for(const s of [-1,1]) { b.rect(white,24,12,fieldX,s*28,0.08); b.rect(white,11,4,fieldX,s*32,0.08); }
    }
    const jumpX=oval?28:-10;
    b.box(b.mat(palette[0]),1.65,0.02,45,jumpX,0.01,-6);b.stripe(white,[jumpX-0.7,-28],[jumpX-0.7,16]);b.stripe(white,[jumpX+0.7,-28],[jumpX+0.7,16]);
    b.box(concrete,3.7,0.12,9.5,jumpX,-0.01,23);b.box(b.mat('#d2b993'),3.3,0.1,9.1,jumpX,0.02,23);
    for(let z=19;z<27;z+=0.5) b.box(b.mat('#b49c7f'),3.15,0.009,0.014,jumpX,0.075,z);
    b.box(white,1.5,0.035,0.22,jumpX,0.025,16);
    const rows={small:12,medium:18,large:24}[o.standSize],seatPositions=[];
    const bowlH=oval?halfStraight:curve?8:48,bowlX=oval||curve?0:-23;
    function bowlPoint(radius,u){
      const perimeter=4*bowlH+TAU*radius,s=u*perimeter;
      if(s<2*bowlH)return [bowlX+radius,-bowlH+s];
      if(s<2*bowlH+Math.PI*radius){const a=(s-2*bowlH)/radius;return [bowlX+Math.cos(a)*radius,bowlH+Math.sin(a)*radius];}
      if(s<4*bowlH+Math.PI*radius)return [bowlX-radius,bowlH-(s-2*bowlH-Math.PI*radius)];
      const a=Math.PI+(s-4*bowlH-Math.PI*radius)/radius;return [bowlX+Math.cos(a)*radius,-bowlH+Math.sin(a)*radius];
    }
    function band(r1,y1,r2,y2,material){
      const pos=[],uv=[];for(let i=0;i<192;i++){const a=bowlPoint(r1,i/192),c=bowlPoint(r2,i/192),d=bowlPoint(r1,(i+1)/192),e=bowlPoint(r2,(i+1)/192);pos.push(a[0],y1,a[1],d[0],y1,d[1],c[0],y2,c[1],d[0],y1,d[1],e[0],y2,e[1],c[0],y2,c[1]);uv.push(i/192,0,(i+1)/192,0,i/192,1,(i+1)/192,0,(i+1)/192,1,i/192,1);}
      const g=b.ownGeo(new T.BufferGeometry());g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.computeVertexNormals();b.add(g,material);
    }
    const seatMat=b.mat('#315c7b',{side:T.DoubleSide}),seatAlt=b.mat('#519695',{side:T.DoubleSide});
    const seatGeo=b.geom('stadium-seat',()=>{const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute([-.26,.12,-.2,.26,.12,.2,.26,.12,-.2,-.26,.12,-.2,-.26,.12,.2,.26,.12,.2,-.26,.12,-.2,.26,.58,-.2,-.26,.58,-.2,-.26,.12,-.2,.26,.12,-.2,.26,.58,-.2],3));g.computeVertexNormals();return g;});
    const warm=b.mat(night?'#e8ac66':'#ac9679',{basic:true,side:T.DoubleSide}),roof=b.mat('#34465f',{side:T.DoubleSide,emissive:'#284362',emissiveIntensity:.32,metalness:.2,roughness:.65});
    band(47.5,.1,53,.1,b.mat('#334354'));band(53,.1,53,2,concrete);
    for(let row=0;row<rows;row++){
      const tier=Math.floor(row/6),r=53+row*1.05+tier*2.6,y=2+row*.79+tier*1.35;
      band(r,y,r+1.05,y,concrete);band(r+1.05,y,r+1.05,y+.79,b.mat('#1c2b42',{side:T.DoubleSide}));
      if(row%6===0){band(r-.2,y+.03,r-.12,y+.03,warm);band(r-.28,y+.75,r-.24,y+.75,steel);}
      for(let i=0;i<320;i++){if(i%32>=29)continue;const p=bowlPoint(r+.3,(i+.5)/320),next=bowlPoint(r+.3,(i+1)/320),angle=Math.atan2(next[0]-p[0],next[1]-p[1]);
        b.add(seatGeo,(i+row)%9<2?seatAlt:seatMat,[p[0],y,p[1]],[1,1,1],[0,angle+Math.PI/2,0]);seatPositions.push([p[0],y+.2,p[1]]);
      }
    }
    const outer=53+rows*1.05+Math.floor(rows/6)*2.6,roofY=2+rows*.79+Math.floor(rows/6)*1.35+5;
    band(outer,0,outer,roofY,roof);band(51,roofY-.9,outer+3,roofY,roof);
    band(51,roofY-.94,51.35,roofY-.94,cyan);band(55,roofY-.78,55.2,roofY-.78,warm);
    const roofLights=[];
    for(let i=0;i<32;i++){
      const p=bowlPoint(outer-.5,i/32),inner=bowlPoint(51,i/32);
      b.rod(steel,[p[0],0,p[1]],[p[0],roofY+1,p[1]],.2);
      b.rod(steel,[p[0],roofY+1,p[1]],[inner[0],roofY-.9,inner[1]],.12);
      b.rod(steel,[p[0],roofY-3,p[1]],[inner[0],roofY-.9,inner[1]],.07);
      const q=bowlPoint(52,i/32);b.box(b.mat('#e7f2ff',{basic:true}),2,.12,.7,q[0],roofY-1,q[1]);roofLights.push([q[0],roofY-1.2,q[1]]);
    }
    glows(b,roofLights,night?9:4,'#b5ddff',night?.7:.25);
    const chosen=seatPositions.filter((_,i)=>((i*73)%101)/101<o.crowdDensity);
    const audiences=[];
    if(chosen.length){
      // Keep close rows volumetric; distant rows use the flat-crowned silhouette at 28 triangles.
      const nearCount=Math.min(chosen.length,Math.floor(220*o.crowdDensity));
      if(nearCount)audiences.push(b.child(crowd.create(T,{seats:chosen.slice(0,nearCount),count:nearCount,seed:o.seed,excitement:.32})));
      const rest=chosen.slice(nearCount),count=Math.min(rest.length,Math.floor(1400*o.crowdDensity));
      if(count)audiences.push(b.child(crowd.create(T,{seats:Array.from({length:count},(_,i)=>rest[Math.floor(i*rest.length/count)]),count,detail:'distant',seed:o.seed+1,excitement:.32})));
    }
    const flash=b.child(flashes.create(T,{radius:60,intensity:night?.65:.12,seed:o.seed}));
    b.handlers.set('excitement',v=>{for(const audience of audiences)audience.setState('excitement',v);flash.setState('intensity',clamp(v,0,1)*(night?.8:.15));});
    b.handlers.set('wave',v=>{for(const audience of audiences)audience.setState('wave',v);});
    // One repeating local canvas gives the LED ribbon readable detail without dozens of textures.
    const led=liveScreen(b,{title:o.banner,width:13,height:.9,position:[trackX+7,.72,0],rotation:[0,-Math.PI/2,0],accent:'#b6ff3c',scroll:true});
    const ledMat=led.mesh.material;led.mesh.visible=false;
    for(const side of [-1,1])for(let z=-48;z<=48;z+=14){
      // Keep trackside furniture outside the curved lanes as well as the straights.
      const a=curve&&side>0?z/48*(Math.PI/2-.1):0;
      const x=curve&&side>0?48.6*Math.cos(a):side<0?(oval?-49:-55):(oval?49:9),boardZ=curve&&side>0?48.6*Math.sin(a):z;
      b.box(b.mat('#172238'),.3,1.35,13.5,x,.675,boardZ,[0,-a,0]);
      b.add(b.geom('led-ribbon',()=>new T.PlaneGeometry(1,1)),ledMat,[x-side*.17*Math.cos(a),.8,boardZ-side*.17*Math.sin(a)],[13.2,.86,1],[0,-a-side*Math.PI/2,0]);
    }
    const horizon=b.mat(night?'#27314b':sunset?'#766974':'#839aa4',{basic:true});
    for(let i=0;i<84;i++){const a=i/84*TAU,r=150+random()*75,h=5+random()*20,x=Math.cos(a)*r,z=Math.sin(a)*r;b.box(horizon,4+random()*10,h,6+random()*7,x,h/2-.2,z);}
    const rayData=[];
    for(const x of (oval?[-54,54]:[-60,16])) for(const z of [-58,58]) {
      b.cyl(steel,0.28,25,x,12.5,z);
      b.box(concrete,5.6,2.7,0.7,x,25,z);
      for(let i=0;i<6;i++) for(let j=0;j<2;j++) b.box(b.mat('#f5f8ff',{basic:true}),0.65,0.72,0.8,x+(i-2.5)*0.82,24.5+j*1.05,z);
      glows(b,[[x,25,z]],night?16:6,'#c8e6ff',night?.9:.25);
      if(night)rayData.push({a:[x,24,z],c:[x*.6,0,z*.6],width:8});
      b.rod(steel,[x-1.5,0,z],[x,23,z],0.09);b.rod(steel,[x+1.5,0,z],[x,23,z],0.09);
    }
    if(night){shafts(b,rayData,'#adcfff',.13);for(const z of [-35,8,38])pool(b,trackX,z,22,30,'#bfdcff',.13);}
    const screenZ=oval?92:curve?58:68;
    for(const x of [-7,7]) b.box(steel,0.65,14,0.65,x,7,screenZ);
    b.box(concrete,21,8.7,1.2,0,15,screenZ);b.box(cyan,21.1,0.14,1.25,0,19.4,screenZ);
    const board=liveScreen(b,{title:o.banner,width:19.5,height:6,position:[0,15,screenZ-.62],accent:'#22e3ff'});b.handlers.set('text',v=>board.set(v));b.handlers.set('screen',v=>board.set(v));
    const timing=liveScreen(b,{title:'00 : 00.00',width:8.5,height:1.35,position:[trackX,6.35,finishZ+3-.28],accent:'#b6ff3c'});b.handlers.set('timer',v=>{const n=clamp(v,0,5999.99);timing.set(Math.floor(n/60).toString().padStart(2,'0')+' : '+(n%60).toFixed(2).padStart(5,'0'));});
    const flagMat=b.mat('#22c6d9',{roughness:.95,side:T.DoubleSide}),flagLime=b.mat('#c2d65b',{roughness:.95,side:T.DoubleSide});
    for(let i=0;i<10;i++){const a=-Math.PI/2+(i+.6)/10*Math.PI,x=curve?49.5*Math.cos(a):trackX+9,z=curve?49.5*Math.sin(a):startZ+i*8;b.cyl(steel,.05,4,x,2,z);b.box(i%2?flagMat:flagLime,1.2,.65,.035,x+.6,3.55,z,[0,.2,0]);}
    for(let i=0;i<10;i++){const a=Math.PI/2-.3+i*.015,x=curve?48.4*Math.cos(a):trackX+7,z=curve?48.4*Math.sin(a):finishZ-8+i*.75;b.box(b.mat('#3d586b'),.43,.65,.35,x,.45,z);b.sphere(b.mat('#b68d6e'),.13,x,.95,z);b.box(b.mat('#243146'),.26,.22,.36,x-.2,.83,z);b.cyl(steel,.07,.25,x-.39,.83,z,[0,0,Math.PI/2]);}
    // A dark opening, rim and steps read as a tunnel without an expensive interior.
    b.box(b.mat('#060c18'),7,4,1,0,2,-screenZ);for(const x of [-3.8,3.8])b.box(concrete,0.5,4.5,2,x,2.25,-screenZ);b.box(concrete,8.1,0.5,2,0,4.5,-screenZ);
    for(let i=0;i<6;i++)b.box(b.mat('#9cabb9'),5,0.1,0.25,trackX+8,0.05,finishZ-7+i*0.7);
    b.box(asphalt,4,0.1,8,trackX+8,-0.01,finishZ-5);b.rect(white,4,8,trackX+8,finishZ-5);
    b.child(sky.create(T,{style:o.time==='day'?'day':o.time==='sunset'?'golden-hour':'night',radius:400,seed:o.seed}));
    horizonHaze(b,{radius:83,height:38,color:night?'#6482a9':sunset?'#c9a18f':'#afc3d3',opacity:night?.23:.12});
    if(o.lights)rig(b,o.time,'stadium');
    const spawn=curve?v3(T,2,0,startZ):v3(T,trackX-0.61,0,startZ-2);
    contactShadow(b,{x:spawn.x,z:spawn.z,width:1.1,depth:1.6,opacity:.5,y:.05});
    const anchors={screen:board.mesh,lanes,startLine:v3(T,trackX,0,startZ),finishLine:v3(T,trackX,0,finishZ),jumpPit:v3(T,jumpX,0,23),scoreboard:v3(T,0,15,screenZ),podium:v3(T,fieldX,0,39),spawn,sun:v3(T,sunset?-34:-20,sunset?12:38,-24).normalize(),
      cameraDefault:camera(T,[oval?30:curve?-8:10,18,oval?-58:curve?-48:-52],[oval?0:curve?24:-16,7,curve?0:25]),
      cameraPortrait:curve?camera(T,[-4,1.85,startZ-1],[20,2.6,startZ+6]):camera(T,[trackX-.61,1.85,startZ-6],[trackX-.61,2.6,startZ+25]),
      cameraReverse:curve?camera(T,[-6,2.3,finishZ],[18,2,finishZ-5]):camera(T,[trackX,2.3,finishZ+1],[trackX,3,startZ]),
      cameraHero:camera(T,[spawn.x,1.7,spawn.z],curve?[18,1.7,startZ+5]:[spawn.x,2.4,finishZ]),
      cameraFinish:camera(T,[trackX+14,5.5,finishZ+12],[trackX,1,finishZ-8]),cameraSide:camera(T,[trackX+23,4,0],[trackX,1,5]),
      cameraPlayer:camera(T,[spawn.x,1.7,spawn.z],curve?[18,1.7,startZ+5]:[spawn.x,1.7,finishZ])};
    return b.finish(anchors,{radius:oval?137:112,height:Math.max(28,roofY+1)});
  });
export default descriptor;
