import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { readFileSync } from 'node:fs';
import { safeHook, compareCode } from './scripts.mjs';
// Read-only field check; include modern examples outside the 29-example lane list.
const root=resolve(process.argv[2]??'.'), ref=process.argv[3]??'origin/develop';
const files=execFileSync('git',['ls-files','-z'],{cwd:root,encoding:'utf8'}).split('\0').filter(f=>/\.(?:m?js|html?)$/.test(f)&&!f.startsWith('scripts/'));
let count=0;const changed=[],failures=[];
for(const file of files) {
  const after=readFileSync(resolve(root,file),'utf8');
  const hooks=after.split(/\r?\n/).map((code,i)=>({code,line:i+1})).filter(l=>/\/\/\s*\[(site-kit|shell)\]\s*$/.test(l.code));
  if(!hooks.length) continue;
  count+=hooks.length;changed.push(file);
  for(const hook of hooks) if(!safeHook(hook.code)) failures.push(`${file}:${hook.line}: hook expression is outside the read-only grammar`);
  const before=execFileSync('git',['show',`${ref}:${file}`],{cwd:root,encoding:'utf8',maxBuffer:16*1024*1024});
  const issue=compareCode(before,after);if(issue) failures.push(`${file}: ${issue}`);
}
console.log(`${count} hook lines; ${changed.length} files; ${failures.length ? 'FAIL' : 'PASS'} (line grammar and additive file comparison against ${ref})`);
for(const issue of failures) console.log('- '+issue);
process.exitCode=failures.length?1:0;
