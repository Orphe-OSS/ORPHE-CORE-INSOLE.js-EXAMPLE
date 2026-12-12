// Run with real THREE in a browser; structural doubles cannot validate these budgets.
import props from '../index.js';
import boxing from '../../venues/boxing-hall.js';
import training from '../../venues/training-room.js';
import street from '../../venues/street-course.js';
import { validate } from '../../core/validate.js';

function fingerprint(asset){
  let h=2166136261;
  const add=n=>{h=Math.imul(h^(Math.round(n*1e6)|0),16777619);};
  asset.object.updateMatrixWorld(true);
  asset.object.traverse(o=>{if(o.geometry){const p=o.geometry.attributes.position;for(let i=0;i<p.array.length;i++)add(p.array[i]);}for(const n of o.matrix.elements)add(n);if(o.isInstancedMesh)for(const n of o.instanceMatrix.array)add(n);});
  return h>>>0;
}
function measure(asset){
  const geometries=new Set(),materials=new Set(),textures=new Set();let triangles=0,drawCalls=0;
  asset.object.traverse(o=>{if(o.geometry)geometries.add(o.geometry);if(o.material){for(const m of Array.isArray(o.material)?o.material:[o.material]){materials.add(m);for(const v of Object.values(m))if(v?.isTexture)textures.add(v);}}if(o.isMesh){triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3*(o.isInstancedMesh?o.count:1);}if(o.isMesh||o.isLine||o.isPoints)drawCalls+=Array.isArray(o.material)?o.material.length:1;});
  return {geometries,materials,textures,triangles,drawCalls};
}
function verifyDispose(asset,resources){
  const all=[...resources.geometries,...resources.materials,...resources.textures],seen=new Set();for(const r of all)r.addEventListener('dispose',()=>seen.add(r));asset.dispose();asset.dispose();return seen.size===all.length;
}
function checkStates(asset,id){
  const issues=[];let time=0;
  const advance=seconds=>{for(let i=0;i<seconds*60;i++){time+=1/60;asset.update?.(1/60,time);}};
  const differs=(before)=>{asset.object.updateMatrixWorld(true);return before!==fingerprint(asset);};
  const cases={
    'prop-hurdle':['knocked',true], 'prop-high-jump':['knocked',true],
    'prop-finish-tape':['broken',true], 'prop-punching-bag':['hit',{power:1,dir:{x:.5,z:1}}],
    'prop-speed-ball':['hit',{power:1}], 'prop-camera-crane':['pan',.8],
    'prop-checkpoint-ring':['collected',true],
  };
  if(cases[id]){const before=fingerprint(asset);asset.setState(...cases[id]);advance(.4);if(!differs(before))issues.push('state did not move geometry');}
  if(id==='prop-punching-bag'){advance(10);const g=asset.object.getObjectByName('swing');if(Math.abs(g.rotation.x)+Math.abs(g.rotation.z)>.01)issues.push('bag did not settle');}
  if(id==='prop-finish-tape'){advance(2);asset.object.updateMatrixWorld(true);asset.object.traverse(o=>{if(!o.isMesh||!o.parent.name.startsWith('ribbon-'))return;const p=o.geometry.attributes.position;for(let i=0;i<p.count;i++){const v=new asset.object.position.constructor(p.getX(i),p.getY(i),p.getZ(i)).applyMatrix4(o.matrixWorld);if(v.y<-.001)issues.push('ribbon penetrates ground');}});}
  if(id==='prop-flag'||id==='prop-banner'||id==='prop-camera-drone'){const before=fingerprint(asset);advance(.35);if(!differs(before))issues.push('idle animation did not move geometry');}
  if(id==='prop-scoreboard'||id==='prop-led-screen'){const map=asset.anchors.screen.material.map,v=map.version;asset.setState('text','12 : 08');if(map.version===v)issues.push('text did not upload');asset.setState('timer',5);advance(1.1);if(map.version<v+2)issues.push('timer did not upload');}
  if(id==='prop-footprint-markers'){asset.setState('active','left');const halos=[];asset.object.traverse(o=>{if(o.name==='light-halo')halos.push(o);});if(halos.filter(o=>o.visible).length!==1)issues.push('left footprint not isolated');asset.setState('active',[false,true]);if(halos[0].visible||!halos[1].visible)issues.push('right footprint not isolated');}
  if(id==='prop-insole'){asset.setState('pressure',[0,.2,.4,.6,.8,1]);const intensities=new Set();asset.object.traverse(o=>{if(o.material?.emissive?.getHexString()==='22e3ff')intensities.add(o.material.emissiveIntensity);});if(intensities.size!==6)issues.push('pressure zones not independent');}
  if(id==='prop-countdown-lights')for(const n of [3,2,1,0])asset.setState('count',n);
  if(id==='prop-target-panels'){asset.setState('hit',1);advance(.1);}
  asset.object.traverse(o=>{if(o.geometry)for(const n of o.geometry.attributes.position.array)if(!Number.isFinite(n)){issues.push('non-finite vertex');break;}});
  return issues;
}
export function audit(T){
  const report=[],descriptors=[...props,boxing,training,street];
  for(const d of descriptors){
    const variants=[{}];const lo={},hi={};for(const s of d.options){if(s.type==='range'){lo[s.key]=s.min;hi[s.key]=s.max;}if(s.type==='boolean')lo[s.key]=false;}
    variants.push(lo,hi);
    if(d===street)for(const theme of ['city','park','seaside'])for(const time of ['day','sunset','night'])variants.push({theme,time,length:240});
    for(const options of variants){let a;try{
      const start=performance.now();a=d.create(T,options);const ms=performance.now()-start,measured=measure(a),issues=validate(d,a);
      if(measured.triangles!==a.stats.triangles||measured.drawCalls!==a.stats.drawCalls)issues.push('stats mismatch');
      if(measured.triangles>(d.kind==='venue'?150000:3000))issues.push('triangle budget');if(d.kind==='venue'&&measured.drawCalls>150)issues.push('draw-call budget');
      for(const texture of measured.textures)if(texture.image?.width>1024||texture.image?.height>1024)issues.push('texture budget');
      const second=d.create(T,options);if(fingerprint(a)!==fingerprint(second))issues.push('non-deterministic geometry');second.dispose();
      for(let i=0;i<20;i++)a.update?.(1/60,i/60);
      if(d.kind==='prop')issues.push(...checkStates(a,d.id));
      if(!verifyDispose(a,measured))issues.push('resource not disposed');
      report.push({id:d.id,options,ms:Math.round(ms*10)/10,triangles:measured.triangles,drawCalls:measured.drawCalls,issues});
    }catch(e){a?.dispose();report.push({id:d.id,options,issues:[e.message]});}}
  }
  return report;
}
