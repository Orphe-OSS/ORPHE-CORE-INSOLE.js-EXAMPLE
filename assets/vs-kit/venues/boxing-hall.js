import {builder,define,option,lightOption,bannerOption,seedOption,rig,stand,v3,camera,arch} from './_shared.js';
import crowd from '../env/crowd.js';

export const descriptor=define('venue-boxing-hall','venue','ボクシングホール','Boxing hall','リングと入場路のある会場で、対戦や打撃練習を演出します。','A raised ring with sagging ropes, corner pads, overhead trusses and an entrance ramp.', ['indoor','combat','ring'],[
  option('crowdDensity','観客の多さ','Crowd density','range',0.5,{min:0,max:1,step:0.1}),bannerOption,lightOption,seedOption
],(T,o)=>{
  const b=builder(T,'venue-boxing-hall'),dark=b.mat('#111d30'),steel=b.mat('#6f829c'),white=b.mat('#dce6ee'),red=b.mat('#d8605d'),blue=b.mat('#3f98c7'),cyan=b.mat('#22e3ff',{basic:true});
  b.box(dark,30,0.3,36,0,-1.25,0);b.box(b.mat('#070d1a'),30,9,0.3,0,3.35,18);
  b.box(b.mat('#172e4a'),8,1,8,0,-0.55,0);b.box(b.mat('#58969c',{roughness:0.9}),7.9,0.06,7.9,0,-0.03,0);b.rect(white,6,6,0,0,0.03,0.015);
  for(const s of [-1,1])b.text(o.banner,5,0.55,[0,-0.5,s*4.01],[0,s<0?Math.PI:0,0]);
  const corners=[];
  for(const x of [-3.15,3.15])for(const z of [-3.15,3.15]){
    const m=x<0&&z<0?red:x>0&&z>0?blue:white;b.cyl(steel,0.08,1.6,x,0.75,z);b.box(m,0.23,1.1,0.23,x,0.84,z,[0,Math.PI/4,0]);corners.push(v3(T,x,0,z));
  }
  const square=[[-3.15,-3.15],[3.15,-3.15],[3.15,3.15],[-3.15,3.15],[-3.15,-3.15]];
  for(let tier=0;tier<4;tier++)for(let edge=1;edge<square.length;edge++){
    const a=square[edge-1],c=square[edge],h=0.42+tier*0.29,m=tier===3?red:tier===0?blue:white;
    for(let i=1;i<=18;i++){const u=(i-1)/18,v=i/18;b.rod(m,[a[0]+(c[0]-a[0])*u,h-Math.sin(u*Math.PI)*0.075,a[1]+(c[1]-a[1])*u],[a[0]+(c[0]-a[0])*v,h-Math.sin(v*Math.PI)*0.075,a[1]+(c[1]-a[1])*v],0.023);}
  }
  for(let i=0;i<4;i++)b.box(steel,1.1,(i+1)*0.25,0.38,-4.6,-1.1+(i+1)*0.125,-2.6+i*0.38);
  for(const s of [-1,1])for(const z of [-2.3,0,2.3]){b.box(b.mat('#d3c2a8'),1.2,0.08,1.6,s*5.5,-0.32,z);for(const dz of [-0.55,0.55])b.box(steel,0.05,0.7,0.05,s*5.5,-0.7,z+dz);b.box(dark,0.45,0.04,0.3,s*5.5,-0.26,z);}
  const seats=[];for(const s of [-1,1])seats.push(...stand(b,{x:s*8,z:0,rows:6,columns:44,direction:s}));
  if(o.crowdDensity)b.child(crowd.create(T,{seats:seats.filter((_,i)=>i%10<o.crowdDensity*10),count:1300,seed:o.seed,theme:'neutral'}));
  for(const x of [-5,5])for(const z of [-5,5])b.rod(steel,[x,-1.1,z],[x,7,z],0.08);
  for(const s of [-1,1]){
    for(const y of [6.5,7]){b.rod(steel,[-5,y,s*5],[5,y,s*5],0.065);b.rod(steel,[s*5,y,-5],[s*5,y,5],0.065);}
    for(let x=-5;x<5;x+=1){b.rod(steel,[x,6.5,s*5],[x+1,7,s*5],0.025);b.rod(steel,[s*5,6.5,x],[s*5,7,x+1],0.025);}
    for(const x of [-3,0,3]){b.cyl(dark,0.22,0.4,x,6.35,s*5);b.cyl(b.mat('#e0f2ff',{basic:true}),0.18,0.025,x,6.13,s*5);}
  }
  b.box(b.mat('#243950'),3,0.12,12,0,-1.04,11);for(const s of [-1,1])b.box(cyan,0.06,0.04,12,s*1.4,-0.95,11);arch(b,0,16,4.5,4,o.banner);
  b.text(o.banner,6,1.3,[0,5.6,17.7],[0,Math.PI,0]);if(o.lights)rig(b,'night','boxing');
  return b.finish({ringCorners:corners,redCorner:v3(T,-2.6,0,-2.6),blueCorner:v3(T,2.6,0,2.6),centre:v3(T),spawn:v3(T,0,0,-2.1),entrance:v3(T,0,-0.98,15),sun:v3(T,-20,38,-24).normalize(),cameraDefault:camera(T,[19,15,-23],[0,1,0]),cameraPlayer:camera(T,[0,1.7,-2.1],[0,1.5,2.3]),cameraSide:camera(T,[6,3,-5],[0,0.8,0])},{radius:24,height:9});
});
export default descriptor;
