import { define, option, seedOption } from '../venues/_shared.js';
import { createProp } from './_build.js';

export const descriptor = define("prop-speed-ball", "prop", "スピードボール", "Speed ball", "打撃に応じて素早く揺れます。", "A small hanging ball with a live hit response.", ["fitness"],
  [seedOption,
   option('color','色','Colour','color','#22bfd4')], (THREE, options) => createProp("speed-ball", THREE, options));
export default descriptor;
