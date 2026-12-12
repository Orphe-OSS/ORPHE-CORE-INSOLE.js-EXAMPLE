# スポーツの小物 / Sports props

50点を個別に読み込み、three.js r150以降を渡して生成できます。確認用の描画はr160です。すべてメートル単位、Y上向き、地面はy=0です。 / Fifty procedural props; pass the caller's THREE (r150+ contract, rendered with r160). Metres, Y up, ground at y=0.

```js
import hurdle from './hurdle.js';
const asset = hurdle.create(THREE, { height: 0.84, color: '#22bfd4', seed: 1 });
scene.add(asset.object);
asset.setState('knocked', true);
// Render loop; do not update while paused or when reduced motion is requested.
asset.update(1 / 60, elapsedSeconds);
// Teardown releases its geometries, materials, live canvases and textures.
asset.dispose();
```

各ファイルの `descriptor.options` が既定値・範囲・日英のラベルを持ちます。`index.js` は50点すべてを公開します。外部画像・音・モデルは読み込みません。 / Options and bilingual labels are defined by each descriptor. The index exports all fifty. No external art or audio is loaded.

下表の寸法は既定形状のおおよその幅×高さ×奥行きです。接地影・光のにじみは除きます。競技規格の認証値ではありません。 / Sizes are approximate default model dimensions (W × H × D), excluding shadow/glow planes; they are not certified equipment specifications.

| ID | 用途 / Use | 状態 / States | 寸法 m / Size m |
|---|---|---|---|
| `prop-hurdle` | 調整目盛りと重い脚を持つハードル / Adjustable hurdle | `knocked: boolean` | 1.2 × 0.84 × 0.72 |
| `prop-starting-blocks` | 傾斜ペダル・滑り止め・中央レール / Starting pedals | — | 0.57 × 0.26 × 0.95 |
| `prop-relay-baton` | 金属の中空端を持つバトン / Hollow-ended baton | — | 0.038 × 0.04 × 0.29 |
| `prop-finish-tape` | 切れると左右に垂れる布 / Breakable ribbon | `broken: boolean` | 5.34 × 1.3 × 0.38 |
| `prop-lane-cones` | 反射帯とゴム底 / Reflective training cones | — | 2.23 × 0.37 × 0.28 |
| `prop-distance-board` | 距離を示す自立板 / Distance sign | — | 0.74 × 0.62 × 0.45 |
| `prop-takeoff-board` | 木の踏切板・色付き端 / Take-off board | — | 1.28 × 0.04 × 0.33 |
| `prop-high-jump` | 高さ目盛り・落ちるバー・分割マット / High jump | `knocked: boolean` | 4.85 × 2.43 × 3.33 |
| `prop-podium` | 滑り止め付き表彰台 / Numbered podium | — | 3.11 × 0.86 × 1.01 |
| `prop-medal` | 布リボン・金属メダル / Ribbon medal | — | 0.11 × 0.22 × 0.01 |
| `prop-trophy` | 空洞のカップ・持ち手・銘板 / Cup trophy | — | 0.49 × 0.5 × 0.3 |
| `prop-soccer-ball` | 12五角形・20六角形 / Panelled football | — | diameter 0.22 |
| `prop-basketball` | 溝と粒状ゴム / Pebbled basketball | — | diameter 0.24 |
| `prop-volleyball` | 18パネルの面割り / Eighteen-panel volleyball | — | diameter 0.21 |
| `prop-tennis-ball` | 曲線の縫い目・フェルト表現 / Felt tennis ball | — | diameter 0.067 |
| `prop-table-tennis-ball` | 薄い継ぎ目と光沢 / Table-tennis ball | — | diameter 0.04 |
| `prop-soccer-goal` | 側面・屋根・背面の網 / Netted goal | — | 5.13 × 2.27 × 1.62 |
| `prop-basketball-hoop` | 透明板・枠線・編み網 / Backboard, rim and net | — | 1.83 × 4.1 × 2.05 |
| `prop-volleyball-net` | 帯・アンテナ・中央のたるみ / Volleyball net | — | 9.34 × 3.13 × 0.38 |
| `prop-tennis-net` | 中央ストラップとたるみ / Tennis net | — | 10.34 × 1.13 × 0.38 |
| `prop-table-tennis-table` | 卓上線・網・車輪と脚 / Table-tennis table | — | 1.83 × 0.92 × 2.74 |
| `prop-racket` | 楕円フレーム・ガット・巻きグリップ / Strung racket | — | 0.31 × 0.63 × 0.04 |
| `prop-paddle` | 木の縁・両面ラバー / Rubber and wood paddle | — | 0.17 × 0.3 × 0.03 |
| `prop-punching-bag` | 鎖で吊った布袋 / Chained heavy bag | `hit: {power, dir:{x,z}}` | 1.2 × 2.72 × 1.2 |
| `prop-speed-ball` | 木製台と縫い目のある球 / Speed ball | `hit: {power}` | 0.8 × 2.26 × 1.04 |
| `prop-punch-pads` | 狙い輪と背面ベルト / Focus pads | — | 0.62 × 0.32 × 0.15 |
| `prop-dumbbells` | 六角のゴム重り・金属グリップ / Hex dumbbells | — | 0.44 × 0.21 × 0.66 |
| `prop-jump-rope` | 曲線の立体ロープと回転端 / Curved jump rope | — | 1.05 × 0.06 × 1.91 |
| `prop-yoga-mat` | 布目と位置合わせ線 / Alignment mat | — | 0.65 × 0.025 × 1.8 |
| `prop-agility-ladder` | ベルト・留め具・足運びバー / Footwork ladder | — | 0.55 × 0.025 × 4.12 |
| `prop-balance-board` | 木の縁とゴムの接地面 / Balance board | — | 0.5 × 0.155 × 0.5 |
| `prop-scoreboard` | ライブ文字・LED画素・裏面放熱部 / Scoreboard | `text`, `timer`, `running` | 3.18 × 2.73 × 0.95 |
| `prop-led-screen` | 脚付き大型LED画面 / Event screen | `text`, `timer`, `running` | 6.18 × 4.67 × 0.95 |
| `prop-timing-gate` | レンズと可視ビーム / Timing gate | — | 2.34 × 1.15 × 0.38 |
| `prop-countdown-lights` | ひさし・3灯・数字とGO / Start lights | `count: 3 / 2 / 1 / 0` | 1.55 × 2.22 × 0.38 |
| `prop-flag` | 布の頂点が波打つ旗 / Waving flag | automatic `update` | 1.0 × 2.11 × 0.38 |
| `prop-banner` | 支柱間で波打つ布 / Waving banner | automatic `update` | 3.34 × 1.4 × 0.38 |
| `prop-barrier-fence` | 金属管・加重脚・注意帯 / Crowd barrier | — | 2.18 × 1.15 × 0.68 |
| `prop-camera-crane` | 格子アーム・重り・レンズ / Camera crane | `pan: radians` | 1.0 × 3.5 × 4.7 |
| `prop-camera-drone` | 回転する4枚羽根・着陸脚 / Camera drone | automatic `update` | 0.8 × 0.34 × 0.56 |
| `prop-speaker-stack` | 二段の箱・コーン・ハンドル / Speaker stack | — | 0.6 × 1.54 × 0.56 |
| `prop-confetti-cannon` | 開口部と支持金具 / Confetti launcher | emitter anchor only | 0.5 × 0.6 × 0.5 |
| `prop-checkpoint-ring` | 発光・留め具・取得時の縮小 / Checkpoint | `active`, `collected` | 2.6 × 2.6 × 0.2 |
| `prop-target-panels` | 打撃時に個別発光 / Three targets | `hit: 0..2 / {index}` | 1.4 × 1.95 × 0.38 |
| `prop-footprint-markers` | 左右別の発光 / Foot placement | `active: boolean / 'left' / 'right' / [L,R]` | 0.42 × 0.025 × 0.31 |
| `prop-water-bottle` | 肩・ねじ蓋・ラベル帯 / Sports bottle | — | 0.072 × 0.22 × 0.072 |
| `prop-bench` | 木の板と金属脚 / Slatted bench | — | 1.65 × 0.92 × 0.48 |
| `prop-core` | 丸い本体・三角印・LED・ひも固定具 / CORE model | `ledColor` option | body 0.029 × 0.014 × 0.045 |
| `prop-shoe-core` | 左右の靴・靴ひも・装着したCORE / Shoe with CORE | `side`, `ledColor` options | 0.11 × 0.15 × 0.3 |
| `prop-insole` | 6領域を個別に発光 / Pressure teaching model | `pressure: [six values]`, `side` option | 0.105 × 0.009 × 0.285 |

## 状態の値 / State values

- `hit.power` と圧力の6値は0..1に収めます。重い袋の `dir` は `{x,z}` で、ばねと減衰による表示用の揺れです。物理エンジンや衝突判定は含みません。 / Hit power and pressure are normalised to 0..1; the bag uses damped visual motion, not collision physics.
- ハードル・高跳び・テープは `false` で戻せます。`update(dt,t)` を呼んで倒れ方や垂れ方を表示します。 / Reset with false; advance the visual transition with update.
- 表示機器の `text` は文字列（最大64字）、`timer` は開始秒数、`running` は真偽値です。文字更新はタイマーを止め、タイマー設定は再開します。 / Text stops the timer; setting seconds starts it. Canvas uploads happen on text changes or whole-second ticks.
- 足の目印は `active: true` で両足、`'left'` / `'right'` で片足、`[true,false]` で左右を個別に指定できます。 / Footprints accept both, one side, or a boolean pair.
- カメラドローンの回転・旗・リングの光は `update` を止めると静止します。システムの動きを減らす設定は呼び出すページで扱います。 / The host page owns reduced-motion and pause behaviour.

## アンカー / Anchors

全素材が `origin` を公開します。用途に応じて `bar`、`footL/R`、`first/second/third`、`mouth`、`hoop`、`hit`、`screen`、`beam`、`emitter`、`centre`、`target0..2`、`left/right`、`mount`、`led`、`zone0..5` もあります。`screen` はObject3D、他はVector3です。既存の名前は保持しています。 / Original anchor names are preserved; screen is an Object3D and placement points are Vector3 values.

## ハードウェア模型の範囲 / Hardware-model limits

CORE本体の45 × 29 × 14 mmは、指定SDK参照リポジトリの `index.html`（`coreSpecSizeTitle`）によります。固定具は別の形状で、全体の高さは本体より大きくなります。`orphe-core-3-front.jpg` と `shoelace-mount-on-shoe.webp` を輪郭の参考に、コードで模型を作りました。写真は埋め込んでいません。寸法検査用のCADではありません。`ledColor` は画面上の色で、実機のLED動作の説明ではありません。

The pod dimensions come from the reference SDK landing page. Its cradle adds depth. The model is authored from geometric primitives, informed by the supplied front and mount photos; it is not manufacturing CAD or a statement about physical LED behaviour.

インソールの外形は指定された `manual/pressure-placement*.jpg` を参考にしていますが、初期6領域は説明用の模式配置を保っています。実機のチャンネル配置を示すものではありません。ゲーム側でSDKの配置を確認し、必要なら `zonePositions: [[x,z], …]` をメートルで渡してください。`side` はx座標の符号を反転します。生の圧力値の正規化もゲーム側の責任です。 / The outline is photo-informed; default zones remain schematic. Supply six metre-based positions and normalise real readings in the application. Side mirrors x.

## 実装と確認 / Implementation and checking

- `_shared.js`: 布・ゴム・木・金属、曲線、丸い縁、網、文字、光、接地影。生成資源は既存builderに登録し、まとめて破棄します。 / Shared procedural craft helpers and complete resource ownership.
- `_athletics.js`, `_balls.js`, `_fitness.js`, `_stage.js`, `_hardware.js`: 各分野の造形と状態。 `_build.js` が既存descriptorを振り分けます。 / Private family builders keep public IDs and options stable.
- `tests/browser-audit.js`: 実three.jsで既定値・範囲の端・再生成の一致・計数・資源破棄を確認します。 `audit(THREE)` の各行の `issues` が空であることを確認してください。 / Real-THREE geometry, determinism, extremes and disposal audit; expect empty issues.

写真・モデル・フォント・新しい実行依存は追加していません。音・センサー接続・競技判定は呼び出すゲームが担当します。紙吹雪キャノンは発生位置のみを返します。 / No downloaded assets or runtime dependencies. Audio, sensors and game rules belong to the caller; the confetti cannon only exposes an emitter.
