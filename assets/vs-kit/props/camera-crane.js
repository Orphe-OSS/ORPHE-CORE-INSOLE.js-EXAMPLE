import { define, option, seedOption } from '../venues/_shared.js';
import { createProp } from './_build.js';

export const descriptor = define("prop-camera-crane", "prop", "カメラクレーン", "Camera crane", "向きを変えられる撮影用クレーンです。", "A camera jib with live pan control.", ["stage"],
  [seedOption,
   option('color','色','Colour','color','#22bfd4')], (THREE, options) => createProp("camera-crane", THREE, options));
export default descriptor;
