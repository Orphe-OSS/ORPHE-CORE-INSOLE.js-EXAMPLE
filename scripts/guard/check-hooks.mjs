import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { existsSync, readFileSync } from 'node:fs';
import { safeHook, compareCode, guardScripts } from './scripts.mjs';
// Read-only field check; include modern examples outside the 29-example lane list.
const root=resolve(process.argv[2]??'.'), ref=process.argv[3]??'origin/develop';
const wanted=f=>/\.(?:m?js|html?)$/.test(f)&&!f.startsWith('scripts/');
// ls-files only lists what the index still has: add the files deleted since the reference, committed or not.
const deleted=execFileSync('git',['diff','--name-only','--diff-filter=D','-z',ref],{cwd:root,encoding:'utf8'}).split('\0').filter(Boolean);
const files=[...new Set([...execFileSync('git',['ls-files','-z'],{cwd:root,encoding:'utf8'}).split('\0'),...deleted])].filter(wanted);
let count=0;const changed=[],failures=[];
for(const file of files) {
  // Retired infrastructure can be absent; deleting a hooked game is still a failure.
  if(!existsSync(resolve(root,file))) {
    const before=execFileSync('git',['show',`${ref}:${file}`],{cwd:root,encoding:'utf8',maxBuffer:16*1024*1024});
    if(/\/\/\s*\[(site-kit|shell)\]\s*$/m.test(before)) failures.push(`${file}: file containing result hooks was deleted`);
    continue;
  }
  const after=readFileSync(resolve(root,file),'utf8');
  const hooks=after.split(/\r?\n/).map((code,i)=>({code,line:i+1})).filter(l=>/\/\/\s*\[(site-kit|shell)\]\s*$/.test(l.code));
  if(!hooks.length) continue;
  count+=hooks.length;changed.push(file);
  for(const hook of hooks) if(!safeHook(hook.code)) failures.push(`${file}:${hook.line}: hook expression is outside the read-only grammar`);
  const before=execFileSync('git',['show',`${ref}:${file}`],{cwd:root,encoding:'utf8',maxBuffer:16*1024*1024});
  if(/\.html?$/.test(file)) {
    // Use the same reviewed tag migration and inline-code checks as the main guard.
    // External files are checked separately by this loop and the asset guard.
    const snapshot=text=>({list:()=>[file],read:name=>name===file?Buffer.from(text):null});
    for(const issue of guardScripts(snapshot(before),snapshot(after),file)) failures.push(`${file}: ${issue.message}`);
  } else {
    const issue=compareCode(before,after);if(issue) failures.push(`${file}: ${issue}`);
  }
}
console.log(`${count} hook lines; ${changed.length} files; ${failures.length ? 'FAIL' : 'PASS'} (line grammar and additive file comparison against ${ref})`);
for(const issue of failures) console.log('- '+issue);
process.exitCode=failures.length?1:0;
