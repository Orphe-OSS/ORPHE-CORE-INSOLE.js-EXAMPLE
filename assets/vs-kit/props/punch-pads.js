import { define, option, seedOption } from '../venues/_shared.js';
import { createProp } from './_build.js';

export const descriptor = define("prop-punch-pads", "prop", "パンチミット", "Punch pads", "手に持つ練習用ミットの組です。", "A pair of padded hand targets.", ["fitness"],
  [seedOption,
   option('color','色','Colour','color','#22bfd4')], (THREE, options) => createProp("punch-pads", THREE, options));
export default descriptor;
