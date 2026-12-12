# Virtual Sports Asset Kit

ORPHEのバーチャルスポーツ用3D素材を探し、設定・配置・書き出しを試せるページです。閲覧にセンサーは不要です。 / A bilingual workbench for finding, customising, composing and exporting procedural virtual-sports assets. No sensor is needed to browse.

## 作成情報

| 項目 | 内容 |
|---|---|
| 作成者 | TODO(owner) |
| 対応 FW | 未記入 |
| 前提にしている仕様 | 閲覧はCORE / INSOLEとも0台、データモード・streamingMode・プロファイルなし、SDK不要、FW依存なし。出力する任意の接続スターターのみORPHE CORE最大2台 / SENSOR_VALUES / coreProfile() / ORPHE-CORE-INSOLE.js v0.5.0。streamingModeは既存接続例に合わせて明示しません。FW依存挙動は未確認。 |

### 動作確認済み FW

| FW | デバイス | 確認者 | 確認日 |
|---|---|---|---|

実機で確認したFWはありません。閲覧ページはデバイスを使用しません。スターターを実機で使う場合のFW確認・記録はTODO(owner)です。 / No firmware has been physically verified. The viewer uses no device; owner confirmation is needed before recording firmware for the sensor starter.

## 開く / Open

- HTTPサーバーで `ASSET-KIT/index.html` を開きます。ビルドと追加npmパッケージは不要です。
- `?lang=en` は英語、`?asset=character-athlete&opt.uniform=boxing` は素材と設定の直接リンクです。
- `?fixtures=1` は2つの小さな検証用素材だけを表示します。
- 3D表示にはWebGLとthree.js r160のCDN読み込みが必要です。利用できない場合も説明とコードは表示します。
- カメラはドラッグ・ホイール、または表示枠にフォーカスして矢印・+/−・Homeで操作できます。

Serve over HTTP; no build or new npm packages. Use `?lang=en`, an asset/option deep link, or `?fixtures=1` for the self-test. WebGL and access to the pinned three.js r160 CDN are required for 3D rendering. The catalogue and code stay usable when WebGL is unavailable.

## 機能 / Features

検索・種類別一覧、共有レンダラーによる遅延サムネイル、生成設定、アニメーションの再生・速度・時刻、状態の呼び出し、配置点／関節表示、ワイヤーフレーム、外形、グリッド、1.7 m人形、照明、計測値と契約チェックを備えています。

The scene composer places assets at venue anchors, edits positions/headings, selects animations and an environment/time of day, and outputs complete HTML. GLB is a geometry/pose snapshot; JavaScript procedural animation remains in the code export. Instanced meshes are expanded for GLB compatibility, so a large venue export can be large and slow. PNG transparency removes the background/sky dome; actual floor geometry stays.

文字の設定はURLや解析イベントに含めません。コード・GLB・PNGへの出力は利用者の操作で行います。`site-analytics.js` は既存ページと同じタグで読み込み、`asset-view` / `asset-export` は `OrpheSite` が存在するときだけ呼びます。閲覧ページはデバイスへ接続せず、Cookieや独自の送信処理を追加しません。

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

- 作成者を確定する。
- ライセンスは未定（リポジトリの方針に従います）。利用・配布条件を決める。
- 任意のセンサースターターを使う場合、確認するFWと実機検証担当を決める。確認済みFWの表は空欄のままです。
- 公開先へ反映し、提案カタログ項目・共通site-kit・「はじめる／あそぶ／つくる」の統合を行う。
