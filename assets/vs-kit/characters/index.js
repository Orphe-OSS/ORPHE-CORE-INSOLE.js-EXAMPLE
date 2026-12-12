import athlete from './athlete.js';
import official from './official.js';
import crowdPerson from './crowd-person.js';
import rivalHologram from './rival-hologram.js';
import robot from './robot.js';
import mascot from './mascot.js';
export const descriptors = Object.freeze([athlete, official, crowdPerson, rivalHologram, robot, mascot]);
export { athlete, official, crowdPerson, rivalHologram, robot, mascot };
export { skeleton, jointNames, measurements, builds, buildAliases, proportions } from './skeleton.js';
export { skinTones, hairStyles, uniforms } from './athlete.js';
export { createCrowdBatch } from './crowd-person.js';
// Fictional looks; every event physique appears in both presentations.
const roster = [
  ['cyanRunner','シアン・ランナー','Cyan runner','distance','male',1.78,'short','distance',6,'#22e3ff','#132543','#e7c76e'],
  ['limeSprinter','ライム・スプリンター','Lime sprinter','sprinter','female',1.72,'tied','crop',1,'#b6ff3c','#153728','#e9efe2'],
  ['coralCaptain','コーラル・スローアー','Coral thrower','thrower','female',1.84,'curly','throwing',7,'#ff6b8f','#33283e','#dce8ef'],
  ['blueCourt','ブルー・コート','Blue court','court','male',2.05,'fade','court',3,'#628bff','#192f55','#efbb72'],
  ['amberBoxer','アンバー・ボクサー','Amber boxer','fighter','male',1.86,'shaved','boxing',4,'#e9ad53','#614435','#e6dfc3'],
  ['mintBoxer','ミント・ボクサー','Mint boxer','fighter','female',1.67,'braids','boxing',0,'#5bdcbb','#203e47','#e7e3ca'],
  ['roseTraining','ローズ・ジャンパー','Rose jumper','jumper','female',1.86,'ponytail','crop',5,'#e07da8','#493343','#e9bf74'],
  ['duskTraining','夕暮れのスローアー','Dusk thrower','thrower','male',1.97,'buzz','throwing',2,'#8269c4','#283958','#aad7ec'],
  ['neonRunner','ネオン・ランナー','Neon runner','sprinter','male',1.84,'swept','sprint',6,'#26395d','#122d40','#22e3ff'],
  ['limeFuture','ライム・ジムナスト','Lime gymnast','gymnast','male',1.62,'curly','gymnast',1,'#213a37','#18272b','#b6ff3c'],
  ['skyTrack','スカイ・スイマー','Sky swimmer','swimmer','female',1.78,'braids','swim',7,'#60bacc','#173b52','#e7bc67'],
  ['violetCourt','バイオレット・コート','Violet court','court','female',1.96,'long','court',0,'#b991ff','#3c2a59','#75dece'],
  ['sandDistance','サンド・ランナー','Sand runner','distance','female',1.60,'tied','distance',2,'#e6ba7b','#38463d','#f4f7ff'],
  ['silverJumper','シルバー・ジャンパー','Silver jumper','jumper','male',1.98,'afro','sprint',7,'#d5e3ec','#2c394c','#a9dbe5'],
  ['tideSwimmer','タイド・スイマー','Tide swimmer','swimmer','male',1.93,'buzz','swim',4,'#4fc7b1','#183b46','#e7dc8a'],
  ['pearlGymnast','パール・ジムナスト','Pearl gymnast','gymnast','female',1.52,'bob','gymnast',3,'#edbfd5','#57324a','#f4e6dd'],
];
const tones=['#f4d8c4','#edc3a5','#dca67f','#c58b62','#aa714d','#885337','#653c29','#42291f'];
export const presets=Object.freeze(Object.fromEntries(roster.map(([key,ja,en,build,presentation,height,hair,uniform,tone,primary,secondary,accent],i)=>[key,Object.freeze({name:{ja,en},options:{build,presentation,height,hair,uniform,skinTone:tones[tone],primary,secondary,accent,expression:'focus',muscle:.70,number:String(i+1).padStart(2,'0'),seed:(i+1)*11,coreShoes:uniform!=='swim'&&uniform!=='gymnast',swimCap:uniform==='swim',goggles:uniform==='swim',hairColor:i%3===1?'#67432d':'#201b25'}})])));
export default descriptors;
