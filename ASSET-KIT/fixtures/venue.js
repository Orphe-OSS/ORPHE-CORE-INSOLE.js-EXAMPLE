export const descriptor = {
  id: 'venue-fixture', kind: 'venue',
  name: { ja: '検証用コート', en: 'Test court' },
  summary: { ja: '配置位置と合成シーンを検証する、小さな平面の会場です。', en: 'A small flat venue for testing anchors and scene composition.' }, tags: ['fixture', 'test'],
  options: [
    { key: 'time', label: { ja: '時間帯', en: 'Time of day' }, type: 'select', choices: ['day', 'sunset', 'night'], default: 'night' },
    { key: 'lights', label: { ja: '照明', en: 'Lights' }, type: 'boolean', default: true },
    { key: 'seed', label: { ja: 'シード', en: 'Seed' }, type: 'seed', default: 1 },
  ],
  create(T, options = {}) {
    const object = new T.Group(), geo = new T.BoxGeometry(10, .12, 14), mat = new T.MeshStandardMaterial({ color: '#1b344a', roughness: .85 });
    const ground = new T.Mesh(geo, mat); ground.position.y = -.06; object.add(ground);
    const lineGeo = new T.BoxGeometry(.06, .02, 13), lineMat = new T.MeshBasicMaterial({ color: '#22e3ff' });
    for (const x of [-4, -2, 0, 2, 4]) { const line = new T.Mesh(lineGeo, lineMat); line.position.set(x, .01, 0); object.add(line); }
    if (options.lights !== false) { const light = new T.DirectionalLight('#d7efff', 1.5); light.position.set(3, 8, 4); object.add(light); }
    return { object, bounds: { radius: 9, height: 2 }, stats: { triangles: 72, drawCalls: 6 },
      anchors: { spawn: new T.Vector3(0, 0, 0), startLine: new T.Vector3(0, 0, 5), finishLine: new T.Vector3(0, 0, -5), podium: new T.Vector3(-3, 0, -5), scoreboard: new T.Vector3(3, 0, -5), sun: new T.Vector3(3, 8, 4), cameraDefault: { position: new T.Vector3(13, 12, 16), lookAt: new T.Vector3(0, 0, 0) } },
      dispose() { geo.dispose(); mat.dispose(); lineGeo.dispose(); lineMat.dispose(); },
    };
  },
};
export default descriptor;
