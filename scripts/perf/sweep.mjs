import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
const root=new URL('../../',import.meta.url);
const catalog=JSON.parse(await readFile(new URL('catalog.json',root),'utf8'));
const list=catalog.entries.filter(e=>e.device_count>0).map(e=>e.path.replace(/\/$/,''));
const workers=Number(process.env.PERF_WORKERS||3);
if(!Number.isInteger(workers)||workers<1||workers>4)throw new Error('PERF_WORKERS must be between 1 and 4.');
await mkdir(new URL('.preview/perf-sweep-logs/',root),{recursive:true});
let next=0;
const failed=[];
async function worker(){while(next<list.length){const name=list[next++];let log='';
  console.log('START '+name);
  const code=await new Promise(resolve=>{const p=spawn(process.execPath,['scripts/perf/run.mjs',name,'renewal','60000'],{cwd:root,env:{...process.env,PERF_TAG:'sweep'},stdio:['ignore','pipe','pipe']});p.stdout.on('data',b=>log+=b);p.stderr.on('data',b=>log+=b);p.on('exit',resolve);});
  await writeFile(new URL(`.preview/perf-sweep-logs/${name}.log`,root),log);
  console.log('DONE '+name+' '+code);
  if(code!==0)failed.push(name);
}}
await Promise.all(Array.from({length:workers},worker));
if(failed.length){console.error('Incomplete or errored runs: '+failed.join(', '));process.exitCode=1;}
