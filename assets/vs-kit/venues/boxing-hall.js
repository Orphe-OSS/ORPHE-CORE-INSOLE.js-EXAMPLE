import {define,option,lightOption,bannerOption,seedOption,stand,v3,camera} from './_shared.js';
import {workshop} from '../props/_shared.js';
import crowd from '../env/crowd.js';

export const descriptor=define('venue-boxing-hall','venue','ボクシングホール','Boxing hall','青コーナーからリングに入り、対戦や打撃練習を演出できます。','A hot-lit canvas ring, padded corners and a glowing entrance surrounded by a dark audience.', ['indoor','combat','ring'],[
  option('crowdDensity','観客の多さ','Crowd density','range',.5,{min:0,max:1,step:.1}),bannerOption,
  option('logoText','リング中央の文字','Centre canvas text','text','ORPHE',{maxLength:24}),lightOption,seedOption
],(T,o)=>{
  const b=workshop(T,'venue-boxing-hall',o.seed),dark=b.mat('#101c2e'),steel=b.surface('metal','#607287'),ivory=b.mat('#d4dedb'),red=b.surface('fabric','#b84248'),blue=b.surface('fabric','#247fa8'),cyan=b.mat('#22e3ff',{emissive:'#22e3ff',emissiveIntensity:1.4});
  b.box(b.surface('rubber','#131d2b'),34,.24,40,0,-1.22,0);const wallPlane=b.geom('hall-wall',()=>new T.PlaneGeometry(1,1));b.add(wallPlane,dark,[0,5.3,19.8],[34,13,1],[0,Math.PI,0]);b.add(wallPlane,dark,[0,5.3,-19.8],[34,13,1]);
  const haze=b.canvas(512,256,(c,w,h)=>{const g=c.createRadialGradient(w*.5,h*.65,10,w*.5,h*.6,w*.7);g.addColorStop(0,'#20394b');g.addColorStop(.45,'#112334');g.addColorStop(1,'#0a1727');c.fillStyle=g;c.fillRect(0,0,w,h);}).texture;
  b.add(b.geom('front-atmosphere',()=>new T.PlaneGeometry(33,12)),b.mat('#ffffff',{basic:true,map:haze}),[0,4.6,-19.6]);
  for(const x of [-12,-6,0,6,12]){b.box(steel,.08,8,.04,x,3,-19.5);b.box(cyan,.06,.04,3.2,x,3.1,-19.46,[0,Math.PI/2,0]);}
  b.sign(o.banner,7,1.2,[0,3.4,-19.4],[],{led:true,accent:'#22e3ff'});
  // Single-sided enclosure keeps orbit/portrait establishing views from seeing a solid exterior wall.
  for(const s of [-1,1])b.add(wallPlane,dark,[s*17,3.3,0],[40,9,1],[0,-s*Math.PI/2,0]);
  const canvas=b.canvas(1024,1024,(c,w,h)=>{
    const gr=c.createRadialGradient(512,500,50,512,512,710);gr.addColorStop(0,'#58818a');gr.addColorStop(1,'#163a50');c.fillStyle=gr;c.fillRect(0,0,w,h);
    for(let y=0;y<h;y+=4){c.fillStyle='rgba(222,232,225,.035)';c.fillRect(0,y,w,1);}c.strokeStyle='#a8c0bc';c.lineWidth=3;c.strokeRect(94,94,836,836);
    c.save();c.translate(512,512);c.rotate(-Math.PI/4);c.strokeStyle='rgba(175,203,199,.24)';c.lineWidth=8;c.strokeRect(-200,-200,400,400);c.restore();c.textAlign='center';c.textBaseline='middle';c.font='700 112px sans-serif';c.fillStyle='#cee0d5';c.fillText(o.logoText,512,510,620);c.fillStyle='#22c8dd';c.fillRect(300,585,424,8);
  }).texture;
  b.round(b.surface('fabric','#192c41'),8.2,1.08,8.2,[0,-.58,0],.06);b.box(b.mat('#357282'),8,.08,8,0,-.05,0);b.add(b.geom('canvas',()=>new T.PlaneGeometry(7.96,7.96)),b.material('#ffffff',{map:canvas,roughness:.86}),[0,-.008,0],[1,1,1],[-Math.PI/2,0,0]);
  for(const s of [-1,1]){b.sign(o.banner,4.2,.5,[0,-.55,s*4.115],[0,s<0?Math.PI:0,0],{bg:'#13253b',accent:'#22e3ff'});for(let x=-3.9;x<4;x+=.25)b.box(b.mat('#25384c'),.02,.88,.015,x,-.6,s*4.108);b.box(cyan,7.8,.022,.022,0,-.15,s*4.12);}
  const corners=[],square=[[-3.25,-3.25],[3.25,-3.25],[3.25,3.25],[-3.25,3.25],[-3.25,-3.25]];
  for(const [x,z]of square.slice(0,4)){
    const m=x<0&&z<0?red:x>0&&z>0?blue:ivory;b.cyl(steel,.075,1.65,x,.74,z,[],undefined,16);b.round(m,.26,1.18,.26,[x,.8,z],.06,[0,Math.PI/4,0]);b.cyl(steel,.11,.045,x,1.58,z,[],undefined,16);corners.push(v3(T,x,0,z));
    for(let i=0;i<4;i++){const y=.38+i*.3;const nx=x-Math.sign(x)*.25,nz=z-Math.sign(z)*.25;b.rod(steel,[x,y,z],[nx,y,nz],.028);b.round(m,.19,.11,.15,[nx,y,nz],.035,[0,Math.PI/4,0]);}
  }
  for(let tier=0;tier<4;tier++)for(let i=0;i<4;i++){
    const [x,z]=square[i],[xx,zz]=square[i+1],h=.38+tier*.3,m=tier===0?blue:tier===3?red:ivory;
    b.tube(m,[[x,h,z],[(x+xx)/2,h-.085,(z+zz)/2],[xx,h,zz]],.031,undefined,24,6);
  }
  for(let i=0;i<4;i++)b.round(steel,1.15,.22*(i+1),.4,[-4.67,-1.1+.11*(i+1),-2.4+i*.38],.015);
  b.rod(steel,[-5.22,-.3,-2.4],[-5.22,.6,-1.3],.025);
  for(const s of [-1,1])for(const z of [-2.4,0,2.4]){b.round(b.surface('wood','#786449'),1.25,.07,1.65,[s*5.5,-.32,z],.018);for(const dz of [-.58,.58])b.box(steel,.06,.74,.06,s*5.5,-.72,z+dz);b.round(dark,.45,.035,.32,[s*5.5,-.263,z],.012);b.box(ivory,.22,.003,.28,s*5.5,-.24,z-.35);}
  b.lathe(b.mat('#c69d53',{metalness:.68,roughness:.3}),[[0,0],[.12,0],[.11,.05],[.07,.12],[.02,.13],[0,.13]],[-5.5,-.26,1.95],undefined,24);b.rod(steel,[-5.32,-.25,1.95],[-5.14,-.2,2.12],.018);
  const seats=[];for(const s of [-1,1])seats.push(...stand(b,{x:s*8,z:0,rows:5,columns:40,direction:s}));
  if(o.crowdDensity)b.child(crowd.create(T,{seats:seats.filter((_,i)=>i%10<o.crowdDensity*10),count:1000,seed:o.seed,theme:'neutral'}));
  for(const s of [-1,1])for(const y of [6.35,6.7]){b.rod(steel,[-4.7,y,s*4.7],[4.7,y,s*4.7],.055);b.rod(steel,[s*4.7,y,-4.7],[s*4.7,y,4.7],.055);}
  for(const s of [-1,1])for(let x=-4.7;x<4.6;x+=.8){b.rod(steel,[x,6.35,s*4.7],[x+.8,6.7,s*4.7],.022);b.rod(steel,[s*4.7,6.35,x],[s*4.7,6.7,x+.8],.022);}
  const lamp=b.mat('#dce7d9',{emissive:'#e8e8cf',emissiveIntensity:2.5});
  for(const s of [-1,1])for(const x of [-2.8,0,2.8]){b.cyl(dark,.23,.32,x,6.14,s*4.7,[],undefined,16);b.cyl(lamp,.19,.025,x,5.97,s*4.7,[],undefined,16);b.halo('#cde8ff',1.8,1.8,[x,5.95,s*4.7],[Math.PI/2,0,0]);}
  b.box(b.mat('#213c50'),2.8,.16,11,0,-.59,10,[.095,0,0]);for(const s of [-1,1])b.box(cyan,.055,.04,11,s*1.4,-.49,10,[.095,0,0]);
  for(const x of [-2.25,2.25]){b.box(dark,.5,4,.7,x,.9,16);b.box(cyan,.08,3.7,.73,x,.9,16);b.halo('#22e3ff',1.5,4,[x,.9,15.61]);}
  b.box(dark,5,1,.7,0,3.2,16);b.sign(o.banner,4.3,.7,[0,3.2,15.62],[0,Math.PI,0],{led:true});b.sign(o.banner,7,1,[0,6,19.6],[0,Math.PI,0],{led:true,accent:'#b6ff3c'});
  if(o.lights){const g=b.group('light-rig');g.add(new T.HemisphereLight('#789ec9','#131828',.46));const key=new T.SpotLight('#ffe8cf',180,24,.66,.75,1.3);key.position.set(-2,6,1);key.target.position.set(0,0,0);key.castShadow=true;key.shadow.mapSize.set(1024,1024);key.shadow.bias=-.0004;const rim=new T.SpotLight('#70cfff',110,25,.72,.9,1.3);rim.position.set(3,6,-3);rim.target.position.set(0,.8,0);const fill=new T.DirectionalLight('#aac7ee',.45);fill.position.set(-5,3,-6);g.add(key,key.target,rim,rim.target,fill);}
  return b.finish({ringCorners:corners,redCorner:v3(T,-2.6,0,-2.6),blueCorner:v3(T,2.6,0,2.6),centre:v3(T),spawn:v3(T,0,0,-2.1),entrance:v3(T,0,-.98,15),sun:v3(T,-2,6,1).normalize(),cameraDefault:camera(T,[13,8,-15],[0,1.1,1]),cameraPlayer:camera(T,[2.55,1.65,2.55],[-.3,1.2,-.5]),cameraSide:camera(T,[6,3,-5],[0,.8,0])},{radius:27,height:10});
});
export default descriptor;
