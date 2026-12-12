import athlete from './athlete.js';
import official from './official.js';
import crowdPerson from './crowd-person.js';
import rivalHologram from './rival-hologram.js';
import robot from './robot.js';
import mascot from './mascot.js';
export const descriptors = Object.freeze([athlete, official, crowdPerson, rivalHologram, robot, mascot]);
export { athlete, official, crowdPerson, rivalHologram, robot, mascot };
export { skeleton, jointNames, measurements } from './skeleton.js';
export { skinTones, hairStyles, uniforms } from './athlete.js';
export { createCrowdBatch } from './crowd-person.js';
// Fictional looks, not names or likenesses of real athletes.
export const presets = Object.freeze({
  cyanRunner: { name: { ja: 'シアン・ランナー', en: 'Cyan runner' }, options: { build: 'slim', hair: 'short', uniform: 'track', skinTone: '#653c29', primary: '#22e3ff', accent: '#e7c76e', expression: 'focus', seed: 11, number: '01' } },
  limeSprinter: { name: { ja: 'ライム・スプリンター', en: 'Lime sprinter' }, options: { build: 'standard', hair: 'tied', uniform: 'track', skinTone: '#edc3a5', primary: '#b6ff3c', secondary: '#153728', accent: '#e9efe2', hairColor: '#714f37', seed: 22, number: '02' } },
  coralCaptain: { name: { ja: 'コーラル・キャプテン', en: 'Coral captain' }, options: { build: 'power', hair: 'curly', uniform: 'team', skinTone: '#42291f', primary: '#ff6b8f', accent: '#dce8ef', expression: 'smile', seed: 33, number: '03' } },
  blueCourt: { name: { ja: 'ブルー・コート', en: 'Blue court' }, options: { build: 'slim', hair: 'bob', uniform: 'team', skinTone: '#c58b62', primary: '#628bff', racket: true, accent: '#efbb72', hairColor: '#34253a', seed: 44, number: '04' } },
  amberBoxer: { name: { ja: 'アンバー・ボクサー', en: 'Amber boxer' }, options: { build: 'power', hair: 'shaved', uniform: 'boxing', skinTone: '#aa714d', primary: '#e9ad53', secondary: '#614435', accent: '#e6dfc3', expression: 'focus', seed: 55, number: '' } },
  mintBoxer: { name: { ja: 'ミント・ボクサー', en: 'Mint boxer' }, options: { build: 'standard', hair: 'braids', uniform: 'boxing', skinTone: '#f4d8c4', primary: '#5bdcbb', secondary: '#203e47', accent: '#e7e3ca', hairColor: '#8b5537', seed: 66, number: '' } },
  roseTraining: { name: { ja: 'ローズ・トレーニング', en: 'Rose training' }, options: { build: 'slim', hair: 'long', uniform: 'training', skinTone: '#885337', primary: '#e07da8', secondary: '#493343', accent: '#e9bf74', hairColor: '#302735', seed: 77, number: '07' } },
  duskTraining: { name: { ja: '夕暮れのトレーニング', en: 'Dusk training' }, options: { build: 'power', hair: 'cap', uniform: 'training', skinTone: '#dca67f', primary: '#8269c4', secondary: '#283958', accent: '#aad7ec', seed: 88, number: '08' } },
  neonRunner: { name: { ja: 'ネオン・ランナー', en: 'Neon runner' }, options: { build: 'standard', hair: 'swept', uniform: 'futuristic', skinTone: '#653c29', primary: '#26395d', accent: '#22e3ff', hairColor: '#353143', seed: 99, number: '09' } },
  limeFuture: { name: { ja: 'ライムの未来', en: 'Lime future' }, options: { build: 'power', hair: 'curly', uniform: 'futuristic', skinTone: '#edc3a5', primary: '#213a37', accent: '#b6ff3c', hairColor: '#7c5139', seed: 110, number: '10' } },
  skyTrack: { name: { ja: 'スカイ・トラック', en: 'Sky track' }, options: { build: 'standard', hair: 'braids', uniform: 'track', skinTone: '#42291f', primary: '#dbe9e8', headband: true, wristbands: true, accent: '#e7bc67', expression: 'smile', seed: 121, number: '11' } },
  violetCourt: { name: { ja: 'バイオレット・コート', en: 'Violet court' }, options: { build: 'slim', hair: 'long', uniform: 'team', skinTone: '#f4d8c4', primary: '#b991ff', racket: true, accent: '#75dece', hairColor: '#704839', seed: 132, number: '12' } },
});
export default descriptors;
