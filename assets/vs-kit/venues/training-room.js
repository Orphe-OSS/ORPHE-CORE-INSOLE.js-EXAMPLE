import {builder,define,option,lightOption,rig,v3,camera} from './_shared.js';

export const descriptor=define('venue-training-room','venue','練習と装着の部屋','Training room','0.5 mの床目盛りがある静かな部屋で、装着説明や姿勢練習に使えます。','A calm calibration room with a half-metre grid, height marks and an optional stylised mirror.', ['tutorial','calibration','indoor'],[
  option('mirror','鏡のパネル','Mirror panel','boolean',true),option('grid','床の目盛り','Floor grid','boolean',true),lightOption
],(T,o)=>{
  const b=builder(T,'venue-training-room'),floor=b.mat('#b4c7c4',{roughness:0.68}),wall=b.mat('#dbe5db'),wood=b.mat('#baa085'),ink=b.mat('#4a646c'),cyan=b.mat('#1d8391');
  b.box(floor,24,0.2,24,0,-0.1,0);b.box(wall,14,4.2,0.2,0,2.1,6);b.box(wall,0.2,4.2,10,-7,2.1,1);
  b.box(wood,14,0.12,0.1,0,0.06,5.85);b.box(wood,0.1,0.12,10,-6.85,0.06,1);
  if(o.grid)for(let i=-10;i<=10;i++){const m=i%2===0?ink:b.mat('#849f9f');b.stripe(m,[i*0.5,-5],[i*0.5,5],i%2===0?0.012:0.006,0.009);b.stripe(m,[-5,i*0.5],[5,i*0.5],i%2===0?0.012:0.006,0.009);}
  b.rect(cyan,1.5,2,0,0,0.045,0.02);b.stripe(cyan,[-0.1,0],[0.1,0],0.025);b.stripe(cyan,[0,-0.1],[0,0.1],0.025);
  b.box(wood,1.2,3.2,0.04,-4.8,1.6,5.85);
  for(let i=1;i<=30;i++){const y=i*0.1;b.box(ink,i%5===0?0.45:0.2,0.012,0.02,-4.85,y,5.82);if(i%5===0)b.text((i/10).toFixed(1)+' m',0.48,0.15,[-4.38,y,5.8],[0,Math.PI,0],{bg:'#baa085',color:'#233c46',rule:false});}
  if(o.mirror){b.box(wood,4.2,2.7,0.08,1,1.65,5.8);b.box(b.mat('#9bb8bc',{metalness:0.65,roughness:0.12}),4,2.5,0.04,1,1.65,5.74);for(const x of [0,0.3])b.box(b.mat('#dcebea',{basic:true,transparent:true,opacity:0.2}),0.16,2.3,0.015,x+1,1.65,5.71,[0,0,-0.24]);}
  b.box(wood,2.2,0.08,0.5,4,0.48,5.25);for(const x of [3.2,4.8])b.box(ink,0.06,0.46,0.36,x,0.23,5.25);
  const glass=b.mat('#e4f4eb',{basic:true});b.box(glass,0.04,2.5,4,-6.88,2.6,-0.5);for(const z of [-2.5,-0.5,1.5])b.box(wood,0.1,2.7,0.06,-6.8,2.6,z);
  if(o.lights)rig(b,'day','training');
  return b.finish({centre:v3(T),spawn:v3(T,0,0,-2.3),mirror:v3(T,1,1.65,5.7),heightWall:v3(T,-4.8,0,5.8),sun:v3(T,-20,38,-24).normalize(),cameraDefault:camera(T,[13,9,-13],[0,1,1]),cameraPlayer:camera(T,[0,1.7,-2.3],[0,1.6,5.7]),cameraSide:camera(T,[5,2,-3],[0,1,2])},{radius:17,height:4.2});
});
export default descriptor;
