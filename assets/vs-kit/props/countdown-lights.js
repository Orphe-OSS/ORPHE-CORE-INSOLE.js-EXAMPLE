import { define, option, seedOption } from '../venues/_shared.js';
import { createProp } from './_build.js';

export const descriptor = define("prop-countdown-lights", "prop", "カウントダウン信号", "Countdown lights", "3・2・1から開始までを表示できます。", "Three lamps and a live countdown display.", ["stage"],
  [seedOption,
   option('color','色','Colour','color','#22bfd4'),
   option("text","最初の文字","Initial text","text","3",{"maxLength": 8})], (THREE, options) => createProp("countdown-lights", THREE, options));
export default descriptor;
