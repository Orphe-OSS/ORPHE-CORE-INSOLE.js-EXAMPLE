import { readFileSync } from 'node:fs';
import { parseHTML } from './common.mjs';
const { sdkMigration } = JSON.parse(readFileSync(new URL('./sanctioned.json', import.meta.url), 'utf8'));
const base = 'https://cdn.jsdelivr.net/gh/Orphe-OSS/ORPHE-CORE-INSOLE.js@';
const bundles = 'orphe-core-insole(?:-toolkit)?(?:\\.min)?\\.js';
const escape = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Only the explicitly reviewed release pair is equivalent; other hosts, paths and versions remain guarded.
export function sdkDistribution(text) {
  return text.replace(new RegExp(escape(base + sdkMigration.from + '/dist/browser/') + `(${bundles})(?=["'\\s]|$)`, 'g'), base + sdkMigration.to + '/dist/browser/$1');
}
export function toolkitMetadata(attrs) {
  if (!new RegExp('^' + escape(base + sdkMigration.to + '/dist/browser/') + 'orphe-core-insole-toolkit(?:\\.min)?\\.js$').test(sdkDistribution(attrs.src || ''))) return attrs;
  const copy = { ...attrs };
  for (const key of sdkMigration.attributes) delete copy[key];
  return copy;
}
export function siteDistribution(url) { return url === base + sdkMigration.to + '/dist/browser/orphe-core-insole-site.min.js'; }
export function retiredSite(file, texts) {
  return ['assets/js/site-kit.js', 'assets/js/site-analytics.js'].includes(file) && [...texts].some(([name,text]) => /\.html$/.test(name) && parseHTML(text).scripts.some(node => !node.body.trim() && (siteDistribution(node.attrs.src) || new RegExp('^' + escape(base + sdkMigration.to + '/dist/browser/') + 'orphe-core-insole-toolkit(?:\\.min)?\\.js$').test(node.attrs.src || ''))));
}
