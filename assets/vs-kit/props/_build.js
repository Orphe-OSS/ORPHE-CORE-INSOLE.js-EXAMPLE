import { workshop,v3,compact } from './_shared.js';
import { athletics } from './_athletics.js';
import { balls } from './_balls.js';
import { fitness } from './_fitness.js';
import { stageProps } from './_stage.js';
import { hardware } from './_hardware.js';

// Public descriptors retain their IDs/options; construction is grouped by craft.
const families = [
  ['hurdle starting-blocks relay-baton finish-tape lane-cones distance-board takeoff-board high-jump podium medal trophy', athletics],
  ['soccer-ball basketball volleyball tennis-ball table-tennis-ball soccer-goal basketball-hoop volleyball-net tennis-net table-tennis-table racket paddle', balls],
  ['punching-bag speed-ball punch-pads dumbbells jump-rope yoga-mat agility-ladder balance-board', fitness],
  ['scoreboard led-screen timing-gate countdown-lights flag banner barrier-fence camera-crane camera-drone speaker-stack confetti-cannon checkpoint-ring target-panels footprint-markers water-bottle bench', stageProps],
  ['core shoe-core insole', hardware],
];
const makers = new Map(families.flatMap(([names,make])=>names.split(' ').map(name=>[name,make])));
export function createProp(type,T,o){
  const make=makers.get(type);if(!make)throw new Error('Unknown prop: '+type);
  const b=workshop(T,'prop-'+type,o.seed),anchors={origin:v3(T)};
  const [radius,height]=make(type,b,o,anchors);
  return compact(b,b.finish(anchors,{radius,height}));
}
