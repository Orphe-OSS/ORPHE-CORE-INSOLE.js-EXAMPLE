import { define, option, seedOption } from '../venues/_shared.js';
import { createProp } from './_build.js';

export const descriptor = define("prop-agility-ladder", "prop", "練習用ラダー", "Agility ladder", "足運びの練習に使う床のはしごです。", "A configurable floor ladder for footwork drills.", ["fitness"],
  [seedOption,
   option('color','色','Colour','color','#22bfd4'),
   option("length","長さ","Length","range",4,{"min": 1, "max": 10, "step": 0.4})], (THREE, options) => createProp("agility-ladder", THREE, options));
export default descriptor;
