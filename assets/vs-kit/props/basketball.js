import { define, option, seedOption } from '../venues/_shared.js';
import { createProp } from './_build.js';

export const descriptor = define("prop-basketball", "prop", "バスケットボール", "Basketball", "溝のあるオレンジ色のボールです。", "An orange ball with dark seams.", ["ball"],
  [seedOption], (THREE, options) => createProp("basketball", THREE, options));
export default descriptor;
