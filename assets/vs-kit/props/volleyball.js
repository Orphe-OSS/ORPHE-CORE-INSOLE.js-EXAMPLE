import { define, option, seedOption } from '../venues/_shared.js';
import { createProp } from './_build.js';

export const descriptor = define("prop-volleyball", "prop", "バレーボール", "Volleyball", "色の帯が入った白いボールです。", "A white ball with coloured panel seams.", ["ball"],
  [seedOption,
   option('color','色','Colour','color','#22bfd4')], (THREE, options) => createProp("volleyball", THREE, options));
export default descriptor;
