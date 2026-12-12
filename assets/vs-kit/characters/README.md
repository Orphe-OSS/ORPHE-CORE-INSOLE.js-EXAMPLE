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

`THREE` は呼び出し側の1つのインスタンスを共有します。モジュール自身は three.js を読み込みません。r150以降の基本APIを使い、r160で検証しています。今回の更新では選手をr150でも描画確認しました。
Pass the caller's THREE namespace. Modules do not import three.js. They use the basic r150+ API surface; the updated athlete, official and hologram were rendered with r160; the athlete was also rendered with r150. Not every intervening release was tested.

原点は両足の間、Yが上、+Zが正面、単位はメートルです。選手の身長は体型と指定値で変わります。標準の短距離型は男性表現で1.80 m、女性表現で1.70 mです。`L` は本人の左（+X）です。照明は会場側で用意します。HemisphereLight と DirectionalLight だけでも描画できます。
Origin is between the feet, metres, Y up, facing +Z. L is the character's left (+X). The default sprinter is 1.80 m (male presentation) or 1.70 m (female presentation), excluding hair. Supply venue lighting; no post-processing is needed.

## 選ぶ・着せ替える / Choose and dress

| Export / ID | 日本語 | English |
|---|---|---|
| `athlete` / `character-athlete` | 選手です。外見、衣装、小物を選べます。 | Configurable hero athlete. |
| `official` / `character-official` | 審判・スターター・コーチです。 | Referee, starter or coach, sharing the athlete rig. |
| `crowdPerson` / `character-crowd-person` | 軽量の観客です。 | 208-triangle spectator; 12 instanced draws for a whole crowd. |
| `rivalHologram` / `character-rival-hologram` | 記録と競う半透明の選手です。 | Luminous scan grid or solid ghost with all athlete motions. |
| `robot` / `character-robot` | ミットを持つ練習用ドローンです。 | Original floating training drone with pads. |
| `mascot` / `character-mascot` | 靴と動きの輪を組み合わせた応援役です。 | Original open-loop toy with a light-up face and oversized trainers. |

`descriptors`（default exportも同じ）、`skeleton`、`jointNames`、`measurements`、`presets`、`skinTones`、`hairStyles`、`uniforms` を `index.js` から読み込めます。プリセットは架空の外見16種類で、各項目に日英の `name` と作成用の `options` があります。
The index exports all descriptors, the shared skeleton description, derived limb measurements and 16 fictional appearance presets. Each preset has bilingual `name` and create-ready `options` fields.

主な選手オプション / Main athlete options:

- `build`: `sprinter`, `distance`, `jumper`, `thrower`, `swimmer`, `gymnast`, `fighter`, `court`。旧値 `slim` → `distance`、`standard` → `sprinter`、`power` → `thrower` も使えます。 / Legacy build values remain aliases.
- `presentation`: `female` / `male`。肩・腰・胸の比率と標準身長が変わります。 / Changes shoulder, hip and torso proportions and default height.
- `height`: メートル。`0` または省略で体型の標準値、明示値は1.45–2.20 mです。旧0.8–1.2の値は標準身長に対する倍率として受け付けます。 / Metres; zero/omitted selects the build default. Legacy 0.8–1.2 values remain scale aliases.
- `muscle`: 0–1。四肢の厚みと胸の面の輪郭が変わります。 / Controls limb fullness and chest definition.
- `skinTone`: `skinTones` の8色 / eight evenly ordered tones; `hairColor`: CSS hex color.
- `hair`: `short`, `swept`, `bob`, `long`, `tied`, `braids`, `curly`, `shaved`, `cap`, `fade`, `afro`, `ponytail`, `buzz`.
- `face`: `none`, `simple`, `detailed`; `expression`: `neutral`, `focus`, `smile`, `effort`.
- `uniform`: `sprint`, `singlet`, `crop`, `distance`, `throwing`, `swim`, `gymnast`, `boxing`, `court`, `training`, `futuristic`。旧 `track` は `singlet`、旧 `team` は `court` と同じです。 / Old uniform values are retained.
- `primary`, `secondary`, `accent`, `shoes`, `coreLed`: `#rrggbb`.
- `number`: 最大3文字 / max 3 characters; `nameText`: 最大12文字 / max 12 characters.
- `headband`, `wristbands`, `gloves`, `cap`, `racket`, `coreShoes`, `coreHands`, `swimCap`, `goggles`, `tape`: boolean.
- `sleeve`: `none`, `left`, `right`。片腕のスリーブです。 / A fitted sleeve on one arm.
- `rim`: 輪郭の薄い光です。既定は `true` です。/ Soft view-dependent rim; enabled by default, without another draw.
- `seed`: 同じ値とオプションで同じモデルになります。巻き髪の束の大きさに使います。/ Same options and seed reproduce the model; the seed varies curly hair clusters.

衣装の変更は `dispose()` して作り直します。表情だけは `setState('expression', 'smile')` で変更できます。顔・衣装・文字の描画には512×512のCanvasTextureを使います。CanvasのないNode環境でも形状テストができますが、印字と顔のテクスチャにはブラウザが必要です。
Recreate to change clothing. Expressions update live through `setState`. The shared face/bib/kit atlas is 512×512. Contact shadows use a generated 64×64 texture. Geometry tests work without a DOM; printed labels and facial textures require a canvas-capable environment.

靴の ORPHE CORE は、既存の `athlete.js` にある45×29×14 mmの表現寸法を維持しています。実機の計測・装着再現を保証するモデルではありません。
The shoe pod retains the previous athlete.js visual envelope of 45×29×14 mm. It is a game accessory, not a validated mechanical or mounting model.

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

## 体格・造形 / Physiques and surface

頭身は通常7.87、体操型は7.50です。脚の長い跳躍型、肩の広い水泳型、厚い体幹の投てき型など、骨格の長さと断面を競技ごとに変えています。顔・肌・髪の選択は体型から独立しています。以下は依頼仕様に合わせた制作上の寸法です。実在選手の測定値ではありません。
Most builds are 7.87 heads tall; the compact gymnast is 7.50. Event physiques change bone lengths and cross-sections, independently of skin, hair and face. These are authored dimensions based on the brief, not measured real athletes.

胴体・頭・腕・脚は1つにつながった `athlete-surface` です。断面をつなぎ、肩・肘・股関節・膝に2本の骨の重みを付けています。服の多くは同じ表面に描き、体に沿う曲線の切り替え線を使います。厚い衣装で体型が隠れません。ゆとりのある短パン、髪、靴、小物は別の表面です。色の境界は頂点を分けていますが、位置・骨の重み・法線は一致します。
The torso, head, arms and legs form one connected skinned surface. Two-bone blends cross shoulders, elbows, hips and knees. Fitted kits use curved fabric panels on that surface; loose shorts, hair, shoes and accessories are separate shells. Colour seams duplicate vertices with identical positions, normals and weights.

`skeleton.js` が各インスタンスの長さと初期位置を決めます。`result.measurements` はそのモデルのメートル寸法、`result.options.height` は解決後の身長です。ルートの倍率は1です。関節名・親子関係・回転軸は変えていません。ドローンと応援役には従来寸法の骨格を明示して、造形を維持しています。
`skeleton.js` owns instance dimensions and rest positions. `result.measurements` exposes metres, `result.options.height` is resolved height, and root scale is one. Joint names, hierarchy and rotation axes are unchanged. Robot and mascot explicitly use their legacy rig dimensions.

| 体型 / Build | 標準身長 男 / 女 (m) | 頭身 | 肩幅÷腰幅 男 / 女 | 股関節高÷身長 | 指先間÷身長 男 / 女 |
|---|---|---:|---|---:|---|
| sprinter / 短距離 | 1.80 / 1.70 | 7.87 | 1.654 / 1.589 | .530 | 1.120 / 1.102 |
| distance / 長距離 | 1.76 / 1.63 | 7.87 | 1.679 / 1.594 | .535 | 1.087 / 1.072 |
| jumper / 跳躍 | 1.94 / 1.83 | 7.87 | 1.685 / 1.620 | .540 | 1.120 / 1.104 |
| thrower / 投てき | 1.96 / 1.83 | 7.87 | 1.549 / 1.483 | .520 | 1.147 / 1.126 |
| swimmer / 水泳 | 1.91 / 1.78 | 7.87 | 1.841 / 1.747 | .515 | 1.174 / 1.151 |
| gymnast / 体操 | 1.64 / 1.54 | 7.50 | 1.665 / 1.620 | .505 | 1.089 / 1.069 |
| fighter / 格闘 | 1.80 / 1.68 | 7.87 | 1.698 / 1.632 | .530 | 1.127 / 1.109 |
| court / 球技 | 2.03 / 1.91 | 7.87 | 1.673 / 1.614 | .540 | 1.143 / 1.126 |

表はr160の実形状と初期姿勢の関節から計測しています。身長は靴底から頭頂まで（髪を除く）、頭は顎から頭頂、肩幅は左右の肩関節間、腰幅は表面の最小腰部断面です。指先間は肩幅＋左右の上腕・前腕・手の長さです。テストは制作範囲を外れると失敗し、16組を毎回出力します。
The test measures built vertices and bind-rest anchors: sole to crown excluding hair, chin to crown, acromion-anchor separation, waist section width, and the sum of shoulder separation plus arm/forearm/hand lengths. It prints all sixteen combinations and fails outside authored build ranges.

### 肩と胴体の仕上げ / Shoulder and torso refinement

首から肩への傾斜、肩の丸み、胸と腰の奥行きを実形状から計測しています。肩の最も広い部分は肩関節より下に置き、肩を上げても首の表面を引っ張らない重みにしています。胸・背中・臀部、上腕と前腕、膝・ふくらはぎ・足首の断面も分けています。手のひらは腿へ向き、親指と軽く曲がった指先があります。
The surface has sloped trapezius planes, a deltoid cap below the acromion, chest/lat volume, a lumbar curve and glutes. Upper arm, forearm, knee, high calf and Achilles sections have distinct tapers. Hands face the thighs with a visible thumb and a small finger curl. Shoulder rotation affects its local surface while the neck remains stable.

| Build | 首から肩の傾斜 / Slope (°) | 首幅÷頭幅 / Neck–head | 三角筋幅÷肩関節間 / Deltoid–acromion 男 / 女 | 胸厚÷腰厚 / Chest–waist depth 男 / 女 |
|---|---:|---:|---|---|
| sprinter | 20 | .735 | 1.250 / 1.248 | 1.701 / 1.699 |
| distance | 13 | .690 | 1.182 / 1.179 | 1.717 / 1.715 |
| jumper | 18 | .713 | 1.203 / 1.199 | 1.711 / 1.710 |
| thrower | 24 | .846 | 1.281 / 1.280 | 1.698 / 1.698 |
| swimmer | 17 | .735 | 1.209 / 1.210 | 1.701 / 1.700 |
| gymnast | 22 | .780 | 1.257 / 1.256 | 1.703 / 1.702 |
| fighter | 24 | .802 | 1.218 / 1.216 | 1.708 / 1.706 |
| court | 18 | .713 | 1.213 / 1.210 | 1.709 / 1.708 |

上表は標準身長・muscle=.65、髪を含まない初期姿勢です。傾斜は首の付け根と肩側の断面頂点、幅・厚みは指定した断面の頂点から求めています。人体測定値や医療上の標準ではありません。
Measured at default height/muscle=.65 in bind rest, excluding hair. Slope uses neck-base and lateral shoulder-surface vertices; widths/depths use named mesh sections. These are model QA measurements, not anthropometric or clinical claims.

顔には顎・頬・眉の面、小さな鼻、暗い目と控えめな光点、閉じた口、耳を付けています。髪は頭の輪郭に沿う表面です。背番号は胸の実際の三角形を切り出して少し浮かせ、同じ骨の重みで動かします。`idle` だけは足先を左右に約4.3°開きます。関節軸や他の動作名は変えていません。
Jaw/cheek/brow planes, a wedge nose, dark eyes with a small highlight, closed mouth, ears and a fitted hairline replace the ball-and-dot face. The bib clips the actual chest triangles and retains their skin weights. Only idle gains a small outward foot angle (about 4.3°); joint axes and animation names remain unchanged.

## ウェア・16人の選手 / Competition kits and roster

短距離スーツ、シングレットと短パン、クロップトップと短いタイツ、長距離用、投てき用、水着・ジャマー、レオタード・ユニタード、ボクシング用、球技用、トレーニング用、未来のスーツを用意しています。水着は素足、ボクシング用はグローブとブーツです。スイムキャップ、頭に上げたゴーグル、テープ、片腕スリーブも選べます。背番号と名前はCanvasで描きます。
The kit includes fitted sprint suits, singlets and split-style shorts, crop tops with short tights, distance/throwing kits, swimsuits/jammers, leotards/unitards, boxing, court, training and futuristic outfits. Swim kits are barefoot; boxing kits include gloves and boots. Caps, raised goggles, tape and a single arm sleeve are optional. Bibs and names use a canvas atlas.

16プリセットは8体型×2表現で、身長は1.52–2.05 mです。旧12キーを残し、4キーを追加しました。全員架空の配色と外見で、実在選手・国・チームの模倣はありません。審判は筋肉の輪郭を控えめにした成人体型、ホログラムは選手の体型・衣装・小物の全オプションを受け取ります。
The sixteen presets cover all eight physiques in both presentations, at 1.52–2.05 m. All twelve old preset keys remain, plus four new keys. Officials use a less defined fit-adult body. Holograms accept all athlete physique, outfit and accessory options.

## 描画・書き出し / Rendering and export

通常の描画は選手1人4〜5回です。衣装と小物をまとめ、テクスチャは顔・衣装・印字512×512と接地影64×64だけです。材質は標準材質または基本材質で、後処理は不要です。`dispose()` は形状・材質・テクスチャ・骨格を解放します。
Athletes use four or five normal-pass draws. Textures are a 512×512 face/bib/kit atlas and a 64×64 contact shadow. Standard/basic materials need no post-processing. `dispose()` releases all geometry, materials, textures and the skeleton.

GLBでは連続したスキンと骨を保持できます。輪郭の補助光とホログラムの走査線はシェーダー追加のためGLBには入りません。`play()` の手続き的な動作はESモジュールの機能で、アニメーションクリップとしてGLBに焼き付ける処理はこのモジュールに含めていません。
GLB preserves skin and bones. The optional rim and hologram scan shaders are not serialized. Procedural `play()` motions belong to the ES module; this module does not bake them into exported animation clips.

## 検証 / Verification

```sh
THREE_MODULE="$PWD/.preview/characters-three.mjs" node --test assets/vs-kit/characters/tests/geometry.test.mjs
THREE_MODULE="$PWD/.preview/characters-three.mjs" node --test assets/vs-kit/characters/tests/motion.test.mjs
node scripts/check-syntax.mjs
node scripts/check-links.mjs
```

形状テストは8体型×2表現×13衣装値×13髪型×帽子有無の5,408組を全装備で生成し、6,000三角形・12描画以下を確認します。実比率、表面の連結・閉鎖、0〜140°の継ぎ目一致、シード再現、全動作の有限値、IK、解放も確認します。`THREE_MODULE` がない場合は理由を表示してスキップします。npmパッケージやビルド工程は追加していません。
Tests build 5,408 equipped combinations, assert the 6,000-triangle / 12-draw budget, measure proportions, check one closed connected surface, verify coincident seams through 0–140° bends, deterministic seeds, finite animation values, IK and disposal. Without `THREE_MODULE`, integration checks explicitly skip. No package or build step was added.

確認画像は `.shots/athlete3-*.png`、再撮影用ページは `.preview/athlete3.html` と `.preview/athlete3-action.html` です。いずれもローカルの検証資料でGit対象外です。
Local review images, reproducible preview pages and bridge logs are ignored QA artifacts:

- `athlete3-lineup.png`: 前回と同じ縮尺の16人です。 / Sixteen presets at the previous sheet's relative scale.
- `athlete3-builds-male.png`, `athlete3-builds-female.png`: 同じウェアの8体型です。 / Equal-kit comparisons.
- `athlete3-silhouettes.png`, `athlete3-silhouettes-female.png`: 8体型それぞれの正面と側面です。 / Both presentations, front/side black silhouettes.
- `athlete3-turnaround-{sprinter,distance,thrower,gymnast,swimmer}.png`: 正面・斜め・側面・背面です。 / Five four-view sheets.
- `athlete3-faces.png`: 肌の8色と髪の接写です。 / Eight close-up faces.
- `athlete3-vs-athlete2.png`: 同じ短距離型、同じ構図の前後比較です。 / Same-build front/three-quarter comparison with the committed second pass.
- `athlete3-in-stadium.png`: スタートラインの3体型を前後から見ます。会場の照明に中立色の補助光を加えています。`athlete3-in-stadium-native.png` は会場の照明のみです。 / Three builds, front/back; neutral portrait fill added. The native companion uses the venue rig alone.
- `athlete3-action.png`: 短距離・ハードル・打撃・跳躍です。 / Four full-body sports actions.
- `athlete3-r150.png`, `athlete3-mobile.png`, `athlete3-action-mobile.png`: r150と390 px幅です。 / r150 and mobile viewport checks.

## 根拠・確認範囲 / Sources and limits

体型・頭身の目標は今回の依頼仕様、関節軸は既存の `skeleton.js`、配色・照明の方向性は既存ゲーム `GAME-SUPER-HURDLE/runner.js`、`GAME-SUPER-PINGPONG/characters.js`、`GAME-SUPER-START/stage.js` とその画面を参照しました。ゲームのコードは複製していません。three.js公式ドキュメントのスキニング・GLB APIを参照し、更新後の選手はr160/r150で描画確認しました。
Proportion targets come from this brief; joint axes from the existing rig; visual references from the listed family games and rendered scenes. No game code was copied. Official three.js skinning/export documentation informed the implementation; runtime checks use r160 and r150.

実機センサー、FW、Safari/Firefox/Bluefy、実GPUの60 fpsは未確認です。体型によって服や手が深く交差する極端な姿勢には、ゲーム側のポーズ調整が必要です。皮膚の継ぎ目が閉じていることは、軟部組織の物理シミュレーションを意味しません。義足のブレードは今回実装していません。
Physical sensors/FW, other browser engines and real-GPU 60 fps are unverified. Extreme poses may need game-side collision/pose adjustments. A closed skin surface is not soft-tissue physics. The optional running-blade variant is not implemented.

TODO(owner): 実機連携を確認する場合は、使うFW、装着方法、確認者・確認日を決めてください。対応FW・確認済みFW欄には追記していません。 / Choose firmware, mounting, verifier and date for hardware integration; firmware tables remain unchanged.

今回の実行結果 / Results from this pass:

- 形状17テスト、モーション28テスト、共通契約テストが通過しました。5,408組の最大は5,616三角形です。 / 17 geometry tests, 28 motion tests and the shared contract test passed; 5,408 equipped variants peaked at 5,616 triangles.
- 面の向き、連結した閉鎖表面、0–140°の変形、肩と首の重み、計測値、決定性、解放を確認しました。 / Checks include consistent face winding, a connected closed skin, bends, local shoulder weights, measured ratios, determinism and resource disposal.
- r160の描画とr150の代表姿勢、1440×900と390×844をレンダーブリッジで確認しました。ログに例外や失敗リクエストはありません。 / r160 sheets, representative r150 poses and desktop/mobile renders have clean final bridge logs.

