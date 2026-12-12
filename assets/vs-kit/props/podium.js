import { define, option, seedOption } from '../venues/_shared.js';
import { createProp } from './_build.js';

export const descriptor = define("prop-podium", "prop", "表彰台", "Podium", "1位から3位の位置にキャラクターを置けます。", "A three-place podium with placement anchors.", ["athletics"],
  [seedOption,
   option('color','色','Colour','color','#22bfd4'),
   option("text","左・中央・右の表示","Left / centre / right labels","text","2 1 3",{"maxLength": 16})], (THREE, options) => createProp("podium", THREE, options));
export default descriptor;
