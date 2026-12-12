# スポーツの小物 / Sports props

50種類の小物を個別に読み込めます。すべてメートル単位の手続き生成です。 / Fifty individually importable, procedural props in metres.

```js
import hurdle from './hurdle.js';
const asset = hurdle.create(THREE, { height: 0.84, color: '#22bfd4' });
scene.add(asset.object);
asset.setState('knocked', true);
asset.update(1 / 60, elapsedSeconds);
// Later: asset.dispose();
```

| ファイル / Files | 内容 / Content |
|---|---|
| `hurdle.js`, `starting-blocks.js`, `relay-baton.js`, `finish-tape.js`, `lane-cones.js` | 走る競技 / Track events |
| `distance-board.js`, `takeoff-board.js`, `high-jump.js`, `podium.js`, `medal.js`, `trophy.js` | 跳躍と表彰 / Jumps and awards |
| `soccer-ball.js`, `basketball.js`, `volleyball.js`, `tennis-ball.js`, `table-tennis-ball.js` | ボール / Balls |
| `soccer-goal.js`, `basketball-hoop.js`, `volleyball-net.js`, `tennis-net.js`, `table-tennis-table.js`, `racket.js`, `paddle.js` | 球技の用具 / Court equipment |
| `punching-bag.js`, `speed-ball.js`, `punch-pads.js`, `dumbbells.js`, `jump-rope.js`, `yoga-mat.js`, `agility-ladder.js`, `balance-board.js` | 打撃と運動 / Combat and fitness |
| `scoreboard.js`, `led-screen.js`, `timing-gate.js`, `countdown-lights.js`, `flag.js`, `banner.js`, `barrier-fence.js` | 表示と境界 / Displays and boundaries |
| `camera-crane.js`, `camera-drone.js`, `speaker-stack.js`, `confetti-cannon.js`, `checkpoint-ring.js`, `target-panels.js`, `footprint-markers.js`, `water-bottle.js`, `bench.js` | 演出と目標 / Stage dressing and targets |
| `core.js`, `shoe-core.js`, `insole.js` | 説明用の模型 / Illustrative teaching models |

## 動かし方 / Live states

| ID末尾 / ID suffix | `setState(name, value)` | 動作 / Behaviour |
|---|---|---|
| `hurdle` | `'knocked', boolean` | 倒す・戻す / Fall or reset |
| `finish-tape` | `'broken', boolean` | 消す・戻す / Hide or restore ribbon |
| `high-jump` | `'knocked', boolean` | バーを落とす・戻す / Drop or restore bar |
| `punching-bag` | `'hit', { dir: {x,z}, power: 0..1 }` | 揺らす / Directional swing |
| `speed-ball` | `'hit', { power: 0..1 }` | 揺らす / Oscillate |
| `scoreboard`, `led-screen` | `'text', string` | テキストを更新しタイマーを止める / Update text and stop timer |
| `scoreboard`, `led-screen` | `'timer', seconds`, `'running', boolean` | 経過時間を設定・開始／停止 / Set elapsed time and run/pause |
| `countdown-lights` | `'count', 3 / 2 / 1 / 0` | 0でGO / Zero displays GO |
| `camera-crane` | `'pan', radians` | 向きを変える / Pan |
| `checkpoint-ring` | `'active', boolean`, `'collected', boolean` | 表示／縮小 / Visibility and collection shrink |
| `target-panels` | `'hit', 0 / 1 / 2` または / or `{ index }` | 対象の的だけ発光 / Flash one target |
| `insole` | `'pressure', [six values 0..1]` | 独立した6領域が発光 / Six independent normalised intensities |

`anchors` には全素材の `origin`、必要な素材の `bar`、`footL/R`、`first/second/third`、`hoop`、`screen`、`emitter`、`centre`、`target0..2`、`left/right`、`mount`、`led`、`zone0..5` が入ります。 / Every prop has an origin; relevant props additionally expose named interaction points. Screen is an Object3D; other anchors are Vector3 values.

`core.js` は参照LPにある45 × 29 × 14 mmを使いますが、工業図面ではありません。`ledColor` は表示色を選ぶだけで、実機のLED制御を表しません。 / The CORE teaching model uses the reference landing page's dimensions, not manufacturing CAD. LED colour is visual only.

`insole.js` の初期配置は模式図です。実機チャンネルの位置はハードウェア版で異なります（ルートREADME「圧力センサーの配置」）。必要な場合はSDKから取得した配置をゲーム側でメートルに変換し、`zonePositions: [[x,z], …]` の6点として渡してください。生の圧力値もゲーム側で0..1に変換します。 / Default zones are schematic. Hardware revisions differ; use the SDK layout described in the repository README, map it to metres, and supply six `zonePositions`. Normalise pressure values in the application.

破壊アニメーション、物理、音、衝突、センサー接続は含みません。紙吹雪キャノンは発生位置だけを公開します。粒子は `env-particles` を組み合わせてください。 / Props do not implement physics, audio, collision or sensor connections. The cannon supplies an emitter; combine it with `env-particles`.
