import { builder, define, option, seedOption, rng, clamp } from '../venues/_shared.js';

export const descriptor = define('env-crowd', 'env', '観客', 'Crowd',
  '座席の位置や指定範囲に、色と動きのある観客を配置します。', 'Instanced spectators for seat positions, seat rows or a rectangular area.',
  ['audience', 'instanced', 'animated'], [seedOption,
    option('count', '人数', 'Spectators', 'range', 1200, { min: 0, max: 5000, step: 100 }),
    option('theme', '服の色', 'Clothing palette', 'select', 'orphe', { choices: ['orphe', 'warm', 'neutral'] }),
    option('excitement', '盛り上がり', 'Excitement', 'range', 0.15, { min: 0, max: 1, step: 0.05 })
  ], (T, o) => {
    const b = builder(T, 'env-crowd'), random = rng(o.seed);
    // Input seats are copied so animation never writes into a venue's anchor arrays.
    let seats = o.seats || (o.rows ? o.rows.flatMap(row => Array.from({ length: row.count }, (_, i) => [row.x + (row.dx || 0)*i, row.y || 0, row.z + (row.dz || 0.58)*i])) : null);
    const count = Math.min(5000, Math.floor(o.count), seats ? seats.length : 5000);
    // Crossing, alpha-cut cloth silhouettes keep large crowds dense at two draws.
    const shirt=b.ownGeo(new T.BufferGeometry());
    shirt.setAttribute('position',new T.Float32BufferAttribute([-.31,-.27,0,.31,-.27,0,-.31,.27,0,-.31,.27,0,.31,-.27,0,.31,.27,0,0,-.27,-.15,0,-.27,.15,0,.27,-.15,0,.27,-.15,0,-.27,.15,0,.27,.15],3));
    shirt.setAttribute('uv',new T.Float32BufferAttribute([0,0,1,0,0,1,0,1,1,0,1,1,0,0,1,0,0,1,0,1,1,0,1,1],2));shirt.computeVertexNormals();
    const cloth=b.canvas(128,128,(c,w,h)=>{c.clearRect(0,0,w,h);c.fillStyle='#eee9de';c.beginPath();c.moveTo(42,8);c.lineTo(20,20);c.lineTo(1,65);c.lineTo(21,76);c.lineTo(33,54);c.lineTo(38,124);c.lineTo(90,124);c.lineTo(95,54);c.lineTo(107,76);c.lineTo(127,65);c.lineTo(108,20);c.lineTo(86,8);c.closePath();c.fill();const g=c.createLinearGradient(30,0,100,0);g.addColorStop(0,'rgba(25,40,60,.28)');g.addColorStop(.45,'rgba(25,40,60,0)');g.addColorStop(1,'rgba(25,40,60,.2)');c.fillStyle=g;c.fillRect(38,35,52,89);});
    const torso = new T.InstancedMesh(shirt,b.mat('#f2eade',{map:cloth.texture,alphaTest:.45,side:T.DoubleSide,roughness:.96}),count);
    const heads = new T.InstancedMesh(b.ownGeo(new T.OctahedronGeometry(0.14,0)), b.mat('#ffffff'), count);
    torso.name = 'spectator-shirts'; heads.name = 'spectator-heads';
    b.object.add(torso, heads);
    const palette = o.theme === 'warm' ? ['#f67b5a','#e9b668','#8b547d','#ddd8bf'] : o.theme === 'neutral' ? ['#8797ad','#d7e0eb','#4c5f7a','#758b87'] : ['#22b9d8','#a8d943','#f47c92','#e9effa','#526ed2'];
    const skin = ['#d5a17b','#986648','#e9c29b','#664631'];
    const positions = new Float32Array(count*3), phases = new Float32Array(count);
    const matrix = new T.Matrix4(), transform=new T.Object3D(), color = new T.Color();
    const area = o.area || { width: 45, depth: 18 };
    for (let i = 0; i < count; i++) {
      const p = seats ? seats[i] : [(random()-0.5)*area.width, 0, (random()-0.5)*area.depth];
      positions.set(Array.isArray(p) ? p : [p.x,p.y,p.z], i*3); phases[i] = random()*Math.PI*2;
      torso.setColorAt(i, color.set(palette[Math.floor(random()*palette.length)]));
      heads.setColorAt(i, color.set(skin[Math.floor(random()*skin.length)]));
    }
    let excitement = o.excitement, wave = false, last = -1;
    function update(dt, t = 0) {
      if (Math.abs(t-last) < 0.06) return;
      last = t;
      for (let i = 0; i < count; i++) {
        const x=positions[i*3], y=positions[i*3+1], z=positions[i*3+2];
        const lift = excitement * 0.12 * (1+Math.sin(t*5+phases[i])) + (wave ? 0.55*Math.max(0, Math.sin(t*2-x*0.2-z*0.08))**4 : 0);
        transform.position.set(x,y+.3+lift,z);transform.rotation.set(0,Math.atan2(-x,-z),excitement*.05*Math.sin(t*3+phases[i]));transform.updateMatrix();torso.setMatrixAt(i,transform.matrix);
        matrix.makeTranslation(x,y+0.69+lift,z); heads.setMatrixAt(i,matrix);
      }
      torso.instanceMatrix.needsUpdate = true; heads.instanceMatrix.needsUpdate = true;
    }
    // A wave extends beyond the initial bounding sphere, so do not cull individual batches.
    torso.frustumCulled = heads.frustumCulled = false;
    if(count){torso.instanceColor.needsUpdate = heads.instanceColor.needsUpdate = true;}
    update(0,0); b.updates.push(update);
    b.handlers.set('excitement', value => { excitement = clamp(value,0,1); last=-1; });
    b.handlers.set('wave', value => { wave = !!value; last=-1; });
    let radius = 1, height = 1.7;
    for (let i=0;i<count;i++) { radius=Math.max(radius,Math.hypot(positions[i*3],positions[i*3+2])+0.5); height=Math.max(height,positions[i*3+1]+1.7); }
    return b.finish({}, { radius, height });
  });
export default descriptor;
