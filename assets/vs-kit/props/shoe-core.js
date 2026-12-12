import { define, option, seedOption } from '../venues/_shared.js';
import { createProp } from './_build.js';

export const descriptor = define("prop-shoe-core", "prop", "COREを付けた靴", "Shoe with CORE", "靴ひもへの装着位置を示す簡略模型です。", "An illustrative shoe with a CORE pod on the laces.", ["sensor"],
  [seedOption,
   option("text","表示する文字","Display text","text","ORPHE",{maxLength:24}),
   option("side","左右","Side","select","right",{choices:["left","right"]}),
   option('color','色','Colour','color','#22bfd4'),
   option("ledColor","LEDの表示色","Illustrative LED colour","color","#22e3ff",{})], (THREE, options) => createProp("shoe-core", THREE, options));
export default descriptor;
