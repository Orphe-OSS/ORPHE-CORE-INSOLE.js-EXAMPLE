import { define, option, seedOption } from '../venues/_shared.js';
import { createProp } from './_build.js';

export const descriptor = define("prop-tennis-net", "prop", "テニスネット", "Tennis net", "コートを分ける支柱付きネットです。", "A low net for court games.", ["court"],
  [seedOption,
   option('color','色','Colour','color','#22bfd4'),
   option("width","幅","Width","range",10,{"min": 3, "max": 12, "step": 0.5})], (THREE, options) => createProp("tennis-net", THREE, options));
export default descriptor;
