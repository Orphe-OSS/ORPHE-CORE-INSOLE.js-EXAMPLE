import { writeFileSync } from 'node:fs';
import { enableSite, shadow, run, issues } from './bridge-utils.mjs';
const pages=['stats','privacy','motion-basics','GAME-SUPER-BOXING','ASSET-KIT'];
for(const page of pages) {
 const result=await run({url:page+'/index.html',viewport:{w:390,h:844,mobile:true},initSource:enableSite,steps:[{wait:800},{shot:'adopt-collision-'+page.toLowerCase()+'.png'},{eval:`(()=>{const f=${shadow}.querySelector('.orphe-sk-float');if(!f||!OrpheSite.feedback.isVisible())return {visible:false,hits:[]};const r=f.getBoundingClientRect();const hits=[...document.querySelectorAll('button,a,input,select,textarea,[role=button]')].filter(e=>{const q=e.getBoundingClientRect();return e.checkVisibility()&&q.width>0&&q.height>0&&q.right>r.left&&q.left<r.right&&q.bottom>r.top&&q.top<r.bottom;}).map(e=>({id:e.id,text:e.textContent.slice(0,55)}));return {visible:true,hits,height:r.height}})()`,as:'check'}]});
 writeFileSync('.shots/adopt-collision-'+page.toLowerCase()+'.json',JSON.stringify(result,null,2));
 console.log(JSON.stringify({page,...result.results,error:result.error,issues:issues(result.logs)}));if(!result.ok||result.results.check.hits.length)process.exitCode=1;
}
