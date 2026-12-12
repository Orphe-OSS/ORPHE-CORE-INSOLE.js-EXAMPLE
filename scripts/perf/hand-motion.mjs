// Authored recorded-like fixture; never describe it as a hardware recording.
export function handMotion(duration=60000) {
  const frames=[];
  for(let t=0;t<=duration;t+=10){
    const phase=t%800;
    const pulse=phase>=200&&phase<=360?Math.sin(Math.PI*(phase-200)/160)**2:0;
    const roll=.18*Math.sin(t/1700),pitch=.12*Math.sin(t/1400);
    frames.push({t,quat:{w:Math.cos(roll/2)*Math.cos(pitch/2),x:Math.sin(roll/2)*Math.cos(pitch/2),y:Math.cos(roll/2)*Math.sin(pitch/2),z:-Math.sin(roll/2)*Math.sin(pitch/2)},acc:{x:1.9*pulse,y:.08*Math.sin(t/70),z:1+.1*pulse}});
  }
  return {description:'Synthetic recorded-like 100 Hz hand input, not a human recording. Smooth 160 ms impulses, peak resultant 2.2 G, 0.8 s spacing; modest tilt; stationary baseline 1 G.',duration,frames:{0:frames}};
}
