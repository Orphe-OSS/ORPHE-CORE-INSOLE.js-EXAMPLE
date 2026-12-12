import { define, option, seedOption } from '../venues/_shared.js';
import { createProp } from './_build.js';

export const descriptor = define("prop-water-bottle", "prop", "水のボトル", "Water bottle", "ベンチや練習場に置ける小物です。", "A small reusable bottle for scene dressing.", ["stage"],
  [seedOption,
   option('color','色','Colour','color','#22bfd4')], (THREE, options) => createProp("water-bottle", THREE, options));
export default descriptor;
