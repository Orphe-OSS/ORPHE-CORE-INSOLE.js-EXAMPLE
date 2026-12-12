#!/usr/bin/env node
// Render bridge only: no browser process, external uploads, or real Bluetooth requests.
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
const all = process.argv.includes('--all');
const selected = ['index.html', 'VISUALIZE/index.html', 'GAME-PINGPONG/index.html', 'GAME-HURDLE/index.html', 'HUB/index.html', 'stats/index.html', 'privacy/index.html'];
const pages = all ? ['index.html', ...JSON.parse(readFileSync('catalog.json')).entries.map(e => e.links.demo), 'stats/index.html', 'privacy/index.html'] : selected;
mkdirSync('.shots', { recursive: true });
const initSource = `Object.defineProperty(navigator,'bluetooth',{configurable:true,value:{requestDevice:function(){return Promise.reject(new DOMException('Fixture selection cancelled','NotFoundError'));}}});`;
async function run(page) {
  const name = page === 'index.html' ? 'gallery' : page.split('/')[0].toLowerCase(), detail = selected.includes(page);
  const steps = [
    { wait: 1000 }, { shot: `kit-${name}-desktop.png` },
    { eval: `({kit:!!window.OrpheSite, visible:window.OrpheSite && OrpheSite.feedback.isVisible(), page:window.OrpheSite && OrpheSite.page, horizontal:document.documentElement.scrollWidth>innerWidth})`, as: 'desktop' }
  ];
  if (detail) steps.push({ shot: `kit-${name}-full.jpg`, full: true, scale: .5 }, { eval: `(async()=>{OrpheSite.result({game:'GAME-PINGPONG',outcome:'finish',metrics:{score:12,durationS:63.2}});await navigator.bluetooth.requestDevice({acceptAllDevices:true}).catch(()=>{});return OrpheSite.debug.hits;})()`, as: 'hits' });
  steps.push({ viewport: { w: 390, h: 844, mobile: true } }, { wait: 300 }, { shot: `kit-${name}-mobile.png` }, { eval: `({visible:OrpheSite.feedback.isVisible(), horizontal:document.documentElement.scrollWidth>innerWidth})`, as: 'mobile' });
  if (detail) steps.push(
    { click: '.orphe-sk-float' }, { shot: `kit-${name}-dialog.png` },
    { eval: `({title:document.querySelector('#orphe-sk-title').textContent,width:document.querySelector('.orphe-sk-dialog').getBoundingClientRect().width,report:document.querySelector('#orphe-sk-context').value,urlLength:document.querySelector('.orphe-sk-primary').href.length})`, as: 'dialog' },
    { key: 'Tab' }, { eval: `document.activeElement.id`, as: 'tabFocus' },
    { key: 'Escape' }, { eval: `({closed:document.querySelector('.orphe-sk-overlay').hidden,focus:document.activeElement.className})`, as: 'closed' }
  );
  const response = await fetch('http://127.0.0.1:4300/run', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ root: 'ex-kit', url: `${page}?lang=ja&sitekit-debug=1`, viewport: { w: 1440, h: 900 }, initSource: initSource + (page.startsWith('p5.ORPHE.') ? 'window.name="ORPHE-CORE";' : ''), steps }), signal: AbortSignal.timeout(120000) });
  const result = await response.json(); if (!result.ok || !result.results?.desktop?.kit || !result.results?.mobile?.visible) process.exitCode = 1; writeFileSync(`.shots/kit-${name}.json`, JSON.stringify(result, null, 2));
  console.log(JSON.stringify({ page, ok: result.ok, error: result.error, desktop: result.results?.desktop, mobile: result.results?.mobile, closed: result.results?.closed, issues: (result.logs || []).filter(log => /error|fail|warn/i.test(log)) }));
}
// Use two of the shared bridge's four slots.
for (let i = 0; i < pages.length; i += 2) await Promise.allSettled(pages.slice(i, i + 2).map(run)).then(results => results.forEach(r => { if (r.status === 'rejected') { console.error(r.reason.message); process.exitCode = 1; } }));
