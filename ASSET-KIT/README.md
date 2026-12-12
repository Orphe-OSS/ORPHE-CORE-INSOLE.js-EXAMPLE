# Virtual Sports Asset Kit

ORPHEのバーチャルスポーツ用3D素材を探し、設定・配置・書き出しを試せるページです。閲覧にセンサーは不要です。 / A bilingual workbench for finding, customising, composing and exporting procedural virtual-sports assets. No sensor is needed to browse.

## 作成情報

| 項目 | 内容 |
|---|---|
| 作成者 | kikyu |
| 対応 FW | 未記入 |
| 前提にしている仕様 | 閲覧はCORE / INSOLEとも0台、データモード・streamingMode・プロファイルなし、SDK不要、FW依存なし。出力する任意の接続スターターのみORPHE CORE最大2台 / SENSOR_VALUES / coreProfile() / ORPHE-CORE-INSOLE.js v0.5.0。streamingModeは既存接続例に合わせて明示しません。FW依存挙動は未確認。 |

### 動作確認済み FW

| FW | デバイス | 確認者 | 確認日 |
|---|---|---|---|

実機で確認したFWはありません。閲覧ページはデバイスを使用しません。スターターを実機で使う場合のFW確認・記録はTODO(owner)です。 / No firmware has been physically verified. The viewer uses no device; owner confirmation is needed before recording firmware for the sensor starter.

## 開く / Open

- HTTPサーバーで `ASSET-KIT/index.html` を開きます。ビルドと追加npmパッケージは不要です。
- `?lang=en` は英語、`?asset=character-athlete&opt.uniform=boxing` は素材と設定の直接リンクです。
- [全プリセット](lineup.html)では、現在の16種類を同じカメラ・縮尺で比較できます。名前・身長はキャラクターのpreset定義から読み込みます。 / The preset line-up reads names and heights from the character registry.
- `?fixtures=1` は2つの小さな検証用素材だけを表示します。
- 3D表示にはWebGLとthree.js r160のCDN読み込みが必要です。利用できない場合も説明とコードは表示します。
- カメラはドラッグ・ホイール、または表示枠にフォーカスして矢印・+/−・Homeで操作できます。

Serve over HTTP; no build or new npm packages. Use `?lang=en`, an asset/option deep link, or `?fixtures=1` for the self-test. WebGL and access to the pinned three.js r160 CDN are required for 3D rendering. The catalogue and code stay usable when WebGL is unavailable.

## 3つのスターター / Three runnable starters

| Starter | 遊び方 / Play | 組み合わせ / Composition |
|---|---|---|
| [Sprint](starters/sprint/) | A・D / ←・→ / Space・画面ボタンで60 mを走ります。 / Stamp to run 60 m. | Stadium + athlete + hologram rival + crowd + finish tape + timing gate + scoreboard |
| [Gym jump](starters/gym-jump/) | GOに合わせてSpace。横からリプレイできます。 / Jump on GO; replay from the side. | Gymnasium + athlete + countdown lights + high-jump bar + takeoff board |
| [Future step](starters/future-step/) | 足跡が線に来たらA・D。24拍のコンボです。 / A or D on the line; 24 beats. | Future arena + athlete + footprints + checkpoint ring + reactive floor |

各ページは日本語が既定、`?lang=en` で英語です。キー長押しの自動リピートは使わず、画面ボタンでも操作できます。ORPHE COREは任意、左右各1台までです。ジャンプはどちらか1台でも入力できます。
Each page defaults to Japanese and accepts `?lang=en`. Keyboard and on-screen pads work without a sensor; up to two optional CORE devices provide left/right pulses.

接続には既存 `motion-basics/` と同じ `OrpheCoreInsole({profile:coreProfile(),id})`、`on('converted_acc', …)`、`begin('SENSOR_VALUES')` を使います。加速度の大きさと移動平均の差で簡単なゲーム入力を作ります。これは歩数計や跳躍高の計測アルゴリズムではありません。表示する距離・速度・高さはゲーム内の値です。しきい値・装着方向・FWとの組合せは実機未確認です。
The input adapter is a simple acceleration pulse for gameplay, not a validated step detector or physical jump-height estimator. Firmware, mounting and threshold tuning require hardware validation.

### 新しいexampleへコピーする / Fork into a new example

1. `starters/sprint/` などの `index.html` と `game.js` を、新しいexampleディレクトリにコピーします。 / Copy one starter's HTML and game module into a new example folder.
2. リポジトリ直下のexampleなら `game.js` の共通importを `../ASSET-KIT/starters/common.js` に変更します。HTMLのCSSは `../ASSET-KIT/starters/starter.css`、アイコンは `../ASSET-KIT/icon.svg`、サイト機能のタグは `node scripts/apply-site-kit.mjs` で更新します。戻るリンクも新しい位置に合わせます。 / Adjust those relative paths for a root-level example.
3. `boot({game: ...})` に固有のIDを設定し、`input`・`frame`・`restart`を編集します。素材は `app.add(id, options, [x,y,z])` で足せます。 / Set a unique game ID and edit the three game callbacks.
4. `app.finish(metrics, outcome)` が1プレイ1回だけ結果を報告します。数値以外の個人情報を入れません。 / Finish once; keep metrics numeric and anonymous.
5. 新しいREADMEの作成情報を記入し、対象FWを所有者へ確認します。実機未確認のFWは記録しません。ルートREADMEの追加・検証手順に従います。 / Add creation metadata and follow the repository's example checks before publishing.

共通の接続・表示処理は `starters/common.js`、見た目は `starter.css` にまとめています。各スターターのHTMLとゲーム処理は合計200行未満で、ビルドは不要です。
Shared connection and presentation code lives in `common.js` / `starter.css`. Each starter's HTML plus game code stays below 200 lines; no build is needed.

## 機能 / Features

検索・種類別一覧、保存済みのサムネイルと共有レンダラーによる再描画、生成設定、アニメーションの再生・速度・時刻、状態の呼び出し、配置点／関節表示、ワイヤーフレーム、外形、グリッド、1.7 m人形、照明、計測値と契約チェックを備えています。

The scene composer places assets at venue anchors, edits positions/headings, selects animations and an environment/time of day, and outputs complete HTML. GLB is a geometry/pose snapshot; JavaScript procedural animation remains in the code export. Instanced meshes are expanded for GLB compatibility, so a large venue export can be large and slow. PNG transparency removes the background/sky dome; actual floor geometry stays.

文字の設定はURLや解析イベントに含めません。コード・GLB・PNGへの出力は利用者の操作で行います。SDK v0.6.0 の standalone サイトモジュールを読み込み、`asset-view` / `asset-export` は `OrpheSite` が存在するときだけ呼びます。閲覧ページはデバイスへ接続せず、Cookieや独自の送信処理を追加しません。

Text options are excluded from navigated URLs and telemetry. Exports are explicit user actions. The existing analytics tag is retained for later site-kit normalisation; event calls are guarded. The viewer itself makes no sensor connections.

## 検証 / Checks

```sh
node assets/vs-kit/core/scan.mjs
node assets/vs-kit/core/contract.test.mjs
node scripts/check-links.mjs
node scripts/check-syntax.mjs
```

`core/manifest.json` は生成してコミット対象に含める静的ファイルです。ページ用ビルドはありません。新素材を追加するときだけ走査を実行します。`core/contract.test.mjs` のfake THREEは構造チェック用で、描画・実機検証ではありません。ブラウザでは `window.__assetKit.inspectAll()` が実際のthree.jsで全素材を生成・更新・破棄して検査します。

The static manifest is checked in; scanning is an authoring task, not a page build. The fake THREE test checks contract structure only. Browser inspection uses real three.js to check creation, update, disposal, reported/observed stats and texture budgets.

## 根拠 / Sources

- デザイン: 指定のSDK LPの `css/landing.css` と共通プログラムのトークン。
- 接続API: `motion-basics/assets/motion-basics-CVcUN9jB.min.js` のoutro例にある `OrpheCoreInsole`, `coreProfile`, `on('converted_acc')`, `on('converted_gyro')`, `begin('SENSOR_VALUES')`。
- SDK URLとバージョン: `GAME-SUPER-START/index.html` とルート `README.md`。
- カタログ項目形式: ルート `catalog.json` の `developer-tool` 項目。提案は `catalog-entry.json` に分離。
- three.js API: [公式GLTFExporterドキュメント](https://threejs.org/docs/#examples/en/exporters/GLTFExporter)、r160のモジュールとaddons。

## TODO(owner)

- ライセンスは未定（リポジトリの方針に従います）。利用・配布条件を決める。
- 任意のセンサースターターを使う場合、確認するFWと実機検証担当を決める。確認済みFWの表は空欄のままです。
- 公開先へ反映し、提案カタログ項目・共通site-kit・「はじめる／あそぶ／つくる」の統合を行う。

## Art-pass presentation / 表示の仕上げ

会場は自身の照明と空で表示します。「プレイヤー視点」はspawnの地面から1.7 mの目線です。キャラクターと小道具はグラデーション背景・展示台・接地影・3方向の照明で表示し、「会場で見る」でspawnへ置けます。ゆっくり回転する表示は停止でき、動きを減らすOS設定では初期状態で停止します。
Venues use only their own light rig; characters and props use an exhibition stage or a selected venue. The turntable and hero animation respect reduced motion. A static hero photograph and saved card images remain when WebGL is unavailable.

詳細とサムネイルでWebGL contextを1個ずつ使い、ヒーローはサムネイル用rendererの結果を2D canvasに写します。描画サイズは詳細1280×720、ヒーロー1280×720以下、サムネイル768×640です。生成HTMLの素材URLは今開いているサイトのmodule URLから解決し、同じサイトからそのまま実行できます。
Two WebGL contexts serve the workbench and shared previews. The hero is copied to a 2D canvas. Exported HTML resolves imports from the current kit host, so it runs on a served checkout and after publication.

全素材の写真付き一覧は[キットREADME](../assets/vs-kit/README.md)、全件の実測と残る見た目の問題は[REVIEW.md](REVIEW.md)を参照してください。
See the [kit README](../assets/vs-kit/README.md) for the illustrated inventory and [REVIEW.md](REVIEW.md) for the final measured and visual audit.


## KIT POLISH 検証 / Verification

身長は固定値ではありません。`build` は8種類、`presentation` は2種類、`muscle` は0–1で選びます。身長は「体格に合う標準値」を使うか、メートルで指定します。旧体型名を含むURLも引き続き読み込めます。「会場で見る」は会場のspawnへ移動し、キャラクターのスケールを変更しません。

Physique, presentation, muscle and height remain descriptor options. The height control separates the build default from an explicit value in metres; it does not expose legacy scale aliases as a misleading height slider. Venue placement preserves the character's real size. The three starters use a sprinter, a jumper and a gymnast; the sprint rival receives the player's appearance options.

検証結果と全素材の所見は [REVIEW.md](REVIEW.md)、キーボード完走は `polish-starter-results.json`、高さと会場内表示は `polish-viewer-results.json` を参照してください。画像はすべて現在の素材のthree.js描画です。`media/lineup.jpg` は同一縮尺の描画を並べた比較画像です。

Authoring capture tools (render bridge required; no page build): `python3 ASSET-KIT/capture-review.py thumbs`, `python3 ASSET-KIT/capture-review.py media`, `python3 ASSET-KIT/polish-capture.py`, `python3 ASSET-KIT/polish-starters.py`, `python3 ASSET-KIT/polish-viewer.py`. `fixtures/preset-capture.html` is the capture surface for preset portraits. The full review distinguishes browser geometry checks, screenshot observations and untested hardware.
