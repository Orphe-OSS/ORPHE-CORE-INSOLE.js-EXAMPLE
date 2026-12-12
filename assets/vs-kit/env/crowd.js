import { builder, define, option, seedOption, rng, clamp } from '../venues/_shared.js';

export const descriptor = define('env-crowd', 'env', '観客', 'Crowd',
  '頭・髪・服・応援する腕を持つ観客を、座席や指定範囲に配置します。', 'Seated and standing spectators with natural hair, varied shirts and raised cheering arms.',
  ['audience', 'instanced', 'animated'], [seedOption,
    option('count', '人数', 'Spectators', 'range', 1200, { min: 0, max: 5000, step: 100 }),
    option('theme', '服の色', 'Clothing palette', 'select', 'orphe', { choices: ['orphe', 'warm', 'neutral'] }),
    option('excitement', '盛り上がり', 'Excitement', 'range', .15, { min: 0, max: 1, step: .05 }),
    option('pose', '姿勢', 'Pose', 'select', 'mixed', { choices: ['mixed', 'seated', 'standing'] }),
    option('detail', '描画の細かさ', 'Detail', 'select', 'auto', {choices:['auto','distant']}),
    option('flags', '小さな応援旗', 'Occasional flags', 'boolean', true),
  ], (T, o) => {
    const b = builder(T, 'env-crowd'), random = rng(o.seed);
    const seats = o.seats || (o.rows ? o.rows.flatMap(row => Array.from({length:row.count}, (_,i) => [row.x+(row.dx||0)*i,row.y||0,row.z+(row.dz??.58)*i])) : null);
    const count = Math.max(0, Math.min(5000, Math.floor(o.count), seats ? seats.length : 5000));
    const distant=o.detail==='distant'||count>1200;
    const area = o.area || {width:45,depth:18};
    const palette = o.theme === 'warm' ? ['#e28765','#d6ad62','#97667d','#cbbfa5'] : o.theme === 'neutral' ? ['#8797ad','#c6ced8','#51657e','#738e87'] : ['#2ab8ce','#a2ca55','#d77988','#cfd7dd','#627cbe','#d6ac6c'];
    const skins=['#edc6a6','#d7a27e','#bc805b','#935d40','#633e2c','#49342a'];
    const hairs=['#211e22','#3a2826','#65432f','#956c40','#c4b4a3','#50515a'];
    const cloth=b.mat('#e5e8e9',{roughness:.95,side:T.DoubleSide}), skin=b.mat('#e8dfd5',{roughness:.88,side:T.DoubleSide});
    const cube=b.geom('crowd-box',()=>new T.BoxGeometry(1,1,1));
    // A six-sided, three-ring head has a flat crown, never a pointed hat silhouette.
    const head=b.geom('crowd-head',()=>distant?new T.BoxGeometry(2,2,2):new T.SphereGeometry(1,6,3));
    const hair=b.geom('crowd-hair',()=>distant?new T.PlaneGeometry(2,1):new T.SphereGeometry(1,6,2,0,Math.PI*2,0,Math.PI*.53));
    const arm=b.geom('crowd-arm',()=>distant?new T.PlaneGeometry(2,1):new T.CylinderGeometry(1,1,1,4,1,true));
    function batch(name,g,m,n){const mesh=new T.InstancedMesh(g,m,n);mesh.name=name;mesh.frustumCulled=false;b.object.add(mesh);return mesh;}
    const bodyGeo=distant?b.geom('crowd-body-plane',()=>new T.PlaneGeometry(1,1)):cube;
    const bodies=batch('spectator-shirts',bodyGeo,cloth,count), heads=batch('spectator-heads',head,skin,count), caps=batch('spectator-hair',hair,cloth,count);
    const sleeves=batch('spectator-sleeves',arm,cloth,count*2), arms=batch('spectator-arms',arm,skin,count*2), legs=batch('spectator-trousers',bodyGeo,cloth,count*2);
    const flagIds=[], flagMask=new Uint8Array(count), lifts=new Float32Array(count); const positions=new Float32Array(count*3), yaw=new Float32Array(count), sizes=new Float32Array(count), phases=new Float32Array(count), sitting=new Uint8Array(count);
    const temp=new T.Object3D(), color=new T.Color(), up=new T.Vector3(0,1,0), delta=new T.Vector3();
    function put(mesh,i,x,y,z,sx,sy,sz,angle=0,tilt=0){temp.position.set(x,y,z);temp.rotation.set(0,angle,tilt);temp.scale.set(sx,sy,sz);temp.updateMatrix();mesh.setMatrixAt(i,temp.matrix);}
    function tint(mesh,i,value){mesh.setColorAt(i,color.set(value));}
    function point(i,x,y,z){const a=yaw[i],s=sizes[i],j=i*3;temp.position.set(positions[j]+s*(x*Math.cos(a)+z*Math.sin(a)),positions[j+1]+y*s,positions[j+2]+s*(z*Math.cos(a)-x*Math.sin(a)));}
    function piece(mesh,index,i,x,y,z,sx,sy,sz){point(i,x,y,z);put(mesh,index,temp.position.x,temp.position.y,temp.position.z,sx*sizes[i],sy*sizes[i],sz*sizes[i],yaw[i]);}
    for(let i=0;i<count;i++){
      const p=seats?seats[i]:[(random()-.5)*area.width,0,(random()-.5)*area.depth];
      positions.set(Array.isArray(p)?p:[p.x,p.y,p.z],i*3); yaw[i]=Number.isFinite(o.yaw)?o.yaw:Math.atan2(-positions[i*3],-positions[i*3+2]);
      sizes[i]=.88+random()*.22; phases[i]=random()*Math.PI*2;
      sitting[i]=o.pose==='seated'||(o.pose==='mixed'&&!!seats&&random()<.84)?1:0;
      const shirt=palette[Math.floor(random()*palette.length)],tone=skins[Math.floor(random()*skins.length)],hip=sitting[i]?.08:.79;
      tint(bodies,i,shirt);tint(heads,i,tone);tint(caps,i,hairs[Math.floor(random()*hairs.length)]);
      piece(bodies,i,i,0,hip+.26,0,.40,.49,.24);piece(heads,i,i,0,hip+.67,.01,.135,.17,.125);piece(caps,i,i,0,hip+.72,-.008,.137,.13,.127);
      for(let side=0;side<2;side++){
        const index=i*2+side,x=side?-.12:.12;tint(sleeves,index,shirt);tint(arms,index,tone);tint(legs,index,i%3===0?'#536176':'#28384c');
        piece(legs,index,i,x,sitting[i]?hip-.19:.40,sitting[i]?.19:0,.145,sitting[i]?.48:.76,sitting[i]?.32:.16);
      }
      if(o.flags&&random()<.045){flagIds.push(i);flagMask[i]=1;}
    }
    const flags=batch('spectator-small-flags',b.geom('crowd-flag',()=>new T.PlaneGeometry(.27,.18)),b.mat('#b6db83',{side:T.DoubleSide}),flagIds.length);
    const poles=batch('spectator-flag-sticks',cube,b.mat('#b8a78c'),flagIds.length);
    const moving=[bodies,heads,caps,sleeves,arms,flags,poles];
    let excitement=o.excitement,wave=false,last=-1;
    function limb(mesh,index,i,ax,ay,az,bx,by,bz,radius){
      const a=yaw[i],s=sizes[i],dx=bx-ax,dy=by-ay,dz=bz-az;
      point(i,(ax+bx)/2,(ay+by)/2,(az+bz)/2);
      delta.set(dx*Math.cos(a)+dz*Math.sin(a),dy,dz*Math.cos(a)-dx*Math.sin(a));
      const length=delta.length();temp.quaternion.setFromUnitVectors(up,delta.normalize());temp.scale.set(radius*s,length*s,radius*s);temp.updateMatrix();mesh.setMatrixAt(index,temp.matrix);
    }
    function update(dt,t=0){
      if(Math.abs(t-last)<.08)return;last=t;
      for(let i=0;i<count;i++){
        const base=sitting[i]?.08:.79;
        const cheer=clamp(excitement*(.65+.35*Math.sin(t*3+phases[i]))+(wave?Math.max(0,Math.sin(t*2-positions[i*3]*.2))**4:0),0,1);
        lifts[i]=cheer*.035;const hip=base+lifts[i];
        piece(bodies,i,i,0,hip+.26,0,.40,.49,.24);piece(heads,i,i,0,hip+.67,.01,.135,.17,.125);piece(caps,i,i,0,hip+(distant?.80:.72),distant?.137:-.008,.137,.13,.127);
        for(let side=0;side<2;side++){
          const sign=side?-1:1,index=i*2+side,x=sign*.21,y=hip+.43;
          const angle=.18+Math.max(cheer,side===0?flagMask[i]:0)*2.55,ex=x+sign*Math.sin(angle)*.25,ey=y-Math.cos(angle)*.25;
          const hx=ex+sign*Math.sin(angle*.62)*.21,hy=ey-Math.cos(angle+.45)*.24;
          limb(sleeves,index,i,x,y,0,ex,ey,.03,.073);limb(arms,index,i,ex,ey,.03,hx,hy,.13,.052);
        }
      }
      for(let j=0;j<flagIds.length;j++){const i=flagIds[j],h=(sitting[i]?.08:.79)+lifts[i];piece(flags,j,i,.655,h+1.27,.13,.9,1,1);piece(poles,j,i,.52,h+1.12,.13,.018,.48,.018);}
      for(const mesh of moving)mesh.instanceMatrix.needsUpdate=true;
    }
    for(const mesh of [bodies,heads,caps,sleeves,arms,legs])if(count){mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor.needsUpdate=true;}
    update(0,0);b.updates.push(update);b.handlers.set('excitement',v=>{excitement=clamp(v,0,1);last=-1;});b.handlers.set('wave',v=>{wave=!!v;last=-1;});
    let radius=1,height=1.8;for(let i=0;i<count;i++){radius=Math.max(radius,Math.hypot(positions[i*3],positions[i*3+2])+.6);height=Math.max(height,positions[i*3+1]+2.5);}
    return b.finish({}, {radius,height});
  });
export default descriptor;
