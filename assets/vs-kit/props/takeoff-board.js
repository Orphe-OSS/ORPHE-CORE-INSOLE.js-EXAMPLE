import { define, option, seedOption } from '../venues/_shared.js';
import { createProp } from './_build.js';

export const descriptor = define("prop-takeoff-board", "prop", "踏み切り板", "Take-off board", "跳躍の目安となる白い板です。", "A white take-off strip with a contrasting edge.", ["athletics"],
  [seedOption,
   option('color','色','Colour','color','#22bfd4')], (THREE, options) => createProp("takeoff-board", THREE, options));
export default descriptor;
