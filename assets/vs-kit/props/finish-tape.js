import { define, option, seedOption } from '../venues/_shared.js';
import { createProp } from './_build.js';

export const descriptor = define("prop-finish-tape", "prop", "フィニッシュテープ", "Finish tape", "幅と文字を変え、ゴール時にテープが左右へ切れて垂れます。", "A configurable finish ribbon with a broken state.", ["athletics"],
  [seedOption,
   option('color','色','Colour','color','#22bfd4'),
   option("width","幅","Width","range",5,{"min": 1, "max": 12, "step": 0.5}),
   option("text","文字","Text","text","ORPHE",{"maxLength": 32})], (THREE, options) => createProp("finish-tape", THREE, options));
export default descriptor;
