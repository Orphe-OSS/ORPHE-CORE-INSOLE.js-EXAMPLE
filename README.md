# ORPHE-CORE-INSOLE.js Examples

ORPHE CORE と ORPHE INSOLE の Web Bluetooth サンプル集です。
ORPHE-CORE.js と ORPHE-INSOLE.js にあった examples を集め、ライブラリを共通 SDK の
[ORPHE-CORE-INSOLE.js](https://github.com/Orphe-OSS/ORPHE-CORE-INSOLE.js)（`orphe-core-insole.js`）に置き換えています。

一覧はルートの `index.html`（ギャラリー）から開けます。カテゴリ・デバイス（CORE / INSOLE）・難易度・キーワードで絞り込めます。
`index.html?all=1` を開くと、一覧から外している内部向けの example も表示します。

## ライブラリの読み込み

各 example は jsDelivr から次の 2 ファイルを読み込みます。

```html
<!-- SDK 本体。公開 API はグローバル OrpheCoreInsoleJS に入る -->
<script src="https://cdn.jsdelivr.net/gh/Orphe-OSS/ORPHE-CORE-INSOLE.js@v0.6.0/dist/browser/orphe-core-insole.js"></script>
<!-- 接続 UI（buildCoreToolkit / buildInsoleToolkit / buildCoreCompanionToolkit）。使う example だけ -->
<script src="https://cdn.jsdelivr.net/gh/Orphe-OSS/ORPHE-CORE-INSOLE.js@v0.6.0/dist/browser/orphe-core-insole-toolkit.js"></script>
```

example のコードはすべて新しい共通 API の `OrpheCoreInsole` で書いています。
旧ライブラリ互換の `Orphe` / `OrpheInsole` / `got*` 代入は SDK に残っていますが、example では使いません。

```js
// 接続 UI を使わない場合: 名前空間から取り出して自分で作る
const { OrpheCoreInsole, coreProfile, insoleProfile } = OrpheCoreInsoleJS;
const core = new OrpheCoreInsole({ profile: coreProfile({ namePrefix: 'CR-' }), id: 0 });
core.on('converted_acc', (acc) => console.log(acc.x, acc.y, acc.z));
core.onEvent('onConnect', () => console.log('connected'));
button.onclick = () => core.begin('SENSOR_VALUES');

// 接続 UI を使う場合: toolkit が作る cores[i] / insoles[i]（OrpheCoreInsole）に購読する
buildInsoleToolkit(document.getElementById('toolkit0'), 'INSOLE 01', 0, { streamingMode: 4 });
insoles[0].on('press', (press) => draw(press.values));
```

- `cores`（= `bles`）/ `insoles` / `orpheCore` は toolkit が作ります。example 側で作り直すと、toolkit が接続するインスタンスと別物になり、データが届きません。
- LED や姿勢リセットなどのコマンドは `ble.commands`（例 `cores[0].commands.setLED(true, 2)`）、デバイス情報は `ble.profile.device_information` です。
- 実機が無いときは `OrpheCoreInsoleJS.createInsoleSimulator()` で擬似 INSOLE を使えます（例: `quaternion-validation/?sim=1`）。
- 旧 API との対応表は [ORPHE-CORE-INSOLE.js の README](https://github.com/Orphe-OSS/ORPHE-CORE-INSOLE.js#旧-api-からの移行) にあります。

上記 URL は `v0.6.0` タグを参照します。この移行は SDK v0.6.0 のリリース後にマージします。未リリースのSDKを検証する場合は、下記のローカル切替手順を使ってください。

## 構成

```
index.html, gallery.js, catalog.json   ギャラリー（catalog.json がカード一覧の正本）
assets/                                共有資産（css / js / images / models / fonts）
_thumbnails/                           ギャラリー用サムネイル（insole-* は ORPHE-INSOLE.js 由来）
VISUALIZE/ SENSOR-DASHBOARD/ TERMINAL/ UDON/
                                       CORE と INSOLE の両方に対応した example（スロットごとに種別を選ぶ）
大文字のディレクトリ                    ORPHE-CORE.js 由来の example
小文字のディレクトリ                    ORPHE-INSOLE.js 由来の example
scripts/                               検証・CDN 切替のスクリプト
```

CORE / INSOLE の両対応 example は `assets/js/device-slot.js` でデバイス種別を選びます。
種別は URL の `?slot0=core&slot1=insole` でも指定できます。

## ローカルで動かす

Web Bluetooth は https または localhost でのみ動きます（Chrome / Edge）。

```bash
python3 -m http.server 8080
# → http://localhost:8080/
```

### 未リリースの SDK で試す

1. ORPHE-CORE-INSOLE.js で `npm run build:browser` を実行します。
2. 出力された `dist/browser/orphe-core-insole.js`、`orphe-core-insole-toolkit.js`、`orphe-core-insole-site.min.js` を、このリポジトリの `vendor/` にコピーします（`vendor/` は .gitignore 済み）。
3. 読み込み先を切り替えます。

```bash
node scripts/toggle-cdn.mjs local   # CDN → ../vendor/
node scripts/toggle-cdn.mjs cdn     # 元に戻す（コミット前に必ず実行）
```

## 検証

```bash
node scripts/check-links.mjs    # 参照切れ・旧ライブラリ / 互換 API の残り・CDN の版・vendor 参照の残り
node scripts/check-syntax.mjs   # 全 .js と HTML の inline script の構文
```

`check-links.mjs` は相対パスの参照切れ、catalog.json のリンク・サムネイル、旧ライブラリの `<script>`、互換 API（`new Orphe(` や `got* =` など）の残り、`@v0.6.0` 以外の CDN 版、`../vendor/` 参照の戻し忘れを検出します。
PR と push では `.github/workflows/check.yml` が同じチェックを実行します。

## 共通の計測・結果・報告

全ページで SDK v0.6.0 のサイト機能を使います。toolkit を使うページは内蔵機能、それ以外は `orphe-core-insole-site.min.js` を読み込みます。[SITE-KIT.md](docs/SITE-KIT.md) にタグ・結果保存 API・プライバシー・集計コマンドをまとめています。[このブラウザの記録](stats/) と [計測の設定](privacy/) も利用できます。example 追加時は `node scripts/apply-site-kit.mjs`、検証時は `node scripts/check-site-kit.mjs` を実行してください。

## リリース（公開）の流れ

`develop` で開発し、`main` に反映すると GitHub Pages（https://orphe-oss.github.io/ORPHE-CORE-INSOLE.js-EXAMPLE/）に公開されます。

1. ORPHE-CORE-INSOLE.js の `main` に新しい版が入ると、SDK の release workflow がタグ `v<version>` を作り、jsDelivr から配信されます。
2. このリポジトリの `.github/workflows/sdk-bump.yml`（毎日 9:00 JST）が新しいタグを検知し、jsDelivr で配信を確認してから `scripts/bump-sdk.mjs` で CDN 参照を上げ、`chore/sdk-<version>` から `develop` への PR を作ります。
   すぐ反映したいときは手動で実行します。
   ```bash
   gh workflow run sdk-bump.yml -R Orphe-OSS/ORPHE-CORE-INSOLE.js-EXAMPLE                  # 最新タグ
   gh workflow run sdk-bump.yml -R Orphe-OSS/ORPHE-CORE-INSOLE.js-EXAMPLE -f version=v0.3.1  # 版を指定
   ```
3. PR で主要な example を実機で確認し、`catalog.json` の検証状態を更新してから `develop` にマージします。
4. `develop` → `main` の PR をマージすると、`.github/workflows/pages.yml` がチェックを通してから GitHub Pages に公開します（`scripts/`・`vendor/` などの開発用ファイルは公開しません）。

手元で版を上げる場合は次を使います。

```bash
node scripts/bump-sdk.mjs --current   # 現在の版
node scripts/bump-sdk.mjs v0.3.1      # example・README・scripts の CDN 参照を一括で上げる
```

## example を追加するとき

1. ルート直下にディレクトリを作り、上記の 2 ファイルを読み込みます。コードは `OrpheCoreInsole` で書きます。共有資産は `../assets/...` で参照します。
2. `catalog.json` の `entries` に追加します。パスはリポジトリルート基準で、`device` に `core` / `insole` / `both` を書きます。
3. 日本語のタイトルと説明は `gallery.js` の `entryTextJa` に追加します。
4. `node scripts/check-links.mjs` と `node scripts/check-syntax.mjs` を実行します。
5. example の `README.md` に「作成情報」（作成者・対応 FW・前提にしている仕様・動作確認済み FW）を書きます。書式とルールは [AGENTS.md](AGENTS.md) にあります。

FIFO や欠損判定のように複数の example で使う処理は、ページごとに実装しません。
SDK の責務はライブラリ（ORPHE-CORE-INSOLE.js の `develop` への PR）に、UI 向けの処理は `assets/js/` にまとめます。詳しくは [AGENTS.md](AGENTS.md) を参照してください。

### 圧力センサーの配置（INSL1.0 / INSL1.1）

INSOLE の圧力センサー ④⑤ の位置は、ハードウェア版で異なります（ほかの ch は同じ位置です）。

| 版 | ④ | ⑤ |
|---|---|---|
| INSL1.1 | 小趾球 | 土踏まず外側 |
| INSL1.0（版不明時の既定） | 中足部中央 | 中足部外側 |

位置や名前を使う example は、次の方針で版を切り替えます。

- 接続後に `ble.profile.hardware_revision`（SDK v0.5.0 以降）を足ごとに読み、その版の配置を使います。未接続時や共有ブリッジの Secondary タブなどで版を取得できない場合は INSL1.0 で表示します。
- INSL1.1 用の合成デモはデータに合わせて INSL1.1 で表示します。showcase で CSV を再生するときは、記録された `hardware_revision` を使います。列がない旧形式や空欄の行は INSL1.0 で表示します。
- 座標と名前は自前で持たず、`OrpheCoreInsoleJS.OrpheInsoleUtils` の `sensorLayoutImageFor(rev)`（写真上の座標）、`sensorLayoutFor(rev)`（CoP 用の足座標）、`pressureSensorLabelsFor(rev)`（呼び名）から取ります。
- インソール写真は `showcase/assets/orphe-insole-{left,right}-insl1-1.png`（INSL1.1）と `orphe-insole-{left,right}.png`（INSL1.0）を使い分けます。

## 移元から変えたこと

- ライブラリの呼び出しを、旧 `Orphe` / `OrpheInsole` の API から新しい共通 API（`OrpheCoreInsole`）に書き直しました。
- `FOOT ANGLE` を `FOOT-ANGLE` に改名しました（URL の空白を避けるため）。
- 次の 4 組は 1 つにまとめました。
  - CORE の VISUALIZE と INSOLE の VISUALIZE を `VISUALIZE` にまとめました。
  - CORE の GAME-UDON と INSOLE の udon を `UDON` にまとめました。
  - CORE の INFORMATION と INSOLE の terminal を `TERMINAL` にまとめました。
  - CORE の VIEW と INSOLE の sensor-dashboard を `SENSOR-DASHBOARD` にまとめました。
- ORPHE-INSOLE.js の Node テスト（`test-*.mjs`）は、旧 `src/` に依存するため含めていません。元のリポジトリで実行してください。
- ORPHE-CORE.js サイトの starter-templates・docs・ワークショップ資料は example ではないため、ギャラリーから外しました。
- 2 台を使うゲーム（GAME-HURDLE 系・GAME-PINGPONG・MOVEYOURFEET など）は、2 台が接続されてから入力を受け付けます。移行元は接続イベントの回数を数えていたため、1 台目の途中で開始していました。

## 免責

ORPHE INSOLE を使う example は医療機器ではなく、疾病の診断・治療・予防を目的としていません。
