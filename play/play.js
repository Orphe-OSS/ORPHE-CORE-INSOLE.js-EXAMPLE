import { esc, pick, initialLanguage, language, bindFeedback, readJSON, isPublic, verification, levels, wearLabel, spaceLabel, imageMarkup, siteCall, track, inputCheck } from './shared.js';

const $ = selector => document.querySelector(selector);
const KEY = 'orphe.site.play.v1';
const kiosk = new URLSearchParams(location.search).get('kiosk') === '1';
const root = new URL('../', location.href);
let lang = initialLanguage();
let data, catalog = [], course, storageOK = true;
let saved = {visited:{}, hiddenResults:{}};
let activeIndex = -1, hubFrame, gameFrame, hubPending = false, lastActivity = Date.now();
let autoReturn = false;
let returnFocus;
const tr = (ja,en) => lang === 'ja' ? ja : en;
try {
  const raw = JSON.parse(localStorage.getItem(KEY) || '{}');
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    if (raw.visited && typeof raw.visited === 'object') saved.visited=raw.visited;
    if (raw.hiddenResults && typeof raw.hiddenResults === 'object') saved.hiddenResults=raw.hiddenResults;
  }
} catch { storageOK=false; }
function save() { try { localStorage.setItem(KEY,JSON.stringify(saved)); storageOK=true; } catch { storageOK=false; } }
const entryFor = id => catalog.find(e=>e.id===id);
const metadata = id => data.entries[id];
const title = id => pick(metadata(id).title,lang) || entryFor(id).title;
function records(id) {
  for (const key of metadata(id).resultKeys || [id]) {
    const rows=siteCall(site => typeof site.history==='function'?site.history(key):[]) || [];
    if (Array.isArray(rows) && rows.length) return rows.filter(r=>r && typeof r==='object');
  }
  return [];
}
function signature(row) {
  // Only numeric metrics and short public labels are retained when hiding old results.
  const metrics=Object.entries(row.metrics||{}).filter(([,v])=>typeof v==='number'&&Number.isFinite(v)).sort(([a],[b])=>a.localeCompare(b));
  const time=[row.at,row.ts,row.timestamp,row.createdAt].find(v=>typeof v==='number'||(typeof v==='string'&&/^\d{4}-\d\d-\d\dT/.test(v))) || '';
  return JSON.stringify([row.outcome||'',String(row.mode||'').slice(0,32),metrics,time]);
}
function progress(id) {
  const masks=[...(Array.isArray(saved.hiddenResults[course.id]?.[id])?saved.hiddenResults[course.id][id]:[])];
  const rows=records(id).slice().reverse().filter(r=>{const i=masks.indexOf(signature(r));if(i<0)return true;masks.splice(i,1);return false;}).reverse();
  const played=rows.length>0;
  const opened=!!saved.visited[course.id]?.[id];
  const scores=new Map();
  rows.filter(r=>['finish','win','lose'].includes(r.outcome)).forEach(r=>{
    const score=r.metrics?.score;
    if(typeof score==='number'&&Number.isFinite(score)) {
      const mode=String(r.mode||'').slice(0,32);
      scores.set(mode,Math.max(scores.get(mode)??-Infinity,score));
    }
  });
  let label=played?tr('プレイ記録あり','Played'):opened?tr('開きました','Opened'):tr('まだ開いていません','Not visited');
  if(scores.size) label += ' · '+tr('ベスト ','Best ')+[...scores].map(([mode,score])=>`${mode ? mode+' ' : ''}${Number(score.toFixed(2))}`).join(' / ');
  return {played,opened,label,className:played?'played':opened?'opened':''};
}
function visited(id) {
  if (!saved.visited[course.id] || typeof saved.visited[course.id]!=='object') saved.visited[course.id]={};
  saved.visited[course.id][id]=true; save();
}
function stopURL(index) {
  const stop=course.stops[index], e=entryFor(stop.id);
  const url=new URL(e.links?.demo||e.path,root);
  for(const [k,v] of Object.entries(stop.params||{})) url.searchParams.set(k,v);
  url.searchParams.set('course',course.id);url.searchParams.set('i',index);url.searchParams.set('lang',lang);
  if(kiosk) url.searchParams.set('kiosk','1');
  return url;
}
function updateURL(push = false) {
  const url=new URL(location.href);url.searchParams.set('course',course.id);url.searchParams.set('lang',lang);
  if (url.href !== location.href) history[push?'pushState':'replaceState'](null,'',url);
}
function select(id, push = false) {
  const next=data.courses.find(c=>c.id===id)||data.courses[0];
  if(course && course.id!==next.id) {
    closeStage();
    if(course.device!==next.device){hubFrame?.remove();hubFrame=null;}
  }
  course=next;updateURL(push);render();
  if(push)track('play-course-select',{course:course.id,device:course.device});
}
function courseDevices(stop) {
  if(course.device==='none') return tr('センサー不要','No sensor');
  const kind=course.device.startsWith('insole')?'insole':'core';
  const req=metadata(stop.id).requirements[kind];
  const max=course.device.endsWith('-1')?1:req.max;
  if(req.min==null)return tr(`CORE 最大 ${max} 個・最少未確認`,`Up to ${max} COREs; minimum unverified`);
  return `${kind==='insole'?'ORPHE INSOLE':'ORPHE CORE'} ${req.min===max?max:req.min+'–'+max}${tr(kind==='insole'?' 枚':' 個','')}`;
}
function firstStep(stop) {
  return course.device==='none'?pick(metadata(stop.id).controls,lang):pick(metadata(stop.id).first,lang);
}
function totalMinutes(c) { return c.stops.reduce((sum,stop)=>sum+stop.minutes,0); }
function stopCard(stop,index) {
  const e=entryFor(stop.id),m=metadata(stop.id),p=progress(stop.id);
  return `<li class="stop" id="stop-${index}">
    <div class="thumb">${imageMarkup(e,m,'../',index<2)}<span class="stop-number">${String(index+1).padStart(2,'0')}</span></div>
    <div class="stop-body"><div class="stop-head"><h3>${esc(title(stop.id))}</h3><span class="duration">~${stop.minutes} ${tr('分','min')}</span></div>
      <p class="stop-desc">${esc(pick(m.summary,lang))}</p>
      <dl class="stop-facts"><div><dt>${tr('使うもの','Device')}</dt><dd>${esc(courseDevices(stop))}</dd></div><div><dt>${tr('装着','Wear')}</dt><dd>${esc(wearLabel(stop.wear,lang))}</dd></div><div><dt>${tr('動く場所','Movement')}</dt><dd>${esc(spaceLabel(stop.space,lang))}</dd></div><div><dt>${tr('人数・難しさ','Players / level')}</dt><dd>${stop.players==='unknown'?tr('人数未確認','Players unverified'):esc(stop.players)+tr(' 人','')} · ${esc(levels[lang][e.difficulty])}</dd></div></dl>
      <p class="controls"><strong>${tr('開いたら：','First: ')}</strong>${esc(firstStep(stop))}</p>
      ${course.device==='none'?`<p class="validation">${esc(inputCheck(m,lang))}</p>`:''}
      <p class="validation">${esc(m.verificationNote?pick(m.verificationNote,lang):verification(e,lang))}${m.hub&&course.device.startsWith('core')?tr(' · 接続共有に対応',' · Connection sharing supported'):''}</p>
      ${m.requirementNote?`<p class="caution">${esc(pick(m.requirementNote,lang))}</p>`:''}
      ${m.note?`<p class="caution">${esc(pick(m.note,lang))}</p>`:''}
      <div class="stop-bottom"><span data-progress="${esc(stop.id)}" class="stop-status ${p.className}">${esc(p.label)}</span><a class="play-link" data-stop="${index}" href="${esc(stopURL(index))}">${tr('遊ぶ','Play')} <span aria-hidden="true">↗</span><span class="sr-only"> ${esc(title(stop.id))}</span></a></div>
    </div></li>`;
}
function renderProgress() {
  if(!course)return;
  const states=course.stops.map(s=>progress(s.id));
  const done=states.filter(p=>p.played||p.opened).length;
  $('#progressCount').textContent=`${done} / ${states.length}`;
  $('#courseProgress').value=done;
  $('#courseProgress').setAttribute('aria-valuetext',tr(`${states.length} 個中 ${done} 個を開きました`,`${done} of ${states.length} visited`));
  $('#stamps').innerHTML=states.map((p,i)=>`<a class="stamp ${p.className}" href="#stop-${i}" aria-label="${esc(`${i+1}. ${title(course.stops[i].id)}: ${p.label}`)}">${p.played?'✓':String(i+1).padStart(2,'0')}</a>`).join('');
  document.querySelectorAll('[data-progress]').forEach(el=>{const p=progress(el.dataset.progress);el.className='stop-status '+p.className;el.textContent=p.label;});
  $('#storageNote').textContent=storageOK?tr('○ 未訪問 / 青 開いた / ✓ 結果あり。記録はこのブラウザだけに残ります。','○ New / blue Opened / ✓ Result. Progress stays in this browser.'):tr('保存が使えないため、この画面を開いている間だけ記録します。','Storage is unavailable. Progress lasts only while this page stays open.');
}
function render() {
  language(lang);
  document.title=tr('あそぶ | ORPHE Play','Play | ORPHE');
  $('#stage').setAttribute('aria-label',tr('ゲーム画面','Game player'));
  $('#playTitle').textContent=tr('持っているもので、遊ぼう。','Play with what you have.');
  $('#courseChoices').innerHTML=data.devices.map(d=>`<button type="button" class="course-choice" data-device="${d.id}" aria-pressed="${d.id===course.device}"><strong>${esc(pick(d.label,lang))}</strong><small>${esc(pick(d.hint,lang))}</small></button>`).join('');
  const first=course.stops[0];
  $('#quickStart').innerHTML=`<div class="quick-copy"><span class="eyebrow">${course.kind==='catalogue'?'PICK & PLAY':'START HERE'}</span><h2>${esc(title(first.id))}</h2><p>${esc(courseDevices(first))} · ${esc(wearLabel(first.wear,lang))}</p><p class="quick-instruction">${esc(firstStep(first))}</p>${course.device==='none'?`<p class="quick-instruction">${tr('キー / タップでおためし。センサーがあれば、からだの動きで遊べます。','Try keys / touch now. With sensors, your body controls the game.')}</p>`:''}</div><a class="primary" data-stop="0" href="${esc(stopURL(0))}">${tr('このゲームを開く','Open this game')} →</a>`;
  const available=data.courses.filter(c=>c.device===course.device);
  $('#coursePicker').innerHTML=`<h2>${tr('遊ぶ順番を選びます','Choose your route')}</h2><div class="route-choices">${available.map(c=>`<button type="button" data-course="${c.id}" aria-pressed="${c.id===course.id}"><strong>${esc(pick(c.label,lang))}</strong><span>${c.stops.length}${tr(' 本',' games')}${c.kind==='course'?` · ${totalMinutes(c)} ${tr('分の試遊枠','min trial budget')}`:` · ${tr('時間指定なし','Untimed list')}`}</span></button>`).join('')}</div>`;
  $('#courseContent').innerHTML=`<div class="course-layout"><aside class="course-summary"><p class="eyebrow">${course.kind==='catalogue'?'ALL GAMES':'YOUR ROUTE'}</p><h3>${esc(pick(course.label,lang))}</h3><p>${esc(pick(course.description,lang))}</p>
    <p class="note">${tr('時間は試遊枠の提案です。準備・交代は別に取ります。必要な面積と実際の所要時間は未確認です。','Times are suggested trial slots, excluding setup and changeovers. Required floor area and actual duration are unverified.')}</p>
    <p class="note">${tr('ゲームはこの画面内で開きます。終わったら上の「つぎへ」を押します。単独で開くこともできます。','Games open here. When finished, use Next above the game. You can also open a standalone page.')}</p>
    ${course.device.startsWith('core')&&course.stops.some(s=>metadata(s.id).hub)?`<label class="share-connection"><input type="checkbox" id="shareConnection" ${kiosk?'checked':''}> ${tr('接続を共有する（対応ゲーム）','Share connections (supported games)')}</label><p class="note">${tr('オンにすると、最初に接続ハブが開きます。01・02 の必要な方を接続し、上の「ゲームを開く」を押します。','When enabled, connect the needed 01 / 02 slots in the hub first, then press Open game above it.')}</p>`:''}
    <details class="progress-block"><summary>${tr('このブラウザのスタンプ','Stamps in this browser')} <strong id="progressCount"></strong></summary><progress id="courseProgress" max="${course.stops.length}" value="0" aria-label="${tr('コースの進み具合','Course progress')}"></progress><div id="stamps" class="stamps"></div><p id="storageNote" class="note"></p><p class="note">${tr('「開いた」は完了を意味しません。結果は対応ゲームだけに表示します。','Opened does not mean completed. Results appear only for supported games.')}</p><button class="reset" id="resetProgress" type="button">${tr('このコースのスタンプをリセット','Reset this course’s stamps')}</button></details>
  </aside><ol class="stops">${course.stops.map(stopCard).join('')}</ol></div>`;
  $('#courseContent').setAttribute('aria-busy','false');
  const unsupported=!navigator.bluetooth || !window.isSecureContext;
  $('#bluetoothNotice').hidden=!unsupported || course.device==='none';
  $('#bluetoothNotice').innerHTML=tr('このブラウザではセンサーを接続できません。PC・Android は Chrome / Edge、iOS は Bluefy で開いてください。','This browser cannot connect sensors. Use Chrome / Edge on desktop or Android, or Bluefy on iOS.')+`<button type="button" data-course="none">${tr('キー / タップで試す →','Try keys / touch →')}</button>`;
  $('#kioskLink').href=`?kiosk=1&course=${course.id}&lang=${lang}`;
  $('#classroomKiosk').href=`?kiosk=1&course=classroom&lang=${lang}`;
  $('#resetProgress').addEventListener('click',()=>{const dialog=$('#resetDialog');dialog.returnValue='';dialog.showModal();});
  renderProgress();configureHubMenu();
  if(kiosk)siteCall(site=>site.feedback?.hide());
}
function resetProgress() {
  saved.visited[course.id]={}; saved.hiddenResults[course.id]={};
  course.stops.forEach(s=>{saved.hiddenResults[course.id][s.id]=records(s.id).map(signature);});
  save();renderProgress();track('play-progress-reset',{course:course.id});$('#resetProgress').focus();
}
function hideFeedback(win) {
  try {
    win.OrpheSite?.feedback?.hide();
    for(const frame of win.document.querySelectorAll('iframe')) hideFeedback(frame.contentWindow);
  } catch { /* The kit may still be loading, or the frame may have another origin. */ }
}
function configureHubMenu() {
  try {
    const doc=hubFrame?.contentDocument;
    if(!doc)return;
    // Keep hub menu clicks in the selected course, so the outer Next button stays accurate.
    doc.querySelectorAll('#games .game').forEach((button,i)=>{
      const id=data.hub.ids[i], index=course.stops.findIndex(stop=>stop.id===id);
      button.hidden=index<0;button.style.display=index<0?'none':'';button.dataset.playStop=index;
      if(index>=0){button.querySelector('b').textContent=title(id);button.querySelector('small').textContent=courseDevices(course.stops[index]);}
      if(!button.dataset.playBound){
        button.dataset.playBound='true';
        button.addEventListener('click',event=>{event.preventDefault();event.stopImmediatePropagation();const stop=Number(button.dataset.playStop);if(stop>=0)launch(stop);},true);
      }
    });
  } catch { /* A hub that is still loading will be configured on load. */ }
}
function watchFrame(frame) {
  frame.addEventListener('load',()=>{
    try {
      const doc=frame.contentDocument;
      if(!doc)return;
      if(frame===hubFrame)configureHubMenu();
      hideFeedback(frame.contentWindow);
      // Keyboard-only games must receive keys after opening, not the outer Back button.
      if(frame===gameFrame && $('#stage').open && !frame.hidden){frame.focus();frame.contentWindow.focus();}
      ['pointerdown','keydown'].forEach(event=>doc.addEventListener(event,()=>{lastActivity=Date.now();},true));
      // Existing games stay inside the event view; outside links are unavailable here.
      if(kiosk)doc.querySelectorAll('a[href]').forEach(a=>{
        const url=new URL(a.href,doc.baseURI);
        if(url.origin!==location.origin||!url.pathname.startsWith(root.pathname)) { a.hidden=true;a.removeAttribute('href'); }
      });
      doc.addEventListener('click',event=>{
        const a=event.target.closest('a[href]');if(!a)return;
        const url=new URL(a.href,doc.baseURI);
        if(kiosk&&(url.origin!==location.origin||!url.pathname.startsWith(root.pathname))){event.preventDefault();event.stopImmediatePropagation();}
        else if([root.pathname,root.pathname+'index.html'].includes(url.pathname)||url.pathname.startsWith(root.pathname+'play/')){event.preventDefault();event.stopImmediatePropagation();closeStage();}
        else if(a.id==='orphe-home-button' && frame!==hubFrame && !hubFrame?.contentWindow?.__orpheHub){event.preventDefault();closeStage();}
      },true);
      doc.querySelectorAll('iframe').forEach(child=>{watchFrame(child);});
    } catch { /* A cross-origin error must not break the visible exit button. */ }
  });
}
function createFrame(hub=false) {
  const f=document.createElement('iframe');f.title=hub?tr('接続ハブ','Connection hub'):tr('ゲーム','Game');
  f.allow='bluetooth; fullscreen; autoplay; gamepad';
  watchFrame(f);$('#frameHost').append(f);return f;
}
function showStage() {
  $('#stage').hidden=false;if(!$('#stage').open)$('#stage').showModal();$('#main').inert=true;$('.site-header').inert=true;$('.site-footer').inert=true;
  document.body.style.overflow='hidden';lastActivity=Date.now();siteCall(site=>site.feedback?.hide());
  $('#stageBack').focus();
}
function setupHub() {
  showStage();gameFrame?.remove();gameFrame=null;hubPending=true;
  if(!hubFrame) { hubFrame=createFrame(true);hubFrame.src=new URL('HUB/index.html',root); }
  hubFrame.hidden=false;
  try { hubFrame.contentWindow.__orpheHub?.showMenu(); } catch { /* Wait for the initial load. */ }
  $('#stageName').textContent=course.device==='core-1'?tr('ハブの 01 で CORE 1 個を接続してください','Connect one CORE in hub slot 01'):tr('ハブの 01・02 で CORE を接続してください','Connect COREs in hub slots 01 / 02');
  $('#stageNext').textContent=tr('ゲームを開く →','Open game →');
  $('#stageError').textContent='';
  $('#stageHint').textContent=tr('接続したら、上の「ゲームを開く」を押します。','After connecting, press Open game above.');
}
function launch(index) {
  if(index>=course.stops.length){closeStage();return;}
  activeIndex=index;
  const stop=course.stops[index];
  showStage();
  const useHub=course.device.startsWith('core')&&$('#shareConnection')?.checked&&metadata(stop.id).hub;
  $('#stageStandalone').href=stopURL(index);
  $('#stageStandalone').textContent=tr('単独で開く ↗','Open standalone ↗');
  $('#stageStandalone').hidden=kiosk;
  $('#stageHint').textContent=firstStep(stop);
  if(useHub&&!hubFrame){setupHub();return;}
  hubPending=false;$('#stageError').textContent='';
  $('#stageName').textContent=`${index+1} / ${course.stops.length} · ${title(stop.id)}`;
  $('#stageNext').textContent=index+1===course.stops.length?tr('コースへ戻る ✓','Back to course ✓'):tr('つぎのゲームへ →','Next game →');
  if(useHub) {
    const hub=hubFrame.contentWindow.__orpheHub;
    if(!hub){setupHub();$('#stageError').textContent=tr('ハブを読み込んでいます。表示後に「ゲームを開く」を押してください。','The hub is loading. Press Open game when it is ready.');return;}
    gameFrame?.remove();gameFrame=null;hubFrame.hidden=false;
    const url=stopURL(index);hub.open(url.pathname.slice(root.pathname.length)+url.search);
  } else {
    if(hubFrame){hubFrame.contentWindow.__orpheHub?.showMenu();hubFrame.hidden=true;}
    gameFrame?.remove();gameFrame=createFrame();gameFrame.src=stopURL(index);
  }
  visited(stop.id);renderProgress();
  track('play-stop-open',{course:course.id,stop:stop.id,index,mode:kiosk?'kiosk':'page'});
}
function closeStage() {
  if($('#stage').hidden)return;
  gameFrame?.remove();gameFrame=null;
  try { hubFrame?.contentWindow.__orpheHub?.showMenu(); } catch { /* Closing is always possible. */ }
  $('#stage').close();$('#stage').hidden=true;$('#main').inert=false;$('.site-header').inert=false;$('.site-footer').inert=false;
  document.body.style.overflow='';hubPending=false;
  renderProgress();
  if(!kiosk)siteCall(site=>site.feedback?.show());
  (returnFocus?.isConnected?returnFocus:document.querySelector(`[data-stop="${Math.max(0,activeIndex)}"]`))?.focus();
}
$('#courseChoices').addEventListener('click',event=>{
  const b=event.target.closest('[data-device]');if(!b)return;
  select(data.devices.find(d=>d.id===b.dataset.device).defaultCourse,true);
  document.querySelector(`[data-device="${course.device}"]`).focus();
});
$('#coursePicker').addEventListener('click',event=>{
  const b=event.target.closest('[data-course]');if(!b)return;
  select(b.dataset.course,true);document.querySelector(`[data-course="${course.id}"]`).focus();
});
$('#bluetoothNotice').addEventListener('click',event=>{if(event.target.closest('[data-course]'))select('none',true);});
function openStop(event) {
  const a=event.target.closest('[data-stop]');
  if(!a||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
  event.preventDefault();returnFocus=a;launch(Number(a.dataset.stop));
}
$('#courseContent').addEventListener('click',openStop);
$('#courseContent').addEventListener('change',event=>{if(event.target.id==='shareConnection')track('play-connection-share',{enabled:event.target.checked});});
$('#stageStandalone').addEventListener('click',()=>track('play-stop-open',{course:course.id,stop:course.stops[activeIndex].id,index:activeIndex,mode:'standalone'}));
$('#quickStart').addEventListener('click',openStop);
$('#resetDialog').addEventListener('close',()=>{if($('#resetDialog').returnValue==='reset')resetProgress();});
$('#languageToggle').addEventListener('click',()=>{lang=lang==='ja'?'en':'ja';track('play-language',{lang});if(data){updateURL();render();}else language(lang);});
$('#stageBack').addEventListener('click',closeStage);
$('#stage').addEventListener('cancel',event=>{event.preventDefault();closeStage();});
$('#stageNext').addEventListener('click',()=>{track('play-next',{course:course.id,index:activeIndex,action:hubPending?'open':'next'});launch(hubPending?Math.max(0,activeIndex):activeIndex+1);});
window.addEventListener('pageshow',()=>{if(data)renderProgress();});
window.addEventListener('focus',()=>{if(data)renderProgress();});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&data)renderProgress();});
const kitWait=setInterval(()=>{if(window.OrpheSite&&typeof window.OrpheSite.history==='function'&&data){renderProgress();clearInterval(kitWait);}},1000);
setTimeout(()=>clearInterval(kitWait),30000);
window.addEventListener('storage',event=>{if(event.key===KEY){try{const v=JSON.parse(event.newValue);if(v?.visited&&v?.hiddenResults)saved=v;}catch{/* Keep the in-memory card. */}}if(data)renderProgress();});
window.addEventListener('popstate',()=>{if(data){closeStage();lang=initialLanguage();select(new URLSearchParams(location.search).get('course'));}});
bindFeedback(()=>lang);
language(lang);
async function load() {
  try {
    const [playlist,c]=await Promise.all([readJSON('playlist.json'),readJSON('../catalog.json')]);
    data=playlist;catalog=c.entries.filter(isPublic);
    data.courses.forEach(c=>{c.stops=c.stops.filter(s=>entryFor(s.id)&&metadata(s.id));});
    select(new URLSearchParams(location.search).get('course'));
    if(kiosk)track('kiosk-on',{course:course.id});
  } catch {
    $('#courseContent').setAttribute('aria-busy','false');
    $('#courseContent').innerHTML=`<div class="error" role="alert"><h2>${tr('コースを読み込めませんでした。','Could not load the courses.')}</h2><p>${tr('接続を確認して、もう一度お試しください。','Check your connection and try again.')}</p><button type="button" id="retry">${tr('再読み込み','Try again')}</button></div>`;
    $('#retry').addEventListener('click',load);
  }
}
if(kiosk) {
  document.querySelector('.site-header .brand').removeAttribute('href');
  const label=document.createElement('label');label.className='auto-return';
  label.innerHTML=`<input type="checkbox" id="autoReturn"> <span data-ja="画面操作が 3 分ないとコースへ戻る" data-en="Return after 3 minutes without screen input">${tr('画面操作が 3 分ないとコースへ戻る','Return after 3 minutes without screen input')}</span>`;
  $('#stageHint').before(label);
  const timer=document.createElement('p');timer.id='stageTimer';timer.className='stage-hint';$('#stageHint').after(timer);
  $('#autoReturn').addEventListener('change',event=>{autoReturn=event.target.checked;lastActivity=Date.now();track('kiosk-auto-return',{enabled:autoReturn});});
  // Screen inactivity is opt-in: sensor-only play must not be mistaken for inactivity.
  setInterval(()=>{
    hideFeedback(window);
    if($('#stage').hidden)return;
    if(autoReturn){const left=Math.max(0,180-Math.floor((Date.now()-lastActivity)/1000));$('#stageTimer').textContent=tr(`あと ${left} 秒で戻ります。延長は画面を操作してください（センサーの動きは対象外）。`,`Returning in ${left}s. Use the screen to extend; sensor movement does not extend the timer.`);if(left===0)closeStage();}
    else $('#stageTimer').textContent=tr('自動戻りはオフです。終わったら「つぎのゲームへ」か「コースへ」を押してください。','Auto-return is off. When finished, choose Next game or Course.');
  },1000);
  document.addEventListener('pointerdown',()=>{lastActivity=Date.now();},true);
  document.addEventListener('keydown',()=>{lastActivity=Date.now();},true);
}
load();
