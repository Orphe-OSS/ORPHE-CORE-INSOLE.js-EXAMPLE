import { readFile } from 'node:fs/promises';
import { cdn } from '../apply-site-kit.mjs';
// A local release candidate can be tested without copying a browser implementation here.
export const sdkSource = process.env.ORPHE_SITE_BUNDLE
  ? await readFile(process.env.ORPHE_SITE_BUNDLE, 'utf8')
  : await fetch(cdn + 'orphe-core-insole-site.min.js').then(response => {
    if (!response.ok) throw new Error(`SDK HTTP ${response.status}; set ORPHE_SITE_BUNDLE to a local v0.6.0 standalone bundle before release.`);
    return response.text();
  });
