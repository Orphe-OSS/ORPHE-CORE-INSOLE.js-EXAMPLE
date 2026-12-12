import { define, option, seedOption } from '../venues/_shared.js';
import { createProp } from './_build.js';

export const descriptor = define("prop-balance-board", "prop", "バランスボード", "Balance board", "姿勢練習の場面に使える丸い台です。", "A round balance board for tutorial scenes.", ["fitness"],
  [seedOption,
   option('color','色','Colour','color','#22bfd4')], (THREE, options) => createProp("balance-board", THREE, options));
export default descriptor;
