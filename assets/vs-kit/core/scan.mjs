import { readdir, readFile, writeFile, access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root = fileURLToPath(new URL('../', import.meta.url));
const modules = [], parts = [];
async function walk(dir) {
  let entries;
  try { entries = await readdir(path.join(root, dir), { withFileTypes: true }); }
  catch (error) { if (error.code === 'ENOENT') return; throw error; }
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const file = `${dir}/${entry.name}`;
    if (entry.isDirectory()) { await walk(file); continue; }
    if (!/\.m?js$/.test(entry.name) || entry.name === 'index.js' || entry.name.startsWith('_')) continue;
    const source = await readFile(path.join(root, file), 'utf8');
    // Do not execute contributed code while scanning. Unknown IDs remain reviewable.
    if (!/export\s+(?:(?:const|let|var)\s+descriptor|default|\{[^}]*descriptor)/s.test(source)) continue;
    const id = source.match(/\bid\s*:\s*['"`]((?:character|venue|prop|env)-[a-z0-9-]+)['"`]/)?.[1] ?? source.match(/\bdefine\(\s*['"`]((?:character|venue|prop|env)-[a-z0-9-]+)['"`]/)?.[1] ?? null;
    // Public helper functions may have a default export without being assets.
    if (!id && !/export\s+(?:(?:const|let|var)\s+descriptor|\{[^}]*descriptor)/s.test(source)) continue;
    modules.push({ file, id });
  }
}
for (const part of ['characters', 'venues', 'props', 'env']) {
  await walk(part);
  try { await access(path.join(root, part, 'index.js')); parts.push(`${part}/index.js`); } catch { /* In-progress parts are optional. */ }
}
const manifest = { version: 1, parts, modules };
await writeFile(new URL('manifest.json', import.meta.url), JSON.stringify(manifest, null, 2) + '\n');
console.log(`Scanned ${modules.length} asset modules in ${parts.length} parts.`);
