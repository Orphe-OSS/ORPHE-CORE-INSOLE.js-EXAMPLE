import { define, option, seedOption } from '../venues/_shared.js';
import { createProp } from './_build.js';

export const descriptor = define("prop-trophy", "prop", "トロフィー", "Trophy", "表彰式に使える金色のカップです。", "A small gold cup for award scenes.", ["athletics"],
  [seedOption,
   option("text","表示する文字","Display text","text","ORPHE",{maxLength:24}),
   option('color','色','Colour','color','#22bfd4')], (THREE, options) => createProp("trophy", THREE, options));
export default descriptor;
