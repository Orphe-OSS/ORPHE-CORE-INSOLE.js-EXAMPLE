import { define, option, seedOption } from '../venues/_shared.js';
import { createProp } from './_build.js';

export const descriptor = define("prop-flag", "prop", "旗", "Flag", "文字を選べる、ゆっくり揺れる旗です。", "A gently moving flag with configurable text.", ["stage"],
  [seedOption,
   option('color','色','Colour','color','#22bfd4'),
   option("text","文字","Text","text","ORPHE",{"maxLength": 20})], (THREE, options) => createProp("flag", THREE, options));
export default descriptor;
