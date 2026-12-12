import { clamp,v3,TAU } from './_shared.js';
export function fitness(type,b,o,a){
  const T=b.T,dark=b.surface('rubber','#243143'),steel=b.surface('metal','#8ca0af'),color=b.surface('fabric',o.color||'#22bfd4'),ivory=b.mat('#e4e8d9'),lime=b.mat('#b6ff3c'),wood=b.surface('wood','#b69769');
  switch(type){
    case 'punching-bag':{
      b.round(dark,1.2,.12,1.2,[0,.06,.35],.035);for(const x of [-.45,.45])b.rod(steel,[x,.12,.6],[0,1,.75],.035);b.rod(steel,[0,.12,.75],[0,2.65,.75],.065);b.rod(steel,[0,2.65,.75],[0,2.65,0],.065);b.rod(steel,[0,2.1,.75],[0,2.65,.25],.03);
      const g=b.group('swing',[0,2.63,0]);b.ring(steel,.035,.008,[0,-.035,0],[],g,12);
      for(const s of [-1,1])for(let i=0;i<6;i++){const u=i/6;b.ring(steel,.025,.005,[s*.2*u,-.08-u*.29,0],[0,i%2*Math.PI/2,s*.55],g,8);}
      b.lathe(color,[[0,-1.55],[.17,-1.55],[.23,-1.49],[.235,-.48],[.2,-.4],[0,-.4]],[0,0,0],g,24);
      for(const y of [-1.48,-.48])b.cyl(dark,.239,.075,0,y,0,[],g,24);for(const s of [-1,1])b.box(dark,.04,.25,.018,s*.13,-.48,-.2,[],g);
      b.sign(o.text||'ORPHE',.3,.12,[0,-.76,-.238],[0,Math.PI,0],{bg:o.color||'#22bfd4',plain:true},g);b.ring(ivory,.236,.003,[0,-1.38,0],[Math.PI/2,0,0],g,24);
      let vx=0,vz=0;b.handlers.set('hit',v=>{const p=clamp(v?.power??.6,0,1);vx+=clamp(v?.dir?.z??1,-1,1)*p*3;vz-=clamp(v?.dir?.x??0,-1,1)*p*3;});b.updates.push(dt=>{dt=clamp(dt,0,.05);vx=(vx-g.rotation.x*dt*19)*Math.exp(-dt*1.8);vz=(vz-g.rotation.z*dt*19)*Math.exp(-dt*1.8);g.rotation.x=clamp(g.rotation.x+vx*dt,-.65,.65);g.rotation.z=clamp(g.rotation.z+vz*dt,-.65,.65);});a.hit=v3(T,0,1.6,0);b.shadow(1.5,1.6,0,.25);return [1.4,2.72];
    }
    case 'speed-ball':{
      b.pole(0,.45,2.2,steel,.055);b.rod(steel,[0,1.8,.45],[0,2.18,0],.04);b.cyl(wood,.4,.07,0,2.22,0,[],undefined,24);b.ring(steel,.39,.012,[0,2.2,0],[Math.PI/2,0,0],undefined,28);const g=b.group('speed-ball',[0,2.17,0]);b.ring(steel,.022,.006,[0,-.03,0],[],g,12);b.lathe(color,[[0,-.41],[.055,-.4],[.1,-.33],[.11,-.26],[.08,-.18],[.025,-.08],[0,-.07]],[0,0,0],g,20);for(const s of [-1,1])b.tube(ivory,[[0,-.08,s*.01],[0,-.2,s*.087],[0,-.29,s*.112],[0,-.4,s*.04]],.002, g,10,3);let e=0;b.handlers.set('hit',v=>{e=clamp(v?.power??1,0,1);});b.updates.push((dt,t)=>{e*=Math.exp(-Math.max(0,dt)*2.3);g.rotation.x=Math.sin(t*23)*e*.85;});b.shadow(1.1,1.1,0,.15);return [.7,2.3];
    }
    case 'punch-pads':{
      for(const s of [-1,1]){b.sphere(dark,.13,s*.2,.16,0,[.85,1.2,.5]);b.sphere(color,.12,s*.2,.16,-.04,[.85,1.2,.3]);b.ring(ivory,.048,.004,[s*.2,.16,-.081],[],undefined,24);b.round(dark,.13,.055,.03,[s*.2,.16,.07],.015);for(const y of [.1,.22])b.box(steel,.08,.009,.025,s*.2,y,.07);}b.shadow(.72,.22);return [.42,.32];
    }
    case 'dumbbells':{
      for(const z of [-.22,.22]){b.cyl(steel,.02,.36,0,.105,z,[0,0,Math.PI/2],undefined,16);for(const s of [-1,1]){b.cyl(dark,.11,.115,s*.16,.105,z,[0,0,Math.PI/2],undefined,6);b.cyl(b.mat(o.color||'#3c5064'),.077,.118,s*.16,.105,z,[0,0,Math.PI/2],undefined,6);b.cyl(steel,.028,.13,s*.16,.105,z,[0,0,Math.PI/2],undefined,12);}for(let x=-.075;x<.085;x+=.015)b.ring(dark,.021,.0015,[x,.105,z],[0,Math.PI/2,0],undefined,12);}b.shadow(.55,.76);return [.48,.22];
    }
    case 'jump-rope':{
      const rope=b.mat(o.color||'#22e3ff',{roughness:.5});b.tube(rope,[[-.16,.023,.78],[-.52,.018,.4],[-.49,.018,-.55],[0,.018,-.91],[.49,.018,-.55],[.52,.018,.4],[.16,.023,.78]],.007,undefined,64,5);
      for(const x of [-.16,.16]){b.cyl(dark,.023,.18,x,.027,.88,[Math.PI/2,0,0],undefined,16);for(const z of [.81,.94])b.ring(steel,.023,.003,[x,.027,z],[],undefined,16);b.cyl(steel,.013,.04,x,.027,.77,[Math.PI/2,0,0]);}b.shadow(1.2,2.1);return [1.12,.06];
    }
    case 'yoga-mat':{
      b.round(color,.65,.018,1.8,[0,.009,0],.007);b.rect(ivory,.58,1.71,0,0,.006,.02);b.stripe(ivory,[0,-.52],[0,.52],.007,.021);for(const z of [-.48,.48]){b.stripe(ivory,[-.15,z],[0,z+.12],.006,.021);b.stripe(ivory,[0,z+.12],[.15,z],.006,.021);}b.shadow(.77,1.93);return [1,.025];
    }
    case 'agility-ladder':{
      for(const x of [-.24,.24])b.box(dark,.032,.006,o.length+.12,x,.006,0);for(let z=-o.length/2;z<=o.length/2;z+=.4){b.round(b.mat(o.color||'#b6ff3c'),.55,.016,.055,[0,.009,z],.006);for(const x of [-.24,.24])b.box(steel,.038,.004,.025,x,.02,z);}b.shadow(.7,o.length+.3);return [o.length/2+.2,.025];
    }
    case 'balance-board':{
      b.lathe(dark,[[0,0],[.09,.015],[.15,.06],[.13,.115],[0,.12]],undefined,undefined,24);b.cyl(wood,.25,.025,0,.13,0,[],undefined,40);b.cyl(dark,.22,.005,0,.145,0,[],undefined,32);b.ring(lime,.2,.004,[0,.15,0],[Math.PI/2,0,0],undefined,36);for(const x of [-.105,.105])b.round(color,.075,.003,.22,[x,.15,0],.001);b.shadow(.65,.65);return [.33,.155];
    }
  }
}
