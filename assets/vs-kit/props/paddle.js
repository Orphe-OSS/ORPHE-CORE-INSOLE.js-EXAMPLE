import { define, option, seedOption } from '../venues/_shared.js';
import { createProp } from './_build.js';

export const descriptor = define("prop-paddle", "prop", "卓球ラケット", "Table-tennis paddle", "両面の色が異なるラケットです。", "A two-sided paddle with a short handle.", ["court"],
  [seedOption,
   option('color','色','Colour','color','#22bfd4')], (THREE, options) => createProp("paddle", THREE, options));
export default descriptor;
