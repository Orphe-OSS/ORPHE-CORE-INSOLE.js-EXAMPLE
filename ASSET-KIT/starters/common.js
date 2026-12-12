import * as THREE from 'three';
import { createStage } from '../../assets/vs-kit/core/stage.js';
import { create } from '../../assets/vs-kit/index.js';
export { THREE };
export const lang = new URLSearchParams(location.search).get('lang') === 'en' ? 'en' : 'ja';
export const tr = (ja,en) => lang === 'ja' ? ja : en;
export const $ = id => document.getElementById(id);
export function boot({ game, venue, options = {}, title, help, input, frame, restart }) {
  document.documentElement.lang = lang;
  document.querySelector('header a').href='../../?lang='+lang;
  for (const node of document.querySelectorAll('[data-ja][data-en]')) node.textContent=node.dataset[lang];
  $('language').href=`?lang=${lang==='ja'?'en':'ja'}`;
  $('pad0').textContent=game.includes('JUMP')?tr('跳ぶ / Space','Jump / Space'):tr('左 / A','Left / A'); $('pad1').textContent=game.includes('JUMP')?tr('跳ぶ / Space','Jump / Space'):tr('右 / D','Right / D');
  $('title').textContent=tr(...title); $('help').textContent=tr(...help);
  const instances=[], object=new THREE.Group(), field=create(venue,THREE,options); object.add(field.object); instances.push(field);
  let stage, active=false, elapsed=0, lastUI=0, resultSent=false, inputs='keyboard';
  const combined={object, anchors:field.anchors,bounds:field.bounds, update(dt,t){
    for(const instance of instances) instance.update?.(dt,t);
    if(active) elapsed+=dt;
    frame?.(dt,elapsed,active);
  },dispose(){for(const instance of instances)instance.dispose();}};
  try { stage=createStage({container:$('stage'),onError:()=>{$('status').textContent=tr('3D表示を停止しました。再読み込みしてください。','3D stopped. Please reload.');}});stage.set(combined);stage.setLight('asset');stage.setPlaying(!matchMedia('(prefers-reduced-motion: reduce)').matches); }
  catch { $('status').textContent=tr('WebGLを利用できません。ブラウザのグラフィック設定を確認してください。','WebGL unavailable. Check your browser graphics settings.'); $('start').disabled=true; }
  function add(id,options={},position=[0,0,0]) {const a=create(id,THREE,options);a.object.position.fromArray(position);object.add(a.object);instances.push(a);return a;}
  function start(){if(!stage)return;active=true;elapsed=0;resultSent=false;$('result').hidden=true;lastUI=-1;$('start').textContent=tr('やり直す','Restart');restart?.();stage.setPlaying(true);try{window.OrpheSite?.feedback?.hide();}catch{}}
  function finish(metrics,outcome='finish'){if(!active||resultSent)return;active=false;resultSent=true;$('result').hidden=false;
    try{window.OrpheSite?.feedback?.show();window.OrpheSite&&OrpheSite.result({game,outcome,metrics,mode:inputs});}catch{/* Result reporting cannot interrupt play. */}}
  function press(side){if(!active)return;input?.(side,elapsed);}
  $('start').onclick=start;
  for(const side of [0,1])$('pad'+side).onclick=()=>press(side);
  const keydown=e=>{if(e.repeat||['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName))return;
    if(['Space','ArrowLeft','ArrowRight','KeyA','KeyD'].includes(e.code)){e.preventDefault();if(!active){start();return;}press(['ArrowRight','KeyD'].includes(e.code)?1:0);}};
  document.addEventListener('keydown',keydown);
  // This is a deliberately simple game pulse, not a biomechanical step detector.
  // SDK construction/events/begin are from motion-basics/; the URL is from GAME-SUPER-START/.
  const sdk=window.OrpheCoreInsoleJS, cores=[];
  for(let side=0;side<2;side++){
    const button=$('connect'+side);button.disabled=!navigator.bluetooth||!sdk;
    if(!sdk)continue;
    const core=new sdk.OrpheCoreInsole({profile:sdk.coreProfile(),id:side});cores.push(core);
    let baseline=1,lastPulse=-Infinity,ready=true,samples=0;
    core.on('converted_acc',a=>{
      if(![a.x,a.y,a.z].every(Number.isFinite))return;
      const magnitude=Math.hypot(a.x,a.y,a.z),now=performance.now();
      baseline+=.04*(magnitude-baseline);if(++samples<40)return;
      const pulse=Math.abs(magnitude-baseline);
      if(pulse<.22)ready=true;
      if(ready&&pulse>.65&&now-lastPulse>240){ready=false;lastPulse=now;inputs='core';press(side);}
    });
    button.onclick=async()=>{button.disabled=true;try{const connected=await core.begin('SENSOR_VALUES');if(connected===false)throw new Error('cancelled');button.textContent=tr(side?'右：接続済み':'左：接続済み',side?'Right connected':'Left connected');$('status').textContent=tr('接続しました。静止してから、足踏みで試してください。','Connected. Hold still briefly, then try stepping.');}
      catch{$('status').textContent=tr('接続を完了できませんでした。キーボードでも遊べます。','Connection not completed. The keyboard still works.');button.disabled=false;}};
  }
  if(!navigator.bluetooth)$('status').textContent=tr('キーボードで遊べます。センサー接続にはChrome / Edge（PC・Android）、iOSではBluefyを使用してください。','Keyboard play is ready. Sensors need Chrome / Edge (desktop or Android), or Bluefy on iOS.');
  else if(!sdk)$('status').textContent=tr('SDKを読み込めませんでした。キーボードで遊べます。','The SDK could not load. Keyboard play is ready.');
  let resumeMotion=stage?.playing;
  document.addEventListener('visibilitychange',()=>{if(document.hidden){resumeMotion=stage?.playing;stage?.setPlaying(false);}else stage?.setPlaying(resumeMotion);});
  window.addEventListener('pagehide',()=>{document.removeEventListener('keydown',keydown);stage?.dispose();},{once:true});
  return {stage,field,add,start,finish,press,get time(){return elapsed;},get active(){return active;},
    hud(value){if(elapsed-lastUI>.07||!active){$('readout').textContent=value;lastUI=elapsed;}},
    result(value){$('result-value').textContent=value;},
    camera(position,target){if(!stage)return;stage.camera.position.fromArray(position);stage.controls.target.fromArray(target);stage.controls.update();stage.preserveView();},
  };
}
