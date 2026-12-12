import { define, option, seedOption } from '../venues/_shared.js';
import { createProp } from './_build.js';

export const descriptor = define("prop-punching-bag", "prop", "サンドバッグ", "Punching bag", "打撃の向きと強さに応じて揺れます。", "A suspended bag responding to directional hits.", ["fitness"],
  [seedOption,
   option("text","表示する文字","Display text","text","ORPHE",{maxLength:24}),
   option('color','色','Colour','color','#22bfd4')], (THREE, options) => createProp("punching-bag", THREE, options));
export default descriptor;
