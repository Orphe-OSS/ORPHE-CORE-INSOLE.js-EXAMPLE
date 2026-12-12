import { loft,v3,clamp } from './_shared.js';

function pod(b,o,parent,p=[0,.011,0]){
  const T=b.T,g=new T.Group();g.name='core-pod';g.position.set(...p);(parent||b.object).add(g);
  const shell=b.mat('#222b32',{roughness:.42}),edge=b.mat('#465059',{metalness:.18,roughness:.3}),rubber=b.mat('#14212b',{roughness:.83}),light=b.mat(o.ledColor||'#22e3ff',{emissive:o.ledColor||'#22e3ff',emissiveIntensity:1.8});
  // The 45 × 29 × 14 mm envelope is the pod; the separate cradle adds mounting depth.
  const outline=new T.Shape(),w=.0145,d=.0225,r=.004;
  outline.moveTo(-w+r,-d);outline.lineTo(w-r,-d);outline.quadraticCurveTo(w,-d,w,-d+r);outline.lineTo(w,d-r);outline.quadraticCurveTo(w,d,w-r,d);outline.lineTo(-w+r,d);outline.quadraticCurveTo(-w,d,-w,d-r);outline.lineTo(-w,-d+r);outline.quadraticCurveTo(-w,-d,-w+r,-d);
  const hull=b.ownGeo(new T.ExtrudeGeometry(outline,{depth:.01,bevelEnabled:true,bevelSize:.001,bevelThickness:.002,bevelSegments:2,steps:1,curveSegments:3}));hull.rotateX(-Math.PI/2);hull.translate(0,-.005,0);b.add(hull,shell,[0,0,0],[.935,1,.955],[],g);
  b.round(rubber,.032,.003,.047,[0,-.008,0],.0012,[],g);
  for(const z of [-.019,.019])for(const x of [-.014,.014])b.round(rubber,.004,.009,.007,[x,-.006,z],.001,[],g);
  b.round(b.mat('#283138'),.018,.002,.033,[0,.007,0],.0008,[],g);
  const tri=b.ownGeo(new T.BufferGeometry());tri.setAttribute('position',new T.Float32BufferAttribute([-.002,0,-.0015,.002,0,-.0015,0,0,.002],3));tri.computeVertexNormals();b.add(tri,b.mat('#cad3cd',{side:T.DoubleSide}),[0,.0082,.011],[1,1,1],[],g);
  b.round(light,.009,.001,.0015,[0,.0083,-.013],.0004,[],g);b.sign(o.text||'ORPHE',.014,.0035,[0,.0084,-.006],[-Math.PI/2,0,0],{bg:'#333f46',ink:'#cfd8d2',plain:true},g);
  return g;
}
export function hardware(type,b,o,a){
  const T=b.T,dark=b.surface('rubber','#23313c'),white=b.mat('#dddcc8',{roughness:.68}),fabric=b.surface('fabric',o.color||'#25abb8'),side=o.side==='left'?-1:1;
  switch(type){
    case 'core':{
      pod(b,o);a.led=v3(T,0,.0193,-.013);a.mount=v3(T,0,.002,0);b.shadow(.042,.058);return [.033,.020];
    }
    case 'shoe-core':{
      const g=b.group('shoe');const profile=[[-.136,0,.027,.002,.005],[-.127,0,.025,.035,.022],[-.085,.003,.025,.042,.024],[-.025,-.004,.023,.038,.022],[.05,-.006,.026,.051,.023],[.115,-.001,.034,.048,.019],[.151,.006,.041,.023,.009],[.158,.008,.043,.001,.002]];
      loft(b,dark,profile,side,g,12);loft(b,white,profile.map(([z,x,y,rx,ry])=>[z,x,y+.008,rx*.98,ry*.92]),side,g,12);
      loft(b,fabric,[[-.125,0,.067,.001,.007],[-.115,0,.073,.033,.047],[-.07,.001,.077,.038,.05],[-.02,-.003,.069,.036,.045],[.04,-.005,.062,.048,.033],[.1,-.003,.06,.043,.021],[.14,.006,.052,.025,.009],[.152,.008,.05,.001,.001]],side,g,12);
      b.add(b.geom('shoe-opening',()=>new T.CylinderGeometry(1,1,1,24)),dark,[0,.128,-.073],[.026,.003,.037],[],g);b.ring(white,.03,.004,[0,.13,-.071],[Math.PI/2,0,0],g,20);
      b.round(fabric,.04,.008,.085,[0,.109,.002],.003,[.2,0,0],g);for(const s of [-1,1]){b.tube(white,[[s*.032,.084,-.015],[s*.045,.074,.045],[s*.027,.064,.117]],.003,g,12,4);}
      for(let i=0;i<5;i++){const z=-.03+i*.017,y=.125-i*.004;for(const s of [-1,1]){b.ring(dark,.0037,.001,[s*.022,y,z],[Math.PI/2,0,0],g,8);b.rod(white,[-s*.022,y,z],[s*.022,y-.003,z+.012],.0017,g);}}
      for(let z=-.105;z<.13;z+=.027){const k=profile.findIndex(p=>p[0]>z),pa=profile[k-1],pb=profile[k],u=(z-pa[0])/(pb[0]-pa[0]),cx=pa[1]+(pb[1]-pa[1])*u,cy=pa[2]+(pb[2]-pa[2])*u,rx=pa[3]+(pb[3]-pa[3])*u,ry=pa[4]+(pb[4]-pa[4])*u;b.box(dark,rx*1.55,.01,.012,cx*side,Math.max(.005,cy-ry+.005),z,[],g);}
      pod(b,o,g,[0,.122,.018]);a.mount=v3(T,0,.122,.018);a.led=v3(T,0,.1303,.005);b.shadow(.145,.35,0,.01);return [.195,.15];
    }
    case 'insole':{
      const points=[[-.025,-.128],[-.037,-.112],[-.039,-.074],[-.031,-.025],[-.039,.038],[-.052,.086],[-.043,.126],[-.02,.147],[.006,.149],[.035,.131],[.05,.095],[.046,.053],[.035,.006],[.032,-.054],[.031,-.11],[.016,-.133]];
      const shape=new T.Shape();points.forEach((p,i)=>i?shape.lineTo(p[0]*side,-p[1]):shape.moveTo(p[0]*side,-p[1]));shape.closePath();const geo=b.ownGeo(new T.ExtrudeGeometry(shape,{depth:.004,bevelEnabled:true,bevelSize:.0015,bevelThickness:.001,bevelSegments:1,steps:1,curveSegments:2}));geo.rotateX(-Math.PI/2);b.add(geo,b.surface('fabric','#253941'),[0,.001,0]);
      const positions=o.zonePositions||[[-.02,.09],[.02,.08],[0,.045],[-.016,0],[.018,-.025],[0,-.09]],zones=[];
      for(let i=0;i<6;i++){const p=positions[i]||[0,0],m=b.material('#315764',{roughness:.6,emissive:'#22e3ff',emissiveIntensity:.035});zones.push(m);b.cyl(m,.0125,.001,side*p[0],.0065,p[1],[],undefined,24);b.ring(b.mat('#43838d'),.0136,.0008,[side*p[0],.007,p[1]],[Math.PI/2,0,0],undefined,20);a['zone'+i]=v3(T,side*p[0],.007,p[1]);}
      b.handlers.set('pressure',values=>{if(!Array.isArray(values)&&!ArrayBuffer.isView(values))return;for(let i=0;i<6;i++){const p=clamp(values[i],0,1);zones[i].color.setRGB(.055+p*.48,.18+p*.55,.22+p*.22);zones[i].emissiveIntensity=.035+p*1.7;}});b.shadow(.13,.32,0,.006);return [.17,.009];
    }
  }
}
