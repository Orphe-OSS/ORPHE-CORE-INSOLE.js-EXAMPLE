import { define, option, seedOption } from '../venues/_shared.js';
import { createProp } from './_build.js';

export const descriptor = define("prop-table-tennis-ball", "prop", "卓球ボール", "Table-tennis ball", "卓上のゲームに使える小さな白い球です。", "A small pale ball for table games.", ["ball"],
  [seedOption], (THREE, options) => createProp("table-tennis-ball", THREE, options));
export default descriptor;
