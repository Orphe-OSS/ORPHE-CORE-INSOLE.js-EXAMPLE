import * as THREE from 'three';
import { createShowcase } from './showcase.js';
import { createStage, vector } from '../assets/vs-kit/core/stage.js';
import { validate, validateDescriptor, measure } from '../assets/vs-kit/core/validate.js';
import { defaults, normalizeOptions, optionsFromURL, coerce, choiceLabel } from '../assets/vs-kit/core/options.js';
import { stateOptions } from '../assets/vs-kit/core/state-options.js';
import { toGLB, snapshot, download, assetSnippet, sceneHTML } from '../assets/vs-kit/core/export.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
let lang = params.get('lang') === 'en' ? 'en' : 'ja';
const tr = (ja, en) => lang === 'ja' ? ja : en;
const local = value => value?.[lang] || value?.ja || value?.en || '';
const kinds = { character: ['キャラクター', 'Characters'], venue: ['会場', 'Venues'], prop: ['小道具', 'Props'], env: ['環境', 'Environment'] };
const records = [], settings = new Map(), savedStates = new Map(), savedAnimations = new Map(), thumbnails = new Map();
let stage, thumbStage, thumbObserver, active = null, mode = 'asset', filter = '', currentOptions = {}, states = {};
let composition = [], sceneInstances = [], venueInstance, scenePlaying = false, currentCode = '', codeFilename = 'asset.js';
let labels = [], nextId = 1, showcase, contextInstance;
const projected = new THREE.Vector3();
const groupRoot = new URL('../assets/vs-kit/', import.meta.url);
const fixtureMode = params.get('fixtures') === '1';
let selectionVersion = 0;
function el(tag, className, text) { const node = document.createElement(tag); if (className) node.className = className; if (text !== undefined) node.textContent = text; return node; }
function text(id, value) { $(id).textContent = value; }
function notice(message, error = false) { text('notice', message); $('notice').classList.toggle('error', error); }
function track(name, id) { try { window.OrpheSite && window.OrpheSite.track(name, { id }); } catch { /* Telemetry must never affect the tool. */ } }
function translate() {
  document.documentElement.lang = lang;
  for (const tile of document.querySelectorAll('.starter-tile')) { const url=new URL(tile.href);url.searchParams.set('lang',lang);tile.href=url.href; }
  for (const node of document.querySelectorAll('[data-ja][data-en]')) node.textContent = node.dataset[lang];
  text('language', lang === 'ja' ? 'EN' : '日本語'); $('language').setAttribute('aria-label', lang === 'ja' ? 'Switch to English' : '日本語に切り替え');
  for (const option of $('animation').options) option.textContent = choiceLabel(option.value, lang);
  $('search').placeholder = tr('名前 / タグ / ID', 'Name / tag / ID');
  heroLabel();
  $('lineup-link').href='lineup.html?lang='+lang; renderRegistryCopy();
  if (stage) stage.canvas.setAttribute('aria-label', tr('3D表示。矢印で回転、＋・−で拡大縮小、Homeで全体表示', '3D preview. Arrows rotate, + / − zoom, Home resets'));
}
function renderRegistryCopy() {
  for(const node of document.querySelectorAll('[data-asset-name]')) {
    const record=records.find(r=>r.id===node.dataset.assetName);if(record?.descriptor)node.textContent=local(record.descriptor.name);
  }
  const counts=Object.keys(kinds).map(kind=>`${tr(...kinds[kind])} ${records.filter(r=>!r.error&&r.descriptor?.kind===kind).length}`);
  text('registry-counts',counts.join(' · '));
}
function modulePath(file) { return file.startsWith('fixtures/') ? new URL(file, import.meta.url).href : new URL(file, groupRoot).href; }
async function loadRecords() {
  let entries;
  if (fixtureMode) entries = [{ file: 'fixtures/character.js' }, { file: 'fixtures/venue.js' }];
  else {
    const response = await fetch(new URL('core/manifest.json', groupRoot));
    if (!response.ok) throw new Error(`Manifest HTTP ${response.status}`);
    entries = (await response.json()).modules;
  }
  for (const entry of entries) {
    const record = { file: entry.file, id: entry.id || entry.file, problems: [], stats: null, createdMs: null };
    try {
      const module = await import(modulePath(entry.file));
      const d = module.descriptor || module.default;
      record.descriptor = d; record.id = d?.id || record.id;
      record.problems = validateDescriptor(d);
      if (records.some(r => r.id === record.id)) record.problems.push('id: duplicate');
      if (!d || typeof d.create !== 'function') throw new Error('Missing descriptor.create');
      record.schema = (Array.isArray(d.options) ? d.options : []).filter(o => o && typeof o.key === 'string' && ['color', 'seed', 'range', 'text', 'boolean', 'select'].includes(o.type) && (o.type !== 'select' || Array.isArray(o.choices)));
      record.safeDescriptor = { ...d, options: record.schema };
      settings.set(record.id, defaults(record.safeDescriptor));
    } catch (error) { record.error = String(error.message); record.importError = record.error; record.problems.push(record.error); }
    records.push(record);
  }
}
function checkCreated(record, instance, ms) {
  const problems = validate(record.descriptor, instance);
  if (ms > 300) problems.push(`create: ${ms.toFixed(1)} ms > 300 ms`);
  const actual = measure(instance.object);
  for (const key of ['triangles', 'drawCalls']) if (actual[key] !== instance.stats?.[key]) problems.push(`stats.${key}: reported ${instance.stats?.[key]}, measured ${actual[key]}`);
  const oversized = new Set();
  instance.object?.traverse(node => {
    for (const m of (Array.isArray(node.material) ? node.material : [node.material])) {
      if (!m) continue;
      for (const value of Object.values(m)) if (value?.isTexture && (value.image?.width > 1024 || value.image?.height > 1024)) oversized.add(`${value.image.width}×${value.image.height}`);
    }
  });
  if (oversized.size) problems.push(`texture: ${[...oversized].join(', ')} > 1024²`);
  record.problems = problems; record.stats = instance.stats; record.createdMs = ms; record.measured = actual;
  return problems;
}
function createRecord(record, options) {
  if (record.importError) throw new Error(record.importError);
  const start = performance.now(), instance = record.descriptor.create(THREE, options);
  delete record.error;
  checkCreated(record, instance, performance.now() - start);
  if (!instance?.object?.isObject3D) { instance?.dispose?.(); throw new Error('Asset did not return an Object3D'); }
  return instance;
}
function renderHealth() {
  const problems = mode === 'asset' ? active?.problems || [] : sceneInstances.flatMap(({ record }) => record.problems.map(p => `${record.id}: ${p}`));
  text('health', problems.length ? tr(`${problems.length} 要確認`, `${problems.length} to review`) : tr('契約チェック OK', 'Contract OK'));
  $('health').className = `badge${problems.length ? ' problem' : ''}`;
  if (mode === 'asset' && !active?.stats && !problems.length) { text('health', tr('未描画', 'Not rendered')); $('health').className = 'badge pending'; }
  $('problems').replaceChildren(...(problems.length ? problems : [tr('契約チェックで問題は見つかりませんでした。', 'No contract problems found.')]).map(p => el('li', '', p)));
}
function updateStats(record) {
  $('asset-stats').replaceChildren();
  for (const [key, value] of [[tr('三角形', 'Triangles'), record.stats?.triangles?.toLocaleString() || '—'], [tr('描画回数', 'Draw calls'), record.stats?.drawCalls ?? '—'], [tr('生成時間', 'Creation'), record.createdMs === null ? '—' : `${record.createdMs.toFixed(1)} ms`]]) $('asset-stats').append(el('dt', '', key), el('dd', '', String(value)));
}
function anchorEntries(anchors, prefix = '', depth = 0) {
  const out = [];
  if (!anchors || depth > 3) return out;
  for (const [key, value] of Object.entries(anchors)) {
    const name = prefix ? `${prefix}.${key}` : key;
    if (key === 'cameraDefault' || key === 'sun') continue;
    if (value?.isObject3D || value?.isVector3 || (value && ['x', 'y', 'z'].every(k => Number.isFinite(value[k]))) || (Array.isArray(value) && value.length === 3 && value.every(Number.isFinite))) out.push({ name, value });
    else if (value && typeof value === 'object' && !value.isCurve) out.push(...anchorEntries(value, name, depth + 1));
    if (out.length >= 80) break;
  }
  return out.slice(0, 80);
}
function setAnchors(instance) {
  $('anchor-labels').replaceChildren(); labels = [];
  const entries = anchorEntries(instance?.anchors);
  $('anchor-list').replaceChildren(...entries.map(item => el('li', '', item.name)));
  for (const item of entries) { const node = el('span', '', item.name); $('anchor-labels').append(node); labels.push({ ...item, node }); }
  drawAnchors();
}
function drawAnchors() {
  if (!stage) return;
  const enabled = $('show-anchors').checked, rect = $('preview').getBoundingClientRect();
  stage.instance?.object?.updateMatrixWorld(true);
  for (const item of labels) {
    item.node.hidden = !enabled;
    if (!enabled) continue;
    if (item.value.isObject3D) item.value.getWorldPosition(projected);
    else if (Array.isArray(item.value)) projected.fromArray(item.value);
    else projected.set(item.value.x, item.value.y, item.value.z);
    projected.project(stage.camera);
    item.node.hidden = projected.z < -1 || projected.z > 1 || Math.abs(projected.x) > 1 || Math.abs(projected.y) > 1;
    item.node.style.left = `${(projected.x + 1) * .5 * rect.width}px`;
    item.node.style.top = `${(1 - projected.y) * .5 * rect.height}px`;
  }
}
function updateURL() {
  const next = new URL(location.href); next.searchParams.set('lang', lang);
  for (const key of [...next.searchParams.keys()]) if (key.startsWith('opt.')) next.searchParams.delete(key);
  if (active) {
    next.searchParams.set('asset', active.id);
    // Text may be a name; do not put it in navigated URLs or analytics paths.
    for (const option of active.schema) if (option.type !== 'text' && currentOptions[option.key] !== option.default) next.searchParams.set(`opt.${option.key}`, String(currentOptions[option.key]));
  }
  history.replaceState(null, '', next);
}
function makeControl(option, value, onChange) {
  if(option.key==='build')value=({slim:'distance',standard:'sprinter',power:'thrower'})[value]||value;
  if (option.key === 'height' && option.type === 'range' && option.min === 0) {
    const group=el('fieldset','height-control'),legend=el('legend','',local(option.label)),autoLabel=el('label','check-label'),auto=el('input'),sliderLabel=el('label'),slider=el('input'),output=el('span');
    auto.type='checkbox';auto.checked=Number(value)===0;auto.dataset.heightAuto='';autoLabel.append(auto,el('span','',tr('体格に合う標準値','Use build default')));
    slider.type='range';slider.min=1.45;slider.max=option.max;slider.step=option.step;slider.value=value||stage?.instance?.options?.height||1.8;slider.disabled=auto.checked;slider.dataset.option=option.key;
    const caption=()=>{output.textContent=auto.checked?tr('標準値を使います','Automatic height'):`${Number(slider.value).toFixed(2)} m`;};caption();
    slider.oninput=caption;slider.onchange=()=>onChange(Number(slider.value));auto.onchange=()=>{slider.disabled=auto.checked;if(!auto.checked)slider.value=stage?.instance?.options?.height||slider.value;caption();onChange(auto.checked?0:Number(slider.value));};
    sliderLabel.append(output,slider);group.append(legend,autoLabel,sliderLabel);return group;
  }
  const label = el('label'), caption = el('span', '', local(option.label) || option.key); label.append(caption);
  let input;
  if (option.type === 'select') {
    input = el('select');
    for (const choice of option.choices.filter(value => option.key !== 'build' || !['slim','standard','power'].includes(value))) { const item = el('option', '', choiceLabel(choice, lang)); item.value = choice; input.append(item); }
    input.value = value;
  } else {
    input = el('input'); input.type = ({ boolean: 'checkbox', color: 'color', range: 'range', seed: 'number', text: 'text' })[option.type];
    if (option.type === 'boolean') { input.checked = value; label.className = 'check-label'; }
    else input.value = value ?? '';
    if (option.type === 'range') { input.min = option.min; input.max = option.max; input.step = option.step; caption.textContent += ` · ${value}`; input.addEventListener('input', () => { caption.textContent = `${local(option.label)} · ${input.value}`; }); }
    if (option.type === 'seed') { input.min = 0; input.max = 4294967295; input.step = 1; }
    if (option.type === 'text') { input.maxLength = option.maxLength || 64; input.autocomplete = 'off'; }
  }
  if (option.type !== 'boolean') input.value = value ?? '';
  input.dataset.option = option.key;
  input.addEventListener('change', () => onChange(coerce(option, option.type === 'boolean' ? input.checked : input.value)));
  label.append(input); return label;
}
function optionControls() {
  $('option-controls').replaceChildren();
  for (const option of active.schema) $('option-controls').append(makeControl(option, currentOptions[option.key], value => {
    currentOptions[option.key] = value; settings.set(active.id, { ...currentOptions }); rebuildAsset(); updateURL();
  }));
}
function stateControls(instance) {
  $('state-fields').replaceChildren(); $('state-controls').hidden = typeof instance?.setState !== 'function';
  if ($('state-controls').hidden) return;
  // Modules can publish discoverable states. Without a schema, offer a bounded
  // explicit command so the viewer never guesses an undocumented state name.
  const specs = active.descriptor.states || instance.states || stateOptions(active.id);
  if (Array.isArray(specs) && specs.length && specs.every(s => s && typeof s.key === 'string' && s.type)) {
    for (const spec of specs) $('state-fields').append(makeControl(spec, states[spec.key] ?? spec.default, value => applyState(spec.key, value)));
  }
  {
    const nameLabel = el('label', '', tr('状態名（素材の説明を参照）', 'State name (see module)')), name = el('input'); name.type = 'text'; name.maxLength = 32; name.placeholder = 'excitement'; name.id = 'state-name'; nameLabel.append(name);
    const valueLabel = el('label', '', tr('値（数値・文字列・JSON）', 'Value (number, text or JSON)')), value = el('input'); value.maxLength = 512; value.id = 'state-value'; value.value = '0.5'; valueLabel.append(value);
    const apply = el('button', '', tr('状態を適用', 'Apply state')); apply.id = 'apply-state'; apply.onclick = () => {
      const key = name.value.trim(); if (!/^[a-zA-Z][\w-]{0,31}$/.test(key)) return notice(tr('状態名を入力してください。', 'Enter a state name.'), true);
      let parsed = value.value;
      try { parsed = JSON.parse(parsed); } catch { /* Plain text is a valid state value. */ }
      applyState(key, parsed);
    };
    const source = el('a', 'text-button', tr('素材のソースで状態名を確認 ↗', 'Check state names in source ↗')); source.href = modulePath(active.file); source.target = '_blank'; source.rel = 'noopener';
    $('state-fields').append(nameLabel, valueLabel, apply, source);
  }
}
function applyState(name, value) {
  try { const accepted = stage.instance.setState(name, value);
    if (accepted === false) return notice(tr('この状態名または値には対応していません。', 'This state name or value is not supported.'), true);
    states[name] = value; savedStates.set(active.id, { ...states }); stage.render(); notice(tr('状態の呼び出しを実行しました。対応する状態名かは素材の説明で確認できます。', 'State call completed. Check the module for supported state names.')); }
  catch (error) { notice(`${tr('状態を変更できませんでした', 'State update failed')}: ${error.message}`, true); }
}
function animations(instance) {
  const values = Array.isArray(instance.animations) ? instance.animations : [];
  $('animation-controls').hidden = !instance.update;
  $('animation').replaceChildren(...values.map(name => { const option = el('option', '', choiceLabel(name, lang)); option.value = name; return option; }));
  $('animation').disabled = !values.length;
  if (values.length) { const choice = values.includes(savedAnimations.get(active.id)) ? savedAnimations.get(active.id) : values.includes('idle') ? 'idle' : values[0]; $('animation').value = choice; instance.play?.(choice); }
  syncPlay();
}
function syncPlay() { text('play', stage?.playing ? tr('一時停止', 'Pause') : tr('再生', 'Play')); text('scene-play', stage?.playing ? tr('一時停止', 'Pause animations') : tr('動きを再生', 'Play animations')); }
function rebuildAsset({ keepAnimation = true } = {}) {
  if (!stage || !active || mode !== 'asset') return;
  const animation = $('animation').value, playing = stage.playing;
  try {
    const instance = createRecord(active, currentOptions); stage.set(instance); $('webgl-message').hidden = true;
    const isVenue = active.descriptor.kind === 'venue';
    $('lighting').value = isVenue ? 'asset' : 'studio'; $('lighting').disabled = isVenue;
    stage.setLight($('lighting').value); stage.setTurntable($('turntable').checked && !isVenue);
    $('player-view').disabled = !isVenue; $('context-venue').disabled = !['character','prop'].includes(active.descriptor.kind);
    contextInstance = null;
    if ($('context-venue').value && ['character','prop'].includes(active.descriptor.kind)) {
      const record = records.find(r => r.id === $('context-venue').value);
      contextInstance = record.descriptor.create(THREE, defaults(record.safeDescriptor));
      const venue = contextInstance, spawn = vector(venue.anchors.spawn); instance.object.position.copy(spawn);
      stage.scene.add(venue.object); stage.setPresentation('venue'); stage.setLight('asset'); stage.setTurntable(false);
      const oldDispose = instance.dispose, oldUpdate = instance.update;
      instance.dispose = () => { stage.scene.remove(venue.object); venue.dispose(); oldDispose(); };
      instance.update = (dt,t) => { oldUpdate?.(dt,t); venue.update?.(dt,t); };
      const h=instance.bounds.height, distance=Math.max(h*2.3,instance.bounds.radius*3) * Math.max(1, .9/stage.camera.aspect);
      stage.camera.position.copy(spawn).add(new THREE.Vector3(distance*.48,h*.86,distance*.8)); stage.controls.target.copy(spawn).add(new THREE.Vector3(0,h*.48,0));
      stage.camera.far = 1500; stage.camera.updateProjectionMatrix(); stage.controls.update(); stage.preserveView();
    }
    frameEnvironment(stage, active);
    for (const [name, value] of Object.entries(states)) instance.setState?.(name, value);
    animations(instance);
    if (keepAnimation && instance.animations?.includes(animation)) { $('animation').value = animation; instance.play?.(animation); }
    stage.setPlaying(playing); syncPlay(); stateControls(instance); setAnchors(instance); applyDebug();
    updateStats(active); text('render-stats', `${stage.renderer.info.render.triangles.toLocaleString()} TRI · ${stage.renderer.info.render.calls} DRAWS`); renderHealth(); refreshCard(active);
  } catch (error) { notice(`${active.id}: ${error.message}`, true); active.error = String(error.message); active.problems.push(String(error.message)); stage.clear(); $('webgl-message').hidden = false; text('webgl-message', tr('この設定では素材を生成できません。設定を戻すか、別の素材を選んでください。', 'This asset could not be created with these options. Reset the options or choose another asset.')); renderHealth(); refreshCard(active); }
}
async function select(record, { initial = false } = {}) {
  selectionVersion++; const version = selectionVersion;
  active = record; mode = 'asset'; states = { ...savedStates.get(record.id) }; $('show-grid').checked = false; $('context-venue').value = ''; setModeUI();
  currentOptions = initial ? optionsFromURL(record.safeDescriptor || { options: [] }, params) : { ...settings.get(record.id) };
  settings.set(record.id, currentOptions);
  text('current-kind', `${record.descriptor?.kind?.toUpperCase() || 'ASSET'} / ${record.id}`);
  text('current-name', local(record.descriptor?.name) || record.id); text('current-summary', local(record.descriptor?.summary));
  updateStats(record);
  if (record.importError) { stage?.clear(); $('option-controls').replaceChildren(); $('animation-controls').hidden = true; $('state-controls').hidden = true; setAnchors(null); notice(`${record.id}: ${record.error}`, true); renderHealth(); return; }
  optionControls();
  $('option-controls').parentElement.open = matchMedia('(min-width: 721px)').matches;
  if (stage) { stage.setPlaying(!matchMedia('(prefers-reduced-motion: reduce)').matches); rebuildAsset({ keepAnimation: false }); }
  if (version !== selectionVersion) return;
  renderHealth(); updateURL(); highlightCards(); track('asset-view', record.id);
  if (!record.error) notice(/^env-light-(?!beams)/.test(record.id) ? tr('照明の比較用に白い形状を表示しています。この形状はGLBには含まれません。', 'White sample geometry helps compare lighting. These samples are not included in GLB exports.') : fixtureMode ? tr('セルフテスト用の素材を表示しています。実アセットの一覧はURLの fixtures=1 を外すと開けます。', 'Showing self-test fixtures. Remove fixtures=1 from the URL to browse real assets.') : tr('素材を選び、設定を変えて試せます。変更はこのタブの中だけに保存されます。', 'Explore options and take the code with you. Changes stay in this tab.'));
}
function applyDebug() {
  if (!stage) return;
  stage.setWireframe($('wireframe').checked);
  for (const name of ['grid', 'bounds', 'reference']) stage.setDebug(name, $(`show-${name}`).checked);
  drawAnchors();
}
function highlightCards() { for (const card of document.querySelectorAll('.asset-card')) card.setAttribute('aria-pressed', String(card.dataset.id === active?.id)); }
function cardStats(record) { return record.stats ? `${record.stats.triangles.toLocaleString()} TRI · ${record.stats.drawCalls} DRAWS` : tr('未描画', 'Not rendered yet'); }
function healthLabel(record) { return record.error ? tr('エラー', 'Error') : record.problems.length ? tr('要確認', 'Review') : record.stats ? 'CHECK OK' : tr('未確認', 'Pending'); }
function refreshCard(record) {
  for (const card of document.querySelectorAll('.asset-card')) {
    if (card.dataset.id !== record.id) continue;
    const badge = card.querySelector('.badge'); badge.textContent = healthLabel(record); badge.className = `badge${record.problems.length || record.error ? ' problem' : !record.stats ? ' pending' : ''}`;
    card.querySelector('.card-stats').textContent = cardStats(record);
    if (thumbnails.has(record.id)) {
      card.querySelector('img')?.remove();
      const img = el('img'); img.alt = ''; img.src = thumbnails.get(record.id); img.width = 384; img.height = 240;
      card.querySelector('.thumb-placeholder')?.remove(); card.querySelector('.card-image').prepend(img);
    }
  }
}
const thumbQueue = []; let thumbBusy = false;
function queueThumbnail(record) { if (thumbnails.has(record.id) || record.error || thumbQueue.includes(record)) return; thumbQueue.push(record); void processThumbnails(); }
async function processThumbnails() {
  if (thumbBusy || !stage) return; thumbBusy = true;
  try {
    if (!thumbStage) { const container = el('div', 'thumbnail-stage'); container.setAttribute('aria-hidden', 'true'); document.body.append(container); thumbStage = createStage({ container, animate: false, interactive: false, maxWidth: 768, maxHeight: 640 }); thumbStage.setDebug('grid', false); }
    while (thumbQueue.length) {
      const record = thumbQueue.shift();
      try {
        const instance = createRecord(record, defaults(record.safeDescriptor)); thumbStage.resize(); thumbStage.set(instance); thumbStage.setLight(record.descriptor.kind === 'venue' ? 'asset' : 'studio');
        frameEnvironment(thumbStage, record);
        if (record.descriptor.kind === 'character') thumbStage.zoom(record.id === 'character-official' ? .7 : .88);
        thumbStage.render(); thumbnails.set(record.id, thumbStage.canvas.toDataURL('image/png')); thumbStage.clear();
      } catch (error) { record.error = String(error.message); record.problems.push(`thumbnail: ${error.message}`); }
      refreshCard(record);
      await new Promise(resolve => setTimeout(resolve, 24));
    }
  } catch (error) { notice(`${tr('サムネイルを描画できませんでした', 'Thumbnail rendering unavailable')}: ${error.message}`, true); }
  finally { thumbBusy = false; }
}
function frameEnvironment(target, record) {
  if (!target) return;
  const sample = /^env-light-(?!beams)/.test(record.id);
  target.setDebug('environment', sample);
  if (sample) {
    target.setPresentation('environment'); target.setLight('asset');
    target.camera.position.set(4.5,3.2,6); target.controls.target.set(0,.7,0); target.controls.update(); target.preserveView();
  }
  if (record.id === 'env-sky') { target.setPresentation('environment'); target.camera.position.set(0, .1, .1); target.controls.target.set(0, 35, -100); target.camera.far = 4000; target.camera.updateProjectionMatrix(); target.controls.update(); }
}
function renderFilters() {
  $('filters').replaceChildren();
  for (const [key, label] of [['', tr('すべて', 'All')], ...Object.entries(kinds).map(([k, v]) => [k, tr(...v)])]) {
    const button = el('button', key === filter ? 'active' : '', `${label} ${key ? records.filter(r => r.descriptor?.kind === key).length : records.length}`);
    button.setAttribute('aria-pressed', String(key === filter)); button.onclick = () => { filter = key; renderFilters(); renderCards(); }; $('filters').append(button);
  }
}
function renderCards() {
  thumbObserver?.disconnect(); $('cards').replaceChildren();
  const query = $('search').value.trim().toLowerCase();
  const visible = records.filter(r => (!filter || r.descriptor?.kind === filter) && (!query || [r.id, r.file, r.descriptor?.name?.ja, r.descriptor?.name?.en, r.descriptor?.summary?.ja, r.descriptor?.summary?.en, ...(r.descriptor?.tags || [])].join(' ').toLowerCase().includes(query)));
  text('result-count', tr(`${visible.length} 件の素材`, `${visible.length} assets`));
  if (!visible.length) { $('cards').append(el('p', 'empty', tr('該当する素材はありません。検索語や種類を変えてください。', 'No assets match. Try another search or category.'))); return; }
  thumbObserver = new IntersectionObserver(entries => { for (const entry of entries) if (entry.isIntersecting) { const r = records.find(r => r.id === entry.target.dataset.id); queueThumbnail(r); thumbObserver.unobserve(entry.target); } }, { rootMargin: '160px' });
  for (const kind of [...Object.keys(kinds), 'error']) {
    const group = visible.filter(r => (r.descriptor?.kind || 'error') === kind); if (!group.length) continue;
    const section = el('section', 'kind-group'), heading = el('h3', 'kind-heading', kind === 'error' ? tr('読み込みエラー', 'Import errors') : tr(...kinds[kind])); const grid = el('div', 'card-grid');
    for (const record of group) {
      const card = el('button', 'asset-card'); card.dataset.id = record.id; card.setAttribute('aria-pressed', String(record.id === active?.id));
      const visual = el('span', 'card-image'); visual.append(el('span', 'thumb-placeholder', record.error ? 'LOAD ERROR' : '3D / PROCEDURAL'), el('span', 'badge pending', healthLabel(record)));
      if (!fixtureMode && !record.error) {
        const cached = el('img'); cached.alt=''; cached.width=768; cached.height=480; cached.loading='lazy'; cached.src=`thumbs/${record.id}.jpg`;
        cached.onerror=()=>{ cached.remove(); }; visual.prepend(cached); visual.querySelector('.thumb-placeholder')?.remove();
      }
      const body = el('span', 'card-body'); body.append(el('span', 'card-title', local(record.descriptor?.name) || record.id), el('span', 'card-summary', record.error || local(record.descriptor?.summary)), el('span', 'tags', (record.descriptor?.tags || []).join(' / ')), el('span', 'card-stats', cardStats(record)));
      card.append(visual, body); card.onclick = async () => { await select(record); $('workbench').scrollIntoView({ behavior: 'instant', block: 'start' }); $('current-name').focus({ preventScroll: true }); };
      grid.append(card); thumbObserver.observe(card);
    }
    section.append(heading, grid); $('cards').append(section);
  }
  for (const record of visible) refreshCard(record);
}
function fillSelect(id, entries, selected = '') {
  const select = $(id); select.replaceChildren(...entries.map(([value, label]) => { const option = el('option', '', label); option.value = value; return option; }));
  if (entries.some(([value]) => value === selected)) select.value = selected;
}
function composerSelectors() {
  const usable = records.filter(r => r.descriptor && !r.error);
  fillSelect('scene-venue', [['', tr('会場なし', 'No venue')], ...usable.filter(r => r.descriptor.kind === 'venue').map(r => [r.id, local(r.descriptor.name)])], $('scene-venue').value);
  fillSelect('scene-sky', [['', tr('なし', 'None')], ...usable.filter(r => r.descriptor.kind === 'env').map(r => [r.id, local(r.descriptor.name)])], $('scene-sky').value);
  fillSelect('scene-add-asset', usable.filter(r => ['character', 'prop'].includes(r.descriptor.kind)).map(r => [r.id, local(r.descriptor.name)]), $('scene-add-asset').value);
}
function setModeUI() {
  $('asset-panel').hidden = mode !== 'asset'; $('composer-panel').hidden = mode !== 'composer';
  for (const name of ['asset', 'composer']) { $(`${name}-mode`).classList.toggle('active', mode === name); $(`${name}-mode`).setAttribute('aria-pressed', String(mode === name)); }
}
function itemFor(record, position = [0, 0, 0]) { return { uid: nextId++, id: record.id, file: record.file, options: { ...settings.get(record.id) }, position, rotation: 0, animation: savedAnimations.get(record.id) || '', states: { ...savedStates.get(record.id) } }; }
function setSceneBase(kind, id) {
  const index = composition.findIndex(item => item.role === kind);
  if (index >= 0) composition.splice(index, 1);
  const record = records.find(r => r.id === id);
  if (record) { const item = itemFor(record); item.role = kind; if (kind === 'venue') composition.unshift(item); else composition.push(item); }
}
function applySceneTime() {
  const time = $('scene-time').value;
  for (const item of composition) {
    const record = records.find(r => r.id === item.id);
    if (record.schema.some(o => o.key === 'time')) item.options.time = time;
    if (record.id === 'env-sky') item.options.style = time === 'sunset' ? 'golden-hour' : time;
  }
}
function sceneAnchorChoices() {
  const entries = anchorEntries(venueInstance?.anchors);
  fillSelect('scene-anchor', [['origin', tr('原点 (0, 0, 0)', 'Origin (0, 0, 0)')], ...entries.map(item => [item.name, item.name])], $('scene-anchor').value);
}
function compose() {
  if (!stage) return;
  const object = new THREE.Group(), next = []; let venue;
  try {
    applySceneTime();
    for (const item of composition) {
      const record = records.find(r => r.id === item.id);
      const instance = createRecord(record, item.options);
      instance.object.position.fromArray(item.position); instance.object.rotation.y = item.rotation;
      if (instance.animations?.length) { item.animation ||= instance.animations.includes('run') ? 'run' : instance.animations[0]; instance.play(item.animation); }
      for (const [name, value] of Object.entries(item.states || {})) instance.setState?.(name, value);
      object.add(instance.object); next.push({ instance, record, item }); if (item.role === 'venue') venue = instance;
    }
    if (venue && composition.some(item => item.id === 'env-sky' && item.role === 'sky')) venue.object.traverse(node => { if (node.name === 'env-sky') node.visible = false; });
    const bounds = venue?.bounds || { radius: 5, height: 3 };
    const combined = { object, bounds, anchors: venue?.anchors || {}, update(dt, t) { for (const entry of next) entry.instance.update?.(dt, t); }, dispose() { for (const entry of next) entry.instance.dispose?.(); } };
    stage.set(combined); stage.camera.far = Math.max(stage.camera.far, ...next.map(entry => (entry.instance.bounds?.radius || 1) * 3)); stage.camera.updateProjectionMatrix(); stage.setDebug('environment', false); sceneInstances = next; venueInstance = venue;
    stage.setLight(venue ? 'asset' : $('scene-time').value); stage.setTurntable(false); $('player-view').disabled = !venue; $('lighting').disabled = !!venue; stage.setPlaying(scenePlaying); setAnchors(combined); applyDebug(); syncPlay(); sceneAnchorChoices(); sceneItemControls(); renderHealth();
    text('current-kind', 'SCENE COMPOSER / LIVE'); text('current-name', tr('あなただけのフィールド', 'Your own field'));
    notice(tr(`${composition.length} 個の素材を配置しています。コードで設定と配置を持ち出せます。`, `${composition.length} assets in the scene. Export code to keep every option and position.`));
  } catch (error) { for (const entry of next) entry.instance.dispose?.(); notice(`${tr('シーンを作れませんでした', 'Could not compose scene')}: ${error.message}`, true); }
}
function sceneItemControls() {
  $('scene-items').replaceChildren();
  for (const item of composition) {
    const record = records.find(r => r.id === item.id), li = el('li', 'scene-item'), head = el('div', 'scene-item-head');
    const remove = el('button', '', '×'); remove.setAttribute('aria-label', tr(`${local(record.descriptor.name)}を削除`, `Remove ${local(record.descriptor.name)}`));
    remove.onclick = () => { composition = composition.filter(value => value.uid !== item.uid); if (item.role === 'venue') $('scene-venue').value = ''; if (item.role === 'sky') $('scene-sky').value = ''; compose(); };
    head.append(el('strong', '', local(record.descriptor.name)), remove); li.append(head);
    if (!item.role) {
      const xyz = el('div', 'position-controls');
      for (let i = 0; i < 3; i++) { const label = el('label', '', ['X', 'Y', 'Z'][i]), input = el('input'); input.type = 'number'; input.step = '.1'; input.min = -1000; input.max = 1000; input.value = item.position[i]; input.onchange = () => { item.position[i] = Math.max(-1000, Math.min(1000, Number(input.value) || 0)); compose(); }; label.append(input); xyz.append(label); }
      li.append(xyz);
      const label = el('label', '', tr('向き（度）', 'Heading (degrees)')), angle = el('input'); angle.type = 'number'; angle.min = -360; angle.max = 360; angle.step = 15; angle.value = Math.round(item.rotation * 180 / Math.PI); angle.onchange = () => { item.rotation = (Number(angle.value) || 0) * Math.PI / 180; compose(); }; label.append(angle); li.append(label);
    }
    const instance = sceneInstances.find(entry => entry.item.uid === item.uid)?.instance;
    if (instance?.animations?.length) {
      const label = el('label', '', tr('動き', 'Animation')), input = el('select');
      for (const name of instance.animations) { const option = el('option', '', choiceLabel(name, lang)); option.value = name; input.append(option); } input.value = item.animation; input.onchange = () => { item.animation = input.value; instance.play(item.animation); }; label.append(input); li.append(label);
    }
    $('scene-items').append(li);
  }
}
function openComposer() {
  mode = 'composer'; $('show-grid').checked = false; setModeUI(); composerSelectors();
  if (!composition.length) { const venue = records.find(r => r.descriptor?.kind === 'venue' && !r.error); if (venue) { $('scene-venue').value = venue.id; setSceneBase('venue', venue.id); } }
  compose();
}
function exportItems() {
  if (mode === 'composer') return composition;
  if (!active || active.error) return [];
  const item = { id: active.id, file: active.file, options: currentOptions, position: contextInstance ? vector(contextInstance.anchors.spawn).toArray() : [0, 0, 0], rotation: 0, animation: $('animation').value, states };
  if (contextInstance) { const record=records.find(r=>r.id===$('context-venue').value);return [{...itemFor(record), role:'venue'},item]; }
  return [item];
}
function currentView() {
  return stage ? { position: stage.camera.position.toArray(), target: stage.controls.target.toArray(), near: stage.camera.near, far: stage.camera.far, exposure: stage.renderer.toneMappingExposure, grid: $('show-grid').checked, reference: $('show-reference').checked } : null;
}
function openCode(sensor = false) {
  const items = exportItems(); if (!items.length) return notice(tr('素材を選んでください。', 'Choose an asset.'), true);
  const complete = mode === 'composer' || sensor || !!contextInstance;
  currentCode = complete ? sceneHTML(items, { sensor, lang, time: stage?.lightPreset || 'studio', playing: stage?.playing, view: currentView() }) : assetSnippet(active.descriptor, currentOptions, active.file);
  codeFilename = complete ? sensor ? 'orphe-sport-starter.html' : 'orphe-scene.html' : `${active.id}.js`;
  $('code-output').value = currentCode;
  text('code-note', complete ? tr('HTMLとして保存し、localhost またはHTTPSで開いてください。素材は今開いているサイトのURLから読み込みます。センサーの入力変換はスターター内のTODOで実装します。', 'Save as HTML and serve on localhost or HTTPS. Assets load from the site you are viewing. Implement sensor mapping at the starter’s TODO.') : tr('three.js r160のimport mapを設定したページで使います。sceneと描画ループは呼び出し側で用意します。', 'Use in a page with the three.js r160 import map. Supply your own scene and render loop.'));
  text('copy-status', ''); $('code-dialog').showModal(); track('asset-export', mode === 'composer' ? 'scene' : active.id);
}
async function withExport(button, action) {
  if (!stage?.instance) return notice(tr('3D表示が準備できていません。', 'The 3D preview is not ready.'), true);
  button.disabled = true; const wasPlaying = stage.playing; stage.setPlaying(false);
  try { await action(); track('asset-export', mode === 'composer' ? 'scene' : active.id); notice(tr('ファイルの保存を開始しました。', 'File download started.')); }
  catch (error) { notice(`${tr('書き出せませんでした', 'Export failed')}: ${error.message}`, true); }
  finally { button.disabled = false; stage.setPlaying(wasPlaying); }
}

$('language').onclick = () => { lang = lang === 'ja' ? 'en' : 'ja'; translate(); updateURL(); renderFilters(); renderCards(); if (mode === 'composer') { composerSelectors(); sceneItemControls(); text('current-name', tr('あなただけのフィールド', 'Your own field')); } else if (active) { text('current-name', local(active.descriptor?.name) || active.id); text('current-summary', local(active.descriptor?.summary)); optionControls(); updateStats(active); if (stage?.instance) stateControls(stage.instance); } fillSelect('context-venue', [['',tr('展示ステージ','Exhibition stage')], ...records.filter(r=>r.descriptor?.kind==='venue').map(r=>[r.id,local(r.descriptor.name)])], $('context-venue').value); renderHealth(); syncPlay(); notice(active?.error || tr('設定を変えて表示を確認し、コードを持ち出せます。', 'Adjust the options, inspect the scene and take the code with you.'), !!active?.error); };
$('turntable').checked = !matchMedia('(prefers-reduced-motion: reduce)').matches;
$('turntable').onchange = () => stage?.setTurntable($('turntable').checked);
$('context-venue').onchange = () => rebuildAsset();
let heroPaused = matchMedia('(prefers-reduced-motion: reduce)').matches;
function heroLabel() { text('hero-pause', heroPaused ? tr('動きを再生','Play motion') : tr('動きを止める','Pause motion')); }
$('hero-pause').onclick = () => { heroPaused=!heroPaused; showcase?.setPaused(heroPaused); heroLabel(); }; heroLabel();
$('search').addEventListener('input', renderCards);
$('asset-mode').onclick = () => { if (active) void select(active); };
$('composer-mode').onclick = openComposer;
$('reset-options').onclick = () => { currentOptions = defaults(active.safeDescriptor); settings.set(active.id, currentOptions); states = {}; savedStates.delete(active.id); optionControls(); rebuildAsset(); updateURL(); };
$('animation').onchange = () => { try { stage?.instance?.play?.($('animation').value); savedAnimations.set(active.id, $('animation').value); } catch (error) { notice(error.message, true); } };
$('play').onclick = () => { stage?.setPlaying(!stage.playing); syncPlay(); };
$('speed').onchange = () => stage?.setSpeed($('speed').value);
$('scrub').oninput = () => {
  if (!stage?.instance) return; stage.setPlaying(false); syncPlay(); const t = Number($('scrub').value);
  try { if (t < stage.time) rebuildAsset(); for (let now = stage.time; now < t - .02; now += 1 / 60) stage.seek(Math.min(t, now + 1 / 60)); stage.seek(t); drawAnchors(); }
  catch (error) { notice(error.message, true); }
};
for (const button of document.querySelectorAll('[data-view]')) button.onclick = () => { stage?.frame(button.dataset.view); if (active) frameEnvironment(stage, active); drawAnchors(); };
$('zoom-in').onclick = () => stage?.zoom(.8); $('zoom-out').onclick = () => stage?.zoom(1.25);
for (const id of ['wireframe', 'show-anchors', 'show-grid', 'show-bounds', 'show-reference']) $(id).onchange = applyDebug;
$('lighting').onchange = () => stage?.setLight($('lighting').value);
$('scene-venue').onchange = () => { setSceneBase('venue', $('scene-venue').value); compose(); };
$('scene-sky').onchange = () => { setSceneBase('sky', $('scene-sky').value); compose(); };
$('scene-time').onchange = compose;
$('scene-add').onclick = () => {
  const record = records.find(r => r.id === $('scene-add-asset').value); if (!record) return;
  if (composition.length >= 24) return notice(tr('1シーンは24個までにしてください。', 'Keep the scene within 24 assets.'), true);
  const anchor = anchorEntries(venueInstance?.anchors).find(item => item.name === $('scene-anchor').value);
  composition.push(itemFor(record, anchor ? vector(anchor.value).toArray() : [0, 0, 0])); compose();
};
$('scene-play').onclick = () => { scenePlaying = !stage?.playing; stage?.setPlaying(scenePlaying); syncPlay(); };
$('copy-code').onclick = () => openCode(false); $('sensor-starter').onclick = () => openCode(true);
$('close-code').onclick = () => $('code-dialog').close();
$('copy-output').onclick = async () => { try { await navigator.clipboard.writeText(currentCode); text('copy-status', tr('コピーしました。', 'Copied.')); } catch { $('code-output').focus(); $('code-output').select(); text('copy-status', tr('コードを選択しました。Ctrl+C / ⌘Cでコピーできます。', 'Code selected. Press Ctrl+C / ⌘C to copy.')); } };
$('download-code').onclick = () => download(new Blob([currentCode], { type: codeFilename.endsWith('.html') ? 'text/html;charset=utf-8' : 'text/javascript;charset=utf-8' }), codeFilename);
$('export-glb').onclick = () => withExport($('export-glb'), async () => download(await toGLB(stage.instance.object), `${mode === 'composer' ? 'orphe-scene' : active.id}.glb`));
$('export-png').onclick = () => withExport($('export-png'), async () => download(await snapshot(stage, { transparent: $('transparent').checked }), `${mode === 'composer' ? 'orphe-scene' : active.id}.png`));
translate();
try {
  stage = createStage({ container: $('preview'), onFrame(info) {
    text('render-stats', `${Math.round(info.fps)} FPS · ${info.triangles.toLocaleString()} TRI · ${info.drawCalls} DRAWS`);
    if (stage.playing && mode === 'asset' && document.activeElement !== $('scrub')) $('scrub').value = Math.min(8, info.t);
    drawAnchors();
  }, onError(error) { notice(`${tr('3D表示が停止しました', '3D preview stopped')}: ${error.message}`, true); } });
  stage.controls.addEventListener('change', drawAnchors);
} catch {
  $('webgl-message').hidden = false;
  text('webgl-message', tr('この環境ではWebGLの3D表示を開始できません。ブラウザのグラフィック設定を確認してください。素材の説明とコードは引き続き利用できます。', 'WebGL is unavailable. Check your browser’s graphics settings. Descriptions and code remain available.'));
  for (const id of ['export-glb', 'export-png']) $(id).disabled = true;
}
try {
  await loadRecords();
  fillSelect('context-venue', [['',tr('展示ステージ','Exhibition stage')], ...records.filter(r=>r.descriptor?.kind==='venue').map(r=>[r.id,local(r.descriptor.name)])]);
  text('asset-count', String(records.filter(r=>!r.error).length).padStart(2, '0')); renderRegistryCopy(); renderFilters(); renderCards();
  const first = records.find(r => r.id === params.get('asset')) || records.find(r => r.descriptor?.kind === 'venue' && !r.error) || records[0];
  if (first) await select(first, { initial: true });
  if (stage && !fixtureMode) {
    queueThumbnail(first); while (thumbBusy) await new Promise(resolve=>setTimeout(resolve,40));
    if (thumbStage) showcase = createShowcase($('hero-canvas'), thumbStage.renderer);
  }
  if (!first) { notice(tr('公開素材は準備中です。下部のセルフテストから閲覧機能を試せます。', 'Assets are being prepared. Try the viewer self-test at the bottom of this page.')); }
} catch (error) { notice(`${tr('素材一覧を読み込めませんでした', 'Could not load catalogue')}: ${error.message}`, true); }
window.addEventListener('pagehide', () => { thumbObserver?.disconnect(); showcase?.dispose(); stage?.dispose(); thumbStage?.dispose(); }, { once: true });
// A small deterministic inspection surface for the bridge and regression checks.
window.__assetKit = {
  records, get showcase() { return showcase; }, get thumbStage() { return thumbStage; }, get stage() { return stage; }, get composition() { return composition; }, get active() { return active; },
  async thumbnailData(id) { const r=records.find(r=>r.id===id); queueThumbnail(r); while(thumbBusy && !thumbnails.has(id)) await new Promise(resolve=>setTimeout(resolve,30)); return thumbnails.get(id); },
  thumbnail: id => { const r=records.find(r=>r.id===id); queueThumbnail(r); return thumbnails.get(id); },
  select: id => select(records.find(r => r.id === id)),
  code: sensor => sceneHTML(exportItems(), { sensor, lang, time: stage?.lightPreset || 'studio', playing: stage?.playing, view: currentView() }),
  async inspectAll() {
    const report = [];
    for (const record of records) {
      try { const instance = createRecord(record, defaults(record.safeDescriptor)); instance.update?.(1 / 60, .5); instance.dispose(); report.push({ id: record.id, loads: true, stats: record.stats, measured: record.measured, ms: record.createdMs, problems: record.problems }); }
      catch (error) { report.push({ id: record.id, loads: false, problems: [...record.problems, error.message] }); }
    }
    return report;
  },
  exportGLB: () => toGLB(stage.instance.object), snapshot: transparent => snapshot(stage, { transparent }),
};
