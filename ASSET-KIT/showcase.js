import * as THREE from 'three';
import stadium from '../assets/vs-kit/venues/athletics-stadium.js';
import athlete from '../assets/vs-kit/characters/athlete.js';
import blocks from '../assets/vs-kit/props/starting-blocks.js';
import hurdle from '../assets/vs-kit/props/hurdle.js';

// The hero borrows the thumbnail renderer; its visible canvas is only a 2D copy.
export function createShowcase(canvas, renderer) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(43, 1.6, .04, 1200);
  const instances = [], context = canvas.getContext('2d');
  const venue = stadium.create(THREE, { layout: 'straight100', time: 'night', seed: 7 }); instances.push(venue); scene.add(venue.object);
  const start = venue.anchors.startLine.clone(); start.z += 9;
  for (let i = 0; i < 3; i++) {
    const runner = athlete.create(THREE, { build: ['sprinter','jumper','court'][i], presentation: i===1?'female':'male', height:[1.84,1.78,2.05][i], primary: ['#22e3ff', '#ff795c', '#b6ff3c'][i], hair: ['short', 'tied', 'swept'][i], number: String(i + 1).padStart(2, '0'), seed: i + 2 });
    runner.object.position.set(start.x + (i - 1) * 1.4, 0, start.z + 3 + i * .35); runner.object.rotation.y = Math.PI;
    runner.play('run'); runner.update?.(.18 + i * .12, .18 + i * .12); scene.add(runner.object); instances.push(runner);
    const block = blocks.create(THREE); block.object.position.set(start.x + (i-1)*1.4,0,start.z+5); scene.add(block.object); instances.push(block);
  }
  for (let i = 0; i < 3; i++) { const prop = hurdle.create(THREE); prop.object.position.set(start.x + (i-1)*1.4,0,start.z+13); scene.add(prop.object); instances.push(prop); }
  camera.position.set(start.x + 4.5, 2.0, start.z - 1.8); camera.lookAt(start.x, 1.0, start.z + 3.4);
  const heroTarget=new THREE.Vector3(start.x,1,start.z+3.4), heroOffset=camera.position.clone().sub(heroTarget);
  let stopped = false, raf = 0, previous = 0, visible = true, last = 0, paused = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const observer = new IntersectionObserver(entries => { visible = entries[0].isIntersecting; }); observer.observe(canvas);
  function draw(time = 0, force = false) {
    if (stopped) return;
    if (!force && (!visible || document.hidden || paused || time - last < 60)) return;
    const dt = previous ? Math.min(.06, (time-previous)/1000) : 0; previous = time; last = time;
    for (const instance of instances) instance.update?.(dt, time/1000);
    const rect = canvas.getBoundingClientRect(), w = Math.min(1280, Math.round(rect.width * Math.min(devicePixelRatio, 2))) || 960, h = Math.min(720, Math.round(w / Math.max(.5, rect.width / rect.height))) || 600;
    if (canvas.width !== w || canvas.height !== h) { canvas.width=w; canvas.height=h; }
    camera.aspect = w/h; camera.position.copy(heroOffset).multiplyScalar(Math.max(1,1.4/camera.aspect)).add(heroTarget); camera.lookAt(heroTarget); camera.updateProjectionMatrix();
    renderer.setSize(w,h,false); renderer.render(scene,camera); context.drawImage(renderer.domElement,0,0,w,h);
    canvas.hidden = false;
  }
  function tick(time) { raf=requestAnimationFrame(tick); draw(time); }
  draw(300,true); raf=requestAnimationFrame(tick);
  return { scene, camera, instances, draw, setPaused(value) { paused=value; }, dispose() { stopped=true; cancelAnimationFrame(raf); observer.disconnect(); for (const instance of instances) instance.dispose(); } };
}
