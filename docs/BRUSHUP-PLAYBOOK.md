# Example brush-up playbook

この手順は、既存 example の**表示だけ**を揃えるためのものです。
完了条件は [EXAMPLE-UX-STANDARD.md](EXAMPLE-UX-STANDARD.md) のチェックリストです。
本作業ではコミット・push・PR作成をせず、割り当てられたworktreeと所有ファイルだけを変更します。

## 1. 変更前を固定する

1. `git status --short` を確認します。別セッションの変更を上書きしません。
2. `README.md`、`AGENTS.md`、対象のREADME、HTML、CSS、JS、catalog のエントリを読みます。
3. 全ての入力・ID・class・inline handler、script順序、DOM構築時点を調べます。`querySelector`、`getElementById`、親子要素・canvasサイズの参照も対象です。
4. SDK Toolkit のmarkupは SDK参照リポジトリの `src/toolkit/` で確認します。コピーして別の接続UIを作りません。
5. 公開URLをrender bridgeで見ます。desktop/mobile両方の画面とログを保存します。
6. 既知の不具合を変更前の記録に分けます。リプレイ用データを都合よく変更しません。

```sh
rg -n 'querySelector|getElementById|onclick|onchange|createCanvas|windowWidth|clientWidth|gameover|gameOver|finish|win|score|noLoop' EXAMPLE
```

## 2. guide.jsonを書く

ファイルは `<EXAMPLE>/guide.json`、UTF-8 JSON、`version: 1` です。
HTMLは不可。表示は `textContent`、絵はシェル内の固定SVGのみです。
日本語と英語の文章を同じ場所に置きます。未確認のFW・装着方向・対応機種・時間を足しません。
不明な事実はページ上で補わず、報告の `TODO(owner)` に列挙します。

### スキーマ v1

`Localized = { "ja": string, "en": string }`。
`Item = { "title"?: Localized, "text": Localized, "icon"?: Icon }`。
本文配列は `Localized` または `Item` の配列です。新規ガイドでは常に両言語を記入します。
`Icon = "connect" | "light" | "tilt" | "foot" | "keyboard"`（省略可）。

| キー | 型 | 必須 | 用途 |
|---|---|---|---|
| `version` | `1` | ○ | スキーマ識別 |
| `title` | Localized | ○ | ガイドの見出し |
| `summary` | Localized | ○ | 一文の説明 |
| `placement` | Localized | ○ | バーの短い要件チップ |
| `needs` | Localized[] | ○ | 台数、人数、必要なもの。catalogの最少台数との違いを明記 |
| `wear` | Item | ○ | 根拠のある装着・保持方法 |
| `steps` | Item[] | ○ | 接続から開始、終了まで。自動採番 |
| `controls` | Item[] | ○ | 動作と効果、固定SVGの絵 |
| `numbers` | Item[] | ツール | 表示の意味・単位・初期値の注意 |
| `keyboard` | Localized | ○ | 実装済みの代替操作。または「ありません」 |
| `troubleshooting` | Item[] | ○ | 見つからない、切断、左右、ページ固有の注意 |
| `audio` | boolean | 任意 | trueで音声の操作・ブラウザ設定の案内 |
| `connection` | object | 旧UIのみ | 下記の観測設定 |
| `metricLabels` | `{ [key]: Localized }` | 任意 | 結果の数値キーの表示名 |
| `sources` | string[] | ○ | ローカルのREADME節・JS関数・catalog entryなど、編集者が追える出典 |

旧UIの設定例（LIGHT用）:

```json
{ "connection": { "kind": "optimistic-switch", "selector": ".light-connect input" } }
```

selectorはcheckedを確認する**読み取り専用のCSSセレクター**です。接続完了前に操作欄が有効になる旧UIにだけ指定します。
センサー値・デバイス名を読みません。Toolkitのページでは省略します。

最小構成例:

```json
{
  "version": 1,
  "title": { "ja": "光を変えてみます", "en": "Try the light" },
  "summary": { "ja": "CORE の光を操作します。", "en": "Control the CORE light." },
  "placement": { "ja": "1台から", "en": "Start with one" },
  "needs": [{ "ja": "ORPHE CORE 1台", "en": "One ORPHE CORE" }],
  "wear": { "text": { "ja": "光が見える場所で試します。", "en": "Keep the light in view." }, "icon": "light" },
  "steps": [{ "title": { "ja": "接続します", "en": "Connect" }, "text": { "ja": "スイッチを入れます。", "en": "Turn on the switch." } }],
  "controls": [{ "text": { "ja": "OFFで消灯します。", "en": "OFF turns the light off." }, "icon": "light" }],
  "keyboard": { "ja": "実機が必要です。", "en": "A real device is required." },
  "troubleshooting": [{ "text": { "ja": "取り消したら、スイッチを切ってからやり直します。", "en": "If cancelled, turn the switch off and retry." } }],
  "sources": ["sketch.js: toggleConnect, sendLEDMessage"]
}
```

完成したパイロットのガイドを参照してください。この最小例のコピーだけで調査完了にはしません。

## 3. 二つのタグで採用する

既存のCSSの**後**に置きます。元のscriptタグの順序・属性・本文は変えません。

```html
<link rel="stylesheet" href="../assets/css/example-shell.css">
<script src="../assets/js/example-shell.js" data-example="GAME-PINGPONG" data-layout="stack" defer></script>
```

- `data-example` はフォルダ名です。catalogの小文字idではありません。
- `data-layout` は省略時 `stack`。必要な場合にだけ `overlay` にします。
- テーマも採用するときは元のbodyのclassを残して `shell-theme` を追加します。
- 元の `site-analytics.js` 行を**一字も変更しません**。キット担当が移行します。二重計測を避けるため勝手にsite-kitをロードしません。
- `home-button.js` と `device-slot.js` は残します。前者はHUBの接続引継ぎも担当します。
- シェルは単独時のみ旧homeボタンをCSSで隠します。HUB内では自分のバーとフッターを隠し、元のhomeボタンに任せます。
- `guide.json` / catalog が取得できなくても元のゲームには例外を投げず、READMEへのリンクを残します。

任意の拡張（パイロットでは使用）:

```html
<!-- ガイドを本文からも開く。inline onclickは追加しない -->
<button type="button" class="shell-button shell-primary" data-shell-guide>あそびかた / How to</button>
<!-- 読込前から高さを確保する。なくてもガイドに環境と接続状態は表示される -->
<div class="shell-notices" data-shell-notices>
  <p>接続する前に、あそびかたを確認してください。</p>
  <p class="shell-environment-copy">Chrome / Edge · iOS: Bluefy</p>
</div>
```

Web Bluetooth非対応時、旧UIの接続入力を表示だけ隠す場合は、その**外側**に `data-shell-needs-bluetooth` を付けます。
シェルは属性を持つブロックをCSSで隠し、環境案内を残します。入力・イベントハンドラー・disabled値は書き換えません。
実機なしデモのボタンを一緒に隠してはいけません。

## 4. レイアウトを選ぶ

| モード | 使用例 | すること / しないこと |
|---|---|---|
| `stack` | Bootstrapのツール、文書型p5ゲーム。3パイロットすべて | 固定バー76px（mobile64px）+safe areaをCSSで予約。本文は通常のスクロール |
| `overlay` | windowサイズいっぱいのcanvas、既存のHUD | bodyの余白を変更しない。バーがHUDを隠さないか確認。play状態でバーを隠す |

CSSの`:has(script[data-example])`でdefer実行前から高さを確保します。
全画面のcanvasに `stack` を選んで描画領域を押し下げないでください。
ガイド表示はゲームを一時停止しません。元のゲームにpauseがない場合、pauseを追加しません。
本文をラップする前にcanvasの親サイズ参照を確認します。p5の描画バッファと入力座標の関係を変える縮尺を安易に足しません。
PRONATIONのような図は、最小幅＋その部分だけの横スクロールで文字を読みやすくできます。

## 5. 表示を整える（許される変更）

- HTMLの見出し・説明・label・aria属性・静的なSVG・レイアウト用wrapperを追加する。
- scriptが使うID/class/入力/handlerを保持したまま、要素を移動する。親子・順序に依存するscriptがあれば移動しない。
- CSSで色、余白、フォント、レスポンシブ配置、フォーカス、safe areaを整える。
- 受信データの表をdetailsで包む。ID付きセルは削除しない。
- READMEの使い方を加筆する。「作成情報」「対応FW」「動作確認済みFW」は触らない。
- SDKの接続スイッチには外側から `<label for="switch_ble0">…</label>` を追加できる。生成済みUIを作り直さない。

**禁止例**:

| 誘惑 | 禁止理由 |
|---|---|
| `begin().then(...)`にして本当の接続成功を待つ | 接続フローの変更 |
| 初期NORMALを別の状態にして描画分岐を増やす | 描画script・状態処理の変更 |
| pitchの正負、しきい値、単位換算、FPSを直す | 入力やゲーム挙動の変更 |
| キーボード／タップの代替操作を追加する | 新たな入力経路 |
| `windowResized()`や自動pauseを追加する | ゲームのライフサイクル変更 |
| 音声を勝手にresumeする、音源を置き換える | 既存動作・資産の変更 |
| toolkitのspanを新しいbuttonに置き換える | 接続UIのDOM契約やhandlerを変更 |
| requestDeviceをラップする、ゲーム関数を差し替える | シェルの責務外。別の観測・計測機構になる |
| 既存scriptを丸ごと整形・移動・inline化する | 機械ガードの証拠を壊す |
| UI表示から勝敗やスコアを推測して送信する | 結果の正本ではない |

## 6. 一文だけの連携を追加する場合

**対象scriptが所有範囲に含まれる場合だけ**、既存の行を一字も変えず、例外を外へ出さない一文を足します。
行末に `// [shell]` または `// [site-kit]` を付けます。
既存コードの移動、変数導入、if条件追加、関数書換え、早期returnの変更をしません。

```js
try { window.OrpheShell && window.OrpheShell.play(true); } catch (_) {} // [shell]
try { window.OrpheShell && window.OrpheShell.play(false); } catch (_) {} // [shell]
try { window.OrpheSite && window.OrpheSite.result({ game: 'GAME-PINGPONG', outcome: 'finish', metrics: { leftScore, rightScore }, mode: '2p' }); } catch (_) {} // [site-kit]
```

入れる場所を探す順番:

1. 勝敗／時間切れ／終了への遷移を `rg` で探します。
2. 呼び出し元をさかのぼり、1プレイで1回だけ通る点か確認します。
3. スコアや時間が確定した**後**、リセットの**前**に置きます。
4. draw/RAF内に置くなら、元から一度しか成立しない終了遷移の枝だけに置きます。表示関数そのものには置きません。
5. 再戦・quit・切断にも同じ終了処理が呼ばれるかを確認します。quitをfinish扱いにしません。
6. 自分で重複防止の状態や分岐が必要になる場合は、今回の変更を止めてownerに報告します。

GAME-PINGPONGは `sketch.js` の勝利しきい値の枝にある `gamestage = 2;` の直後が候補です。
`showWinMessage()`は描画関数なので記録位置にはしません。
**このシェル作業では外部JSが所有範囲外のため、パイロットにもその一文はまだ入れていません。**
終了の連携とplay状態の連携は、元の開始／終了／切断経路を所有する担当が一緒に追加してください。

結果画面がないページのAPI:

```js
try { window.OrpheShell && window.OrpheShell.result({ title: { ja: '今回の結果', en: 'Your result' }, metrics: { score }, outcome: 'finish', onRetry: restartGame }); } catch (_) {} // [shell]
```

`restartGame`はそのページに**既にある**再開関数を指します。この例のために新設しません。
`metrics`は有限な数値のみ、最大12項目。キーは英字で始まる英数字・underscore、最大32文字です。
`outcome`は `finish|win|lose|quit|timeout`。シェルは既定をfinishにします。
`title`は画面だけに使い、kitへ送りません。履歴や分析をシェル独自には保存しません。
`onRetry`なしはページ再読込です。既存結果画面があるページではこのAPIを使わず、kitだけに送ります。

## 7. Play / site-kit との接続点

- 戻りリンク: `../play/?lang=ja&course=…`。courseがなければlangのみ。
- 次のゲーム: Playが `next=<catalog id またはフォルダ名>` を提供したときだけ使います。catalog内に存在するフォルダだけを許可し、任意URLには遷移しません。
- 順番データがないときはPlayへ戻ります。シェルに別のコース順を埋め込みません。**Play側のnext引継ぎとその先の順番決定はowner統合事項です。**
- optional接続イベント: `window` の `orphe:bluetooth`、`detail: { outcome: 'attempt'|'ok'|'cancelled'|'failed' }` を読めます。okは選択成功として扱います。名前やデバイス実体は不要です。
- このイベント名は統合提案です。kitの公開契約でまだ確定していないため、提供されない場合はDOM観測だけに退避します。別名で実装された場合は**共有シェル一箇所**で合わせます。
- フィードバックボタンはkitを実行時に参照します。未導入時はガイド内に「準備中」を表示します。別のフォームやトラッカーを作りません。

## 8. ガード、リプレイ、画面確認

```sh
node scripts/check-links.mjs
node scripts/check-syntax.mjs
node scripts/guard/guard.mjs --base origin/develop EXAMPLE
node scripts/replay/compare.mjs --base origin/develop EXAMPLE
```

最後の2つは並行作業で追加される**必須ゲート**です。ファイルがまだない場合はコマンドを試し、未実行として記録します。
代替の簡易比較だけで合格にしません。統合時に全対象について再実行します。
ガードは既存script本文、ID/class、入力属性・inline handler、許可された追加一文を確認する前提です。
リプレイは同じ入力で元と変更後の結果を比較します。失敗を見た目の変更に都合よく除外しません。

bridge例（`EXAMPLE`とworktree名を置換）:

```sh
curl -s http://127.0.0.1:4300/run -H 'content-type: application/json' -d '{
  "root": "ex-shell", "url": "LIGHT/index.html?lang=ja", "viewport": { "w": 1440, "h": 900 },
  "steps": [
    { "wait": 1500 }, { "shot": "LIGHT-after-desktop.png" },
    { "click": "#shell-how" }, { "shot": "LIGHT-guide-desktop.png" },
    { "key": "Escape" }, { "shot": "LIGHT-full.jpg", "full": true, "scale": 0.5 }
  ]
}'
```

モバイルはviewportを390×844にして**別runで新規ロード**もします。p5でリサイズ対応がないページは、desktopからviewportだけ変えた状態と初回mobileが異なります。
変更前はurlを `https://orphe-oss.github.io/ORPHE-CORE-INSOLE.js-EXAMPLE/LIGHT/index.html` に置き換えます。
公開版にガイドがなければ「変更前guideなし」と書き、変更後のみガイド開閉を撮ります。

未対応環境の確認には、bridgeの `initSource` に次を渡せます（検証専用、ページへは追加しない）:

```js
Object.defineProperty(navigator, 'bluetooth', { value: undefined, configurable: true });
```

取得した `.shots/` の画像を開き、行の折返し・日本語の孤立文字・はみ出し・見出しと操作の距離・背景と文字のコントラストを判断します。
`logs`を毎回読み、新しい例外や404は解消します。変更前からあるものは根拠を添えて報告します。
mockで見た接続表示は**実機確認ではありません**。FW欄を埋めません。

## 9. 1 exampleごとの報告テンプレート

```markdown
### EXAMPLE
- 変更ファイルと目的:
- 採用モード: stack / overlay。理由:
- 事実の出典: README節 / JS関数 / catalog id:
- 変更前: .shots/EXAMPLE-before-desktop.png、…-mobile.png
- 変更後: …-after-desktop.png、…-after-mobile.png、…-guide-desktop.png、…-guide-mobile.png
- 変更前にガイドがない場合: guide比較は対象外（元に存在しない）

| 検証 | 結果 | 根拠 |
|---|---|---|
| check-links | PASS / FAIL | 出力 |
| check-syntax | PASS / FAIL | 出力 |
| guard origin/develop | PASS / FAIL / 未実行 | 出力・理由 |
| replay origin/develop | PASS / FAIL / 未実行 | 出力・理由 |
| script不変・入力保持 | PASS / FAIL | 既存との比較 |
| 画面・キーボード | PASS / 制約あり | 見た画像・操作 |
| 実機 | 確認済み / 未確認 | FW・担当・日付は確認した事実だけ |

- 安全規則で変更しなかったこと:
- TODO(owner): 対応FW／確認するFW、装着、統合判断など:
- 所有範囲外で見つけた問題:
```

シェル共通の変更が必要なら各ページで回避コードを増やさず、共有ファイルの担当に伝えます。
