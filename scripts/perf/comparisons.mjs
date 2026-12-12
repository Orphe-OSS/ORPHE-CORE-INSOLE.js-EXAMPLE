import { spawn } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
const jobs=[
  ['GAME-BOXING','develop','develop'],['GAME-BOXING','final','final'],
  ['GAME-BOXING','before','before'],['GAME-BOXING','renewal','after'],
  ['GAME-HURDLE-2D-VS','develop','develop'],['GAME-HURDLE-2D-VS','renewal','renewal'],['GAME-HURDLE-2D-VS','final','final'],
  ['GAME-HURDLE-2D-VS','renewal','secondary-v5',{PERF_PRIMARY:'1'}],
  ['GAME-HURDLE-2D-VS','final','secondary-v6',{PERF_PRIMARY:'1'}],
  ['GAME-HURDLE-2D-VS','final','grouped-v6',{PERF_PRIMARY:'1',PERF_PATCH:'1'}],
  ['GAME-SHOOTING2','before','hand-before',{PERF_INPUT:'hand'}],['GAME-SHOOTING2','renewal','hand-after',{PERF_INPUT:'hand'}],
  ['GAME-SHOOTING2','renewal','stand',{PERF_INPUT:'stand'}]
];
let failed=false;
for(const [name,state,tag,env={}] of jobs){let log='';console.log('START '+tag+' '+name);
  const code=await new Promise(resolve=>{const p=spawn(process.execPath,['scripts/perf/run.mjs',name,state,'60000'],{env:{...process.env,...env,PERF_TAG:tag},stdio:['ignore','pipe','pipe']});p.stdout.on('data',b=>log+=b);p.stderr.on('data',b=>log+=b);p.on('exit',resolve);});
  await writeFile(`.preview/perf-${tag}-${name}.log`,log);console.log('DONE '+tag+' '+name+' '+code);
  if(code!==0)failed=true;
}
if(failed)process.exitCode=1;
