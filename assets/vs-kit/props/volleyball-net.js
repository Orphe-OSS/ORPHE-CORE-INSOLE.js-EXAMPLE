import { define, option, seedOption } from '../venues/_shared.js';
import { createProp } from './_build.js';

export const descriptor = define("prop-volleyball-net", "prop", "バレーボールネット", "Volleyball net", "体育館に置ける支柱付きネットです。", "A raised court net with two posts.", ["court"],
  [seedOption,
   option('color','色','Colour','color','#22bfd4'),
   option("width","幅","Width","range",9,{"min": 3, "max": 12, "step": 0.5})], (THREE, options) => createProp("volleyball-net", THREE, options));
export default descriptor;
