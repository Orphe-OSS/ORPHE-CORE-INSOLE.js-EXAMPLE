#!/usr/bin/env node
import { mkdirSync, writeFileSync } from 'node:fs';
import { enableSite, shadow, run, issues } from './bridge-utils.mjs';
mkdirSync('.shots',{recursive:true});
const scenarios = [
 {name:'feedback-game-keyboard',url:'GAME-SHOOTING/index.html',steps:[{wait:700},
 {eval:`gameOver();OrpheSite.feedback.open({kind:'bug'});${shadow}.querySelector('#orphe-sk-message').focus();`,as:'prepare'},
 {key:'Space'},{key:'a'},{key:'Tab'},
 {eval:`({gameOver:isGameOver,value:${shadow}.querySelector('#orphe-sk-message').value,tabMoved:${shadow}.activeElement.id!=='orphe-sk-message',open:${shadow}.querySelector('dialog').open})`,as:'check'},
 {shot:'adopt-feedback-game-keyboard.png'},{key:'Escape'},
 {eval:`!${shadow}.querySelector('dialog').open&&isGameOver`,as:'closed'}],check:(r,a)=>r.gameOver&&r.value===' a'&&r.tabMoved&&r.open&&a.closed},
 { name:'dialog-keyboard-copy',url:'index.html?lang=en&sitekit-debug=1',viewport:{w:320,h:700,mobile:true},initSource:`Object.defineProperty(navigator,'clipboard',{value:{writeText:()=>Promise.reject(Error('fixture'))},configurable:true});document.execCommand=()=>false;`,steps:[
 {wait:500},{eval:"document.querySelector('#feedback').scrollIntoView()"},{wait:150},{click:'#feedback'},
 {eval:`(()=>{const s=${shadow};s.querySelector('#orphe-sk-message').value='歩容👟'.repeat(1500);s.querySelector('#orphe-sk-context').value='edited context';s.querySelector('#orphe-sk-message').dispatchEvent(new Event('input',{bubbles:true}));s.querySelector('.orphe-sk-actions button').click();return true})()`,as:'edit'},
 {wait:100},{shot:'adopt-dialog-320.png'},
 {eval:`(()=>{const s=${shadow};return {lang:OrpheSite.lang,open:s.querySelector('dialog').open,urlLength:s.querySelector('.orphe-sk-primary').href.length,copy:s.querySelector('#orphe-sk-copy').value.endsWith('edited context'),width:s.querySelector('.orphe-sk-dialog').getBoundingClientRect().width,active:!!s.activeElement}})()`,as:'check'},
 {key:'Tab'},{key:'Escape'},{eval:`!${shadow}.querySelector('dialog').open`,as:'closed'}],check:(r,a)=>r.lang==='en'&&r.open&&r.copy&&r.urlLength<=2000&&r.width<=320&&r.active&&a.closed},
 {name:'stats-history-csv-clear',url:'stats/index.html?lang=en',initSource:`localStorage.setItem('orphe.site.results.v1',JSON.stringify([{game:'game-pingpong',outcome:'win',metrics:{score:12,durationS:63.2},at:Date.now(),mode:'2p'},{game:'game-pingpong',outcome:'lose',metrics:{score:5},at:Date.now()-1000}]));localStorage.setItem('orphe.site.activity.v1',JSON.stringify({'/examples/gallery':12,'ble/game-pingpong/attempt':5,'ble/game-pingpong/ok':3}));window.confirm=()=>true;`,steps:[
 {wait:300},{shot:'adopt-stats-history.png'},
 {eval:`window.__fixtureBlob=null;URL.createObjectURL=function(blob){window.__fixtureBlob=blob;return 'blob:fixture';};HTMLAnchorElement.prototype.click=function(){};document.querySelector('#export').click();`,as:'export'},
 {eval:`(async()=>({plays:document.querySelector('#plays').textContent,rate:document.querySelector('#page-table').textContent.includes('60.0%'),csv:(await window.__fixtureBlob.text()).includes('"result","game-pingpong","win"')}))()`,as:'check'},
 {click:'#clear'},{eval:'OrpheSite.history().length===0&&OrpheSite.stats().pages.length===0',as:'cleared'}],check:(r,a)=>r.plays==='2'&&r.rate&&r.csv&&a.cleared},
 {name:'privacy-optout',url:'privacy/index.html?lang=en&sitekit-debug=1',viewport:{w:390,h:844,mobile:true},steps:[
 {wait:300},{click:'#optout'},{eval:`OrpheSite.track('ready');({out:OrpheSite.optOut(),stored:localStorage.getItem('orphe.site.optout'),blocked:OrpheSite.debug.hits.at(-1).optedOut})`,as:'check'},{shot:'adopt-privacy-optout.png'}],check:r=>r.out&&r.stored==='true'&&r.blocked},
 {name:'privacy-gpc',url:'privacy/index.html?lang=ja&sitekit-debug=1',initSource:`Object.defineProperty(navigator,'globalPrivacyControl',{value:true});`,steps:[{wait:300},{eval:`({out:OrpheSite.optOut(),disabled:document.querySelector('#optout').disabled,blocked:OrpheSite.debug.hits.every(h=>h.optedOut&&!h.sent)})`,as:'check'}],check:r=>r.out&&r.disabled&&r.blocked},
 {name:'shell-feedback',url:'GAME-PINGPONG/index.html?lang=ja',steps:[{wait:800},{click:'.shell-bar button[aria-label="不具合・要望"]'},{shot:'adopt-shell-dialog.png'},{eval:`({open:${shadow}.querySelector('dialog').open,headers:document.querySelectorAll('.orphe-toolkit-feedback').length,float:OrpheSite.feedback.isVisible()})`,as:'check'},{key:'Escape'}],check:r=>r.open&&r.headers===0&&!r.float},
 {name:'toolkit-visibility',url:'SENSOR-DASHBOARD/index.html?sitekit-debug=1',steps:[{wait:800},{eval:'OrpheSite.feedback.hide()'},{wait:400},{eval:`getComputedStyle(document.querySelector('.orphe-toolkit-feedback')).visibility==='hidden'`,as:'hidden'},{eval:'OrpheSite.feedback.show()'},{wait:400},{eval:`(()=>{const b=document.querySelector('.orphe-toolkit-feedback');const shown=getComputedStyle(b).visibility!=='hidden';b.click();return {shown,open:${shadow}.querySelector('dialog').open,isVisible:OrpheSite.feedback.isVisible()}})()`,as:'check'},{shot:'adopt-toolkit-dialog.png'},{key:'Escape'}],check:(r,a)=>a.hidden&&r.shown&&r.open&&!r.isVisible},
 {name:'play-api',url:'play/index.html?lang=ja&sitekit-debug=1',steps:[{wait:800},{eval:`(()=>{OrpheSite.track('start');OrpheSite.result({game:'GAME-PINGPONG',outcome:'finish',metrics:{score:12,durationS:63.2}});OrpheSite.feedback.hide();OrpheSite.feedback.show();return {record:OrpheSite.history('GAME-PINGPONG')[0],stats:OrpheSite.stats().games.length,float:OrpheSite.feedback.isVisible(),events:OrpheSite.debug.hits.map(h=>h.path)}})()`,as:'check'},{eval:"document.querySelector('#feedback').scrollIntoView()"},{wait:150},{click:'#feedback'},{shot:'adopt-play-dialog.png'},{eval:`${shadow}.querySelector('dialog').open`,as:'opened'},{key:'Escape'}],check:(r,a)=>r.record.metrics.score===12&&r.stats===1&&!r.float&&r.events.includes('ev/play/start')&&a.opened}
];
for(const scenario of scenarios.filter(s=>!process.argv[2]||s.name===process.argv[2])) {
 const {name,check,...options}=scenario;
 const result=await run({viewport:{w:1440,h:900},...options,initSource:enableSite+(options.initSource||'')});
 writeFileSync(`.shots/adopt-check-${name}.json`,JSON.stringify(result,null,2));
 let pass=false;try{pass=result.ok&&check(result.results?.check,result.results);}catch{}
 console.log(JSON.stringify({name,pass,error:result.error,results:result.results,issues:issues(result.logs)}));if(!pass)process.exitCode=1;
}
