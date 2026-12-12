# ORPHE Virtual Sports Asset Kit

Procedural, original 3D assets for virtual sports. Browse them in [`ASSET-KIT`](../../ASSET-KIT/index.html). 素材はすべてメートル単位・Y上向き・地面y=0です。キャラクターの正面は+Z、原点は足の間です。

## Import / 読み込み

Assets do not import three.js themselves. Supply the caller's `THREE` (r150+ contract; the viewer tests r160). The registry loads available part indexes and falls back to individually importing the static manifest. A broken module is isolated in `registryProblems`.

```js
import * as THREE from 'three';
import { assets, get, create, byKind, version, registryProblems } from './assets/vs-kit/index.js';
const athlete = create('character-athlete', THREE, { primary: '#22e3ff', seed: 1 });
scene.add(athlete.object);
athlete.play('run');
// Render loop: athlete.update(dt, elapsedSeconds);
// Teardown: scene.remove(athlete.object); athlete.dispose();
```

To minimise imports and isolate an asset from the registry:

```js
import athleteAsset from './assets/vs-kit/characters/athlete.js';
const athlete = athleteAsset.create(THREE, { seed: 1 });
```

Host the files on HTTP(S); ES modules cannot be opened reliably via `file:`. Use the same three.js version for the core helpers and the game. No new runtime dependency or bundling step is required.

## Contract / 契約

Each asset exports `descriptor` and the same value as default. Required fields are `id`, `kind`, bilingual `name`/`summary`, `tags`, `options`, and synchronous `create(THREE, options)`.

`create()` returns `object`, `anchors`, `bounds: {radius,height}`, `stats: {triangles,drawCalls}`, and `dispose()`. Optional `update(dt,t)` receives seconds; optional `setState(name,value)` provides live controls. Characters expose an animation-name array, `play(name,{loop,speed,fade})`, and named joints. `setJoint(name, quaternionOrEuler)` lets sensor input override individual limbs. Read the module's release semantics before mixing procedural animation with direct writes.

同じオプション・seedで同じ形を生成します。作成したgeometry・material・textureはすべてdisposeで解放します。キャラクターは6,000三角形・12描画、会場は150,000三角形・150描画、小道具は3,000三角形が上限です。生成300 ms以内、canvas texture 1024²以内を目標とします。実測は端末に依存します。

`anchors.cameraDefault` is `{position,lookAt}`; `spawn`, `sun`, and relevant placement points belong to venues. Joint anchors are Object3D values; placement anchors may be Vector3 or numeric triples. Arrays such as lanes can contain points. The viewer labels up to 80 points so large lane arrays remain usable.

## Scene helper / 共通ステージ

```js
import { createStage } from './assets/vs-kit/core/stage.js';
const stage = createStage({ container: document.querySelector('#stage') });
stage.set(athlete); // Owns it; replaces/disposes the previous instance.
stage.setPlaying(true); // Auto-play defaults off for reduced motion.
// stage.frame('front' | 'side' | 'top' | 'default');
// stage.seek(seconds); stage.setSpeed(1); stage.setLight('studio');
// On page teardown: stage.dispose();
```

The container must have a height. The helper configures sRGB output, ACES tone mapping, capped render resolution, orbit controls, resize observation, a clock, pause/seek, debug helpers and teardown. A creation error (including unsupported WebGL) throws to the caller; update errors call `onError` and stop that animation. Supply an accessible fallback. Seeking arbitrary assets backward requires recreating them first; the viewer does this.

The renderer includes a neutral fill rig. `setLight('asset')` disables the helper's rig to show a venue's own lights. Debug helpers are kept separate from exported asset objects.

## Export / 書き出し

`core/export.js` provides `toGLB(object)`, `snapshot(stage,{transparent})`, `assetSnippet(descriptor,options,file)`, and `sceneHTML(items,{sensor,lang,time,playing,view})`.

- GLB preserves geometry, material, current transforms, skinning and instance placement. It is not a recording of procedural animation. Export the module-based code to keep that logic.
- Instanced meshes are expanded to ordinary meshes on a temporary hierarchy; large crowds make large GLBs. Light types unsupported by glTF are omitted. No source geometry/material is disposed by export.
- PNG keeps the current camera; transparency hides the background/sky while retaining scene geometry.
- Scene HTML includes exact asset options, transforms, animations, applied states and the current camera. Optional sensor placeholders use the v0.5.0 API already present in `motion-basics/`; mounting calibration and game mapping remain explicit TODOs.
- Generated imports use the canonical GitHub Pages URL; they become usable there after publication.

## Add an asset / 素材の追加

1. Add a self-contained module under `characters/`, `venues/`, `props/` or `env/`, with bilingual descriptor text and the contract above. Private helpers stay within the owning part.
2. Export it from its part's index. The viewer does not depend on part indexes: individual imports are failure-isolated.
3. Run `node assets/vs-kit/core/scan.mjs`. The scanner inspects descriptor modules, including `define('id',...)` factories, without executing their code. It writes the static `core/manifest.json`.
4. Run `node assets/vs-kit/core/contract.test.mjs`, inspect it in the viewer at desktop/mobile sizes, test relevant option extremes and motion phases, and record remaining problems.
5. Run the repository link/syntax checks. Do not add external art, fonts or runtime packages.

The Node fake THREE is a structural double. It does not prove geometric correctness, GPU performance or disposal on a real GPU. The browser audit and screenshots are the rendering evidence. Validation findings are shown rather than hiding otherwise usable modules.

## Licence / ライセンス

ライセンスは未定（リポジトリの方針に従います）。 / License undecided, subject to this repository's policy. **TODO(owner): establish reuse and distribution terms.**
