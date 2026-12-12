import { define, option, seedOption } from '../venues/_shared.js';
import { createProp } from './_build.js';

export const descriptor = define("prop-barrier-fence", "prop", "バリアフェンス", "Barrier fence", "コースの境界や観客席を区切ります。", "A portable barrier for course boundaries.", ["stage"],
  [seedOption,
   option('color','色','Colour','color','#22bfd4')], (THREE, options) => createProp("barrier-fence", THREE, options));
export default descriptor;
