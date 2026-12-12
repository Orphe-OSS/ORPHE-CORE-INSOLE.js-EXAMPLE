import { builder, rng } from '../venues/_shared.js';
export { v3, clamp, TAU } from '../venues/_shared.js';

// Texture and geometry ownership remains with the kit builder, including live canvases.
export function workshop(T, name, seed = 1) {
  const b = builder(T, name), random = rng(seed), cache = new Map();
  b.material = (color, extra = {}) => {
    const m = new T.MeshStandardMaterial({ color, roughness: .65, metalness: .02, ...extra });
    b.materials.add(m); return m;
  };
  b.surface = (kind, color) => {
    const key = kind + color;
    if (cache.has(key)) return cache.get(key);
    const map = b.canvas(256, 256, (c, w, h) => {
      c.fillStyle = color; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 2300; i++) {
        c.fillStyle = i % 2 ? 'rgba(240,246,255,.07)' : 'rgba(7,15,28,.12)';
        const x = random() * w, y = random() * h;
        c.fillRect(x, y, kind === 'wood' ? 12 + random() * 60 : kind === 'metal' ? 16 : 1.3, kind === 'wood' ? .7 : 1);
      }
      if (kind === 'fabric') { c.fillStyle = 'rgba(12,25,40,.12)'; for (let i = 0; i < 256; i += 4) { c.fillRect(i, 0, 1, h); c.fillRect(0, i, w, 1); } }
      if (kind === 'wood') { c.fillStyle = 'rgba(17,27,35,.2)'; c.fillRect(0, 0, 256, 2); }
    }).texture;
    const m = b.material('#ffffff', { map, roughness: kind === 'metal' ? .31 : kind === 'rubber' ? .86 : kind === 'wood' ? .48 : .8, metalness: kind === 'metal' ? .58 : .02 });
    cache.set(key, m); return m;
  };
  b.round = (m, w, h, d, p = [0,h/2,0], radius = Math.min(w,h,d)*.15, r = [0,0,0], parent) => {
    const key = `bevel/${w}/${h}/${d}/${radius}`;
    const g = b.geom(key, () => {
      const s = new T.Shape(), x = w/2-radius, y = h/2-radius;
      s.moveTo(-x,-y);s.lineTo(x,-y);s.lineTo(x,y);s.lineTo(-x,y);s.closePath();
      const geo = new T.ExtrudeGeometry(s,{depth:Math.max(.0001,d-radius*2),bevelEnabled:true,bevelThickness:radius,bevelSize:radius,bevelSegments:1,steps:1,curveSegments:1});
      geo.translate(0,0,-(d-radius*2)/2); return geo;
    });
    return b.add(g,m,p,[1,1,1],r,parent);
  };
  b.tube = (m, points, radius=.01, parent, segments=32, radial=5) => {
    const curve = new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
    return b.add(b.ownGeo(new T.TubeGeometry(curve,segments,radius,radial,false)),m,[0,0,0],[1,1,1],[0,0,0],parent);
  };
  b.lathe = (m, profile, p=[0,0,0], parent, segments=24) => b.add(b.ownGeo(new T.LatheGeometry(profile.map(v=>new T.Vector2(...v)),segments)),m,p,[1,1,1],[0,0,0],parent);
  b.shadow = (w,d,x=0,z=0,y=.001) => {
    const map=b.canvas(64,64,(c)=>{const g=c.createRadialGradient(32,32,3,32,32,32);g.addColorStop(0,'rgba(4,9,17,.38)');g.addColorStop(.5,'rgba(4,9,17,.2)');g.addColorStop(1,'rgba(4,9,17,0)');c.fillStyle=g;c.fillRect(0,0,64,64);}).texture;
    const m=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});b.materials.add(m);
    const mesh=b.add(b.geom('shadow-plane',()=>new T.PlaneGeometry(1,1)),m,[x,y,z],[w,d,1],[-Math.PI/2,0,0],b.object);mesh.name='contact-shadow';mesh.castShadow=false;mesh.receiveShadow=false;mesh.renderOrder=1;
  };
  b.net = (w,h,p=[0,h/2,0],rotation=[0,0,0],cell=.12,color='#b8cdd0',parent) => {
    const map=b.canvas(64,64,c=>{c.clearRect(0,0,64,64);c.fillStyle=color;c.fillRect(0,0,8,64);c.fillRect(0,0,64,8);c.fillRect(0,0,10,10);}).texture;
    map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(w/cell,h/cell);
    const m=b.material('#dbe7e5',{map,alphaTest:.015,transparent:true,depthWrite:false,side:T.DoubleSide,roughness:.96});
    return b.add(b.geom('net-plane',()=>new T.PlaneGeometry(1,1)),m,p,[w,h,1],rotation,parent||b.object);
  };
  b.sign = (value,w,h,p,r=[0,0,0],{bg='#112137',ink='#edf4e6',accent='#22e3ff',led=false,plain=false}={},parent) => {
    const cw=1024,ch=256;
    const draw=(c,text)=>{c.clearRect(0,0,cw,ch);const g=c.createLinearGradient(0,0,cw,ch);g.addColorStop(0,bg);g.addColorStop(1,'#101b2b');c.fillStyle=g;c.fillRect(0,0,cw,ch);if(!plain){c.strokeStyle=accent;c.lineWidth=5;c.strokeRect(15,15,cw-30,ch-30);c.fillStyle=accent;c.fillRect(30,ch-32,cw-60,4);}c.font='700 150px "Arial Narrow", sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillStyle=ink;c.fillText(String(text).slice(0,64),cw/2,ch/2,cw*.88);if(led){c.fillStyle='rgba(1,7,15,.4)';for(let y=0;y<ch;y+=5)c.fillRect(0,y,cw,1.5);for(let x=0;x<cw;x+=5)c.fillRect(x,0,1.5,ch);}};
    const c=b.canvas(cw,ch,c=>draw(c,value));
    const m=led?new T.MeshBasicMaterial({map:c.texture,side:T.DoubleSide,toneMapped:false}):b.material('#ffffff',{map:c.texture,side:T.DoubleSide,roughness:.8});
    b.materials.add(m);const mesh=b.add(b.geom('sign-plane',()=>new T.PlaneGeometry(1,1)),m,p,[w,h,1],r,parent||b.object);
    return {mesh,set(v){draw(c.ctx,v);c.texture.needsUpdate=true;}};
  };
  b.halo = (color,w,h,p,r=[0,0,0],parent) => {
    const map=b.canvas(64,64,c=>{const g=c.createRadialGradient(32,32,0,32,32,32);g.addColorStop(0,'rgba(255,255,255,.65)');g.addColorStop(.3,'rgba(255,255,255,.16)');g.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=g;c.fillRect(0,0,64,64);}).texture;
    const m=new T.MeshBasicMaterial({map,color,transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,toneMapped:false});b.materials.add(m);
    const mesh=b.add(b.geom('halo-plane',()=>new T.PlaneGeometry(1,1)),m,p,[w,h,1],r,parent||b.object);mesh.name='light-halo';mesh.castShadow=false;return mesh;
  };
  b.pole = (x,z,h,m,r=.035,parent) => {b.cyl(m,r,h,x,h/2,z,[],parent);b.round(b.mat('#1a2a3c'),.34,.06,.38,[x,.03,z],.012,[],parent);};
  return b;
}

// A small, reusable profiled loft gives shoes and soles an asymmetric silhouette.
export function loft(b,material,sections,side=1,parent,segments=12){
  const p=[],uv=[],idx=[];
  for(let j=0;j<sections.length;j++){const [z,cx,cy,rx,ry]=sections[j];for(let i=0;i<=segments;i++){const a=i/segments*Math.PI*2;p.push((cx+Math.cos(a)*rx)*side,cy+Math.sin(a)*ry,z);uv.push(i/segments,j/(sections.length-1));}}
  for(let j=0;j<sections.length-1;j++)for(let i=0;i<segments;i++){const a=j*(segments+1)+i,c=a+segments+1;if(side>0)idx.push(a,a+1,c,c,a+1,c+1);else idx.push(a,c,a+1,c,c+1,a+1);}
  const g=b.ownGeo(new b.T.BufferGeometry());g.setAttribute('position',new b.T.Float32BufferAttribute(p,3));g.setAttribute('uv',new b.T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return b.add(g,material,[0,0,0],[1,1,1],[0,0,0],parent);
}

// A moving parent can still batch its static children. This keeps a laced shoe or
// crane from paying a draw call for each stitch, bolt or brace.
export function compact(b,asset){
  const T=b.T,protectedObjects=new Set(Object.values(asset.anchors).filter(v=>v?.isObject3D)),groups=[];
  asset.object.traverse(o=>{if(o.isGroup)groups.push(o);});
  const p=new T.Vector3(),n=new T.Vector3(),nm=new T.Matrix3();
  for(const group of groups){
    const byMaterial=new Map();
    for(const mesh of group.children){if(!mesh.isMesh||mesh.isInstancedMesh||mesh.isSkinnedMesh||mesh.name||protectedObjects.has(mesh)||Array.isArray(mesh.material)||mesh.geometry.attributes.color)continue;if(!byMaterial.has(mesh.material))byMaterial.set(mesh.material,[]);byMaterial.get(mesh.material).push(mesh);}
    for(const [material,meshes]of byMaterial){
      if(meshes.length<2)continue;
      const count=meshes.reduce((s,m)=>s+(m.geometry.index?.count??m.geometry.attributes.position.count),0),positions=new Float32Array(count*3),normals=new Float32Array(count*3),uvs=new Float32Array(count*2);let offset=0;
      for(const mesh of meshes){mesh.updateMatrix();nm.getNormalMatrix(mesh.matrix);const g=mesh.geometry,pa=g.attributes.position,na=g.attributes.normal,ua=g.attributes.uv,idx=g.index,ct=idx?.count??pa.count;
        for(let i=0;i<ct;i++){const k=idx?idx.getX(i):i;p.set(pa.getX(k),pa.getY(k),pa.getZ(k)).applyMatrix4(mesh.matrix);positions.set([p.x,p.y,p.z],offset*3);if(na){n.set(na.getX(k),na.getY(k),na.getZ(k)).applyMatrix3(nm).normalize();normals.set([n.x,n.y,n.z],offset*3);}if(ua){uvs[offset*2]=ua.getX(k);uvs[offset*2+1]=ua.getY(k);}offset++;}
        group.remove(mesh);
      }
      const g=b.ownGeo(new T.BufferGeometry());g.setAttribute('position',new T.BufferAttribute(positions,3));g.setAttribute('normal',new T.BufferAttribute(normals,3));g.setAttribute('uv',new T.BufferAttribute(uvs,2));const mesh=new T.Mesh(g,material);mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);
    }
  }
  asset.stats.triangles=0;asset.stats.drawCalls=0;
  asset.object.traverse(o=>{if(o.isMesh)asset.stats.triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3*(o.isInstancedMesh?o.count:1);if(o.isMesh||o.isPoints||o.isLine)asset.stats.drawCalls+=Array.isArray(o.material)?o.material.length:1;});
  return asset;
}
