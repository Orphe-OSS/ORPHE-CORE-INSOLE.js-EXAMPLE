import { createAthlete, athleteOptions } from './athlete.js';
import { label, option, optionsFor } from './_shared.js';
export const descriptor = {
  id: 'character-rival-hologram', kind: 'character', name: label('ホログラムのライバル', 'Hologram rival'),
  summary: label('自分の記録と競うための半透明の選手です。アスリートと同じ動きを使えます。', 'An emissive ghost athlete for racing your personal best, with the full athlete rig.'),
  tags: ['ghost', 'replay', 'rigged', 'futuristic'],
  options: [option('color', '光の色', 'Glow color', 'color', '#22e3ff'),
    option('style', '表示', 'Appearance', 'select', 'wireframe', { choices: ['wireframe', 'solid'] }),
    option('opacity', '濃さ', 'Opacity', 'range', .55, { min: .15, max: .9, step: .05 }),
    ...athleteOptions.filter(d => ['build', 'height', 'hair', 'seed'].includes(d.key))],
  create(THREE, input = {}) {
    const o = optionsFor(descriptor, input);
    const result = createAthlete(THREE, { ...o, uniform: 'training', number: '', face: 'none', coreShoes: false, primary: o.color, secondary: o.color, accent: o.color, skinTone: '#c58b62' });
    result.object.name = descriptor.id;
    result.object.traverse(mesh => {
      if (!mesh.isMesh) return;
      const m = mesh.material; m.vertexColors = false; m.color.set(o.color); m.emissive.set(o.color); m.emissiveIntensity = .8;
      m.transparent = true; m.opacity = o.opacity; m.depthWrite = false; m.wireframe = o.style === 'wireframe'; m.needsUpdate = true;
      mesh.castShadow = false;
    });
    return result;
  },
};
export default descriptor;
