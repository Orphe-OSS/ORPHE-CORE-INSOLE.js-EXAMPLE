import { define, option, seedOption } from '../venues/_shared.js';
import { createProp } from './_build.js';

export const descriptor = define("prop-tennis-ball", "prop", "テニスボール", "Tennis ball", "白い縫い目を持つ小さなボールです。", "A lime ball with pale seams.", ["ball"],
  [seedOption], (THREE, options) => createProp("tennis-ball", THREE, options));
export default descriptor;
