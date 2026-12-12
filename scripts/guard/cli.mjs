import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { diskSnapshot, gitSnapshot, applyAllow } from './common.mjs';
import { guardScripts } from './scripts.mjs';
import { guardDOM } from './dom.mjs';
import { guardAssets } from './assets.mjs';
import { EXAMPLES } from '../audit/examples.mjs';
const ROOT=fileURLToPath(new URL('../..',import.meta.url));
export function run(kinds=['scripts','dom','assets'],argv=process.argv.slice(2)) {
  let ref,root=ROOT; const examples=[];
  for(let i=0;i<argv.length;i++) {
    const arg=argv[i];
    if(arg === '--base') ref=argv[++i];
    else if(arg === '--root') root=resolve(argv[++i]);
    else if(arg === '--lane') {
      const lanes=JSON.parse(readFileSync(resolve(ROOT,'scripts/audit/overrides.json'),'utf8')).lanes;
      const lane=lanes.find(l=>String(l.id) === argv[++i]);
      if(!lane) throw new Error('Unknown lane'); examples.push(...lane.examples);
    } else if(arg.startsWith('--')) throw new Error(`Unknown flag: ${arg}`);
    else examples.push(arg.replace(/\/$/,''));
  }
  if(!ref) throw new Error('Usage: node scripts/guard/guard.mjs --base <git-ref> [--root scratch-copy] [--lane 1|2|3|4|5] [EXAMPLE ...]');
  const selected=examples.length ? [...new Set(examples)] : EXAMPLES;
  if(selected.some(e=>!EXAMPLES.includes(e))) throw new Error(`Unknown example: ${selected.filter(e=>!EXAMPLES.includes(e)).join(', ')}`);
  const base=gitSnapshot(ROOT,ref),head=diskSnapshot(root);
  const allow=JSON.parse(readFileSync(resolve(ROOT,'scripts/guard/allow.json'),'utf8'));
  if(!Array.isArray(allow)) throw new Error('allow.json must be an array');
  const checks={scripts:guardScripts,dom:guardDOM,assets:guardAssets};
  console.log(`Base: \`${base.commit}\`; head: working tree. A WAIVED result requires review of allow.json.\n`);
  console.log(`| Example | ${kinds.join(' | ')} |\n|---|${kinds.map(()=>'---').join('|')}|`);
  const all=[];
  for(const example of selected) {
    const cells=[];
    for(const kind of kinds) {
      const issues=applyAllow(checks[kind](base,head,example),allow,base,head);
      all.push(...issues);
      cells.push(issues.some(e=>!e.waived) ? `FAIL (${issues.filter(e=>!e.waived).length})` : issues.length ? `WAIVED (${issues.length})` : 'PASS');
    }
    console.log(`| ${example} | ${cells.join(' | ')} |`);
  }
  if(all.length) console.log('\nDiagnostics (hash-of-diff = SHA-256 of canonical {file,before,after}; see UPDATE-SAFETY):');
  for(const item of all) console.log(`- ${item.waived ? 'WAIVED' : 'FAIL'} [${item.kind}] ${item.example} / ${item.file}: ${item.message}${item.waived ? ` — ${item.reason}` : ''}\n  hash-of-diff: ${item.hash}`);
  const failed=all.some(e=>!e.waived); process.exitCode=failed ? 1 : 0;
  return {failed,issues:all};
}
