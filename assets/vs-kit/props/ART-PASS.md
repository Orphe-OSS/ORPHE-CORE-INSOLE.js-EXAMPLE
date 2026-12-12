# PROPS + OTHER VENUES — art-pass handoff

担当は小道具50点と `boxing-hall.js`、`training-room.js`、`street-course.js` です。この記録と実装は作業ツリーに残しており、commit / push は行っていません。ほかの担当の変更も同じ作業ツリーにあります。

## 変更ファイル

| ファイル | 変更内容 |
|---|---|
| `_build.js` | 50点の公開descriptorを、分野ごとのprivate builderへ振り分けます。 |
| `_shared.js` | 布・ゴム・木・金属の生成テクスチャ、丸い縁、曲線、網、ライブ文字、光、接地影、靴の断面形状、静止部分のメッシュ統合を追加しました。既存 `venues/_shared.js` の資源管理を使います。 |
| `_athletics.js` | 陸上11点。調整部・重い脚・布・金属・表彰品の造形と、倒れる／切れる状態を実装しました。 |
| `_balls.js` | 球技12点。ボールの面割りと質感、見える網、支持構造、グリップを作りました。 |
| `_fitness.js` | 格闘・運動8点。鎖、減衰する揺れ、布袋、握り、曲線の縄、板の材質を作りました。 |
| `_stage.js` | 演出16点。LED画面、信号、布の波、回転翼、光る標的、左右別の足印、機材の支持部を作りました。 |
| `_hardware.js` | CORE、左右の靴、6領域のインソールを作り直しました。写真は輪郭の参考のみです。 |
| `core.js`, `medal.js`, `punching-bag.js`, `trophy.js` | 造形内の文字を変更できる `text` optionを追加しました。 |
| `shoe-core.js` | `side` と `text` optionを追加しました。 |
| `finish-tape.js`, `soccer-ball.js` | 実装に合わせて説明文を更新しました。 |
| `README.md` | 50点の用途・状態・大きさ一覧、アンカー、状態の値、実機を表す範囲、検証方法を記載しました。 |
| `tests/browser-audit.js` | 実three.jsで計数、再生成、状態変化、資源破棄を確認する監査を追加しました。 |
| `../venues/boxing-hall.js` | キャンバス、4段のたるむロープ、コーナーパッド、段差、リングサイド机とベル、入場路、集中照明を追加しました。青コーナーがplayer cameraです。 |
| `../venues/training-room.js` | 床の数字と0.5 m格子、壁の高さ目盛り、疑似鏡、窓と昼光、立ち位置、説明パネル用アンカーを追加しました。 |
| `../venues/street-course.js` | 路面・縁石、立体的な樹木、街灯、建物の窓、ベンチ、距離板、アーチ、遠景を更新しました。街／公園／海辺と昼／夕方／夜を区別しました。 |
| `ART-PASS.md` | この引き継ぎ記録です。 |

`props/index.js` は既に50点すべてを公開しているため変更していません。既存のID・option key・anchor名を保持しています。追加した会場optionは `logoText` / `markerText`、追加アンカーは `panelLeft` / `panelRight` / `standHere` です。

## 小道具ごとの見直し

比較画像は作業ツリーの `.shots/props-compare-1.jpg` ～ `props-compare-5.jpg` です。各画像は10点を含み、同じ小道具のbeforeとafterを上下に配置しています。小さい枠には1.7 mのathleteを並べています。画像の寸法表示は影・光の面を含む境界箱なので、模型本体の寸法はREADMEを参照してください。

| 組 | ID (`prop-` を省略) | beforeで弱かった点 → after |
|---|---|---|
| 1 | hurdle | 単純な棒と脚 → 加重脚、調整穴、帯付き板、根元を軸にした転倒 |
| 1 | starting-blocks | 厚い四角のペダル → 薄いフレーム、滑り止め、軸、穴のあるレール |
| 1 | relay-baton | 塗った円柱 → 中空に見える端、金属の縁、細いアクセント |
| 1 | finish-tape | 切ると消える → 左右の布が分かれて垂れ、床にめり込まない |
| 1 | lane-cones | 平板な円錐 → ゴム底、反射帯、上部の丸み |
| 1 | distance-board | 大きい黒い箱脚 → 金属脚、色付き上端、細い枠 |
| 1 | takeoff-board | 単色の薄板 → 木の面、金属トレー、固定点、色付き端 |
| 1 | high-jump | 一枚の箱状マット → 分割パッド、布目、目盛り付き支柱、マット上に落ちるバー |
| 1 | podium | 単色の立方体 → 滑り止め天面、縁、数字、アクセント線 |
| 1 | medal | リボンが逆V字 → メダルへ集まるV字、織り目、吊り輪、刻印風の文字 |
| 2 | trophy | 円筒のカップと輪 → 内側まである杯、曲がった持ち手、茎、台座、銘板 |
| 2 | soccer-ball | 不規則な三角模様 → 12五角形と20六角形の球面模様、継ぎ目、光沢 |
| 2 | basketball | 球の周りの輪 → 表面上の溝、粒状のゴム、光沢 |
| 2 | volleyball | 球と色付き輪 → 18パネルの面割り、細い継ぎ目 |
| 2 | tennis-ball | 単純な輪 → 曲がった白い継ぎ目、フェルトの粒感 |
| 2 | table-tennis-ball | 角の目立つ球 → なめらかな球、薄い赤道の継ぎ目、柔らかい光沢 |
| 2 | soccer-goal | 側面と屋根の線が支柱に合わない → 傾斜した屋根と側面、背面の網、地面の枠 |
| 2 | basketball-hoop | 不透明な板と細い線の網 → 透明板の枠・狙い枠、立体の網、パッド付き支柱 |
| 2 | volleyball-net | 平らな長方形 → 中央のたるみ、上端の帯、アンテナ |
| 2 | tennis-net | 平らな長方形 → 低い中央、中央ベルト、太さのある上端 |
| 3 | table-tennis-table | 脚と天板が単純 → 縁、筋交い、車輪、クランプ、卓上線と網 |
| 3 | racket | 真円のフレーム → 楕円、ガット、分岐部、巻いたグリップ |
| 3 | paddle | 円盤と棒 → 木の厚み、両面ラバー、巻いたグリップ |
| 3 | punching-bag | 棒で吊った円柱 → 鎖のリンク、縫い目、バンド、減衰する揺れ |
| 3 | speed-ball | 球と棒 → 涙形の輪郭、縫い目、吊り輪、木の台 |
| 3 | punch-pads | 前面だけの楕円 → パッドの材質差、背面の帯と留め部 |
| 3 | dumbbells | 単純な重り → 六角ゴム、色付き端、金属グリップの刻み |
| 3 | jump-rope | 距離で消える線 → 太さのある曲線と握り、回転端 |
| 3 | yoga-mat | 暗い横線の板 → 布目、丸い縁、姿勢を合わせる線 |
| 3 | agility-ladder | 板と細い線 → ベルト、留め具、丸いバー |
| 4 | balance-board | 円盤と半球 → 木の縁、ゴム支点、足を置く面 |
| 4 | scoreboard | 箱と文字 → LED画素、支持脚、枠の固定点、裏面の放熱部 |
| 4 | led-screen | 箱と文字 → 大型の画面枠、LED画素、支持部、周囲の淡い光 |
| 4 | timing-gate | 球と棒 → レンズの縁、表示点、二重の光線 |
| 4 | countdown-lights | 平たい信号 → ひさし、レンズ、光のにじみ、3-2-1-GO、初期文字 |
| 4 | flag | 板を丸ごと回転 → 支柱を固定して布の頂点が波打つ |
| 4 | banner | 固定した板 → 両端を固定した布の波 |
| 4 | barrier-fence | 管だけ → 加重脚、帯、注意板、金属の質感 |
| 4 | camera-crane | 細い棒と箱 → 立体トラス、カウンターウェイト、吊り下げカメラとレンズ |
| 4 | camera-drone | 静止した板の羽根 → 回転軸と回る羽根、着陸脚、カメラ |
| 5 | speaker-stack | 箱と円 → 丸い箱縁、奥行きのあるコーン、持ち手、補強部 |
| 5 | confetti-cannon | 傾けた筒 → 支持金具、口の縁、機材ラベルの色面 |
| 5 | checkpoint-ring | 単純な輪 → 留め具、発光線、穴を塞がない環状の光 |
| 5 | target-panels | 箱と的 → 丸いパッド、横桟、個別に点滅する光 |
| 5 | footprint-markers | 足形の面だけ → 靴底の帯、左右別のactive状態と光 |
| 5 | water-bottle | 円柱と球 → 肩と底の輪郭、ねじ蓋の刻み、ラベル帯 |
| 5 | bench | 四角い脚 → 曲がった金属脚、木の板、固定点 |
| 5 | core | 四角い箱 → 丸い外周、三角印、文字、LED、ひも固定具 |
| 5 | shoe-core | 球を重ねた靴 → 非対称の断面、靴底、履き口、舌、靴ひも、装着したCORE |
| 5 | insole | 薄い平面 → 厚みと縁、織り目、6領域の独立した圧力発光 |

## 会場と状態の画像

- `.shots/props-compare-boxing.jpg`、`props-compare-training.jpg`、`props-compare-street.jpg`: before / after、選手のいるplayer camera、390×844の縦画面。
- `.shots/props-{boxing,training,street}-{after,player,mobile}.png`: それぞれの原寸画像。desktopは1440×900、WebGL canvasは最大1280×720です。
- `.shots/props-city-{day,sunset,night}.png`、`props-seaside-{day,sunset,night}.png`、`props-park-{sunset,night}.png`: 3テーマ×3時間帯。公園の昼は `props-street-player.png` / `props-street-after.png` です。
- `.shots/props-core-{close,top}.png`、`props-shoe-{right,left}.png`、`props-insole-pressure.png`: ハードウェアの近景と圧力表示。
- `.shots/props-hurdle-{falling,knocked}.png`、`props-tape-{front,broken-front}.png`、`props-high-jump-knocked.png`、`props-bag-{hit,rest}.png`: 転倒、切断、減衰の確認。
- `.shots/props-countdown-{1,go,custom}.png`、`props-target-hit.png`、`props-footprint-left.png`、`props-flag-wave-{1,2}.png`、`props-drone-spin-{1,2}.png`、`props-ring-glow.png`: ライブ表示と動作の確認。
- `.shots/props-viewer-shoe-desktop.png`、`props-viewer-shoe-mobile.png`、`props-viewer-boxing-mobile.png`: 実際のASSET-KIT viewerでも確認しました。

## 検証

bridgeのheadless Chrome + three.js r160で全50点を見ました。会場は各3方向、屋外は3テーマ×3時間帯を見ています。個別近景と動作中の別時刻も確認しました。最終撮影runの `logs` はすべて空です。参考ゲームの初回runにはfaviconの404だけがありました。

| 検査 | 結果 |
|---|---|
| `tests/browser-audit.js` を実three.jsで実行 | 168設定、issues 0。既定値／数値範囲の両端／boolean off／屋外240 mの9組合せ。 |
| 三角形・描画数 | 実メッシュから数え直した値と `stats` が一致。最大prop 2,664三角形。最大venue 38,412三角形、111描画。 |
| 生成時間 | 同一runで最大21.3 ms。headless環境での観測値です。 |
| テクスチャ | 1024×1024以下。外部画像なし。 |
| 同一設定で再生成 | 頂点・変換・インスタンス行列のfingerprintが一致。 |
| 状態 | 形状が動く、袋が減衰する、切れた布が地面を貫かない、文字・タイマーが再描画される、左右と6圧力領域が独立、頂点にNaNなし。 |
| `dispose()` | シーンで使用中のgeometry/material/textureのdisposeイベントを確認。2回呼んでも失敗なし。 |
| `node assets/vs-kit/core/contract.test.mjs` | 77 modules、0 failures。これは構造用doubleによる別検査です。 |
| `node scripts/check-syntax.mjs` | OK、358 scripts。 |
| 担当パスへの `git diff --check` | 問題なし。 |
| `node scripts/check-links.mjs` | 担当外スターター3ページに12件。後述。 |

会場の既定値: boxing 14,450三角形 / 64描画、training 3,042 / 29、street 15,384 / 55。描画数は素材の可視性判定前の構造計数で、影の追加描画は含みません。

`.shots/props-audit-final.json` に実three.js監査、`props-final-sheets.json` / `props-venues-final.json` に撮影run結果があります。再実行用の非公開scratchは `.preview/props-{audit,art,detail,venues}.html` と `props-art.js` です。

## 実装上の範囲・未確認

- 鏡はグラデーションと窓・ベンチ・床の薄い描画です。選手をリアルタイム反射する鏡ではありません。
- テープ、ハードル、バー、サンドバッグは表示用の動きです。衝突判定や物理シミュレーションはゲームが担当します。
- 紙吹雪キャノンは模型と `emitter` を提供します。粒子の生成は既存env側またはゲーム側が担当します。
- 独自のboxing/training照明は会場内にあります。担当外の `env/` に対応する単独rigを追加する作業は行っていません。
- r150実行、実GPUでの60 fps、Safari / Firefox / Android / Bluefy、実機センサー、GLB出力はこの担当では検証していません。
- 既存ゲーム、viewer、catalog、characters、env、ほかの3会場、`venues/_shared.js` は変更していません。追加依存、フォント、ダウンロード画像、音はありません。

## 事実の出典と TODO(owner)

- COREの45×29×14 mm: 指定されたSDK参照の `index.html` の `coreSpecSizeTitle`。見た目は同参照の `assets/images/orphe-core-3-front.jpg` と `shoelace-mount-on-shoe.webp`。写真は埋め込んでいません。
- インソール外形: 同参照の `assets/images/manual/pressure-placement-insl1-1.jpg`。6領域の初期位置は既存props実装の模式配置を保持しました。
- 状態とoptionの後方互換: このリポジトリの元のprops descriptor / `_build.js`、3会場の元のdescriptorに基づきます。
- スタイルの参考: `GAME-SUPER-HURDLE/{world,runner,fx}.js`、`GAME-SUPER-PINGPONG/{world,characters}.js`、`GAME-SUPER-JUMP/field.js`、`GAME-SUPER-START/stage.js`。HURDLE / PINGPONGをbridgeでも見ました。コードは複製していません。
- **TODO(owner):** 実圧力データに結び付ける場合は、対象INSOLEの6チャンネルの順番・座標・正規化を確認してください。`zonePositions` と `setState('pressure', …)` で渡せます。現状は模式図として使用できます。
- **TODO(owner):** 製品説明の厳密な寸法図として使う場合は、固定具と左右の靴の形状を実物と照合してください。現在の模型は装着説明用で、製造CADではありません。

## 担当外への引き継ぎ

- リンク検査の12件は `ASSET-KIT/starters/{future-step,gym-jump,sprint}/index.html` の `../../icon.svg`、`../../../assets/js/site-analytics.js`、`../../`、`../../README.md` です。検査器が各starterをexample rootとして扱う点を含め、VIEWER担当で確認が必要です。ここでは修正していません。
- ENV担当: boxing/trainingの新しい照明を単独素材としても提供する場合は、この2会場の `light-rig` と同じ設定を使ってください。streetは既存rigを基に夜の強度と開始地点の影・近傍ランプを調整しています。
- スクリーンショットとscratchはgit-ignoredです。引き継ぎ後に保存・共有するなら、必要な比較画像を別途保持してください。
