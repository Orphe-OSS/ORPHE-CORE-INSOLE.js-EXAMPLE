import { define, option, seedOption } from '../venues/_shared.js';
import { createProp } from './_build.js';

export const descriptor = define("prop-confetti-cannon", "prop", "紙吹雪キャノン", "Confetti cannon", "紙吹雪の発生位置を示す筒です。", "A confetti launcher with an emitter anchor.", ["stage"],
  [seedOption,
   option('color','色','Colour','color','#22bfd4')], (THREE, options) => createProp("confetti-cannon", THREE, options));
export default descriptor;
