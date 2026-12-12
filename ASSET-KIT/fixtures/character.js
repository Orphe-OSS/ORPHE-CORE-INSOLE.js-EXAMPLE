export const descriptor = {
  id: 'character-fixture', kind: 'character',
  name: { ja: '検証用ランナー', en: 'Test runner' },
  summary: { ja: '表示・関節・アニメーションの検証に使う箱型の人形です。', en: 'A box figure for testing the viewer, joints and animation.' },
  tags: ['fixture', 'test'],
  options: [
    { key: 'color', label: { ja: 'ウェアの色', en: 'Kit color' }, type: 'color', default: '#22e3ff' },
    { key: 'seed', label: { ja: 'シード', en: 'Seed' }, type: 'seed', default: 1 },
  ],
  create(T, options = {}) {
    const object = new T.Group(), anchors = {}, geometries = [], materials = [];
    const mat = new T.MeshStandardMaterial({ color: options.color || '#22e3ff', roughness: .5 }); materials.push(mat);
    function joint(name, parent, x, y, z) { const j = new T.Group(); j.position.set(x, y, z); parent.add(j); anchors[name] = j; return j; }
    function box(parent, w, h, d, y) { const g = new T.BoxGeometry(w, h, d); geometries.push(g); const m = new T.Mesh(g, mat); m.position.y = y; parent.add(m); }
    const hips = joint('hips', object, 0, .88, 0), spine = joint('spine', hips, 0, .08, 0), chest = joint('chest', spine, 0, .28, 0);
    box(chest, .42, .52, .23, -.1);
    const neck = joint('neck', chest, 0, .18, 0), head = joint('head', neck, 0, .12, 0); box(head, .24, .28, .24, 0);
    for (const [side, sign] of [['L', 1], ['R', -1]]) {
      const arm = joint(`shoulder${side}`, chest, sign * .3, .08, 0); box(arm, .12, .28, .14, -.14);
      const elbow = joint(`elbow${side}`, arm, 0, -.28, 0); box(elbow, .1, .26, .12, -.13); joint(`hand${side}`, elbow, 0, -.26, 0);
      const leg = joint(`hip${side}`, hips, sign * .13, 0, 0); box(leg, .15, .43, .17, -.215);
      const knee = joint(`knee${side}`, leg, 0, -.43, 0); box(knee, .13, .4, .15, -.2);
      const foot = joint(`foot${side}`, knee, 0, -.4, .06); box(foot, .17, .1, .28, 0);
    }
    let animation = 'idle', speed = 1; const overrides = new Set();
    const motionJoints = [['hipL', 1], ['hipR', -1], ['shoulderL', -1], ['shoulderR', 1]];
    return { object, anchors, bounds: { radius: .65, height: 1.7 }, stats: { triangles: 144, drawCalls: 12 }, animations: ['idle', 'run'],
      play(name, settings = {}) { animation = name; speed = settings.speed || 1; },
      update(dt, t) { for (const [name, sign] of motionJoints) if (!overrides.has(name)) anchors[name].rotation.x = Math.sin(t * speed * (animation === 'run' ? 8 : 2)) * (animation === 'run' ? .65 : .04) * sign; },
      setJoint(name, value) { if (!anchors[name]) return; if (value === null) { overrides.delete(name); return; } overrides.add(name); if (value.isQuaternion) anchors[name].quaternion.copy(value); else anchors[name].rotation.copy(value); },
      dispose() { for (const g of geometries) g.dispose(); for (const m of materials) m.dispose(); },
    };
  },
};
export default descriptor;
