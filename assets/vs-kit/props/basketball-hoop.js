import { define, option, seedOption } from '../venues/_shared.js';
import { createProp } from './_build.js';

export const descriptor = define("prop-basketball-hoop", "prop", "バスケットゴール", "Basketball hoop", "台座とネットを備えたゴールです。", "A freestanding backboard, rim and net.", ["court"],
  [seedOption,
   option('color','色','Colour','color','#22bfd4')], (THREE, options) => createProp("basketball-hoop", THREE, options));
export default descriptor;
