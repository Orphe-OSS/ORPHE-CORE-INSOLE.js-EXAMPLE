import {define,option,seedOption,lightOption,bannerOption,rig,v3,camera,rng} from './_shared.js';
import {workshop} from '../props/_shared.js';
import sky from '../env/sky.js';
import weather from '../env/weather.js';

export const descriptor=define('venue-street-course','venue','屋外コース','Street course','街、公園、海辺から場所と時間帯を選んで、走るコースを作れます。','A tree-lined route, city avenue or coastal promenade with lit lamps, distance markers and start/finish arches.', ['outdoor','running','seeded'],[
  option('theme','場所','Theme','select','park',{choices:['city','park','seaside']}),option('length','コースの長さ','Course length','range',80,{min:20,max:240,step:10}),
  option('time','時間帯','Time of day','select','day',{choices:['day','sunset','night']}),option('weather','天気','Weather','select','clear',{choices:['clear','rain','snow']}),bannerOption,lightOption,seedOption
],(T,o)=>{
  const b=workshop(T,'venue-street-course',o.seed),random=rng(o.seed),L=o.length,night=o.time==='night',seaside=o.theme==='seaside',city=o.theme==='city';
  const dark=b.mat('#263c4c'),stone=b.surface('rubber',seaside?'#b8b8a3':'#8d9c98'),wood=b.surface('wood','#a38159'),steel=b.mat('#3d5363',{metalness:.55,roughness:.4}),ivory=b.mat('#d7ddc9'),grass=b.mat(city?'#4b7167':'#547d5e'),cyan=b.mat('#22d6e5',{emissive:'#22d6e5',emissiveIntensity:night?1.2:.1});
  const road=b.surface('rubber',city?'#3e515b':seaside?'#b6a783':'#647e73');road.map.wrapS=road.map.wrapT=T.RepeatWrapping;road.map.repeat.set(2,L/5);
  b.box(seaside?b.mat('#b5b28c'):grass,seaside?61.2:110,.3,L+160,seaside?24.4:0,-.2,0);b.box(road,6,.1,L+20,0,-.05,0);
  for(const s of [-1,1]){b.box(stone,.24,.16,L+20,s*3.13,.04,0);b.box(stone,2.6,.09,L+20,s*4.55,.025,0);b.box(ivory,.045,.008,L+16,s*2.83,.008,0);for(let z=-L/2-9;z<L/2+10;z+=2)b.box(dark,.25,.005,.014,s*3.13,.125,z);}
  for(let z=-L/2-5;z<L/2+7;z+=4)b.box(ivory,.085,.008,1.4,0,.009,z);
  for(const z of [-L/2,L/2]){b.box(ivory,5.65,.008,.15,0,.011,z);for(let i=-5;i<=5;i++)b.box(dark,.5,.009,.25,i*.51,.012,z+.2);}
  const glowMap=b.canvas(64,64,c=>{const g=c.createRadialGradient(32,32,0,32,32,32);g.addColorStop(0,'rgba(255,239,191,.55)');g.addColorStop(.3,'rgba(240,221,162,.15)');g.addColorStop(1,'rgba(240,221,162,0)');c.fillStyle=g;c.fillRect(0,0,64,64);}).texture;
  const lampHalo=b.mat('#ffe2b0',{basic:true,map:glowMap,transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,toneMapped:false});
  const pool=b.material('#ffdea4',{map:glowMap,transparent:true,depthWrite:false,emissive:'#ffd3a0',emissiveIntensity:night?.7:.05});
  const blobMap=b.canvas(64,64,c=>{const g=c.createRadialGradient(32,32,0,32,32,32);g.addColorStop(0,'rgba(4,23,23,.34)');g.addColorStop(1,'rgba(4,23,23,0)');c.fillStyle=g;c.fillRect(0,0,64,64);}).texture;
  const blob=b.mat('#17342f',{basic:true,map:blobMap,transparent:true,depthWrite:false}),plane=b.geom('ground-sprite',()=>new T.PlaneGeometry(1,1));
  const leafGeo=b.geom('leaf-cluster',()=>{const g=new T.IcosahedronGeometry(1,1),p=g.attributes.position,col=new Float32Array(p.count*3);for(let i=0;i<p.count;i++){const t=(p.getY(i)+1)/2;col.set([.55+.42*t,.65+.32*t,.58+.34*t],i*3);}g.setAttribute('color',new T.Float32BufferAttribute(col,3));return g;});
  const leaves=['#3d7857','#5b915d','#7d9e61'].map(c=>b.mat(c,{vertexColors:true,roughness:.95}));
  function tree(x,z,h){
    b.cyl(wood,.13,h,x,h/2,z,[],undefined,8);for(const s of [-1,1])b.rod(wood,[x,h*.55,z],[x+s*.75,h*.88,z+.2],.075);
    for(let i=0;i<4;i++){const q=i/4*Math.PI*2;b.add(leafGeo,leaves[i%3],[x+Math.cos(q)*.65,h+.4+(i%2)*.45,z+Math.sin(q)*.55],[1.2,1.35,1.1],[0,i,0]);}b.add(plane,blob,[x,.006,z],[4.3,4.3,1],[-Math.PI/2,0,0]);
  }
  const windows=[];
  if(city)for(let variant=0;variant<3;variant++){
    const map=b.canvas(256,512,(c,w,h)=>{c.fillStyle=['#596e7d','#738078','#6b7888'][variant];c.fillRect(0,0,w,h);for(let y=20;y<h-20;y+=50)for(let x=16;x<w-12;x+=44){const lit=night&&random()>.28;c.fillStyle=lit?'#edce8c':'#233e50';c.fillRect(x,y,26,32);c.fillStyle=lit?'#8f956d':'#647d88';c.fillRect(x,y,26,4);c.fillStyle='#4b606e';c.fillRect(x+12,y,2,32);}c.fillStyle='#344b5b';for(let y=4;y<h;y+=100)c.fillRect(0,y,w,4);}).texture;
    windows.push(b.material('#ffffff',{map,roughness:.62,emissiveMap:map,emissive:night?'#a9a08a':'#172029',emissiveIntensity:night?.55:0}));
  }
  let lampIndex=0;
  for(let z=-L/2;z<=L/2;z+=10){
    const d=Math.round(z+L/2);b.round(dark,.6,.35,.075,[3.78,.55,z],.02);b.sign(d+' m',.53,.27,[3.78,.55,z-.043],[0,Math.PI,0],{bg:'#18353c',accent:'#b6ff3c'});b.box(steel,.045,.4,.045,3.78,.2,z);
    for(const s of [-1,1]){
      if(!(seaside&&s<0))tree(s*(7.8+random()*1.2),z+random()*2,2.6+random()*1.4);
      const x=s*5.65,pz=z+4;b.cyl(steel,.065,4.3,x,2.15,pz,[],undefined,10);b.tube(steel,[[x,4,pz],[x,4.5,pz],[x-s*.72,4.45,pz]],.045,undefined,6,5);b.round(dark,.65,.13,.32,[x-s*.6,4.4,pz],.035);b.box(b.mat(night?'#e4ce91':'#b7c9bd',{emissive:night?'#e4ce91':'#233c46',emissiveIntensity:night?2:0}),.5,.025,.22,x-s*.6,4.32,pz);
      if(night){b.add(plane,lampHalo,[x-s*.6,4.32,pz],[1.25,1.25,1]);b.add(plane,pool,[x-s*.7,.014,pz],[4.2,4.2,1],[-Math.PI/2,0,0]);if(o.lights&&lampIndex<2){const light=new T.PointLight('#ffd9a3',30,12,1.6);light.position.set(x-s*.6,4.2,pz);b.object.add(light);lampIndex++;}}
      if(city){const bw=6+random()*2,bh=6+random()*10,px=s*(14+bw/2);b.box(b.mat(['#586978','#657775','#687c8c'][d/10%3]),bw,bh,8,px,bh/2,z);b.box(dark,bw+.2,.22,8.2,px,bh,z);b.add(plane,windows[d/10%3],[px-s*(bw/2+.015),bh/2,z],[8,bh,1],[0,-s*Math.PI/2,0]);b.box(dark,.5,.25,8.6,px-s*bw/2,3.4,z);}
    }
    if(d%20===0){for(const x of [6,7.1]){b.rod(steel,[x,.02,z-2.15],[x,.46,z-2.15],.035);b.rod(steel,[x,.02,z-1.8],[x,.88,z-1.8],.035);}for(let q=-.18;q<.2;q+=.11)b.box(wood,1.6,.055,.09,6.55,.49,z-2+q);for(const y of [.69,.84])b.box(wood,1.6,.11,.05,6.55,y,z-1.78);b.add(plane,blob,[6.55,.005,z-2],[2,.9,1],[-Math.PI/2,0,0]);}
  }
  if(seaside){
    const seaMap=b.canvas(256,256,c=>{const g=c.createLinearGradient(0,0,256,0);g.addColorStop(0,'#235d75');g.addColorStop(1,'#558f98');c.fillStyle=g;c.fillRect(0,0,256,256);c.strokeStyle='rgba(192,221,210,.25)';c.lineWidth=1.5;for(let y=0;y<256;y+=12){c.beginPath();for(let x=0;x<257;x+=8){const yy=y+Math.sin(x*.06+y)*2;if(x===0)c.moveTo(x,yy);else c.lineTo(x,yy);}c.stroke();}}).texture;seaMap.wrapS=seaMap.wrapT=T.RepeatWrapping;seaMap.repeat.set(5,12);
    b.box(b.material('#ffffff',{map:seaMap,metalness:.25,roughness:.28}),160,.04,L+160,-86.2,-.13,0);b.box(stone,.2,.32,L+160,-6.15,-.1,0);
    for(let z=-L/2-10;z<L/2+12;z+=3){b.cyl(steel,.04,1.05,-5.9,.525,z,[],undefined,8);for(const y of [.5,1.04])b.rod(ivory,[-5.9,y,z],[-5.9,y,z+3],.018);}
    for(let i=0;i<5;i++){const x=-25-i*8,z=L*.3+i*10;b.add(leafGeo,b.mat('#5e7c83'),[x,-.12,z],[3+i,2+i*.25,3],[0,i,0]);}
  }else{
    for(let i=0;i<10;i++){const z=(i/9-.5)*(L+60),x=(i%2?1:-1)*(26+random()*10);if(city){const h=6+random()*15;b.box(b.mat('#425f70'),8,h,9,x,h/2,z);}else{b.add(leafGeo,leaves[i%3],[x,0,z],[8,4+random()*4,10],[0,i,0]);}}
  }
  function arch(z,accent){
    const m=b.mat(accent,{emissive:accent,emissiveIntensity:night?.7:.05});for(const s of [-1,1]){b.round(dark,.42,4.25,.7,[s*3.55,2.12,z],.045);b.round(stone,.8,.2,1,[s*3.55,.1,z],.03);b.box(m,.08,3.9,.73,s*3.55,2.1,z);}
    b.round(dark,7.5,.76,.7,[0,4.12,z],.05);b.sign(o.banner,5.6,.53,[0,4.12,z-.36],[0,Math.PI,0],{accent,led:night});b.box(m,6.9,.035,.73,0,3.72,z);
  }
  arch(-L/2,'#b6ff3c');arch(L/2,'#22e3ff');
  b.child(sky.create(T,{style:o.time==='day'?'day':o.time==='sunset'?'golden-hour':'night',radius:500,seed:o.seed}));if(o.weather!=='clear')b.child(weather.create(T,{style:o.weather,width:36,count:500,seed:o.seed}));if(o.lights){const g=rig(b,o.time,'street'),key=g.children.find(c=>c.isDirectionalLight);if(night){for(const light of g.children){if(light.isHemisphereLight)light.intensity=.5;else if(light.isDirectionalLight)light.intensity=light===key?.7:.4;}}if(key){key.castShadow=true;key.position.set(-15,22,-L/2-8);key.target.position.set(0,0,-L/2+12);key.shadow.mapSize.set(1024,1024);key.shadow.camera.left=-22;key.shadow.camera.right=22;key.shadow.camera.top=28;key.shadow.camera.bottom=-28;key.shadow.camera.far=120;key.shadow.bias=-.001;key.shadow.radius=3;}}
  const route=[v3(T,0,0,-L/2),v3(T,0,0,L/2)];
  return b.finish({spawn:v3(T,0,0,-L/2+3),startLine:v3(T,0,0,-L/2),finishLine:v3(T,0,0,L/2),route,lanes:[route],sun:v3(T,-15,22,-20).normalize(),cameraDefault:camera(T,[16,9,-L/2-14],[0,1,-L/2+18]),cameraPlayer:camera(T,[0,1.7,-L/2+3],[0,1.7,-L/2+35]),cameraSide:camera(T,[10,3,0],[0,1,5])},{radius:Math.hypot(110,L/2+80),height:22});
});
export default descriptor;
