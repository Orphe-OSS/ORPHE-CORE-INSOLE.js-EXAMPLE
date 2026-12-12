#!/usr/bin/env node
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('..', import.meta.url));
export const version = readFileSync(resolve(root, 'scripts/check-links.mjs'), 'utf8').match(/const EXPECTED_SDK_VERSION = '(v[^']+)';/)[1];
export const cdn = `https://cdn.jsdelivr.net/gh/Orphe-OSS/ORPHE-CORE-INSOLE.js@${version}/dist/browser/`;
const legacy = /<script\b[^>]*\bsrc\s*=\s*(["'])[^"']*assets\/js\/site-(?:analytics|kit)\.js(?:[?#][^"']*)?\1[^>]*>\s*<\/script>/gi;
const standalone = /<script\b[^>]*\bsrc\s*=\s*(["'])[^"']*\/orphe-core-insole-site(?:\.min)?\.js\1[^>]*>\s*<\/script>/gi;
const toolkit = /<script\b[^>]*\bsrc\s*=\s*(["'])[^"']*\/orphe-core-insole-toolkit(?:\.min)?\.js\1[^>]*>\s*<\/script>/gi;
const helper = /<script\b[^>]*\bsrc\s*=\s*(["'])[^"']*assets\/js\/site-feedback\.js\1[^>]*>\s*<\/script>/gi;
const supported = ['data-page', 'data-site', 'data-lang', 'data-feedback-button', 'data-feedback', 'data-feedback-position'];
function attr(tag, name) { return tag?.match(new RegExp(`\\b${name}\\s*=\\s*(["'])(.*?)\\1`, 'i'))?.[2]; }
function escape(value) { return value.replaceAll('&', '&amp;').replaceAll('"', '&quot;'); }
export function ownFeedback(html, file) {
  const shell = html.match(/<script\b[^>]*src=["'][^"']*example-shell\.js["'][^>]*>/i)?.[0];
  return /\bdata-site-feedback\b/.test(html) || ['index.html', 'play/index.html'].includes(file) || !!(shell && attr(shell, 'data-layout') !== 'dock');
}
export function normalize(html, file, page) {
  const previous = html.match(legacy)?.[0] || html.match(standalone)?.[0];
  const kit = html.match(toolkit)?.[0];
  const attrs = {};
  for (const key of supported) { const value = attr(previous, key) ?? attr(kit, key); if (value) attrs[key] = value; }
  // Preserve explicit IDs, including case, and the old loader's implicit basename IDs.
  attrs['data-page'] ||= page;
  if (['motion-basics/index.html', 'GAME-BOXING/index.html', 'POSE/index.html'].includes(file)) attrs['data-feedback-position'] = 'top-right';
  if (ownFeedback(html, file) || attrs['data-feedback'] === 'off') attrs['data-feedback-button'] = 'hidden';
  const attributes = supported.filter(key => attrs[key]).map(key => ` ${key}="${escape(attrs[key])}"`).join('');
  let output = html.replace(helper, '');
  if (kit) {
    output = output.replace(new RegExp('^[\\t ]*' + legacy.source + '[\\t ]*(?=\\r?$)', 'gmi'), '').replace(legacy, '').replace(standalone, '');
    output = output.replace(toolkit, tag => {
      for (const key of supported) tag = tag.replace(new RegExp(`\\s+${key}\\s*=\\s*(["']).*?\\1`, 'gi'), '');
      return tag.replace(/>\s*<\/script>$/, `${attributes}></script>`);
    });
  } else {
    const tag = `<script src="${cdn}orphe-core-insole-site.min.js"${attributes} defer></script>`;
    let found = false;
    output = output.replace(new RegExp(`${legacy.source}|${standalone.source.replaceAll('\\1', '\\2')}`, 'gi'), () => { if (found) return ''; found = true; return tag; });
    if (!found) {
      if (!/<\/head>/i.test(output)) throw new Error(`${file}: Missing </head>; the SDK site module tag cannot be added.`);
      output = output.replace(/<\/head>/i, `  ${tag}\n</head>`);
    }
  }
  // An existing page button still needs its presentation binding if the page
  // later adopts toolkit; only the SDK site provider is replaced in that move.
  if (/\bdata-site-feedback\b/.test(html) || (!kit && !ownFeedback(html, file))) {
    const src = relative(dirname(file), 'assets/js/site-feedback.js').replaceAll('\\', '/');
    output = output.replace(kit ? toolkit : standalone, tag => tag + `<script src="${src}" defer></script>`);
  }
  return output;
}
export function pageEntries() {
  const catalog = JSON.parse(readFileSync(resolve(root, 'catalog.json'), 'utf8'));
  const pages = new Map([['index.html', 'gallery'], ...catalog.entries.map(e => [e.links.demo, dirname(e.links.demo).replace(/[^a-z0-9-]/gi, '-')]), ['play/index.html', 'play'], ['stats/index.html', 'stats'], ['privacy/index.html', 'privacy']]);
  function walk(dir) {
    for (const entry of readdirSync(resolve(root, dir), { withFileTypes: true })) {
      if (entry.name.startsWith('.') || ['scripts', 'node_modules', 'vendor', 'fixtures', 'tests', '_merge-src'].includes(entry.name)) continue;
      const file = dir ? `${dir}/${entry.name}` : entry.name;
      if (entry.isDirectory()) walk(file);
      else if (entry.name.endsWith('.html') && entry.name !== 'test.html') {
        const html = readFileSync(resolve(root, file), 'utf8');
        if (!pages.has(file) && (html.match(legacy) || html.match(standalone) || html.match(toolkit))) {
          const basename = file.replace(/\/index\.html$/i, '').split('/').pop();
          pages.set(file, basename.replace(/[^a-z0-9-]/gi, '-'));
        }
      }
    }
  }
  walk('');
  return pages;
}
export function apply(check = false) {
  const changed = [], pages = pageEntries();
  for (const [file, page] of pages) {
    const absolute = resolve(root, file), before = readFileSync(absolute, 'utf8'), after = normalize(before, file, page);
    if (before !== after) { changed.push(file); if (!check) writeFileSync(absolute, after); }
  }
  if (check && changed.length) throw new Error(`Run node scripts/apply-site-kit.mjs:\n${changed.join('\n')}`);
  console.log(`SDK site module: ${pages.size} pages checked; ${changed.length} ${check ? 'need updates' : 'updated'}.`);
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { apply(process.argv.includes('--check')); } catch (error) { console.error(error.message); process.exitCode = 1; }
}
