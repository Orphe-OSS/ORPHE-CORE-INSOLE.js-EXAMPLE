import { define, option, seedOption } from '../venues/_shared.js';
import { createProp } from './_build.js';

export const descriptor = define("prop-soccer-goal", "prop", "サッカーゴール", "Soccer goal", "幅と高さを変えられるネット付きゴールです。", "A framed goal with lightweight net lines.", ["court"],
  [seedOption,
   option('color','色','Colour','color','#22bfd4'),
   option("width","幅","Width","range",5,{"min": 2, "max": 8, "step": 0.5}),
   option("height","高さ","Height","range",2.2,{"min": 1, "max": 3, "step": 0.1})], (THREE, options) => createProp("soccer-goal", THREE, options));
export default descriptor;
