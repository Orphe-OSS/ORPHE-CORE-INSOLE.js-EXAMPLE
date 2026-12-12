# VIEWER 実装・検証レポート

担当範囲だけを変更しました。実アセット75件（キャラクター6、会場6、小道具50、環境13）と、閲覧機能の検証用素材2件を扱えます。コミット・push・PR作成は行っていません。

## 変更ファイル

| ファイル | 内容 |
|---|---|
| `ASSET-KIT/index.html` | 日英の検索・一覧・詳細・合成・説明・コードダイアログ。既存analyticsタグ。 |
| `ASSET-KIT/style.css` | 指定LPトークン、PC/モバイル、フォーカス、タップ領域、reduced motion。 |
| `ASSET-KIT/viewer.js` | モジュール別の失敗分離、遅延サムネイル、設定、動き・状態、配置点、合成、深いリンク、guard付き解析呼び出し。 |
| `ASSET-KIT/icon.svg` / `thumbnail.svg` | このセッションで描いたオリジナルSVG。 |
| `ASSET-KIT/fixtures/character.js` / `venue.js` | 小さな検証用素材。`?fixtures=1`で使用。 |
| `ASSET-KIT/catalog-entry.json` | 既存developer-tool形式の追加案。ルートcatalogは未変更。 |
| `ASSET-KIT/README.md` | 作成情報、根拠、検証手順、TODO(owner)。FW欄は空欄。 |
| `assets/vs-kit/index.js` | partsの防御的読み込み、manifestフォールバック、assets/get/create/byKind/version。 |
| `assets/vs-kit/core/scan.mjs` / `manifest.json` | 実行せず静的走査するスキャナーと75件の生成済み一覧。 |
| `assets/vs-kit/core/validate.js` | descriptor、instance、関節、bounds、stats、budgetsの検証と実geometry計数。 |
| `assets/vs-kit/core/options.js` | 型変換・範囲制限・URL設定・選択値の日英ラベル。 |
| `assets/vs-kit/core/state-options.js` | 実モジュールで確認したsetStateの操作欄。未知のstateには手動JSON入力。 |
| `assets/vs-kit/core/stage.js` | 共通レンダラー、カメラ、照明、時間、デバッグ表示、WebGL fallback、破棄。 |
| `assets/vs-kit/core/export.js` | skinとinstance位置を保つGLB、透過PNG、コード断片、完全HTML、確認済みSDK APIの接続プレースホルダー。 |
| `assets/vs-kit/core/fake-three.mjs` / `contract.test.mjs` | 全モジュールをfake THREEで生成・検証・更新・破棄するNode構造テスト。 |
| `assets/vs-kit/README.md` | 契約・読み込み・共通ステージ・書き出し・追加手順・ライセンス。 |
| `ASSET-KIT/REVIEW.md` / `review-data.json` | このレビューと機械可読の実測結果。 |

## 実装上の選択・制限

- バッチ描画された椅子や観客は、r160のGLB互換性を優先して一時的に通常meshへ展開します。会場GLBは大きくなり得ます。元オブジェクトは変更しません。
- GLBは現在の形状・姿勢のスナップショットです。JavaScriptで動くアニメーションはコード出力で保持します。
- サムネイルは共有描画面1個から作り、詳細用と合わせてWebGL contextは最大2個です。保存先はこのタブのメモリです。
- state schemaのない素材には、ソースで確認したアダプターと、名前＋JSONの汎用入力を用意しています。stateを推測して自動送信しません。
- センサースターターは接続と加速度・角速度の受け口までです。装着軸・中立姿勢・ゲーム入力変換は明示したTODOです。
- 正式site-kitはまだ統合されていないため、指定のsite-analyticsタグとguard付きasset-view / asset-export呼び出しを使っています。追加の計測・フィードバック機構はありません。

## 検証

- `node scripts/check-links.mjs`: OK。
- `node scripts/check-syntax.mjs`: OK（生成HTMLを含む321 scripts）。生成HTMLは検証後に削除しました。
- `git diff --check`: OK。

- `node assets/vs-kit/core/scan.mjs`: 4 parts / 75 modules / 不明IDなし。
- `node assets/vs-kit/core/contract.test.mjs`: 実75＋fixture2を生成。観客の17関節アンカー不足で1 assetがfail。fake THREEは構造用で、実geometryや実機性能の証明ではありません。
- 実three.js r160の`window.__assetKit.inspectAll()`: 75/75生成・更新・破棄可能。契約違反は観客の関節アンカーのみ。報告statsとgeometry計数の不一致、既定設定の予算超過、1024²超のtextureなし。
- render bridge: 1440×900 / 390×844、日英、検索、種類、URLのopt.height=1.2、矢印キーのカメラ操作、動き・時刻、配置点、合成、コードダイアログを確認。横スクロールなし。通常動作のconsole error / exception / failed requestなし。
- GLB: 実素材合成を再読込（661,300 bytes / 103 meshes）、アスリートを再読込（565,720 bytes / 1 skinned mesh / 17 bones）。fixture会場も6 meshesで再読込。
- GLBの走行姿勢も4頂点で往復比較し、最大誤差は2.39e-8 m未満でした。再読込した姿勢の画像は`viewer-glb-roundtrip-pose.png`です。
- PNG: 実際のBlobを読み、透過指定時の左上alpha=0を確認。
- 失敗注入: 存在しないimportを1件追加しても残り2件が使え、create例外もカードに出て再生成できることを確認。意図した404以外の例外なし。
- WebGLを無効化: PC/モバイルで説明とコードが使用可能、GLB/PNGは無効、健康表示は「未描画」。console errorなし。
- 生成HTML: URLだけをbridgeへ置換して再実行。センサー接続非対応時の説明と2つの無効化ボタンを確認。実機接続はしていません。
- reduced-motionのJS設定では初期再生がoff。CSSにもreduced-motion対応あり。
- テレメトリーstubでasset IDだけが送られることを確認。入力文字はURLにもイベントにも含めず、利用者が求めたコード出力には保持します。
- 実機、実GPU上の60fps、Safari/Firefox/Bluefyの実ブラウザ、全オプション組合せ、全モーション位相は未検証です。

## 根拠

- 指定のSDK LP `css/landing.css`、既存SUPERゲームのソース・STARTのbridge画面をデザイン参照にしました。ゲームのコードや既存アートは複製していません。
- SDKはルートREADME・GAME-SUPER-START/index.htmlのv0.5.0 URLと、motion-basicsのoutroにあるOrpheCoreInsole / coreProfile / on / beginを使用しました。
- 各アセットの名称・説明・選択値・挙動は、並行作業の実モジュールから取得しています。
- three.js APIは公式ドキュメントとContext7で確認し、r160の実行結果で検証しました。

## TODO(owner)・担当外

- ライセンスと作成者の確定。ページには「ライセンスは未定（リポジトリの方針に従います）」と記載。
- 観客をcharacter契約に合わせて17関節アンカーを公開するか、バッチ専用資産として契約を明確化するかをCHARACTERS担当と決める。該当モジュールは変更していません。
- 任意のセンサースターターを実機で確認する場合のFW・確認者・確認日。FWの互換性や実機確認結果は記入していません。
- 公開・ルートcatalog追加・3つの入口リンク・site-kit統合は他担当の作業です。生成HTMLの正規URLは公開後に利用可能です。

## 全75アセットの目視レビュー

画像は作業ツリーの`.shots/`にあります。以下は初期設定を単体で表示し、時刻0.3秒で取得した画像です。その他の設定・動き全体を保証する表ではありません。

| Asset ID | 読込 | 契約上の問題 | スクリーンショット名 | 見た目の所見 |
|---|---|---|---|---|
| `character-athlete` | OK | なし | `review-character-athlete.png` | 初期表示で重大な問題なし |
| `character-crowd-person` | OK | 17関節アンカーなし | `review-character-crowd-person.png` | 簡略形状は表示できますが、17個の関節アンカーがありません。 |
| `character-mascot` | OK | なし | `review-character-mascot.png` | 初期表示で重大な問題なし |
| `character-official` | OK | なし | `review-character-official.png` | 初期表示で重大な問題なし |
| `character-rival-hologram` | OK | なし | `review-character-rival-hologram.png` | 初期表示で重大な問題なし |
| `character-robot` | OK | なし | `review-character-robot.png` | 浮遊する頭・手足のドローン形状です。通常の人型シルエットとは異なります。 |
| `venue-athletics-stadium` | OK | なし | `review-venue-athletics-stadium.png` | 初期表示で重大な問題なし |
| `venue-boxing-hall` | OK | なし | `review-venue-boxing-hall.png` | 初期表示で重大な問題なし |
| `venue-future-arena` | OK | なし | `review-venue-future-arena.png` | 初期表示で重大な問題なし |
| `venue-gymnasium` | OK | なし | `review-venue-gymnasium.png` | 初期視点では屋根の梁が床線に重なります。コート中心の近景もあると使いやすくなります。 |
| `venue-street-course` | OK | なし | `review-venue-street-course.png` | 初期の明るい地面と遠景のコントラストが低めです。 |
| `venue-training-room` | OK | なし | `review-venue-training-room.png` | 初期表示で重大な問題なし |
| `prop-agility-ladder` | OK | なし | `review-prop-agility-ladder.png` | 初期表示で重大な問題なし |
| `prop-balance-board` | OK | なし | `review-prop-balance-board.png` | 初期表示で重大な問題なし |
| `prop-banner` | OK | なし | `review-prop-banner.png` | 初期表示で重大な問題なし |
| `prop-barrier-fence` | OK | なし | `review-prop-barrier-fence.png` | 初期表示で重大な問題なし |
| `prop-basketball-hoop` | OK | なし | `review-prop-basketball-hoop.png` | 初期表示で重大な問題なし |
| `prop-basketball` | OK | なし | `review-prop-basketball.png` | 初期表示で重大な問題なし |
| `prop-bench` | OK | なし | `review-prop-bench.png` | 初期表示で重大な問題なし |
| `prop-camera-crane` | OK | なし | `review-prop-camera-crane.png` | 初期表示で重大な問題なし |
| `prop-camera-drone` | OK | なし | `review-prop-camera-drone.png` | 初期表示で重大な問題なし |
| `prop-checkpoint-ring` | OK | なし | `review-prop-checkpoint-ring.png` | 初期表示で重大な問題なし |
| `prop-confetti-cannon` | OK | なし | `review-prop-confetti-cannon.png` | 初期表示で重大な問題なし |
| `prop-core` | OK | なし | `review-prop-core.png` | 初期表示で重大な問題なし |
| `prop-countdown-lights` | OK | なし | `review-prop-countdown-lights.png` | 初期表示で重大な問題なし |
| `prop-distance-board` | OK | なし | `review-prop-distance-board.png` | 初期表示で重大な問題なし |
| `prop-dumbbells` | OK | なし | `review-prop-dumbbells.png` | 初期表示で重大な問題なし |
| `prop-finish-tape` | OK | なし | `review-prop-finish-tape.png` | 初期表示で重大な問題なし |
| `prop-flag` | OK | なし | `review-prop-flag.png` | 初期表示で重大な問題なし |
| `prop-footprint-markers` | OK | なし | `review-prop-footprint-markers.png` | 初期表示で重大な問題なし |
| `prop-high-jump` | OK | なし | `review-prop-high-jump.png` | 初期表示で重大な問題なし |
| `prop-hurdle` | OK | なし | `review-prop-hurdle.png` | 初期表示で重大な問題なし |
| `prop-insole` | OK | なし | `review-prop-insole.png` | 初期表示で重大な問題なし |
| `prop-jump-rope` | OK | なし | `review-prop-jump-rope.png` | 細いロープが暗い背景に同化しやすく、遠景では見落とします。 |
| `prop-lane-cones` | OK | なし | `review-prop-lane-cones.png` | 初期表示で重大な問題なし |
| `prop-led-screen` | OK | なし | `review-prop-led-screen.png` | 初期表示で重大な問題なし |
| `prop-medal` | OK | なし | `review-prop-medal.png` | 金属部分は光の方向によって暗くなります。ゲーム側の照明でも確認が必要です。 |
| `prop-paddle` | OK | なし | `review-prop-paddle.png` | 初期表示で重大な問題なし |
| `prop-podium` | OK | なし | `review-prop-podium.png` | 初期表示で重大な問題なし |
| `prop-punch-pads` | OK | なし | `review-prop-punch-pads.png` | 初期表示で重大な問題なし |
| `prop-punching-bag` | OK | なし | `review-prop-punching-bag.png` | 初期表示で重大な問題なし |
| `prop-racket` | OK | なし | `review-prop-racket.png` | 初期表示で重大な問題なし |
| `prop-relay-baton` | OK | なし | `review-prop-relay-baton.png` | 初期表示で重大な問題なし |
| `prop-scoreboard` | OK | なし | `review-prop-scoreboard.png` | 初期表示で重大な問題なし |
| `prop-shoe-core` | OK | なし | `review-prop-shoe-core.png` | 初期表示で重大な問題なし |
| `prop-soccer-ball` | OK | なし | `review-prop-soccer-ball.png` | 初期表示で重大な問題なし |
| `prop-soccer-goal` | OK | なし | `review-prop-soccer-goal.png` | 初期表示で重大な問題なし |
| `prop-speaker-stack` | OK | なし | `review-prop-speaker-stack.png` | 初期表示で重大な問題なし |
| `prop-speed-ball` | OK | なし | `review-prop-speed-ball.png` | 初期表示で重大な問題なし |
| `prop-starting-blocks` | OK | なし | `review-prop-starting-blocks.png` | 初期表示で重大な問題なし |
| `prop-table-tennis-ball` | OK | なし | `review-prop-table-tennis-ball.png` | 初期表示で重大な問題なし |
| `prop-table-tennis-table` | OK | なし | `review-prop-table-tennis-table.png` | 初期表示で重大な問題なし |
| `prop-takeoff-board` | OK | なし | `review-prop-takeoff-board.png` | 初期表示で重大な問題なし |
| `prop-target-panels` | OK | なし | `review-prop-target-panels.png` | 初期表示で重大な問題なし |
| `prop-tennis-ball` | OK | なし | `review-prop-tennis-ball.png` | 初期表示で重大な問題なし |
| `prop-tennis-net` | OK | なし | `review-prop-tennis-net.png` | 初期表示で重大な問題なし |
| `prop-timing-gate` | OK | なし | `review-prop-timing-gate.png` | 初期表示で重大な問題なし |
| `prop-trophy` | OK | なし | `review-prop-trophy.png` | 金属部分は光の方向によって暗くなります。ゲーム側の照明でも確認が必要です。 |
| `prop-volleyball-net` | OK | なし | `review-prop-volleyball-net.png` | 初期表示で重大な問題なし |
| `prop-volleyball` | OK | なし | `review-prop-volleyball.png` | 初期表示で重大な問題なし |
| `prop-water-bottle` | OK | なし | `review-prop-water-bottle.png` | 初期表示で重大な問題なし |
| `prop-yoga-mat` | OK | なし | `review-prop-yoga-mat.png` | 初期表示で重大な問題なし |
| `env-camera-flashes` | OK | なし | `review-env-camera-flashes.png` | 初期距離・時刻0.3秒の静止画では発光がほぼ見えません。時間変化と近景での確認が必要です。 |
| `env-crowd` | OK | なし | `review-env-crowd.png` | 初期表示で重大な問題なし |
| `env-ground-fog` | OK | なし | `review-env-ground-fog.png` | 淡い霧です。暗い床のある合成シーンで見え方を確認すると判断しやすいです。 |
| `env-light-beams` | OK | なし | `review-env-light-beams.png` | 初期表示で重大な問題なし |
| `env-light-boxing` | OK | なし | `review-env-light-boxing.png` | 照明比較用の白い見本を閲覧側で表示しています。見本はGLB対象外です。 |
| `env-light-future` | OK | なし | `review-env-light-future.png` | 照明比較用の白い見本を閲覧側で表示しています。見本はGLB対象外です。 |
| `env-light-gymnasium` | OK | なし | `review-env-light-gymnasium.png` | 照明比較用の白い見本を閲覧側で表示しています。見本はGLB対象外です。 |
| `env-light-stadium` | OK | なし | `review-env-light-stadium.png` | 照明比較用の白い見本を閲覧側で表示しています。見本はGLB対象外です。 |
| `env-light-street` | OK | なし | `review-env-light-street.png` | 照明比較用の白い見本を閲覧側で表示しています。見本はGLB対象外です。 |
| `env-light-training` | OK | なし | `review-env-light-training.png` | 照明比較用の白い見本を閲覧側で表示しています。見本はGLB対象外です。 |
| `env-particles` | OK | なし | `review-env-particles.png` | 初期距離では粒が小さく、静止画での視認性は低めです。 |
| `env-sky` | OK | なし | `review-env-sky.png` | 球の外からではなく内部から表示するよう、閲覧側でカメラを調整しています。 |
| `env-weather` | OK | なし | `review-env-weather.png` | 初期距離の静止画では雨粒がかなり薄く見えます。 |
