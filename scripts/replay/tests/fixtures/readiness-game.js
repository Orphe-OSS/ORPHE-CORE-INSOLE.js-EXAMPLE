// Real SDK callbacks make this a loading-order regression fixture, not a callback mock.
window.readinessState = {samples:0, energy:0, pitch:0, playing:false};
const {OrpheCoreInsole,coreProfile}=OrpheCoreInsoleJS;
const readinessBle=new OrpheCoreInsole({id:0,profile:coreProfile({namePrefix:'CR-'})});
readinessBle.on('converted_acc',a=>{if(readinessState.playing){readinessState.samples++;readinessState.energy+=Math.abs(a.x)+Math.abs(a.y)+Math.abs(a.z);}});
readinessBle.on('euler',e=>{readinessState.pitch=e.pitch;});
document.querySelector('#connect').addEventListener('click',async()=>{
  await readinessBle.begin('SENSOR_VALUES');
  document.querySelector('#start').disabled=false;
});
document.querySelector('#start').addEventListener('click',()=>{readinessState.playing=true;document.querySelector('#state').textContent='Playing / 再生中';});
