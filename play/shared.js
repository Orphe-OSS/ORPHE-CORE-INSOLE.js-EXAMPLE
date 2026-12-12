// Shared by the two owned entry pages; no sensor or analytics implementation lives here.
export const LANGUAGE_KEY = 'orphe-core-insole-examples-language';
export const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const pick = (value, lang) => value?.[lang] ?? value?.ja ?? '';
export function initialLanguage() {
  const query = new URLSearchParams(location.search).get('lang');
  if (query === 'ja' || query === 'en') return query;
  try { if (['ja', 'en'].includes(localStorage.getItem(LANGUAGE_KEY))) return localStorage.getItem(LANGUAGE_KEY); } catch { /* Storage is optional. */ }
  return 'ja';
}
export function language(lang) {
  document.documentElement.lang = lang;
  document.documentElement.dataset.lang = lang;
  document.querySelectorAll('[data-ja][data-en]').forEach(el => { el.textContent = el.dataset[lang]; });
  document.querySelectorAll('[data-door]').forEach(el => {
    const url = new URL(el.href); url.searchParams.set('lang', lang); el.href = url.href;
  });
  const toggle = document.querySelector('#languageToggle');
  toggle.textContent = lang === 'ja' ? 'English' : '日本語';
  toggle.lang = lang === 'ja' ? 'en' : 'ja';
  try { localStorage.setItem(LANGUAGE_KEY, lang); } catch { /* No persistence is needed to browse. */ }
}
export function siteCall(fn) {
  try { if (window.OrpheSite) return fn(window.OrpheSite); } catch { /* The kit must never block navigation. */ }
}
// Send only stable IDs, choices and count buckets; never search text or sensor data.
export function track(name, props = {}) {
  siteCall(site => {
    if (typeof site.track === 'function') site.track(name, props);
    else if (typeof site.push === 'function') site.push('track', name, props);
  });
}
export const countBucket = count => count === 0 ? '0' : count < 10 ? '1-9' : count < 25 ? '10-24' : '25-plus';
export function inputCheck(meta, lang) {
  const labels = {
    complete: ['キーで開始・終了を確認', 'Keyboard start / finish checked'],
    pointer: ['マウスで開始・終了を確認', 'Mouse start / finish checked'],
    sound: ['キーの反応を確認・終了なし', 'Key response checked; no finish'],
    partial: ['入力を確認・終了は未確認', 'Input checked; finish unverified'],
    pending: ['デバイスなし操作は未確認', 'No-device operation unverified']
  };
  return (labels[meta?.noDeviceCheck] || labels.pending)[lang === 'en' ? 1 : 0];
}
export function bindFeedback(lang) {
  const button = document.querySelector('#feedback');
  button?.addEventListener('click', () => {
    let opened = false;
    siteCall(site => { if (site.feedback?.open) { site.feedback.open({kind:'bug'}); opened = true; } });
    if (!opened) document.querySelector('#feedbackStatus').textContent = lang() === 'ja'
      ? '報告フォームは準備中です。少し待ってから、もう一度お試しください。'
      : 'The feedback form is not ready yet. Please try again shortly.';
  });
}
export async function readJSON(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Could not load ' + url);
  return response.json();
}
export function isPublic(entry) {
  return entry.type !== 'internal-test' && entry.public_navigation !== 'hidden' && ['public','public-candidate'].includes(entry.status);
}
export function verification(entry, lang) {
  const flags = entry.validation || [];
  if (flags.some(v => ['owner-real-device-check','owner-real-device-validation','real-device-validated'].includes(v))) return lang === 'ja' ? '実機確認済み' : 'Device checked';
  if (flags.includes('device-verified-connect-stream')) return lang === 'ja' ? '接続・受信を実機確認' : 'Connection / stream checked';
  return lang === 'ja' ? '実機確認待ち' : 'Device check pending';
}
export const levels = {ja:{beginner:'初級',intermediate:'中級',advanced:'上級'},en:{beginner:'Beginner',intermediate:'Intermediate',advanced:'Advanced'}};
const wearLabels = {
  shoe:['靴につける','On shoes'], hand:['手に持つ','In hands'], insole:['靴の中','Inside shoes'],
  'shoe-or-hand':['足 / 手','Feet / hands'], 'shoe-or-thigh':['足の甲 / 太もも','Instep / thigh'], none:['装着なし','No mounting'], unknown:['装着位置は未確認','Mounting not documented']
};
const spaceLabels = {
  standing:['立って動かす','Standing'],stepping:['その場で足踏み','Step in place'],jumping:['その場でジャンプ','Jump in place'],
  'seated-hand':['座って手を動かせます','Seated hand movement'],'seated-swing':['座って腕を振れます','Seated arm movement'],seated:['いすに座る','Seated'],swinging:['腕・足を振れる場所','Room to swing'],kicking:['足を振れる場所','Room to kick'],screen:['画面の前で','At your screen'],unknown:['必要な空間は未確認','Space not documented']
};
export const wearLabel = (key, lang) => (wearLabels[key] || wearLabels.unknown)[lang === 'en' ? 1 : 0];
export const spaceLabel = (key, lang) => (spaceLabels[key] || spaceLabels.unknown)[lang === 'en' ? 1 : 0];
export const withoutDevice = meta => !!meta?.modes?.some(m => ['keyboard','pointer','touch'].includes(m));
export function deviceLabel(entry, meta, lang) {
  if (meta?.requirements) return Object.entries(meta.requirements).map(([kind, count]) => count.min == null ? `${kind.toUpperCase()} ${lang==='ja'?'最大':'up to '}${count.max}${lang==='ja'?' 個・最少未確認':'; minimum unverified'}` : `${kind.toUpperCase()} ${count.min === count.max ? count.min : count.min + '–' + count.max}${lang==='ja'?(kind==='insole'?' 枚':' 個'):''}`).join(' / ');
  return `${{core:'CORE',insole:'INSOLE',both:'CORE / INSOLE'}[entry.device] || 'CORE'} ×${entry.device_count || entry.devices || 1}`;
}
export function imageMarkup(entry, meta, prefix = '', eager = false) {
  const src = meta?.thumbnail || entry.thumbnail;
  if (!src) return '<span class="thumb-fallback" aria-hidden="true">ORPHE<br>EXPERIMENT</span>';
  const img = `<img src="${esc(prefix + src)}" alt="" width="640" height="400" loading="${eager ? 'eager' : 'lazy'}" decoding="async">`;
  return meta?.still_thumbnail ? `<picture><source media="(prefers-reduced-motion: reduce)" srcset="${esc(prefix + meta.still_thumbnail)}">${img}</picture>` : img;
}
