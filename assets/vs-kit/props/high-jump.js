import { define, option, seedOption } from '../venues/_shared.js';
import { createProp } from './_build.js';

export const descriptor = define("prop-high-jump", "prop", "走り高跳び", "High-jump bar and mat", "バーの高さと落下状態を変えられます。", "A configurable high-jump bar with a padded landing area.", ["athletics"],
  [seedOption,
   option('color','色','Colour','color','#22bfd4'),
   option("height","バーの高さ","Bar height","range",1.6,{"min": 0.6, "max": 2.3, "step": 0.05})], (THREE, options) => createProp("high-jump", THREE, options));
export default descriptor;
