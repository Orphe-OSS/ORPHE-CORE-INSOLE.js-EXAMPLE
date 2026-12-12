import {define,option,seedOption} from '../venues/_shared.js';
import {weather} from './_effects.js';
export const descriptor=define('env-weather','env','雨と雪','Weather','屋外コースに軽い雨や雪を加えます。','Light instanced rain or snow for outdoor courses.', ['weather','outdoor'],[
  option('style','天気','Weather','select','rain',{choices:['rain','snow']}),option('count','粒の数','Particles','range',350,{min:50,max:1500,step:50}),option('width','範囲','Area width','range',30,{min:5,max:100,step:5}),seedOption],weather);
export default descriptor;
