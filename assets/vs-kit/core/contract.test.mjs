import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validate, validateDescriptor, validateSkin } from './validate.js';
import { normalizeOptions } from './options.js';
import { fakeTHREE, installCanvasDouble } from './fake-three.mjs';
installCanvasDouble();
const manifest = JSON.parse(await readFile(new URL('./manifest.json', import.meta.url), 'utf8'));
const entries = [...manifest.modules.map(entry => ({ ...entry, url: new URL(`../${entry.file}`, import.meta.url) })),
  { file: 'fixtures/character.js', url: new URL('../../../ASSET-KIT/fixtures/character.js', import.meta.url) },
  { file: 'fixtures/venue.js', url: new URL('../../../ASSET-KIT/fixtures/venue.js', import.meta.url) }];
assert.ok(validateDescriptor({}).length >= 5, 'Malformed descriptors must report multiple independent problems');
// Only full rigs promise the joint/animation interface; crowd batches do not.
const fixture = await import('../../../ASSET-KIT/fixtures/character.js');
const full = fixture.default.create(fakeTHREE), noRig = { ...full, anchors: {}, animations: undefined, play: undefined };
assert.ok(validate({ ...fixture.default, rig: 'full' }, noRig).some(p => p.startsWith('anchors.')));
assert.equal(validate({ ...fixture.default, rig: 'none' }, noRig).length, 0);
full.dispose();
// A richer double must not turn malformed skin data into a passing contract.
const skinGeometry=new fakeTHREE.BufferGeometry(),skinMesh=new fakeTHREE.SkinnedMesh(skinGeometry,{});
skinMesh.bind(new fakeTHREE.Skeleton([new fakeTHREE.Bone()]));
assert.equal(validateSkin(skinMesh).length,1);
skinGeometry.setAttribute('skinIndex',new fakeTHREE.Uint16BufferAttribute(new Array(12).fill(0),4));
skinGeometry.setAttribute('skinWeight',new fakeTHREE.Float32BufferAttribute([1,0,0,0,1,0,0,0,1,0,0,0],4));
assert.deepEqual(validateSkin(skinMesh),[]);
skinGeometry.attributes.skinWeight.setX(1,.5);assert.match(validateSkin(skinMesh)[0],/sum to one/);
skinGeometry.attributes.skinWeight.setX(1,1);skinGeometry.attributes.skinIndex.setX(2,99);assert.match(validateSkin(skinMesh)[0],/bone index/);
const indexed=new fakeTHREE.BufferGeometry();indexed.setIndex([2,0,1]);
const expanded=indexed.toNonIndexed();assert.equal(expanded.index,null);assert.notEqual(expanded,indexed);assert.deepEqual(Array.from(expanded.attributes.position.array),[0,1,0,0,0,0,1,0,0]);
indexed.dispose();assert.notEqual(expanded.disposed,true,'Expanding geometry must own independent resources');
const report = [], seen = new Set();
let failures = 0;
for (const entry of entries) {
  let instance;
  try {
    const module = await import(entry.url.href), d = module.descriptor || module.default;
    const problems = validateDescriptor(d);
    if (seen.has(d.id)) problems.push('duplicate ID'); seen.add(d.id);
    assert.equal(problems.length, 0, `${entry.file}: ${problems.join('; ')}`);
    instance = d.create(fakeTHREE, normalizeOptions(d));
    const instanceProblems = validate(d, instance);
    // Approximate fake geometry cannot be used to enforce actual GPU budgets.
    const structural = instanceProblems.filter(problem => !problem.startsWith('budget.'));
    if (structural.length) failures++;
    instance.update?.(1 / 60, .25);
    if (instance.animations?.length) instance.play(instance.animations[0], { loop: false, speed: .5, fade: 0 });
    report.push({ id: d.id, created: true, problems: structural });
  } catch (error) { failures++; report.push({ file: entry.file, created: false, problems: [error.message] }); }
  finally { try { instance?.dispose?.(); } catch (error) { failures++; report.push({ file: entry.file, problems: [`dispose: ${error.message}`] }); } }
}
console.log(JSON.stringify({ test: 'fake-THREE structure only; use the browser for real geometry/budgets', modules: entries.length, failures, report }, null, 2));
if (failures) process.exitCode = 1;
