# ORPHE Virtual Sports Asset Kit

Procedural, original 3D assets for virtual sports. Browse them in [`ASSET-KIT`](../../ASSET-KIT/index.html). 素材はすべてメートル単位・Y上向き・地面y=0です。キャラクターの正面は+Z、原点は足の間です。

## Import / 読み込み

Assets do not import three.js themselves. Supply the caller's `THREE` (r150+ contract; the viewer tests r160). The registry loads available part indexes and falls back to individually importing the static manifest. A broken module is isolated in `registryProblems`. Counts and visible asset names on the front page come from these loaded descriptors.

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

`create()` returns `object`, `anchors`, `bounds: {radius,height}`, `stats: {triangles,drawCalls}`, and `dispose()`. Optional `update(dt,t)` receives seconds; optional `setState(name,value)` provides live controls. Characters with `rig: 'full'` (the default) expose an animation-name array, `play(name,{loop,speed,fade})`, and named joints. `rig: 'none'` is for instanced crowd assets and does not promise joints or animation methods. `setJoint(name, quaternionOrEuler)` lets sensor input override individual limbs. Read the module's release semantics before mixing procedural animation with direct writes.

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

The renderer includes a three-point exhibition rig, gradient backdrop, ground disc and contact shadow for standalone assets. Venue instances are detected from their camera anchor and use only their own rig. `setLight('asset')` disables the helper's rig to show a venue's own lights. Debug helpers are kept separate from exported asset objects.

## Character sizes and presets / 身長とプリセット

Character heights vary. Use `instance.bounds` for framing and joint anchors for attachment, not a fixed 1.7 m offset. The viewer offers the eight physiques, both presentations, muscle definition and a separate automatic/manual height control. [The preset line-up](../../ASSET-KIT/lineup.html) compares every exported preset at the same camera scale. “Show in venue” places the unchanged character at `anchors.spawn`.

The crowd's low-poly style is intentionally different from the full skinned athlete: `character-crowd-person` keeps its 208-triangle, 12-draw batch contract. `env-crowd` adds natural hair, skin/shirt variation, seated/standing poses, raised arms and occasional flags; high-count batches switch to a 28-triangle distant silhouette. See [environment options](env/README.md).

## Export / 書き出し

`core/export.js` provides `toGLB(object)`, `snapshot(stage,{transparent})`, `assetSnippet(descriptor,options,file)`, and `sceneHTML(items,{sensor,lang,time,playing,view})`.

- GLB preserves geometry, material, current transforms, skinning and instance placement. It is not a recording of procedural animation. Export the module-based code to keep that logic.
- Instanced meshes are expanded to ordinary meshes on a temporary hierarchy; large crowds make large GLBs. Light types unsupported by glTF are omitted. No source geometry/material is disposed by export.
- PNG keeps the current camera; transparency hides the background/sky while retaining scene geometry.
- Scene HTML includes exact asset options, transforms, animations, applied states and the current camera. Optional sensor placeholders use the v0.5.0 API already present in `motion-basics/`; mounting calibration and game mapping remain explicit TODOs.
- Generated imports resolve against the current kit module URL; exported pages run from the served checkout or published site without rewriting URLs.

## Add an asset / 素材の追加

1. Add a self-contained module under `characters/`, `venues/`, `props/` or `env/`, with bilingual descriptor text and the contract above. Private helpers stay within the owning part.
2. Export it from its part's index. The viewer does not depend on part indexes: individual imports are failure-isolated.
3. Run `node assets/vs-kit/core/scan.mjs`. The scanner inspects descriptor modules, including `define('id',...)` factories, without executing their code. It writes the static `core/manifest.json`.
4. Run `node assets/vs-kit/core/contract.test.mjs`, inspect it in the viewer at desktop/mobile sizes, test relevant option extremes and motion phases, and record remaining problems.
5. Run the repository link/syntax checks. Do not add external art, fonts or runtime packages.

The Node fake THREE models indexed attribute expansion, skin attributes, Bone/Skeleton/SkinnedMesh identity and geometry userData. Skin validation rejects absent or mismatched attributes, invalid bone indices and unnormalised weights. The Node fake THREE is a structural double. It does not prove geometric correctness, GPU performance or disposal on a real GPU. The browser audit and screenshots are the rendering evidence. Validation findings are shown rather than hiding otherwise usable modules.

## Licence / ライセンス

ライセンスは未定（リポジトリの方針に従います）。 / License undecided, subject to this repository's policy. **TODO(owner): establish reuse and distribution terms.**

## Illustrated inventory / 写真で見る全素材

Images show the default asset in the viewer; they are rendered from this repository. 画像はこのリポジトリの素材を描画したものです。

| Preview / 写真 | Asset / 素材 | 用途 / Use |
|---|---|---|
| <img src="../../ASSET-KIT/thumbs/character-athlete.jpg" width="160" alt="Athlete"> | [アスリート / Athlete](characters/athlete.js)<br>`character-athlete` | 見た目と動きを選べる選手です。陸上、球技、ボクシングに使えます。<br>A configurable jointed athlete for track, court and boxing games. |
| <img src="../../ASSET-KIT/thumbs/character-crowd-person.jpg" width="160" alt="Crowd person"> | [観客 / Crowd person](characters/crowd-person.js)<br>`character-crowd-person` | 座る・立つ・応援する観客です。まとめて描画し、客席を埋められます。<br>A 208-triangle spectator with a batched instancing helper for hundreds of seats. |
| <img src="../../ASSET-KIT/thumbs/character-mascot.jpg" width="160" alt="Motion loop"> | [モーション・ループ / Motion loop](characters/mascot.js)<br>`character-mascot` | 光る顔と大きな靴を持つ、輪の形の応援役です。<br>An original cheerful motion loop with a luminous face and oversized trainers. |
| <img src="../../ASSET-KIT/thumbs/character-official.jpg" width="160" alt="Official / starter / coach"> | [審判・スターター・コーチ / Official / starter / coach](characters/official.js)<br>`character-official` | 旗や合図で進行を伝えるスタッフです。競技の開始や判定に使えます。<br>A rigged official with flags, start signals and a coach clipboard. |
| <img src="../../ASSET-KIT/thumbs/character-rival-hologram.jpg" width="160" alt="Hologram rival"> | [ホログラムのライバル / Hologram rival](characters/rival-hologram.js)<br>`character-rival-hologram` | 自分の記録と競うための光る選手です。アスリートと同じ動きを使えます。<br>A luminous, scan-lined replay athlete with the full athlete rig. |
| <img src="../../ASSET-KIT/thumbs/character-robot.jpg" width="160" alt="Training drone"> | [トレーニング・ドローン / Training drone](characters/robot.js)<br>`character-robot` | 光る顔とミットを備えた練習相手です。未来の会場に使えます。<br>A friendly floating training partner with a luminous visor and boxing pads. |
| <img src="../../ASSET-KIT/thumbs/venue-athletics-stadium.jpg" width="160" alt="Athletics stadium"> | [陸上スタジアム / Athletics stadium](venues/athletics-stadium.js)<br>`venue-athletics-stadium` | 8レーンのトラックと観客席を備え、短距離走や跳躍のゲームに使えます。<br>An eight-lane stadium for sprinting, relay and jumping games; illustrative, not a certified competition plan. |
| <img src="../../ASSET-KIT/thumbs/venue-boxing-hall.jpg" width="160" alt="Boxing hall"> | [ボクシングホール / Boxing hall](venues/boxing-hall.js)<br>`venue-boxing-hall` | 青コーナーからリングに入り、対戦や打撃練習を演出できます。<br>A hot-lit canvas ring, padded corners and a glowing entrance surrounded by a dark audience. |
| <img src="../../ASSET-KIT/thumbs/venue-future-arena.jpg" width="160" alt="Future arena"> | [未来のアリーナ / Future arena](venues/future-arena.js)<br>`venue-future-arena` | 光る床やリングが動きに応え、足踏みや対戦のゲームを演出します。<br>A layered floating sports stage with reactive grids, holographic rings and a light audience. |
| <img src="../../ASSET-KIT/thumbs/venue-gymnasium.jpg" width="160" alt="School gymnasium"> | [学校の体育館 / School gymnasium](venues/gymnasium.js)<br>`venue-gymnasium` | 木の床、舞台、大きな窓のある体育館で、球技や練習を始められます。<br>A warm timber gym with layered court markings, folding hoops and a curtained stage. |
| <img src="../../ASSET-KIT/thumbs/venue-street-course.jpg" width="160" alt="Street course"> | [屋外コース / Street course](venues/street-course.js)<br>`venue-street-course` | 街、公園、海辺から場所と時間帯を選んで、走るコースを作れます。<br>A tree-lined route, city avenue or coastal promenade with lit lamps, distance markers and start/finish arches. |
| <img src="../../ASSET-KIT/thumbs/venue-training-room.jpg" width="160" alt="Training room"> | [練習と装着の部屋 / Training room](venues/training-room.js)<br>`venue-training-room` | 床の0.5 m目盛りと壁の高さ目盛りで、装着や姿勢を確かめられます。<br>A quiet daylight studio with measured floor markings, a stylised mirror and tutorial panel anchors. |
| <img src="../../ASSET-KIT/thumbs/prop-agility-ladder.jpg" width="160" alt="Agility ladder"> | [練習用ラダー / Agility ladder](props/agility-ladder.js)<br>`prop-agility-ladder` | 足運びの練習に使う床のはしごです。<br>A configurable floor ladder for footwork drills. |
| <img src="../../ASSET-KIT/thumbs/prop-balance-board.jpg" width="160" alt="Balance board"> | [バランスボード / Balance board](props/balance-board.js)<br>`prop-balance-board` | 姿勢練習の場面に使える丸い台です。<br>A round balance board for tutorial scenes. |
| <img src="../../ASSET-KIT/thumbs/prop-banner.jpg" width="160" alt="Banner"> | [バナー / Banner](props/banner.js)<br>`prop-banner` | 会場名などを表示する自立看板です。<br>A freestanding banner with configurable text. |
| <img src="../../ASSET-KIT/thumbs/prop-barrier-fence.jpg" width="160" alt="Barrier fence"> | [バリアフェンス / Barrier fence](props/barrier-fence.js)<br>`prop-barrier-fence` | コースの境界や観客席を区切ります。<br>A portable barrier for course boundaries. |
| <img src="../../ASSET-KIT/thumbs/prop-basketball-hoop.jpg" width="160" alt="Basketball hoop"> | [バスケットゴール / Basketball hoop](props/basketball-hoop.js)<br>`prop-basketball-hoop` | 台座とネットを備えたゴールです。<br>A freestanding backboard, rim and net. |
| <img src="../../ASSET-KIT/thumbs/prop-basketball.jpg" width="160" alt="Basketball"> | [バスケットボール / Basketball](props/basketball.js)<br>`prop-basketball` | 溝のあるオレンジ色のボールです。<br>An orange ball with dark seams. |
| <img src="../../ASSET-KIT/thumbs/prop-bench.jpg" width="160" alt="Bench"> | [ベンチ / Bench](props/bench.js)<br>`prop-bench` | 木の座面と背もたれを備えたベンチです。<br>A timber bench with a metal frame. |
| <img src="../../ASSET-KIT/thumbs/prop-camera-crane.jpg" width="160" alt="Camera crane"> | [カメラクレーン / Camera crane](props/camera-crane.js)<br>`prop-camera-crane` | 向きを変えられる撮影用クレーンです。<br>A camera jib with live pan control. |
| <img src="../../ASSET-KIT/thumbs/prop-camera-drone.jpg" width="160" alt="Camera drone"> | [カメラドローン / Camera drone](props/camera-drone.js)<br>`prop-camera-drone` | 撮影シーンに置ける小型の機体です。<br>A small original camera quadcopter. |
| <img src="../../ASSET-KIT/thumbs/prop-checkpoint-ring.jpg" width="160" alt="Checkpoint ring"> | [チェックポイントリング / Checkpoint ring](props/checkpoint-ring.js)<br>`prop-checkpoint-ring` | 通過目標に使え、取得時に縮められます。<br>A glowing passage target with a collected state. |
| <img src="../../ASSET-KIT/thumbs/prop-confetti-cannon.jpg" width="160" alt="Confetti cannon"> | [紙吹雪キャノン / Confetti cannon](props/confetti-cannon.js)<br>`prop-confetti-cannon` | 紙吹雪の発生位置を示す筒です。<br>A confetti launcher with an emitter anchor. |
| <img src="../../ASSET-KIT/thumbs/prop-core.jpg" width="160" alt="ORPHE CORE model"> | [ORPHE CORE 模型 / ORPHE CORE model](props/core.js)<br>`prop-core` | 装着説明に使う簡略模型です。<br>A simplified 45 × 29 × 14 mm teaching model, not a CAD reference. |
| <img src="../../ASSET-KIT/thumbs/prop-countdown-lights.jpg" width="160" alt="Countdown lights"> | [カウントダウン信号 / Countdown lights](props/countdown-lights.js)<br>`prop-countdown-lights` | 3・2・1から開始までを表示できます。<br>Three lamps and a live countdown display. |
| <img src="../../ASSET-KIT/thumbs/prop-distance-board.jpg" width="160" alt="Distance board"> | [距離の表示板 / Distance board](props/distance-board.js)<br>`prop-distance-board` | 距離や練習メニューの文字を表示します。<br>A portable board for distance or drill labels. |
| <img src="../../ASSET-KIT/thumbs/prop-dumbbells.jpg" width="160" alt="Dumbbells"> | [ダンベル / Dumbbells](props/dumbbells.js)<br>`prop-dumbbells` | 筋力練習の場面に置ける一組です。<br>A compact pair of training weights. |
| <img src="../../ASSET-KIT/thumbs/prop-finish-tape.jpg" width="160" alt="Finish tape"> | [フィニッシュテープ / Finish tape](props/finish-tape.js)<br>`prop-finish-tape` | 幅と文字を変え、ゴール時にテープが左右へ切れて垂れます。<br>A configurable finish ribbon with a broken state. |
| <img src="../../ASSET-KIT/thumbs/prop-flag.jpg" width="160" alt="Flag"> | [旗 / Flag](props/flag.js)<br>`prop-flag` | 文字を選べる、ゆっくり揺れる旗です。<br>A gently moving flag with configurable text. |
| <img src="../../ASSET-KIT/thumbs/prop-footprint-markers.jpg" width="160" alt="Footprint markers"> | [足の目印 / Footprint markers](props/footprint-markers.js)<br>`prop-footprint-markers` | 左右の足を置く場所を色で示します。<br>Two coloured left and right step targets. |
| <img src="../../ASSET-KIT/thumbs/prop-high-jump.jpg" width="160" alt="High-jump bar and mat"> | [走り高跳び / High-jump bar and mat](props/high-jump.js)<br>`prop-high-jump` | バーの高さと落下状態を変えられます。<br>A configurable high-jump bar with a padded landing area. |
| <img src="../../ASSET-KIT/thumbs/prop-hurdle.jpg" width="160" alt="Hurdle"> | [ハードル / Hurdle](props/hurdle.js)<br>`prop-hurdle` | 高さを変えられ、接触すると倒せます。<br>An adjustable hurdle with a live knock-down state. |
| <img src="../../ASSET-KIT/thumbs/prop-insole.jpg" width="160" alt="Six-zone insole outline"> | [6領域のインソール模型 / Six-zone insole outline](props/insole.js)<br>`prop-insole` | 6つの領域を光らせる説明用の図です。実機の位置図ではありません。<br>Six configurable illustrative zones; not a hardware channel-layout diagram. |
| <img src="../../ASSET-KIT/thumbs/prop-jump-rope.jpg" width="160" alt="Jump rope"> | [なわとび / Jump rope](props/jump-rope.js)<br>`prop-jump-rope` | 床に広げたロープと持ち手です。<br>A laid-out rope with two handles. |
| <img src="../../ASSET-KIT/thumbs/prop-lane-cones.jpg" width="160" alt="Lane cones"> | [レーンコーン / Lane cones](props/lane-cones.js)<br>`prop-lane-cones` | 練習コースの境界を示します。<br>A row of cones for training lanes. |
| <img src="../../ASSET-KIT/thumbs/prop-led-screen.jpg" width="160" alt="LED screen"> | [大型画面 / LED screen](props/led-screen.js)<br>`prop-led-screen` | イベント名や結果の文字を更新できます。<br>A large live canvas screen for event and result text. |
| <img src="../../ASSET-KIT/thumbs/prop-medal.jpg" width="160" alt="Medal"> | [メダル / Medal](props/medal.js)<br>`prop-medal` | 結果画面に使えるリボン付きのメダルです。<br>A ribbon medal for result scenes. |
| <img src="../../ASSET-KIT/thumbs/prop-paddle.jpg" width="160" alt="Table-tennis paddle"> | [卓球ラケット / Table-tennis paddle](props/paddle.js)<br>`prop-paddle` | 両面の色が異なるラケットです。<br>A two-sided paddle with a short handle. |
| <img src="../../ASSET-KIT/thumbs/prop-podium.jpg" width="160" alt="Podium"> | [表彰台 / Podium](props/podium.js)<br>`prop-podium` | 1位から3位の位置にキャラクターを置けます。<br>A three-place podium with placement anchors. |
| <img src="../../ASSET-KIT/thumbs/prop-punch-pads.jpg" width="160" alt="Punch pads"> | [パンチミット / Punch pads](props/punch-pads.js)<br>`prop-punch-pads` | 手に持つ練習用ミットの組です。<br>A pair of padded hand targets. |
| <img src="../../ASSET-KIT/thumbs/prop-punching-bag.jpg" width="160" alt="Punching bag"> | [サンドバッグ / Punching bag](props/punching-bag.js)<br>`prop-punching-bag` | 打撃の向きと強さに応じて揺れます。<br>A suspended bag responding to directional hits. |
| <img src="../../ASSET-KIT/thumbs/prop-racket.jpg" width="160" alt="Racket"> | [ラケット / Racket](props/racket.js)<br>`prop-racket` | 弦の見える軽いラケットです。<br>A slim racket with visible strings. |
| <img src="../../ASSET-KIT/thumbs/prop-relay-baton.jpg" width="160" alt="Relay baton"> | [リレーバトン / Relay baton](props/relay-baton.js)<br>`prop-relay-baton` | 受け渡しを演出する小さなバトンです。<br>A lightweight baton for relay hand-offs. |
| <img src="../../ASSET-KIT/thumbs/prop-scoreboard.jpg" width="160" alt="Scoreboard"> | [スコアボード / Scoreboard](props/scoreboard.js)<br>`prop-scoreboard` | 文字や経過時間をその場で更新できます。<br>A live canvas display with an elapsed timer mode. |
| <img src="../../ASSET-KIT/thumbs/prop-shoe-core.jpg" width="160" alt="Shoe with CORE"> | [COREを付けた靴 / Shoe with CORE](props/shoe-core.js)<br>`prop-shoe-core` | 靴ひもへの装着位置を示す簡略模型です。<br>An illustrative shoe with a CORE pod on the laces. |
| <img src="../../ASSET-KIT/thumbs/prop-soccer-ball.jpg" width="160" alt="Soccer ball"> | [サッカーボール / Soccer ball](props/soccer-ball.js)<br>`prop-soccer-ball` | 白と濃紺の面を持つボールです。<br>A stitched-panel football with twelve dark pentagons and twenty light hexagons. |
| <img src="../../ASSET-KIT/thumbs/prop-soccer-goal.jpg" width="160" alt="Soccer goal"> | [サッカーゴール / Soccer goal](props/soccer-goal.js)<br>`prop-soccer-goal` | 幅と高さを変えられるネット付きゴールです。<br>A framed goal with lightweight net lines. |
| <img src="../../ASSET-KIT/thumbs/prop-speaker-stack.jpg" width="160" alt="Speaker stack"> | [スピーカー / Speaker stack](props/speaker-stack.js)<br>`prop-speaker-stack` | 会場の隅に置ける積み重ねスピーカーです。<br>A two-cabinet speaker stack. |
| <img src="../../ASSET-KIT/thumbs/prop-speed-ball.jpg" width="160" alt="Speed ball"> | [スピードボール / Speed ball](props/speed-ball.js)<br>`prop-speed-ball` | 打撃に応じて素早く揺れます。<br>A small hanging ball with a live hit response. |
| <img src="../../ASSET-KIT/thumbs/prop-starting-blocks.jpg" width="160" alt="Starting blocks"> | [スターティングブロック / Starting blocks](props/starting-blocks.js)<br>`prop-starting-blocks` | 短距離走のスタート位置に置けます。<br>Paired starting blocks with foot anchors. |
| <img src="../../ASSET-KIT/thumbs/prop-table-tennis-ball.jpg" width="160" alt="Table-tennis ball"> | [卓球ボール / Table-tennis ball](props/table-tennis-ball.js)<br>`prop-table-tennis-ball` | 卓上のゲームに使える小さな白い球です。<br>A small pale ball for table games. |
| <img src="../../ASSET-KIT/thumbs/prop-table-tennis-table.jpg" width="160" alt="Table-tennis table"> | [卓球台 / Table-tennis table](props/table-tennis-table.js)<br>`prop-table-tennis-table` | 線とネットを備えた卓球台です。<br>A marked table with folding-style legs and a net. |
| <img src="../../ASSET-KIT/thumbs/prop-takeoff-board.jpg" width="160" alt="Take-off board"> | [踏み切り板 / Take-off board](props/takeoff-board.js)<br>`prop-takeoff-board` | 跳躍の目安となる白い板です。<br>A white take-off strip with a contrasting edge. |
| <img src="../../ASSET-KIT/thumbs/prop-target-panels.jpg" width="160" alt="Target panels"> | [ターゲットパネル / Target panels](props/target-panels.js)<br>`prop-target-panels` | 打撃やキックの的を光らせられます。<br>Three targets with indexed impact feedback. |
| <img src="../../ASSET-KIT/thumbs/prop-tennis-ball.jpg" width="160" alt="Tennis ball"> | [テニスボール / Tennis ball](props/tennis-ball.js)<br>`prop-tennis-ball` | 白い縫い目を持つ小さなボールです。<br>A lime ball with pale seams. |
| <img src="../../ASSET-KIT/thumbs/prop-tennis-net.jpg" width="160" alt="Tennis net"> | [テニスネット / Tennis net](props/tennis-net.js)<br>`prop-tennis-net` | コートを分ける支柱付きネットです。<br>A low net for court games. |
| <img src="../../ASSET-KIT/thumbs/prop-timing-gate.jpg" width="160" alt="Timing gate"> | [タイミングゲート / Timing gate](props/timing-gate.js)<br>`prop-timing-gate` | 光の線で通過位置を示します。<br>A two-post gate with a visible timing beam. |
| <img src="../../ASSET-KIT/thumbs/prop-trophy.jpg" width="160" alt="Trophy"> | [トロフィー / Trophy](props/trophy.js)<br>`prop-trophy` | 表彰式に使える金色のカップです。<br>A small gold cup for award scenes. |
| <img src="../../ASSET-KIT/thumbs/prop-volleyball-net.jpg" width="160" alt="Volleyball net"> | [バレーボールネット / Volleyball net](props/volleyball-net.js)<br>`prop-volleyball-net` | 体育館に置ける支柱付きネットです。<br>A raised court net with two posts. |
| <img src="../../ASSET-KIT/thumbs/prop-volleyball.jpg" width="160" alt="Volleyball"> | [バレーボール / Volleyball](props/volleyball.js)<br>`prop-volleyball` | 色の帯が入った白いボールです。<br>A white ball with coloured panel seams. |
| <img src="../../ASSET-KIT/thumbs/prop-water-bottle.jpg" width="160" alt="Water bottle"> | [水のボトル / Water bottle](props/water-bottle.js)<br>`prop-water-bottle` | ベンチや練習場に置ける小物です。<br>A small reusable bottle for scene dressing. |
| <img src="../../ASSET-KIT/thumbs/prop-yoga-mat.jpg" width="160" alt="Yoga mat"> | [ヨガマット / Yoga mat](props/yoga-mat.js)<br>`prop-yoga-mat` | ストレッチや姿勢練習の場所を示します。<br>A ribbed floor mat for stretching and calibration. |
| <img src="../../ASSET-KIT/thumbs/env-camera-flashes.jpg" width="160" alt="Camera flashes"> | [観客席のフラッシュ / Camera flashes](env/camera-flashes.js)<br>`env-camera-flashes` | 観客席で小さな光が時々きらめきます。<br>Occasional seeded camera flashes around the stands. |
| <img src="../../ASSET-KIT/thumbs/env-crowd.jpg" width="160" alt="Crowd"> | [観客 / Crowd](env/crowd.js)<br>`env-crowd` | 座席の位置や指定範囲に、色と動きのある観客を配置します。<br>Instanced spectators for seat positions, seat rows or a rectangular area. |
| <img src="../../ASSET-KIT/thumbs/env-ground-fog.jpg" width="160" alt="Ground fog"> | [地面の霧 / Ground fog](env/ground-fog.js)<br>`env-ground-fog` | 床の近くを薄い霧がゆっくり流れます。<br>Soft procedural ground wisps without scene-wide fog changes. |
| <img src="../../ASSET-KIT/thumbs/env-light-beams.jpg" width="160" alt="Light beams"> | [光の柱 / Light beams](env/light-beams.js)<br>`env-light-beams` | 後処理なしで使える、透ける照明の柱です。<br>A translucent spotlight cone for stages or window-light accents. |
| <img src="../../ASSET-KIT/thumbs/env-light-boxing.jpg" width="160" alt="Boxing hall lights"> | [ボクシングの照明 / Boxing hall lights](env/light-boxing.js)<br>`env-light-boxing` | 会場と同じ照明を、単独でも使えます。<br>The matching venue light rig as a standalone object. |
| <img src="../../ASSET-KIT/thumbs/env-light-future.jpg" width="160" alt="Future arena lights"> | [未来アリーナの照明 / Future arena lights](env/light-future.js)<br>`env-light-future` | 会場と同じ照明を、単独でも使えます。<br>The matching venue light rig as a standalone object. |
| <img src="../../ASSET-KIT/thumbs/env-light-gymnasium.jpg" width="160" alt="Gymnasium lights"> | [体育館の照明 / Gymnasium lights](env/light-gymnasium.js)<br>`env-light-gymnasium` | 会場と同じ照明を、単独でも使えます。<br>The matching venue light rig as a standalone object. |
| <img src="../../ASSET-KIT/thumbs/env-light-stadium.jpg" width="160" alt="Stadium lights"> | [スタジアムの照明 / Stadium lights](env/light-stadium.js)<br>`env-light-stadium` | 会場と同じ照明を、単独でも使えます。<br>The matching venue light rig as a standalone object. |
| <img src="../../ASSET-KIT/thumbs/env-light-street.jpg" width="160" alt="Street course lights"> | [屋外コースの照明 / Street course lights](env/light-street.js)<br>`env-light-street` | 会場と同じ照明を、単独でも使えます。<br>The matching venue light rig as a standalone object. |
| <img src="../../ASSET-KIT/thumbs/env-light-training.jpg" width="160" alt="Training room lights"> | [練習室の照明 / Training room lights](env/light-training.js)<br>`env-light-training` | 会場と同じ照明を、単独でも使えます。<br>The matching venue light rig as a standalone object. |
| <img src="../../ASSET-KIT/thumbs/env-particles.jpg" width="160" alt="Particles"> | [粒子の演出 / Particles](env/particles.js)<br>`env-particles` | 紙吹雪や足元の砂ぼこり、打撃の粒子を出せます。<br>Seeded confetti, sparks, dust, impact bursts or floating motes. |
| <img src="../../ASSET-KIT/thumbs/env-sky.jpg" width="160" alt="Sky dome"> | [空 / Sky dome](env/sky.js)<br>`env-sky` | 昼から夜まで、会場を包む空を選べます。<br>Six procedural skies, with seeded stars and an optional aurora. |
| <img src="../../ASSET-KIT/thumbs/env-weather.jpg" width="160" alt="Weather"> | [雨と雪 / Weather](env/weather.js)<br>`env-weather` | 屋外コースに軽い雨や雪を加えます。<br>Light instanced rain or snow for outdoor courses. |
