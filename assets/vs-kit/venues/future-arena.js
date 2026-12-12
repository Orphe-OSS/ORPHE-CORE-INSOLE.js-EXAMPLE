import { builder,define,option,seedOption,lightOption,bannerOption,rig,v3,camera,rng,clamp,TAU } from './_shared.js';
import sky from '../env/sky.js';

export const descriptor=define('venue-future-arena','venue','未来のアリーナ','Future arena',
  '光る床やリングが動きに応え、足踏みや対戦のゲームを演出します。','A floating sports stage with reactive floor grids, holographic rings and an abstract light audience.',
  ['future','emissive','interactive'],[
    option('layout','ステージの形','Stage layout','select','ring',{choices:['ring','lane','court']}),
    option('palette','光の色','Light palette','select','orphe',{choices:['orphe','sunset','ultraviolet','monochrome']}),
    option('backdrop','背景','Backdrop','select','stars',{choices:['stars','skyline']}),bannerOption,lightOption,seedOption
  ],(T,o)=>{
    const b=builder(T,'venue-future-arena'),random=rng(o.seed),colors={orphe:['#22e3ff','#b6ff3c'],sunset:['#ff825b','#ffd878'],ultraviolet:['#a78bff','#ff76ce'],monochrome:['#e7f1ff','#859fbd']}[o.palette];
    const metal=b.mat('#101c30',{metalness:0.5,roughness:0.43}),edge=b.mat('#28364d'),glow=b.mat(colors[0],{basic:true}),accent=b.mat(colors[1],{basic:true});
    const ring=o.layout==='ring', lane=o.layout==='lane',width=lane?10:24,depth=lane?65:24;
    if(ring){b.cyl(metal,15,1.2,0,-0.6,0,[0,0,0],undefined,80);b.cyl(edge,15.3,0.2,0,-0.65,0,[0,0,0],undefined,80);b.ring(glow,15.25,0.06,[0,-0.52,0]);b.ring(accent,13.8,0.035,[0,0.018,0]);}
    else {b.box(metal,width+4,1.2,depth+4,0,-0.6,0);b.rect(glow,width+4.03,depth+4.03,0,0,0.1,-0.4);b.rect(accent,width+1,depth+1,0,0,0.04);}
    const grid=b.mat(colors[0],{basic:true,transparent:true,opacity:0.22});
    for(let i=-32;i<=32;i+=2){
      if(ring&&Math.abs(i)<14){const d=Math.sqrt(14*14-i*i);b.stripe(grid,[i,-d],[i,d],0.028);b.stripe(grid,[-d,i],[d,i],0.028);}
      else if(!ring){if(Math.abs(i)<=width/2)b.stripe(grid,[i,-depth/2],[i,depth/2],0.028);if(Math.abs(i)<=depth/2)b.stripe(grid,[-width/2,i],[width/2,i],0.028);}
    }
    b.ring(accent,1.2,0.035,[0,0.025,0]);b.ring(glow,1.5,0.02,[0,0.025,0]);
    const pylons=ring?8:6;
    for(let i=0;i<pylons;i++){
      const a=(i+0.5)/pylons*TAU,x=ring?Math.cos(a)*20:(i%2?1:-1)*(width/2+5),z=ring?Math.sin(a)*20:(Math.floor(i/2)-1)*depth/2;
      b.cyl(edge,1.15,0.6,x,0.3,z,[],undefined,6);b.box(metal,0.8,8,0.8,x,4,z,[0,0,0.06]);b.box(glow,0.15,6.5,0.85,x,4.2,z,[0,0,0.06]);b.ring(accent,1,0.05,[x,7,z]);
      b.rod(edge,[x,0.3,z],[x*0.9,6,z],0.16);
    }
    const halo=b.group('holographic-halo',[0,8,0]);
    b.ring(glow,ring?11:7,0.07,[0,0,0],[Math.PI/2,0,0],halo,80);b.ring(accent,ring?12:8,0.035,[0,0.5,0],[Math.PI/2+0.1,0,0],halo,80);
    for(let i=0;i<12;i++){const a=i/12*TAU;b.box(glow,0.35,0.16,1.3,Math.cos(a)*12.4,0,Math.sin(a)*12.4,[0,-a,0],halo);}
    const screenZ=lane?depth/2+6:22;
    const board=b.text(o.banner,13,3.5,[0,6.5,screenZ],[0,Math.PI,0],{accent:colors[1]});
    b.box(edge,14,4.5,0.35,0,6.5,screenZ+0.2);b.rect(glow,8,6,0,0,0.04);
    for(const s of [-1,1]){const g=b.group('floating-screen',[s*(width/2+7),5,5]);g.rotation.y=-s*0.65;b.box(edge,6,2.8,0.2,0,0,0,[],g);b.text(o.banner,5.6,2.3,[0,0,-0.12],[0,Math.PI,0],{accent:colors[0]},g);}
    for(let tier=0;tier<4;tier++)for(let i=0;i<120;i++){
      const a=i/120*TAU,r=27+tier*2.5,x=Math.cos(a)*(lane?width/2+13+tier*2.5:r),z=Math.sin(a)*(lane?depth/2+11+tier*2.5:r);
      b.box(edge,0.6,0.2,0.65,x,tier*0.7,z,[0,-a,0]);b.box(i%5?glow:accent,0.13,0.35+random()*0.35,0.13,x,tier*0.7+0.6,z);
    }
    if(o.backdrop==='skyline')for(let i=0;i<64;i++){const a=i/64*TAU,r=75+random()*35,h=8+random()*34,x=Math.cos(a)*r,z=Math.sin(a)*r;b.box(metal,3+random()*4,h,4,x,h/2-4,z);b.box(glow,0.07,h*0.8,4.03,x,h/2-4,z);}
    b.child(sky.create(T,{style:o.backdrop==='stars'?'night':'city-glow',radius:260,seed:o.seed}));
    const pulse=b.group('footstep-ripple');const ripple=b.mat(colors[1],{basic:true,transparent:true,opacity:0,depthWrite:false});b.ring(ripple,1,0.045,[0,0.04,0],[Math.PI/2,0,0],pulse,48);
    let energy=0,age=10;
    b.handlers.set('pulse',v=>{energy=clamp(v,0,1);});
    b.handlers.set('footstep',v=>{if(!v)return;pulse.position.set(clamp(v.x,-width/2,width/2),0,clamp(v.z,-depth/2,depth/2));age=0;energy=1;});
    b.handlers.set('text',v=>board.set(v));
    b.updates.push((dt,t)=>{dt=clamp(dt,0,0.1);energy=Math.max(0,energy-dt*1.2);grid.opacity=0.22+energy*0.58;halo.rotation.y=t*0.035;age+=dt;const s=0.15+age*3;pulse.scale.set(s,1,s);ripple.opacity=Math.max(0,0.8-age);});
    if(o.lights)rig(b,'night','future');
    const spawnZ=lane?-depth/2+4:-8;
    return b.finish({centre:v3(T),spawn:v3(T,0,0,spawnZ),startLine:v3(T,0,0,spawnZ),finishLine:v3(T,0,0,lane?depth/2-3:8),scoreboard:v3(T,0,6.5,screenZ),sun:v3(T,-20,38,-24).normalize(),courtCorners:[v3(T,-width/2,0,-depth/2),v3(T,width/2,0,-depth/2),v3(T,width/2,0,depth/2),v3(T,-width/2,0,depth/2)],cameraDefault:camera(T,[lane?43:38,30,lane?-57:-43],[0,1,0]),cameraPlayer:camera(T,[0,1.7,spawnZ],[0,3,screenZ]),cameraSide:camera(T,[width/2+9,5,0],[0,1,0])},{radius:lane?58:38,height:11});
  });
export default descriptor;
