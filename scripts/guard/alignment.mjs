import { sdkDistribution, toolkitMetadata } from './sdk-distribution.mjs';
import { attrsKey, sha, lf } from './common.mjs';
export function normalizedSrc(src) {
  try { return new URL(sdkDistribution(src),'https://guard.invalid/example/').href; } catch { return src; }
}
export const scriptAttrs=n=>attrsKey({...toolkitMetadata(n.attrs),...('src' in n.attrs?{src:normalizedSrc(n.attrs.src)}:{})});
export const scriptLabel=n=>`script #${n.ordinal+1} (${n.attrs.src ?? 'inline'}, base line ${n.line})`;
const identity=n=>'src' in n.attrs?'src:'+normalizedSrc(n.attrs.src):'inline:'+sha(lf(n.body));
// Longest common subsequence retains real anchors across insertions/removals.
// Recover identities outside the LCS to diagnose moves, not a cascade of edits.
export function alignScripts(before,after,compareCode) {
  const a=before.map(identity),b=after.map(identity),dp=Array.from({length:a.length+1},()=>Array(b.length+1).fill(0));
  for(let i=a.length-1;i>=0;i--) for(let j=b.length-1;j>=0;j--) dp[i][j]=a[i]===b[j]?1+dp[i+1][j+1]:Math.max(dp[i+1][j],dp[i][j+1]);
  const pairs=[],usedA=new Set(),usedB=new Set();
  const pair=(i,j)=>{pairs.push([before[i],after[j]]);usedA.add(i);usedB.add(j);};
  let i=0,j=0;
  while(i<a.length && j<b.length) {
    if(a[i]===b[j]) {pair(i++,j++);} else if(dp[i+1][j]>=dp[i][j+1]) i++; else j++;
  }
  for(i=0;i<a.length;i++) if(!usedA.has(i)) {j=b.findIndex((key,k)=>!usedB.has(k)&&key===a[i]);if(j>=0) pair(i,j);}
  // Inline additions/whitespace can change a hash without changing its program.
  for(i=0;i<a.length;i++) if(!usedA.has(i) && !('src' in before[i].attrs)) {
    j=after.findIndex((n,k)=>!usedB.has(k)&&!('src' in n.attrs)&&compareCode(before[i].body,n.body)===null);
    if(j>=0) pair(i,j);
  }
  // A single replacement between matched neighbours is a changed block. Wider
  // ambiguous gaps stay explicit removals/additions instead of guessing identity.
  const anchors=[[-1,-1],...pairs.map(([x,y])=>[before.indexOf(x),after.indexOf(y)]).sort((x,y)=>x[0]-y[0]),[a.length,b.length]];
  for(let k=1;k<anchors.length;k++) {
    const [l,r]=anchors[k-1],[u,v]=anchors[k];
    const aa=before.map((_,i)=>i).filter(i=>i>l&&i<u&&!usedA.has(i));
    const bb=after.map((_,i)=>i).filter(i=>i>r&&i<v&&!usedB.has(i));
    if(aa.length===1 && bb.length===1) pair(aa[0],bb[0]);
  }
  pairs.sort((x,y)=>x[0].index-y[0].index);
  const reordered=[];
  for(let x=0;x<pairs.length;x++) for(let y=x+1;y<pairs.length;y++) if(pairs[x][1].index>pairs[y][1].index) reordered.push([pairs[x][0],pairs[y][0]]);
  return {pairs,reordered,removed:before.filter((_,i)=>!usedA.has(i)),added:after.filter((_,i)=>!usedB.has(i))};
}
