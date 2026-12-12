import { v3,clamp,TAU } from './_shared.js';
export function stageProps(type,b,o,a){
  const T=b.T,dark=b.surface('rubber','#1e3045'),steel=b.surface('metal','#8399ab'),ivory=b.mat('#e0e9e0'),color=b.mat(o.color||'#22bfd4',{roughness:.4}),lime=b.mat('#b6ff3c'),glow=b.mat(o.color||'#22e3ff',{emissive:o.color||'#22e3ff',emissiveIntensity:1.4});
  switch(type){
    case 'scoreboard':case 'led-screen':{
      const w=o.width,h=w*(type==='scoreboard'?.48:.5625),y=1.2+h/2;
      for(const x of [-w*.31,w*.31]){b.round(dark,.24,1.45,.24,[x,.725,.15],.025);b.round(steel,.7,.1,.95,[x,.05,.12],.025);b.rod(steel,[x,.1,.48],[x,1.4,.13],.045);}
      b.round(dark,w+.18,h+.18,.24,[0,y,0],.035);b.round(steel,w+.06,h+.06,.26,[0,y,0],.016);b.box(dark,w,h,.275,0,y,0);const screen=b.sign(o.text,w-.055,h-.055,[0,y,-.14],[0,Math.PI,0],{accent:o.color||'#22e3ff',led:true});
      for(const x of [-w/2+.04,w/2-.04])for(const yy of [y-h/2+.04,y+h/2-.04])b.cyl(steel,.018,.01,x,yy,-.144,[Math.PI/2,0,0],undefined,8);
      for(let x=-w/2+.15;x<w/2;x+=.22)b.box(steel,.07,h*.4,.01,x,y,.145);b.halo(o.color||'#22e3ff',w*1.08,h*1.1,[0,y,-.151],[0,Math.PI,0]);
      let seconds=0,last=-1,running=!!o.timer;b.handlers.set('text',v=>{running=false;screen.set(v);});b.handlers.set('timer',v=>{seconds=Math.max(0,Number(v)||0);running=true;last=-1;});b.handlers.set('running',v=>{running=!!v;});b.updates.push(dt=>{if(!running)return;seconds+=Math.max(0,dt);const n=Math.floor(seconds);if(n!==last){last=n;screen.set(String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0'));}});a.screen=screen.mesh;b.shadow(w+.7,1.3);return [w/2+.4,1.4+h];
    }
    case 'timing-gate':{
      for(const x of [-o.width/2,o.width/2]){b.pole(x,0,1.15,steel);b.round(dark,.15,.21,.18,[x,.9,0],.018);b.cyl(steel,.045,.025,x,.9,-.103,[Math.PI/2,0,0],undefined,16);b.cyl(glow,.028,.027,x,.9,-.11,[Math.PI/2,0,0],undefined,16);b.halo(o.color||'#22e3ff',.16,.16,[x,.9,-.127]);b.box(lime,.08,.018,.01,x,.98,-.1);}
      b.rod(b.mat(o.color||'#22e3ff',{basic:true,transparent:true,opacity:.35}),[-o.width/2,.9,0],[o.width/2,.9,0],.009);b.rod(glow,[-o.width/2,.9,0],[o.width/2,.9,0],.0025);a.beam=v3(T,0,.9,0);b.shadow(o.width+.6,.5);return [o.width/2+.3,1.2];
    }
    case 'countdown-lights':{
      b.pole(0,0,1.65,steel,.055);b.round(dark,1.55,.54,.28,[0,1.6,0],.05);const bulbs=[],halos=[];
      for(let i=0;i<3;i++){const x=(i-1)*.47,m=b.material('#402e2d',{roughness:.28,emissive:'#ef633d',emissiveIntensity:.05});bulbs.push(m);b.ring(steel,.175,.018,[x,1.6,-.15],[],undefined,24);b.cyl(m,.151,.04,x,1.6,-.16,[Math.PI/2,0,0],undefined,24);b.box(dark,.38,.06,.28,x,1.83,-.18);halos.push(b.halo('#ff734a',.48,.48,[x,1.6,-.192]));}
      const display=b.sign(o.text,1.4,.29,[0,2.04,-.06],[0,Math.PI,0],{led:true});b.round(dark,1.5,.36,.13,[0,2.04,.01],.025);
      const count=v=>{const n=Math.round(clamp(v,0,3));display.set(n===0?'GO':String(n));for(let i=0;i<3;i++){const active=n===0||i>=3-n;bulbs[i].color.set(active?(n===0?'#9ed64a':'#dc583d'):'#3d3438');bulbs[i].emissive.set(n===0?'#b6ff3c':'#ff6034');bulbs[i].emissiveIntensity=active?1.2:.02;halos[i].visible=active;halos[i].material.color.set(n===0?'#b6ff3c':'#ff6034');}};b.handlers.set('count',count);count(3);display.set(o.text);b.shadow(1.8,.6);return [.96,2.25];
    }
    case 'flag':case 'banner':{
      const flag=type==='flag',w=flag?.8:o.width,h=flag?.45:.8,y=flag?1.7:.9;
      if(flag){b.pole(-.4,0,2.05,steel);b.sphere(lime,.035,-.4,2.07,0);}else for(const x of [-w/2,w/2])b.pole(x,0,1.4,steel);
      const sign=b.sign(o.text,w,h,[0,y,0],[0,Math.PI,0],{bg:o.color||'#22bfd4',accent:'#b6ff3c'}),g=b.ownGeo(new T.PlaneGeometry(w,h,20,3));sign.mesh.geometry=g;sign.mesh.scale.set(1,1,1);const pos=g.attributes.position,base=Float32Array.from(pos.array);
      b.updates.push((dt,t)=>{for(let i=0;i<pos.count;i++){const x=base[i*3],yy=base[i*3+1],u=(x+w/2)/w,fade=flag?1-u:Math.sin(Math.PI*u);pos.setZ(i,Math.sin(u*9-t*3+yy*2)*.055*fade);}pos.needsUpdate=true;});b.shadow(w+.4,.5);return [w/2+.3,flag?2.12:1.5];
    }
    case 'barrier-fence':{
      for(const x of [-1,1]){b.round(dark,.18,.075,.68,[x,.038,0],.018);b.rod(steel,[x,.06,0],[x,1.12,0],.03);b.cyl(color,.038,.15,x,.2,0);}
      for(const y of [.22,1.08])b.rod(steel,[-1,y,0],[1,y,0],.03);for(let x=-.8;x<1;x+=.2)b.rod(steel,[x,.22,0],[x,1.08,0],.014);b.round(color,.62,.22,.035,[0,.72,-.03],.015);for(const x of [-.2,0,.2])b.box(ivory,.065,.18,.004,x,.72,-.05,[0,0,-.3]);b.shadow(2.4,.85);return [1.25,1.2];
    }
    case 'camera-crane':{
      b.round(dark,1,.16,1,[0,.14,0],.035);for(const x of [-.4,.4])for(const z of [-.4,.4])b.cyl(steel,.1,.06,x,.1,z,[0,0,Math.PI/2]);b.pole(0,0,1.8,steel,.065);const g=b.group('crane-arm',[0,1.8,0]);
      for(const x of [-.09,.09])for(const y of [-.3,-.08])b.rod(steel,[x,y,-1],[x,y+1.6,3],.022,g);
      for(let z=-1;z<3;z+=.4){const y=-.3+(z+1)*.4;for(const x of [-.09,.09])b.rod(steel,[x,y,z],[x,y+.38,z+.4],.012,g);b.rod(steel,[-.09,y,z],[.09,y+.22,z],.012,g);}
      b.round(dark,.5,.38,.55,[0,-.28,-1],.025,[],g);for(const z of [-1.15,-.95])b.box(steel,.54,.045,.08,0,-.25,z,[],g);b.rod(steel,[0,1.52,3],[0,.97,3],.03,g);b.round(dark,.32,.24,.4,[0,.9,3],.035,[],g);b.cyl(steel,.095,.18,0,.9,3.26,[Math.PI/2,0,0],g,16);b.cyl(b.mat('#193b51',{metalness:.6,roughness:.12}),.074,.012,0,.9,3.36,[Math.PI/2,0,0],g,16);b.box(glow,.012,.022,.05,.17,.96,3,[],g);b.handlers.set('pan',v=>{g.rotation.y=clamp(v,-Math.PI,Math.PI);});b.shadow(1.4,1.4);return [3.6,3.5];
    }
    case 'camera-drone':{
      b.round(dark,.29,.1,.21,[0,.23,0],.035);b.round(color,.2,.025,.15,[0,.289,0],.01);const rotors=[];
      for(const x of [-.25,.25])for(const z of [-.25,.25]){b.rod(steel,[0,.23,0],[x,.25,z],.02);b.cyl(dark,.04,.065,x,.27,z,[],undefined,16);const g=b.group('rotor',[x,.308,z]);b.round(steel,.28,.009,.032,[0,0,0],.004,[0,.25,0],g);b.cyl(dark,.02,.02,0,.008,0,[],g);rotors.push(g);b.rod(steel,[x,.25,z],[x,.04,z],.01);b.cyl(glow,.014,.009,x,.242,z,[],undefined,8);}
      for(const x of [-.22,.22])b.rod(dark,[x,.025,-.28],[x,.025,.28],.012);b.sphere(steel,.055,0,.13,0);b.cyl(dark,.04,.055,0,.12,-.05,[Math.PI/2,0,0]);b.cyl(b.mat('#327b8c',{metalness:.5,roughness:.15}),.027,.005,0,.12,-.081,[Math.PI/2,0,0]);b.updates.push((dt,t)=>{for(let i=0;i<4;i++)rotors[i].rotation.y=t*35*(i%2?1:-1);});b.shadow(.9,.85);return [.55,.34];
    }
    case 'speaker-stack':{
      const grille=b.surface('metal','#33495a');for(let j=0;j<2;j++){const y=j*.79;b.round(dark,.57,.75,.5,[0,.375+y,0],.04);for(const yy of [.22,.52]){b.cyl(grille,.18,.025,0,yy+y,-.26,[Math.PI/2,0,0],undefined,24);b.cyl(dark,.145,.02,0,yy+y,-.279,[Math.PI/2,0,0],undefined,24);b.sphere(grille,.055,0,yy+y,-.29,[1,1,.35]);b.ring(steel,.17,.004,[0,yy+y,-.28],[],undefined,24);}for(const x of [-.23,.23])b.box(steel,.018,.64,.025,x,.37+y,-.252);b.box(glow,.05,.012,.008,0,.07+y,-.26);for(const x of [-.291,.291])b.round(steel,.014,.14,.15,[x,.39+y,0],.003);}b.shadow(.8,.72);return [.5,1.58];
    }
    case 'confetti-cannon':{
      b.round(dark,.5,.1,.5,[0,.05,0],.025);for(const x of [-.14,.14])b.box(steel,.045,.3,.12,x,.2,0);const g=b.group('barrel',[0,.33,0]);g.rotation.x=-.25;b.cyl(color,.11,.5,0,0,0,[],g,20);for(const y of [-.2,.2])b.ring(steel,.113,.009,[0,y,0],[Math.PI/2,0,0],g,20);b.cyl(dark,.092,.008,0,.251,0,[],g,20);b.ring(ivory,.099,.006,[0,.254,0],[Math.PI/2,0,0],g,20);b.box(lime,.07,.17,.006,0,0,-.112,[],g);a.emitter=v3(T,0,.58,-.065);b.shadow(.68,.68);return [.42,.6];
    }
    case 'checkpoint-ring':{
      const r=o.radius,g=b.group('checkpoint',[0,r+.1,0]);b.ring(dark,r,.085,[0,0,0],[],g,48);b.ring(steel,r+.045,.02,[0,0,-.07],[],g,40);b.ring(glow,r-.018,.026,[0,0,-.08],[],g,48);
      for(let i=0;i<8;i++){const t=i/8*TAU,x=Math.cos(t)*r,y=Math.sin(t)*r;b.round(lime,.09,.18,.16,[x,y,0],.015,[0,0,t],g);}
      const halo=b.halo(o.color||'#22e3ff',r*2.8,r*2.8,[0,0,.03],[],g);halo.material.map=b.canvas(64,64,c=>{const g=c.createRadialGradient(32,32,0,32,32,32);g.addColorStop(0,'rgba(255,255,255,0)');g.addColorStop(.55,'rgba(255,255,255,0)');g.addColorStop(.66,'rgba(255,255,255,.08)');g.addColorStop(.71,'rgba(255,255,255,.5)');g.addColorStop(.77,'rgba(255,255,255,.08)');g.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=g;c.fillRect(0,0,64,64);}).texture;halo.material.opacity=.45;
      let collected=false;b.handlers.set('active',v=>{g.visible=!!v;});b.handlers.set('collected',v=>{collected=!!v;});b.updates.push((dt,t)=>{if(collected){const s=Math.max(0,g.scale.x-Math.max(0,dt)*2);g.scale.setScalar(s);}else g.scale.setScalar(1);halo.material.opacity=.27+Math.sin(t*2)*.08;});a.centre=v3(T,0,r+.1,0);b.shadow(r*2.5,.6);return [r+.3,2*r+.25];
    }
    case 'target-panels':{
      for(const x of [-.6,.6])b.pole(x,0,1.9,steel);b.rod(steel,[-.6,1.55,0],[.6,1.55,0],.04);const pads=[],halos=[];for(let i=0;i<3;i++){const x=(i-1)*.55,y=i===1?1.65:1.15,m=b.material(i===1?'#a8cf49':'#2ba8b9',{roughness:.58,emissive:'#b6ff3c',emissiveIntensity:.02});b.round(dark,.47,.47,.14,[x,y,0],.07);b.cyl(m,.18,.03,x,y,-.085,[Math.PI/2,0,0],undefined,24);b.ring(ivory,.115,.006,[x,y,-.105],[],undefined,24);b.cyl(ivory,.022,.004,x,y,-.11,[Math.PI/2,0,0],undefined,12);pads.push(m);const h=b.halo('#b6ff3c',.62,.62,[x,y,-.115]);h.visible=false;halos.push(h);a['target'+i]=v3(T,x,y,-.1);}let hit=-1,e=0;b.handlers.set('hit',v=>{hit=Math.floor(clamp(typeof v==='object'?v.index:v,0,2));e=1;});b.updates.push(dt=>{e=Math.max(0,e-Math.max(0,dt)*2);for(let i=0;i<3;i++){pads[i].emissiveIntensity=i===hit?e*2:.02;halos[i].visible=i===hit&&e>0;halos[i].material.opacity=e;}});b.shadow(1.8,.65);return [1,2];
    }
    case 'footprint-markers':{
      const mats=[],halos=[];for(const s of [-1,1]){const m=b.material(s<0?'#e07150':'#32b5c2',{roughness:.68,emissive:s<0?'#ff8856':'#22e3ff',emissiveIntensity:.08});mats.push(m);b.sphere(m,.1,s*.16,.012,.04,[.5,.1,1.15]);b.sphere(m,.05,s*.16,.012,-.1,[.8,.2,1]);for(let z=0;z<.1;z+=.024)b.box(ivory,.07,.003,.007,s*.16,.023,z);const h=b.halo(s<0?'#ff8856':'#22e3ff',.19,.35,[s*.16,.002,0],[-Math.PI/2,0,0]);h.visible=false;halos.push(h);a[s<0?'left':'right']=v3(T,s*.16,0,0);}
      b.handlers.set('active',v=>{for(let i=0;i<2;i++){const on=Array.isArray(v)?!!v[i]:v===true||v===(i===0?'left':'right');mats[i].emissiveIntensity=on?1.4:.08;halos[i].visible=on;}});b.shadow(.63,.4);return [.33,.026];
    }
    case 'water-bottle':{
      const shell=b.mat(o.color||'#22bfd4',{roughness:.28,metalness:.12});b.lathe(shell,[[0,.004],[.027,.004],[.035,.012],[.035,.16],[.03,.18],[.018,.19],[.018,.205],[0,.205]],undefined,undefined,24);b.cyl(dark,.021,.028,0,.204,0,[],undefined,16);for(let i=0;i<12;i++){const q=i/12*TAU;b.box(steel,.003,.02,.003,Math.cos(q)*.021,.204,Math.sin(q)*.021);}b.cyl(ivory,.0355,.045,0,.1,0,[],undefined,24);b.ring(lime,.0355,.003,[0,.077,0],[Math.PI/2,0,0],undefined,24);b.shadow(.11,.11);return [.055,.22];
    }
    case 'bench':{
      const wood=b.surface('wood','#b18d60');for(const x of [-.6,.6]){b.tube(color,[[x,.035,-.16],[x,.42,-.16],[x,.48,.15],[x,.9,.2]],.028,undefined,8,6);b.rod(color,[x,.45,.16],[x,.03,.22],.028);b.round(dark,.13,.035,.13,[x,.018,-.16],.008);b.round(dark,.13,.035,.13,[x,.018,.22],.008);}for(let z=-.18;z<.19;z+=.105)b.round(wood,1.65,.05,.09,[0,.47,z],.009);for(const y of [.68,.83])b.round(wood,1.65,.12,.045,[0,y,.2],.01);for(const x of [-.6,.6])for(const y of [.68,.83])b.cyl(steel,.008,.004,x,y,.174,[Math.PI/2,0,0],undefined,8);b.shadow(1.9,.75);return [1,.92];
    }
  }
}
