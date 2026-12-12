import { define, option, seedOption } from '../venues/_shared.js';
import { createProp } from './_build.js';

export const descriptor = define("prop-yoga-mat", "prop", "ヨガマット", "Yoga mat", "ストレッチや姿勢練習の場所を示します。", "A ribbed floor mat for stretching and calibration.", ["fitness"],
  [seedOption,
   option('color','色','Colour','color','#22bfd4')], (THREE, options) => createProp("yoga-mat", THREE, options));
export default descriptor;
