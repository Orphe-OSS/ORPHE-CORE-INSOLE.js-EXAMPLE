import {define,option,seedOption} from '../venues/_shared.js';
import {particles} from './_effects.js';
export const descriptor=define('env-particles','env','粒子の演出','Particles','紙吹雪や足元の砂ぼこり、打撃の粒子を出せます。','Seeded confetti, sparks, dust, impact bursts or floating motes.', ['particles','animated'],[
  option('style','種類','Style','select','confetti',{choices:['confetti','sparks','dust','impact','motes']}),
  option('count','数','Count','range',240,{min:10,max:1000,step:10}),option('spread','広がり','Spread','range',8,{min:1,max:30,step:1}),
  option('color','色','Colour','color','#e0c99f'),seedOption],particles);
export default descriptor;
