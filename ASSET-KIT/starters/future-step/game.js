import { boot, THREE } from '../common.js';

const beats = 24, interval = .65, lead = 1.8;
let combo = 0, best = 0, hits = 0, next = 0;
const judged = new Uint8Array(beats);
const pulse = { x: 0, z: -8 };
const markers = [];

const app = boot({
  game: 'ASSET-KIT-FUTURE-STEP',
  venue: 'venue-future-arena',
  options: { layout: 'lane', seed: 3 },
  title: ['左右のリズムを、光に。', 'Turn your rhythm into light.'],
  help: [
    '足跡が手前の光る線に来たら、左はA / ←、右はD / →を押します。24拍でフィニッシュです。',
    'When a footprint reaches the glowing line, press A / ← for left or D / → for right. Finish after 24 beats.',
  ],
  restart() {
    combo = best = hits = next = 0;
    judged.fill(0); runner.play('idle');
    app.camera([0, 5.4, -17], [0, .65, -4.5]);
    for (const mark of markers) mark.object.visible = true;
  },
  input(side, t) {
    const i = Math.round((t - lead) / interval);
    if (i < 0 || i >= beats || judged[i]) return;
    if (Math.abs(t - (lead + i * interval)) < .22 && side === i % 2) {
      judged[i] = 1;
      runner.play('ready', { loop: false, fade: .08 });
      hits++; combo++; best = Math.max(best, combo);
      // The camera faces +Z, so screen-left is world +X.
      pulse.x = side ? -1 : 1;
      app.field.setState('footstep', pulse);
      markers[i].object.visible = false;
    } else {
      combo = 0;
    }
  },
  frame(dt, t, active) {
    if (!active) return;
    for (let i = 0; i < beats; i++) {
      const until = lead + i * interval - t;
      markers[i].object.position.z = -8 + until * 6;
      markers[i].object.visible = !judged[i] && until > -.25 && until < 3.8;
    }
    while (next < beats && t > lead + next * interval + .22) {
      if (!judged[next]) { combo = 0; judged[next] = 2; }
      next++;
    }
    app.hud(`${combo} COMBO · ${hits}/${beats}`);
    if (t > lead + (beats - 1) * interval + .5) {
      runner.play('celebrate');
      app.camera([-.9, 2.3, 1], [1.6, runner.bounds.height * .5, -6]);
      app.finish({ score: hits, maxCombo: best, durationS: +t.toFixed(2) });
      app.result(`${hits} / ${beats} · BEST ${best}`);
    }
  },
});

for (let i = 0; i < beats; i++) {
  const mark = app.add('prop-footprint-markers', {}, [i % 2 ? -1 : 1, .012, -8 + (lead + i * interval) * 6]);
  mark.object.scale.setScalar(3.2);
  mark.setState('active', i % 2 ? 'right' : 'left');
  mark.object.visible = i < 5;
  markers.push(mark);
}
const ring = app.add('prop-checkpoint-ring', { color: '#22e3ff', radius: .7 }, [0, .04, -8]);
ring.object.rotation.x = -Math.PI / 2;
ring.object.scale.set(2, 1, 1);

// A broad emissive threshold stays legible on a phone; dispose with the scene.
const line = new THREE.Mesh(new THREE.BoxGeometry(4, .025, .14), new THREE.MeshBasicMaterial({ color: '#b6ff3c' }));
line.position.set(0, .06, -8);
app.stage?.scene.add(line);
window.addEventListener('pagehide', () => { line.geometry.dispose(); line.material.dispose(); }, { once: true });
const runner = app.add('character-athlete', { build: 'gymnast', presentation: 'female', height: 1.54, uniform: 'futuristic', primary: '#22e3ff' }, [1.6, 0, -6]);
runner.play('idle');
app.camera([0, 5.4, -17], [0, .65, -4.5]);
window.__starter = { app, get state() { return { combo, best, hits, next, time: app.time, active: app.active }; } };
