import { define, option, seedOption } from '../venues/_shared.js';
import { createProp } from './_build.js';

export const descriptor = define("prop-bench", "prop", "ベンチ", "Bench", "木の座面と背もたれを備えたベンチです。", "A timber bench with a metal frame.", ["stage"],
  [seedOption,
   option('color','色','Colour','color','#22bfd4')], (THREE, options) => createProp("bench", THREE, options));
export default descriptor;
