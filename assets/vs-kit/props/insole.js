import { define, option, seedOption } from '../venues/_shared.js';
import { createProp } from './_build.js';

export const descriptor = define("prop-insole", "prop", "6領域のインソール模型", "Six-zone insole outline", "6つの領域を光らせる説明用の図です。実機の位置図ではありません。", "Six configurable illustrative zones; not a hardware channel-layout diagram.", ["sensor"],
  [seedOption,
   option("side","左右","Side","select","right",{"choices": ["left", "right"]})], (THREE, options) => createProp("insole", THREE, options));
export default descriptor;
