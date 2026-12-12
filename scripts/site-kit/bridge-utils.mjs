import { basename } from 'node:path';
import { root } from '../apply-site-kit.mjs';
export const bridge = process.env.REPLAY_BRIDGE || 'http://127.0.0.1:4300';
export const bridgeRoot = process.env.REPLAY_ROOT || basename(root.replace(/\/$/, ''));
// Explicit opt-in for the preview host. No analytics endpoint is configured or contacted.
export const enableSite = `window.OrpheSite={q:[],push(){this.q.push([].slice.call(arguments))}};OrpheSite.push('configure',{enabled:true,analytics:false,feedback:{repo:'Orphe-OSS/ORPHE-CORE-INSOLE.js-EXAMPLE'},privacyUrl:'https://orphe-oss.github.io/ORPHE-CORE-INSOLE.js-EXAMPLE/privacy/'});`;
export const shadow = `document.querySelector('#orphe-site-kit').shadowRoot`;
export const inspect = `(()=>{
 const visible=b=>!!b&&b.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})&&!b.closest('dialog:not([open]),[hidden],[inert],[aria-hidden="true"]');
 const own=[...document.querySelectorAll('#feedback,[data-site-feedback],.shell-bar button[aria-label="不具合・要望"],.shell-bar button[aria-label="Feedback"]')].filter(visible);
 const headers=[...document.querySelectorAll('.orphe-toolkit-feedback')].filter(visible);
 const float=document.querySelector('#orphe-site-kit')?.shadowRoot?.querySelector('.orphe-sk-float');
 const floats=visible(float)?1:0;
 return {version:window.OrpheSite?.version,page:window.OrpheSite?.page,enabled:window.OrpheSite?.enabled,own:own.length,headers:headers.length,floats,entries:own.length+headers.length+floats,apiVisible:window.OrpheSite?.feedback.isVisible(),horizontal:document.documentElement.scrollWidth>innerWidth,buttons:[...document.querySelectorAll('button')].filter(b=>/不具合|Feedback/.test(b.textContent+' '+b.getAttribute('aria-label'))).map(b=>({id:b.id,cls:b.className,text:b.textContent.slice(0,40),visible:visible(b)}))};
})()`;
export async function run(options) {
 const response=await fetch(bridge+'/run',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({root:bridgeRoot,timeoutMs:90000,...options}),signal:AbortSignal.timeout(100000)});
 return response.json();
}
export const issues = logs => (logs||[]).filter(l=>/error|fail|warn/i.test(l));
