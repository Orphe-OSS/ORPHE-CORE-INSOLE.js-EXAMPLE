import { builder, clamp } from '../venues/_shared.js';
import { contactShadow } from './_art.js';

// Helper rather than a registry descriptor: attach this local blob to the foot
// origin of any character or prop without coupling its material ownership.
export function createContactShadow(THREE, options={}) {
  const b=builder(THREE,'contact-shadow'),width=clamp(options.width??1.4,.05,100),depth=clamp(options.depth??.8,.05,100);
  const mesh=contactShadow(b,{width,depth,opacity:clamp(options.opacity??.4,0,1),y:clamp(options.y??.012,.001,1)});
  b.handlers.set('opacity',v=>{mesh.material.opacity=clamp(v,0,1);});
  return b.finish({surface:mesh}, {radius:Math.max(width,depth)/2,height:.02});
}
