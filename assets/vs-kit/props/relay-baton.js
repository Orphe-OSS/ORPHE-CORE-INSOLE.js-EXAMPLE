import { define, option, seedOption } from '../venues/_shared.js';
import { createProp } from './_build.js';

export const descriptor = define("prop-relay-baton", "prop", "リレーバトン", "Relay baton", "受け渡しを演出する小さなバトンです。", "A lightweight baton for relay hand-offs.", ["athletics"],
  [seedOption,
   option('color','色','Colour','color','#22bfd4')], (THREE, options) => createProp("relay-baton", THREE, options));
export default descriptor;
