import { createAthlete, athleteOptions } from './athlete.js';
import { label, option, optionsFor, measure } from './_shared.js';
export const descriptor = {
  id: 'character-rival-hologram', kind: 'character', rig: 'full', name: label('ホログラムのライバル', 'Hologram rival'),
  summary: label('自分の記録と競うための光る選手です。アスリートと同じ動きを使えます。', 'A luminous, scan-lined replay athlete with the full athlete rig.'),
  tags: ['ghost', 'replay', 'rigged', 'futuristic'],
  options: [option('color', '光の色', 'Glow color', 'color', '#22e3ff'),
    option('style', '表示', 'Appearance', 'select', 'wireframe', { choices: ['wireframe', 'solid'] }),
    option('opacity', '濃さ', 'Opacity', 'range', .55, { min: .15, max: .9, step: .05 }),
    ...athleteOptions.filter(d => ['build', 'height', 'hair', 'seed'].includes(d.key))],
  create(THREE, input = {}) {
    const o = optionsFor(descriptor, input);
    const result = createAthlete(THREE, { ...o, uniform: 'training', number: '', face: 'none', coreShoes: false, rim: false, primary: o.color, secondary: o.color, accent: o.color }, { shadow: false });
    result.object.name = descriptor.id;
    const clock = { value: 0 }, oldTextures = new Set();
    result.object.traverse(mesh => {
      if (!mesh.isMesh) return;
      const m = mesh.material;
      if (m.map) oldTextures.add(m.map); m.map = null;
      m.vertexColors = false; m.color.set(o.color); m.emissive.set(o.color); m.emissiveIntensity = 1.2;
      m.transparent = true; m.opacity = o.opacity; m.depthWrite = false; m.roughness = .25;
      // A scan grid keeps the solid silhouette; triangle wireframes erase it at game distance.
      m.onBeforeCompile = shader => {
        shader.uniforms.uHoloTime = clock;
        shader.vertexShader = 'varying vec3 vHoloPosition;\n' + shader.vertexShader.replace('#include <project_vertex>', 'vHoloPosition = transformed;\n#include <project_vertex>');
        shader.fragmentShader = 'varying vec3 vHoloPosition; uniform float uHoloTime;\n' + shader.fragmentShader.replace('#include <dithering_fragment>', `
          float scan = pow(.5 + .5 * sin(vHoloPosition.y * 210.0 - uHoloTime * 2.0), 12.0);
          float edge = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 2.4);
          float grid = ${o.style === 'wireframe' ? 'pow(.5 + .5 * sin(vHoloPosition.x * 120.0), 22.0) * .24' : '0.0'};
          gl_FragColor.rgb *= .80 + scan * .30 + grid;
          gl_FragColor.rgb += vec3(.25, .40, .42) * edge;
          gl_FragColor.a = min(1.0, opacity * (.7 + .3 * scan) + .5 * edge);
          #include <dithering_fragment>`);
      };
      m.customProgramCacheKey = () => `orphe-hologram-v2-${o.style}`; m.needsUpdate = true;
      mesh.castShadow = false;
    });
    for (const t of oldTextures) t.dispose();
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.34, .007, 4, 40), new THREE.MeshBasicMaterial({ color: o.color, transparent: true, opacity: .65, depthWrite: false, toneMapped: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = .008; result.object.add(ring);
    const update = result.update;
    result.update = (dt, t) => { clock.value = Number.isFinite(t) ? t : clock.value + Math.max(0, Number.isFinite(dt) ? dt : 0); update(dt, t); };
    result.stats = measure(result.object); return result;
  },
};
export default descriptor;
