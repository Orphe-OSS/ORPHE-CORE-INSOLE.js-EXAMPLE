#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const catalog = JSON.parse(readFileSync(resolve(root, 'catalog.json'), 'utf8'));
// Keep page IDs equal to their directory names so game integrations need no catalog lookup.
const pages = new Map([['index.html', 'gallery'], ...catalog.entries.map(e => [e.links.demo, dirname(e.links.demo).replace(/[^a-z0-9-]/gi, '-')])]);
// The timer in this game occupies the bottom-right corner.
const positions = { 'GAME-HURDLE/index.html': 'bottom-left' };
// These pages have their own feedback button, so the kit's floating button would be a second one.
const ownFeedbackButton = new Set(['index.html']);
const tagPattern = /<script\b[^>]*\bsrc\s*=\s*(["'])[^"']*assets\/js\/site-(?:analytics|kit)\.js(?:[?#][^"']*)?\1[^>]*>\s*<\/script>/gi;
export function normalize(html, file, page) {
  const src = relative(dirname(file), 'assets/js/site-kit.js').replaceAll('\\', '/');
  const tag = `<script src="${src}" data-page="${page}"${positions[file] ? ` data-feedback-position="${positions[file]}"` : ''}${ownFeedbackButton.has(file) ? ' data-feedback="off"' : ''} defer></script>`;
  let found = false;
  const output = html.replace(tagPattern, () => { if (found) return ''; found = true; return tag; });
  if (found) return output.replace(tag + '\r\n', tag + '\n');
  if (!/<\/head>/i.test(output)) throw new Error(`Missing </head>: ${file}`);
  return output.replace(/<\/head>/i, `  ${tag}\n</head>`);
}
export function apply(check = false) {
  const missing = [];
  for (const [file, page] of pages) {
    const absolute = resolve(root, file), before = readFileSync(absolute, 'utf8'), after = normalize(before, file, page);
    if (before !== after) { missing.push(file); if (!check) writeFileSync(absolute, after); }
  }
  if (check && missing.length) throw new Error(`Run node scripts/apply-site-kit.mjs:\n${missing.join('\n')}`);
  console.log(`Site kit: ${pages.size} pages checked; ${missing.length} ${check ? 'need updates' : 'updated'}.`);
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { apply(process.argv.includes('--check')); } catch (error) { console.error(error.message); process.exitCode = 1; }
}
