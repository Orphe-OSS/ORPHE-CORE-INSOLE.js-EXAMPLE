import { define, option, seedOption } from '../venues/_shared.js';
import { createProp } from './_build.js';

export const descriptor = define("prop-medal", "prop", "メダル", "Medal", "結果画面に使えるリボン付きのメダルです。", "A ribbon medal for result scenes.", ["athletics"],
  [seedOption,
   option("text","表示する文字","Display text","text","1",{maxLength:24}),
   option('color','色','Colour','color','#22bfd4')], (THREE, options) => createProp("medal", THREE, options));
export default descriptor;
