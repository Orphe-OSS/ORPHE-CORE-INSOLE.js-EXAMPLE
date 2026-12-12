// Missing values and array lengths are differences: an empty run can never pass a gate.
export function firstDifference(a,b,tolerance=0,path='$') {
  if(typeof a==='number'&&typeof b==='number') {
    const abs=typeof tolerance==='number'?tolerance:tolerance.absolute||0;
    const rel=typeof tolerance==='object'?tolerance.relative||0:0;
    if(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=abs+rel*Math.max(Math.abs(a),Math.abs(b)))return null;
  }
  if(Object.is(a,b))return null;
  if(a===null||b===null||typeof a!==typeof b||typeof a!=='object')return {path,base:a,current:b};
  if(Array.isArray(a)!==Array.isArray(b))return {path,base:a,current:b};
  const ak=Object.keys(a).sort(),bk=Object.keys(b).sort();
  if(JSON.stringify(ak)!==JSON.stringify(bk))return {path:path+'.keys',base:ak,current:bk};
  for(const k of ak){const diff=firstDifference(a[k],b[k],tolerance,path+'.'+k);if(diff)return diff;}
  return null;
}
export function comparableWrites(writes) {
  // Clock timestamps are retained in result.json, but writes are compared in order at scenario times.
  return writes.map(({device,at,characteristic,bytes})=>({device,at,characteristic,bytes}));
}
export function compareResults(base,current,driver,{exact=false}={}) {
  const failures=[];
  if(exact&&base.jobHash&&current.jobHash&&base.jobHash!==current.jobHash)failures.push({kind:'driver-or-harness-changed'});
  if(!base.ok)failures.push({kind:'base-run',detail:base.error||{assertions:base.assertionFailures,errors:base.unexpectedErrors}});
  if(!current.ok)failures.push({kind:'current-run',detail:current.error||{assertions:current.assertionFailures,errors:current.unexpectedErrors}});
  const keys=[...new Set([...Object.keys(base.probes),...Object.keys(current.probes)])].sort();
  if(!keys.length)failures.push({kind:'missing-probes'});
  for(const key of keys){const name=key.split(':')[1],tol=exact?0:(driver.probes.find(p=>p.name===name)?.tolerance||0);const d=firstDifference(base.probes[key],current.probes[key],tol,key);if(d)failures.push({kind:'probe',...d});}
  const writes=firstDifference(comparableWrites(base.writes),comparableWrites(current.writes));
  if(writes)failures.push({kind:'writes',...writes});
  const counts=lines=>{const m=new Map();for(const l of lines)m.set(l,(m.get(l)||0)+1);return m;};
  const old=counts(base.errors||[]),fresh=counts(current.errors||[]);
  const newErrors=[...fresh].filter(([line,n])=>n>(old.get(line)||0)).map(([line,n])=>({line,added:n-(old.get(line)||0)}));
  if(newErrors.length)failures.push({kind:'new-console-errors',detail:newErrors});
  return {equal:failures.length===0,failures,firstDifference:failures[0]||null,newErrors};
}
