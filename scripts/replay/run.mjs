import { runCLI } from './runner.mjs';
try { await runCLI(process.argv.slice(2),'run'); } catch(e) { console.error(e.message); process.exitCode=1; }
