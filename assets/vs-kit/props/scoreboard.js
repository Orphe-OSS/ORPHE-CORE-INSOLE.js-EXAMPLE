import { define, option, seedOption } from '../venues/_shared.js';
import { createProp } from './_build.js';

export const descriptor = define("prop-scoreboard", "prop", "スコアボード", "Scoreboard", "文字や経過時間をその場で更新できます。", "A live canvas display with an elapsed timer mode.", ["stage"],
  [seedOption,
   option('color','色','Colour','color','#22bfd4'),
   option("width","幅","Width","range",3,{"min": 1, "max": 8, "step": 0.5}),
   option("text","文字","Text","text","00 : 00",{"maxLength": 32}),
   option("timer","タイマーを動かす","Run timer","boolean",false,{})], (THREE, options) => createProp("scoreboard", THREE, options));
export default descriptor;
