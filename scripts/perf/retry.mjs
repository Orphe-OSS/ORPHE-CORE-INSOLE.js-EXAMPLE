import { readFile, readdir, mkdir, copyFile, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
const dir='.preview/perf';
let names=process.argv.slice(2);
if(!names.length){names=[];for(const file of await readdir(dir)){if(!file.startsWith('sweep-'))continue;const r=JSON.parse(await readFile(`${dir}/${file}`));if(!r.ok||!r.results?.perf?.replay?.devices?.some(d=>d.notifications))names.push(r.name);}}
await mkdir(`${dir}/attempts`,{recursive:true});
let failed=false;
for(const name of names){
  await copyFile(`${dir}/sweep-${name}.json`,`${dir}/attempts/${Date.now()}-${name}.json`).catch(()=>{});
  console.log('RETRY '+name);let log='';
  const code=await new Promise(resolve=>{const p=spawn(process.execPath,['scripts/perf/run.mjs',name,'renewal','60000'],{env:{...process.env,PERF_TAG:'sweep'},stdio:['ignore','pipe','pipe']});p.stdout.on('data',b=>log+=b);p.stderr.on('data',b=>log+=b);p.on('exit',resolve);});
  await writeFile(`.preview/perf-sweep-logs/${name}-retry.log`,log);console.log('DONE '+name+' '+code);
  if(code!==0)failed=true;
}
if(failed)process.exitCode=1;
