import { define, option, seedOption } from '../venues/_shared.js';
import { createProp } from './_build.js';

export const descriptor = define("prop-jump-rope", "prop", "なわとび", "Jump rope", "床に広げたロープと持ち手です。", "A laid-out rope with two handles.", ["fitness"],
  [seedOption,
   option('color','色','Colour','color','#22bfd4')], (THREE, options) => createProp("jump-rope", THREE, options));
export default descriptor;
