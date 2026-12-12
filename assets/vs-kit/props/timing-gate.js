import { define, option, seedOption } from '../venues/_shared.js';
import { createProp } from './_build.js';

export const descriptor = define("prop-timing-gate", "prop", "タイミングゲート", "Timing gate", "光の線で通過位置を示します。", "A two-post gate with a visible timing beam.", ["stage"],
  [seedOption,
   option('color','色','Colour','color','#22bfd4'),
   option("width","幅","Width","range",2,{"min": 0.8, "max": 8, "step": 0.2})], (THREE, options) => createProp("timing-gate", THREE, options));
export default descriptor;
