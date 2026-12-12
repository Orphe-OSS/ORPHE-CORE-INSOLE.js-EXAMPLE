import { define, option, seedOption } from '../venues/_shared.js';
import { createProp } from './_build.js';

export const descriptor = define("prop-footprint-markers", "prop", "足の目印", "Footprint markers", "左右の足を置く場所を色で示します。", "Two coloured left and right step targets.", ["stage"],
  [seedOption,
   option('color','色','Colour','color','#22bfd4')], (THREE, options) => createProp("footprint-markers", THREE, options));
export default descriptor;
