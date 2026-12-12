# Virtual sports characters / バーチャルスポーツのキャラクター

ゲームに置いて、着せ替え、動かせる6種類のキャラクターです。モデル・衣装・小物・テクスチャはコードで生成します。
Six original procedural characters, with a shared athlete rig, sports motions and sensor control. No model, texture, font or animation downloads.

## 作成情報

| 項目 | 内容 |
|---|---|
| 作成者 | kikyu |
| 対応 FW | （未確認） |
| 前提にしている仕様 | 描画自体はデバイス・SDK不要。three.js を呼び出し側から渡します。検証: r160。CORE連携例は足または手の ORPHE CORE 1〜2台、SENSOR_VALUES / Realtime、`quat` イベントを想定します。streamingMode・プロファイル・装着方向は利用するゲーム側で設定します。SDK参照: リポジトリの v0.5.0 CDN 設定。FW依存の挙動は未確認です。 |

### 動作確認済み FW

| FW | デバイス | 確認者 | 確認日 |
|---|---|---|---|

実機確認は行っていません。この表は空欄です。/ No hardware validation has been performed; no firmware is claimed as verified.

## まず置く / Create

```js
import * as THREE from 'three';
import { athlete, presets } from './assets/vs-kit/characters/index.js';
const player = athlete.create(THREE, {
  ...presets.cyanRunner.options,
  hair: 'tied', primary: '#22cde8', number: '12',
  coreShoes: true,
});
scene.add(player.object);
player.play('run', { fade: .2 });
// Call once per frame, with elapsed seconds. No internal animation loop.
player.update(dt);
// Remove it and release its resources when the game ends.
player.dispose();
```

`THREE` は呼び出し側の1つのインスタンスを共有します。モジュール自身は three.js を読み込みません。r150以降の基本APIを使い、r160で検証しています。r150では選手・ホログラム・ドローンも描画確認しています。
Pass the caller's THREE namespace. Modules do not import three.js. They use the basic r150+ API surface; all characters were rendered with r160; athlete, hologram and drone were also checked with r150. Not every intervening release was tested.

原点は両足の間、Yが上、+Zが正面、単位はメートルです。標準の選手は髪を除き約1.7 mです。`L` は本人の左（+X）です。照明は会場側で用意します。HemisphereLight と DirectionalLight だけでも描画できます。
Origin is between the feet, metres, Y up, facing +Z. L is the character's left (+X). The base athlete is about 1.7 m tall without hair. Supply venue lighting; no post-processing is needed.

## 選ぶ・着せ替える / Choose and dress

| Export / ID | 日本語 | English |
|---|---|---|
| `athlete` / `character-athlete` | 選手です。外見、衣装、小物を選べます。 | Configurable hero athlete. |
| `official` / `character-official` | 審判・スターター・コーチです。 | Referee, starter or coach, sharing the athlete rig. |
| `crowdPerson` / `character-crowd-person` | 軽量の観客です。 | 208-triangle spectator; 12 instanced draws for a whole crowd. |
| `rivalHologram` / `character-rival-hologram` | 記録と競う半透明の選手です。 | Luminous scan grid or solid ghost with all athlete motions. |
| `robot` / `character-robot` | ミットを持つ練習用ドローンです。 | Original floating training drone with pads. |
| `mascot` / `character-mascot` | 靴と動きの輪を組み合わせた応援役です。 | Original open-loop toy with a light-up face and oversized trainers. |

`descriptors`（default exportも同じ）、`skeleton`、`jointNames`、`measurements`、`presets`、`skinTones`、`hairStyles`、`uniforms` を `index.js` から読み込めます。プリセットは架空の外見12種類で、各項目に日英の `name` と作成用の `options` があります。
The index exports all descriptors, the shared skeleton description, derived limb measurements and 12 fictional appearance presets. Each preset has bilingual `name` and create-ready `options` fields.

主な選手オプション / Main athlete options:

- `build`: `slim`, `standard`, `power`; `height`: 0.8–1.2（倍率 / scale）。
- `skinTone`: `skinTones` の8色 / eight evenly ordered tones; `hairColor`: CSS hex color.
- `hair`: `short`, `swept`, `bob`, `long`, `tied`, `braids`, `curly`, `shaved`, `cap`.
- `face`: `none`, `simple`, `detailed`; `expression`: `neutral`, `focus`, `smile`, `effort`.
- `uniform`: `track`, `team`, `boxing`, `training`, `futuristic`.
- `primary`, `secondary`, `accent`, `shoes`, `coreLed`: `#rrggbb`.
- `number`: 最大3文字 / max 3 characters; `nameText`: 最大12文字 / max 12 characters.
- `headband`, `wristbands`, `gloves`, `cap`, `racket`, `coreShoes`, `coreHands`: boolean.
- `rim`: 輪郭の薄い光です。既定は `true` です。/ Soft view-dependent rim; enabled by default, without another draw.
- `seed`: 同じ値とオプションで同じモデルになります。巻き髪の束の大きさに使います。/ Same options and seed reproduce the model; the seed varies curly hair clusters.

衣装の変更は `dispose()` して作り直します。表情だけは `setState('expression', 'smile')` で変更できます。文字の描画には512×512のCanvasTextureを使います。CanvasのないNode環境でも形状テストができますが、印字と顔のテクスチャにはブラウザが必要です。
Recreate to change clothing. Expressions update live through `setState`. The shared print/face atlas is 512×512. Contact shadows use a generated 64×64 texture. Geometry tests work without a DOM; printed labels and facial textures require a canvas-capable environment.

靴の ORPHE CORE は、このキットの依頼仕様にある45×29×14 mmの小物として表現しています。実機の計測・装着再現を保証するモデルではありません。
The shoe pod uses the brief's 45×29×14 mm visual dimensions. It is a game accessory, not a validated mechanical or mounting model.

## 動かす / Animate

`play(name, { loop = true, speed = 1, fade = .2, restart = false })` は現在の姿勢から移ります。`speed` は再生速度です。`update(dt)` の単位は秒です。`pose(name, phase)` は0〜1の位置で静止させ、`play()` で再開します。`pose()` の値は姿勢の進み具合で、重みではありません。
`play` cross-fades from the current pose. `speed` scales playback time. `pose(name, phase)` samples a static normalized phase; it is not a blend weight. `play` resumes playback. Walk/jog/run/sprint/sidestep preserve their cycle phase on transitions unless `restart` is true.

選手とホログラムの動作 / Athlete and hologram motions:

```text
idle ready walk jog run sprint crouchStart jump hurdle longJump
stampInPlace sidestepL sidestepR duck guard
jabL jabR straightL straightR hookL hookR uppercutL uppercutR kickL kickR
throw swingForehand swingBackhand serve
cheer victory defeat bow wave tired knockdown getUp
```

投げる・打つ・跳ぶ・スタート・倒れる・起きるなど、1回で終わる動作には `loop: false` を指定します。終了は `status.finished` で確認できます。`jumpHeight` は跳躍の持ち上げ量（モデルのメートル単位）です。着地や当たり判定はゲーム側で決めます。
Use `loop: false` for one-shot actions (start, jumps, strikes, throws, swings, serve, knockdown, get-up). Check `status.finished`. `jumpHeight` controls the visual vertical lift in model metres. These are presentation motions; game code owns collision, timing and scoring.

```js
player.setState('jumpHeight', .55);
player.play('jump', { loop: false, fade: .12 });
player.play('jabR', { loop: false, speed: 1.15, fade: .08 });
```

### 歩数と移動速度 / Cadence and speed

```js
player.play('run');
player.setState('cadence', 180); // Both feet combined, steps/minute.
player.setState('speed', 3.3);   // World metres/second at playback speed 1.
player.setState('autoMove', true); // Optional: advance along local +Z (sidesteps: ±X).
```

`cadence` は両足を合計した歩数/分です。0なら周期を止めます。`speed` はストライドの長さを決めます。`autoMove` の既定値はfalseです。ゲーム側で移動する場合は `status.effectiveSpeed` と同じ速度を使います。再生速度の倍率もこの値に反映されます。脚が届かない組み合わせでは有効速度を制限します。身長倍率も考慮します。
Cadence is combined left+right steps per minute; zero pauses the cycle. Speed sets the contact stroke. `autoMove` defaults to false. Otherwise move the root at `status.effectiveSpeed`, which includes playback speed and reach limits. Height scaling is included. This keeps planted feet stationary on flat ground at constant settings. Rapid cadence/speed changes, changing parent transforms, collisions and uneven ground require the game's motion controller.

`setState('cadence', null)` / `setState('speed', null)` で各動作の既定値に戻します。片足だけの計測値を両足の値へ変換する方法は、このライブラリでは決めません。
Set cadence or speed to `null` to restore motion defaults. Converting a one-foot measurement into combined cadence is the calling application's responsibility.

## センサーから動かす / Sensor control

全関節は `anchors` に THREE.Bone として入っています。親子構造と初期位置は `skeleton` を参照してください。
All joints are exposed as THREE.Bone anchors; `skeleton` documents parents and rest positions.

```text
hips → spine → chest → neck → head
                   → shoulderL/R → elbowL/R → handL/R
hips → hipL/R → kneeL/R → footL/R
```

- `setJoint(name, quaternionOrEuler)`: 親関節の座標で回転を指定します。解除までアニメーションより優先します。/ Persistent parent-local rotation override.
- `setFootPose('L'|'R', quaternion)`: 足首の `setJoint` の短縮形です。/ Parent-local ankle override.
- `setHandTarget(side, worldVector3)` / `setFootTarget(side, worldVector3)`: ワールド座標の目標へ2本の骨で届かせます。届かない目標は腕・脚の長さで制限します。/ World-space two-bone IK, clamped to reach.
- `lookAt(worldVector3)`: 頭だけを目標へ向けます。/ Head-only gaze with comfortable angular limits.
- 上書き・目標・視線は `null` で解除します。直接 `anchors` を変更する場合は `update()` の後に行います。/ Pass null to release overrides/targets/gaze; direct bone edits belong after update.

関節の上書きは指定した関節だけに適用します。走行の脚を使いながら手をセンサーで動かせます。IK目標は同じ腕・脚の上書きより優先します。足首だけの上書きは走行の脚IKと併用できます。
Overrides affect only the named joints. Sensor-driven arms can coexist with animated legs. Explicit IK targets take precedence on their chain; ankle rotation overrides coexist with procedural leg IK.

以下は、接続済み `OrpheCoreInsole` の `quat` 購読例です。取り付け方向と基準姿勢の校正は利用するゲームで行ってください。センサーの生のクォータニオン（回転を表す4つの値）を、そのまま足へ割り当ててよいとは仮定しません。
This example subscribes to `quat` on an already-connected OrpheCoreInsole instance. The app supplies a calibrated conversion into the ankle's parent-local coordinates. Raw sensor coordinates are not assumed to equal character coordinates.

```js
// calibratedToAnkleLocal writes into out; it is supplied by your calibrated game.
function attachFoot(device, side, calibratedToAnkleLocal) {
  const out = new THREE.Quaternion();
  return device.on('quat', sample => {
    calibratedToAnkleLocal(sample, out);
    player.setFootPose(side, out);
  });
}
const unsubscribe = attachFoot(leftCore, 'L', calibratedToAnkleLocal);
// After your existing, validated step-rate estimator updates:
function onCadence(stepsPerMinute) { player.setState('cadence', stepsPerMinute); }
// After your existing game logic recognises a punch (not an SDK event name):
function onPunch(side) { player.play(side === 'L' ? 'jabL' : 'jabR', { loop: false, fade: .08 }); }
// Teardown:
unsubscribe();
player.setFootPose('L', null);
```

このコードは校正・歩数推定・パンチ判定を実装しません。SDKの責務を複製せず、ゲーム側で確認済みの値を受け取ります。BLE接続も行いません。Web Bluetooth非対応ブラウザでもモデル自体は描画できます。接続UIは呼び出し側でChrome / Edge / AndroidまたはiOSのBluefyを案内してください。
The kit does not implement calibration, step estimation, punch detection or Bluetooth connection. It consumes already interpreted game inputs. Rendering does not require Web Bluetooth; the caller owns browser capability messaging and device setup.

## スタッフ・観客・応援役 / Supporting cast

```js
import { official, robot, mascot, createCrowdBatch } from './index.js';
const ref = official.create(THREE, { role: 'referee', flag: true });
ref.play('flagUp', { loop: false });
ref.setState('count', 8); // 1–10 on the clipboard, when present.
ref.play('count');
const drone = robot.create(THREE, { pads: true });
drone.play('punchPad');
drone.setState('demonstrate', { shoulderL: someCalibratedQuaternion });
const supporter = mascot.create(THREE);
supporter.play('dance');
```

審判は選手の動作に `signalStart`, `flagUp`, `count`, `point`, `whistle` を追加します。スターターは開始合図用の小物、コーチはクリップボードを持ちます。旗はオプションです。カウントは指を1本ずつ増やす表現ではなく、数字と手の合図です。
Officials add start, flag, count, point and whistle gestures. Starter has a stylized start device; coach has a clipboard. Count uses a displayed number and hand gesture, not articulated fingers.

ドローン: `idle`, `hover`, `point`, `cheer`, `punchPad`, `demonstrate`。マスコット: `idle`, `bounce`, `cheer`, `dance`。観客: `standing`, `seated`, `cheering`, `wave`。
Drone, mascot and spectator animation names are listed above. `demonstrate` accepts named joint overrides through `setState`; reset each joint with `setJoint(name, null)` when finished.

```js
const crowd = createCrowdBatch(THREE, 500, { shirt: '#22cde8' });
scene.add(crowd.object);
// Set seat placement once; reuse this object when animating one spectator.
const seat = { x: 2, y: 1.4, z: -4, yaw: .2, scale: 1, phase: 0 };
crowd.writePose(42, 'seated', seat);
// phase is a normalized cycle. For waving, advance it without allocating objects.
seat.phase += dt * .5;
crowd.writePose(42, 'wave', seat);
crowd.dispose();
```

`createCrowdBatch` は12個の InstancedMesh を作り、頭・胴体・四肢・靴を別々に動かします。人数が増えても描画回数は12回です。`writePose` は指定した1人の行列だけを書き換えます。服の色は `colors: { shirt, skin, trousers, shoes }` で個別指定できます。`varyColors: true`（既定）では、seedに応じて6色のシャツを混ぜます。1色にそろえる場合は `varyColors: false` を指定します。大きな会場では区画ごとに分け、ゲーム側で表示・非表示を切り替えてください。カリングは誤判定を避けるため既定で無効です。
The batch uses 12 InstancedMesh parts and 12 draws regardless of headcount. `writePose` updates only one instance's matrices. Use `colors` for per-person colors. Seeded shirt variation is enabled by default; use `varyColors: false` for a single shirt color. Frustum culling is disabled to avoid stale animated bounds; partition large crowds into sections and toggle section visibility. Spectator poses are deliberately simple and do not cross-fade.

## 造形と描画 / Model and rendering

選手は約6頭身です。体格ごとに肩幅・胸・腰・四肢の太さが変わります。球形の関節部品を使わず、先細りの四肢を重ねています。ウェアは、タンクトップ、半袖、ボクシング、長袖、未来のスーツで形が変わります。肌、布、靴・グローブ、発光部を別の材質でまとめて描画します。
The athlete uses approximately six-head proportions, broad shoulders, a shaped torso and overlapping tapered limbs. Builds change width and depth. Five uniforms have distinct geometry; skin, cloth, footwear/gloves and luminous trim use separate batched materials.

関節の名前・親子関係・回転軸は維持しています。首を短くし、肩の初期位置を広げました。変更値は `skeleton.js` にあり、四肢の長さはそこから得る `measurements` を使います。モデルを回転させる場合も、センサー用の座標変換は呼び出し側で行います。
Joint names, parents and local rotation axes are unchanged. The head anchor is lowered and shoulders are widened in `skeleton.js`; `measurements` derives limb lengths from the same skeleton. Sensor calibration still belongs to the application.

`rig: 'full'` は選手・スタッフ・ホログラム・ドローン・応援役です。観客は `rig: 'none'` で、17関節を公開しません。観客は208三角形、バッチ全体で12描画です。個別の接地影は付けず、大人数の客席向けに描画回数を抑えています。
The five jointed characters declare `rig: 'full'`. The spectator declares `rig: 'none'` and intentionally exposes no full joint rig. It uses 208 triangles per person and 12 draws per batch; individual contact-shadow draws are omitted for this distant crowd asset.

ホログラムの `style: 'wireframe'` は、面を残した明るい走査線と縦線の表示です。`solid` では縦線を消します。`opacity`、既存の動作名、関節制御はそのまま使えます。透明素材の重なり方はカメラと描画順に依存します。
The existing `wireframe` value now means a luminous scan grid over a filled silhouette; `solid` removes vertical grid lines. Opacity, animation names and joint control are preserved. Transparent overlap remains dependent on view and render order.

肌の弱い補助光、輪郭の光、ホログラムの走査線は標準材質への小さなシェーダー追加です。外部素材・追加ライブラリ・後処理は不要です。GLBには形・色・姿勢を出せますが、この追加表現は含まれません。同じ表示を再利用する場合はESモジュールを使います。
Albedo-coloured skin fill, the soft rim and hologram scan lines are small standard-material shader additions. No external art, new library or post-processing is required. GLB retains geometry, material colors and pose, but not these shader additions; use the module to preserve the full appearance.

## 検証 / Verification

```sh
node --test assets/vs-kit/characters/tests/motion.test.mjs
# Point at an existing local copy of the same r160 module used by the games:
THREE_MODULE=/absolute/path/to/three.module.mjs node --test assets/vs-kit/characters/tests/*.test.mjs
node scripts/check-syntax.mjs
node scripts/check-links.mjs
```

テストは骨格、全動作の有限値、周期の連続性、接地、IK、135通りの衣装×体格×髪型、シードの再現性、描画予算、破棄を確認します。`THREE_MODULE` がない場合、形状テストは理由を表示してスキップします。テストにWebGLやnpmパッケージの追加は不要です。
Tests cover the rig, finite motion samples, loop boundaries, planted feet, IK, all 135 uniform/build/hair combinations with accessories both capped and uncapped (270 variants), deterministic seeds, budgets, disposal, seeded crowd colors and 0–140 degree elbow/knee bends. Geometry tests explicitly skip if THREE_MODULE is absent. No WebGL or new npm packages are needed.

`stats.triangles` は形状属性から数えます。`drawCalls` は通常描画のメッシュ/マテリアル単位で、影の追加パスは含みません。見た目と動作の検証記録は `VALIDATION.md` にあります。
Stats count actual geometry and main-pass mesh/material draws, excluding shadow passes. See `VALIDATION.md` for render evidence and limitations.

## 根拠 / Sources

- Existing family and r160 import map: `GAME-SUPER-HURDLE/{runner,world,fx}.js`, `GAME-SUPER-JUMP/{field,poses}.js`, `GAME-SUPER-START/stage.js`, `GAME-SUPER-RELAY/`, `GAME-SUPER-PINGPONG/{world,characters}.js`, `GAME-SUPER-ADVENTURE/{world,body}.js`. These were references; no game files were copied or modified.
- SDK version reference: repository root README, CDN `v0.5.0`.
- `device.on('quat', callback)`: `quaternion-validation/app.js` and read-only SDK `src/device/sample-emitter.ts` / `src/device/profile.ts`.
- Coordinates, pod visual dimensions, required animation names and budgets: this asset-kit brief.

## モデルのアートパス確認 / Model art-pass evidence

- `.shots/model-contact-*.png`: 6種類の同じ視点での変更前／変更後です。 / Before/after comparisons of all six characters.
- `.shots/model-combinations-{track,team,boxing,training,futuristic}.png`: 衣装5×体格3×髪9、seedを表示しています。 / All 135 combinations, with seeds.
- `.shots/model-roster.png`: 配色・肌・髪・体格を変えた12人です。 / Twelve fictional roster looks.
- `.shots/model-bends.png`, `model-athlete-actions.png`, `model-expressions.png`: 関節を曲げた状態・競技の姿勢・表情です。 / Bend, action and expression checks.
- `.shots/model-athlete-{stadium,gym}-{player,20m}.png`: 会場だけの照明で、4 mの選手目線と20 mから確認しました。 / Venue-only lighting at player eye height, 4 m and 20 m.
- `.preview/model-art.html`, `model-audit.js`, `model-*-result.json`: 描画・全装備の予算・生成時間・解放の検証用です。 / Local visual and resource audits.

これらはローカルの検証資料です。実機接続、物理寸法の校正、各端末での60 fpsは未確認です。 / These are local QA artifacts, not hardware validation, mechanical calibration or a 60 fps guarantee on target devices.

TODO(owner): 実機連携を確認する場合は、使うFW、装着方法、確認者・確認日を決めてください。互換性のFW欄・確認済みFW欄には追記していません。 / Choose firmware, mounting, verifier and date before hardware integration checks; firmware tables remain unchanged.

モデル検証時の実測値（r160、通常描画。会場と影の追加パスは含みません） / Measured r160 model budgets, excluding venue and shadow-map passes:

| Asset | Triangles | Draw calls |
|---|---:|---:|
| Athlete | 3,754 | 5 |
| Official | 4,008 | 4 |
| Hologram rival | 3,812 | 4 |
| Robot | 3,298 | 4 |
| Mascot | 2,574 | 4 |
| Crowd person | 208 | 12 per batch |

全装備・帽子あり／なし270通りの最大は5,458三角形です。r160ブラウザ監査では、生成は最大7 ms、テクスチャは最大512×512、破棄漏れは0件でした。これは検証用ブラウザでの観測値で、端末ごとの速度保証ではありません。
The 270 equipped/capped/uncapped variants peaked at 5,458 triangles. The r160 browser audit observed creation up to 7 ms, textures up to 512×512 and no resource-disposal failures. These are observations from the test browser, not device performance guarantees.

r150の呼び出し側は `THREE.ColorManagement.enabled = true`、`renderer.outputEncoding = THREE.sRGBEncoding`、`renderer.useLegacyLights = false` を設定すると、r160での確認条件に近づきます。テクスチャのsRGB指定は素材内で両方のAPIに対応しています。
For the r150 preview, enable color management, sRGB output encoding and non-legacy lighting as above. The texture helper supports both encoding and colorSpace APIs. These renderer choices belong to the caller.
