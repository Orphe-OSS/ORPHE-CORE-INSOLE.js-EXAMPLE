import { define, option, seedOption } from '../venues/_shared.js';
import { createProp } from './_build.js';

export const descriptor = define("prop-soccer-ball", "prop", "サッカーボール", "Soccer ball", "白と濃紺の面を持つボールです。", "An original faceted ball with dark panels.", ["ball"],
  [seedOption], (THREE, options) => createProp("soccer-ball", THREE, options));
export default descriptor;
