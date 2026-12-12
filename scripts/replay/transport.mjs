import { createServer } from 'node:http';
import { readFile, mkdir, stat, realpath } from 'node:fs/promises';
import { resolve, join, extname, dirname, sep } from 'node:path';
import { launch, sleep } from './cdp.mjs';
const MIME={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.mp3':'audio/mpeg','.wav':'audio/wav','.ttf':'font/ttf','.csv':'text/csv'};
export async function executeLocal(job,root) {
  const base=await realpath(root);
  const server=createServer(async(req,res)=>{try {
    const url=new URL(req.url,'http://local');let p=resolve(root,'.'+decodeURIComponent(url.pathname));
    if(p!==root&&!p.startsWith(root+sep))throw new Error('outside root');
    if((await stat(p)).isDirectory())p=join(p,'index.html');
    p=await realpath(p);if(!p.startsWith(base+sep))throw new Error('outside root');
    const b=await readFile(p);res.writeHead(200,{'content-type':MIME[extname(p)]||'application/octet-stream','cache-control':'no-store'});res.end(b);
  }catch{res.writeHead(404);res.end('Not found');}});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  let page;const out={ok:true,results:{},logs:[],shots:[]};
  try {
    page=await launch({width:job.viewport.w,height:job.viewport.h});
    await page.send('Page.addScriptToEvaluateOnNewDocument',{source:job.initSource});
    await page.goto(`http://127.0.0.1:${server.address().port}/${job.url}`,{waitMs:job.waitMs});
    const deadline=Date.now()+job.timeoutMs;
    for(const s of job.steps){if(Date.now()>deadline)throw new Error('Job timeout');
      if(s.eval!=null){const value=await page.eval(s.eval);if(s.as)out.results[s.as]=value;}
      else if(s.wait!=null)await sleep(s.wait);
      else if(s.waitFor){const start=Date.now();while(!await page.eval(`!!(${s.waitFor})`).catch(()=>false)){if(Date.now()-start>(s.timeout||10000))throw new Error('waitFor: '+s.waitFor);await sleep(100);}}
      else if(s.click)await page.clickSelector(s.click);
      else if(s.clickAt)await page.click(...s.clickAt);
      else if(s.key)await page.key(s.key,{type:s.type||'tap',holdMs:s.holdMs??40});
      else if(s.viewport)await page.setViewport(s.viewport.w,s.viewport.h,s.viewport.scale||1,!!s.viewport.mobile);
      else if(s.shot){const path=join(root,'.shots',s.shot);await mkdir(dirname(path),{recursive:true});await page.screenshot(path);out.shots.push('.shots/'+s.shot);}
      else throw new Error('Unsupported local step: '+JSON.stringify(s));
    }
  }catch(e){out.ok=false;out.error=e.message;}finally{if(page){out.logs=page.logs;await page.close();}await new Promise(r=>server.close(r));}
  return out;
}
