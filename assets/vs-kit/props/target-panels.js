import { define, option, seedOption } from '../venues/_shared.js';
import { createProp } from './_build.js';

export const descriptor = define("prop-target-panels", "prop", "ターゲットパネル", "Target panels", "打撃やキックの的を光らせられます。", "Three targets with indexed impact feedback.", ["stage"],
  [seedOption,
   option('color','色','Colour','color','#22bfd4')], (THREE, options) => createProp("target-panels", THREE, options));
export default descriptor;
