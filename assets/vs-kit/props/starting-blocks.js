import { define, option, seedOption } from '../venues/_shared.js';
import { createProp } from './_build.js';

export const descriptor = define("prop-starting-blocks", "prop", "スターティングブロック", "Starting blocks", "短距離走のスタート位置に置けます。", "Paired starting blocks with foot anchors.", ["athletics"],
  [seedOption,
   option('color','色','Colour','color','#22bfd4')], (THREE, options) => createProp("starting-blocks", THREE, options));
export default descriptor;
