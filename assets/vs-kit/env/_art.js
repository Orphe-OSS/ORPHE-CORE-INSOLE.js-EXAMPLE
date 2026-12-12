// Procedural surfaces shared only by the venue/environment family. All resources
// belong to the supplied builder, so nested assets keep one disposal boundary.
export function softTexture(b, kind = 'radial') {
  return b.canvas(128,128,(c,w,h)=>{
    if(kind==='shaft') {
      const g=c.createLinearGradient(0,0,w,0);g.addColorStop(0,'rgba(255,255,255,0)');g.addColorStop(.35,'rgba(255,255,255,.5)');g.addColorStop(.5,'rgba(255,255,255,.8)');g.addColorStop(.65,'rgba(255,255,255,.5)');g.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=g;c.fillRect(0,0,w,h);
      c.globalCompositeOperation='destination-in';const a=c.createLinearGradient(0,0,0,h);a.addColorStop(0,'rgba(255,255,255,0)');a.addColorStop(.15,'rgba(255,255,255,.85)');a.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=a;c.fillRect(0,0,w,h);
    } else {const g=c.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2);g.addColorStop(0,'rgba(255,255,255,.95)');g.addColorStop(.12,'rgba(255,255,255,.65)');g.addColorStop(.38,'rgba(255,255,255,.19)');g.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=g;c.fillRect(0,0,w,h);}
  }).texture;
}
export function glows(b, positions, size=4, color='#bbddff', opacity=.65) {
  const T=b.T,g=b.ownGeo(new T.BufferGeometry());g.setAttribute('position',new T.Float32BufferAttribute(positions.flat(),3));
  const m=new T.PointsMaterial({map:softTexture(b),color,size,sizeAttenuation:true,transparent:true,opacity,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false});b.materials.add(m);
  const mesh=new T.Points(g,m);mesh.name='soft-light-halos';b.object.add(mesh);return mesh;
}
export function pool(b, x,z,w,d,color='#bbddff',opacity=.15,y=.045) {
  const T=b.T,m=new T.MeshBasicMaterial({map:softTexture(b),color,transparent:true,opacity,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,toneMapped:false});b.materials.add(m);
  const mesh=new T.Mesh(b.geom('art-plane',()=>new T.PlaneGeometry(1,1)),m);mesh.rotation.x=-Math.PI/2;mesh.position.set(x,y,z);mesh.scale.set(w,d,1);b.object.add(mesh);return mesh;
}
export function contactShadow(b, { x=0,z=0,width=1.4,depth=.8,opacity=.4,y=.012 }={}) {
  const T=b.T,m=new T.MeshBasicMaterial({map:softTexture(b),color:'#101321',transparent:true,opacity,depthWrite:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1});b.materials.add(m);
  const mesh=new T.Mesh(b.geom('art-plane',()=>new T.PlaneGeometry(1,1)),m);mesh.name='contact-shadow';mesh.rotation.x=-Math.PI/2;mesh.position.set(x,y,z);mesh.scale.set(width,depth,1);b.object.add(mesh);return mesh;
}
export function shafts(b, rays, color='#bfdcff', opacity=.14) {
  const T=b.T,positions=[],uv=[];
  // Two intersecting feathered sheets remain readable from both camera axes.
  for(const {a,c,width=3} of rays)for(const axis of [0,2]){
    const p=a.slice(),q=a.slice(),r=c.slice(),s=c.slice();p[axis]-=.12;q[axis]+=.12;r[axis]-=width;s[axis]+=width;
    positions.push(...p,...r,...q,...q,...r,...s);uv.push(0,1,0,0,1,1,1,1,0,0,1,0);
  }
  const g=b.ownGeo(new T.BufferGeometry());g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  const m=new T.MeshBasicMaterial({map:softTexture(b,'shaft'),color,transparent:true,opacity,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,toneMapped:false});b.materials.add(m);const mesh=new T.Mesh(g,m);mesh.name='feathered-light-shafts';b.object.add(mesh);return mesh;
}
export function liveScreen(b, { title='ORPHE',lines=[],width=12,height=4,position=[0,5,0],rotation=[0,Math.PI,0],accent='#22e3ff',parent,scroll=false }={}) {
  const T=b.T;let content={title:String(title).slice(0,48),lines:lines.slice(0,3).map(v=>String(v).slice(0,64))};
  const draw=(c,w,h)=>{const bg=c.createLinearGradient(0,0,w,h);bg.addColorStop(0,'#152e48');bg.addColorStop(1,'#070e20');c.fillStyle=bg;c.fillRect(0,0,w,h);c.fillStyle=accent;c.fillRect(0,0,8,h);c.fillRect(0,h-5,w,5);
    c.strokeStyle='rgba(140,210,255,.07)';c.lineWidth=1;for(let x=0;x<w;x+=24){c.beginPath();c.moveTo(x,0);c.lineTo(x,h);c.stroke();}for(let y=0;y<h;y+=5){c.beginPath();c.moveTo(0,y);c.lineTo(w,y);c.stroke();}
    c.textAlign='center';c.textBaseline='middle';c.fillStyle='#edf7ff';c.font=`800 ${content.lines.length?72:110}px "Arial Narrow",system-ui,sans-serif`;c.fillText(content.title,w/2,content.lines.length?76:h/2,w*.88);
    c.font='500 30px system-ui,sans-serif';c.fillStyle=accent;content.lines.forEach((line,i)=>c.fillText(line,w/2,155+i*40,w*.88));};
  const canvas=b.canvas(1024,320,draw);canvas.texture.wrapS=T.RepeatWrapping;
  const m=new T.MeshBasicMaterial({map:canvas.texture,side:T.DoubleSide,toneMapped:false});b.materials.add(m);
  const mesh=new T.Mesh(b.geom('screen-plane',()=>new T.PlaneGeometry(1,1)),m);mesh.scale.set(width,height,1);mesh.position.set(...position);mesh.rotation.set(...rotation);mesh.name='live-screen';(parent||b.object).add(mesh);
  if(scroll)b.updates.push((dt,t)=>{canvas.texture.offset.x=t*.018;});
  return {mesh,texture:canvas.texture,set(value){content=typeof value==='object'&&value?{title:String(value.title??content.title).slice(0,48),lines:Array.isArray(value.lines)?value.lines.slice(0,3).map(v=>String(v).slice(0,64)):content.lines}:{title:String(value).slice(0,48),lines:[]};draw(canvas.ctx,1024,320);canvas.texture.needsUpdate=true;}};
}
export function grain(b,random,{base='#94504a',light='#c7796b',repeat=24}={}) {
  const t=b.canvas(256,256,(c,w,h)=>{c.fillStyle=base;c.fillRect(0,0,w,h);for(let i=0;i<4200;i++){c.globalAlpha=.08+random()*.18;c.fillStyle=i%2?light:'#172538';c.fillRect(random()*w,random()*h,1+random()*2,1+random()*2);}c.globalAlpha=1;}).texture;
  t.wrapS=t.wrapT=b.T.RepeatWrapping;t.repeat.set(repeat,repeat);return t;
}
export function gradientGeometry(b,g,bottom,top) {
  const T=b.T,a=g.attributes.position,c=new T.Color(),lo=new T.Color(bottom),hi=new T.Color(top),colors=new Float32Array(a.count*3);g.computeBoundingBox();const min=g.boundingBox.min.y,range=Math.max(.001,g.boundingBox.max.y-min);
  for(let i=0;i<a.count;i++){c.copy(lo).lerp(hi,(a.getY(i)-min)/range);c.toArray(colors,i*3);}g.setAttribute('color',new T.Float32BufferAttribute(colors,3));return g;
}

export function horizonHaze(b, { radius=80,height=28,color='#55708e',opacity=.16 }={}) {
  const T=b.T,tex=b.canvas(64,256,(c,w,h)=>{const g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,'rgba(255,255,255,0)');g.addColorStop(.45,'rgba(255,255,255,.09)');g.addColorStop(.85,'rgba(255,255,255,.7)');g.addColorStop(1,'rgba(255,255,255,.1)');c.fillStyle=g;c.fillRect(0,0,w,h);});
  const m=new T.MeshBasicMaterial({map:tex.texture,color,transparent:true,opacity,depthWrite:false,side:T.DoubleSide});b.materials.add(m);
  const mesh=new T.Mesh(b.ownGeo(new T.CylinderGeometry(radius,radius,height,96,1,true)),m);mesh.position.y=height/2-1;mesh.name='horizon-haze';b.object.add(mesh);return mesh;
}
