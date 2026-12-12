import {define,option} from '../venues/_shared.js';
import {lightRig} from './_effects.js';
export const descriptor=define('env-light-future','env','未来アリーナの照明','Future arena lights','会場と同じ照明を、単独でも使えます。','The matching venue light rig as a standalone object.',['lighting','future'],[
  option('time','時間帯','Time of day','select','night',{choices:['day','morning','sunset','evening','night']}),
  option('intensity','明るさ','Intensity','range',1,{min:0,max:4,step:0.1})],(T,o)=>lightRig(T,o,'future'));
export default descriptor;
