# 更新の安全性 / Presentation-only update safety

旧29例を5laneに分け、**各例のコード保持・DOM保持・同じ入力による比較・代表実機試験**を重ねます。単独のPASSで動作全体を保証する方法ではありません。例本体、SDK、catalog、READMEのFW欄はこの作業で変更していません。

| 層 | 証拠と担当 |
|---|---|
| Scripts | `guard-scripts.mjs` が下記の基盤タグを除くHTML内script（src/相対順序/全属性/inline本体）、例内の全JS、到達する共有JS/importをbaseと比較。inline→外部化も失敗 |
| DOM | `guard-dom.mjs` が全既存id、class、要素種別、フォームname/value/初期値、canvas/audio/img、on*ハンドラとその種別、静的selectorの対象/順序、CSSとscriptの相対読み込み順を保持。同期scriptと既存DOMの前後関係、追加の重複idも検査 |
| Assets | `guard-assets.mjs` が既存例内ファイルと参照する共有資産の削除/改名、新しい第三者への読み込み・送信URLを検出。共有ファイルはlane単位で1回だけ報告します。動的ファイル名の取りこぼしを避けるため例内資産を丸ごと保護 |
| Same input | 別セッションの `scripts/replay/` が各例のbase/headへ同じ記録を流す。乱数/時刻/寸法を固定し、得点・位相・終了・入力回数、再接続/再試行を比較。本セッションではreplayを作成/実行していない |
| Real devices | [DEVICE-TEST-PLAN.md](DEVICE-TEST-PLAN.md) の約59分・CORE2台の共通経路試験。11代表ページ、特殊機材は追加試験。兄弟例に実機合格を転記しない |

## Reviewer commands

```sh
node --test scripts/guard/*.test.mjs scripts/audit/*.test.mjs
node scripts/guard/guard.mjs --base <lane-branch-point> --lane 1
# Or choose examples; each individual guard accepts the same options:
node scripts/guard/guard-scripts.mjs --base <git-ref> LIGHT GAME-PINGPONG
node scripts/guard/guard-dom.mjs --base <git-ref> LIGHT GAME-PINGPONG
node scripts/guard/guard-assets.mjs --base <git-ref> LIGHT GAME-PINGPONG
# Check marked hooks in another worktree (read only, including modern examples):
node scripts/guard/check-hooks.mjs <game-results-worktree> origin/develop
```

Node ≥22、追加依存なし。list省略は29例全部。**対象リポジトリのルートで実行します。** baseのgit object、head、`allow.json`は実行ディレクトリを基準に読みます。ガード本体が別worktreeにあっても、そのworktreeをheadと取り違えません。`--root <scratch-copy>` はheadだけを一時コピーに替えるテスト用です。出力冒頭のbase SHAとheadの絶対パスを確認してください。終了コードは0=違反なし（WAIVEDを含むので表も読む）、1=違反、2=実行/設定エラー。`guard.mjs` はPR用Markdown表とファイル/行/期待値/差分ハッシュを表示します。提出ではPRの分岐元を固定し、`--base HEAD` の自明な成功で代用しません。

## 基盤タグの許可リスト

唯一の定義は [`scripts/guard/sanctioned.json`](../scripts/guard/sanctioned.json) です。各項目の `comment` に、安全とみなす条件を記載しています。パスは表の文字列と完全一致が必要です。

| タグ | 自動許可する形 |
|---|---|
| Shell script | `src="../assets/js/example-shell.js"`、必須の `defer`、任意の `data-*` のみ。本体は空です |
| Shell CSS | `rel="stylesheet" href="../assets/css/example-shell.css"` の2属性のみです |
| SDK site | `https://cdn.jsdelivr.net/gh/Orphe-OSS/ORPHE-CORE-INSOLE.js@v0.6.0/dist/browser/orphe-core-insole-site.min.js`、必須の `defer`、任意の `data-*` のみ。本体は空です |
| 報告ボタン表示補助 | `src="../assets/js/site-feedback.js"`、必須の `defer`。SDK の公開 API を呼ぶ表示処理だけです |
| 例ごとの追加CSS | `rel="stylesheet" href="shell.css"` / `./shell.css` / `skins/extra.css` など。親ディレクトリ、絶対パス、URL、query/hashは許可しません |

基盤scriptは通常scriptの照合前に除きます。基盤エントリJSの内容は基盤側のレビュー対象です。例が使う既存globalやDOM契約を変更しないという前提であり、タグだけで実装の安全性を証明するものではありません。基盤JSから新しくimportした別JSまで自動許可することはありません。基盤CSSの追加は比較対象から外し、**既存CSSの削除・属性・既存scriptとの相対順序は保持**します。ネットワークの読み込み検査は基盤ファイルにも行います。

旧版 fixture の検証では、正確に `<script src="../assets/js/site-analytics.js"></script>` だったタグを、上記のsite-kitタグに1対1で置換できます。非基盤script列内の位置を維持し、既存DOM・CSSをまたがないことを検査します。legacyタグの単なる削除・追加、別属性を持つlegacyタグの置換、移動は許可しません。

似た別パス、`defer`なし、`async`や`type`などの追加属性、重複属性、inline本体を持つタグは対象外です。新しいinline scriptは、hookだけでも自動許可しません。

## 追加できるhook行

文字列・template・コメント内の空白と、改行位置が意味を変えるコードを守ります。CRLF/LF、リテラル外の行頭/行末空白、空行は許容します。一般的なprettify/minifyやトークン間の改行変更は許しません。それ以外は既存scriptへの**行単位の純追加**だけです。

```js
try { window.OrpheSite && OrpheSite.result({ game: "GAME-PINGPONG", outcome: "finish", metrics: { score: leftScore } }); } catch (_) {} // [site-kit]
try { window.OrpheSite && phase === 'play' && OrpheSite.result({ outcome: score > 0 ? 'win' : 'lose', metrics: { score }, mode }); } catch (_) {} // [site-kit]
try { window.OrpheShell && OrpheShell.play(true); } catch (_) {} // [shell]
```

- 1行に1つの `try { 式; } catch (_) {}`。catchは空です。既存の `catch (e) {}` / `catch {}` も認めます。
- 式は対象の存在確認（`window.OrpheSite &&` など）から始めます。呼び出し先はmarkerと一致する `OrpheSite.*` / `OrpheShell.*`（`window.`付きも可）だけです。`call` / `apply` / `bind` / `constructor` などへの迂回は不可です。
- 条件式、比較、算術、三項演算子、プロパティ・配列要素の読み取り、optional property、リテラル、配列、オブジェクト、省略プロパティ、読み取り専用のspreadを認めます。
- 代入（既存変数だけでなく新規変数にも不可）、`++` / `--`、`return` / `await` / `break` / `continue`、`new` / `delete`、関数定義、別関数の呼び出し、template式は認めません。catch/finallyへの処理追加も不可です。
- markerだけ付ける、既存行の置換、元のhookの編集は許可しません。正規表現のgrepではなく制限付きの式parserで構文木を調べ、さらにJS構文を検査します。
- 既存script内の独立した文を置ける場所に追加できます。unbraced if/else/while/for等の本体を奪う位置、式の途中、文字列・コメントの中、strict directiveを無効化する位置は失敗します。

`fixtures/results-hooks.json` は実際の58行を保持します。`check-hooks.mjs` は行の構文だけでなく、実ファイルのbaseに対する純追加かどうかも確認します。hookの実行回数、metricsが数値だけか、個人情報を送らないかは別途レビューします。

## FAILの読み方

scriptの照合は正規化した `src` またはinline本体のハッシュによるsequence alignmentです。未一致のinlineは、許可された行追加で説明できる場合に再照合します。曖昧な変更を勝手に同一scriptとはみなしません。

| 診断 | 確認する内容 |
|---|---|
| `removed` / `new script … unsanctioned` | 指定scriptの削除・追加です。後続タグの番号ずれではありません |
| `attributes/src changed` / `inline script … expected` | 対応するscriptの属性、読み込み先、既存コードが変わっています |
| `relative order changed: A ↔ B` | AとBの前後関係が逆転しています。挿入だけでは出ません |
| `crossed DOM anchor` | 照合した同期scriptと指定要素の実際の前後関係が変わりました。新しいwrapperや基盤scriptの挿入だけでは出ません |
| `DOM contract lost` | id/class/要素種別/フォーム値等の保持条件に合う要素がありません。表示変更として妥当でも自動PASSにはしません |
| `new third-party URL` | baseにない外部の読み込み・送信先です。`[shared assets]` 行は選択laneに共通する `assets/` の検査結果です |

外部URLとして調べるのはscript・stylesheet/preload/icon等のlink・画像・音声・動画・source・iframe等の読み込み属性、CSS `url()` / `@import`、JSの `fetch`、XHRの `open`、WebSocket、動的/静的import、Audio、p5のload系などの引数です。JSの静的な文字列定数・単純な連結も追います。SVG namespace、通常の `<a href>`、コメント、説明文、未消費のJSON内のURLは読み込みとみなしません。同じ読み込みをanalyticsからkitへ移しただけなら新URLにはなりません。共有ファイル内の新しいURLは例ごとに重複報告せず1回だけ報告します。`javascript:` / `data:text/html` の追加は別途拒否します。

例外は `scripts/guard/allow.json` の `{ "example", "file", "reason", "hash-of-diff" }`。reasonは具体的に10文字以上。診断に出るSHA-256は `JSON.stringify({file,before,after})`（本文の改行だけLF正規化、欠落はnull）のハッシュです。パッチの文脈行の変化で流用されないよう、対象ファイルのbase/head全文を結びます。**reviewerが正確な差分・理由・影響を承認した場合だけ**追加し、表はWAIVEDと表示します。1ファイルの全guard違反を対象とするため、その全差分をレビューします。共有資産の承認は `example: "[shared]"` を指定します。追加承認を自動で作るコマンドはありません。既存libraryのURL/版の更新やSDK変更をUIだけの更新に紛れ込ませません。

## Static analysisの境界・提出・rollback

DOMは依存なしのquote-aware scannerと静的selector照合です。動的式を実行しません。全id/class/controlを保守的に保持し、未対応の複雑selectorがあるHTMLの構造変更は失敗させます。実行時に組み立てるURL・スコープをまたぐ値・JSONからの動的な資産選択、scriptが作るDOM、CSS計測・可視性、別窓、カメラ、ネットワーク成功、無線挙動はこれだけでは証明できません。動的式/基準版の欠けた参照/既存重複idは生成台帳に残し、新しい違反と分けます。site-kit hookは一度だけの終了地点、数値だけのmetrics、機器名や入力自由文を送らないこともレビューします。

各laneは**1 PR**にまとめ、Markdown表、29例の該当replay結果、1440×900/390×844の画面、代表実機の実施範囲/未確認を添付します。ロールバックは**そのlane PRをrevert**。共有kitやSDKを同時に変えず、関連PRがある場合は順番と依存を明記します。基準版の既存不具合を見つけたら別の修正として扱い、表示変更のガード例外だけで隠しません。

## 最初の実差分での確認

`origin/develop` = `76ba953793dbe8ba704b8e037a21654984b57887` と、`feat/renewal-base` の3例を比較しました。修正前のCLIは別worktreeから起動してもガード自身のheadを読み、指定コマンドで誤って全PASSになりました。下表の「修正前」は `--root <ex-base>` で正しいheadを明示して再現した結果です。修正後は対象worktreeでそのまま起動できます。

```sh
cd <ex-base>
node <ex-guard>/scripts/guard/guard.mjs --base origin/develop LIGHT PRONATION GAME-PINGPONG
```

| Example | 修正前 Scripts / DOM / Assets | 修正後 Scripts / DOM / Assets |
|---|---|---|
| LIGHT | FAIL (6) / FAIL (1) / FAIL (1) | PASS / PASS / PASS |
| PRONATION | FAIL (9) / FAIL (2) / FAIL (1) | PASS / FAIL (1) / PASS |
| GAME-PINGPONG | FAIL (12) / FAIL (1) / FAIL (3) | PASS / PASS / PASS |
| 共有資産 | 各例に重複して報告 | PASS |

残る指摘はPRONATIONのbase 17行目の `<div class="container">` が `<main class="container shell-page">` へ変わった件です。これは正しい検出です。既存のclass・対象idは保持され、例のJSが参照するのはidであるため、main landmarkへの意味付けとして受け入れ可能と判断します。ただし本ガードの要素種別保持ルールに対する自動例外にはしません。`TODO(owner)`: この正確な差分をレビュー付き例外にするか、pilot側で元のdivを保持してください。`allow.json`は変更していません。

`feat/game-results` の58行・27ファイルは、hook構文と `origin/develop` からの純追加比較の両方でPASSです。3例の1440×900 / 390×844画面も確認しました。ページ全体の横はみ出しはありません。PRONATIONのp5 `millis` global名衝突警告（`PRONATION/utils.js` に同名関数）は範囲外の確認事項です。実機と同一入力replayはこのガード修正では実行していません。

## SDK v0.6.0 の配信移行

`sanctioned.json` の `sdkMigration` は、承認された v0.5.0 → v0.6.0 の SDK / toolkit URL と toolkit のサイト設定属性だけを同等と扱います。SDK の実行順、sync/defer/async/type、および example 本文は引き続き保護します。別版・別ホストは許可しません。新しい配信のタグがあるページでは旧ローカル kit/analytics を廃止できます。純粋なレポート集計は `scripts/` に残します。
