import test from 'node:test';
import assert from 'node:assert/strict';
import { firstDifference, compareResults } from '../comparison.mjs';
const run=()=>({ok:true,probes:{'probe:score:1':{score:5}},writes:[],errors:[]});
test('nested numbers support absolute/relative tolerance but missing keys never pass',()=>{
 assert.equal(firstDifference({a:[1,2]},{a:[1,2.01]},.02),null);
 assert.equal(firstDifference(100,101,{relative:.02}),null);
 assert.equal(firstDifference({a:1},{b:1}).path,'$.keys');assert.ok(firstDifference([1],[1,2]));assert.ok(firstDifference(NaN,1));
});
test('self-check is exact even if a driver allows tolerances',()=>{
 const a=run(),b=run();b.probes['probe:score:1'].score+=.01;const d={probes:[{name:'score',tolerance:.1}]};
 assert.equal(compareResults(a,b,d).equal,true);assert.equal(compareResults(a,b,d,{exact:true}).equal,false);
});
test('empty, failed, changed writes and repeated new errors all fail',()=>{
 const a=run(),b=run();a.probes=b.probes={};assert.equal(compareResults(a,b,{probes:[]}).equal,false);
 for(const change of [r=>r.ok=false,r=>r.writes.push({device:0,at:0,bytes:[2,1,0]}),r=>r.errors.push('error')]){const b=run();change(b);assert.equal(compareResults(run(),b,{probes:[]}).equal,false);}
 const c=run(),d=run();c.errors=['error'];d.errors=['error','error'];assert.equal(compareResults(c,d,{probes:[]}).newErrors[0].added,1);
});

test('comparison masks only seven-byte DATE_TIME payloads; exact self-check retains raw time',()=>{
 const a=run(),b=run(),driver={probes:[]};
 a.writes=[{device:0,at:0,characteristic:'time',bytes:[24,1,1,9,0,0,79]}];
 b.writes=[{device:0,at:0,characteristic:'time',bytes:[24,1,1,9,0,0,73]}];
 assert.equal(compareResults(a,b,driver).equal,true);
 assert.equal(compareResults(a,b,driver,{exact:true}).equal,false);
 for(const mutate of [w=>w.device=1,w=>w.at=20,w=>w.bytes.pop(),w=>w.characteristic='info']){
  const c=structuredClone(b);mutate(c.writes[0]);assert.equal(compareResults(a,c,driver).equal,false);
 }
 a.writes[0].characteristic=b.writes[0].characteristic='info';
 assert.equal(compareResults(a,b,driver).equal,false); // Never mask a command by byte 24 alone.
 a.writes=[{device:0,at:0,characteristic:'info',bytes:[2,1,2]}];
 b.writes=[{device:0,at:0,characteristic:'info',bytes:[2,1,3]}];
 assert.equal(compareResults(a,b,driver).equal,false);
});
