import {define,option,lightOption,v3,camera} from './_shared.js';
import {workshop} from '../props/_shared.js';

export const descriptor=define('venue-training-room','venue','練習と装着の部屋','Training room','床の0.5 m目盛りと壁の高さ目盛りで、装着や姿勢を確かめられます。','A quiet daylight studio with measured floor markings, a stylised mirror and tutorial panel anchors.', ['tutorial','calibration','indoor'],[
  option('mirror','鏡のパネル','Mirror panel','boolean',true),option('grid','床の目盛り','Floor grid','boolean',true),
  option('markerText','立つ場所の文字','Standing marker text','text','ここに立ちます',{maxLength:24}),lightOption
],(T,o)=>{
  const b=workshop(T,'venue-training-room',1),wood=b.surface('wood','#ad9273'),wall=b.mat('#d1ded8',{roughness:.92}),ink=b.mat('#385a62'),teal=b.mat('#238e99'),cream=b.mat('#e0e5d5');
  const floorMap=b.canvas(1024,1024,(c,w,h)=>{
    const g=c.createLinearGradient(0,0,w,h);g.addColorStop(0,'#adc6c0');g.addColorStop(.55,'#9db9b4');g.addColorStop(1,'#799995');c.fillStyle=g;c.fillRect(0,0,w,h);
    if(o.grid){const s=1024/14;for(let i=-10;i<=10;i++){const at=512+i*.5*s;c.strokeStyle=i%2?'rgba(43,81,86,.15)':'rgba(43,81,86,.34)';c.lineWidth=i%2?1:1.8;c.beginPath();c.moveTo(at,512-5*s);c.lineTo(at,512+5*s);c.moveTo(512-5*s,at);c.lineTo(512+5*s,at);c.stroke();}c.fillStyle='#375c61';c.font='600 16px sans-serif';c.textAlign='center';for(let i=-5;i<=5;i++){c.fillText(String(i),512+i*s,512+5*s+24);c.fillText(String(i),512-5*s-23,512-i*s+5);}}
  }).texture;
  b.box(b.mat('#607b78'),14,.15,14,0,-.08,0);b.add(b.geom('floor-plane',()=>new T.PlaneGeometry(14,14)),b.material('#ffffff',{map:floorMap,roughness:.6}),[0,0,0],[1,1,1],[-Math.PI/2,0,0]);
  b.box(wall,14,4.3,.2,0,2.15,6.2);b.box(wall,.2,4.3,12,-7,2.15,.2);
  b.box(wood,13.8,.15,.1,0,.075,6.04);b.box(wood,.1,.15,12,-6.84,.075,.2);b.box(wood,14,.18,.18,0,4.21,6.02);
  for(let x=-6.65;x<-5.8;x+=.13)b.box(wood,.065,3.7,.08,x,2.1,6.03);
  b.rect(teal,1.5,2,0,0,.035,.015);for(const x of [-.18,.18]){b.sphere(teal,.09,x,.009,.03,[.5,.08,1.35]);b.sphere(teal,.045,x,.009,-.12,[.8,.15,1]);}
  b.text(o.markerText,1.35,.2,[0,.017,.8],[-Math.PI/2,0,0],{bg:'#9bb8b3',color:'#24505c',rule:false});
  b.round(wood,1.1,3.15,.045,[-4.8,1.575,6.05],.018);b.box(cream,.84,3.05,.015,-4.8,1.575,6.018);
  for(let i=1;i<=30;i++){const y=i*.1;b.box(ink,i%5===0?.34:.16,.012,.012,-4.96,y,6.005);if(i%5===0)b.text((i/10).toFixed(1)+' m',.38,.14,[-4.57,y,5.995],[0,Math.PI,0],{bg:'#dce2d1',color:'#345963',rule:false});}
  if(o.mirror){
    const map=b.canvas(1024,512,(c,w,h)=>{
      const g=c.createLinearGradient(0,0,w,h);g.addColorStop(0,'#b9d7d3');g.addColorStop(.48,'#779da3');g.addColorStop(.54,'#8faeac');g.addColorStop(1,'#466f7b');c.fillStyle=g;c.fillRect(0,0,w,h);
      c.fillStyle='rgba(227,239,219,.27)';for(let i=0;i<3;i++)c.fillRect(70+i*128,25,104,215);
      c.fillStyle='rgba(38,75,85,.22)';c.fillRect(80,265,380,15);c.fillRect(110,280,15,100);c.fillRect(410,280,15,100);
      c.strokeStyle='rgba(221,238,220,.12)';c.lineWidth=2;for(let i=0;i<12;i++){c.beginPath();c.moveTo(512,250);c.lineTo(i*110-100,512);c.stroke();}for(let y=320;y<512;y+=45){c.beginPath();c.moveTo(0,y);c.lineTo(w,y);c.stroke();}
      const shine=c.createLinearGradient(200,0,570,0);shine.addColorStop(0,'rgba(237,246,236,0)');shine.addColorStop(.5,'rgba(237,246,236,.14)');shine.addColorStop(1,'rgba(237,246,236,0)');c.fillStyle=shine;c.transform(1,0,-.3,1,150,0);c.fillRect(0,0,w,h);
    }).texture;
    b.round(wood,4.45,2.85,.12,[1,1.8,5.99],.03);b.add(b.geom('mirror-plane',()=>new T.PlaneGeometry(4.25,2.65)),b.material('#ffffff',{map,roughness:.22,metalness:.22}),[1,1.8,5.92],[1,1,1],[0,Math.PI,0]);
  }
  b.round(wood,2.3,.09,.52,[4.6,.48,5.35],.018);for(const x of [3.7,5.5])b.box(ink,.065,.45,.36,x,.225,5.35);b.shadow(2.5,.8,4.6,5.35);
  const glass=b.mat('#c5e7df',{emissive:'#afdad7',emissiveIntensity:.45,roughness:.25});b.box(ink,.07,2.6,5.5,-6.87,2.6,-.4);b.box(glass,.08,2.4,5.3,-6.81,2.6,-.4);
  for(const z of [-3.05,-1.28,.48,2.25])b.box(cream,.12,2.6,.045,-6.72,2.6,z);b.box(cream,.18,.1,5.6,-6.72,1.32,-.4);
  const sunPatch=b.mat('#dce4bc',{basic:true,transparent:true,opacity:.18,depthWrite:false});for(const z of [-2.5,-.7,1.1])b.add(b.geom('sun-patch',()=>new T.PlaneGeometry(4,1.55)),sunPatch,[-4.1,.007,z+1.3],[1,1,1],[-Math.PI/2,0,-.3]);
  for(const x of [-3,3]){b.box(ink,2.6,.08,.12,x,4,1.5);for(const xx of [x-1,x+1]){b.rod(ink,[xx,4,1.5],[xx,4.3,1.5],.012);b.rod(wood,[xx,4.3,1.5],[xx,4.3,6.1],.025);}b.box(b.mat('#e0ead7',{emissive:'#dcebd6',emissiveIntensity:.45}),2.45,.015,.09,x,3.95,1.5);}
  // The blank wall areas stay free for game-specific tutorial UI.
  for(const x of [-2.8,4.5])b.round(b.mat('#b1c7c0'),1.3,1.1,.04,[x,2,5.99],.025);
  b.lathe(b.mat('#697f76'),[[0,0],[.26,0],[.32,.6],[.27,.63],[0,.63]],[6,.01,4.8],undefined,16);for(let i=0;i<6;i++){const q=i/6*Math.PI*2;b.rod(ink,[6,.5,4.8],[6+Math.cos(q)*.27,1.3+i*.08,4.8+Math.sin(q)*.27],.014);b.sphere(b.mat(i%2?'#527f66':'#709876'),.21,6+Math.cos(q)*.3,1.27+i*.07,4.8+Math.sin(q)*.3,[.6,1.7,.7]);}
  if(o.lights){const g=b.group('light-rig');const hemi=new T.HemisphereLight('#e8f4ff','#8a9f91',1.8),key=new T.DirectionalLight('#ffefdb',1.7),fill=new T.DirectionalLight('#abcfd6',.55);key.position.set(-8,8,-3);key.castShadow=true;key.shadow.mapSize.set(1024,1024);key.shadow.camera.left=-9;key.shadow.camera.right=9;key.shadow.camera.top=9;key.shadow.camera.bottom=-9;key.shadow.bias=-.001;key.shadow.radius=4;fill.position.set(5,4,2);g.add(hemi,key,fill);}
  return b.finish({centre:v3(T),spawn:v3(T,0,0,-2.3),mirror:v3(T,1,1.8,5.9),heightWall:v3(T,-4.8,0,5.99),panelLeft:v3(T,-2.8,2,5.94),panelRight:v3(T,4.5,2,5.94),standHere:v3(T),sun:v3(T,-8,8,-3).normalize(),cameraDefault:camera(T,[11,7,-12],[0,1.1,1]),cameraPlayer:camera(T,[0,1.7,-2.3],[0,1.5,5.8]),cameraSide:camera(T,[5,2,-3],[0,1,2])},{radius:10,height:4.3});
});
export default descriptor;
