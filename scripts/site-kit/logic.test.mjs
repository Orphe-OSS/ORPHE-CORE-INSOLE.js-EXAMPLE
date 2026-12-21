import test from 'node:test';
import assert from 'node:assert/strict';
import { normalize, cdn, pageEntries } from '../apply-site-kit.mjs';
import { readFileSync } from 'node:fs';
const old = '<script src="../assets/js/site-kit.js" data-page="CORE-TIME-SYNC" data-feedback-position="bottom-left" defer></script>';
const kit = `<script src="${cdn}orphe-core-insole-toolkit.js"></script>`;
test('standalone normalization is idempotent, deferred, preserves IDs and script order', () => {
  const html = '<head>\r\n'+old+'\r\n<script src="page.js" defer></script></head><body>hi</body>';
  const once=normalize(html,'CORE_TIME_SYNC/index.html','wrong');
  assert.equal(normalize(once,'CORE_TIME_SYNC/index.html','wrong'),once);
  assert.match(once,/data-page="CORE-TIME-SYNC"/);
  assert.match(once,/data-feedback-position="bottom-left"/);
  assert.ok(once.indexOf('orphe-core-insole-site.min.js')<once.indexOf('page.js'));
  assert.equal((once.match(/orphe-core-insole-site.min.js/g)||[]).length,1);
});
test('toolkit absorbs attributes without moving or deferring its SDK load', () => {
  const html='<head>'+old+kit+'</head>';
  const once=normalize(html,'CORE_TIME_SYNC/index.html','wrong');
  assert.equal(normalize(once,'CORE_TIME_SYNC/index.html','wrong'),once);
  assert.ok(!/site\.min\.js|site-kit\.js|site-feedback\.js|defer/.test(once));
  assert.match(once,/toolkit.js" data-page="CORE-TIME-SYNC"/);
});
test('own buttons hide both SDK entries; dock layouts retain the toolkit entry', () => {
  const shell=layout=>`<script src="../assets/js/example-shell.js" data-layout="${layout}" defer></script>`;
  assert.match(normalize('<head>'+old+kit+shell('stack')+'</head>','LIGHT/index.html','LIGHT'),/data-feedback-button="hidden"/);
  assert.ok(!normalize('<head>'+old+kit+shell('dock')+'</head>','LIGHT/index.html','LIGHT').includes('data-feedback-button="hidden"'));
  for(const file of ['index.html','play/index.html']) assert.match(normalize('<head>'+old+'</head>',file,'page'),/data-feedback-button="hidden"/);
});
test('an existing page button keeps its binding when standalone is replaced by toolkit', () => {
  const html='<head>'+old+kit+'</head><body><button data-site-feedback><small>報告</small></button></body>';
  const once=normalize(html,'POSE/index.html','POSE');
  assert.equal(normalize(once,'POSE/index.html','POSE'),once);
  assert.match(once,/data-feedback-button="hidden"/);
  assert.equal((once.match(/site-feedback\.js/g)||[]).length,1);
  assert.ok(!once.includes('orphe-core-insole-site.min.js'));
});
test('every deployed entry has exactly one SDK site provider and no local legacy loader', () => {
  for(const [file,page] of pageEntries()) {
    const html=readFileSync(new URL('../../'+file,import.meta.url),'utf8');
    assert.equal(normalize(html,file,page),html,file);
    assert.equal((html.match(/<script[^>]+src=["'][^"']*\/orphe-core-insole-(?:toolkit|site)(?:\.min)?\.js/g)||[]).length,1,file);
    assert.ok(!/assets\/js\/site-(?:kit|analytics)\.js/.test(html),file);
  }
});
