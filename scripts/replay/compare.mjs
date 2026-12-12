import { execFileSync, spawn } from 'node:child_process';
import { mkdir, writeFile, copyFile, mkdtemp } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { ROOT, names, parseArgs, readDriver, runDriver } from './runner.mjs';
import { compareResults } from './comparison.mjs';

export async function materialize(ref,list) {
  const commit=execFileSync('git',['rev-parse','--verify',ref+'^{commit}'],{cwd:ROOT,encoding:'utf8'}).trim();
  // Independent migration sessions must not delete each other's active snapshots.
  await mkdir(join(ROOT,'.replay-base'),{recursive:true});
  const path=await mkdtemp(join(ROOT,'.replay-base',commit+'-')),rel=relative(ROOT,path);
  const candidates=[...new Set(['assets','catalog.json','play/playlist.json',...await Promise.all(list.map(async name=>(await readDriver(name,{variant:'base'})).url.split('/')[0]))])];
  const paths=candidates.filter(p=>{try{execFileSync('git',['cat-file','-e',commit+':'+p],{cwd:ROOT,stdio:'ignore'});return true;}catch{return false;}});
  const archive=spawn('git',['archive','--format=tar',commit,...paths],{cwd:ROOT,stdio:['ignore','pipe','pipe']});
  const tar=spawn('tar',['-xf','-','-C',path],{stdio:['pipe','ignore','pipe']});archive.stdout.pipe(tar.stdin);
  const wait=p=>new Promise((res,rej)=>{let err='';p.stderr.on('data',b=>err+=b);p.on('error',rej);p.on('close',code=>code===0?res():rej(new Error(err||'archive failed')));});
  await Promise.all([wait(archive),wait(tar)]);return {commit,prefix:rel+'/'};
}
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export async function writeSummary(reports,out,title) {
  await mkdir(out,{recursive:true});
  const heading=title==='Replay comparison'?'再生テストの比較 / Replay comparison':'再現性の確認 / Replay self-check';
  const label=r=>['partial','blocked'].includes(r.current.status)?r.current.status.toUpperCase():(r.equal?'PASS':'FAIL');
  const md=[`# ${title}`,'','| Driver | Clock | Result | First difference |','|---|---|---|---|',...reports.map(r=>`| ${r.name} | ${r.clock} | ${label(r)} | ${JSON.stringify(r.firstDifference||'—').replaceAll('|','\\|')} |`),'','Screenshots: [side-by-side report](./index.html). Screenshot pixels are review aids; only explicit canvas-hash probes are gates.',''];
  await writeFile(join(out,'summary.md'),md.join('\n'));
  await writeFile(join(out,'summary.json'),JSON.stringify(reports,null,2)+'\n');
  const img=(r,side,i)=>{const file=r[side].screenshots[i];if(!file)return '<p>画像なし / No screenshot</p>';return `<img loading="lazy" src="${escape(relative(out,join(r[side].out,file)))}" alt="${escape(r.name+' '+side+' '+file)}">`;};
  const sections=reports.map(r=>`<section><h2>${escape(r.name)} · ${label(r)}</h2><p>${escape(r.clock)}</p><pre>${escape(JSON.stringify(r.firstDifference||'Probes and writes match',null,2))}</pre>${Array.from({length:Math.max(r.base.screenshots.length,r.current.screenshots.length)},(_,i)=>`<div class="pair"><figure><figcaption>基準 / Base</figcaption>${img(r,'base',i)}</figure><figure><figcaption>変更後 / Current</figcaption>${img(r,'current',i)}</figure></div>`).join('')}</section>`).join('');
  await writeFile(join(out,'index.html'),`<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="robots" content="noindex"><link rel="icon" href="data:,"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(heading)}</title><style>
:root{--bg:#04060f;--bg-2:#0a0f1f;--ink:#f4f7ff;--soft:#c9d4ea;--mute:#9fb0d0;--line:rgba(255,255,255,.14);--line-2:rgba(255,255,255,.3);--panel:rgba(255,255,255,.04);--cyan:#22e3ff;--lime:#b6ff3c;--pink:#ff6b8f;--grad:linear-gradient(90deg,var(--cyan),var(--lime));--display:"Bebas Neue","Arial Narrow",Impact,sans-serif;--body:"Noto Sans JP","Hiragino Sans","Hiragino Kaku Gothic ProN","Yu Gothic UI",Meiryo,system-ui,sans-serif;--mono:"JetBrains Mono",ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.7 var(--body)}main{max-width:1440px;margin:auto;padding:40px 24px}h1{font-size:clamp(28px,4vw,48px);line-height:1.3}h2{color:var(--cyan)}section{border-top:1px solid var(--line);padding:28px 0}p,figcaption{color:var(--soft)}.pair{display:grid;grid-template-columns:1fr 1fr;gap:16px}figure{margin:12px 0;min-width:0}img{width:100%;border:1px solid var(--line)}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:14px/1.6 var(--mono);padding:16px;background:var(--bg-2)}a{color:var(--cyan);display:inline-block;min-height:44px;padding:8px}a:focus-visible{outline:2px solid var(--lime)}@media(max-width:700px){.pair{grid-template-columns:1fr}main{padding:24px 16px}}@media(prefers-reduced-motion:reduce){*{scroll-behavior:auto}}
</style><main><p>ORPHE · REPLAY / 模擬入力の比較</p><h1>${escape(heading)}</h1><p>同じ入力でページの反応を比べます。実機の動作確認ではありません。<br>Compare page responses to identical synthetic input. This is not hardware validation.</p><a href="summary.json">比較データ / JSON</a><a href="summary.md">PR用の要約 / Markdown</a>${sections}</main></html>`);
}
if(process.argv[1]?.endsWith('/compare.mjs')) {
  try {
    const {options,rest}=parseArgs(process.argv.slice(2));if(!options.base)throw new Error('--base <git-ref> is required');
    const list=await names(rest),snapshot=await materialize(options.base,list);
    const tag='compare-'+Date.now(),out=join(ROOT,'.replay-out',tag),reports=[];
    for(const name of list){process.stderr.write(name+' base/current…\n');const driver=await readDriver(name);
      const base=await runDriver(name,{...options,variant:'base',prefix:snapshot.prefix,tag:tag+'-base',out:join(out,name,'base')});
      const current=await runDriver(name,{...options,tag:tag+'-current',out:join(out,name,'current')});
      reports.push({name,clock:current.clock,commit:snapshot.commit,...compareResults(base,current,driver),base,current});}
    await writeSummary(reports,out,'Replay comparison');console.log(JSON.stringify({out,results:reports.map(({name,equal,firstDifference})=>({name,equal,firstDifference}))},null,2));if(reports.some(r=>!r.equal))process.exitCode=1;
  }catch(e){console.error(e.message);process.exitCode=1;}
}
