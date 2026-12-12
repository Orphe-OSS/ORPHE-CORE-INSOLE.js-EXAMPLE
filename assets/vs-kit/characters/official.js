import { athleteOptions, createAthlete } from './athlete.js';
import { animations, officialAnimations } from './motion.js';
import { label, option, optionsFor } from './_shared.js';
export const descriptor = {
  id: 'character-official', kind: 'character', name: label('審判・スターター・コーチ', 'Official / starter / coach'),
  summary: label('旗や合図で進行を伝えるスタッフです。競技の開始や判定に使えます。', 'A rigged official with flags, start signals and a coach clipboard.'),
  tags: ['official', 'rigged', 'track', 'boxing'],
  options: [option('role', '役割', 'Role', 'select', 'referee', { choices: ['referee', 'starter', 'coach'] }),
    option('flag', '旗', 'Flag', 'boolean', true), option('count', 'カウント', 'Count', 'range', 1, { min: 1, max: 10, step: 1 }),
    ...athleteOptions.filter(d => !['uniform', 'racket', 'gloves', 'coreHands', 'coreShoes', 'number', 'nameText'].includes(d.key)).map(d => ({ ...d, default: d.key === 'primary' ? '#f4f7ff' : d.key === 'hair' ? 'swept' : d.default }))],
  create(THREE, input = {}) {
    const options = optionsFor(descriptor, input);
    const athlete = createAthlete(THREE, { ...options, uniform: 'team', number: '', nameText: '', coreShoes: false }, {
      name: descriptor.id, animations: [...animations, ...officialAnimations],
      build(body, glow, rig, o) {
        if (options.role === 'referee') for (const x of [-.12, -.06, 0, .06, .12]) body.box('chest', o.secondary, [x, .005, .108], [.024, .17, .008]);
        body.tube('neck', o.accent, [0, -.02, .02], .065, .065, .008);
        body.box('chest', '#b7c6d3', [0, .10, .128], [.02, .026, .035]);
        if (options.flag) {
          body.tube('handR', o.secondary, [0, -.27, 0], .009, .009, .48);
          body.box('handR', o.accent, [.115, -.37, 0], [.23, .17, .009]);
          body.box('handR', o.primary, [.115, -.37, .006], [.13, .10, .003]);
        }
        if (options.role === 'starter') {
          body.box('handR', o.secondary, [0, -.06, .025], [.035, .11, .04]);
          body.box('handR', o.accent, [0, -.12, .05], [.045, .04, .13]);
        }
        if (options.role === 'coach' || options.role === 'referee') {
          body.box('handL', o.secondary, [0, -.07, .045], [.18, .25, .025]);
          body.add(new THREE.PlaneGeometry(.15, .20), 'handL', '#ffffff', [0, -.07, .059], [1, 1, 1], [0, 0, 0], [0, 0, .5, .5]);
          body.box('handL', '#b7c6d3', [0, .057, .061], [.065, .02, .012]);
        }
      },
      setState(name, value, { atlas }) {
        if (name !== 'count' || !Number.isFinite(Number(value))) return false;
        atlas.print?.(Math.max(1, Math.min(10, Math.round(value)))); return true;
      },
    });
    athlete.setState('count', options.count); athlete.bounds = { radius: 1.35 * options.height, height: (options.flag ? 2.7 : 2.15) * options.height }; return athlete;
  },
};
export default descriptor;
