import venues from '../index.js';
import props from '../../props/index.js';
import env from '../../env/index.js';
const all=[...venues,...props,...env];
export function checks(T){
 const failures=[],records=[];
 const owned=new WeakMap();
 function create(d,o){const resources=new Map(),cache=new Map();const namespace=new Proxy(T,{get(target,key){const value=target[key];if(typeof value!=='function'||!/(Geometry|Material|Texture|InstancedMesh)$/.test(String(key)))return value;if(!cache.has(key))cache.set(key,new Proxy(value,{construct(type,args){const resource=Reflect.construct(type,args);resources.set(resource,0);resource.addEventListener('dispose',()=>resources.set(resource,resources.get(resource)+1));return resource;}}));return cache.get(key);}});const a=d.create(namespace,o);owned.set(a,resources);return a;}
 function assertCount(a){let triangles=0,drawCalls=0;a.object.traverse(n=>{if(n.isMesh)triangles+=(n.geometry.index?.count??n.geometry.attributes.position.count)/3*(n.isInstancedMesh?n.count:1);if(n.isMesh||n.isLine||n.isPoints)drawCalls+=Array.isArray(n.material)?n.material.length:1;});if(triangles!==a.stats.triangles||drawCalls!==a.stats.drawCalls)throw Error('reported counters differ from geometry');}
 function fingerprint(a){let h=2166136261;const add=v=>{const s=String(v);for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}};a.object.updateMatrixWorld(true);a.object.traverse(n=>{add(n.type);for(const x of n.matrix.elements){if(!Number.isFinite(x))throw Error('non-finite matrix');add(x.toFixed(6));}if(n.geometry){for(const [key,attr]of Object.entries(n.geometry.attributes)){add(key);for(const v of attr.array){if(!Number.isFinite(v))throw Error('non-finite '+key);add(v.toFixed(5));}}}if(n.instanceMatrix)for(const v of n.instanceMatrix.array){if(!Number.isFinite(v))throw Error('non-finite instance');add(v.toFixed(5));}if(n.instanceColor)for(const v of n.instanceColor.array)add(v.toFixed(5));const ms=n.material?Array.isArray(n.material)?n.material:[n.material]:[];for(const m of ms){add(m.type);if(m.color)add(m.color.getHex());if(m.map?.image?.toDataURL)add(m.map.image.toDataURL());}});return h>>>0;}
 function disposal(a){const tracked=new Map();a.object.traverse(n=>{const list=[n.geometry,n.isInstancedMesh?n:null];for(const m of n.material?Array.isArray(n.material)?n.material:[n.material]:[]){list.push(m);for(const v of Object.values(m))if(v?.isTexture)list.push(v);}for(const r of list)if(r&&!tracked.has(r)){tracked.set(r,0);r.addEventListener('dispose',()=>tracked.set(r,tracked.get(r)+1));}});a.dispose();a.dispose();for(const [r,n]of tracked)if(n!==1)throw Error(`dispose ${r.type||r.constructor.name} ${n} times`);for(const [r,n]of owned.get(a)||[])if(n!==1)throw Error(`owned ${r.type||r.constructor.name} disposed ${n} times`);if(a.object.children.length)throw Error('children left after dispose');}
 for(const d of all){try{
   if(!/^(venue|prop|env)-[a-z0-9-]+$/.test(d.id))throw Error('id');for(const k of ['name','summary'])if(!d[k]?.ja||!d[k]?.en)throw Error(k);
   const start=performance.now(),a=create(d,{seed:42}),ms=performance.now()-start,b=create(d,{seed:42});
   assertCount(a);if(fingerprint(a)!==fingerprint(b))throw Error('nondeterministic');
   if(a.stats.triangles>(d.kind==='prop'?3000:150000)||a.stats.drawCalls>150)throw Error('budget '+JSON.stringify(a.stats));
   if(ms>300)throw Error('create time '+ms);if(!(a.bounds.radius>0)||a.bounds.height<0)throw Error('bounds');
   if(d.kind==='venue')for(const k of ['spawn','cameraDefault','cameraPlayer'])if(!a.anchors[k])throw Error('anchor '+k);
   a.update?.(1/60,0.5);fingerprint(a);disposal(a);disposal(b);const record={id:d.id,...a.stats,ms:+ms.toFixed(2),maxTriangles:a.stats.triangles,maxDrawCalls:a.stats.drawCalls};records.push(record);
   const variants=[];for(const s of d.options){if(s.type==='select')for(const c of s.choices)variants.push({[s.key]:c});if(s.type==='boolean')variants.push({[s.key]:!s.default});}
   const max={};for(const s of d.options)if(s.type==='range')max[s.key]=s.max;
   if(d.id==='venue-athletics-stadium'){max.standSize='large';max.layout='straight100';}if(d.id==='venue-street-course'){max.theme='city';max.time='night';max.weather='rain';}variants.push(max);if(d.id==='venue-athletics-stadium')for(const layout of ['oval','curve'])variants.push({...max,layout});
   for(const o of variants){const a=create(d,o);record.maxTriangles=Math.max(record.maxTriangles,a.stats.triangles);record.maxDrawCalls=Math.max(record.maxDrawCalls,a.stats.drawCalls);if(a.stats.triangles>(d.kind==='prop'?3000:150000)||a.stats.drawCalls>150)throw Error('variant budget '+JSON.stringify(o)+' '+JSON.stringify(a.stats));fingerprint(a);disposal(a);}
 }catch(e){failures.push({id:d.id,error:e.message,stack:e.stack});}}
 const stateChecks=[];
 function state(id,run){try{const a=create(all.find(d=>d.id===id),{});run(a);fingerprint(a);disposal(a);stateChecks.push(id);}catch(e){failures.push({id,error:e.message});}}
 state('prop-hurdle',a=>{a.setState('knocked',true);for(let i=0;i<60;i++)a.update(1/60,i/60);if(a.object.getObjectByName('falling-frame').rotation.x<1.4)throw Error('hurdle does not fall');a.setState('knocked',false);for(let i=0;i<60;i++)a.update(1/60,i/60);if(a.object.getObjectByName('falling-frame').rotation.x>0.01)throw Error('hurdle does not reset');});
 state('prop-punching-bag',a=>{a.setState('hit',{dir:{x:1,z:0},power:1});a.update(1/60,1/60);if(Math.abs(a.object.getObjectByName('swing').rotation.z)<0.001)throw Error('bag does not respond');});
 state('prop-scoreboard',a=>{const canvas=a.anchors.screen.material.map.image,old=canvas.toDataURL();a.setState('text','TEST 42');if(old===canvas.toDataURL())throw Error('text does not redraw');a.setState('timer',65);a.update(1/60,2);});
 state('prop-insole',a=>{a.setState('pressure',[0,0.2,0.4,0.6,0.8,1]);const brightness=[];a.object.traverse(n=>{if(n.material?.emissive?.getHex()===0x22e3ff)brightness.push(n.material.emissiveIntensity);});if(brightness.length!==6||new Set(brightness).size!==6)throw Error('six independent pressure zones missing');});
 state('venue-gymnasium',a=>{a.setState('hoopsFolded',true);if(a.object.getObjectByName('folding-hoop').rotation.x===0)throw Error('hoop does not fold');});
 state('venue-future-arena',a=>{a.setState('footstep',{x:2,z:3});a.update(1/60,1);const ripple=a.object.getObjectByName('footstep-ripple');if(ripple.position.x!==2||ripple.position.z!==3||ripple.children[0].material.opacity<=0)throw Error('footstep has no ripple');});
 state('env-crowd',a=>{const shirt=a.object.getObjectByName('spectator-shirts'),old=shirt.instanceMatrix.array.slice();a.setState('wave',true);a.setState('excitement',1);a.update(0.1,1);if(old.every((v,i)=>v===shirt.instanceMatrix.array[i]))throw Error('crowd has no wave');});
 state('env-particles',a=>{a.setState('burst',{x:1,z:2});a.update(1/60,1);});
 return {count:all.length,failures,records,stateChecks};
}
