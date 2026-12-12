import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root=fileURLToPath(new URL('../..',import.meta.url));
test('CLI: HEAD snapshot passes, deliberately broken scratch copy fails for all three reasons, then cleanup',()=>{
  const scratch=mkdtempSync(join(tmpdir(),'ex-guard-integration-'));
  try {
    // Only read git objects; no branch, index, commit or working-tree mutations.
    const archive=execFileSync('git',['archive','--format=tar','HEAD','LIGHT','assets'],{cwd:root,maxBuffer:128*1024*1024});
    execFileSync('tar',['-xf','-','-C',scratch],{input:archive});
    const run=()=>spawnSync(process.execPath,['scripts/guard/guard.mjs','--base','HEAD','--root',scratch,'LIGHT'],{cwd:root,encoding:'utf8',maxBuffer:4*1024*1024});
    const clean=run(); assert.equal(clean.status,0,clean.stdout+clean.stderr);assert.match(clean.stdout,/LIGHT \| PASS \| PASS \| PASS/);
    const js=join(scratch,'LIGHT/sketch.js'),page=join(scratch,'LIGHT/index.html');
    const original=readFileSync(js,'utf8');assert.ok(original.includes('setLED(1, value)'));
    writeFileSync(js,original.replace('setLED(1, value)','setLED(0, value)'));
    const html=readFileSync(page,'utf8');assert.ok(/id="slider0"/.test(html));
    writeFileSync(page,html.replace('id="slider0"','id="renamed-slider0"').replace('</body>','<img src="https://new-third-party.invalid/image.png"></body>'));
    const broken=run();assert.equal(broken.status,1,broken.stdout+broken.stderr);
    assert.match(broken.stdout,/\[scripts\].*sketch.js.*expected/);
    assert.match(broken.stdout,/\[dom\].*removed\/renamed id #slider0/);
    assert.match(broken.stdout,/\[assets\].*new third-party URL: https:\/\/new-third-party.invalid/);
  } finally { rmSync(scratch,{recursive:true,force:true}); }
});
