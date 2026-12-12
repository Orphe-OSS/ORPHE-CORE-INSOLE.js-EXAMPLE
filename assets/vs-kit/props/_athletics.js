import { v3, clamp } from './_shared.js';
export function athletics(type,b,o,a){
  const T=b.T,steel=b.surface('metal','#8c9fae'),rubber=b.surface('rubber','#223247'),paint=b.mat(o.color||'#22bfd4',{roughness:.42}),ivory=b.mat('#e6eadf'),lime=b.mat('#b6ff3c');
  switch(type){
    case 'hurdle':{
      const h=o.height,w=1.2;for(const s of [-1,1]){b.round(rubber,.14,.085,.72,[s*.53,.043,.23],.018);b.box(steel,.08,.035,.53,s*.53,.091,.2);b.cyl(steel,.045,.17,s*.53,.105,0,[0,0,Math.PI/2]);}
      const g=b.group('falling-frame',[0,.1,0]);for(const s of [-1,1]){b.round(paint,.075,h*.45,.065,[s*.53,h*.22,0],.009,[],g);b.box(steel,.04,h-.15,.04,s*.53,(h-.15)/2,0,[],g);for(let y=.18;y<h-.2;y+=.13)b.box(rubber,.012,.012,.004,s*.53,y,-.023,[],g);b.cyl(rubber,.018,.08,s*.53,h*.39,0,[Math.PI/2,0,0],g,8);}
      b.round(ivory,w,.095,.06,[0,h-.1475,0],.009,[],g);for(let x=-.51;x<=.52;x+=.255)b.box(paint,.12,.098,.062,x,h-.1475,0,[],g);
      let knocked=false,v=0;b.handlers.set('knocked',x=>{knocked=!!x;if(!knocked){v=0;g.rotation.x=0;}else v=.45;});b.updates.push(dt=>{dt=clamp(dt,0,.05);if(!knocked)return;v+=dt*9*(.2+Math.sin(g.rotation.x));g.rotation.x=Math.min(1.53,g.rotation.x+v*dt);if(g.rotation.x>=1.53)v=0;});a.bar=v3(T,0,h,0);b.shadow(1.5,.9,0,.2);return [.85,h];
    }
    case 'starting-blocks':{
      b.round(steel,.12,.045,.95,[0,.023,0],.008);for(let z=-.42;z<.46;z+=.065)b.box(rubber,.055,.004,.018,0,.047,z);
      for(const s of [-1,1]){const z=s*.17,g=b.group('pedal-'+s,[s*.17,.13,z]);g.rotation.x=-.62;b.round(paint,.24,.075,.29,[0,0,0],.012,[],g);b.round(rubber,.205,.025,.25,[0,.047,0],.006,[],g);for(let j=-2;j<=2;j++)b.box(steel,.18,.008,.013,0,.063,j*.041,[],g);b.cyl(steel,.026,.33,s*.17,.06,z,[0,0,Math.PI/2]);a[s<0?'footL':'footR']=v3(T,s*.17,.2,z);}b.shadow(.75,1.12);return [.55,.28];
    }
    case 'relay-baton':{
      b.cyl(paint,.019,.29,0,.02,0,[Math.PI/2,0,0],undefined,24);for(const z of [-.145,.145]){b.ring(steel,.0165,.0025,[0,.02,z],[0,0,0],undefined,20);b.cyl(rubber,.014,.002,0,.02,z,[Math.PI/2,0,0],undefined,20);}for(const z of [-.09,.09])b.ring(lime,.0192,.001,[0,.02,z],[0,0,0],undefined,20);b.shadow(.07,.34);return [.16,.04];
    }
    case 'finish-tape':{
      const w=o.width;for(const x of [-w/2,w/2])b.pole(x,0,1.3,steel);
      const ribbons=[];for(const s of [-1,1]){const group=b.group('ribbon-'+s,[s*w/2,1.15,0]),sign=b.sign(o.text,w/2,.15,[0,0,0],[],{bg:o.color,ink:'#f4f7ed'},group),g=b.ownGeo(new T.PlaneGeometry(w/2,.15,20,1));sign.mesh.geometry=g;sign.mesh.scale.set(1,1,1);if(s<0){const uv=g.attributes.uv;for(let i=0;i<uv.count;i++)uv.setX(i,1-uv.getX(i));}ribbons.push({s,g});}
      let amount=0,broken=false;
      const deform=t=>{for(const ribbon of ribbons){const p=ribbon.g.attributes.position;for(let row=0;row<2;row++)for(let i=0;i<=20;i++){const u=i/20,len=w/2*u,x=-ribbon.s*len*(1-.65*amount),y=-amount*Math.min(len*.9,1.05)+(row===0?.075:-.075),z=amount*(Math.sin(u*Math.PI*.8)*.35+len*.25+Math.sin(t*4+u*6)*u*.04);p.setXYZ(row*21+i,x,y,z);}p.needsUpdate=true;}};
      b.handlers.set('broken',v=>{broken=!!v;});b.updates.push((dt,t)=>{amount+=(Number(broken)-amount)*Math.min(1,Math.max(0,dt)*5);deform(t);});deform(0);b.shadow(w+.3,.45);return [w/2+.25,1.35];
    }
    case 'lane-cones':{
      for(let i=0;i<o.count;i++){const x=(i-(o.count-1)/2)*.65;b.round(rubber,.28,.035,.28,[x,.018,0],.012);b.lathe(paint,[[.095,.035],[.1,.055],[.02,.35],[.012,.37],[0,.37]],[x,0,0],undefined,12);for(const [y,r,h]of [[.19,.061,.055],[.29,.033,.025]])b.add(b.ownGeo(new T.CylinderGeometry(.1-(y+h/2-.055)*.08/.295+.002,.1-(y-h/2-.055)*.08/.295+.002,h,12)),ivory,[x,y,0]);b.shadow(.37,.37,x);}return [o.count*.34,.38];
    }
    case 'distance-board':{
      b.round(rubber,.74,.52,.09,[0,.34,0],.025);for(const x of [-.28,.28])b.round(steel,.09,.055,.45,[x,.028,.03],.008);b.sign(o.text,.65,.42,[0,.34,-.047],[0,Math.PI,0],{accent:'#b6ff3c'});b.box(paint,.7,.024,.095,0,.605,0);b.shadow(.9,.6);return [.5,.62];
    }
    case 'takeoff-board':{
      b.round(steel,1.28,.025,.33,[0,.0125,.04],.004);b.box(b.surface('wood','#e2ddd0'),1.22,.008,.2,0,.03,0);b.box(b.surface('rubber',o.color||'#d97055'),1.22,.008,.09,0,.03,.15);for(const x of [-.57,.57])for(const z of [-.07,.07])b.cyl(steel,.007,.002,x,.035,z,[],undefined,8);b.shadow(1.4,.42,0,.04);return [.69,.04];
    }
    case 'high-jump':{
      const cloth=b.surface('fabric',o.color);b.round(rubber,4.55,.18,3.05,[0,.09,1.6],.05);for(const x of [-1.5,0,1.5]){b.round(cloth,1.48,.53,3,[x,.43,1.6],.065);b.box(ivory,.022,.006,2.8,x-.65,.7,1.6);for(const z of [.35,2.8])b.round(rubber,.22,.035,.035,[x,.4,z],.01);}
      for(const x of [-2.3,2.3]){b.round(rubber,.5,.06,.65,[x,.03,0],.012);b.box(steel,.065,2.4,.065,x,1.23,0);for(let y=.3;y<2.35;y+=.1)b.box(ivory,.068,.015,.006,x,y,-.035);b.box(paint,.12,.12,.1,x,o.height,0);b.box(steel,.22,.025,.16,x,o.height+.015,-.04);}
      const g=b.group('bar',[0,o.height+.05,-.04]);b.cyl(lime,.024,4.8,0,0,0,[0,0,Math.PI/2],g,12);for(const x of [-2.2,2.2])b.cyl(rubber,.025,.26,x,0,0,[0,0,Math.PI/2],g,12);let fallen=false,v=0;b.handlers.set('knocked',x=>{fallen=!!x;v=0;if(!x){g.position.y=o.height+.05;g.position.z=-.04;g.rotation.z=0;}});b.updates.push(dt=>{if(!fallen)return;dt=clamp(dt,0,.05);v+=9.8*dt;g.position.y=Math.max(.74,g.position.y-v*dt);g.position.z=Math.min(.4,g.position.z+dt*.9);g.rotation.z=Math.min(.1,g.rotation.z+dt*.2);});a.bar=v3(T,0,o.height,0);b.shadow(5.1,3.5,0,1.4);return [4,2.5];
    }
    case 'podium':{
      const nums=String(o.text).split(' ');for(let i=0;i<3;i++){const x=(i-1)*1.05,h=[.5,.8,.35][i];b.round(b.mat('#243a50'),1,h,1,[x,h/2,0],.035);b.round(paint,1.01,.04,1.01,[x,h+.015,0],.012);b.box(rubber,.88,.018,.88,x,h+.045,0);b.sign(nums[i]||'',.48,.27,[x,h*.5,-.505],[0,Math.PI,0],{plain:true,accent:'#b6ff3c'});b.box(lime,.84,.025,.01,x,.07,-.507);a[['second','first','third'][i]]=v3(T,x,h+.055,0);}b.shadow(3.5,1.3);return [1.8,.86];
    }
    case 'medal':{
      const gold=b.mat('#dcae4d',{metalness:.72,roughness:.26}),g=b.group('medal');b.cyl(gold,.035,.006,0,.04,0,[Math.PI/2,0,0],g,32);b.ring(gold,.031,.002,[0,.04,-.004],[0,0,0],g,28);b.cyl(b.mat('#ba8731',{metalness:.5,roughness:.38}),.026,.001,0,.04,-.004,[Math.PI/2,0,0],g,24);b.ring(steel,.006,.0018,[0,.078,0],[0,0,0],g,12);
      for(const s of [-1,1]){b.round(b.surface('fabric',o.color||'#22bfd4'),.017,.14,.0015,[s*.025,.145,.001],.0004,[0,0,-s*.36],g);b.box(lime,.003,.13,.001,s*.025,.145,-.001,[0,0,-s*.36],g);}b.sign(o.text||'1',.031,.038,[0,.04,-.005],[0,Math.PI,0],{bg:'#bd903b',ink:'#ffe1a1',plain:true},g);b.shadow(.12,.045);return [.09,.22];
    }
    case 'trophy':{
      const gold=b.mat('#d9ac52',{metalness:.72,roughness:.26}),shade=b.mat('#9c6e2e',{metalness:.5,roughness:.38});b.round(rubber,.25,.09,.25,[0,.045,0],.018);b.round(shade,.2,.025,.2,[0,.102,0],.008);b.box(paint,.245,.012,.008,0,.025,-.126);b.lathe(gold,[[0,.11],[.065,.11],[.05,.13],[.026,.19],[.026,.25],[.055,.28],[.12,.36],[.15,.48],[.145,.5],[.13,.5],[.125,.47],[.095,.37],[.04,.3],[0,.3]]);for(const s of [-1,1])b.tube(gold,[[s*.12,.46,0],[s*.23,.46,0],[s*.23,.35,0],[s*.065,.28,0]],.012,undefined,16,6);b.sign(o.text||'ORPHE',.16,.04,[0,.05,-.126],[0,Math.PI,0],{bg:'#a67d3d',plain:true});b.shadow(.55,.4);return [.28,.51];
    }
  }
}
