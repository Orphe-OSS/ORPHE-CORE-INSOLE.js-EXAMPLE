# Example brush-up playbook

既存exampleの表示を揃える手順です。完了条件は [UX standard](EXAMPLE-UX-STANDARD.md)。
自分のworktree・所有ファイルだけを編集し、commit/push/PRは行いません。シェルに必要な変更は担当へ報告します。

## 1. 読む・変更前を見る

README、HTML、CSS、JS、catalog、AGENTS.mdを読みます。ID/class、入力属性、inline handler、scriptの本文・順序・属性を保持します。
特にcanvasの寸法と親要素、bodyのflex/overflow/100vh、固定ヘッダー、z-index、開始・終了点を確認します。

```sh
rg -n 'createCanvas|resizeCanvas|clientWidth|parent\(|querySelector|gameover|gamestage|style.display|classList|100vh|fixed|overflow' EXAMPLE
```

変更前をbridgeで1440×900・390×844で撮ります。mobileは新規ロードします。既存の例外・404も記録します。
Kit・SDKの処理を複製しません。Toolkit markupはSDK `src/toolkit/` が根拠です。

## 2. 採用タグ・選択表

既存CSSの後に追加します。新しい依存・buildは不要です。

```html
<link rel="stylesheet" href="../assets/css/example-shell.css">
<script src="../assets/js/example-shell.js" data-example="GAME-PINGPONG"
        data-layout="stack" defer></script>
```

`data-example`は**フォルダ名**。大文字、小文字、dot、underscore、hyphen、空白を扱います。catalog idとは別です。
bodyの元classを残して `shell-theme` を足すと本文も暗色になります。足さなければ本文は元テーマです。
`home-button.js`（HUB接続引継ぎを含む）と `device-slot.js` は消しません。旧homeは単独時のみシェルが隠します。
サイト機能は SDK v0.6.0 にあります。`node scripts/apply-site-kit.mjs` で toolkit 内蔵または同じ版の standalone に揃えます。shell 上部の報告ボタンがあるページでは `data-feedback-button="hidden"` で SDK 側の重複ボタンを抑えます。詳細は [SITE-KIT.md](SITE-KIT.md) を参照してください。

| ページ型 | mode | theme・追加の選択 |
|---|---|---|
| Bootstrapツール、文書型p5、教材 | `stack`（既定） | `shell-theme`。本文を通常フローに戻す。図表はframe |
| 接続欄＋ゲーム領域、split-screen | `stack` | `shell-theme shell-compact`。長い設定はdetails。左右の意味を保つ |
| viewportに描くcanvas、上端が空くHUD | `overlay` | 本文寸法を保持。操作でバー収納。既存テーマでも可 |
| 全画面楽器、上端に既存操作がある画面 | `dock` | 最初から右下「?」のみ。ORPHE-PIANOは元テーマ推奨 |

各モードの図（色付き部分がシェル、本文の描画処理は共通です）:

```mermaid
flowchart LR
 subgraph stack[stack · 文書]
  S1[固定バー / 余白を予約] --> S2[接続・本文] --> S3[canvas / 表] --> S4[footer]
 end
 subgraph overlay[overlay · 上に重ねる]
  O1[固定バー / 収納可能] -.重なる.-> O2[元のviewportとHUD]
  O2 --> O3[右下 ? / guide内に関連リンク]
 end
 subgraph dock[dock · 画面を保持]
  D1[元のviewport / 既存の上部操作] --> D2[右下 ? / guide内に関連リンク]
 end
 style S1 fill:#22e3ff,color:#04060f
 style O1 fill:#22e3ff,color:#04060f
 style D2 fill:#b6ff3c,color:#04060f
```

stackは76px（mobile64px）＋safe-areaを予約します。バー収納時も余白は変えません。
overlay/dockはpadding・overflow・高さを変えず、footerを本文に置きません。全リンクはguideにもあります。
stackのbodyはblock/height:auto/overflow-y:autoになります。bodyのflexが必要なアプリはdockを選びます。
:hasで最初の描画から高さを予約し、JS後はdata属性も使います。

オプション:

| 属性 / API | 用途 |
|---|---|
| `data-autohide="off"` | overlay/dockのcanvas操作・focus・idleによる収納を無効化。fullscreen/明示playは有効 |
| `data-play-selector="#quitBtn[style*='inline-block']"` | 既存のゲーム中UIだけが一致するselector。DDRの実装が例 |
| `data-shell-guide` | 既存buttonからguideを開く。inline onclickを足さない |
| `data-shell-notices` | シェルが内容を所有する接続状態枠。固定文や入力を中に入れない |
| `data-shell-needs-bluetooth` | 接続専用wrapperを非対応環境で隠す |
| `data-shell-playfield` | canvas以外のゲーム領域でauto-hide対象を明示 |
| `OrpheShell.play(true/false)` | 所有が許された開始/終了フック。例外を外に出さない |

```html
<button type="button" class="shell-button shell-primary" data-shell-guide>あそびかた / How to</button>
<div class="shell-notices" data-shell-notices></div>
```

slotがなくWeb Bluetooth非対応の場合、stackは案内を本文先頭に追加します。dockは「接続環境」からguideを開けます。
canvas操作/focus、操作後のpointer idle（2.4秒）は**収納の手がかり**で、開始・終了の判定ではありません。
明示playとselectorは全modeで利用できます。収納中も「?」が残ります。fullscreen中だけは全シェル非表示です。
ガイドを開いてもゲームは止まりません。元のdocument captureのキー処理まで遮断する保証はありません。

## 3. guide.json（v1）

`<EXAMPLE>/guide.json` にUTF-8 JSONを置きます。`Localized = {"ja": "…", "en": "…"}`。
本文はtextContent、HTML不可。`Item = {title?: Localized, text: Localized, icon?: string}`。

| キー | 内容 |
|---|---|
| `version` | `1` |
| `title`, `summary`, `placement` | Localized。見出し、一文説明、短い要件 |
| `needs` | Localized[]。台数・人数・追加条件 |
| `wear` | Item。確認できた装着・保持だけ |
| `steps`, `controls`, `troubleshooting` | Item[]。開始/終了、動作、困ったとき |
| `keyboard` | Localized。既存の操作、または実機が必要という説明 |
| `numbers` | Item[]。単位・初期値・読み方（ツール） |
| `audio` | trueなら音が出ないときの案内を追加 |
| `metricLabels` | 数値キー → Localized |
| `sources` | ローカルファイル・節・関数・catalog idの配列 |
| `connection` | 旧UIのみ `{ "kind":"optimistic-switch", "selector":".light-connect input" }` |

`icon`: `connect`, `light`, `tilt`, `step`, `stamp`, `jump`, `kick`, `punch`, `hand`, `shoe`, `foot`, `keyboard`。
すべてシェル内のSVG。未知の名前はconnectへ戻ります。装着方向・FWなど不明事項は報告の `TODO(owner)` に残します。
3パイロットのguideを参照し、文章をそのページの実装と照合します。
URL `lang=en`だけ英語、その他は日本語。切替はシェルだけを更新し、本文やhtmlのlangを変更しません。

ブラッシュアップで**新しく書く**本文は、言語ごとに要素を分けて `data-shell-only="ja"` / `data-shell-only="en"` を付けます。
シェルが `body[data-shell-lang]` を更新し、CSS だけで片方を隠します（スクリプトが読む元の要素には付けません。
元の要素の文言を変える必要があるときは、元の要素はそのまま残し、id・class・中身に手を入れないでください）。

```html
<p data-shell-only="ja">01 は左、02 は右。両方がつながると、3秒後に始まります。</p>
<p data-shell-only="en" lang="en">01 is left, 02 is right. The game starts three seconds after both connect.</p>
```

要素の種類（タグ名）は変えません。意味を足したいときは `role` を付けます（ガードは種類の変更を検出します）。

## 4. 共通クラスを使う

元のID/class/入力/handler/親サイズ参照を保持します。wrapperの追加が寸法を変える場合は先に比較します。

| class | 使い方 |
|---|---|
| `shell-page`, `shell-intro`, `shell-compact` | 最大1160pxの本文、導入、短い導入（body） |
| `shell-card`, `shell-device-slot` | 通常カード／接続label＋既存Toolkitの枠 |
| `shell-grid` | 280pxを目安に自動折返し。既存inline flexも上書きする明示指定 |
| `shell-kv` | dlの項目・値を2列。値はmono |
| `shell-stat` | strongが大きな数値、smallが単位・説明 |
| `shell-note`, `shell-actions` | 補足、折り返せる操作群 |
| `shell-canvas-frame`, `shell-scroll` | 図／表だけをスクロール。canvas寸法は変更しない |
| `shell-canvas-start` | 中央寄せで左が切れる固定幅canvasを左寄せ（frameに追加） |
| `shell-light-surface` | 明るい図表の背景・周辺文字。canvasをfilterで変えない |
| `shell-details` | 開閉する説明・数値表（details） |
| `shell-fixed-top` | 既存fixedヘッダーをバーの下へ。Bootstrapのfixed-topはstackで自動対応 |
| `shell-pin-action` | body直下の単一p5ボタンを画面下へ。MARIO/PINGPONGの絶対座標が画面外になる場合だけ |
| `shell-surface` | 元テーマのまま、utilityに必要な色変数を局所提供 |

```html
<div class="shell-grid">
  <section class="shell-device-slot"><label for="switch_ble0">01 を接続 / Connect 01</label><!-- 元のToolkit挿入先 --></section>
  <section class="shell-card"><dl class="shell-kv"><dt>Score</dt><dd>0</dd></dl></section>
</div>
<div class="shell-canvas-frame shell-light-surface" tabindex="0" role="region" aria-label="図。左右にスクロール / Diagram; scroll sideways"><!-- 元のcanvas親 --></div>
```

小さなbefore/after図:

```mermaid
flowchart LR
 subgraph before[Before]
  A[接続と数値が一列 / 固定幅] --> B[canvasが画面外へ]
 end
 subgraph after[After]
  C[shell-grid] --> D[shell-device-slot / label + 元の入力]
  C --> E[shell-card / shell-kv / shell-stat]
  D --> F[shell-canvas-frame / 図だけスクロール]
  E --> F
  F --> G[shell-note + shell-actions]
 end
 style C fill:#22e3ff,color:#04060f
 style F fill:#b6ff3c,color:#04060f
```

Bootstrap 5の同梱CSS/JS（5.1.3 / 5.2.x）を試験で確認しました。今回の対象にv4はありません。
テーマはform、table、card、navbar、modal、offcanvas、dropdown、alert、badge、range、Toolkit switchを扱います。
v4名のcustom-select/close/thead-lightもCSSで受けますが、v4ランタイム動作は未検証です。
Toolkitのクリック付きspanをbuttonに置換しません。アイコンのキーボード対応はSDK担当へ。

## 5. 実際に出た衝突と直し方

| 症状 / 例 | 共通側の対処 / laneの作業 |
|---|---|
| homeが二つ | home-buttonは残す。単独時に旧home非表示、HUBでは元メニュー維持 |
| 100vh、overflow:hidden、body:flex / drum, piano | dockで元の画面を保持。本文テーマはpianoでは保持 |
| p5のcanvasよりfooterが先に出る / RHYTHM, WORKSHOP | body直下へのcanvas/main追加だけを監視し、footerを末尾へ。subtree監視なし |
| dot入りフォルダで起動しない / FSR教材 | シェルのフォルダ名検証を修正済み |
| 900px / 400px固定canvasがはみ出す / MARIO, RHYTHM | 既存親へframe。p5既定mainなら空のmain frameをHTMLに用意。縮尺変更は禁止 |
| 左端が切れる / SHOOTING | frame + canvas-start。既存center CSSを明示解除 |
| 固定2列やmin-width / SPRINT, CALIBRATION | 既存の設定コンテナへshell-grid。対戦の左右やcanvas寸法は保つ |
| 白いゲージや暗い軸 / AIRWALKER, VISUALIZE, POSE | light-surfaceを選択。描画内の色が読めない場合は担当へ報告 |
| 明るいbg-primary/bg-warning + 白文字 / AIRWALKER | テーマでcard背景と文字の組を変更。色の意味は上端線に残す |
| Bootstrap modalや独自overlay | シェルバー1030、native dialogはtop layer。元のoverlayが1030未満ならplay selectorかdock |
| body直下のp5開始ボタンが画面外 / MARIO | shell-pin-actionをbodyに追加。複数ボタンには使わない |
| meta viewportなし / RHYTHM, TIME_SYNC, WORKSHOP | HTMLへviewportを追加。シェルはheadを書換えない |
| 元タブ全体が白い / FSR教材 | 元scriptが名前付きpopupを開いてbodyを隠す。試験はwindow.name=ORPHE-COREでpopup相当を確認。製品の隠し方は変更しない |
| camera拒否alertでbridge停止 / POSE | 実装課題を報告。試験用initでalertをログにして表示確認可。製品には入れない |

## 6. 許される変更／誘惑されても変更しないもの

HTMLの説明・label・aria・静的SVG、CSSの配置・色・focus、guide、READMEの使い方を編集できます。
README「作成情報」は触りません。scriptが順序・親子に依存しないと確認できた要素だけ移動できます。

| 誘惑 | 今回しない理由 |
|---|---|
| beginをawaitしてUI有効化を直す | 接続フロー変更 |
| PRONATIONの初期NORMAL・履歴・resizeを直す | データと描画の変更 |
| HURDLEのcanvas高さ計算、p5 windowResizedを足す | 描画寸法・入力座標の変更 |
| ピンポンの固定文字を縮める | canvas描画scriptの変更 |
| POSEのcamera alertやdeps.jsをその場で直す | 機能・依存の修正。別担当へ |
| ゲージ・Chartの色オプションを変更する | 表示scriptの変更。枠で改善できる範囲まで |
| 音声resume、新しいキー/タップ、pauseを追加する | 新しい入力・ライフサイクル |
| toolkit spanをbutton化、requestDeviceやgame関数をwrap | SDK契約変更／重複した計測 |
| 勝利文字・score DOMを観測して結果送信 | 正本でない。draw/RAFごとに送ってしまう |
| 全DOM MutationObserver、毎frame測定 | センサー更新・ゲームループへ負荷 |
| 既存scriptを整形、移動、inline化 | 不変性の証拠を壊す |

## 7. 1行の結果連携

所有範囲で明示的に許される場合だけ、終了確定後・リセット前の一度だけ通る枝に追加します。
既存行を一字も変更せず、変数・重複防止状態・条件を新設しません。

```js
try { window.OrpheSite && window.OrpheSite.result({ game: 'GAME-PINGPONG', outcome: 'finish', metrics: { leftScore, rightScore }, mode: '2p' }); } catch (_) {} // [site-kit]
```

GAME-PINGPONGは `sketch.js` の `gamestage = 2` 直後に実装済み。`showWinMessage()`は毎frameなので不可です。
開始/終了フックの編集が許される場合だけ、同じ形で `OrpheShell.play(true/false)` を追加できます。
このシェル担当のパイロットでは `[site-kit]` の1行以外のscriptを変更していません。
既存結果画面がないページだけ `OrpheShell.result({metrics, outcome, mode, onRetry})` を使用します。
有限の数値最大12項目、キーは英字開始32字以内。outcomeはfinish/win/lose/quit/timeout。modeは短い英数字ラベル。
独自の履歴・トラッカーは作りません。結果APIはkitも呼ぶので、同じ終了点で二重に呼ばないでください。

## 8. Play / HUB / 性能

playlistはcourse付きURLでだけ取得します。`{courses:[{id, stops:[{id, params?}]}]}`（Play担当のv1）を使用します。
iは0始まり。iが現在のcatalog idと違えば現在idを探し直します。次へにはcourse/i/langとstop.paramsを渡します。
未知course・ファイル不在時はcatalog順（internal/needs-fix/HUB除外）。`next`指定もcatalogにあるものだけ許可します。
playlistの最終stopはPlayに戻ります。任意URLや現在URLの自由入力を次へ伝播しません。
HUBはsame-origin親の `__orpheHub` のみ認識。バー/footerを非表示、既存homeを保持、Playリンクは親showMenuを呼びます。
optional `orphe:bluetooth` イベントは attempt/ok/cancelled/failedのみを読み、okは選択成功として扱います。

センサーDOMのobserver、RAF、computedStyle計測はありません。接続UI/指定selectorは最大1秒に1回、hidden文書は停止。
明示play中はsampling停止。slotも開いたguideもない場合は接続query自体を省略します。
body直下childListだけのobserverはp5の遅いmount用で、数値の更新を見ません。status文字が同じならDOMへ書きません。

## 9. 検証・トラブルシューティング

```sh
node scripts/check-syntax.mjs
node scripts/check-links.mjs
node scripts/guard/guard.mjs --base origin/develop EXAMPLE
node scripts/replay/compare.mjs --base origin/develop EXAMPLE
```

guard/replay未配置なら未実行として記録し、統合時に実行します。成功と読み替えません。

| 型 | 追加で確認すること |
|---|---|
| canvasゲーム | laptop初期表示、開始/終了/再戦/quit、元入力、idle復帰、HUD、音 |
| 対戦 | 左右と接続スロット保持、mobileで順序、結果overlay |
| 楽器・p5 | 音開始条件、遅延canvas mount、viewport変更、フル画面 |
| ツール | 未受信・単位、長い表、フォーム/SDK modal、外部機器の前提 |
| 教材 | inline scriptの完全保持、固定サイズ図のscroll、元の説明・出典 |

bridgeでJA/EN・guide開閉・desktop/mobileを撮り、画像とlogsを確認します。mobileは初回loadとresizeを分けます。
非対応相当: initSourceで `Object.defineProperty(navigator,'bluetooth',{value:undefined,configurable:true})`。
ガイドが出ない→タグの位置/example名/JSON versionを確認。JSON取得失敗でもREADME導線は残ります。
バーが重なる→CSSでz-indexを増殖せずdockかfixed-top。画面全体が横長→min-widthを持つ親とframeを確認。
Canvasの中だけ文字が切れる→シェルでは直せません。既存script担当へ。

報告には変更ファイル、mode/theme、出典、before/after画像名、全コマンドの結果、元からあるログ、実機未確認を記載します。
`TODO(owner)`に対応/確認FWと未確定事項、所有範囲外の課題を残します。scratch trialは削除します。
