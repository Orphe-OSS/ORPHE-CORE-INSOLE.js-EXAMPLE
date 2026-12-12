# VIEWER + SHOWCASE art-pass review

変更は `ASSET-KIT/**`、`assets/vs-kit/core/**`、キットREADMEに限定しました。素材モジュールは各担当の更新を読み込み、最後に再走査・再撮影しています。commit / push / PRはしていません。

## Changed files / 変更ファイル

| File | Change |
|---|---|
| `ASSET-KIT/index.html`, `style.css` | 日英の製品ページ、ヒーロー、3つのスターター、写真入りガイド、狭い画面の配置。 |
| `ASSET-KIT/viewer.js` | 会場の照明を尊重する表示、展示台と会場合成、プレイヤー視点、保存済み＋再描画サムネイル、言語を保持するリンク。 |
| `ASSET-KIT/showcase.js` | スタジアム・3人の走者・小道具のヒーロー。サムネイルrendererを共用し、2D canvasへ写します。 |
| `ASSET-KIT/starters/common.js`, `starter.css` | SDK接続・入力・結果の共通処理、キーボード・タップ、非対応ブラウザの説明。 |
| `ASSET-KIT/starters/{sprint,gym-jump,future-step}/{index.html,game.js}` | 60 mレース、合図でジャンプとリプレイ、24拍の左右ステップ。 |
| `ASSET-KIT/thumbnail.jpg`, `catalog-entry.json` | 16:10の実描画画像とギャラリー追加案。ルートcatalogは未変更です。 |
| `ASSET-KIT/media/*.jpg`, `thumbs/*.jpg` | 3会場、スターター、アスリートの並び、全75素材の保存済み画像。 |
| `ASSET-KIT/README.md`, `assets/vs-kit/README.md` | 作成情報、コピーして新exampleにする手順、写真付き全素材一覧、契約と書き出しの説明。FWは未記入です。 |
| `assets/vs-kit/core/stage.js` | 展示台・影・背景・照明、turntable、spawnから1.7 mの視点、カメラとリソースの管理。 |
| `assets/vs-kit/core/export.js` | 現在のホストから解決する生成コード、会場の照明、GLB用の一時的な材質変換、透過PNG。 |
| `assets/vs-kit/core/validate.js`, `contract.test.mjs`, `fake-three.mjs` | rig:noneを除外する関節検証、回帰テスト、更新された素材APIの構造テスト用ダブル。 |
| `assets/vs-kit/core/scan.mjs` | default exportされた通常のヘルパーを素材と誤認しない走査。 |
| `ASSET-KIT/check.mjs`, `capture-review.py`, `*-results.json`, `review-data.json`, `REVIEW.md` | 担当範囲の実パス検査・行数・画像サイズ、再撮影用ツール、検証結果と本レビュー。 |

## Verification / 検証

- `node assets/vs-kit/core/scan.mjs`: 4 parts / 75 assets。public helperは素材一覧に入りません。
- `node assets/vs-kit/core/contract.test.mjs`: 75実素材＋2 fixture、失敗0件。fake THREEは構造のみで、実際の形状やGPU速度の証明ではありません。
- `window.__assetKit.inspectAll()`: 実r160で全素材を生成・更新・破棄し、実geometry・stats・texture予算を確認。75/75読込・検証OK、最終走査で観測した最大生成時間は38.2 msでした。結果は `review-data.json` / `final-framing-results.json`。
- キーボード入力をdispatchして3ゲームを完走。結果イベントは各1回、数値のみ。スプリント60 m、ジャンプと横からの再生、24/24ステップを確認。`starter-test-results.json`。
- 1440×900 / 1024×768 / 390×844、日英、ヒーロー・詳細・一覧・説明・会場内のキャラクター・合成を確認。390 pxで横はみ出しなし。`viewer-test-results.json`。
- Bluetoothを無効化したスターターでも操作可能。WebGL無効時は説明・コード・静止画を表示。reduced motionでは自動再生とturntableを停止。
- GLBをアスリート・scoreboard・future arenaで書き出してGLTFLoaderで再読込。頂点色とcanvas textureを確認。走行姿勢の再読込画像: `.shots/viewer-glb-roundtrip-final.png`。
- 生成した2ページ（アスリート / 接続欄つき未来アリーナ）をURL置換なしでbridgeから実行。画像: `.shots/viewer-generated-{athlete,venue}.png`。
- `node ASSET-KIT/check.mjs`: 担当HTMLの参照実在、各スターターHTML＋game.jsが200行未満、サムネイル200 KB以下を検査。各ページはHTML＋game.jsで77 / 83 / 89行。最終画像は1152×720、128,101 bytesです。
- `node scripts/check-syntax.mjs` / `git diff --check`を実行。ルート `check-links.mjs` は12件の指摘を返します。ネストしたページの正常な `../../` 参照を「リポジトリ外」と判定します。特に指定どおりの `../../../assets/js/site-analytics.js` も誤検出します。担当外のcheckerは変更していません。
- 最終一覧画像で体育館のカメラが壁に入る問題を発見し、狭い表示では位置を後退させず画角を調整するよう修正。全75サムネイルを再生成し、3会場の390 px表示を再撮影しました。`venue-framing-results.json`。画面外の詳細表示は描画を休止します。
- 最後の全ページ確認は横はみ出しなし、カード75枚、WebGL context 2個、console logsは空でした。`final-framing-results.json`。
- 制作中の画像未生成による404は、全画像を保存した後の再確認と区別しています。日本語の最終確認は `japanese-final-results.json`。

## Limits and TODO(owner)

- 実機・FW・装着軸・入力しきい値は未確認です。確認するFW、実機検証担当と日付を決め、検証後に記録してください。互換FWや実機確認結果を推測で埋めていません。
- ライセンス・利用配布条件は未定です。公開先、ルートcatalog、共通site-kitのタグ正規化は統合担当の作業です。
- GLBは姿勢と見た目のスナップショットです。JavaScriptの動作、加算合成の光の見え方、間欠的な粒子の再生はglTFへ完全には移りません。コード出力は元の動作を保持します。
- ChromeのソフトウェアWebGLで検査しました。実GPUでの60fps、Android・iOS・Safari・Firefox・Bluefy実機、全オプション組合せは未確認です。
- 半透明の効果・細いネット・ロープは静止画と実ゲーム内で見え方が変わります。下表に残る視認性の問題を記載しました。
- `scripts/check-links.mjs` の階層判定は担当外です。相対パスを解決してからルート内かどうかを調べる修正が必要です。

## Sources / 根拠

- 見た目: 指定SDK LPの `css/landing.css` と、HURDLE / PINGPONG / JUMP / START のソース・描画。ゲームコードや外部素材は複製していません。
- SDK: `motion-basics/assets/motion-basics-CVcUN9jB.min.js` のoutroコード、`GAME-SUPER-START/index.html` のv0.5.0 URL。加速度の単位Gも同じoutroのコメントにあります。
- 素材: 現在の各descriptor・options・anchors・state実装。人物・FW・製品仕様などの事実は追加していません。

## Asset-by-asset visual review / 全75素材

すべて既定オプション、固定時刻0.3秒を基準に撮影しました。比較画像は `.shots/viewer-contact-<id>.jpg`、種類別一覧は `.shots/viewer-overview-<kind>-<n>.jpg`。特定の静止姿勢のレビューで、全モーション・全オプションの保証ではありません。

| Asset ID | Loads | Validation | Screenshot | Remaining visual limits / 所見 |
|---|---|---|---|---|
| `character-athlete` | OK | OK | `.shots/viewer-after-character-athlete.jpg` | 服と靴の厚みが読み取れます。近距離では肩・肘の接合が見え、写真風の人体ではありません。 |
| `character-crowd-person` | OK | OK | `.shots/viewer-after-character-crowd-person.jpg` | 群衆用の箱型シルエットです。単体の主役には粗いですが、rig:noneとして契約に適合します。 |
| `character-mascot` | OK | OK | `.shots/viewer-after-character-mascot.jpg` | 明るい輪郭と顔が読み取れます。細い腕は遠景では省略されて見えます。 |
| `character-official` | OK | OK | `.shots/viewer-after-character-official.jpg` | 縞のユニフォームと名札が判別できます。小さな札の文字はカードサイズでは読めません。 |
| `character-rival-hologram` | OK | OK | `.shots/viewer-after-character-rival-hologram.jpg` | 半透明の輪郭が読み取れます。明るい床では細線のコントラストが下がります。 |
| `character-robot` | OK | OK | `.shots/viewer-after-character-robot.jpg` | 浮遊した胴体・手足の意図が明確です。人型の接地動作の代用には向きません。 |
| `venue-athletics-stadium` | OK | OK | `.shots/viewer-after-venue-athletics-stadium.jpg` | 観客席・トラック・照明が一体で読み取れます。既定は競技場内の構図で、敷地全体を見るには上面表示が必要です。 |
| `venue-boxing-hall` | OK | OK | `.shots/viewer-after-venue-boxing-hall.jpg` | リングは明るく、客席は暗い舞台です。客席側の機材は遠景で黒く沈みます。 |
| `venue-future-arena` | OK | OK | `.shots/viewer-after-venue-future-arena.jpg` | リング・柱・床の光に奥行きがあります。点光の眩しさを強くする後処理は使っていません。 |
| `venue-gymnasium` | OK | OK | `.shots/viewer-after-venue-gymnasium.jpg` | 木の床・窓・舞台が判別できます。斜め視点では屋根の梁が上側に入ります。 |
| `venue-street-course` | OK | OK | `.shots/viewer-after-venue-street-course.jpg` | 進行方向とコース設備が読み取れます。遠景の地面と空の境界は単純です。 |
| `venue-training-room` | OK | OK | `.shots/viewer-after-venue-training-room.jpg` | 室内の床目盛りと壁面が明確です。開いた壁側から見るため、独立した建物の外観ではありません。 |
| `prop-agility-ladder` | OK | OK | `.shots/viewer-after-prop-agility-ladder.jpg` | 黄色い段が読み取れます。低い平面形状なので、正面の目線からはほぼ線になります。 |
| `prop-balance-board` | OK | OK | `.shots/viewer-after-prop-balance-board.jpg` | 縁と足を置く面が分かれています。既定の静止画では傾きの動きは伝わりません。 |
| `prop-banner` | OK | OK | `.shots/viewer-after-prop-banner.jpg` | 支柱と幕の面が明確です。短い文字向けで、長文はカードサイズでは読めません。 |
| `prop-barrier-fence` | OK | OK | `.shots/viewer-after-prop-barrier-fence.jpg` | 柵と足元が読み取れます。遠景では細い縦棒が省略されます。 |
| `prop-basketball-hoop` | OK | OK | `.shots/viewer-after-prop-basketball-hoop.jpg` | 背板・リング・ネットが判別できます。透明背板は背景色に左右されます。 |
| `prop-basketball` | OK | OK | `.shots/viewer-after-prop-basketball.jpg` | オレンジの皮と黒い溝が明確です。極端な近接ではテクスチャ解像度が見えます。 |
| `prop-bench` | OK | OK | `.shots/viewer-after-prop-bench.jpg` | 木の座面と金属の脚が読み取れます。目立つ破綻は見られません。 |
| `prop-camera-crane` | OK | OK | `.shots/viewer-after-prop-camera-crane.jpg` | 支柱と長い腕の形が判別できます。小さなカメラ部分は遠景で細く見えます。 |
| `prop-camera-drone` | OK | OK | `.shots/viewer-after-prop-camera-drone.jpg` | 4本の腕と着陸脚が明確です。プロペラは小さいので動作中の近景も必要です。 |
| `prop-checkpoint-ring` | OK | OK | `.shots/viewer-after-prop-checkpoint-ring.jpg` | 太い縁と発光部分が読み取れます。正面から離れた角度では輪の開口が狭くなります。 |
| `prop-confetti-cannon` | OK | OK | `.shots/viewer-after-prop-confetti-cannon.jpg` | 筒と台座が判別できます。静止画だけでは発射状態を示せません。 |
| `prop-core` | OK | OK | `.shots/viewer-after-prop-core.jpg` | 丸みのある筐体と発光面が見えます。製品仕様や寸法を示す資料には使えません。 |
| `prop-countdown-lights` | OK | OK | `.shots/viewer-after-prop-countdown-lights.jpg` | 3灯と表示板が明確です。ゲームでcountを更新する必要があります。 |
| `prop-distance-board` | OK | OK | `.shots/viewer-after-prop-distance-board.jpg` | 数字の面と台座が読み取れます。小さいカードでは単位の文字が細くなります。 |
| `prop-dumbbells` | OK | OK | `.shots/viewer-after-prop-dumbbells.jpg` | 重り・グリップの材質が分かれています。暗い地面では輪郭照明が必要です。 |
| `prop-finish-tape` | OK | OK | `.shots/viewer-after-prop-finish-tape.jpg` | テープと2本の支柱が判別できます。遠景ではテープの文字は読めません。 |
| `prop-flag` | OK | OK | `.shots/viewer-after-prop-flag.jpg` | 旗と支柱の形が明確です。小さい旗の文字は近景向けです。 |
| `prop-footprint-markers` | OK | OK | `.shots/viewer-after-prop-footprint-markers.jpg` | 左右の色と足型が明確です。小さな平面素材なのでゲーム側でサイズ調整が必要です。 |
| `prop-high-jump` | OK | OK | `.shots/viewer-after-prop-high-jump.jpg` | マット・バー・支柱が判別できます。全体表示ではバーの細さが目立ちます。 |
| `prop-hurdle` | OK | OK | `.shots/viewer-after-prop-hurdle.jpg` | 厚い横木と重い台座が読み取れます。初期設定で目立つ交差はありません。 |
| `prop-insole` | OK | OK | `.shots/viewer-after-prop-insole.jpg` | 中敷きの輪郭と複数の面が判別できます。実際のセンサー配置を説明する図ではありません。 |
| `prop-jump-rope` | OK | OK | `.shots/viewer-after-prop-jump-rope.jpg` | 持ち手と輪になったロープが見えます。遠景でのロープのコントラストはまだ弱めです。 |
| `prop-lane-cones` | OK | OK | `.shots/viewer-after-prop-lane-cones.jpg` | 円錐の列が明確です。離れると上面の小さなディテールは消えます。 |
| `prop-led-screen` | OK | OK | `.shots/viewer-after-prop-led-screen.jpg` | 表示面とフレームが明確です。文字は正面から見る配置が適しています。 |
| `prop-medal` | OK | OK | `.shots/viewer-after-prop-medal.jpg` | リボンと金属のメダルが分かれています。メダル表面は照明角度で暗くなります。 |
| `prop-paddle` | OK | OK | `.shots/viewer-after-prop-paddle.jpg` | ラバー面・木の縁・持ち手が判別できます。裏面との比較は回転表示で確認できます。 |
| `prop-podium` | OK | OK | `.shots/viewer-after-prop-podium.jpg` | 3段の高さと縁が明確です。小さな順位表示は近景向けです。 |
| `prop-punch-pads` | OK | OK | `.shots/viewer-after-prop-punch-pads.jpg` | 厚みと丸い当て面が明確です。人物の手への装着はゲーム側で合わせます。 |
| `prop-punching-bag` | OK | OK | `.shots/viewer-after-prop-punching-bag.jpg` | 吊り具・袋・枠が読み取れます。実物の柔らかい変形は表現しません。 |
| `prop-racket` | OK | OK | `.shots/viewer-after-prop-racket.jpg` | フレーム・ガット・持ち手が判別できます。遠景ではガットが面に見えます。 |
| `prop-relay-baton` | OK | OK | `.shots/viewer-after-prop-relay-baton.jpg` | 筒の厚みと帯が明確です。材質はスタイル化されています。 |
| `prop-scoreboard` | OK | OK | `.shots/viewer-after-prop-scoreboard.jpg` | 数字と脚が読み取れます。GLBでは更新ロジックが残らず表示時点の文字になります。 |
| `prop-shoe-core` | OK | OK | `.shots/viewer-after-prop-shoe-core.jpg` | 靴と上のデバイスを見分けられます。製品の装着説明を保証する図ではありません。 |
| `prop-soccer-ball` | OK | OK | `.shots/viewer-after-prop-soccer-ball.jpg` | 黒白のパネルが明確です。縫い目はテクスチャ表現です。 |
| `prop-soccer-goal` | OK | OK | `.shots/viewer-after-prop-soccer-goal.jpg` | 枠とネットを判別できます。細かい網は遠景で密な面に見えます。 |
| `prop-speaker-stack` | OK | OK | `.shots/viewer-after-prop-speaker-stack.jpg` | 複数のスピーカーと外枠が読めます。暗い会場では輪郭照明が必要です。 |
| `prop-speed-ball` | OK | OK | `.shots/viewer-after-prop-speed-ball.jpg` | 土台・腕・吊られたボールが明確です。ボール単体の大きさは小さめです。 |
| `prop-starting-blocks` | OK | OK | `.shots/viewer-after-prop-starting-blocks.jpg` | 左右の踏み面とレールが判別できます。微細な溝は近景向けです。 |
| `prop-table-tennis-ball` | OK | OK | `.shots/viewer-after-prop-table-tennis-ball.jpg` | 丸い輪郭とハイライトが明確です。単体ではスケールが分からないため1.7 m表示が役立ちます。 |
| `prop-table-tennis-table` | OK | OK | `.shots/viewer-after-prop-table-tennis-table.jpg` | 天板・ネット・脚が明確です。全体表示で細い脚は暗くなります。 |
| `prop-takeoff-board` | OK | OK | `.shots/viewer-after-prop-takeoff-board.jpg` | 白い板と差し色が見えます。床に近い平面素材です。 |
| `prop-target-panels` | OK | OK | `.shots/viewer-after-prop-target-panels.jpg` | 複数の色付き目標と支柱が明確です。正面に近い角度が適しています。 |
| `prop-tennis-ball` | OK | OK | `.shots/viewer-after-prop-tennis-ball.jpg` | 黄緑の表面と白い継ぎ目が明確です。毛羽は形状ではなく表面表現です。 |
| `prop-tennis-net` | OK | OK | `.shots/viewer-after-prop-tennis-net.jpg` | たるみと上端が読み取れます。カードサイズでは網が細かく潰れます。 |
| `prop-timing-gate` | OK | OK | `.shots/viewer-after-prop-timing-gate.jpg` | 支柱とタイミング線を判別できます。細い線の視認性は背景に依存します。 |
| `prop-trophy` | OK | OK | `.shots/viewer-after-prop-trophy.jpg` | 金属のカップ・取っ手・台座が明確です。暗い環境では反射の手掛かりが弱くなります。 |
| `prop-volleyball-net` | OK | OK | `.shots/viewer-after-prop-volleyball-net.jpg` | 高い支柱と上端が判別できます。ネットの細かさは近景で確認してください。 |
| `prop-volleyball` | OK | OK | `.shots/viewer-after-prop-volleyball.jpg` | 色分けしたパネルが明確です。縫い目はテクスチャです。 |
| `prop-water-bottle` | OK | OK | `.shots/viewer-after-prop-water-bottle.jpg` | キャップ・胴体・帯の材質差が読めます。目立つ破綻はありません。 |
| `prop-yoga-mat` | OK | OK | `.shots/viewer-after-prop-yoga-mat.jpg` | 厚みと面の模様が読み取れます。低い角度では平面に近く見えます。 |
| `env-camera-flashes` | OK | OK | `.shots/viewer-after-env-camera-flashes.jpg` | 間欠的な光なので、既定時刻の静止画では弱く見えます。客席と組み合わせた再生確認が必要です。 |
| `env-crowd` | OK | OK | `.shots/viewer-after-env-crowd.jpg` | 色のある群衆として読み取れます。単体の顔は持ちません。 |
| `env-ground-fog` | OK | OK | `.shots/viewer-after-env-ground-fog.jpg` | 床に薄い雲状の層が見えます。明るい床では薄さが増します。 |
| `env-light-beams` | OK | OK | `.shots/viewer-after-env-light-beams.jpg` | 光源から床への薄い光が見えます。単体では接地対象が少なく、会場内の方が分かりやすくなります。 |
| `env-light-boxing` | OK | OK | `.shots/viewer-after-env-light-boxing.jpg` | 照明を受ける球と1.7 mの見本を表示しています。素材自体には形状がなく、この見本はGLBに含めません。 |
| `env-light-future` | OK | OK | `.shots/viewer-after-env-light-future.jpg` | 照明を受ける球と1.7 mの見本を表示しています。素材自体には形状がなく、この見本はGLBに含めません。 |
| `env-light-gymnasium` | OK | OK | `.shots/viewer-after-env-light-gymnasium.jpg` | 照明を受ける球と1.7 mの見本を表示しています。素材自体には形状がなく、この見本はGLBに含めません。 |
| `env-light-stadium` | OK | OK | `.shots/viewer-after-env-light-stadium.jpg` | 照明を受ける球と1.7 mの見本を表示しています。素材自体には形状がなく、この見本はGLBに含めません。 |
| `env-light-street` | OK | OK | `.shots/viewer-after-env-light-street.jpg` | 照明を受ける球と1.7 mの見本を表示しています。素材自体には形状がなく、この見本はGLBに含めません。 |
| `env-light-training` | OK | OK | `.shots/viewer-after-env-light-training.jpg` | 照明を受ける球と1.7 mの見本を表示しています。素材自体には形状がなく、この見本はGLBに含めません。 |
| `env-particles` | OK | OK | `.shots/viewer-after-env-particles.jpg` | 粒子は見えますが、静止画だけでは移動方向が分かりません。 |
| `env-sky` | OK | OK | `.shots/viewer-after-env-sky.jpg` | 内部から空のグラデーションと星を表示します。地形は含みません。 |
| `env-weather` | OK | OK | `.shots/viewer-after-env-weather.jpg` | 雨粒は細く、静止画では薄く見えます。近景または雪の設定の方が判別しやすくなります。 |
