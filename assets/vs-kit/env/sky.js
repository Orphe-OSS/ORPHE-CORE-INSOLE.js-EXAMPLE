import { glows } from './_art.js';
import { builder, define, option, seedOption, rng, TAU } from '../venues/_shared.js';

export const descriptor = define('env-sky', 'env', '空', 'Sky dome',
  '昼から夜まで、会場を包む空を選べます。', 'Six procedural skies, with seeded stars and an optional aurora.',
  ['sky','day','night'], [seedOption,
    option('style','空の色','Sky style','select','night',{ choices:['day','golden-hour','dusk','night','aurora','city-glow'] }),
    option('radius','半径','Radius','range',300,{ min:30,max:1000,step:10 })
  ], (T,o) => {
    const b=builder(T,'env-sky'), random=rng(o.seed);
    const colors={day:['#245b99','#ccdeda'], 'golden-hour':['#202d54','#efa274'], dusk:['#10182f','#916f98'],night:['#030918','#314762'],aurora:['#030b1e','#285567'],'city-glow':['#10152e','#6f637e']};
    const [top,bottom]=colors[o.style], g=b.ownGeo(new T.SphereGeometry(o.radius,32,20));
    const colorsA=new Float32Array(g.attributes.position.count*3), c=new T.Color(), ct=new T.Color(top), cb=new T.Color(bottom);
    for(let i=0;i<g.attributes.position.count;i++) { const y=g.attributes.position.getY(i)/o.radius; const k=Math.max(0,Math.min(1,Math.pow(Math.max(0,y),.42)*1.18)); c.copy(cb).lerp(ct,k); if(y<0)c.lerp(ct,Math.min(1,-y*6)); c.toArray(colorsA,i*3); }
    g.setAttribute('color',new T.Float32BufferAttribute(colorsA,3));
    const dome=new T.Mesh(g,b.mat('#ffffff',{basic:true,vertexColors:true,side:T.BackSide,depthWrite:false,fog:false})); dome.renderOrder=-100; b.object.add(dome);
    if (['day','golden-hour'].includes(o.style)) { const warm=o.style==='golden-hour', p=[-o.radius*(warm?.74:.39),o.radius*(warm?.26:.74),-o.radius*(warm?.52:.47)];b.sphere(b.mat(warm?'#ffd1a0':'#fff0cd',{basic:true,fog:false}),o.radius*(warm?.022:.012),...p);glows(b,[p],o.radius*.19,warm?'#ffbb87':'#ffe9bd',.5); }
    if (!['day','golden-hour'].includes(o.style)) {
      const positions=[];
      for(let i=0;i<640;i++) { const az=random()*TAU,y=0.08+random()*0.92,r=Math.sqrt(1-y*y)*o.radius*0.9; positions.push(Math.cos(az)*r,y*o.radius*0.9,Math.sin(az)*r); }
      const stars=b.ownGeo(new T.BufferGeometry()); stars.setAttribute('position',new T.Float32BufferAttribute(positions,3));
      const material=new T.PointsMaterial({color:'#c8e4ff',size:0.5,sizeAttenuation:true,depthWrite:false,fog:false}); b.materials.add(material);
      b.object.add(new T.Points(stars,material));
    }
    if(o.style==='aurora') {
      const positions=[], colors=[], uv=[], col=new T.Color();
      for(let k=0;k<3;k++) for(let i=0;i<64;i++) {
        const a=i/64*TAU,z1=Math.sin(a)*o.radius*0.62,x1=Math.cos(a)*o.radius*0.62;
        const a2=(i+1)/64*TAU,z2=Math.sin(a2)*o.radius*0.62,x2=Math.cos(a2)*o.radius*0.62;
        const h=o.radius*(0.35+0.08*Math.sin(a*3+k)),h2=o.radius*(0.35+0.08*Math.sin(a2*3+k));
        positions.push(x1,h,z1,x2,h2,z2,x1,h+o.radius*0.1,z1,x2,h2,z2,x2,h2+o.radius*0.1,z2,x1,h+o.radius*0.1,z1);
        uv.push(i/64,0,(i+1)/64,0,i/64,1,(i+1)/64,0,(i+1)/64,1,i/64,1);
        col.set(k%2?'#6f5ade':'#43cda7'); for(let v=0;v<6;v++) col.toArray(colors,colors.length);
      }
      const ribbon=b.ownGeo(new T.BufferGeometry()); ribbon.setAttribute('position',new T.Float32BufferAttribute(positions,3)); ribbon.setAttribute('color',new T.Float32BufferAttribute(colors,3));
      ribbon.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
      const fade=b.canvas(256,128,(ctx,w,h)=>{const g=ctx.createLinearGradient(0,0,0,h);g.addColorStop(0,'rgba(255,255,255,0)');g.addColorStop(.24,'rgba(255,255,255,.85)');g.addColorStop(.55,'rgba(255,255,255,.35)');g.addColorStop(1,'rgba(255,255,255,0)');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);});
      b.object.add(new T.Mesh(ribbon,b.mat('#ffffff',{basic:true,map:fade.texture,vertexColors:true,side:T.DoubleSide,transparent:true,opacity:.23,depthWrite:false})));
    }
    return b.finish({}, {radius:o.radius,height:o.radius});
  });
export default descriptor;
