# スポーツモーション / Sports motion

37種類の動作を、足の接地、腰と肩の連動、予備動作から戻りまでの時間差で表現します。描画用の動きです。計測された人の動作や競技判定を再現するものではありません。
37 authored presentation clips, with planted support, counter-rotation and overlapping action phases. These are stylised game motions, not measured biomechanics or collision/scoring logic.

`motion.js` は姿勢・足軌道・イベントの定義、`_controller.js` は時間・補間・関節上書き・IKを担当します。関節名とローカル軸は既存契約のままです。寸法は `skeleton.js` の位置と、生成時の実際の関節位置から読みます。脚の長さや腰の高さを別の固定値で持ちません。
The sampler and controller read rig dimensions at runtime. No extra three.js import, dependency, timer or render loop is created. Pass the same THREE namespace as the scene. The controller uses the existing local joint axes; unequal upper/lower segment lengths are supported.

## 再生 / Playback

```js
import athleteAsset from './assets/vs-kit/characters/athlete.js';
const player = athleteAsset.create(THREE, { primary: '#22e3ff' });
scene.add(player.object);
player.play('run', { fade: .18 });
function frame(dt) { player.update(dt); } // seconds; call once from your game loop

player.play('jabL', { loop: false, speed: 1.1, fade: .07 });
// On completion, holds the last pose for this update; the next update returns to run.
// The previous loop's phase and playback speed are restored with a .18 s fade.
player.play('knockdown', { loop: false, returnToLoop: false }); // hold until getUp
player.play('getUp', { loop: false });
player.pose('hurdle', .5); // static normalized phase, 0..1 (not a blend weight)
player.play('run');       // leave static posing
```

`play(name, {loop=true, speed=1, fade=.2, restart=false, returnToLoop=true})`。`speed` は0〜4の再生倍率です。単発動作は `loop:false` にします。`status.finished` は完了した更新でtrue、`status.completed` は最後に完了した名前です。次の更新で直前のループへ戻ります。倒れたまま待つ場合は `returnToLoop:false` を指定します。単発動作を別の単発動作で中断しても、元のループを保持します。
Use `loop:false` for one-shots. Completion is observable for one update before the automatic return. `completed` remains available until the next explicit `play`. `returnToLoop:false` retains the final pose. A one-shot interrupted by another one-shot retains the original return loop. The caller chooses when it is appropriate to recover after a knockdown.

`setState('timeScale', value)` は全体の時間倍率（0〜4）です。0で停止します。音や粒子も同じゲーム時間に合わせてください。歩く・走る・足踏み・横移動の切替では周期位置を保ちます。`restart:true` の場合だけ最初から始めます。`pose` の操作ではイベントを発生させません。
Time scale affects playback, cadence, fades and automatic travel; zero pauses all four. Gait changes preserve phase unless restarted. Static posing emits no events. Fades interpolate actual bone quaternions after procedural leg IK, then apply independent sensor layers.

## 歩数・速さ・接地 / Cadence, speed and contact

```js
player.play('run', { fade: .18 });
player.setState('gaitBlend', true);  // blend walk → jog → run → sprint by speed
player.setState('cadence', 180);    // BOTH feet combined, steps/minute
player.setState('speed', 3.3);      // requested world m/s at playback/time scale 1
player.setState('rootMotion', true); // alias of autoMove; default false
// In-place stamping is a separate clip. It has no forward travel, even with speed set.
player.play('stampInPlace');
```

1周期は左右1歩ずつです。`period = 120 / cadence` 秒、`strideLength = effectiveSpeed × period`（再生倍率1の場合）、`stepLength = strideLength / 2` です。`status.strideLength` は同じ足が次に着くまでの距離、`stepLength` は左右の1歩分です。どちらもワールドのメートル単位です。要求速度が脚の届く範囲を超える場合は速度を制限し、`status.effectiveSpeed` に実際の値を出します。
One cycle is two steps. Stride length spans successive contacts of the same foot. Step length is half of that. Status lengths are in world metres, independent of playback/time multipliers; `effectiveSpeed` and `cadence` include those multipliers. Height/parent uniform scale is included. Unreachable speed/cadence combinations are capped by contact stroke, rather than stretching the leg.

| 状態 / State | 既定 / Default | 意味 / Meaning |
|---|---|---|
| `cadence` | `null` | 動作の既定値。0は周期停止、上限300です。/ Clip default; 0 freezes the cycle; max 300. |
| `speed` | `null` | 動作の既定値×身長倍率。指定時はワールドm/s、0〜12です。/ Default scales with character height; explicit value is world m/s, 0–12. |
| `gaitBlend` | `false` | trueなら速度で4つの歩容を連続補間します。/ Blend gait style continuously by speed. |
| `autoMove` / `rootMotion` | `false` | 歩容の移動をobjectへ適用します。前進は+Z、横移動は±Xです。/ Apply gait travel along facing +Z or sideways ±X. |
| `jumpHeight` | `.45` | 腰の追加上昇量、モデルm、.05〜1.4です。/ Visual hip lift in model metres; does not change clip duration. |
| `leadLeg` | `'L'` | ハードルの先行脚をL/Rで選びます。/ Hurdle lead side. |
| `timeScale` | `1` | 時間倍率0〜4、0で停止します。/ Global time multiplier. |

平地・一定速度・一定歩数・一定の一様倍率では、接地中の足首はワールドで固定されます。遊脚はかかと回収→膝の引き上げ→着地へ進み、足首の向きも変わります。パンチ・投球・スイングでは支持足を固定して腰を回します。横移動は足が交差しない広さを確保しています。
At steady settings on level ground with uniform scale, stance ankles remain fixed in world space. Swing feet recover the heel, drive the knee, then approach contact with ankle pitch. Boxing and throwing support feet remain planted during hip rotation. Lateral shuffles use a wider support base to avoid crossed feet.

ゲーム側で位置を動かす場合は `autoMove:false` とし、`status.effectiveSpeed` で移動してください。`update(dt)` 直後にobjectを動かした場合は、その後にワールド行列を更新します。急な速度変更、切替中のフェード、旋回、移動する親、非一様倍率、坂道、段差、衝突では接地固定を保証しません。ゲーム側で地形に合わせる場合は `setFootTarget` を使えます。ジャンプ等の腰の上下は姿勢に含まれ、`rootMotion` が切り替えるのは歩容の水平移動です。
External travel must use the reported effective speed. Update world matrices after moving the root. Abrupt settings changes, cross-fades, turns, moving parents, nonuniform scale, slopes and collisions need a game-level controller. `setFootTarget` can supply explicit terrain targets. Jump lift is part of the visual pose; root-motion toggling controls horizontal gait travel, not physics or a ballistic world trajectory.

## センサーの重ね合わせとIK / Sensor layers and IK

| API | 座標・優先順位 / Space and precedence |
|---|---|
| `setJoint(name, quaternionOrEuler, {weight=1, additive=false})` | 親関節の座標で回転します。解除まで保持します。/ Persistent parent-local rotation; full override by default, optional weighted/additive rotation. |
| `setAdditive(name, quaternionOrEuler, weight=1)` | 通常姿勢の後、センサー上書きの前に加算します。/ Independent local delta after animation, before sensor overrides. |
| `setFootPose('L'|'R', value, config)` | 足首だけの上書きです。/ Ankle-only `setJoint` shortcut. |
| `setHandTarget(side, worldVector3)` | 肩と肘の2本を使って手を目標へ近づけます。/ World-space two-bone arm IK. |
| `setFootTarget(side, worldVector3)` | 股関節と膝で足首を目標へ近づけます。/ World-space two-bone leg IK. |
| `lookAt(worldVector3)` | 頭の向きを制限範囲内で変えます。/ Limited head gaze; explicit head override wins. |

`null` でそれぞれ解除します。IKは指定された腕・脚の上書きより優先します。足首だけの上書きは脚のIKと併用できます。膝は正面、肘は外側・下側へ曲がるように目標面を決めます。届かない目標は実際の骨の長さで制限し、完全に伸ばした状態から0.1 mmの余裕を残します。手首や足首の向きは位置目標と別に指定できます。
Null releases each channel. Explicit IK targets override rotations on that upper/lower chain. Endpoint orientation overrides remain independent. Poles keep knees forward and elbows outward/down; unreachable targets clamp to the measured segment lengths, leaving a 0.1 mm world-space extension reserve. Direct `anchors` edits belong after `update` and are not persisted automatically.

```js
// Locomotion legs plus a sensor-driven arm and a small local torso delta.
player.play('run');
player.setJoint('shoulderR', calibratedShoulderQuaternion);
player.setAdditive('chest', gameLeanQuaternion, .25);
player.setHandTarget('L', targetInWorld); // target wins on left shoulder/elbow
player.setFootPose('R', calibratedAnkleQuaternion);
// Release when the input is no longer available.
player.setHandTarget('L', null);
player.setJoint('shoulderR', null);
player.setAdditive('chest', null);
```

## ORPHE COREから動かす / Driving from ORPHE CORE

この層は接続・歩数推定・校正・パンチ認識を行いません。ゲーム側で確認した値を受け取ります。`quat` の購読形式は、このリポジトリの `quaternion-validation/app.js` を根拠にしています。足の生の回転がそのままキャラクターの足首座標になるとは仮定しません。
This layer consumes interpreted game inputs. It does not add a BLE connection, cadence estimator, calibration or punch recognizer. The existing repository uses `device.on('quat', callback)` in `quaternion-validation/app.js`. Raw sensor quaternions are not assumed to match avatar ankle axes.

```js
// Your app supplies these calibrated conversions; all output objects are reused.
const ankle = new THREE.Quaternion();
const handTarget = new THREE.Vector3();

// Already connected ORPHE CORE, using the app's existing validated data profile.
const detachFoot = leftCore.on('quat', sample => {
  calibratedFootToAnkleLocal(sample, ankle); // app-defined, writes into ankle
  player.setFootPose('L', ankle);
});
const detachHand = handCore.on('quat', sample => {
  // Rotation alone is not measured hand position. This app-defined mapping places
  // a target on a calibrated reach surface; it does NOT integrate IMU position.
  calibratedHandOrientationToWorldTarget(sample, player, handTarget);
  player.setHandTarget('R', handTarget);
});

function onValidatedCadence(combinedStepsPerMinute, gameSpeedMetresPerSecond) {
  player.setState('cadence', combinedStepsPerMinute);
  player.setState('speed', gameSpeedMetresPerSecond);
  player.setState('gaitBlend', true);
  // Select run once when entering locomotion; do not restart it on every sample.
}
function onRecognizedPunch(side) { // game event, not an SDK event name
  player.play(side === 'L' ? 'jabL' : 'jabR', { loop: false, fade: .06 });
}
// Teardown in the calling game:
detachFoot(); detachHand();
player.setFootPose('L', null); player.setHandTarget('R', null);
```

片足の計測値を両足の歩数へ変換する規則や、歩数から速度を推定する式はここでは決めません。足踏みゲームでは `stampInPlace` とゲーム独自の速度を別々に扱えます。上の例には実機で確認済みという主張はありません。対応FW・確認済みFWは記入していません。
Converting unilateral cadence to combined cadence, or estimating speed from cadence, requires a validated app-specific rule. In stamping games, the in-place clip and game travel speed can be independent. No firmware compatibility or hardware validation is claimed here.

## イベント / Events

```js
const offLeft = player.on('footstrikeL', event => footstepSound('L'));
const offContact = player.on('contact', event => {
  // Reused record: read immediately; copy only if your app needs to retain it.
  hitEffect(event.animation);
});
const offAny = player.on('*', event => showDebugEvent(event.name, event.phase));
// event: {name, animation, phase, cycle}; phase is normalized, cycle is the
// traversed cycle index within the current update, not a lifetime counter.
offLeft(); offContact(); offAny();
```

イベントは位相の通過で1回発生します。`play` 直後の接地は最初の正の時間更新で発生します。`pose`・停止中・`update(0)` では発生しません。`finished` は全ての単発動作で発生します。長時間停止したタブの追いつき処理は末尾最大9周期分に制限します。イベントオブジェクトは再利用し、毎フレームの新規配列・ベクトル作成を避けています。リスナーは登録順で呼び、解除・disposeで停止します。
Events fire on forward phase crossings, including a zero-phase strike on the first positive update. No emission on static posing, paused time or zero dt. Every one-shot emits `finished`. Suspended-tab catch-up retains at most the final nine cycle intervals. Event records and math scratch storage are reused. Callbacks are synchronous; gameplay callbacks own any allocations or errors they introduce.

## 37クリップと確認画像 / Clip reference and contact sheets

位相は0〜1です。画像は作業ツリーの `.shots/` にあります。全クリップに `motion-before-<clip>.png`（初稿）、`motion-after-<clip>.png`（修正版）があり、各画像に側面8姿勢と正面4姿勢を収めています。`motion-back-<clip>.png` は背面4姿勢を追加確認したものです。`motion-compare-<clip>.jpg` は修正前後を上下に並べた比較画像です。別担当によるモデル更新も画像に含まれるため、モーションだけを変えた比較ではありません。画像は検証用でGitには含みません。動作期間は創作上の値であり、人体・競技の計測値ではありません。
Each contact sheet has eight side samples and four front samples; companion back sheets replace the four front views with rear views. Image names below are the final front/side sheets. Timings and defaults are authored presentation choices, not measured physiological or competition facts.

| Clip / 日本語 | Phases / 見直した動き | Events / Parameters | Contact sheet |
|---|---|---|---|
| `idle` 待機 | 呼吸、片側荷重、遅れて動く頭 / breathing and asymmetric weight shift; 3.4 s | loop | `motion-after-idle.png` |
| `ready` 構え | 膝の小さな弾み、前後で異なる腕 / soft knee preload, split arms; 2 s | loop | `motion-after-ready.png` |
| `walk` 歩く | 0–.64接地、残りは低い足回収 / long stance, low clearance | L@0, R@.5; 110 steps/min, 1.15 model m/s | `motion-after-walk.png` |
| `jog` 軽く走る | 0–.45接地、腰の上下と肘の曲げ / bounce, bent elbows | L@0, R@.5; 150, 2.25 | `motion-after-jog.png` |
| `run` 走る | 0–.34接地、膝と反対の腕を強く振る / opposite arm drive, heel recovery | L@0, R@.5; 180, 3.3 | `motion-after-run.png` |
| `sprint` 全力走 | 0–.24接地、高いかかと回収と前傾 / short contact, high recovery, lean | L@0, R@.5; 220, 4.6 | `motion-after-sprint.png` |
| `stampInPlace` 足踏み | 前進せず、交互に膝を上げて踏む / vertical alternating steps | L@0, R@.5; 160, speed always 0 | `motion-after-stampInPlace.png` |
| `crouchStart` スタート | 0–.22位置につく、.22–.46腰を上げる、.64–1蹴り出す / marks → set → drive; 2.5 s | `set`@.46, `drive`@.64 | `motion-after-crouchStart.png` |
| `jump` ジャンプ | 0–.24沈む、.24–.76浮く、.76–1吸収 / anticipation → extension/tuck → absorption; 1.5 s | takeoff .24, apex .50, L/R .76; `jumpHeight` | `motion-after-jump.png` |
| `hurdle` ハードル | 先行脚を伸ばし、後ろ脚を横へ畳む / lead extension, bent lateral trail; 1.1 s | same jump events; `jumpHeight`, `leadLeg` | `motion-after-hurdle.png` |
| `longJump` 走幅跳 | 腕を上げた反り→両脚を前へ→着地 / hang, feet-forward landing; 1.8 s | same jump events; `jumpHeight` | `motion-after-longJump.png` |
| `sidestepL` 左へ | 広い支持幅、左への踏み替え / wide left shuffle | L@0, R@.5; 130, .5 | `motion-after-sidestepL.png` |
| `sidestepR` 右へ | 広い支持幅、右への踏み替え / wide right shuffle | L@0, R@.5; 130, .5 | `motion-after-sidestepR.png` |
| `guard` ガード | 両手を顔付近へ、左右非対称 / asymmetric high guard, breathing; 2.4 s | loop | `motion-after-guard.png` |
| `duck` しゃがんで避ける | 膝を曲げ、頭を横へずらして戻る / knee dip and lateral slip; 1.1 s | none | `motion-after-duck.png` |
| `jabL` 左ジャブ | .00–.18予備、.18–.32速い伸展、.34–1戻る / short load, snap, recoil; .55 s | contact .32 | `motion-after-jabL.png` |
| `jabR` 右ジャブ | 右側の構えへ正確に戻る / right guard preserved; .55 s | contact .32 | `motion-after-jabR.png` |
| `straightL` 左ストレート | ジャブより強い腰・肩の回転 / stronger hip-led extension; .8 s | contact .32 | `motion-after-straightL.png` |
| `straightR` 右ストレート | 支持足を止め、腰から右肩へ / planted support, rear-side drive; .8 s | contact .32 | `motion-after-straightR.png` |
| `hookL` 左フック | 曲げた肘で水平に回す / horizontal bent-arm arc; .85 s | contact .32 | `motion-after-hookL.png` |
| `hookR` 右フック | 反対の手を顔に残して回る / mirrored arc, opposite guard; .85 s | contact .32 | `motion-after-hookR.png` |
| `uppercutL` 左アッパー | 小さく沈み、拳を下から上へ / preload dip, rising fist; .9 s | contact .32 | `motion-after-uppercutL.png` |
| `uppercutR` 右アッパー | 右側の沈みと伸び上がり / right rising arc; .9 s | contact .32 | `motion-after-uppercutR.png` |
| `kickL` 左キック | .05–.24膝を畳む、.26–.42伸ばす、.45–1戻す / chamber, extend, retract; 1.1 s | contact .42 | `motion-after-kickL.png` |
| `kickR` 右キック | 左足で支え、右膝を畳んで蹴る / left support, right chamber; 1.1 s | contact .42 | `motion-after-kickR.png` |
| `throw` 投げる | .00–.28ひねる、腰が先行、.48放し、腕が遅れて収まる / coil, release, follow-through; 1.4 s | contact .48 | `motion-after-throw.png` |
| `swingForehand` フォア | .00–.24引く、.46打つ、.66まで振り抜く / coil, contact, wrap; 1.1 s | contact .46 | `motion-after-swingForehand.png` |
| `swingBackhand` バック | 体の反対側から開く / opposite-side coil and opening; 1.1 s | contact .46 | `motion-after-swingBackhand.png` |
| `serve` サーブ | .02–.28トス、.12–.38ため、.60打ち下ろす / toss, trophy load, overhead contact; 1.8 s | contact .60 | `motion-after-serve.png` |
| `cheer` 応援 | 両腕に位相差をつけ、体重を揺らす / unequal overhead pumps; 1.4 s | loop | `motion-after-cheer.png` |
| `victory` 勝利 | 片腕を高く、もう片腕は力強く曲げる / one high fist, one flexed arm; 2.8 s | loop | `motion-after-victory.png` |
| `defeat` 落胆 | 頭と胸を落とし、片側へ寄る / bowed head and uneven shoulders; 4 s | loop | `motion-after-defeat.png` |
| `tired` 疲労 | 胸の呼吸に遅れて頭が動く / hunch and delayed breathing motion; 2.4 s | loop | `motion-after-tired.png` |
| `bow` お辞儀 | .08–.36倒し、.36–.63保ち、.94までに戻る / bow, hold, rise; 2.6 s | none | `motion-after-bow.png` |
| `wave` 手を振る | 左腕と手首に時間差をつける / arm and wrist lag; 2.1 s | loop | `motion-after-wave.png` |
| `knockdown` 倒れる | ガード→反動→.68接地→小さく収まる / guard, recoil, fall, settle; 1.6 s | contact .68; hold with `returnToLoop:false` | `motion-after-knockdown.png` |
| `getUp` 起きる | .00床、.28座る、.57片膝、.82立ち上がる / floor, sit, half-kneel, stand; 2.2 s | none | `motion-after-getUp.png` |

`L` / `R` in the event column abbreviate `footstrikeL` / `footstrikeR`. Non-loop clips also emit `finished` at 1. Supporting official/robot/mascot clip names remain available; their public lists are unchanged.

## 検証・限界 / Verification and limits

```sh
THREE_MODULE="$PWD/.preview/characters-three.mjs" node --test assets/vs-kit/characters/tests/motion.test.mjs
THREE_MODULE="$PWD/.preview/characters-three.mjs" node --test assets/vs-kit/characters/tests/geometry.test.mjs
node scripts/check-syntax.mjs
node scripts/check-links.mjs
git diff --check -- assets/vs-kit/characters/motion.js assets/vs-kit/characters/_controller.js assets/vs-kit/characters/tests/motion.test.mjs assets/vs-kit/characters/MOTION.md
```

`THREE_MODULE` は既に作業ツリーにあるr160モジュールを指定しています。ファイルは依存物として追加していません。指定しない場合、純粋な姿勢テストは実行し、実骨格を使うテストは理由を表示してスキップします。
The module path points to the existing r160 QA copy, not a new runtime dependency. Without it, pure sampler checks run and real-bone integration checks explicitly skip.

- 401位相×全動作×パラメーター境界で有限値を検証します。ループの端点・接続傾き、周期内の大きな跳び、歩容の速度境界も確認します。/ Finite samples, cyclic endpoints/tangents and gait-blend thresholds.
- 平地・一様倍率・向きを変えた親の下で、全7歩容・3速度・2倍率・各2周期の支持足を測ります。許容0.1 mm。/ Full-cycle stance tests, not just one contact sample.
- 左右の手足IK、到達不能・ゼロ距離目標、曲げ方向、異なる上下脚長、支持足、加算層、単発復帰、イベント解除・一時停止を検証します。/ Reach, clamp, poles, changed proportions, layers, one-shots and events.
- 更新とセンサー入力で新しいVector3 / Quaternion / Eulerを構築しないことを確認します。エンジン全体のGC計測ではありません。/ Hot-path constructor instrumentation, not a browser-wide heap proof.
- レンダーブリッジのr160で側面・正面・背面、会場内、1440×900と390×844を確認します。最終画像一覧・ログは `.preview/motion-*-results.json`、画像は `.shots/motion-*.png` です。/ Software WebGL visual review; no claim of real-GPU frame rate.

根拠は共有契約、実際の `skeleton.js`、既存ゲーム `GAME-SUPER-HURDLE/runner.js` と各会場の画面です。既存ゲームのコードは複製していません。three.jsの公式ドキュメントで回転・座標変換APIを参照し、実行検証はr160で行っています。r150そのもの、Safari/Firefox/Bluefy、実機センサー、実GPUの60 fps、衝突・地形追従は未検証です。
Sources: the brief, current rig offsets, the family games' source and rendered scenes, and official three.js transform documentation. No reference game code was copied. Runtime validation uses r160; r150 itself, other browser engines, physical devices and hardware GPU throughput are unverified.

TODO(owner): 実機と組み合わせるゲームで、装着軸・中立姿勢・歩数/速度対応・パンチ判定を確認してください。確認後のFW・確認者・確認日を、そのゲームのREADMEへ記録してください。ここでは推測して記入しません。
TODO(owner): Validate mounting calibration and application-specific cadence/speed/punch mapping on the intended device/FW, then record the actual hardware validation in the consuming game's README.

最終実行結果: モーション18テストと既存キャラクター10テストが通過しました。平地での最大接地ずれは6.762e-14 mでした（数値上の結果であり、実センサー精度ではありません）。ブリッジのbefore / after / back / context記録は成功し、ログに例外・失敗リクエストはありません。参照ゲームの初回起動だけfavicon.icoの404があり、ゲームコードは変更していません。

リポジトリ全体のリンク検査には別担当のプレビュー・starterページの指摘が残る場合があります。担当ファイルの変更で解消するものではないため、最終報告で検査時点の結果を区別します。
