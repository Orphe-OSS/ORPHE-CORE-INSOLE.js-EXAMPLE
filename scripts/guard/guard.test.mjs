import test from 'node:test';
import assert from 'node:assert/strict';
import { guardScripts, compareCode, safeHook } from './scripts.mjs';
import { guardDOM, select } from './dom.mjs';
import { guardAssets } from './assets.mjs';
import { parseHTML, applyAllow, diffHash } from './common.mjs';

const EX='LIGHT';
const html=`<!doctype html><html><head><link rel="stylesheet" href="style.css"><script src="../assets/shared.js"></script></head><body>
<section id="tools" class="tools"><button id="connect" onclick="connect()">Connect</button><input id="speed" name="speed" value="2" type="range"><select name="mode"><option value="one">One</option><option>Two</option></select></section>
<div id="canvas" class="screen"><canvas id="game"></canvas></div><audio id="sound" src="sound.mp3"></audio><img id="picture" src="image.png">
<script src="app.js" defer></script><script>const threshold = 3;
function connect() { return threshold; }
</script></body></html>`;
const app=`document.getElementById('connect');
document.querySelector('#tools > button');
document.querySelectorAll('.tools input');
$('#speed');
select('#canvas');
canvas.parent('canvas');
document.querySelector('[name="mode"]');
const sound = new Audio('sound.mp3');
`;
const fixture={'LIGHT/index.html':html,'LIGHT/app.js':app,'LIGHT/style.css':'.screen { color:white; }','LIGHT/sound.mp3':'audio','LIGHT/image.png':'image','assets/shared.js':'var shared = true;'};
const snapshot = files => ({list:p=>Object.keys(files).filter(f=>f === p || f.startsWith(p+'/')),read:f=>f in files ? Buffer.from(files[f]) : null});
const check=(fn,changes={},removed=[])=>{const head={...fixture,...changes};for(const file of removed) delete head[file];return fn(snapshot(fixture),snapshot(head),EX);};
const changedHTML = (from,to)=>({'LIGHT/index.html':html.replace(from,to)});
const fails=(fn,changes,pattern,removed)=>assert.ok(check(fn,changes,removed).some(e=>pattern.test(e.message)),JSON.stringify(check(fn,changes,removed)));
const hook='try { window.OrpheSite && window.OrpheSite.result({ game: "LIGHT", outcome: "finish", metrics: { score: score } }); } catch (e) {} // [site-kit]';

test('unchanged baseline passes every guard',()=>{for(const f of [guardScripts,guardDOM,guardAssets]) assert.deepEqual(check(f),[]);});
test('line endings, indentation, trailing whitespace and blank lines are allowed',()=>assert.equal(compareCode('const a = 1;\n  f();\n','\r\n    const a = 1;   \r\n\r\n f();\r\n'),null));
test('whitespace within a literal is NOT ignored',()=>assert.ok(compareCode('x="a b";','x="ab";')));
test('newline with ASI significance is NOT ignored',()=>assert.ok(compareCode('return\n1;','return 1;')));
test('template string whitespace stays protected',()=>assert.ok(compareCode('const x = `a\n b`;', 'const x = `a\nb`;')));
test('inline threshold change rejected',()=>fails(guardScripts,changedHTML('threshold = 3','threshold = 4'),/inline script.*expected/));
test('external threshold or rule edit rejected',()=>fails(guardScripts,{'LIGHT/app.js':app+'let threshold = 9;'},/expected/));
test('removed lines rejected even when remaining lines carry marker',()=>assert.ok(compareCode('x();\ny();','x();\n'+hook)));
test('marker alone does not authorize change',()=>assert.ok(compareCode('x();','x=2; // [site-kit]')));
test('wrapped, additive site-kit statement accepted',()=>assert.equal(compareCode('x();\ny();','x();\n'+hook+'\ny();'),null));
test('a changed previously approved hook is not a pure addition',()=>assert.ok(compareCode(hook,hook.replace('finish','win'))));
test('wrapped shell statement accepted',()=>assert.ok(safeHook('try { window.OrpheShell && window.OrpheShell.init({ page: "LIGHT" }); } catch {} // [shell]')));
test('unsafe hooks rejected (assignment, nested call, arrow, unguarded, computed, template)',()=>{
 for(const line of [hook.replace('score: score','score: (score = 0)'),hook.replace('score: score','score: reset()'),hook.replace('score: score','score: (() => reset())()'),hook.replace('window.OrpheSite && ',''),hook.replace('score: score','score: x[reset()]'),hook.replace('"LIGHT"','`LIGHT${reset()}`'),hook.replace('catch (e) {}','catch (e) { reset(); }')]) assert.equal(safeHook(line),false,line);
});
test('hook in multiline comment or string rejected',()=>{
 assert.ok(compareCode('/*\n*/','/*\n'+hook+'\n*/'));
 assert.ok(compareCode('const s = `\n`;', 'const s = `\n'+hook+'\n`;'));
});
test('hook cannot steal unbraced if body',()=>assert.ok(compareCode('if (x)\ny();','if (x)\n'+hook+'\ny();')));
test('new hook-only inline block allowed',()=>assert.deepEqual(check(guardScripts,changedHTML('</body>',`<script>${hook}</script></body>`)),[]));
test('new unguarded inline block rejected',()=>fails(guardScripts,changedHTML('</body>','<script>x();</script></body>'),/new script/));
test('inline movement relative to HTML is allowed',()=>assert.deepEqual(check(guardScripts,changedHTML('<script>const threshold','<div>Shell</div><script>const threshold')),[]));
test('synchronous script cannot cross an existing DOM anchor',()=>{
 const before={'LIGHT/index.html':'<div id="target"></div><script>document.getElementById("target").textContent="ready";</script>'};
 const after={'LIGHT/index.html':'<script>document.getElementById("target").textContent="ready";</script><div id="target"></div>'};
 assert.ok(guardDOM(snapshot(before),snapshot(after),EX).some(e=>/parser-time availability/.test(e.message)));
});
test('new shell markup preserves synchronous script anchors',()=>assert.deepEqual(check(guardDOM,changedHTML('<script>const threshold','<div>Shell</div><script>const threshold')),[]));
test('script reordering rejected',()=>fails(guardScripts,changedHTML('<script src="app.js" defer></script><script>const threshold = 3;\nfunction connect() { return threshold; }\n</script>','<script>const threshold = 3;\nfunction connect() { return threshold; }\n</script><script src="app.js" defer></script>'),/order\/src\/attributes/));
for(const [name,from,to] of [['URL','app.js','app-v2.js'],['defer',' defer',' async'],['async',' defer',' defer async'],['type',' defer',' defer type="module"'],['integrity',' defer',' defer integrity="changed"']]) test(`script ${name} protected`,()=>fails(guardScripts,changedHTML(from,to),/attributes/));
test('inline extraction to an external file rejected',()=>fails(guardScripts,{...changedHTML('<script>const threshold = 3;\nfunction connect() { return threshold; }\n</script>','<script src="extracted.js"></script>'),'LIGHT/extracted.js':'const threshold = 3;\nfunction connect() { return threshold; }'},/attributes|new external/));
test('shared external script edits are protected',()=>fails(guardScripts,{'assets/shared.js':'var shared = false;'},/expected/));
test('import dependency scripts are protected',()=>{
 const files={...fixture,'LIGHT/app.js':"import '../assets/shared.js';"};
 assert.ok(guardScripts(snapshot(files),snapshot({...files,'assets/shared.js':'changed();'}),EX).length);
});
test('removed script rejected',()=>fails(guardScripts,{},/removed/,['LIGHT/app.js']));
test('new script carrying only a comment marker rejected',()=>fails(guardScripts,changedHTML('</body>','<script src="tracker.js"></script><!-- [site-kit] --></body>'),/new script/));
test('HTML parser respects comments, raw JS, and quoted >',()=>{
 const p=parseHTML('<!-- <script>bad()</script> --><div title="a > b" id="x"><script>const s="<input id=evil>";</script></div>');
 assert.equal(p.scripts.length,1);assert.equal(p.nodes.length,2);assert.equal(p.nodes[0].attrs.title,'a > b');
});
test('ids cannot be removed or renamed',()=>fails(guardDOM,changedHTML('id="connect"','id="renamed"'),/removed\/renamed id/));
test('new duplicate id rejected',()=>fails(guardDOM,changedHTML('</body>','<div id="connect"></div></body>'),/duplicated id/));
test('preexisting duplicate is baseline debt, not a new failure',()=>{
 const files={...fixture,'LIGHT/index.html':html.replace('</body>','<div id="speed"></div></body>')};assert.deepEqual(guardDOM(snapshot(files),snapshot(files),EX),[]);
});
test('referenced class protected',()=>fails(guardDOM,changedHTML('class="tools"','class="renamed"'),/DOM contract|selector/));
test('descendant and child selector relations protected',()=>fails(guardDOM,changedHTML('<button id="connect" onclick="connect()">Connect</button>','<div><button id="connect" onclick="connect()">Connect</button></div>'),/selector/));
test('selector order matters even if target count unchanged',()=>{
 const before={...fixture,'LIGHT/app.js':"document.querySelectorAll('button');",'LIGHT/index.html':'<button id="a"></button><button id="b"></button>'};
 const after={...before,'LIGHT/index.html':'<button id="b"></button><button id="a"></button>'};
 assert.ok(guardDOM(snapshot(before),snapshot(after),EX).some(e=>/order/.test(e.message)));
});
test('jQuery, p5 select and parent targets protected',()=>{for(const id of ['speed','canvas']) fails(guardDOM,changedHTML(`id="${id}"`,`id="renamed-${id}"`),/removed\/renamed/);});
test('form names and explicit values protected',()=>{for(const [a,b] of [['name="speed"','name="pace"'],['value="2"','value="3"'],['value="one"','value="two"']]) fails(guardDOM,changedHTML(a,b),/DOM contract/);});
test('implicit option values protected',()=>fails(guardDOM,changedHTML('<option>Two</option>','<option>Three</option>'),/implicit option value/));
test('canvas/audio/image referenced kinds protected',()=>{for(const tag of ['canvas','audio','img']) fails(guardDOM,changedHTML(`<${tag} id=`,`<div id=`),/DOM contract/);});
test('inline handler removed, rewritten, or moved to different element kind rejected',()=>{
 for(const [a,b] of [[' onclick="connect()"',''],['onclick="connect()"','onclick="other()"'],['<button id="connect"','<a id="connect"']]) fails(guardDOM,changedHTML(a,b),/DOM contract/);
});
test('new inline handler rejected',()=>fails(guardDOM,changedHTML('<div id="canvas"','<div onclick="connect()" id="canvas"'),/new inline handler/));
test('stylesheet crosses script boundary rejected',()=>fails(guardDOM,changedHTML('<link rel="stylesheet" href="style.css"><script src="../assets/shared.js"></script>','<script src="../assets/shared.js"></script><link rel="stylesheet" href="style.css">'),/load order/));
test('new stylesheet and shell classes allowed if existing anchors are preserved',()=>assert.deepEqual(check(guardDOM,changedHTML('<body>','<body class="shell"><link rel="stylesheet" href="shell.css">')),[]));
test('complex selectors fail closed on structural changes',()=>{
 const before={...fixture,'LIGHT/app.js':"document.querySelector('button:nth-child(1)');"};
 const after={...before,'LIGHT/index.html':html.replace('<body>','<body><div></div>')};
 assert.ok(guardDOM(snapshot(before),snapshot(after),EX).some(e=>/complex selector/.test(e.message)));
});
test('base URL and meta redirects rejected',()=>fails(guardDOM,changedHTML('<head>','<head><base href="elsewhere/">'),/base URL/));
test('local script-loaded asset removed or renamed rejected',()=>fails(guardAssets,{'LIGHT/renamed.mp3':'audio'},/removed\/renamed/,['LIGHT/sound.mp3']));
test('dynamic asset set protected without guessing names',()=>{
 const before={...fixture,'LIGHT/piano1.wav':'audio'},after={...fixture};
 assert.ok(guardAssets(snapshot(before),snapshot(after),EX).some(e=>e.file.endsWith('piano1.wav')));
});
test('shared assets and CSS font references protected',()=>{
 const before={...fixture,'LIGHT/style.css':"@font-face{src:url('../assets/font.woff2')}",'assets/font.woff2':'font'};
 const after={...before}; delete after['assets/font.woff2'];
 assert.ok(guardAssets(snapshot(before),snapshot(after),EX).some(e=>/font.woff2/.test(e.message)));
});
test('new third party URL inside a shared JSON asset rejected',()=>{
 const before={...fixture,'LIGHT/app.js':"fetch('../assets/config.json');",'assets/config.json':'{"image":"local.png"}'};
 const after={...before,'assets/config.json':'{"image":"https://third.example/image.png"}'};
 assert.ok(guardAssets(snapshot(before),snapshot(after),EX).some(e=>/new third-party URL/.test(e.message)));
});
test('new third party URL in HTML/CSS/script and protocol-relative URLs rejected',()=>{
 for(const changes of [changedHTML('<body>','<body><img src="https://third.example/a.png">'),{'LIGHT/style.css':"@import '//third.example/font.css';"},{'LIGHT/app.js':app+"fetch('https://third.example/track');"}]) fails(guardAssets,changes,/new third-party URL/);
});
test('new javascript URL rejected',()=>fails(guardAssets,changedHTML('<body>','<body><a href="javascript:reset()">Reset</a>'),/executable URL/));
test('exact reviewed diff hash only; stale hash/reason/example do not waive',()=>{
 const base=snapshot(fixture),head=snapshot({...fixture,'LIGHT/app.js':'changed();'}),issues=guardScripts(base,head,EX);
 const entry={example:EX,file:'LIGHT/app.js',reason:'Reviewed by owner: necessary migration', 'hash-of-diff':diffHash('LIGHT/app.js',app,'changed();')};
 assert.equal(applyAllow(issues,[entry],base,head)[0].waived,true);
 for(const edit of [{'hash-of-diff':'old'},{reason:''},{example:'OTHER'}]) assert.equal(applyAllow(issues,[{...entry,...edit}],base,head)[0].waived,undefined);
});
test('nested template literal indentation remains program data',()=>assert.ok(compareCode('const x = `before ${`inside`}\n  after`;', 'const x = `before ${`inside`}\nafter`;')));
test('hook cannot disable strict mode directive',()=>assert.ok(compareCode('"use strict";\nx();',hook+'\n"use strict";\nx();')));
test('hook inside for header is not a self-contained statement',()=>assert.ok(compareCode('for (let i = 0;\ni < 3; i++) { x(); }','for (let i = 0;\n'+hook+'\ni < 3; i++) { x(); }')));
test('unresolved dynamic selector fails closed on structural changes',()=>{
 const before={...fixture,'LIGHT/app.js':'document.querySelectorAll(selector);'};
 const after={...before,'LIGHT/index.html':html.replace('<body>','<body><div></div>')};
 assert.ok(guardDOM(snapshot(before),snapshot(after),EX).some(e=>/dynamic selector/.test(e.message)));
});
test('dynamic id selector permits shell additions while retaining all baseline ids',()=>{
 const before={...fixture,'LIGHT/app.js':'document.querySelector(`#speed${id}`);'};
 const after={...before,'LIGHT/index.html':html.replace('<body>','<body><div></div>')};
 assert.deepEqual(guardDOM(snapshot(before),snapshot(after),EX),[]);
});
test('new srcdoc cannot smuggle executable code',()=>fails(guardDOM,changedHTML('<body>','<body><iframe srcdoc="&lt;script&gt;reset()&lt;/script&gt;"></iframe>'),/srcdoc/));
test('third party URL encoded in HTML attributes is still detected',()=>fails(guardAssets,changedHTML('<body>','<body><img src="https:&#47;&#47;third.example/a.png">'),/new third-party URL/));
test('new URL in a script-loaded JSON asset is protected',()=>fails(guardAssets,{'LIGHT/chart.json':'{"audio":"https://third.example/s.mp3"}'},/new third-party URL/));
