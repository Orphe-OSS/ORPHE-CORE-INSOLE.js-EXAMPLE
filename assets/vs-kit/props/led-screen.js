import { define, option, seedOption } from '../venues/_shared.js';
import { createProp } from './_build.js';

export const descriptor = define("prop-led-screen", "prop", "大型画面", "LED screen", "イベント名や結果の文字を更新できます。", "A large live canvas screen for event and result text.", ["stage"],
  [seedOption,
   option('color','色','Colour','color','#22bfd4'),
   option("width","幅","Width","range",6,{"min": 2, "max": 12, "step": 0.5}),
   option("text","文字","Text","text","ORPHE",{"maxLength": 32})], (THREE, options) => createProp("led-screen", THREE, options));
export default descriptor;
