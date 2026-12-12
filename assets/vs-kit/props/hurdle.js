import { define, option, seedOption } from '../venues/_shared.js';
import { createProp } from './_build.js';

export const descriptor = define("prop-hurdle", "prop", "ハードル", "Hurdle", "高さを変えられ、接触すると倒せます。", "An adjustable hurdle with a live knock-down state.", ["athletics"],
  [seedOption,
   option('color','色','Colour','color','#22bfd4'),
   option("height","高さ","Height","range",0.84,{"min": 0.4, "max": 1.2, "step": 0.01})], (THREE, options) => createProp("hurdle", THREE, options));
export default descriptor;
