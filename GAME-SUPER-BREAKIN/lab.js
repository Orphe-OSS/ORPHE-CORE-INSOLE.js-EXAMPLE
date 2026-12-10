// lab.js — 開発用: 技の形を 1 枚の画面に並べて確かめる（?lab=six など）。ゲーム本体は使わない。
import * as THREE from 'three';
import * as D from './dancer.js';

export function runLab(canvas, name, params) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  const W = window.innerWidth, H = window.innerHeight;
  renderer.setSize(W, H, false);
  renderer.setScissorTest(true);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x232833);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x445066, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(2, 5, 4); scene.add(sun);
  const grid = new THREE.GridHelper(4, 8, 0x8899aa, 0x4a5362); scene.add(grid);
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.03), new THREE.MeshBasicMaterial({ color: 0xff3d6e })); scene.add(dot);
  const dancer = new D.Dancer(params.get('look') === 'rival' ? D.LOOKS.rival : D.LOOKS.player, { glow: 1 });
  scene.add(dancer.root);
  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 50);
  const camName = params.get('cam') || 'front';
  const cams = { front: [1.4, 1.2, 4.2], side: [4.4, 1.1, 0.4], top: [0.01, 5.4, 0.6], back: [-1.4, 1.2, -4.2] };
  const tiles = [];
  const T = dancer.target;
  const twoPi = Math.PI * 2;
  if (name === 'top') {
    for (let v = 0; v < 5; v++) for (let f = 0; f < 2; f++) tiles.push([`${v}/${f}`, () => D.poseToprock(T, v, f, 1, 0, 0)]);
    tiles.push(['stand', () => D.poseStand(T, 0, 0, 0)], ['bounce', () => D.poseStand(T, 1, 0.6, 0)], ['bstance', () => D.poseBStance(T, 0)],
      ['cheer', () => D.poseCheer(T, 0, 1, 0)], ['cheer2', () => D.poseCheer(T, 0, 1, 1)], ['slump', () => D.poseSlump(T, 0)], ['tuck', () => D.poseTuck(T)], ['half', () => D.poseToprock(T, 0, 0, 0.5, 0.5, 0)]);
  } else if (name === 'six') {
    for (let i = 0; i < 18; i++) tiles.push([`s=${(i / 3).toFixed(2)}`, () => D.poseSixStep(T, i / 3)]);
  } else if (name === 'wind') {
    for (let i = 0; i < 18; i++) tiles.push([`${i * 20}`, () => D.poseWindmill(T, i / 18 * twoPi)]);
  } else if (name === 'flare') {
    for (let i = 0; i < 18; i++) tiles.push([`${i * 20}`, () => D.poseFlare(T, i / 18 * twoPi)]);
  } else if (name === 'head') {
    for (let i = 0; i < 6; i++) tiles.push([`h${i * 60}`, () => D.poseHeadspin(T, i / 6 * twoPi * 2, i < 3 ? 0 : 1)]);
    for (let t = 0; t < 3; t++) for (let a = 0; a < 4; a++) tiles.push([`f${t}/${a * 90}`, () => { D.poseFreeze(T, t, 0); D.spinPose(T, a * Math.PI / 2); }]);
  } else {
    tiles.push(['dj', () => D.poseDJ(T, 0, 0, 0)], ['dj2', () => D.poseDJ(T, 1, 1, 1)], ['judge', () => D.poseJudge(T, 0, 0, 0)], ['judgeL', () => D.poseJudge(T, 0, 1, 1)], ['judgeR', () => D.poseJudge(T, 0, -1, 1)]);
  }
  const cols = 6, rows = Math.ceil(tiles.length / cols);
  const tw = Math.floor(W / cols), th = Math.floor(H / rows);
  cam.aspect = tw / th; cam.updateProjectionMatrix();
  const c = cams[camName] || cams.front;
  cam.position.set(c[0], c[1], c[2]); cam.lookAt(0, 0.7, 0);
  renderer.setClearColor(0x232833);
  tiles.forEach(([label, fn], i) => {
    fn(); dancer.fade = 1; dancer.apply(0);
    const x = (i % cols) * tw, y = H - (Math.floor(i / cols) + 1) * th;
    renderer.setViewport(x, y, tw, th); renderer.setScissor(x, y, tw, th);
    renderer.render(scene, cam);
    const el = document.createElement('div');
    el.textContent = label;
    el.style.cssText = `position:fixed;left:${(i % cols) * tw + 6}px;top:${Math.floor(i / cols) * th + 4}px;color:#fff;font:12px monospace;z-index:99`;
    document.body.appendChild(el);
  });
  window.__labDone = true;
}
