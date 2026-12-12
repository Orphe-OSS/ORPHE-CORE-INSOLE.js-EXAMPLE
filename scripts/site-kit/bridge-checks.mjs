#!/usr/bin/env node
import { writeFileSync, mkdirSync } from 'node:fs';
mkdirSync('.shots', { recursive: true });
const scenarios = [
  { name: 'keyboard-language', url: 'index.html?lang=ja&sitekit-debug=1', viewport: {w:390,h:844,mobile:true}, steps: [
    {wait:300}, {click:'#languageToggle'}, {wait:100},
    {eval:"OrpheSite.feedback.open({kind:'question'});document.querySelector('.orphe-sk-privacy').focus();",as:'open'},
    {key:'Tab'}, {eval:"document.activeElement.getAttribute('aria-label')",as:'forward'},
    {eval:"document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Tab',shiftKey:true,bubbles:true,cancelable:true}));",as:'reverseTab'},
    {eval:"document.activeElement.className",as:'backward'}, {shot:'kit-keyboard-dialog.png'}, {key:'Escape'},
    {eval:"({lang:OrpheSite.lang,closed:document.querySelector('.orphe-sk-overlay').hidden,inert:[...document.body.children].some(e=>e.inert)})",as:'check'}
  ], check:(r,all)=>r.lang==='en'&&r.closed&&!r.inert&&all.forward==='Close'&&all.backward==='orphe-sk-privacy'},
  { name: 'mobile-p5', url: 'GAME-PINGPONG/index.html?lang=ja&sitekit-debug=1', viewport: { w: 390, h: 844, mobile: true }, steps: [
    { wait: 800 }, { click: '.orphe-sk-float' }, { shot: 'kit-p5-corrected-dialog.png' },
    { eval: `({scale:visualViewport.scale, rootScale:document.querySelector('#orphe-sk-root').style.getPropertyValue('--orphe-sk-scale'),closeWidth:document.querySelector('.orphe-sk-head button').getBoundingClientRect().width * visualViewport.scale,dialogWidth:document.querySelector('.orphe-sk-dialog').getBoundingClientRect().width * visualViewport.scale,ready:!!OrpheSite})`, as: 'check' }
  ], check: r => r.ready && r.closeWidth >= 43 && r.dialogWidth <= 390 && r.dialogWidth >= 300 },
  { name: 'gallery-320', url: 'index.html?lang=en&sitekit-debug=1', viewport: { w: 320, h: 700, mobile: true }, initSource: `Object.defineProperty(navigator,'bluetooth',{value:undefined,configurable:true});Object.defineProperty(navigator,'clipboard',{value:{writeText:()=>Promise.reject(Error('fixture'))},configurable:true});document.execCommand=()=>false;`, steps: [
    { wait: 300 }, { click: '.orphe-sk-float' },
    { eval: `document.querySelector('#orphe-sk-message').value='歩容👟'.repeat(1500);document.querySelector('#orphe-sk-context').value='edited context';document.querySelector('#orphe-sk-message').dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('.orphe-sk-actions button').click();`, as: 'edit' },
    { wait: 100 }, { shot: 'kit-gallery-320-copy.png' },
    { eval: `({urlLength:document.querySelector('.orphe-sk-primary').href.length,copy:document.querySelector('#orphe-sk-copy').value.endsWith('edited context'),unsupported:OrpheSite.debug.hits.some(h=>h.path==='ble/gallery/unsupported'),lang:OrpheSite.lang,inside:document.querySelector('.orphe-sk-dialog').contains(document.activeElement),overflow:document.querySelector('.orphe-sk-dialog').scrollWidth>document.querySelector('.orphe-sk-dialog').clientWidth})`, as: 'check' },
    { key: 'Escape' }
  ], check: r => r.urlLength <= 2000 && r.copy && r.unsupported && r.lang === 'en' && r.inside && !r.overflow },
  { name: 'stats-populated', url: 'stats/index.html?lang=en', viewport: { w: 1440, h: 900 }, initSource: `localStorage.setItem('orphe.site.results.v1',JSON.stringify([{game:'game-pingpong',outcome:'win',metrics:{score:12,durationS:63.2},at:Date.now(),mode:'2p'},{game:'game-pingpong',outcome:'lose',metrics:{score:5},at:Date.now()-1000}]));localStorage.setItem('orphe.site.activity.v1',JSON.stringify({'/examples/gallery':12,'door/gallery/play':7,'ble/game-pingpong/attempt':5,'ble/game-pingpong/ok':3,'feedback/game-pingpong/open':1}));window.confirm=()=>true;`, steps: [
    { wait: 300 }, { shot: 'kit-stats-populated-desktop.png' }, { shot: 'kit-stats-populated-full.jpg', full: true, scale: .5 },
    { viewport: { w: 390, h: 844, mobile: true } }, { shot: 'kit-stats-populated-mobile.png' },
    { eval: `window.__fixtureBlob=null;URL.createObjectURL=function(blob){window.__fixtureBlob=blob;return 'blob:fixture';};HTMLAnchorElement.prototype.click=function(){};document.querySelector('#export').click();`, as: 'export' },
    { eval: `(async()=>({plays:document.querySelector('#plays').textContent,rate:document.querySelector('#page-table').textContent.includes('60.0%'),csv:(await window.__fixtureBlob.text()).includes('"result","game-pingpong","win"')}))()`, as: 'check' },
    { click: '#clear' }, { eval: `({cleared:OrpheSite.history().length===0&&OrpheSite.stats().pages.length===0})`, as: 'clear' }
  ], check: (r, all) => r.plays === '2' && r.rate && r.csv && all.clear.cleared },
  { name: 'privacy-switch', url: 'privacy/index.html?lang=en&sitekit-debug=1', viewport: { w: 320, h: 700, mobile: true }, steps: [
    { wait: 300 }, { click: '#optout' }, { shot: 'kit-privacy-320.png' },
    { eval: `OrpheSite.track('fixture-optout');({out:OrpheSite.optOut(),stored:localStorage.getItem('orphe.site.optout'),blocked:OrpheSite.debug.hits.slice(-1)[0].optedOut,overflow:document.documentElement.scrollWidth>innerWidth})`, as: 'check' }
  ], check: r => r.out && r.stored === 'true' && r.blocked && !r.overflow },
  { name: 'privacy-gpc', url: 'privacy/index.html?lang=ja&sitekit-debug=1', viewport: { w: 390, h: 844, mobile: true }, initSource: `Object.defineProperty(navigator,'globalPrivacyControl',{value:true});`, steps: [
    { wait: 300 }, { shot: 'kit-privacy-gpc.png' }, { eval: `({out:OrpheSite.optOut(),disabled:document.querySelector('#optout').disabled,blocked:OrpheSite.debug.hits.every(h=>h.optedOut&&!h.sent)})`, as: 'check' }
  ], check: r => r.out && r.disabled && r.blocked },
  { name: 'hub-iframe', url: 'HUB/index.html?lang=ja&sitekit-debug=1', viewport: { w: 390, h: 844, mobile: true }, steps: [
    { wait: 600 }, { eval: `window.__orpheHub.open('GAME-PINGPONG/');`, as: 'open' },
    { waitFor: `document.querySelector('#frame').contentWindow.OrpheSite && document.querySelector('#frame').contentWindow.OrpheSite.version`, timeout: 15000 },
    { wait: 300 }, { shot: 'kit-hub-iframe.png' },
    { eval: `({parent:OrpheSite.feedback.isVisible(),child:document.querySelector('#frame').contentWindow.OrpheSite.feedback.isVisible()})`, as: 'embedded' },
    { eval: `OrpheSite.feedback.hide();({child:document.querySelector('#frame').contentWindow.OrpheSite.feedback.isVisible()})`, as: 'parentHidden' },
    { eval: `OrpheSite.feedback.show();Object.defineProperty(document,'fullscreenElement',{configurable:true,value:document.documentElement});document.dispatchEvent(new Event('fullscreenchange'));({parent:OrpheSite.feedback.isVisible(),child:document.querySelector('#frame').contentWindow.OrpheSite.feedback.isVisible()})`, as: 'fullscreen' },
    { eval: `delete document.fullscreenElement;document.dispatchEvent(new Event('fullscreenchange'));({parent:OrpheSite.feedback.isVisible(),child:document.querySelector('#frame').contentWindow.OrpheSite.feedback.isVisible()})`, as: 'check' }
  ], check: (r, all) => r.parent && !r.child && all.embedded.parent && !all.embedded.child && all.parentHidden.child && !all.fullscreen.parent && !all.fullscreen.child }
];
for (const scenario of scenarios.filter(s => !process.argv[2] || s.name === process.argv[2])) {
  const { name, check, ...options } = scenario;
  const response = await fetch('http://127.0.0.1:4300/run', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ root: 'ex-kit', timeoutMs: 60000, ...options }), signal: AbortSignal.timeout(65000) });
  const result = await response.json(); writeFileSync(`.shots/kit-check-${name}.json`, JSON.stringify(result, null, 2));
  const pass = result.ok && check(result.results?.check, result.results);
  console.log(JSON.stringify({ name, pass, error: result.error, results: result.results, logs: (result.logs || []).filter(l => /error|fail|warn/i.test(l)) }));
  if (!pass) process.exitCode = 1;
}
