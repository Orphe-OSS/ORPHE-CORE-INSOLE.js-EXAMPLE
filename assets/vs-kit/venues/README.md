# 会場とスポーツ素材 / Venues and sports assets

6つの会場、50の小物、13の環境素材を、外部画像なしで生成します。three.js を引数で渡すだけで使えます。 / Six venues, 50 props and 13 environment descriptors, generated entirely from code. Pass your own three.js namespace.

## 作成情報

| 項目 | 内容 |
|---|---|
| 作成者 | kikyu |
| 対応 FW | 未記入 |
| 前提にしている仕様 | 表示専用です。デバイス接続・データモード・SDK 呼び出しはありません。three.js r160 で検証します。 / Rendering only; no device, streaming mode or SDK dependency. Tested with three.js r160. |

### 動作確認済み FW

| FW | デバイス | 確認者 | 確認日 |
|---|---|---|---|

FW の実機確認は行っていません。 / No firmware or physical-device validation is claimed.

## 読み込み / Imports

`venues/index.js` は `venues`、`props/index.js` は `props`、`env/index.js` は `env` を配列で公開します。どの入口にも `descriptors` と default export があります。個別ファイルは `descriptor` と default export を公開します。 / Each folder exports a named list, `descriptors`, and a default list. Individual modules export `descriptor` and default.

```js
import venues from './assets/vs-kit/venues/index.js';
import props from './assets/vs-kit/props/index.js';
import env from './assets/vs-kit/env/index.js';
const stadium = venues.find(asset => asset.id === 'venue-athletics-stadium');
const instance = stadium.create(THREE, { layout: 'straight100', seed: 8 });
scene.add(instance.object);
// Your animation loop: instance.update(deltaSeconds, elapsedSeconds).
// On scene removal: instance.dispose(). Safe to call more than once.
```

メートル単位、Y が上、床面が `y = 0` です。通常の進行方向は +Z です。会場は `scene.background`、`scene.fog`、レンダラー、イベント購読を変更しません。`lights: false` で内蔵照明を外せます。 / Metres, Y up, play surface at y = 0, travel generally +Z. No mutation of scene background, fog, renderer settings or event listeners. Disable built-in lighting with `lights: false`.

`create()` は同期処理です。`seed` とオプションが同じなら同じ配置になります。観客と空も会場の所有物なので、会場の `dispose()` がまとめて解放します。`stats` はインスタンス数を含む実際の三角形数と、カリング前・影描画前の描画回数です。 / Construction is synchronous and deterministic. A venue owns and disposes its nested crowd and sky. Statistics count instanced triangles and renderables before culling and shadow passes.

## 20行で会場を表示する / A scene in 20 lines

次の各コードは、既存の import map で `three` を r160 に割り当てたページで使います。描画先に `<canvas id="scene"></canvas>` を用意してください。 / Each snippet needs an existing r160 `three` import map and a `<canvas id="scene"></canvas>`.

### 陸上スタジアム / Athletics stadium

```js
import * as THREE from 'three';
import asset from './assets/vs-kit/venues/athletics-stadium.js';
const scene = new THREE.Scene();
const venue = asset.create(THREE, { layout: 'oval', time: 'night', seed: 7 });
scene.add(venue.object);
const camera = new THREE.PerspectiveCamera(48, 16 / 9, 0.15, 1000);
const view = venue.anchors.cameraDefault;
camera.position.copy(view.position); camera.lookAt(view.lookAt);
const renderer = new THREE.WebGLRenderer({ canvas: document.querySelector('#scene'), antialias: true });
renderer.setSize(960, 540);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const clock = new THREE.Clock();
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  if (!reduced.matches) venue.update(dt, clock.elapsedTime);
  renderer.render(scene, camera);
});
// At teardown: renderer.setAnimationLoop(null); venue.dispose(); renderer.dispose();
```

`layout`: `straight100` / `curve` / `oval`、`time`: `day` / `sunset` / `night`、`standSize`: `small` / `medium` / `large`、`trackColor`: `red` / `blue` / `mint`。観客は `crowdDensity`、芝生の線は `soccerLines`、看板は `banner` で変えます。 / Choose layout, time, stand size, track palette, crowd density, pitch markings and banner text. `setState('text', value)` updates the main screen.

8レーン、幅 1.22 m、内側半径 36.5 m、直線部 84.39 m の参考寸法は既存の `GAME-SUPER-HURDLE/world.js` に基づきます。競技認証用の図面ではありません。周回形のスタート・フィニッシュは演出用で、400 m のレーン別スタッガーは実装していません。 / Reference dimensions come from the existing hurdle world. This is a 400 m-style visual venue, not a certified track plan; the oval does not encode lane-specific 400 m staggered starts.

| Anchor | 内容 / Meaning |
|---|---|
| `lanes[0..7]` | レーン中心の `Vector3[]`。直線は2点、曲線は折れ線です。 / Lane centre polylines. |
| `startLine`, `finishLine` | 走路の開始・終了目安です。 / Presentation start and finish centres. |
| `jumpPit`, `podium`, `scoreboard` | 砂場・表彰台の配置位置・大型画面の中心です。 / Pit, podium placement, screen centre. |
| `spawn` | 選手の足元です。 / Player foot position. |
| `cameraDefault`, `cameraPlayer`, `cameraFinish`, `cameraSide` | `{ position, lookAt }`。目線は 1.7 m です。 / Camera presets; eye height 1.7 m. |
| `sun` | キーライトに向かう単位ベクトルです。 / Unit direction toward the key light. |

### 学校の体育館 / School gymnasium

```js
import * as THREE from 'three';
import asset from './assets/vs-kit/venues/gymnasium.js';
const scene = new THREE.Scene();
const venue = asset.create(THREE, { lines: 'all', time: 'morning', bleachers: true });
scene.add(venue.object);
const camera = new THREE.PerspectiveCamera(48, 16 / 9, 0.1, 200);
const view = venue.anchors.cameraPlayer;
camera.position.copy(view.position); camera.lookAt(view.lookAt);
const renderer = new THREE.WebGLRenderer({ canvas: document.querySelector('#scene'), antialias: true });
renderer.setSize(960, 540);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
venue.setState('text', '00 : 00');
venue.setState('hoopsFolded', false);
renderer.render(scene, camera);
// For an overview, use cameraDefault. Pause decorative dust updates for a still scene.
// At teardown: venue.dispose(); renderer.dispose();
```

`lines`: `all` / `basketball` / `volleyball` / `badminton` / `none`。`time`: `morning` / `evening` / `night`。`cutaway: true` は手前の壁を開きます。天井は内側から見える片面パネルです。 / Select court lines and lighting. The cutaway option opens the near wall; inward-facing roof panels preserve the player view while allowing an overview.

| Anchor | 内容 / Meaning |
|---|---|
| `courtCorners` | 15 × 28 m の基準コート四隅です。 / Reference basketball court corners, independent of selected markings. |
| `centre`, `spawn` | 中央と選手の足元です。 / Court centre and spawn. |
| `hoopA`, `hoopB` | ゴールを下ろした時のリング中心です。 / Rim centres when unfolded. |
| `stageFront`, `scoreboard` | 舞台の手前と時計画面です。 / Stage lip and clock screen. |
| `cameraDefault`, `cameraPlayer`, `cameraSide`, `sun` | カメラと照明です。 / Camera presets and key light. |

### 未来アリーナ / Future arena

```js
import * as THREE from 'three';
import asset from './assets/vs-kit/venues/future-arena.js';
const scene = new THREE.Scene();
const venue = asset.create(THREE, { layout: 'ring', palette: 'orphe' });
scene.add(venue.object);
const camera = new THREE.PerspectiveCamera(48, 16 / 9, 0.1, 800);
const view = venue.anchors.cameraPlayer;
camera.position.copy(view.position); camera.lookAt(view.lookAt);
const renderer = new THREE.WebGLRenderer({ canvas: document.querySelector('#scene'), antialias: true });
renderer.setSize(960, 540);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const clock = new THREE.Clock();
venue.setState('footstep', { x: 0.2, z: -2 });
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  if (!reduced.matches) venue.update(dt, clock.elapsedTime);
  renderer.render(scene, camera);
});
// At teardown: renderer.setAnimationLoop(null); venue.dispose(); renderer.dispose();
```

`layout`: `ring` / `lane` / `court`、`palette`: `orphe` / `sunset` / `ultraviolet` / `monochrome`、`backdrop`: `stars` / `skyline`。`setState('pulse', 0..1)` で床が光り、`setState('footstep', {x,z})` で波紋が出ます。波紋は最後の1つを再利用します。 / Trigger a decaying grid pulse or one reusable footstep ripple. Bloom is not required.

| Anchor | 内容 / Meaning |
|---|---|
| `centre`, `spawn`, `startLine`, `finishLine` | 中央、立ち位置、走行の目安です。 / Centre, spawn and course endpoints. |
| `courtCorners` | レイアウトの基準矩形です。円形床でも矩形として返します。 / Reference rectangle, including for the ring layout. |
| `scoreboard` | 浮遊画面の中心です。 / Main floating screen centre. |
| `cameraDefault`, `cameraPlayer`, `cameraSide`, `sun` | カメラと照明です。 / Camera presets and key light. |

### ボクシングホール / Boxing hall

```js
import * as THREE from 'three';
import asset from './assets/vs-kit/venues/boxing-hall.js';
const scene = new THREE.Scene();
const venue = asset.create(THREE, { banner: 'ORPHE', crowdDensity: 0.4 });
scene.add(venue.object);
const camera = new THREE.PerspectiveCamera(48, 16 / 9, 0.1, 200);
const view = venue.anchors.cameraPlayer;
camera.position.copy(view.position); camera.lookAt(view.lookAt);
const renderer = new THREE.WebGLRenderer({ canvas: document.querySelector('#scene'), antialias: true });
renderer.setSize(960, 540);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const clock = new THREE.Clock();
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  if (!reduced.matches) venue.update(dt, clock.elapsedTime);
  renderer.render(scene, camera);
});
// The canvas surface is y = 0; the surrounding hall floor is lower.
// At teardown: renderer.setAnimationLoop(null); venue.dispose(); renderer.dispose();
```

| Anchor | 内容 / Meaning |
|---|---|
| `ringCorners` | リング四隅の `Vector3[]` です。 / Ring corner points. |
| `redCorner`, `blueCorner`, `centre`, `spawn` | 選手の足元を置く位置です。 / Fighter positions on the canvas. |
| `entrance` | 入場路の開始位置です。 / Entrance ramp start. |
| `cameraDefault`, `cameraPlayer`, `cameraSide`, `sun` | カメラと照明です。 / Camera presets and key light. |

### 練習と装着の部屋 / Training room

```js
import * as THREE from 'three';
import asset from './assets/vs-kit/venues/training-room.js';
const scene = new THREE.Scene();
const venue = asset.create(THREE, { grid: true, mirror: true });
scene.add(venue.object);
const camera = new THREE.PerspectiveCamera(48, 16 / 9, 0.1, 100);
const view = venue.anchors.cameraPlayer;
camera.position.copy(view.position); camera.lookAt(view.lookAt);
const renderer = new THREE.WebGLRenderer({ canvas: document.querySelector('#scene'), antialias: true });
renderer.setSize(960, 540);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.render(scene, camera);
// Add a character at venue.anchors.spawn, or a shoe model near the centre.
// Mirror is a stylised panel; it does not render a live reflection.
// At teardown: venue.dispose(); renderer.dispose();
```

鏡は反射を想起させるパネルで、実時間の鏡像を描画しません。床の目盛りは 0.5 m、壁は 0.1 m 刻みです。 / The mirror is a stylised panel, not a real-time reflection. Floor spacing is 0.5 m; wall ticks are 0.1 m.

| Anchor | 内容 / Meaning |
|---|---|
| `centre`, `spawn` | 中央と練習の立ち位置です。 / Centre and practice position. |
| `mirror`, `heightWall` | 鏡面の中心と身長目盛りの基点です。 / Mirror centre and height-scale base. |
| `cameraDefault`, `cameraPlayer`, `cameraSide`, `sun` | カメラと照明です。 / Camera presets and key light. |

### 屋外コース / Street course

```js
import * as THREE from 'three';
import asset from './assets/vs-kit/venues/street-course.js';
const scene = new THREE.Scene();
const venue = asset.create(THREE, { theme: 'city', length: 80, time: 'night', seed: 12 });
scene.add(venue.object);
const camera = new THREE.PerspectiveCamera(48, 16 / 9, 0.15, 1000);
const view = venue.anchors.cameraPlayer;
camera.position.copy(view.position); camera.lookAt(view.lookAt);
const renderer = new THREE.WebGLRenderer({ canvas: document.querySelector('#scene'), antialias: true });
renderer.setSize(960, 540);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const clock = new THREE.Clock();
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  if (!reduced.matches) venue.update(dt, clock.elapsedTime);
  renderer.render(scene, camera);
});
// weather: 'clear' | 'rain' | 'snow'; theme: 'city' | 'park' | 'seaside'.
// At teardown: renderer.setAnimationLoop(null); venue.dispose(); renderer.dispose();
```

| Anchor | 内容 / Meaning |
|---|---|
| `route`, `lanes[0]` | コース中心の始点・終点です。 / Centreline endpoints. |
| `startLine`, `finishLine`, `spawn` | アーチ位置と選手の足元です。 / Arch locations and spawn. |
| `cameraDefault`, `cameraPlayer`, `cameraSide`, `sun` | カメラと照明です。 / Camera presets and key light. |

## 品質と制約 / Quality and limits

- 反復物は `InstancedMesh` でまとめています。観客は最大5,000人、2描画、60,000三角形です。会場内では密度と上限を抑えています。 / Crowd capacity is 5,000, using two draws and 60,000 triangles; venues use smaller caps.
- 処理落ちを避けるには、影やブルームを後から追加し、実際の端末で確認してください。この素材には衝突判定や競技のルールは含みません。 / Collision detection, scoring rules and post-processing are application responsibilities. Test optional shadows on the target device.
- 動きを減らす設定では、ゲーム側で装飾素材の `update()` を止めてください。時計は必要に応じて別に進めます。 / Respect reduced motion by pausing decorative updates; advance essential clocks separately if needed.
- 画面・バナーの文字は Canvas に描画します。DOMへのHTML挿入や外部送信はしません。 / Text stays in local canvas textures and is neither inserted as HTML nor sent anywhere.
- 装着模型の寸法は参照LP `scripts/landing/content.js` の CORE 表示値に基づきます。INSOLE の6領域は説明用で、実機のチャンネル配置ではありません。 / CORE size follows the reference landing page. Insole zones are illustrative; see the props README for hardware-layout guidance.

## 検証 / Validation

```sh
node --test assets/vs-kit/venues/tests/contract.test.mjs
VS_KIT_BRIDGE=http://127.0.0.1:4300 node --test assets/vs-kit/venues/tests/contract.test.mjs
node scripts/check-syntax.mjs
node scripts/check-links.mjs
```

最初のコマンドはメタデータ・オプション・乱数の検証です。ブリッジ付きでは、偽の THREE の代わりに実際の r160 を使い、全69素材、各選択肢、数値の上限、シード再現性、三角形数、描画回数、主要な状態変更、全ての生成資源の解放を検証します。ブリッジ名は `VS_KIT_ROOT` で変更できます。 / The offline suite covers the descriptor contract, sanitisation and PRNG. The bridge suite uses actual r160 geometry instead of a fake THREE, including option variants, limits, seeded fingerprints, counters, state transitions and disposal of every constructed geometry, material, texture and instance buffer. Set `VS_KIT_ROOT` for another worktree name.

Chrome のソフトウェア描画での確認は、実機の60 fpsを保証するものではありません。r150+で利用できるAPIを選んでいますが、今回の動作検証対象はr160です。 / Headless software rendering does not establish 60 fps on hardware. APIs target r150+, but this session's executable validation uses r160.

## 主役3会場のアート調整 / Hero venue art pass

- 陸上スタジアムは全周の段床、屋根裏の光、観客の動き、遠景の街、看板、タイム表示、旗、撮影者列を備えます。`spawn` は4レーン目のスタート側です。 / The stadium has a continuous tiered bowl, lit canopy, animated spectators, city silhouettes, LED boards, timer, flags and a photographers' row. Spawn is at the lane-four start end. Track geometry is illustrative and is not a certified competition plan.
- 体育館の初期視点は室内の角・高さ3.1 mです。朝と夕方の窓光、夜の天井灯、床の光沢、重い幕、時計、用具の収納で室内の大きさを表現します。初期値の `cutaway` は `false` です。 / The default camera is inside the room at 3.1 m. Window shafts, varnished planks, curtains, clock and stored equipment establish scale. The default cutaway is now off; the option remains available.
- 未来アリーナは奥行きの異なる街、浮遊構造、走る光、反応する床と光の観客を備えます。既存の `monochrome` を保ち、同じ配色の `mono` も受け付けます。 / The future arena adds layered silhouettes, floating architecture, travelling energy, a reactive grid and light audience. `mono` aliases the existing `monochrome` palette. Ring, lane and court retain the same anchors and options.

| Asset | State / 操作 |
|---|---|
| Stadium | `setState('screen', { title, lines })` — 大画面 / main screen; `text` remains supported |
| Stadium | `setState('timer', seconds)` — ゴールの計時表示 / finish timing display; 0–5999.99 seconds |
| Stadium | `setState('excitement', 0..1)`, `setState('wave', boolean)` — 観客 / crowd |
| Future arena | `setState('screen', { title, lines })` — 3面の画面 / all three screens; `text` remains supported |
| Future arena | `setState('excitement', 0..1)` — 光の観客 / light audience |
| Future arena | `pulse`, `footstep` — 既存の状態を保持 / existing reactive states retained |

`screen.title` は48文字、`screen.lines` は最大3行・各64文字です。Canvasの描き直しは状態変更時だけです。スタジアムのLED文字はテクスチャ座標を動かします。 / Text is bounded to 48 title characters and three 64-character lines; redraw occurs only on state changes. LED scroll moves a texture coordinate without allocating canvas frames.

3会場には `cameraReverse` と `cameraPortrait` を追加しました。スタジアムの `cameraHero` は4レーン目の目線です。アスリートを置いて撮る場合は `cameraPlayer` を選手の後方へ少し下げてください。 / All three expose reverse and portrait cameras. Stadium `cameraHero` is the eye-level lane-four view. To show a character at spawn, move the player camera a few metres behind it.

明るさは会場に付属する照明で調整しています。別のスタジオ照明を重ねると床や肌が明るくなりすぎるため、ビューアでは会場の照明を選びます。霧・光だまり・窓の反射は素材側の演出であり、物理的な体積散乱や実時間の鏡面反射ではありません。 / Use the asset light rig in the viewer. Extra studio lights can overexpose floors and skin. Haze, pools and window reflections are local artistic approximations; they do not alter the host scene's fog or background.
