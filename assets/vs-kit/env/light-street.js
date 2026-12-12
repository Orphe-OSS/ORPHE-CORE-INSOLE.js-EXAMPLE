import {define,option} from '../venues/_shared.js';
import {lightRig} from './_effects.js';
export const descriptor=define('env-light-street','env','屋外コースの照明','Street course lights','会場と同じ照明を、単独でも使えます。','The matching venue light rig as a standalone object.',['lighting','street'],[
  option('time','時間帯','Time of day','select','day',{choices:['day','morning','sunset','evening','night']}),
  option('intensity','明るさ','Intensity','range',1,{min:0,max:4,step:0.1})],(T,o)=>lightRig(T,o,'street'));
export default descriptor;
