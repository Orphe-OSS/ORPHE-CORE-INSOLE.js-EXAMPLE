import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { ROOT, names, parseArgs, readDriver, runDriver } from './runner.mjs';
import { compareResults } from './comparison.mjs';
import { writeSummary } from './compare.mjs';
try {
  const {options,rest}=parseArgs(process.argv.slice(2)),list=await names(rest);
  const tag='self-check-'+Date.now(),out=join(ROOT,'.replay-out',tag),reports=[];
  const fingerprint=()=>createHash('sha256').update(execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT})).update(execFileSync('git',['diff','HEAD','--',...list,'assets'],{cwd:ROOT})).digest('hex');
  const before=fingerprint();
  // Independent driver authors share this worktree. Notes and unrelated scenarios
  // cannot alter this job; fingerprint only runtime code and the selected inputs.
  const tracked=execFileSync('git',['ls-files','--cached','--others','--exclude-standard','--','scripts/replay'],{cwd:ROOT,encoding:'utf8'}).trim().split('\n').filter(Boolean);
  const selected=[];
  for(const name of list){const d=await readDriver(name);selected.push('scripts/replay/drivers/'+name+'.json');if(typeof d.scenario==='string')selected.push('scripts/replay/scenarios/'+d.scenario);}
  const inputs=[...new Set([...tracked.filter(p=>/^scripts\/replay\/[^/]+\.(mjs|js)$/.test(p)),...selected])].sort();
  const harnessFingerprint=()=>{const h=createHash('sha256');for(const p of inputs)h.update(p).update(readFileSync(join(ROOT,p)));return h.digest('hex');};
  const harnessBefore=harnessFingerprint();
  for(const name of list){process.stderr.write(name+' twice…\n');const driver=await readDriver(name);
    const base=await runDriver(name,{...options,tag:tag+'-a',out:join(out,name,'a')});
    const current=await runDriver(name,{...options,tag:tag+'-b',out:join(out,name,'b')});
    reports.push({name,clock:current.clock,...compareResults(base,current,driver,{exact:true}),base,current});}
  if(fingerprint()!==before||harnessFingerprint()!==harnessBefore)throw new Error('Source changed during self-check; rerun on a stable worktree');
  await writeSummary(reports,out,'Replay self-check');
  console.log(JSON.stringify({out,fingerprint:before,harnessFingerprint:harnessBefore,results:reports.map(({name,clock,equal,firstDifference})=>({name,clock,equal,firstDifference}))},null,2));
  if(reports.some(r=>!r.equal))process.exitCode=1;
}catch(e){console.error(e.message);process.exitCode=1;}
