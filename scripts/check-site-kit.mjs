#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url));
try {
  execFileSync(process.execPath, ['scripts/apply-site-kit.mjs', '--check'], { cwd: root, stdio: 'inherit' });
  execFileSync(process.execPath, ['--test', 'scripts/site-kit/logic.test.mjs', 'scripts/site-kit/runtime.test.mjs', 'scripts/site-kit/report.test.mjs'], { cwd: root, stdio: 'inherit' });
} catch (error) { console.error(error.message); process.exitCode = 1; }
