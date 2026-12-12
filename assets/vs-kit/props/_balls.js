import { TAU, v3 } from './_shared.js';

function ballMap(b,type,color){
  const T=b.T,facePlanes=[];
  if(type==='soccer-ball'){
    const g=new T.IcosahedronGeometry(1,0),p=g.attributes.position,verts=[];
    for(let i=0;i<p.count;i++){const v=new T.Vector3(p.getX(i),p.getY(i),p.getZ(i)).normalize();if(!verts.some(q=>q.distanceTo(v)<.01))verts.push(v);}
    for(const v of verts){const neighbour=verts.find(q=>v.dot(q)>.4&&v.dot(q)<.8),edge=v.clone().multiplyScalar(2).add(neighbour).multiplyScalar(1/3);facePlanes.push({n:v,h:v.dot(edge),dark:true});}
    for(let i=0;i<p.count;i+=3){const vs=[0,1,2].map(j=>new T.Vector3(p.getX(i+j),p.getY(i+j),p.getZ(i+j)).normalize());const n=vs[0].clone().add(vs[1]).add(vs[2]).normalize();facePlanes.push({n,h:n.dot(vs[0]),dark:false});}g.dispose();
  }
  const accent=[parseInt(color.slice(1,3),16),parseInt(color.slice(3,5),16),parseInt(color.slice(5,7),16)];
  return b.canvas(512,256,(c,w,h)=>{
    const im=c.createImageData(w,h),d=im.data;
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){
      const u=(i+.5)/w,v=(j+.5)/h,theta=v*Math.PI,phi=u*TAU;
      const x=-Math.cos(phi)*Math.sin(theta),y=Math.cos(theta),z=Math.sin(phi)*Math.sin(theta);let rgb=[231,230,216],seam=false;
      if(type==='soccer-ball'){
        let first=Infinity,second=Infinity,face=null;
        for(const f of facePlanes){const dot=f.n.x*x+f.n.y*y+f.n.z*z;if(dot<=0)continue;const t=f.h/dot;if(t<first){second=first;first=t;face=f;}else if(t<second)second=t;}
        rgb=face.dark?[25,43,60]:[230,233,222];seam=second-first<.008;
      }else if(type==='basketball'){
        rgb=[193,99,39];seam=Math.min(Math.abs(x),Math.abs(z),Math.abs(y-.55*Math.cos(phi*2)))<.025;
      }else if(type==='volleyball'){
        const ax=Math.abs(x),ay=Math.abs(y),az=Math.abs(z);let q,edge;
        if(ax>=ay&&ax>=az){q=z/ax;edge=Math.max(ay,az)/ax;}else if(ay>=az){q=x/ay;edge=Math.max(ax,az)/ay;}else{q=y/az;edge=Math.max(ax,ay)/az;}
        rgb=q<-.333?accent:q>.333?[227,209,96]:[235,235,224];seam=Math.abs(q-.333)<.018||Math.abs(q+.333)<.018||edge>.98;
      }else if(type==='tennis-ball'){
        rgb=[192,214,55];seam=Math.abs(y-.6*Math.cos(phi*2))<.04;if(seam)rgb=[238,237,212];
      }else{rgb=[231,228,213];seam=Math.abs(y)<.005;}
      if(seam&&type!=='tennis-ball')rgb=type==='basketball'?[37,31,26]:type==='table-tennis-ball'?[208,205,192]:[91,112,118];
      const grain=((Math.imul(i+1,374761393)^Math.imul(j+1,668265263))>>>0)%17-8,k=(j*w+i)*4;
      for(let n=0;n<3;n++)d[k+n]=rgb[n]+grain*(type==='tennis-ball'?1.1:.35);d[k+3]=255;
    }c.putImageData(im,0,0);
  }).texture;
}
export function balls(type,b,o,a){
  const T=b.T,steel=b.surface('metal','#7c94a5'),dark=b.surface('rubber','#23354a'),ivory=b.mat('#e7ecde'),paint=b.mat(o.color||'#22bfd4',{roughness:.44}),red=b.mat('#e87444');
  if(['soccer-ball','basketball','volleyball','tennis-ball','table-tennis-ball'].includes(type)){
    const r={'soccer-ball':.11,basketball:.12,volleyball:.105,'tennis-ball':.0335,'table-tennis-ball':.02}[type];
    const m=b.material('#ffffff',{map:ballMap(b,type,o.color||'#22bfd4'),roughness:type==='tennis-ball'?.87:type==='basketball'?.6:.34,metalness:0});
    b.add(b.ownGeo(new T.SphereGeometry(r,32,20)),m,[0,r,0]);b.shadow(r*2.8,r*2.8);return [r*1.4,r*2];
  }
  switch(type){
    case 'soccer-goal':{
      const w=o.width,h=o.height,d=1.55;
      function setQuad(mesh,points){const g=b.ownGeo(new T.BufferGeometry());g.setAttribute('position',new T.Float32BufferAttribute(points.flat(),3));g.setAttribute('uv',new T.Float32BufferAttribute([0,0,1,0,1,1,0,1],2));g.setIndex([0,1,2,0,2,3]);g.computeVertexNormals();mesh.geometry=g;mesh.scale.set(1,1,1);}
      for(const x of [-w/2,w/2]){b.rod(ivory,[x,.06,0],[x,h,0],.065);b.rod(steel,[x,0,d],[x,h*.7,d],.035);b.rod(steel,[x,h*.7,d],[x,h,0],.035);b.rod(steel,[x,.03,0],[x,.03,d],.035);const net=b.net(d,h,[0,0,0],[],.14);setQuad(net,[[x,0,0],[x,0,d],[x,h*.7,d],[x,h,0]]);b.round(paint,.15,.055,.18,[x,.03,0],.01);}
      b.rod(ivory,[-w/2,h,0],[w/2,h,0],.065);b.rod(steel,[-w/2,.03,d],[w/2,.03,d],.035);b.net(w,h*.7,[0,h*.35,d],[0,0,0],.14);const roof=b.net(w,d,[0,0,0],[],.14);setQuad(roof,[[-w/2,h,0],[w/2,h,0],[w/2,h*.7,d],[-w/2,h*.7,d]]);b.shadow(w+.4,d+.4,0,d/2);a.mouth=v3(T,0,h/2,0);return [Math.hypot(w/2,d)+.15,h+.1];
    }
    case 'basketball-hoop':{
      b.round(dark,1.15,.3,1.5,[0,.15,.95],.06);b.round(paint,.7,1,.28,[0,.65,1],.04);b.rod(steel,[0,.25,1],[0,3.6,.6],.09);b.rod(steel,[0,3.6,.6],[0,3.6,0],.07);
      const glass=b.mat('#a5c7cf',{roughness:.16,metalness:.22,transparent:true,opacity:.55});b.round(glass,1.8,1.05,.055,[0,3.55,0],.015);for(const x of [-.9,.9])b.box(ivory,.035,1.05,.07,x,3.55,0);for(const y of [3.025,4.075])b.box(ivory,1.8,.035,.07,0,y,0);for(const x of [-.29,.29])b.box(red,.022,.4,.01,x,3.34,-.039);for(const y of [3.14,3.54])b.box(red,.6,.022,.01,0,y,-.039);
      b.box(red,.18,.12,.24,0,3.06,-.12);b.ring(red,.23,.019,[0,3.05,-.32],[Math.PI/2,0,0],undefined,32);
      for(let i=0;i<12;i++){const q=i/12*TAU,pts=[];for(let j=0;j<4;j++){const y=3.04-j*.13,r=.23-j*.032,ang=q+(j%2)*TAU/24;pts.push([Math.cos(ang)*r,y,-.32+Math.sin(ang)*r]);}b.tube(ivory,pts,.004,undefined,6,3);}for(const [y,r]of [[2.9,.198],[2.78,.166],[2.65,.134]])b.ring(ivory,r,.003,[0,y,-.32],[Math.PI/2,0,0],undefined,20);b.shadow(1.6,2.4,0,.6);a.hoop=v3(T,0,3.05,-.32);return [1.8,4.1];
    }
    case 'volleyball-net':case 'tennis-net':{
      const w=o.width,h=type==='tennis-net'?1.05:2.43,nh=1,sag=type==='tennis-net'?.12:.04;
      for(const x of [-w/2,w/2]){b.pole(x,0,h+.08,steel,.045);b.round(paint,.16,h*.58,.16,[x,h*.29+.07,0],.02);b.cyl(dark,.06,.16,x,h-.18,0,[0,0,Math.PI/2]);}
      const mesh=b.net(w,nh,[0,h-nh/2,0],[0,0,0],type==='tennis-net'?.055:.1);
      // Subdividing only this net avoids a flat, taut rectangle at the centre.
      const g=b.ownGeo(new T.PlaneGeometry(w,nh,20,1)),p=g.attributes.position;for(let i=0;i<p.count;i++)p.setY(i,p.getY(i)-Math.cos(p.getX(i)/w*Math.PI)*sag);g.computeVertexNormals();mesh.geometry=g;mesh.scale.set(1,1,1);
      b.tube(ivory,[[-w/2,h,0],[0,h-sag,0],[w/2,h,0]],.024,undefined,24,4);if(type==='tennis-net')b.box(ivory,.035,h-sag,.018,0,(h-sag)/2,0);else for(const x of [-w/2+.15,w/2-.15]){b.rod(ivory,[x,h-.2,0],[x,h+.7,0],.012);for(let y=h;y<h+.7;y+=.16)b.cyl(red,.013,.08,x,y,0,[],undefined,8);}b.shadow(w+.5,.55);return [w/2+.3,h+(type==='tennis-net'?.1:.72)];
    }
    case 'table-tennis-table':{
      const blue=b.mat(o.color||'#167d91',{roughness:.38});b.round(blue,1.525,.045,2.74,[0,.738,0],.008);b.box(dark,1.45,.07,2.65,0,.68,0);
      for(const x of [-.59,.59])for(const z of [-.9,.9]){b.box(steel,.04,.65,.04,x,.37,z);b.rod(steel,[x,.15,z],[x,.64,-z],.015);b.cyl(dark,.055,.035,x,.055,z,[0,0,Math.PI/2],undefined,12);}
      b.rect(ivory,1.49,2.7,0,0,.018,.764);b.stripe(ivory,[0,-1.35],[0,1.35],.01,.765);b.net(1.7,.1525,[0,.836,0],[],.026);b.box(ivory,1.7,.014,.018,0,.913,0);for(const x of [-.84,.84]){b.box(dark,.025,.19,.03,x,.824,0);b.round(steel,.15,.02,.12,[x,.735,0],.003);}b.shadow(2,3.2);return [1.8,.94];
    }
    case 'racket':case 'paddle':{
      const racket=type==='racket',r=racket?.14:.083,y=racket?.44:.205,g=b.group('head',[0,y,0]);g.scale.y=racket?1.25:1.06;
      const grip=b.surface('rubber','#28384b');b.cyl(grip,.018,racket?.23:.115,0,racket?.115:.058,0,[],undefined,12);for(let yy=.02;yy<(racket?.22:.11);yy+=.018)b.ring(steel,.0182,.001,[0,yy,0],[Math.PI/2,0,0],undefined,12);
      if(racket){for(const s of [-1,1])b.tube(paint,[[0,.23,0],[s*.045,.29,0],[s*.10,.32,0]],.009,undefined,8,5);b.ring(paint,r,.012,[0,0,0],[],g,40);b.ring(dark,r-.008,.003,[0,0,-.008],[],g,32);const net=b.net(r*2,r*2,[0,0,0],[],.021,'#e0e3cd',g);net.material.alphaTest=.4;const map=net.material.map;map.repeat.set(1,1);const c=map.image.getContext('2d');c.clearRect(0,0,64,64);c.save();c.beginPath();c.arc(32,32,30,0,TAU);c.clip();c.fillStyle='#d4dfd4';for(let j=0;j<64;j+=5){c.fillRect(j,0,1,64);c.fillRect(0,j,64,1);}c.restore();map.needsUpdate=true;}else{b.cyl(b.surface('wood','#c5975b'),r,.017,0,0,0,[Math.PI/2,0,0],g,32);b.cyl(b.surface('rubber','#d65645'),r*.96,.004,0,0,-.01,[Math.PI/2,0,0],g,32);b.cyl(dark,r*.96,.004,0,0,.01,[Math.PI/2,0,0],g,32);b.round(b.surface('wood','#b18c59'),.035,.12,.027,[0,.06,0],.006);}
      b.shadow(r*2.7,.12);return [racket?.37:.2,racket?.62:.3];
    }
  }
}
