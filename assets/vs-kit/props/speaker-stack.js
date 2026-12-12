import { define, option, seedOption } from '../venues/_shared.js';
import { createProp } from './_build.js';

export const descriptor = define("prop-speaker-stack", "prop", "スピーカー", "Speaker stack", "会場の隅に置ける積み重ねスピーカーです。", "A two-cabinet speaker stack.", ["stage"],
  [seedOption,
   option('color','色','Colour','color','#22bfd4')], (THREE, options) => createProp("speaker-stack", THREE, options));
export default descriptor;
