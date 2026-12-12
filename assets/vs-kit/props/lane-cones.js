import { define, option, seedOption } from '../venues/_shared.js';
import { createProp } from './_build.js';

export const descriptor = define("prop-lane-cones", "prop", "レーンコーン", "Lane cones", "練習コースの境界を示します。", "A row of cones for training lanes.", ["athletics"],
  [seedOption,
   option('color','色','Colour','color','#22bfd4'),
   option("count","個数","Count","range",4,{"min": 1, "max": 12, "step": 1})], (THREE, options) => createProp("lane-cones", THREE, options));
export default descriptor;
