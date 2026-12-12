import { define, option, seedOption } from '../venues/_shared.js';
import { createProp } from './_build.js';

export const descriptor = define("prop-racket", "prop", "ラケット", "Racket", "弦の見える軽いラケットです。", "A slim racket with visible strings.", ["court"],
  [seedOption,
   option('color','色','Colour','color','#22bfd4')], (THREE, options) => createProp("racket", THREE, options));
export default descriptor;
