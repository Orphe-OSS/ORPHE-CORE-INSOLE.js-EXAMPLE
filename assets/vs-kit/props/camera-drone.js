import { define, option, seedOption } from '../venues/_shared.js';
import { createProp } from './_build.js';

export const descriptor = define("prop-camera-drone", "prop", "カメラドローン", "Camera drone", "撮影シーンに置ける小型の機体です。", "A small original camera quadcopter.", ["stage"],
  [seedOption,
   option('color','色','Colour','color','#22bfd4')], (THREE, options) => createProp("camera-drone", THREE, options));
export default descriptor;
