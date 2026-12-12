import {define,option,seedOption} from '../venues/_shared.js';
import {flashes} from './_effects.js';
export const descriptor=define('env-camera-flashes','env','観客席のフラッシュ','Camera flashes','観客席で小さな光が時々きらめきます。','Occasional seeded camera flashes around the stands.', ['audience','light'],[
  option('radius','半径','Radius','range',35,{min:3,max:100,step:1}),option('intensity','強さ','Intensity','range',0.5,{min:0,max:1,step:0.05}),seedOption],flashes);
export default descriptor;
