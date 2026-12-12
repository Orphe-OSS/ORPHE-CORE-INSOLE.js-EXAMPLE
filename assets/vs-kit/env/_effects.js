import { builder, rng, clamp, rig, v3, TAU } from '../venues/_shared.js';

export function lightRig(T,o,type){
  const b=builder(T,'env-light-'+type),g=rig(b,o.time,type);
  const lights=[];g.traverse(n=>{if(n.isLight)lights.push([n,n.intensity]);});
  const set=value=>{const k=clamp(value,0,4);for(const [l,i]of lights)l.intensity=i*k;};set(o.intensity);
  b.handlers.set('intensity',set);return b.finish({sun:v3(T,-20,38,-24).normalize()},{radius:4,height:4});
}

export function particles(T,o){
  const b=builder(T,'env-particles'),random=rng(o.seed),count=Math.floor(o.count);
  const geometry=b.ownGeo(new T.PlaneGeometry(1,1));
  const material=b.mat(o.color,{basic:true,side:T.DoubleSide,transparent:true,opacity:0.85,depthWrite:false});
  const mesh=new T.InstancedMesh(geometry,material,count);mesh.frustumCulled=false;b.object.add(mesh);
  const data=new Float32Array(count*6),temp=new T.Object3D(),color=new T.Color();
  for(let i=0;i<count;i++){for(let j=0;j<6;j++)data[i*6+j]=random();mesh.setColorAt(i,color.set(o.style==='confetti'?['#22e3ff','#b6ff3c','#ff6b8f','#f4f7ff'][i%4]:o.color));}
  mesh.instanceColor.needsUpdate=true;
  const burst=['dust','impact','sparks'].includes(o.style);let elapsed=burst?10:0,running=true,originX=0,originY=0,originZ=0;
  function update(dt,t){
    if(!running)return;elapsed+=clamp(dt,0,0.1);
    for(let i=0;i<count;i++){
      const a=data[i*6]*TAU,r=data[i*6+1],phase=data[i*6+2],speed=data[i*6+3];
      let x,y,z,size,life;
      if(burst){life=elapsed/(o.style==='dust'?1.2:0.7);const reach=(o.style==='impact'?1.5:2.4)*elapsed*(0.3+r);x=Math.cos(a)*reach;y=Math.max(0.025,elapsed*(1+speed*3)-elapsed*elapsed*2);z=Math.sin(a)*reach;size=Math.max(0,1-life)*(o.style==='dust'?0.2:0.06);}
      else if(o.style==='motes'){life=1;x=(data[i*6+4]-0.5)*o.spread+Math.sin(t*0.2+a)*0.3;y=0.2+phase*3+Math.sin(t*0.3+a)*0.15;z=(data[i*6+5]-0.5)*o.spread;size=0.018+speed*0.025;}
      else {life=(t*0.18+phase)%1;x=(data[i*6+4]-0.5)*o.spread+Math.sin(t+a)*0.25;y=(1-life)*5;z=(data[i*6+5]-0.5)*o.spread;size=0.04+speed*0.04;}
      temp.position.set(x+originX,y+originY,z+originZ);temp.scale.set(size,size*(o.style==='sparks'?3:0.6),size);temp.rotation.set(t*(1+speed),a+t*(burst?1:0.6),phase*TAU);temp.updateMatrix();mesh.setMatrixAt(i,temp.matrix);
    }
    mesh.instanceMatrix.needsUpdate=true;
  }
  b.handlers.set('burst',v=>{originX=clamp(v?.x??0,-1000,1000);originY=clamp(v?.y??0,-100,1000);originZ=clamp(v?.z??0,-1000,1000);elapsed=0;running=true;});
  b.handlers.set('running',v=>{running=!!v;});update(0,0);b.updates.push(update);
  return b.finish({emitter:v3(T)},{radius:o.spread,height:6});
}

export function beams(T,o){
  const b=builder(T,'env-light-beams'),m=b.mat(o.color,{basic:true,side:T.DoubleSide,transparent:true,opacity:o.opacity,depthWrite:false});
  const top=v3(T,0,o.height,0),target=v3(T,o.targetX,0,o.targetZ),delta=target.clone().sub(top),g=b.group('beam');
  const geo=b.ownGeo(new T.CylinderGeometry(0.08,o.radius,delta.length(),24,1,true));
  const mesh=new T.Mesh(geo,m);mesh.position.copy(top).add(target).multiplyScalar(0.5);mesh.quaternion.setFromUnitVectors(v3(T,0,-1,0),delta.normalize());g.add(mesh);
  b.ring(b.mat(o.color,{basic:true,transparent:true,opacity:o.opacity*1.2,depthWrite:false}),o.radius,0.035,[o.targetX,0.025,o.targetZ]);
  b.handlers.set('intensity',v=>{m.opacity=clamp(v,0,0.25);});return b.finish({source:top,target},{radius:Math.hypot(o.targetX,o.targetZ)+o.radius,height:o.height});
}

export function fog(T,o){
  const b=builder(T,'env-ground-fog'),random=rng(o.seed);
  const texture=b.canvas(128,128,(ctx,w,h)=>{const grad=ctx.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2);grad.addColorStop(0,'rgba(255,255,255,0.5)');grad.addColorStop(0.45,'rgba(255,255,255,0.23)');grad.addColorStop(1,'rgba(255,255,255,0)');ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);});
  const m=new T.MeshBasicMaterial({map:texture.texture,color:o.color,transparent:true,opacity:o.density,depthWrite:false,side:T.DoubleSide});b.materials.add(m);
  const geometry=b.ownGeo(new T.PlaneGeometry(1,1)),mesh=new T.InstancedMesh(geometry,m,24);mesh.frustumCulled=false;b.object.add(mesh);
  const data=new Float32Array(24*4),temp=new T.Object3D();for(let i=0;i<data.length;i++)data[i]=random();
  function update(dt,t){for(let i=0;i<24;i++){temp.position.set((data[i*4]-0.5)*o.width+Math.sin(t*0.12+i)*0.6,0.06+data[i*4+1]*0.45,(data[i*4+2]-0.5)*o.width);temp.rotation.set(-Math.PI/2,0,data[i*4+3]*TAU);temp.scale.set(o.width*0.5,o.width*0.34,1);temp.updateMatrix();mesh.setMatrixAt(i,temp.matrix);}mesh.instanceMatrix.needsUpdate=true;}
  update(0,0);b.updates.push(update);b.handlers.set('density',v=>{m.opacity=clamp(v,0,0.6);});return b.finish({}, {radius:o.width,height:0.6});
}

export function flashes(T,o){
  const b=builder(T,'env-camera-flashes'),random=rng(o.seed),count=80,g=b.ownGeo(new T.OctahedronGeometry(0.08,0)),m=b.mat('#eaf4ff',{basic:true});
  const mesh=new T.InstancedMesh(g,m,count);mesh.frustumCulled=false;b.object.add(mesh);const data=new Float32Array(count*4),temp=new T.Object3D();
  for(let i=0;i<count;i++){const a=random()*TAU;data.set([Math.cos(a)*o.radius,2+random()*8,Math.sin(a)*o.radius,random()*16],i*4);}
  let intensity=o.intensity;function update(dt,t){for(let i=0;i<count;i++){const phase=(t+data[i*4+3])%7,size=phase<0.07?intensity*(1-phase/0.07):0;temp.position.set(data[i*4],data[i*4+1],data[i*4+2]);temp.scale.setScalar(size);temp.updateMatrix();mesh.setMatrixAt(i,temp.matrix);}mesh.instanceMatrix.needsUpdate=true;}
  update(0,0);b.updates.push(update);b.handlers.set('intensity',v=>{intensity=clamp(v,0,1);});return b.finish({}, {radius:o.radius,height:11});
}

export function weather(T,o){
  const b=builder(T,'env-weather'),random=rng(o.seed),count=Math.floor(o.count),snow=o.style==='snow';
  const g=b.ownGeo(snow?new T.PlaneGeometry(0.055,0.055):new T.PlaneGeometry(0.009,0.28));
  const m=b.mat(snow?'#e9f4ff':'#9fc3dd',{basic:true,side:T.DoubleSide,transparent:true,opacity:snow?0.8:0.45,depthWrite:false});const mesh=new T.InstancedMesh(g,m,count);mesh.frustumCulled=false;b.object.add(mesh);
  const data=new Float32Array(count*4),temp=new T.Object3D();for(let i=0;i<data.length;i++)data[i]=random();
  let running=true;function update(dt,t){if(!running)return;for(let i=0;i<count;i++){const speed=snow?0.05:0.65,y=(1-(data[i*4]+t*speed)%1)*12;temp.position.set((data[i*4+1]-0.5)*o.width+(snow?Math.sin(t*0.6+i)*0.4:0),y,(data[i*4+2]-0.5)*o.width);temp.rotation.set(0,data[i*4+3]*TAU,snow?data[i*4]*TAU:-0.13);temp.updateMatrix();mesh.setMatrixAt(i,temp.matrix);}mesh.instanceMatrix.needsUpdate=true;}
  update(0,0);b.updates.push(update);b.handlers.set('running',v=>{running=!!v;});return b.finish({}, {radius:o.width,height:12});
}
