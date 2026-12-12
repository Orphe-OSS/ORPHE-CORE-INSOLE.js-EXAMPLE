#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url));
try {
  execFileSync(process.execPath, ['scripts/apply-site-kit.mjs', '--check'], { cwd: root, stdio: 'inherit' });
  for (const page of ['stats', 'privacy']) {
    const html = readFileSync(`${root}/${page}/index.html`, 'utf8');
    if (!html.includes(`src="../assets/js/site-kit.js" data-page="${page}"${page === 'privacy' ? ' data-feedback-position="top-right"' : ''} defer`)) throw new Error(`${page}: missing canonical kit tag`);
  }
  execFileSync(process.execPath, ['--test', 'scripts/site-kit/logic.test.mjs', 'scripts/site-kit/runtime.test.mjs', 'scripts/site-kit/report.test.mjs'], { cwd: root, stdio: 'inherit' });
} catch (error) { console.error(error.message); process.exitCode = 1; }
