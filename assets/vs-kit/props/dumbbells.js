import { define, option, seedOption } from '../venues/_shared.js';
import { createProp } from './_build.js';

export const descriptor = define("prop-dumbbells", "prop", "ダンベル", "Dumbbells", "筋力練習の場面に置ける一組です。", "A compact pair of training weights.", ["fitness"],
  [seedOption,
   option('color','色','Colour','color','#22bfd4')], (THREE, options) => createProp("dumbbells", THREE, options));
export default descriptor;
