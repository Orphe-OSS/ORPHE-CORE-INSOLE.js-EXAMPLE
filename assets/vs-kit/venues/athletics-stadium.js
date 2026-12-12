import { builder, define, option, seedOption, lightOption, bannerOption, rig, v3, camera, stand, arch, TAU } from './_shared.js';
import crowd from '../env/crowd.js';
import sky from '../env/sky.js';

const laneWidth=1.22, innerRadius=36.5, halfStraight=42.195;
export const descriptor=define('venue-athletics-stadium','venue','陸上スタジアム','Athletics stadium',
  '8レーンのトラックと観客席を備え、短距離走や跳躍のゲームに使えます。','An eight-lane stadium for sprinting, relay and jumping games; illustrative, not a certified competition plan.',
  ['outdoor','track','night'],[
    option('layout','トラックの形','Track layout','select','oval',{choices:['straight100','curve','oval']}),
    option('time','時間帯','Time of day','select','night',{choices:['day','sunset','night']}),
    option('standSize','観客席の大きさ','Stand size','select','medium',{choices:['small','medium','large']}),
    option('trackColor','トラックの色','Track colour','select','red',{choices:['red','blue','mint']}),
    option('crowdDensity','観客の多さ','Crowd density','range',0.55,{min:0,max:1,step:0.05}),
    option('soccerLines','芝生のサッカー線','Soccer pitch lines','boolean',true),bannerOption,lightOption,seedOption
  ],(T,o)=>{
    const b=builder(T,'venue-athletics-stadium');
    const palette={red:['#a84240','#af4b47'],blue:['#286d9b','#307ca5'],mint:['#31877e','#3b9487']}[o.trackColor];
    const grass=b.mat('#315e4c'), grass2=b.mat('#376754'), asphalt=b.mat('#162634'), white=b.mat('#f2ead9'), concrete=b.mat('#334357'), steel=b.mat('#61758e');
    const cyan=b.mat('#22e3ff',{basic:true}), lime=b.mat('#b6ff3c',{basic:true});
    const oval=o.layout==='oval',curve=o.layout==='curve',h=oval?halfStraight:0;
    const extent=oval?103:curve?69:76;
    b.box(asphalt,152,0.5,extent*2,0,-0.4,0);
    if(!oval){b.box(grass,60,0.04,110,-35,-0.09,0);for(let z=-48;z<49;z+=12)b.box(grass2,55,0.012,6,-35,-0.062,z);}
    function loop(radius) {
      const points=[];
      if(curve) { for(let i=0;i<=96;i++) { const a=-Math.PI/2+i/96*Math.PI; points.push([Math.cos(a)*radius,Math.sin(a)*radius]); } }
      else { points.push([radius,-h],[radius,h]); for(let i=1;i<=64;i++) { const a=i/64*Math.PI; points.push([Math.cos(a)*radius,h+Math.sin(a)*radius]); } points.push([-radius,-h]); for(let i=1;i<=64;i++) { const a=Math.PI+i/64*Math.PI; points.push([Math.cos(a)*radius,-h+Math.sin(a)*radius]); } }
      return points;
    }
    function ribbon(a,c,m) {
      const pos=[]; for(let i=1;i<a.length;i++) { const p=a[i-1],q=a[i],r=c[i-1],s=c[i]; pos.push(p[0],0,p[1],q[0],0,q[1],r[0],0,r[1],q[0],0,q[1],s[0],0,s[1],r[0],0,r[1]); }
      const g=b.ownGeo(new T.BufferGeometry());g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.computeVertexNormals();
      b.add(g,m);
    }
    if(oval){
      const edge=loop(innerRadius-0.12),pos=[];
      for(let i=1;i<edge.length;i++)pos.push(0,-0.06,0,edge[i][0],-0.06,edge[i][1],edge[i-1][0],-0.06,edge[i-1][1]);
      const g=b.ownGeo(new T.BufferGeometry());g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.computeVertexNormals();b.add(g,grass);
      for(let z=-66;z<=66;z+=12){const far=Math.max(0,Math.abs(z)+3-halfStraight),w=2*Math.sqrt((innerRadius-0.5)**2-far*far);b.box(grass2,w,0.012,6,0,-0.032,z);}
    }
    const lanes=[];
    for(let lane=0;lane<8;lane++) {
      const mat=b.mat(palette[lane%2],{side:T.DoubleSide});
      if(oval||curve) { ribbon(loop(innerRadius+lane*laneWidth),loop(innerRadius+(lane+1)*laneWidth),mat); lanes.push(loop(innerRadius+(lane+0.5)*laneWidth).map(p=>v3(T,p[0],0,p[1]))); }
      else { const x=(lane-3.5)*laneWidth; b.box(mat,laneWidth,0.04,120,x,-0.02,0);lanes.push([v3(T,x,0,-50),v3(T,x,0,50)]); }
    }
    for(let lane=0;lane<=8;lane++) {
      if(oval||curve) b.path(white,loop(innerRadius+lane*laneWidth),0.05,0.035);
      else b.stripe(white,[(lane-4)*laneWidth,-60],[(lane-4)*laneWidth,60]);
    }
    const trackX=oval?innerRadius+laneWidth*4:0, startZ=oval?-37:curve?-innerRadius-4.88:-50,finishZ=oval?37:curve?innerRadius+4.88:50;
    if(!curve) {
      b.stripe(white,[trackX-4.88,startZ],[trackX+4.88,startZ],0.12);b.stripe(white,[trackX-4.88,finishZ],[trackX+4.88,finishZ],0.12);
      for(let i=0;i<8;i++) { const x=trackX+(i-3.5)*laneWidth; b.text(String(i+1),0.72,1.15,[x,0.023,startZ-1.6],[-Math.PI/2,0,Math.PI],{bg:palette[i%2],rule:false}); }
      for(const z of [startZ+20,startZ+40,startZ+60]) for(let i=0;i<8;i++) b.stripe(lime,[trackX+(i-3.7)*laneWidth,z],[trackX+(i-3.3)*laneWidth,z],0.09,0.02);
      arch(b,trackX,finishZ+3,11,5.5,o.banner);arch(b,trackX,startZ-5,11,4.6,o.banner,'#b6ff3c');
    } else {
      b.stripe(white,[0,-innerRadius],[0,-innerRadius-8*laneWidth],0.12); b.stripe(white,[0,innerRadius],[0,innerRadius+8*laneWidth],0.12);
      for(let i=0;i<8;i++) b.text(String(i+1),0.6,0.9,[1.5,0.024,-innerRadius-(i+0.5)*laneWidth],[-Math.PI/2,0,Math.PI/2],{bg:palette[i%2],rule:false});
      arch(b,0,finishZ+4,11,5,o.banner);
    }
    const fieldX=oval?0:-30;
    if(o.soccerLines) {
      b.rect(white,42,68,fieldX,0,0.08); b.stripe(white,[fieldX-21,0],[fieldX+21,0],0.08);
      const circle=Array.from({length:65},(_,i)=>[fieldX+8*Math.cos(i/64*TAU),8*Math.sin(i/64*TAU)]); b.path(white,circle,0.08);
      for(const s of [-1,1]) { b.rect(white,24,12,fieldX,s*28,0.08); b.rect(white,11,4,fieldX,s*32,0.08); }
    }
    const jumpX=oval?28:-10;
    b.box(b.mat(palette[0]),1.65,0.02,45,jumpX,0.01,-6);b.stripe(white,[jumpX-0.7,-28],[jumpX-0.7,16]);b.stripe(white,[jumpX+0.7,-28],[jumpX+0.7,16]);
    b.box(concrete,3.7,0.12,9.5,jumpX,-0.01,23);b.box(b.mat('#d2b993'),3.3,0.1,9.1,jumpX,0.02,23);
    for(let z=19;z<27;z+=0.5) b.box(b.mat('#b49c7f'),3.15,0.009,0.014,jumpX,0.075,z);
    b.box(white,1.5,0.035,0.22,jumpX,0.025,16);
    const rows={small:5,medium:9,large:14}[o.standSize], seatPositions=[];
    const sides=oval?[-55,55]:curve?[-57,57]:[-65,15];
    for(let j=0;j<2;j++) {
      const x=sides[j],direction=j===0?-1:1, cols=oval?128:curve?76:146;
      seatPositions.push(...stand(b,{x,rows,columns:cols,direction}));
      const roofY=rows*0.52+4.5;
      b.box(b.mat('#192a40'),rows*0.9+6,0.2,cols*0.58+4,x+direction*rows*0.45,roofY,0,[0,0,direction*0.09]);
      b.box(cyan,0.15,0.1,cols*0.58+4,x-direction*3,roofY+direction*0.2,0);
      for(let z=-cols*0.29+4;z<cols*0.29;z+=12) {
        b.rod(steel,[x+direction*rows*0.9,0,z],[x+direction*rows*0.9,roofY,z],0.15);
        b.rod(steel,[x+direction*rows*0.9,roofY,z],[x-direction*3,roofY-0.3,z],0.1);
        b.rod(steel,[x+direction*rows*0.9,roofY-2.4,z],[x-direction*2,roofY-0.2,z],0.07);
      }
      for(let z=-48;z<=48;z+=16) { b.box(b.mat('#0a1223'),0.2,1.2,14,x-direction*1.5,0.6,z); b.text(o.banner,12,0.75,[x-direction*1.61,0.7,z],[0,-direction*Math.PI/2,0]); }
    }
    if(oval){
      const seat=b.mat('#305d79');
      for(const side of [-1,1])for(let row=0;row<4;row++)for(let i=0;i<70;i++){
        const a=(i+0.5)/70*Math.PI,r=51+row*1.05,x=Math.cos(a)*r,z=side*(halfStraight+Math.sin(a)*r),y=0.5+row*0.52;
        b.box(concrete,2.45,y,1.1,x,y/2,z,[0,-side*(a+Math.PI/2),0]);
        if(i%18<16){b.box(seat,0.55,0.08,0.5,x,y+0.18,z,[0,-side*(a+Math.PI/2),0]);seatPositions.push([x,y+0.25,z]);}
      }
    }
    if(o.crowdDensity>0) {
      const seats=seatPositions.filter((_,i)=>((i*73)%101)/101<o.crowdDensity);
      const count=Math.min(2500,seats.length),chosen=Array.from({length:count},(_,i)=>seats[Math.floor(i*seats.length/count)]);
      b.child(crowd.create(T,{seats:chosen,count,seed:o.seed}));
    }
    for(const x of (oval?[-54,54]:[-60,16])) for(const z of [-58,58]) {
      b.cyl(steel,0.28,25,x,12.5,z);
      b.box(concrete,5.6,2.7,0.7,x,25,z);
      for(let i=0;i<6;i++) for(let j=0;j<2;j++) b.box(b.mat('#f5f8ff',{basic:true}),0.65,0.72,0.8,x+(i-2.5)*0.82,24.5+j*1.05,z);
      b.rod(steel,[x-1.5,0,z],[x,23,z],0.09);b.rod(steel,[x+1.5,0,z],[x,23,z],0.09);
    }
    const screenZ=oval?92:curve?58:68;
    for(const x of [-7,7]) b.box(steel,0.65,14,0.65,x,7,screenZ);
    b.box(concrete,21,8.7,1.2,0,15,screenZ);b.box(cyan,21.1,0.14,1.25,0,19.4,screenZ);
    const board=b.text(o.banner,19.5,6,[0,15,screenZ-0.62],[0,Math.PI,0]);b.handlers.set('text',v=>board.set(v));
    // A dark opening, rim and steps read as a tunnel without an expensive interior.
    b.box(b.mat('#060c18'),7,4,1,0,2,-screenZ);for(const x of [-3.8,3.8])b.box(concrete,0.5,4.5,2,x,2.25,-screenZ);b.box(concrete,8.1,0.5,2,0,4.5,-screenZ);
    for(let i=0;i<6;i++)b.box(b.mat('#9cabb9'),5,0.1,0.25,trackX+8,0.05,finishZ-7+i*0.7);
    b.box(asphalt,4,0.1,8,trackX+8,-0.01,finishZ-5);b.rect(white,4,8,trackX+8,finishZ-5);
    b.child(sky.create(T,{style:o.time==='day'?'day':o.time==='sunset'?'golden-hour':'night',radius:400,seed:o.seed}));
    if(o.lights)rig(b,o.time,'stadium');
    const spawn=curve?v3(T,2,0,startZ):v3(T,trackX+0.61,0,startZ-2);
    const anchors={lanes,startLine:v3(T,trackX,0,startZ),finishLine:v3(T,trackX,0,finishZ),jumpPit:v3(T,jumpX,0,23),scoreboard:v3(T,0,15,screenZ),podium:v3(T,fieldX,0,39),spawn,sun:v3(T,-20,38,-24).normalize(),
      cameraDefault:camera(T,[oval?128:105,93,-(oval?148:115)],[oval?0:-12,1,5]),
      cameraFinish:camera(T,[trackX+14,5.5,finishZ+12],[trackX,1,finishZ-8]),cameraSide:camera(T,[trackX+23,4,0],[trackX,1,5]),
      cameraPlayer:camera(T,[spawn.x,1.7,spawn.z],curve?[18,1.7,startZ+5]:[spawn.x,1.7,finishZ])};
    return b.finish(anchors,{radius:oval?137:112,height:28});
  });
export default descriptor;
