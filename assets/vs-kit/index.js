export const version = '0.1.0';
export const assets = [];
export const registryProblems = [];
const root = new URL('./', import.meta.url);
const partImports = {
  'characters/index.js': () => import('./characters/index.js'),
  'venues/index.js': () => import('./venues/index.js'),
  'props/index.js': () => import('./props/index.js'),
  'env/index.js': () => import('./env/index.js'),
};
function collect(module) {
  const candidates = [module.descriptor, module.default, module.assets, ...Object.values(module)];
  for (const value of candidates.flat()) {
    if (value && typeof value.id === 'string' && typeof value.create === 'function' && !get(value.id)) assets.push(value);
  }
}
try {
  const response = await fetch(new URL('core/manifest.json', root));
  if (!response.ok) throw new Error(`Manifest HTTP ${response.status}`);
  const manifest = await response.json();
  for (const part of manifest.parts || []) {
    try { if (partImports[part]) collect(await partImports[part]()); }
    catch (error) { registryProblems.push({ file: part, error: String(error.message) }); }
  }
  for (const entry of manifest.modules) {
    if (entry.id && get(entry.id)) continue;
    try { collect(await import(new URL(entry.file, root).href)); }
    catch (error) { registryProblems.push({ file: entry.file, error: String(error.message) }); }
  }
} catch (error) { registryProblems.push({ file: 'core/manifest.json', error: String(error.message) }); }
export function get(id) { return assets.find(asset => asset.id === id); }
export function byKind(kind) { return assets.filter(asset => asset.kind === kind); }
export function create(id, THREE, options = {}) {
  const descriptor = get(id);
  if (!descriptor) throw new Error(`Unknown asset: ${id}`);
  return descriptor.create(THREE, options);
}
