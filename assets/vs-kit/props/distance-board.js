import { define, option, seedOption } from '../venues/_shared.js';
import { createProp } from './_build.js';

export const descriptor = define("prop-distance-board", "prop", "距離の表示板", "Distance board", "距離や練習メニューの文字を表示します。", "A portable board for distance or drill labels.", ["athletics"],
  [seedOption,
   option('color','色','Colour','color','#22bfd4'),
   option("text","文字","Text","text","10 m",{"maxLength": 16})], (THREE, options) => createProp("distance-board", THREE, options));
export default descriptor;
