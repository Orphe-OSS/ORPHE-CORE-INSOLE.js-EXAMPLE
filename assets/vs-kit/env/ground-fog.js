import {define,option,seedOption} from '../venues/_shared.js';
import {fog} from './_effects.js';
export const descriptor=define('env-ground-fog','env','地面の霧','Ground fog','床の近くを薄い霧がゆっくり流れます。','Soft procedural ground wisps without scene-wide fog changes.', ['fog','atmosphere'],[
  option('width','範囲','Area width','range',20,{min:2,max:100,step:2}),option('density','濃さ','Density','range',0.2,{min:0,max:0.6,step:0.02}),option('color','色','Colour','color','#9db9ca'),seedOption],fog);
export default descriptor;
