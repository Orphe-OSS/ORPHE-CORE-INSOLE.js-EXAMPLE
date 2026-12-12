import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import venues from '../index.js';
import props from '../../props/index.js';
import env from '../../env/index.js';
import { rng, optionsFor } from '../_shared.js';
const all=[...venues,...props,...env];

test('69 unique, bilingual descriptors with documented option defaults',()=>{
  assert.equal(all.length,69);assert.equal(new Set(all.map(d=>d.id)).size,all.length);
  for(const d of all){
    assert.match(d.id,new RegExp('^'+d.kind+'-[a-z0-9-]+$'));assert.equal(typeof d.create,'function');
    for(const key of ['name','summary'])for(const lang of ['ja','en'])assert.equal(typeof d[key][lang],'string');
    assert.equal(new Set(d.options.map(o=>o.key)).size,d.options.length);
    for(const o of d.options){
      assert.ok(o.label.ja&&o.label.en);assert.ok(['select','color','range','boolean','seed','text'].includes(o.type));
      if(o.type==='select')assert.ok(o.choices.includes(o.default));
      if(o.type==='range'){assert.ok(o.min<=o.default&&o.default<=o.max);assert.ok(o.step>0);}
      if(o.type==='text')assert.ok(o.default.length<=o.maxLength);
    }
  }
});
test('seeded placement is reproducible and does not mutate Math.random',()=>{
  const original=Math.random,a=rng(42),b=rng(42),c=rng(43);
  const av=Array.from({length:100},a),bv=Array.from({length:100},b),cv=Array.from({length:100},c);
  assert.deepEqual(av,bv);assert.notDeepEqual(av,cv);assert.ok(av.every(n=>n>=0&&n<1));assert.equal(Math.random,original);
});
test('public option ranges are bounded, text is limited and unknown settings are preserved',()=>{
  const d=props.find(d=>d.id==='prop-high-jump'),input={height:999,custom:'kept'};
  assert.equal(optionsFor(d.options,input).height,2.3);assert.equal(input.height,999);
  assert.equal(optionsFor(d.options,input).custom,'kept');
  const stadium=venues[0];assert.equal(optionsFor(stadium.options,{layout:'invalid'}).layout,'oval');
  assert.equal(optionsFor(stadium.options,{banner:'a'.repeat(100)}).banner.length,32);
});
test('render modules do not fetch assets, import three.js or collect sensor data',async()=>{
  for(const folder of ['../','../../props/','../../env/']){
    const {readdir}=await import('node:fs/promises');
    const path=new URL(folder,import.meta.url);
    for(const file of await readdir(path)){if(!file.endsWith('.js'))continue;const source=await readFile(new URL(file,path),'utf8');
      assert.doesNotMatch(source,/from\s+['"]three/);assert.doesNotMatch(source,/\bfetch\s*\(|Math\.random\s*\(|navigator\.bluetooth|localStorage|document\.cookie/);
    }
  }
});
test('r160 browser: real geometry budgets, all option variants, deterministic construction and complete disposal',{skip:!process.env.VS_KIT_BRIDGE},async()=>{
  const root=process.env.VS_KIT_ROOT||'ex-assets';
  const response=await fetch(process.env.VS_KIT_BRIDGE+'/run',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({root,url:'assets/vs-kit/venues/tests/render.html',viewport:{w:1440,h:900},steps:[{waitFor:'window.checkResults',timeout:45000},{eval:'window.checkResults',as:'checks'},{shot:'hero-venues-contract-validation.png',full:true,scale:0.4}],timeoutMs:60000})});
  assert.equal(response.ok,true);const result=await response.json();assert.equal(result.ok,true,JSON.stringify(result));
  assert.deepEqual(result.logs,[]);assert.equal(result.results.checks.count,69);assert.deepEqual(result.results.checks.failures,[]);
});
