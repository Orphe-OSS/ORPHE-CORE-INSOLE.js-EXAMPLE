import {builder,define,option,seedOption,lightOption,bannerOption,rig,v3,camera,rng,arch} from './_shared.js';
import sky from '../env/sky.js';
import weather from '../env/weather.js';

export const descriptor=define('venue-street-course','venue','屋外コース','Street course','街、公園、海辺を選び、走るゲームのコースを作れます。','A seeded city, park or seaside route with trees, lamps, distance markers and start/finish arches.', ['outdoor','running','seeded'],[
  option('theme','場所','Theme','select','park',{choices:['city','park','seaside']}),option('length','コースの長さ','Course length','range',80,{min:20,max:240,step:10}),
  option('time','時間帯','Time of day','select','day',{choices:['day','sunset','night']}),option('weather','天気','Weather','select','clear',{choices:['clear','rain','snow']}),bannerOption,lightOption,seedOption
],(T,o)=>{
  const b=builder(T,'venue-street-course'),random=rng(o.seed),L=o.length;
  const road=b.mat(o.theme==='city'?'#384754':'#b7a78b'),grass=b.mat('#61836a'),stone=b.mat('#a5b3b5'),steel=b.mat('#34475b'),white=b.mat('#ecede1'),bark=b.mat('#795e46');
  b.box(o.theme==='seaside'?b.mat('#d3c4a1'):grass,70,0.4,L+30,0,-0.25,0);b.box(road,6,0.1,L+14,0,-0.05,0);
  for(const s of [-1,1]){b.box(stone,0.25,0.18,L+14,s*3.1,0.04,0);b.box(b.mat('#a8afa2'),2.4,0.08,L+14,s*4.45,0.01,0);}
  if(o.theme==='city')for(let z=-L/2;z<=L/2;z+=5)b.box(white,0.09,0.008,2.5,0,0.012,z);
  const route=[v3(T,0,0,-L/2),v3(T,0,0,L/2)];
  for(let z=-L/2;z<=L/2;z+=10){
    const d=Math.round(z+L/2);b.text(d+' m',0.7,0.35,[3.75,0.4,z],[0,Math.PI,0],{bg:'#142b37',color:'#f4f7ff'});
    b.box(steel,0.04,0.5,0.04,3.75,0.25,z);
    for(const s of [-1,1]){
      if(o.theme==='seaside'&&s<0)continue;
      const x=s*(7.5+random()*2),h=3+random()*2,pzTree=z+random()*2;
      b.cyl(bark,0.12,h,x,h/2,pzTree);
      const foliage=b.mat(['#346b58','#497a5a','#588962'][Math.floor(random()*3)]);
      b.cone(foliage,1.35,h*0.9,x,h+0.1,pzTree);b.cone(foliage,0.95,h*0.65,x,h+1.1,pzTree);
      b.cyl(steel,0.055,4.4,s*5.5,2.2,z+4);b.rod(steel,[s*5.5,4.4,z+4],[s*4.9,4.4,z+4],0.045);
      b.box(b.mat(o.time==='night'?'#fff1b9':'#c9ded7',{basic:true}),0.5,0.1,0.26,s*4.9,4.3,z+4);
      if(o.theme==='city'){
        const bw=5+random()*3,bh=5+random()*12,px=s*(13+bw/2),pz=z;
        b.box(b.mat(['#536779','#6f7881','#827b75'][Math.floor(random()*3)]),bw,bh,8,px,bh/2,pz);b.box(steel,bw+0.2,0.2,8.2,px,bh,pz);
        for(let y=1.6;y<bh-0.6;y+=1.5)for(let dz=-2.7;dz<=2.8;dz+=1.4){const lit=o.time==='night'&&random()>0.3;b.box(b.mat(lit?'#ffd6a0':'#273f50',{basic:lit}),0.025,0.85,0.7,px-s*(bw/2+0.02),y,pz+dz);}
      }
    }
    if(d%20===0){for(const x of [5.9,7.1])b.box(steel,0.06,0.45,0.45,x,0.225,z-2);for(let dz=-0.18;dz<0.2;dz+=0.12)b.box(bark,1.5,0.055,0.095,6.5,0.48,z-2+dz);b.box(bark,1.5,0.3,0.05,6.5,0.75,z-1.75);}
  }
  if(o.theme==='seaside'){
    b.box(b.mat('#407f95',{roughness:0.28,metalness:0.25}),55,0.06,L+30,-35,-0.13,0);
    for(let z=-L/2-8;z<L/2+8;z+=4){b.box(steel,0.06,1.1,0.06,-5.6,0.55,z);b.box(white,0.04,0.04,4,-5.6,1.1,z+2);}
    for(let x=-60;x<-8;x+=2.8)b.box(b.mat('#97b9bb'),0.05,0.008,L+20,x,-0.09,0);
  }
  arch(b,0,-L/2,6.8,4.1,o.banner,'#b6ff3c');arch(b,0,L/2,6.8,4.1,o.banner);
  b.child(sky.create(T,{style:o.time==='day'?'day':o.time==='sunset'?'golden-hour':'night',radius:500,seed:o.seed}));
  if(o.weather!=='clear')b.child(weather.create(T,{style:o.weather,width:36,count:500,seed:o.seed}));
  if(o.lights)rig(b,o.time,'street');
  return b.finish({spawn:v3(T,0,0,-L/2+3),startLine:v3(T,0,0,-L/2),finishLine:v3(T,0,0,L/2),route,lanes:[route],sun:v3(T,-20,38,-24).normalize(),cameraDefault:camera(T,[L*0.43+12,L*0.3+10,-L*0.58-14],[0,1,0]),cameraPlayer:camera(T,[0,1.7,-L/2+3],[0,1.7,L/2]),cameraSide:camera(T,[10,3,0],[0,1,5])},{radius:Math.hypot(60,L/2+15),height:19});
});
export default descriptor;
