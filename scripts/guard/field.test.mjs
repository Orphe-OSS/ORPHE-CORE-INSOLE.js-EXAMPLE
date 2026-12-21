import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { guardScripts, compareCode, safeHook } from './scripts.mjs';
import { guardDOM } from './dom.mjs';
import { guardAssets, guardSharedAssets } from './assets.mjs';
import { loadedURLs, scriptLoads } from './loads.mjs';
import { sanctioned } from './sanctioned.mjs';
import { parseHTML } from './common.mjs';
const snapshot=files=>({list:p=>Object.keys(files).filter(f=>f===p||f.startsWith(p+'/')),read:f=>f in files?Buffer.from(files[f]):null});
const page=(body,head='')=>`<html><head>${head}</head><body>${body}</body></html>`;
const script=src=>`<script src="${src}"></script>`;
const shell='<script src="../assets/js/example-shell.js" data-example="LIGHT" data-layout="stack" defer></script>';
const kit='<script src="../assets/js/site-kit.js" data-page="LIGHT" defer></script>';
const legacy=script('../assets/js/site-analytics.js');
const baseHTML=page('<div id="anchor"></div>'+script('first.js')+'<script>const score = 3;</script>'+script('last.js'),legacy);
const fixture={'LIGHT/index.html':baseHTML,'LIGHT/first.js':'const first = true;','LIGHT/last.js':'const last = true;','assets/js/site-analytics.js':'const analytics = true;'};
const check=(guard,html,extra={})=>guard(snapshot(fixture),snapshot({...fixture,'LIGHT/index.html':html,...extra}),'LIGHT');
const hook='try { window.OrpheSite && OrpheSite.result({ metrics: { score } }); } catch (_) {} // [site-kit]';

test('exact sanctioned infrastructure shapes',()=>{
 for(const html of [shell,kit,'<link rel="stylesheet" href="../assets/css/example-shell.css">','<link rel="stylesheet" href="./shell.css">','<link rel="stylesheet" href="skins/extra.css">']) assert.ok(sanctioned(parseHTML(html).nodes[0]),html);
 for(const html of [shell.replace(' defer',''),shell.replace(' defer',' async'),shell.replace('defer','defer type="module"'),shell.replace('example-shell.js','example-shell-v2.js'),shell.replace('../assets/','/assets/'),shell.replace('></script>','>run();</script>'),shell.replace(' defer',' defer src="other.js"'),kit.replace(' defer',''),legacy,'<script>'+hook+'</script>','<link rel="stylesheet" href="../shell.css">','<link rel="stylesheet" href="//evil.test/shell.css">','<link rel="stylesheet" href="./shell.css" onload="run()">']) assert.equal(sanctioned(parseHTML(html).nodes[0]),null,html);
});
test('infrastructure insertion preserves scripts and synchronous anchors',()=>{
 const html=baseHTML.replace('</head>',shell+'<link rel="stylesheet" href="../assets/css/example-shell.css"><link rel="stylesheet" href="./shell.css"></head>');
 for(const guard of [guardScripts,guardDOM,guardAssets]) assert.deepEqual(check(guard,html,{'assets/js/example-shell.js':'window.OrpheShell = {};'}),[]);
});
test('only infrastructure entry file is exempt, not its newly imported dependency',()=>{
 const issues=check(guardScripts,baseHTML.replace('</head>',shell+'</head>'),{'assets/js/example-shell.js':"import './unexpected.js';",'assets/js/unexpected.js':'run();'});
 assert.ok(issues.some(i=>i.file==='assets/js/unexpected.js'));
});
test('non-deferred/path-lookalike/inline loaders fail without a cascade',()=>{
 for(const tag of [shell.replace(' defer',''),shell.replace('example-shell.js','example-shell-other.js'),'<script>'+hook+'</script>']) {
  const issues=check(guardScripts,baseHTML.replace('</head>',tag+'</head>'));
  assert.equal(issues.length,1,JSON.stringify(issues));assert.match(issues[0].message,/new script.*unsanctioned/);
 }
});
test('legacy analytics exact in-place replacement passes',()=>{
 for(const guard of [guardScripts,guardDOM,guardAssets]) assert.deepEqual(check(guard,baseHTML.replace(legacy,kit),{'assets/js/site-kit.js':'window.OrpheSite = {};'}),[]);
});
test('legacy deletion/modified shape/replacement moved among scripts must fail',()=>{
 for(const html of [baseHTML.replace(legacy,''),baseHTML.replace(legacy,kit.replace(' defer','')),baseHTML.replace(legacy,'').replace(script('last.js'),script('last.js')+kit)]) assert.ok(check(guardScripts,html).length,html);
 const changedBase=baseHTML.replace(legacy,legacy.replace('src=','data-old="yes" src='));
 assert.ok(guardScripts(snapshot({...fixture,'LIGHT/index.html':changedBase}),snapshot({...fixture,'LIGHT/index.html':baseHTML.replace(legacy,kit)}),'LIGHT').length);
});
test('legacy replacement moved across DOM anchor fails precisely',()=>{
 const html=baseHTML.replace(legacy,'').replace('<div id="anchor"></div>','<div id="anchor"></div>'+kit);
 assert.ok(check(guardDOM,html).some(i=>/crossed DOM anchor/.test(i.message)));
});
test('standalone kit tag addition does not excuse deleting another script',()=>{
 const issues=check(guardScripts,baseHTML.replace(legacy,legacy+kit).replace(script('first.js'),''));
 assert.equal(issues.length,1);assert.match(issues[0].message,/first.js.*removed/);
});
test('script deletion produces one precise finding',()=>{
 const issues=check(guardScripts,baseHTML.replace(script('first.js'),''));
 assert.equal(issues.length,1);assert.match(issues[0].message,/first.js.*removed/);
});
test('unsanctioned insertion produces one precise finding',()=>{
 const issues=check(guardScripts,baseHTML.replace(script('first.js'),script('new.js')+script('first.js')));
 assert.equal(issues.length,1);assert.match(issues[0].message,/new script.*new.js/);
});
test('real reorder identifies two scripts without pretending they were edited',()=>{
 const html=baseHTML.replace(script('first.js'),'REPLACE').replace(script('last.js'),script('first.js')).replace('REPLACE',script('last.js'));
 const issues=check(guardScripts,html);assert.equal(issues.length,3);assert.ok(issues.every(i=>/relative order changed/.test(i.message)));
});
test('inline content change is reported as a change, not an index cascade',()=>{
 const issues=check(guardScripts,baseHTML.replace('score = 3','score = 4').replace('</head>',shell+'</head>'));
 assert.equal(issues.length,1);assert.match(issues[0].message,/inline script.*expected/);
});
test('normalised source identity tolerates a leading ./ but retains query versions',()=>{
 assert.deepEqual(check(guardScripts,baseHTML.replace('src="first.js"','src="./first.js"')),[]);
 assert.ok(check(guardScripts,baseHTML.replace('src="first.js"','src="first.js?v=2"')).some(i=>/attributes\/src changed/.test(i.message)));
});
test('duplicate src occurrences stay protected when one is removed',()=>{
 const before={...fixture,'LIGHT/index.html':baseHTML.replace(script('first.js'),script('first.js')+script('first.js'))};
 const issues=guardScripts(snapshot(before),snapshot(fixture),'LIGHT');assert.equal(issues.length,1);assert.match(issues[0].message,/removed/);
});
test('moved synchronous inline script is checked against its actual DOM anchor',()=>{
 const html=baseHTML.replace('<div id="anchor"></div>','').replace('</body>','<div id="anchor"></div></body>').replace('</head>',shell+'</head>');
 assert.equal(check(guardDOM,html).filter(i=>/crossed DOM anchor/.test(i.message)).length,3);
});
test('inline defer is not treated as deferred execution',()=>{
 const before={'LIGHT/index.html':page('<div id="anchor"></div><script defer>run();</script>')};
 const after={'LIGHT/index.html':page('<script defer>run();</script><div id="anchor"></div>')};
 assert.ok(guardDOM(snapshot(before),snapshot(after),'LIGHT').some(i=>/crossed DOM anchor/.test(i.message)));
});
test('CSS/script crossing is still rejected with infrastructure inserted',()=>{
 const css='<link rel="stylesheet" href="style.css">';
 const before={...fixture,'LIGHT/index.html':baseHTML.replace(legacy,css+legacy)};
 const after={...fixture,'LIGHT/index.html':baseHTML.replace(legacy,legacy+css+shell)};
 assert.ok(guardDOM(snapshot(before),snapshot(after),'LIGHT').some(i=>/load order changed/.test(i.message)));
});
test('lookalike shared CSS addition is unsanctioned',()=>assert.ok(check(guardDOM,baseHTML.replace('</head>','<link rel="stylesheet" href="../assets/css/other.css"></head>')).some(i=>/stylesheet.*unsanctioned/.test(i.message))));
test('infrastructure-only insertion does not alter structural skeleton',()=>{
 const before={...fixture,'LIGHT/first.js':'document.querySelector(selector);'};
 const after={...before,'LIGHT/index.html':baseHTML.replace('</head>',shell+'</head>')};
 assert.deepEqual(guardDOM(snapshot(before),snapshot(after),'LIGHT'),[]);
});

const hooks=JSON.parse(readFileSync(new URL('./fixtures/results-hooks.json',import.meta.url),'utf8'));
test('all 58 real game-results hook lines parse and are purely additive',()=>{
 assert.equal(hooks.length,58);
 for(const h of hooks) {
  assert.equal(safeHook(h.code),true,`${h.file}:${h.line}`);
  assert.equal(compareCode('function finish() {\n  done();\n}',`function finish() {\n${h.code}\n  done();\n}`),null,`${h.file}:${h.line}`);
 }
});
for(const expression of ['score = 2','score += 1','++score','score++','state.score = 1','reset()','Math.round(score)','new Date()','await state','delete state.score','(()=>score)()','`value${reset()}`']) test(`hook rejects effectful argument: ${expression}`,()=>assert.equal(safeHook(hook.replace('{ score }',`{ score: ${expression} }`)),false));
for(const statement of ['return;','await done();','break;','continue;','score = 0;','reset();','window.OrpheSite.result({}); window.OrpheSite.track("x");']) test(`hook rejects extra/unsafe statement: ${statement}`,()=>assert.equal(safeHook(`try { ${statement} } catch (_) {} // [site-kit]`),false));
test('hook rejects catch/finally effects, mismatched marker and dangerous method chains',()=>{
 for(const line of [hook.replace('catch (_) {}','catch (_) { reset(); }'),hook.replace('catch (_) {}','catch (_) {} finally { reset(); }'),hook.replace('[site-kit]','[shell]'),hook.replace('.result(','.constructor('),hook.replace('.result(','.result.call('),hook.replace('window.OrpheSite && ','')]) assert.equal(safeHook(line),false,line);
});
test('read-only conditions, optional properties, arithmetic, shorthand and spread parse',()=>{
 assert.ok(safeHook("try { window.OrpheSite && state?.active && OrpheSite.result({ outcome: score > 0 ? 'win' : 'lose', metrics: { score: score / 1000, ...(p ? { rank } : {}) } }); } catch (_) {} // [site-kit]"));
 assert.ok(safeHook('try { window.OrpheShell && OrpheShell.play(true); } catch (_) {} // [shell]'));
});
test('new hook cannot replace an original line or edit another approved hook',()=>{
 assert.ok(compareCode('score++;\ndone();',hook+'\ndone();'));
 assert.ok(compareCode(hook,hook.replace('{ score }','{ score: 2 }')));
});
test('hook cannot capture unbraced if/else/while/for/do bodies or labels',()=>{
 for(const before of ['if (ok)\nrun();','if(ok) run(); else\nrun();','while(ok)\nrun();','for(;;)\nrun();','do\nrun();\nwhile(ok);','label:\nrun();']) assert.ok(compareCode(before,before.replace('\nrun();','\n'+hook+'\nrun();')),before);
});
test('hook accepted after a return-regex helper; literal ranges stay correct',()=>{
 const before='function csvCell(value) { return /[",\\r\\n]/.test(value); }\nfunction done() {\nanchor.click();\nanchor.remove();\n}';
 assert.equal(compareCode(before,before.replace('anchor.remove();',hook+'\nanchor.remove();')),null);
});
test('hook cannot disable a function-level strict directive',()=>assert.ok(compareCode('function f() {\n"use strict";\n}',`function f() {\n${hook}\n"use strict";\n}`)));

for(const tag of ['script src','img src','audio src','video src','source src','iframe src','video poster','object data']) test(`network ${tag} is a load`,()=>{
 const [name,attr]=tag.split(' ');assert.deepEqual(loadedURLs('x.html',`<${name} ${attr}="https://third.test/a"></${name}>`),['https://third.test/a']);
});
for(const rel of ['stylesheet','preload','modulepreload','icon','shortcut icon']) test(`link ${rel} is a load`,()=>assert.deepEqual(loadedURLs('x.html',`<link rel="${rel}" href="//third.test/a">`),['//third.test/a']));
test('namespaces, navigation, documentation strings, comments and text are not loads',()=>{
 const html='<svg xmlns="http://www.w3.org/2000/svg"></svg><a href="https://github.com/Orphe-OSS/ORPHE-CORE-INSOLE.js-EXAMPLE/">https://text.test</a><!-- <img src="https://comment.test"> -->';
 assert.deepEqual(loadedURLs('x.html',html),[]);
 assert.deepEqual(scriptLoads("// fetch('https://comment.test')\n/* new Audio('https://comment.test') */\nconst docs = \"fetch('https://text.test')\";\nconst ns = 'http://www.w3.org/2000/svg';\nlink('source', 'https://github.com/org/repo/');"),[]);
 assert.deepEqual(loadedURLs('x.css','/* url(https://comment.test) */ .text:before {content:"url(https://text.test)"}'),[]);
});
for(const call of ['fetch','WebSocket','Audio','import','loadSound','loadImage','loadFont','loadJSON','loadModel','loadShader','navigator.sendBeacon','new Worker','new EventSource']) test(`${call} URL is a load`,()=>assert.deepEqual(scriptLoads(`${call}('https://third.test/a')`),['https://third.test/a']));
test('XHR .open URL is a load, window.open navigation is not',()=>{
 assert.deepEqual(scriptLoads("const req = new XMLHttpRequest(); req.open('POST','https://third.test/api'); window.open('https://nav.test');"),['https://third.test/api']);
});
test('string aliases, concatenation, static template and escaped URLs resolve',()=>{
 assert.deepEqual(scriptLoads("const root = 'https://' + 'third.test/'; fetch(root + 'api'); loadImage(`https://third.test/image`); new Audio('https:\\x2f\\x2fthird.test/sound');"),['https://third.test/api','https://third.test/image','https://third.test/sound']);
});
test('CSS URL/import, inline style and HTML entity URLs are loads',()=>{
 assert.deepEqual(loadedURLs('x.css',"@import '//third.test/base.css'; @import url('https://third.test/theme.css'); .a {background:url(https\\3a //third.test/image.png)}"),['//third.test/base.css','https://third.test/theme.css','https://third.test/image.png']);
 assert.deepEqual(loadedURLs('x.html','<div style="background:url(https:&#47;&#47;third.test/a)"></div>'),['https://third.test/a']);
});
test('old text URL cannot authorize a new load of that URL',()=>{
 const before={'LIGHT/index.html':'<a href="https://third.test/a">Docs</a>'};
 const after={'LIGHT/index.html':before['LIGHT/index.html']+'<img src="https://third.test/a">'};
 assert.equal(guardAssets(snapshot(before),snapshot(after),'LIGHT').filter(i=>/new third-party/.test(i.message)).length,1);
});
test('shared network additions are reported once under shared lane ownership',()=>{
 const a=snapshot({'LIGHT/index.html':script('../assets/shared.js'),'PRONATION/index.html':script('../assets/shared.js'),'assets/shared.js':''});
 const b=snapshot({'LIGHT/index.html':script('../assets/shared.js'),'PRONATION/index.html':script('../assets/shared.js'),'assets/shared.js':"fetch('https://third.test/a');"});
 for(const ex of ['LIGHT','PRONATION']) assert.deepEqual(guardAssets(a,b,ex,{includeShared:false}),[]);
 const issues=guardSharedAssets(a,b,['LIGHT','PRONATION']);assert.equal(issues.length,1);assert.equal(issues[0].example,'[shared]');
});
test('new shell file still receives shared URL checks',()=>{
 const a=snapshot(fixture),b=snapshot({...fixture,'LIGHT/index.html':baseHTML.replace('</head>',shell+'</head>'),'assets/js/example-shell.js':"fetch('https://third.test/track');"});
 assert.equal(guardSharedAssets(a,b,['LIGHT']).length,1);
});
test('same-origin loads remain allowed',()=>assert.deepEqual(check(guardAssets,baseHTML+'<img src="https://orphe-oss.github.io/image.png">'),[]));
for(const name of ['LIGHT','PRONATION','GAME-PINGPONG']) test(`real reduced pilot regression: ${name}`,()=>{
 const before=readFileSync(new URL(`./fixtures/pilots/${name}.base.html`,import.meta.url),'utf8');
 const after=readFileSync(new URL(`./fixtures/pilots/${name}.head.html`,import.meta.url),'utf8');
 const a=snapshot({[name+'/index.html']:before}),b=snapshot({[name+'/index.html']:after});
 assert.deepEqual(guardScripts(a,b,name),[]);assert.deepEqual(guardAssets(a,b,name),[]);
 const dom=guardDOM(a,b,name);
 assert.equal(dom.length,name==='PRONATION'?1:0,JSON.stringify(dom));
 if(name==='PRONATION') assert.match(dom[0].message,/DOM contract lost: <div>.*container/);
});

test('legacy analytics load migrated to kit is not a new third-party URL',()=>{
 const a=snapshot({...fixture,'assets/js/site-analytics.js':"fetch('https://existing.test/count');"});
 const b=snapshot({...fixture,'LIGHT/index.html':baseHTML.replace(legacy,kit),'assets/js/site-kit.js':"fetch('https://existing.test/count');"});
 assert.deepEqual(guardSharedAssets(a,b,['LIGHT']),[]);
});
test('an unreachable preexisting file does not authorize a new network load',()=>{
 const unused={'assets/js/example-shell.js':"fetch('https://third.test/a');"};
 const a=snapshot({...fixture,...unused}),b=snapshot({...fixture,...unused,'LIGHT/index.html':baseHTML.replace('</head>',shell+'</head>')});
 assert.equal(guardSharedAssets(a,b,['LIGHT']).length,1);
});
test('infrastructure DOM selectors are not example-owned contracts',()=>{
 const before={...fixture,'LIGHT/index.html':baseHTML.replace('</head>',shell+'</head>'),'assets/js/example-shell.js':"document.querySelector(shellSelector);"};
 const after={...before,'LIGHT/index.html':before['LIGHT/index.html'].replace('<body>','<body><header>New shell header</header>')};
 assert.deepEqual(guardDOM(snapshot(before),snapshot(after),'LIGHT'),[]);
});
test('duplicate attributes on an existing script are rejected',()=>assert.ok(check(guardScripts,baseHTML.replace('src="first.js"','src="first.js" src="first.js"')).some(i=>/duplicate attributes/.test(i.message))));

test('shared binary deletion is reported once, not once per referring example',()=>{
 const files={'LIGHT/index.html':'<img src="../assets/image.png">','PRONATION/index.html':'<img src="../assets/image.png">','assets/image.png':'image'};
 const a=snapshot({...files});delete files['assets/image.png'];const b=snapshot(files);
 for(const ex of ['LIGHT','PRONATION']) assert.deepEqual(guardAssets(a,b,ex,{includeShared:false}),[]);
 const issues=guardSharedAssets(a,b,['LIGHT','PRONATION']);assert.equal(issues.length,1);assert.equal(issues[0].file,'assets/image.png');
});
test('a plain element selected by synchronous code is also a DOM anchor',()=>{
 const code='<script>document.querySelector("div").textContent="ready";</script>';
 const a=snapshot({'LIGHT/index.html':'<div></div>'+code});
 const b=snapshot({'LIGHT/index.html':code+'<div></div>'});
 assert.ok(guardDOM(a,b,'LIGHT').some(i=>/crossed DOM anchor/.test(i.message)));
});

test('comments cannot hide a strict directive from the insertion check',()=>{
 for(const before of ['// comment\n"use strict";\nrun();','function f() {\n/* explanation */\n"use strict";\nrun();\n}']) {
  const after=before.startsWith('function')?before.replace('/* explanation */',hook+'\n/* explanation */'):hook+'\n'+before;
  assert.ok(compareCode(before,after));
 }
});
test('a string expression after ordinary code is not a directive',()=>assert.equal(compareCode('run();\n"plain text";',`run();\n${hook}\n"plain text";`),null));

test('legacy in-place rewrite composes with a safe hook in a preceding inline script',()=>{
 const preceding='<script>function done() {\n  finish();\n}</script>';
 const before={...fixture,'LIGHT/index.html':baseHTML.replace(legacy,preceding+legacy)};
 const after={...before,'LIGHT/index.html':before['LIGHT/index.html'].replace(legacy,kit).replace('  finish();',hook+'\n  finish();')};
 assert.deepEqual(guardScripts(snapshot(before),snapshot(after),'LIGHT'),[]);
 assert.deepEqual(guardDOM(snapshot(before),snapshot(after),'LIGHT'),[]);
});

 test('SDK standalone is sanctioned only at the reviewed version and deferred shape',()=>{
 const tag='<script src="https://cdn.jsdelivr.net/gh/Orphe-OSS/ORPHE-CORE-INSOLE.js@v0.6.0/dist/browser/orphe-core-insole-site.min.js" data-page="LIGHT" defer></script>';
 assert.equal(sanctioned(parseHTML(tag).nodes[0]).id,'sdk-site');
 for(const bad of [tag.replace('@v0.6.0','@v9.0.0'),tag.replace(' defer',' async'),tag.replace('cdn.jsdelivr.net','evil.invalid'),tag.replace('></script>','>run();</script>')]) assert.equal(sanctioned(parseHTML(bad).nodes[0]),null);
 for(const guard of [guardScripts,guardDOM,guardAssets].slice(0,2)) assert.deepEqual(check(guard,baseHTML.replace(legacy,tag)),[]);
});

test('reviewed SDK pin and toolkit metadata may change, never execution attributes or other versions',()=>{
 const src='https://cdn.jsdelivr.net/gh/Orphe-OSS/ORPHE-CORE-INSOLE.js@v0.5.0/dist/browser/orphe-core-insole-toolkit.js';
 const before=snapshot({'LIGHT/index.html':page('<div id="anchor"></div>',script(src))});
 const target=src.replace('@v0.5.0','@v0.6.0');
 const html=page('<div id="anchor"></div>',script(target).replace('></script>',' data-page="LIGHT" data-feedback-button="hidden"></script>'));
 for(const guard of [guardScripts,guardDOM,guardAssets])assert.deepEqual(guard(before,snapshot({'LIGHT/index.html':html}),'LIGHT'),[]);
 for(const bad of [html.replace('@v0.6.0','@v0.7.0'),html.replace(' data-page',' async data-page'),html.replace('cdn.jsdelivr.net','evil.invalid')])assert.ok(guardScripts(before,snapshot({'LIGHT/index.html':bad}),'LIGHT').length);
});

test('retirement requires an actual SDK site provider, not its URL in prose or a comment', async()=>{
 const {retiredSite}=await import('./sdk-distribution.mjs');
 const src='https://cdn.jsdelivr.net/gh/Orphe-OSS/ORPHE-CORE-INSOLE.js@v0.6.0/dist/browser/orphe-core-insole-site.min.js';
 const entries=text=>new Map([['LIGHT/index.html',text]]);
 assert.equal(retiredSite('assets/js/site-kit.js',entries(script(src))),true);
 assert.equal(retiredSite('assets/js/other.js',entries(script(src))),false);
 assert.equal(retiredSite('assets/js/site-kit.js',entries('<!--'+script(src)+'-->')),false);
 assert.equal(retiredSite('assets/js/site-kit.js',entries('<p>'+src+'</p>')),false);
});
