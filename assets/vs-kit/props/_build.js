import { builder, v3, net, clamp, TAU, rng } from '../venues/_shared.js';

// Geometry belongs here; the small public modules own their descriptor and options.
export function createProp(type,T,o){
  const b=builder(T,'prop-'+type),random=rng(o.seed),anchors={};
  const dark=b.mat('#172338'),steel=b.mat('#96a8b7',{metalness:0.65,roughness:0.38}),white=b.mat('#f0f2ec'),wood=b.mat('#ad784b');
  const color=b.mat(o.color||'#22bfd4'),accent=b.mat('#b6ff3c'),red=b.mat('#ee725a'),glow=b.mat(o.color||'#22e3ff',{basic:true});
  let radius=1,height=1;
  const feet=(w,d)=>{for(const s of [-1,1])b.box(dark,0.16,0.08,d,s*w/2,0.04,0);};
  const setBounds=(r,h)=>{radius=r;height=h;};
  const text=(value,w,h,p,r=[0,0,0],parent)=>b.text(value,w,h,p,r,{},parent);
  function pole(x,z,h,m=steel){b.cyl(m,0.035,h,x,h/2,z);b.cyl(dark,0.2,0.07,x,0.035,z);}
  function core(parent,p=[0,0.007,0]){
    b.box(dark,0.029,0.014,0.045,p[0],p[1],p[2],[],parent);
    b.box(steel,0.025,0.0015,0.040,p[0],p[1]+0.007,p[2],[],parent);
    const led=b.mat(o.ledColor||'#22e3ff',{basic:true});b.box(led,0.011,0.001,0.002,p[0],p[1]+0.008,p[2]+0.013,[],parent);
  }
  function sagRope(a,c,m,sag=0.05,parent){let prev=a;for(let i=1;i<=12;i++){const u=i/12,p=[a[0]+(c[0]-a[0])*u,a[1]+(c[1]-a[1])*u-sag*Math.sin(u*Math.PI),a[2]+(c[2]-a[2])*u];b.rod(m,prev,p,0.015,parent);prev=p;}}
  switch(type){
    case 'hurdle':{
      const h=o.height,w=1.2;feet(w,0.65);const pivot=b.group('falling-frame',[0,0.06,0]);
      for(const s of [-1,1]){b.box(steel,0.045,h-0.06,0.045,s*0.53,(h-0.06)/2,0,[],pivot);b.box(dark,0.07,h*0.35,0.07,s*0.53,h*0.18,0,[],pivot);}
      b.box(white,w,0.08,0.045,0,h-0.1,0,[],pivot);for(const s of [-1,1])b.box(color,0.19,0.082,0.047,s*0.45,h-0.1,0,[],pivot);
      let knocked=false;b.handlers.set('knocked',v=>{knocked=!!v;});b.updates.push(dt=>{pivot.rotation.x+=( (knocked?1.47:0)-pivot.rotation.x)*Math.min(1,dt*12);});anchors.bar=v3(T,0,h,0);setBounds(0.8,h);break;
    }
    case 'starting-blocks':{
      b.box(steel,0.11,0.035,0.9,0,0.018,0);for(const s of [-1,1]){const z=s*0.17;b.box(color,0.2,0.09,0.27,s*0.18,0.13,z,[-0.6,0,0]);for(let i=0;i<5;i++)b.box(dark,0.18,0.015,0.02,s*0.18,0.17+i*0.008,z-0.08+i*0.035,[-0.6,0,0]);}anchors.footL=v3(T,-0.18,0.2,-0.17);anchors.footR=v3(T,0.18,0.2,0.17);setBounds(0.5,0.25);break;
    }
    case 'relay-baton':b.cyl(color,0.019,0.29,0,0.019,0,[Math.PI/2,0,0]);b.ring(white,0.019,0.001,[0,0.019,0.12],[0,0,0],undefined,16);setBounds(0.16,0.04);break;
    case 'finish-tape':{
      const w=o.width;for(const x of [-w/2,w/2])pole(x,0,1.25);const g=b.group('tape',[0,1.12,0]);b.box(color,w,0.12,0.012,0,0,0,[],g);text(o.text,w*0.65,0.105,[0,0,-0.009],[0,Math.PI,0],g);
      let broken=false;b.handlers.set('broken',v=>{broken=!!v;g.visible=!broken;});setBounds(w/2+0.3,1.3);break;
    }
    case 'lane-cones':for(let i=0;i<o.count;i++){const x=(i-(o.count-1)/2)*0.65;b.box(dark,0.27,0.035,0.27,x,0.017,0);b.cone(color,0.105,0.34,x,0.2,0);b.cyl(white,0.064,0.055,x,0.2,0);}setBounds(o.count*0.34,0.38);break;
    case 'distance-board':b.box(dark,0.7,0.5,0.04,0,0.35,0);feet(0.58,0.4);text(o.text,0.65,0.4,[0,0.35,-0.025],[0,Math.PI,0]);setBounds(0.5,0.6);break;
    case 'takeoff-board':b.box(white,1.22,0.025,0.2,0,0.0125,0);b.box(red,1.22,0.026,0.08,0,0.013,0.14);setBounds(0.65,0.03);break;
    case 'high-jump':{
      b.box(color,4.5,0.65,3,0,0.325,1.6);b.box(dark,4.55,0.12,3.05,0,0.06,1.6);for(let x=-2;x<=2;x+=1)b.box(white,0.025,0.008,2.8,x,0.654,1.6);
      for(const x of [-2.3,2.3]){pole(x,0,2.4);b.box(steel,0.24,0.04,0.12,x, o.height,0);}
      const bar=b.group('bar',[0,o.height+0.04,0]);b.cyl(accent,0.023,4.8,0,0,0,[0,0,Math.PI/2],bar);b.handlers.set('knocked',v=>{bar.position.y=v?0.75:o.height+0.04;bar.rotation.z=v?0.13:0;});anchors.bar=v3(T,0,o.height,0);setBounds(4,2.5);break;
    }
    case 'podium':{
      const numbers=String(o.text).split(' ');for(let i=0;i<3;i++){const x=(i-1)*1.05,h=[0.5,0.8,0.35][i];b.box(dark,1,h,1,x,h/2,0);b.box(color,1,0.05,1,x,h,0);text(numbers[i]||'',0.5,0.3,[x,h/2,-0.51],[0,Math.PI,0]);anchors[['second','first','third'][i]]=v3(T,x,h+0.025,0);}setBounds(1.7,0.85);break;
    }
    case 'medal':b.cyl(b.mat('#e7b85f',{metalness:0.75,roughness:0.32}),0.035,0.006,0,0.04,0,[Math.PI/2,0,0],undefined,32);b.ring(steel,0.029,0.0015,[0,0.04,-0.004],[0,0,0],undefined,32);for(const s of [-1,1])b.box(color,0.014,0.13,0.001,s*0.025,0.12,0,[0,0,s*0.35]);setBounds(0.09,0.2);break;
    case 'trophy':{
      const gold=b.mat('#dcb55d',{metalness:0.8,roughness:0.3});b.box(dark,0.24,0.09,0.24,0,0.045,0);b.cyl(gold,0.04,0.23,0,0.2,0);b.add(b.ownGeo(new T.CylinderGeometry(0.15,0.055,0.22,16,1,true)),gold,[0,0.4,0]);b.cyl(dark,0.13,0.01,0,0.49,0);for(const s of [-1,1])b.ring(gold,0.09,0.012,[s*0.14,0.38,0],[0,0,0],undefined,24);setBounds(0.27,0.52);break;
    }
    case 'soccer-ball':{
      const g=b.ownGeo(new T.IcosahedronGeometry(0.11,2));const p=g.attributes.position,colors=new Float32Array(p.count*3),c=new T.Color();
      for(let i=0;i<p.count;i+=3){c.set(Math.floor(i/15)%5===0?'#142238':'#f3f0df');for(let j=0;j<3;j++)c.toArray(colors,(i+j)*3);}g.setAttribute('color',new T.Float32BufferAttribute(colors,3));b.add(g,b.mat('#ffffff',{vertexColors:true}),[0,0.11,0]);setBounds(0.12,0.22);break;
    }
    case 'basketball':case 'volleyball':case 'tennis-ball':case 'table-tennis-ball':{
      const r=type==='basketball'?0.12:type==='volleyball'?0.105:type==='tennis-ball'?0.0335:0.02;
      const ball=b.mat(type==='basketball'?'#d27638':type==='tennis-ball'?'#c7e54a':'#f6efdf');b.sphere(ball,r,0,r,0);
      if(type!=='table-tennis-ball')for(let i=0;i<(type==='volleyball'?3:2);i++)b.ring(type==='basketball'?dark:type==='volleyball'?color:white,r*1.004,r*0.018,[0,r,0],[i*Math.PI/3,Math.PI/2,0],undefined,48);
      setBounds(r*1.1,r*2);break;
    }
    case 'soccer-goal':{
      const w=o.width,h=o.height;for(const x of [-w/2,w/2]){b.rod(white,[x,0,0],[x,h,0],0.055);b.rod(steel,[x,0,1.5],[x,h,0],0.035);b.rod(steel,[x,0,0],[x,0,1.5],0.035);}b.rod(white,[-w/2,h,0],[w/2,h,0],0.055);net(b,w,h,[0,0,1.5],0.2);const pts=[];for(let x=-w/2;x<=w/2;x+=0.2)pts.push(x,h,0,x,h,1.5);for(let y=0;y<=h;y+=0.2)for(const s of [-1,1])pts.push(s*w/2,y,0,s*w/2,y,1.5);b.wire(pts);anchors.mouth=v3(T,0,h/2,0);setBounds(Math.hypot(w/2,1.5)+0.1,h+0.1);break;
    }
    case 'basketball-hoop':{
      b.box(dark,1.1,0.28,1.5,0,0.14,0.9);b.rod(steel,[0,0.2,1.2],[0,3.5,0.6],0.07);b.rod(steel,[0,3.5,0.6],[0,3.5,0],0.07);b.box(white,1.8,1.05,0.07,0,3.55,0);b.box(dark,0.65,0.45,0.08,0,3.35,-0.01);b.box(white,0.57,0.37,0.09,0,3.35,-0.02);b.ring(red,0.23,0.02,[0,3.05,-0.3],[Math.PI/2,0,0],undefined,32);const pts=[];for(let i=0;i<12;i++){const a=i/12*TAU;pts.push(Math.cos(a)*0.23,3.05,-0.3+Math.sin(a)*0.23,Math.cos(a)*0.13,2.65,-0.3+Math.sin(a)*0.13);}b.wire(pts);anchors.hoop=v3(T,0,3.05,-0.3);setBounds(1.8,4.1);break;
    }
    case 'volleyball-net':case 'tennis-net':{
      const w=o.width,h=type==='tennis-net'?1.05:2.43,nh=type==='tennis-net'?1:1;for(const x of [-w/2,w/2])pole(x,0,h+0.08,color);net(b,w,nh,[0,h-nh,0],0.15,'#b8c8d6');b.box(white,w,0.055,0.025,0,h,0);setBounds(w/2+0.3,h+0.1);break;
    }
    case 'table-tennis-table':{
      b.box(color,1.525,0.045,2.74,0,0.738,0);for(const x of [-0.58,0.58])for(const z of [-0.9,0.9]){b.box(steel,0.04,0.7,0.04,x,0.35,z);b.rod(steel,[x,0.15,z],[x,0.69,-z],0.018);}b.rect(white,1.49,2.7,0,0,0.015,0.767);b.stripe(white,[0,-1.35],[0,1.35],0.012,0.767);net(b,1.7,0.1525,[0,0.76,0],0.025);b.box(white,1.7,0.012,0.015,0,0.913,0);setBounds(1.65,0.94);break;
    }
    case 'racket':case 'paddle':{
      const racket=type==='racket',r=racket?0.14:0.085,y=racket?0.42:0.2;b.cyl(dark,0.018,racket?0.25:0.12,0,racket?0.125:0.06,0);b.rod(steel,[0,racket?0.24:0.12,0],[-r*0.55,y-r*0.7,0],0.01);b.rod(steel,[0,racket?0.24:0.12,0],[r*0.55,y-r*0.7,0],0.01);b.ring(color,r,0.009,[0,y,0],[0,0,0],undefined,40);
      if(racket){const pts=[];for(let x=-r+0.02;x<r;x+=0.024){const len=Math.sqrt(r*r-x*x);pts.push(x,y-len,0,x,y+len,0,-len,y+x,0,len,y+x,0);}b.wire(pts,'#cad9d7');}else{b.cyl(red,r,0.014,0,y,0,[Math.PI/2,0,0],undefined,24);b.cyl(dark,r,0.004,0,y,0.009,[Math.PI/2,0,0],undefined,24);}setBounds(racket?0.35:0.19,racket?0.58:0.3);break;
    }
    case 'punching-bag':{
      b.box(dark,1.2,0.1,1.2,0,0.05,0.35);b.rod(steel,[0,0,0.75],[0,2.6,0.75],0.06);b.rod(steel,[0,2.6,0.75],[0,2.6,0],0.06);
      const g=b.group('swing',[0,2.6,0]);for(const s of [-1,1])b.rod(steel,[0,0,0],[s*0.2,-0.35,0],0.012,g);b.cyl(color,0.23,1.15,0,-0.95,0,[],g,16);for(const y of [-0.43,-1.45])b.cyl(dark,0.235,0.07,0,y,0,[],g,16);
      let vx=0,vz=0;b.handlers.set('hit',v=>{const p=clamp(v?.power??0.6,0,1),d=v?.dir;vx+=clamp(typeof d==='object'?d.z:1,-1,1)*p*3;vz-=clamp(typeof d==='object'?d.x:0,-1,1)*p*3;});b.updates.push(dt=>{dt=clamp(dt,0,0.05);vx-=g.rotation.x*dt*20;vz-=g.rotation.z*dt*20;vx*=Math.exp(-dt*2);vz*=Math.exp(-dt*2);g.rotation.x=clamp(g.rotation.x+vx*dt,-0.65,0.65);g.rotation.z=clamp(g.rotation.z+vz*dt,-0.65,0.65);});anchors.hit=v3(T,0,1.6,0);setBounds(1.3,2.7);break;
    }
    case 'speed-ball':{
      pole(0,0.45,2.2);b.cyl(wood,0.4,0.06,0,2.2,0);const g=b.group('speed-ball',[0,2.15,0]);b.rod(steel,[0,0,0],[0,-0.12,0],0.01,g);b.sphere(color,0.12,0,-0.25,0,[0.8,1.3,0.8],g);let e=0;b.handlers.set('hit',v=>{e=clamp(v?.power??1,0,1);});b.updates.push((dt,t)=>{e=Math.max(0,e-dt);g.rotation.x=Math.sin(t*22)*e*0.8;});setBounds(0.65,2.3);break;
    }
    case 'punch-pads':for(const s of [-1,1]){b.sphere(dark,0.13,s*0.2,0.15,0,[0.85,1.2,0.5]);b.sphere(color,0.12,s*0.2,0.15,-0.04,[0.85,1.2,0.3]);b.ring(white,0.045,0.005,[s*0.2,0.15,-0.08],[0,0,0],undefined,24);}setBounds(0.4,0.32);break;
    case 'dumbbells':for(const z of [-0.22,0.22]){b.cyl(steel,0.018,0.36,0,0.1,z,[0,0,Math.PI/2]);for(const s of [-1,1])b.cyl(dark,0.1,0.1,s*0.16,0.1,z,[0,0,Math.PI/2],undefined,8);}setBounds(0.45,0.21);break;
    case 'jump-rope':{
      const pts=[];for(let i=1;i<=64;i++){const a=(i-1)/64*Math.PI*1.9,a2=i/64*Math.PI*1.9;pts.push(Math.sin(a)*0.5,0.02,Math.cos(a)*0.9,Math.sin(a2)*0.5,0.02,Math.cos(a2)*0.9);}b.wire(pts,o.color||'#22e3ff');for(const x of [-0.03,-0.19])b.cyl(dark,0.023,0.17,x,0.025,0.95,[Math.PI/2,0,0]);setBounds(1.1,0.06);break;
    }
    case 'yoga-mat':b.box(color,0.65,0.016,1.8,0,0.008,0);for(let z=-0.85;z<0.9;z+=0.08)b.box(dark,0.61,0.001,0.002,0,0.017,z);setBounds(1,0.02);break;
    case 'agility-ladder':for(const x of [-0.24,0.24])b.box(dark,0.025,0.006,o.length,x,0.003,0);for(let z=-o.length/2;z<=o.length/2;z+=0.4)b.box(accent,0.52,0.012,0.045,0,0.006,z);setBounds(o.length/2+0.15,0.02);break;
    case 'balance-board':b.sphere(dark,0.15,0,0.07,0,[1,0.5,1]);b.cyl(wood,0.25,0.025,0,0.13,0,[],undefined,32);b.ring(color,0.18,0.007,[0,0.145,0],[Math.PI/2,0,0],undefined,32);setBounds(0.27,0.15);break;
    case 'scoreboard':case 'led-screen':{
      const w=o.width,h=w*(type==='scoreboard'?0.48:0.5625);for(const x of [-w*0.3,w*0.3])pole(x,0,1.3);b.box(dark,w+0.12,h+0.12,0.14,0,1.2+h/2,0);const screen=text(o.text,w,h,[0,1.2+h/2,-0.076],[0,Math.PI,0]);
      let seconds=0,last=-1,running=!!o.timer;b.handlers.set('text',v=>{running=false;screen.set(v);});b.handlers.set('timer',v=>{seconds=Math.max(0,+v||0);running=true;last=-1;});b.handlers.set('running',v=>{running=!!v;});b.updates.push(dt=>{if(!running)return;seconds+=Math.max(0,dt);const n=Math.floor(seconds);if(n!==last){last=n;screen.set(String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0'));}});anchors.screen=screen.mesh;setBounds(w/2+0.25,1.35+h);break;
    }
    case 'timing-gate':for(const x of [-o.width/2,o.width/2]){pole(x,0,1.15);b.box(dark,0.12,0.18,0.15,x,0.9,0);b.sphere(glow,0.03,x,0.9,-0.08);}b.rod(b.mat(o.color||'#22e3ff',{basic:true,transparent:true,opacity:0.5}),[-o.width/2,0.9,0],[o.width/2,0.9,0],0.008);anchors.beam=v3(T,0,0.9,0);setBounds(o.width/2+0.25,1.2);break;
    case 'countdown-lights':{
      pole(0,0,1.6);b.box(dark,1.5,0.5,0.2,0,1.6,0);const bulbs=[];for(let i=0;i<3;i++){const m=b.mat(['#a22b32','#be7131','#368e54'][i]);bulbs.push(m);b.cyl(m,0.16,0.04,(i-1)*0.45,1.6,-0.12,[Math.PI/2,0,0],undefined,20);}const display=text(o.text,1.4,0.3,[0,2.05,-0.12],[0,Math.PI,0]);b.handlers.set('count',v=>{const n=Math.round(clamp(v,0,3));display.set(n===0?'GO':String(n));for(let i=0;i<3;i++){bulbs[i].emissive.set(n===0?'#b6ff3c':i>=3-n?'#ff6b4a':'#000000');bulbs[i].emissiveIntensity=n===0||i>=3-n?0.8:0;}});setBounds(0.9,2.3);break;
    }
    case 'flag':{
      pole(-0.4,0,2);const g=b.group('flag',[-0.4,1.7,0]);b.box(color,0.8,0.45,0.01,0.4,0,0,[],g);text(o.text,0.7,0.35,[0.4,0,-0.008],[0,Math.PI,0],g);b.updates.push((dt,t)=>{g.rotation.y=Math.sin(t*1.8)*0.15;});setBounds(0.6,2.1);break;
    }
    case 'banner':for(const x of [-o.width/2,o.width/2])pole(x,0,1.4);b.box(color,o.width,0.8,0.015,0,0.9,0);text(o.text,o.width*0.92,0.65,[0,0.9,-0.01],[0,Math.PI,0]);setBounds(o.width/2+0.25,1.5);break;
    case 'barrier-fence':for(const x of [-1,1]){pole(x,0,1.1);b.box(dark,0.12,0.06,0.6,x,0.03,0);}for(const y of [0.2,1.05])b.rod(steel,[-1,y,0],[1,y,0],0.025);for(let x=-0.8;x<1;x+=0.2)b.rod(steel,[x,0.2,0],[x,1.05,0],0.016);setBounds(1.1,1.2);break;
    case 'camera-crane':{
      b.box(dark,1,0.2,1,0,0.1,0);pole(0,0,1.8);const g=b.group('crane-arm',[0,1.8,0]);b.rod(steel,[0,-0.3,-1],[0,1.3,3],0.07,g);b.rod(steel,[0,-0.05,-1],[0,1.55,3],0.035,g);for(let z=-1;z<3;z+=0.5)b.rod(steel,[0,-0.3+(z+1)*0.4,z],[0,0.15+(z+1)*0.4,z+0.5],0.02,g);b.box(dark,0.5,0.5,0.6,0,-0.3,-1,[],g);b.box(dark,0.35,0.25,0.4,0,1.3,3,[],g);b.cyl(steel,0.1,0.16,0,1.3,3.24,[Math.PI/2,0,0],g);b.handlers.set('pan',v=>{g.rotation.y=clamp(v,-Math.PI,Math.PI);});setBounds(3.4,3.5);break;
    }
    case 'camera-drone':{
      b.box(dark,0.3,0.09,0.2,0,0.23,0);for(const x of [-0.25,0.25])for(const z of [-0.25,0.25]){b.rod(steel,[0,0.23,0],[x,0.25,z],0.018);b.cyl(dark,0.045,0.07,x,0.27,z);b.box(color,0.28,0.008,0.03,x,0.31,z);b.rod(steel,[x,0.25,z],[x,0.03,z],0.012);}b.sphere(steel,0.06,0,0.12,0);b.cyl(dark,0.04,0.05,0,0.12,0.05,[Math.PI/2,0,0]);setBounds(0.55,0.33);break;
    }
    case 'speaker-stack':for(let j=0;j<2;j++){b.box(dark,0.55,0.75,0.5,0,0.375+j*0.78,0);for(const y of [0.22,0.52]){b.cyl(steel,0.18,0.02,0,y+j*0.78,-0.26,[Math.PI/2,0,0],undefined,20);b.cyl(dark,0.145,0.03,0,y+j*0.78,-0.275,[Math.PI/2,0,0],undefined,20);}}setBounds(0.42,1.55);break;
    case 'confetti-cannon':b.box(dark,0.5,0.1,0.5,0,0.05,0);b.cyl(color,0.11,0.5,0,0.33,0,[-0.25,0,0]);b.cyl(dark,0.09,0.012,0,0.57,-0.062,[-0.25,0,0]);anchors.emitter=v3(T,0,0.58,-0.065);setBounds(0.4,0.6);break;
    case 'checkpoint-ring':{
      const g=b.group('checkpoint',[0,o.radius+0.1,0]);b.ring(dark,o.radius,0.09,[0,0,0],[0,0,0],g,64);b.ring(glow,o.radius-0.015,0.035,[0,0,-0.08],[0,0,0],g,64);let collected=false;b.handlers.set('active',v=>{g.visible=!!v;});b.handlers.set('collected',v=>{collected=!!v;});b.updates.push(dt=>{if(collected){const s=Math.max(0,g.scale.x-dt*2);g.scale.setScalar(s);}else g.scale.setScalar(1);});anchors.centre=v3(T,0,o.radius+0.1,0);setBounds(o.radius+0.2,2*o.radius+0.2);break;
    }
    case 'target-panels':{
      for(const x of [-0.6,0.6])pole(x,0,1.9);const pads=[];for(let i=0;i<3;i++){const x=(i-1)*0.55,y=i===1?1.65:1.15,m=b.mat(i===1?'#b6ff3c':'#22bfd4',{emissiveIntensity:i*0.001});b.box(dark,0.48,0.48,0.12,x,y,0);b.cyl(m,0.18,0.02,x,y,-0.08,[Math.PI/2,0,0],undefined,24);b.ring(white,0.1,0.005,[x,y,-0.095],[0,0,0],undefined,24);pads.push(m);anchors['target'+i]=v3(T,x,y,-0.1);}let hit=-1,energy=0;b.handlers.set('hit',v=>{hit=Math.floor(clamp(typeof v==='object'?v.index:v,0,2));energy=1;});b.updates.push(dt=>{energy=Math.max(0,energy-dt*3);for(let i=0;i<3;i++){pads[i].emissive.set(i===hit?'#ffffff':'#000000');pads[i].emissiveIntensity=i===hit?energy:0;}});setBounds(1,2);break;
    }
    case 'footprint-markers':for(const s of [-1,1]){b.sphere(s<0?red:color,0.1,s*0.16,0.012,0.04,[0.5,0.1,1.15]);b.sphere(s<0?red:color,0.05,s*0.16,0.012,-0.1,[0.8,0.2,1]);anchors[s<0?'left':'right']=v3(T,s*0.16,0,0);}setBounds(0.3,0.025);break;
    case 'water-bottle':b.cyl(color,0.035,0.17,0,0.085,0,[],undefined,16);b.sphere(color,0.035,0,0.17,0,[1,0.55,1]);b.cyl(dark,0.02,0.025,0,0.2,0);b.cyl(white,0.036,0.045,0,0.09,0,[],undefined,16);setBounds(0.045,0.22);break;
    case 'bench':for(const x of [-0.6,0.6]){b.box(dark,0.09,0.43,0.4,x,0.215,0);b.box(dark,0.07,0.9,0.07,x,0.45,0.16);}for(let z=-0.15;z<=0.16;z+=0.1)b.box(wood,1.6,0.05,0.085,0,0.45,z);for(const y of [0.65,0.8])b.box(wood,1.6,0.12,0.04,0,y,0.2);setBounds(0.9,0.9);break;
    case 'core':{core();anchors.led=v3(T,0,0.015,0.013);setBounds(0.028,0.016);break;}
    case 'shoe-core':{
      const g=b.group('shoe');b.sphere(dark,0.1,0,0.022,0.025,[0.55,0.22,1.5],g);b.sphere(white,0.1,0,0.045,0.045,[0.52,0.3,1.35],g);b.sphere(color,0.1,0,0.078,0.015,[0.48,0.55,1.1],g);b.sphere(dark,0.04,0,0.12,-0.05,[0.85,0.4,1.2],g);for(let i=0;i<4;i++)b.rod(white,[-0.023,0.119,0.005+i*0.015],[0.023,0.119,0.015+i*0.015],0.002,g);core(g,[0,0.132,0.035]);anchors.mount=v3(T,0,0.132,0.035);setBounds(0.19,0.15);break;
    }
    case 'insole':{
      // Illustrative zones, deliberately not labelled as hardware channel positions.
      const side=o.side==='left'?-1:1;const points=[[-0.028,-0.12],[-0.04,-0.06],[-0.035,0],[-0.051,0.075],[-0.042,0.13],[-0.012,0.145],[0.029,0.13],[0.05,0.08],[0.04,0.01],[0.03,-0.07],[0.025,-0.12]];
      const shape=new T.Shape();points.forEach((p,i)=>i?shape.lineTo(side*p[0],p[1]):shape.moveTo(side*p[0],p[1]));shape.closePath();const g=b.ownGeo(new T.ShapeGeometry(shape,8));g.rotateX(-Math.PI/2);b.add(g,b.mat('#293b4d',{side:T.DoubleSide}),[0,0.003,0]);
      const positions=o.zonePositions||[[-0.02,0.09],[0.02,0.08],[0,0.045],[-0.016,0],[0.018,-0.025],[0,-0.09]],zones=[];
      for(let i=0;i<6;i++){const p=positions[i]||[0,0],m=b.mat('#254858',{metalness:0,roughness:0.7,emissive:'#22e3ff',emissiveIntensity:0.02+i*0.001});zones.push(m);b.cyl(m,0.013,0.001,side*p[0],0.005,p[1],[],undefined,16);anchors['zone'+i]=v3(T,side*p[0],0.005,p[1]);}
      b.handlers.set('pressure',values=>{if(!Array.isArray(values)&&!ArrayBuffer.isView(values))return;for(let i=0;i<6;i++){const p=clamp(values[i],0,1);zones[i].color.setRGB(0.07+p*0.5,0.23+p*0.55,0.3+p*0.25);zones[i].emissiveIntensity=p*0.75;}});setBounds(0.16,0.01);break;
    }
    default:throw new Error('Unknown prop: '+type);
  }
  anchors.origin=v3(T);return b.finish(anchors,{radius,height});
}
