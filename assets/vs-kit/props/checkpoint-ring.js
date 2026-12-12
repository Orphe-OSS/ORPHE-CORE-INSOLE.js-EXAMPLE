import { define, option, seedOption } from '../venues/_shared.js';
import { createProp } from './_build.js';

export const descriptor = define("prop-checkpoint-ring", "prop", "チェックポイントリング", "Checkpoint ring", "通過目標に使え、取得時に縮められます。", "A glowing passage target with a collected state.", ["stage"],
  [seedOption,
   option('color','色','Colour','color','#22bfd4'),
   option("radius","半径","Radius","range",1.2,{"min": 0.25, "max": 3, "step": 0.05})], (THREE, options) => createProp("checkpoint-ring", THREE, options));
export default descriptor;
