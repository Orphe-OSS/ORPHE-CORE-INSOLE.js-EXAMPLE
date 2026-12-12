import { define, option, seedOption } from '../venues/_shared.js';
import { createProp } from './_build.js';

export const descriptor = define("prop-core", "prop", "ORPHE CORE 模型", "ORPHE CORE model", "装着説明に使う簡略模型です。", "A simplified 45 × 29 × 14 mm teaching model, not a CAD reference.", ["sensor"],
  [seedOption,
   option("text","表示する文字","Display text","text","ORPHE",{maxLength:24}),
   option("ledColor","LEDの表示色","Illustrative LED colour","color","#22e3ff",{})], (THREE, options) => createProp("core", THREE, options));
export default descriptor;
