import {define,option} from '../venues/_shared.js';
import {beams} from './_effects.js';
export const descriptor=define('env-light-beams','env','光の柱','Light beams','後処理なしで使える、透ける照明の柱です。','A translucent spotlight cone for stages or window-light accents.', ['light','atmosphere'],[
  option('height','高さ','Height','range',8,{min:1,max:30,step:0.5}),option('radius','床の広がり','Ground radius','range',2,{min:0.2,max:10,step:0.1}),
  option('targetX','照射位置 X','Target X','range',0,{min:-20,max:20,step:0.5}),option('targetZ','照射位置 Z','Target Z','range',0,{min:-20,max:20,step:0.5}),
  option('opacity','濃さ','Opacity','range',0.12,{min:0,max:0.25,step:0.01}),option('color','色','Colour','color','#c9e8ff')],beams);
export default descriptor;
