import { define, option, seedOption } from '../venues/_shared.js';
import { createProp } from './_build.js';

export const descriptor = define("prop-banner", "prop", "バナー", "Banner", "会場名などを表示する自立看板です。", "A freestanding banner with configurable text.", ["stage"],
  [seedOption,
   option('color','色','Colour','color','#22bfd4'),
   option("width","幅","Width","range",3,{"min": 1, "max": 10, "step": 0.5}),
   option("text","文字","Text","text","ORPHE",{"maxLength": 32})], (THREE, options) => createProp("banner", THREE, options));
export default descriptor;
