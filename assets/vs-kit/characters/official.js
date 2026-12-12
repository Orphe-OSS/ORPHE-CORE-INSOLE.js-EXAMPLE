import { athleteOptions, createAthlete } from './athlete.js';
import { animations, officialAnimations } from './motion.js';
import { label, option, optionsFor } from './_shared.js';
export const descriptor = {
  id: 'character-official', kind: 'character', rig: 'full', name: label('審判・スターター・コーチ', 'Official / starter / coach'),
  summary: label('旗や合図で進行を伝えるスタッフです。競技の開始や判定に使えます。', 'A rigged official with flags, start signals and a coach clipboard.'),
  tags: ['official', 'rigged', 'track', 'boxing'],
  options: [option('role', '役割', 'Role', 'select', 'referee', { choices: ['referee', 'starter', 'coach'] }),
    option('flag', '旗', 'Flag', 'boolean', true), option('count', 'カウント', 'Count', 'range', 1, { min: 1, max: 10, step: 1 }),
    ...athleteOptions.filter(d => !['uniform', 'racket', 'gloves', 'coreHands', 'coreShoes', 'number', 'nameText'].includes(d.key)).map(d => ({ ...d, default: d.key === 'primary' ? '#dbe9e8' : d.key === 'hair' ? 'swept' : d.key === 'build' ? 'fighter' : d.key === 'muscle' ? .15 : d.key === 'height' ? 1.76 : d.default }))],
  create(THREE, input = {}) {
    const options = optionsFor(descriptor, input);
    const athlete = createAthlete(THREE, { ...options, uniform: 'training', number: '', nameText: '', coreShoes: false }, {
      name: descriptor.id, animations: [...animations, ...officialAnimations],
      build(body, glow, rig, o) {
        if (options.role === 'referee') for (const x of [-.12, -.06, 0, .06, .12]) body.box('chest', o.secondary, [x, -.015, .139], [.026, .23, .009]);
        body.box('chest', o.accent, [.112, .055, .15], [.05,.04,.008]);
        if (options.role === 'coach') body.box('chest', o.secondary, [-.10,.04,.145],[.07,.067,.012]);
        for (const sign of [-1,1]) body.box('chest',o.accent,[sign*.032,.09,.14],[.009,.12,.009],[0,0,sign*-.35]);
        body.box('chest', '#b7c6d3', [0, .035, .155], [.02, .026, .035]);
        if (options.flag) {
          body.tube('handR', o.secondary, [0, -.27, 0], .009, .009, .48);
          const cloth = new THREE.PlaneGeometry(.27,.20,6,3), p = cloth.attributes.position;
          for(let i=0;i<p.count;i++) p.setZ(i,.016*Math.sin(p.getX(i)*28)*(p.getX(i)+.135)/.27);
          cloth.computeVertexNormals();
          body.add(cloth,'handR',o.accent,[.135,-.37,0]);
          const back = new THREE.PlaneGeometry(.27,.20,6,3);
          const bp=back.attributes.position;for(let i=0;i<bp.count;i++)bp.setZ(i,-.016*Math.sin(-bp.getX(i)*28)*(-bp.getX(i)+.135)/.27);
          back.computeVertexNormals();body.add(back,'handR',o.accent,[.135,-.37,-.001],[1,1,1],[0,Math.PI,0]);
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
    athlete.setState('count', options.count); athlete.bounds = { radius: athlete.measurements.height * .82, height: athlete.measurements.height + (options.flag ? .62 : .20) }; return athlete;
  },
};
export default descriptor;
