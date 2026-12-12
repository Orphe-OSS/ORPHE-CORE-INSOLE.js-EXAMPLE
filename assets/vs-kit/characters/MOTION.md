# スポーツモーション / Sports motion

38種類の動作です。長い脚、細い体格、大きな体格でも、実際の関節位置から歩幅と接地を作ります。動きはこのキット用に制作したものです。選手の動作計測や競技判定を再現するデータではありません。
38 authored sports clips. Motion follows the constructed skeleton, including different event physiques and heights. These are presentation animations, not captured biomechanics, collision logic or validated sensor interpretation.

`motion.js` は姿勢・足軌道・イベントを定義し、`_controller.js` は時間、補間、関節の上書き、IK（目標位置に手足を届かせる処理）を担当します。関節名、ローカル軸、既存の37動作とイベントは維持しています。追加は `highJump` です。
The sampler defines poses, contact trajectories and events; the controller handles timing, fades, sensor layers and two-bone IK. Existing joint names, local axes, 37 clip names and events are preserved. `highJump` is additive.

## 再生 / Playback

```js
import athlete from './assets/vs-kit/characters/athlete.js';
const player = athlete.create(THREE, {
  build: 'sprinter', presentation: 'female', height: 1.72,
  primary: '#22e3ff', coreShoes: true,
});
scene.add(player.object);
player.play('run', { fade: .18 });
// Once per rendered frame, seconds. No internal timer or animation loop.
player.update(dt);

player.play('jabL', { loop: false, speed: 1.1, fade: .07 });
player.pose('hurdle', .5); // Normalized phase, not a blend weight.
player.play('run');       // Resume from a static pose.
// At teardown: player.dispose();
```

`play(name, {loop=true, speed=1, fade=.2, restart=false, returnToLoop=true})`。`speed` は再生倍率0〜4、`fade` は切替の秒数です。単発動作は `loop:false` にします。終了した更新では `status.finished` がtrue、`status.completed` に動作名が入ります。次の更新で直前のループと位相へ0.18秒で戻ります。
`play` speed is a playback multiplier, independent of travel speed. One-shots expose completion for one update, then fade back to the previous loop and saved phase over .18 seconds. Interrupting a one-shot with another retains that return loop. Cross-fades capture the actual post-IK rotations and root offset, so zero-time transitions preserve the visible pose exactly.

`returnToLoop:false` なら最後の姿勢で止まります。走高跳や倒れた姿勢からの復帰は、ゲーム側で決めてください。`pose()` は静止表示で、イベントを出しません。歩く・走る・足踏み・横移動間の切替は位相を保ち、`restart:true` のときだけ0へ戻します。
Use `returnToLoop:false` to hold a landing or knockdown. The game decides how to recover; returning directly from a supine landing to a run is a visual fade, not a physically simulated get-up. Static posing emits no events. Locomotion changes preserve phase unless restarted.

## 体格と動作 / Physiques and movement

身長倍率の固定値は使いません。生成時の `knee` / `foot` / `elbow` / `hand` の位置から長さを読み、`hips` から腰と足首の高さを読みます。両腕の届く長さもスタートの姿勢へ反映します。スキン付きメッシュでも同じBoneを動かします。
At controller creation, actual local bone offsets supply limb lengths, hip height, ankle clearance, shoulder width and torso proportions. Arm reach constrains the set-position hip height. The same Bone/Skeleton path supports the new skinned body. Recreate the controller if changing bone lengths after creation.

| `build` | 動作の違い / Authored style |
|---|---|
| `sprinter` | 高いかかと回収と大きな腕振りです。/ High heel recovery, strong arm drive. |
| `distance` | 膝を低く、腕を軽く振ります。/ Lower recovery, relaxed arms, narrower stance. |
| `jumper` | 脚長に合わせた周期と大きめの跳躍です。/ Long-leg cadence and greater default jump lift. |
| `thrower` | 足幅を広く、歩数を少なく、沈みを重くします。/ Broad base, slower cadence, deeper settling. |
| `swimmer` | 長い腕と胴を使う、落ち着いた周期です。/ Measured long arms/torso, restrained cadence. |
| `gymnast` | 短い脚に合わせて周期を速くします。/ Short-leg cadence, compact recovery. |
| `fighter` | 少し広い支持幅と軽い踏み替えです。/ Balanced stance and brisk stepping. |
| `court` | 長い脚に合わせて1歩で進む距離を増やします。/ Longer steps at the same speed. |

`slim → distance`、`standard → sprinter`、`power → thrower` は引き続き使えます。`presentation` は身体モデル側の寸法に反映され、動作側で性別による誇張を加えません。
Legacy build values remain aliases. Presentation changes the body's measurements; motion does not impose gendered behaviour.

`idle` は片脚へ少し体重を寄せ、腰と肩を逆に傾け、肘と手首を緩めます。足は固定したまま呼吸します。`ready` は左右の小さな踵上げ、膝の弾み、腕の遅れを含みます。
Idle uses asymmetric loading, counter-tilted hips/shoulders, soft elbows and loose wrists. Ready adds alternating heel release and a light knee bounce. Toe pivots keep those heels from dragging the support point.

体格は `rig.measurements.build` から自動で読みます。独自の骨格ならcontrollerの第6引数 `{build}`、`rig.profile.build`、`rig.build`、または `object.userData.build` でも指定できます。`setState('build', 'distance')` は動作の雰囲気だけを変更し、メッシュの形を変えません。
The new body supplies build metadata automatically. Custom rigs can pass the optional sixth controller argument or the documented metadata fields. Live `build` changes motion style only. Geometry and bone proportions remain the body's responsibility.

## 歩数・速度・接地 / Cadence, speed and contact

```js
player.play('run');
player.setState('cadence', 180);     // BOTH feet combined, steps/minute.
player.setState('speed', 3.3);       // Requested world metres/second.
player.setState('gaitBlend', true);  // Walk → jog → run → sprint by speed.
player.setState('rootMotion', true); // Alias of autoMove; default false.
```

1周期は左右1歩ずつ、`period = 120 / cadence` 秒です。`status.strideLength` は同じ足の接地から次の接地までの距離、`status.stepLength` はその半分です。単位はワールドのメートルです。
A cycle contains two steps. Stride length spans successive contacts of the same foot; step length is half. At playback/time scale 1, stride = effective speed × period. Playback multipliers change cadence and speed together, preserving step length.

既定の歩数は脚長の平方根に反比例し、体格の係数を掛けます。同じ速度なら、長い脚の選手ほど1歩で長く進みます。速度の既定値と跳躍量も脚長に従います。これらはゲーム用の調整値です。実測からの運動モデルではありません。
Default cadence scales with inverse square-root world leg length and an authored build factor. Default travel speed scales with square-root model leg length; default jump lift scales with leg length and build. Explicit cadence and speed override those defaults. These are tunings, not claims about elite-athlete physiology.

| 状態 / State | 既定 / Default | 意味 / Meaning |
|---|---|---|
| `cadence` | `null` | 体格と脚長に応じた歩数。0は周期停止、上限300です。/ Default cadence; explicit 0–300 combined steps/min. |
| `speed` | `null` | 体格・脚長に応じた速度。指定時は0〜12 m/sです。/ Requested world speed. |
| `gaitBlend` | `false` | 速度から4つの歩容を連続補間します。/ Continuous speed-based gait style. |
| `autoMove` / `rootMotion` | `false` | objectを正面+Zまたは横±Xへ進めます。/ Apply horizontal travel. |
| `jumpHeight` | `null` | 脚長から決めます。指定時は0.05〜1.4モデルmです。/ Extra visual hip lift; null restores body default. |
| `drive` | `0` | 0は巡航、1はスタート直後の前傾です。/ Sprint acceleration lean, 0–1. |
| `leadLeg` | `'L'` | ハードルの先行脚です。/ Hurdle lead side, L/R. |
| `build` | 骨格 / rig | 動作の体格。メッシュは変更しません。/ Motion style only. |
| `timeScale` | `1` | 時間倍率0〜4です。0で周期・移動・補間を止めます。/ Global time multiplier. |

`cadence` / `speed` / `jumpHeight` を `null` にすると既定へ戻ります。`status` には既存項目に加えて `build` と `legLength`（モデルm）があります。
Null restores defaults. Status additionally exposes normalized build and measured model-space leg length.

脚が届かない歩数・速度の組合せは、速度を制限して `status.effectiveSpeed` に出します。ゲーム側でobjectを進めるときは、この値を使ってください。`stampInPlace` は速度を指定しても前進しません。
Unreachable speed/cadence combinations cap effective speed rather than stretching the leg. External root movement must use `status.effectiveSpeed`. In-place stamping always has zero forward travel.

平地・一定速度・一定歩数・一様倍率では、接地中の足首位置と足の向きはワールドで一定です。スプリントの遊脚はかかと回収→膝の引き上げ→つま先を上げた着地準備へ進みます。頭は腰・胸の回転を打ち消して正面へ向けます。
On level ground at steady settings and uniform scale, stance position and foot orientation remain fixed. Swing recovery precedes knee drive; dorsiflexion prepares the foot for landing. Neck/head counter-rotation keeps forward gaze stable. Arms stay on their own side of the body's midline.

急な速度変更、フェード中、旋回、動く親、非一様倍率、坂道、段差、衝突はゲーム側の移動制御が必要です。`setFootTarget` で地形の目標を与えられます。ジャンプの腰移動は描画用で、物理的な軌道ではありません。
Abrupt settings changes, fades, turning, moving parents, nonuniform scale, slopes, steps and collisions require a game-level controller. Jump lift is visual, not ballistic physics. Foot locking is not promised during fades or explicit limb overrides.

### ブロックから走る / Blocks into sprint

```js
player.play('sprint', { fade: 0 }); // Establish the return loop.
player.play('crouchStart', { loop: false, fade: .12 });
let driveSeconds = 0;
const offStart = player.on('finished', event => {
  if (event.animation === 'crouchStart') driveSeconds = .9;
});
function frame(dt) {
  driveSeconds = Math.max(0, driveSeconds - dt);
  player.setState('drive', driveSeconds / .9);
  player.update(dt);
}
```

0.9秒はこの例の演出値です。「位置につく→セット→蹴り出す」を保ち、走りへ戻った後で前傾を解きます。セットでは前膝の内角を90°、後膝を120°とし、腕の長さに合わせて腰高を調整します。手は地面近くに置き、蹴り出しで連続的に離します。
The .9-second acceleration is an example tuning. Set uses a 90° front and 120° rear internal knee angle, hips above shoulders and near-floor hands. Arm reach controls set height; hand IK releases gradually into the drive. The clip does not model blocks or ground forces.

## ORPHE COREから動かす / Driving from ORPHE CORE

SDKの `steps_number` と `steps.value` は、このリポジトリの `ORPHE-PIANO/sketch.js` に使用例があります。同じ値の通知、再接続、片足と両足の違い、受信時刻の遅れを扱ったゲーム側の歩数推定から、両足合計の歩数/分を渡します。ここではSDKや歩数推定を作り直しません。
The repository demonstrates `device.on('steps_number', ...)` with `steps.value`. Feed these counters through the consuming application's validated cadence adapter. It must account for duplicate counters, reconnect/reset, unilateral versus bilateral interpretation and notification latency. Arrival cadence is not assumed to equal foot-contact cadence.

```js
// leftCore/rightCore are already connected by the application's existing UI.
// validatedCadence is YOUR application adapter, not an SDK API supplied here.
const offLeft = leftCore.on('steps_number', sample => {
  validatedCadence.acceptCounter('L', sample.value, performance.now());
});
const offRight = rightCore.on('steps_number', sample => {
  validatedCadence.acceptCounter('R', sample.value, performance.now());
});
const offCadence = validatedCadence.onCadence(combinedStepsPerMinute => {
  player.setState('cadence', combinedStepsPerMinute);
});
player.play('run'); // Select once; never restart the animation on every step.
// Set speed from the game's validated mapping, not an assumed universal stride.
player.setState('speed', gameSpeedMetresPerSecond);
// When tracking is intentionally paused: player.setState('cadence', 0);
// Teardown: offLeft(); offRight(); offCadence();
```

`quat` の例は `quaternion-validation/app.js` を根拠にしています。センサー座標をそのまま関節座標とは扱いません。
The repository's `quaternion-validation/app.js` demonstrates `quat` subscriptions. Sensor mounting and the neutral pose require application calibration.

```js
const ankle = new THREE.Quaternion(); // Reuse, no per-sample object allocation.
const offQuat = leftCore.on('quat', sample => {
  calibratedFootToAnkleLocal(sample, ankle); // App-supplied conversion.
  player.setFootPose('L', ankle);
});
// Teardown: offQuat(); player.setFootPose('L', null);
```

この層はBLE接続・FW判定・歩数推定・パンチ認識を行いません。描画はWeb Bluetoothなしでも使えます。接続UIの対応ブラウザ案内は利用するゲームが担当します。実機・FWの動作確認は未実施です。
This layer adds no Bluetooth connection, firmware detection, cadence estimation or punch recognizer. Rendering works without Web Bluetooth; the consuming game owns browser guidance and connection UI. No hardware/firmware validation is claimed.

## センサーの重ね合わせ / Sensor layers

| API | 意味と優先順位 / Meaning and precedence |
|---|---|
| `setJoint(name, quaternionOrEuler, {weight=1, additive=false})` | 親関節の座標で回転を上書きします。/ Persistent parent-local rotation. |
| `setAdditive(name, value, weight=1)` | 動作の後、上書きの前に加算します。/ Independent local additive rotation. |
| `setFootPose(side, value, config)` | 足首のsetJointです。/ L/R ankle shortcut. |
| `setHandTarget(side, worldVector3)` | 肩・肘で手を届かせます。/ World-space arm IK. |
| `setFootTarget(side, worldVector3)` | 股関節・膝で足首を届かせます。/ World-space leg IK. |
| `lookAt(worldVector3)` | 頭だけを目標へ向けます。/ Limited head gaze. Explicit head override wins. |

`null` で解除します。脚は走行、腕はセンサーという組合せが可能です。指定した手足のIK目標が、その腕・脚の回転上書きより優先します。足首や手首の回転は別に指定できます。パンチやラケットの内蔵IKは、センサーで指定した肩・肘や明示的な手の目標には干渉しません。
Layers affect only the selected joints. Explicit targets take precedence on their two-bone chain; endpoint orientation remains independently overridable. Built-in straight-punch/racket aiming yields to sensor shoulder/elbow overrides or explicit hand targets. Direct anchor edits belong after update.

IKは実際の2本の長さで到達距離を制限し、完全伸展から0.1 mmの余裕を取ります。膝の曲がる面は正面、通常の肘は外側・下側です。全身の力学や関節可動域の医療モデルではありません。
IK clamps to the measured segment lengths with a .1 mm world-space extension reserve. Knees bend forward; the general arm solver uses an outward/downward pole. This is not full-body physics or a clinical joint-limit model.

## イベントと動作一覧 / Events and clips

```js
const off = player.on('footstrikeL', event => footstepSound('L'));
const offAny = player.on('*', event => {
  // { name, animation, phase, cycle }; reused record, read synchronously.
});
// off(); offAny();
```

イベントは位相の通過ごとに1回発生します。最初の正の更新で位相0の接地を通知します。停止・pose・update(0)は通知しません。単発動作は最後に `finished` を通知します。タブ復帰後は末尾最大9周期だけを処理します。
Events fire once per forward crossing. Zero-phase contacts fire on the first positive update. Static poses, paused time and zero-dt updates do not emit. All one-shots emit `finished`. Suspended-tab catch-up retains at most the final nine cycle intervals. Listener removal and dispose stop callbacks. Event records and controller math storage are reused.

| 動作 / Clip | 主な位相・イベント / Phases and events |
|---|---|
| `idle`, `ready` | 片脚荷重・呼吸／小さな弾み。/ Relaxed asymmetry / pre-start bounce. |
| `walk`, `jog`, `run`, `sprint`, `stampInPlace`, `sidestepL`, `sidestepR` | `footstrikeL`@0、`footstrikeR`@.5。接地率は .64 / .45 / .34 / .24 / .56 / .64 / .64。/ Contact fractions are authored values. |
| `crouchStart` | 0–.22 marks、.22–.46 set、.64–1 drive。`set`@.46、`drive`@.64。 |
| `jump`, `hurdle`, `longJump` | `takeoff`@.24、`apex`@.50、左右の`footstrike`@.76。/ Anticipation → flight → absorption. |
| `highJump` | 片膝の引き上げ→背面の反り→脚抜き→背中で着地。`takeoff`@.24、`apex`@.50、`landing`@.76。/ Knee drive, back arch, leg clearance, supine landing. |
| `guard`, `duck` | 高い構え／膝と頭の横移動。/ High guard / knee dip and slip. |
| `jabL/R`, `straightL/R`, `hookL/R`, `uppercutL/R` | 腰→肩→拳、踵上げ、素早い戻り。`contact`@.32。/ Hip-led strike, toe pivot, recoil to guard by .72. |
| `kickL/R` | .05–.24畳む、.26–.42伸ばす、.45–1戻す。`contact`@.42。/ Chamber, extension, recoil. |
| `throw` | ひねり→腰先行→振り抜き。`contact`@.48。/ Coil, release, follow-through. |
| `swingForehand`, `swingBackhand` | 支持足の上で回り、打点へ手を運びます。`contact`@.46。/ Planted rotation and racket-hand targeting. |
| `serve` | トス→ため→上から打つ。`contact`@.60。/ Toss, trophy load, overhead strike. |
| `cheer`, `victory`, `defeat`, `bow`, `wave`, `tired` | 左右差、腕・胸・頭の時間差を含みます。/ Human gestures with asymmetry and overlap. |
| `knockdown`, `getUp` | 構え→反動→床、床→座る→片膝→立つ。knockdown `contact`@.68。/ Fall and staged recovery. |

長跳びは足を前に出した着地で腰を低く保ちます。走高跳は背中で着きます。砂場・マット・障害物の位置や衝突はゲーム側で配置・判定してください。ジャンプの既存イベントは互換のタイミングマーカーで、厳密な重心頂点の検出値ではありません。
Long jump finishes low with feet forward; high jump finishes supine. The game supplies sand, mats, obstacles and collision logic. Existing jump events remain compatible authored timing markers, not measured centre-of-mass apex detection.

審判・ドローン・マスコットの既存動作名も維持しています。/ Existing official, robot and mascot animation lists remain available.

## 確認画像 / Review images

画像はgit対象外の `.shots/`、再撮影ページは `.preview/athlete2-motion.html` です。暗い床、床の基準線、共通の縮尺で表示しています。モデル担当の更新も含むため、前回画像との差は動作だけの比較ではありません。
Ignored QA artifacts use a neutral dark stage, visible floor line and shared orthographic scale. Captures include the concurrent body pass; changes from the earlier pass are not motion-only comparisons.

| 画像 / Image | 内容 / Content |
|---|---|
| `athlete2-motion-idle.png` | 4体格の立位 / Four standing builds. |
| `athlete2-motion-sprint.png` | 側面8位相 / Eight side phases. |
| `athlete2-motion-blocks.png` | 位置につく・セット・蹴り出す / Marks, set, drive. |
| `athlete2-motion-hurdle.png` | 先行脚と後ろ脚 / Lead and trail legs. |
| `athlete2-motion-jump.png` | 走幅跳と走高跳 / Long and high jump. |
| `athlete2-motion-boxing.png` | ガード・打撃・戻り / Guard, strikes, return. |
| `athlete2-motion-builds-run.png` | 5体格を実際の相対身長で比較 / Five builds at true relative heights. |
| `athlete2-motion-court.png`, `athlete2-motion-expression.png` | 球技と感情表現 / Court moves and gestures. |
| `athlete2-motion-back-overview.png` | 側面・背面の追加確認 / Additional side/back checks. |

## 検証 / Verification

```sh
THREE_MODULE="$PWD/.preview/characters-three.mjs" node --test assets/vs-kit/characters/tests/motion.test.mjs
THREE_MODULE="$PWD/.preview/characters-three.mjs" node --test assets/vs-kit/characters/tests/geometry.test.mjs
node scripts/check-syntax.mjs
node scripts/check-links.mjs
git diff --check -- assets/vs-kit/characters/motion.js assets/vs-kit/characters/_controller.js assets/vs-kit/characters/tests/motion.test.mjs assets/vs-kit/characters/MOTION.md
```

`THREE_MODULE` は作業ツリーに既存のr160検証用コピーを指定します。実行時の依存物は追加していません。指定がないと実骨格テストは理由を表示してスキップし、純粋な姿勢テストを実行します。
THREE_MODULE points to the existing local r160 QA copy, not a new runtime dependency. Without it, real-bone integration checks explicitly skip while pure sampler tests run.

- 全8体格×男女、全動作、1.50 / 2.08 m、速度の境界を実骨格で確認します。/ All builds/presentations, clips, height extremes and speed limits.
- 401位相の有限値、ループ端点と傾き、単発境界、補間の無跳躍、頭の向き、腕の正中線越えを検査します。/ Finite samples, continuous boundaries, fade continuity, stable gaze and arm tracks.
- 平地で支持足の位置・速度、パンチのつま先支点、両側IK、センサー優先、イベント、停止、解除を検査します。/ Contact, toe pivots, IK, sensor precedence, events, pause and teardown.
- 更新中のVector3 / Quaternion / Euler新規生成を計数します。ブラウザ全体のGC測定ではありません。/ Hot-path constructor instrumentation, not a browser-wide heap proof.

根拠は依頼仕様、現在の `skeleton.js` / `athlete.js`、既存ゲームの `GAME-SUPER-HURDLE/runner.js`・`GAME-SUPER-JUMP/poses.js`・`GAME-SUPER-PINGPONG/characters.js`、SDK購読例の上記ファイルです。参照ゲームのコードは複製していません。three.jsの座標・回転APIは公式ドキュメントを参照し、実行はr160で検証しています。
Sources are the brief, current constructed rig/body, family-game source, and repository SDK subscription examples. No game implementation was copied. Transform APIs were checked against official three.js documentation; the quantitative runtime uses r160.

TODO(owner): 実機で装着軸・中立姿勢・歩数から速度への対応を確認してください。実競技の技術指導、実GPUの60 fps、Safari / Firefox / Bluefy、坂道・衝突はこの検証に含みません。FW欄は記入していません。
TODO(owner): Validate mounting calibration and application-specific cadence/speed mapping on physical devices. Coaching validation, hardware-GPU throughput, other browser engines, terrain and collision remain outside these checks. No firmware table has been filled.

### 寸法と接地の測定値 / Measured geometry and contact

身長Hと頭の高さ・腰幅は生成された `athlete-surface` の頂点から、肩幅・脚長は実際のBone位置から読みました。髪と小物は身長に含めません。下表はmale、JSONにはfemaleも含みます。モデル担当が作成した身体を読み取った値です。
Height H, head height and waist width come from the generated body vertices; shoulder and limb dimensions come from actual bone offsets. Hair/accessories are excluded. Male rows below; both presentations are saved in `.preview/athlete2-motion-measurements.json`. These measure the concurrent body implementation.

| Build | H (m) | Head / H | Shoulders / H | Waist / H | Hip height / H | Thigh / H | Shin / H |
|---|---:|---:|---:|---:|---:|---:|---:|
| sprinter | 1.8000 | 0.1270 | 0.2580 | 0.1560 | 0.5300 | 0.2455 | 0.2445 |
| distance | 1.7600 | 0.1270 | 0.2350 | 0.1400 | 0.5350 | 0.2401 | 0.2549 |
| jumper | 1.9400 | 0.1270 | 0.2460 | 0.1460 | 0.5400 | 0.2450 | 0.2550 |
| thrower | 1.9600 | 0.1270 | 0.2850 | 0.1840 | 0.5200 | 0.2424 | 0.2376 |
| swimmer | 1.9100 | 0.1270 | 0.2780 | 0.1510 | 0.5150 | 0.2351 | 0.2399 |
| gymnast | 1.6400 | 0.1333 | 0.2630 | 0.1580 | 0.5050 | 0.2372 | 0.2279 |
| fighter | 1.8000 | 0.1270 | 0.2530 | 0.1490 | 0.5300 | 0.2450 | 0.2450 |
| court | 2.0300 | 0.1270 | 0.2510 | 0.1500 | 0.5400 | 0.2450 | 0.2550 |

頭は約7.87頭身（gymnastは7.50）、脚と肩の比率は体格ごとに異なります。上記全16体に両手・両足のCORE、グローブ、ラケットを付けた計数は、各4498三角形・5描画でした。全組合せの予算・dispose検査は `geometry.test.mjs` を参照してください。
The measured head ratios are 7.87 heads (gymnast: 7.50). Accessory sample: both hand/foot CORE pods, gloves and racket; all 16 variants stayed within 4498 triangles / 5 draws. The geometry suite covers the full combinations and disposal.

`run`、既定歩数、autoMove=true、dt=1/600秒、2.5秒間、一定速度、平地で両足を測定しました。接地の切替境界は除外しています。
Both stance feet were sampled at dt=1/600 s over 2.5 seconds per case, using run/default cadence/autoMove, constant speed and flat ground; contact boundaries excluded.

| Build | World speed (m/s) | Cadence (steps/min) | Stride (m) | Mean stance foot speed (m/s) | Max (m/s) |
|---|---:|---:|---:|---:|---:|
| sprinter | 1.0 | 180.00 | 0.6667 | 1.426e-13 | 4.330e-13 |
| sprinter | 2.0 | 180.00 | 1.3333 | 1.905e-13 | 7.305e-13 |
| sprinter | 3.0 | 180.00 | 2.0000 | 1.591e-13 | 7.081e-13 |
| thrower | 1.0 | 153.37 | 0.7824 | 1.506e-13 | 5.087e-13 |
| thrower | 2.0 | 153.37 | 1.5648 | 2.131e-13 | 8.273e-13 |
| thrower | 3.0 | 153.37 | 2.3473 | 2.399e-13 | 1.138e-12 |
| court | 1.0 | 157.73 | 0.7608 | 1.503e-13 | 5.087e-13 |
| court | 2.0 | 157.73 | 1.5216 | 2.013e-13 | 7.082e-13 |
| court | 3.0 | 157.73 | 2.2824 | 2.435e-13 | 7.081e-13 |

値は浮動小数点計算の範囲のずれです。実機センサーの精度・実世界の足の滑りを表す値ではありません。全7歩容・速度・倍率・親の向きを含む別検査の最大接地ずれは7.646e-14 mでした。
These are floating-point numerical residuals, not measured sensor accuracy or real-world slip. The separate seven-gait/scale/yawed-parent test measured maximum stance drift of 7.646e-14 m.

最終検査はモーション28件・身体14件が通過しました。構文検査とリンク検査も通過しました。r160のデスクトップ全比較画像、r150のスプリントとスタートをレンダーブリッジで確認し、最終実行ログに例外・失敗リクエストはありません。r150の確認は全38動作を数値測定したものではありません。
Final checks: 28 motion tests and 14 body tests passed; syntax and repository links passed. Desktop review covers all requested r160 sheets, plus r150 sprint and blocks. Final render logs have no exceptions or failed requests. r150 visual smoke tests do not imply a full 38-clip numerical suite on that release.
