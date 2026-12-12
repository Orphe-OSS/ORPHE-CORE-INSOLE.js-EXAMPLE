import { define, option, seedOption } from '../venues/_shared.js';
import { createProp } from './_build.js';

export const descriptor = define("prop-table-tennis-table", "prop", "卓球台", "Table-tennis table", "線とネットを備えた卓球台です。", "A marked table with folding-style legs and a net.", ["court"],
  [seedOption,
   option('color','色','Colour','color','#22bfd4')], (THREE, options) => createProp("table-tennis-table", THREE, options));
export default descriptor;
