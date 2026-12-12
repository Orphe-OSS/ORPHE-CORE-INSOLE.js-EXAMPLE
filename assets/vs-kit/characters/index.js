import athlete from './athlete.js';
import official from './official.js';
import crowdPerson from './crowd-person.js';
import rivalHologram from './rival-hologram.js';
import robot from './robot.js';
import mascot from './mascot.js';
export const descriptors = Object.freeze([athlete, official, crowdPerson, rivalHologram, robot, mascot]);
export { athlete, official, crowdPerson, rivalHologram, robot, mascot };
export { skeleton, jointNames } from './skeleton.js';
export { skinTones, hairStyles, uniforms } from './athlete.js';
export { createCrowdBatch } from './crowd-person.js';
// Fictional looks, not names or likenesses of real athletes.
export const presets = Object.freeze({
  cyanRunner: { name: { ja: 'シアン・ランナー', en: 'Cyan runner' }, options: { build: 'slim', hair: 'short', uniform: 'track', skinTone: '#653c29', primary: '#22cde8', number: '01' } },
  limeSprinter: { name: { ja: 'ライム・スプリンター', en: 'Lime sprinter' }, options: { build: 'standard', hair: 'tied', uniform: 'track', skinTone: '#edc3a5', primary: '#b6ff3c', secondary: '#153728', number: '02' } },
  coralCaptain: { name: { ja: 'コーラル・キャプテン', en: 'Coral captain' }, options: { build: 'power', hair: 'curly', uniform: 'team', skinTone: '#42291f', primary: '#ff6b8f', number: '03' } },
  blueCourt: { name: { ja: 'ブルー・コート', en: 'Blue court' }, options: { build: 'slim', hair: 'bob', uniform: 'team', skinTone: '#c58b62', primary: '#628bff', racket: true, number: '04' } },
  amberBoxer: { name: { ja: 'アンバー・ボクサー', en: 'Amber boxer' }, options: { build: 'power', hair: 'shaved', uniform: 'boxing', skinTone: '#aa714d', primary: '#ffb44f', number: '' } },
  mintBoxer: { name: { ja: 'ミント・ボクサー', en: 'Mint boxer' }, options: { build: 'standard', hair: 'braids', uniform: 'boxing', skinTone: '#f4d8c4', primary: '#4ee8be', number: '' } },
  roseTraining: { name: { ja: 'ローズ・トレーニング', en: 'Rose training' }, options: { build: 'slim', hair: 'long', uniform: 'training', skinTone: '#885337', primary: '#e07da8', number: '07' } },
  duskTraining: { name: { ja: '夕暮れのトレーニング', en: 'Dusk training' }, options: { build: 'power', hair: 'cap', uniform: 'training', skinTone: '#dca67f', primary: '#8269c4', number: '08' } },
  neonRunner: { name: { ja: 'ネオン・ランナー', en: 'Neon runner' }, options: { build: 'standard', hair: 'swept', uniform: 'futuristic', skinTone: '#653c29', primary: '#26395d', accent: '#22e3ff', number: '09' } },
  limeFuture: { name: { ja: 'ライムの未来', en: 'Lime future' }, options: { build: 'power', hair: 'curly', uniform: 'futuristic', skinTone: '#edc3a5', primary: '#213a37', accent: '#b6ff3c', number: '10' } },
  skyTrack: { name: { ja: 'スカイ・トラック', en: 'Sky track' }, options: { build: 'standard', hair: 'braids', uniform: 'track', skinTone: '#42291f', primary: '#e1f1ff', headband: true, wristbands: true, number: '11' } },
  violetCourt: { name: { ja: 'バイオレット・コート', en: 'Violet court' }, options: { build: 'slim', hair: 'long', uniform: 'team', skinTone: '#f4d8c4', primary: '#b991ff', racket: true, number: '12' } },
});
export default descriptors;
