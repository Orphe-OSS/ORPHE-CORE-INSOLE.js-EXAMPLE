# 更新の安全性 / Presentation-only update safety

旧29例を5laneに分け、**各例のコード保持・DOM保持・同じ入力による比較・代表実機試験**を重ねます。単独のPASSで動作全体を保証する方法ではありません。例本体、SDK、catalog、READMEのFW欄はこの作業で変更していません。

| 層 | 証拠と担当 |
|---|---|
| Scripts | `guard-scripts.mjs` がHTML内の全script（src/順序/全属性/inline本体）、例内の全JS、到達する共有JS/importをbaseと比較。inline→外部化も失敗 |
| DOM | `guard-dom.mjs` が全既存id、class、要素種別、フォームname/value/初期値、canvas/audio/img、on*ハンドラとその種別、静的selectorの対象/順序、CSSとscriptの相対読み込み順を保持。同期scriptと既存DOMの前後関係、追加の重複idも検査 |
| Assets | `guard-assets.mjs` が既存例内ファイルと参照する共有資産の削除/改名、新しい第三者URLを検出。動的ファイル名の取りこぼしを避けるため例内資産を丸ごと保護 |
| Same input | 別セッションの `scripts/replay/` が各例のbase/headへ同じ記録を流す。乱数/時刻/寸法を固定し、得点・位相・終了・入力回数、再接続/再試行を比較。本セッションではreplayを作成/実行していない |
| Real devices | [DEVICE-TEST-PLAN.md](DEVICE-TEST-PLAN.md) の約59分・CORE2台の共通経路試験。11代表ページ、特殊機材は追加試験。兄弟例に実機合格を転記しない |

## Reviewer commands

```sh
node --test scripts/guard/*.test.mjs scripts/audit/*.test.mjs
node scripts/audit/inventory.mjs
node scripts/guard/guard.mjs --base <lane-branch-point> --lane 1
# Or choose examples; each individual guard accepts the same options:
node scripts/guard/guard-scripts.mjs --base <git-ref> LIGHT GAME-PINGPONG
node scripts/guard/guard-dom.mjs --base <git-ref> LIGHT GAME-PINGPONG
node scripts/guard/guard-assets.mjs --base <git-ref> LIGHT GAME-PINGPONG
```

Node ≥22、追加依存なし。list省略は29例全部。`--root <scratch-copy>` はheadを一時コピーに替えるテスト用で、baseはこのリポジトリのgit objectから読みます。終了コードは0=違反なし（WAIVEDを含むので表も読む）、1=違反、2=実行/設定エラー。`guard.mjs` はPR用Markdown表とファイル/行/期待値/差分ハッシュを表示します。提出ではPRの分岐元を固定し、`--base HEAD` の自明な成功で代用しません。

## 許せる差分とレビュー付き例外

文字列・template・コメント内の空白と、改行位置が意味を変えるコードを守ります。CRLF/LF、リテラル外の行頭/行末空白、空行は許容します。一般的なprettify/minifyやトークン間の改行変更は許しません。その他は同一コードに対する**純追加**で、次の狭い書式だけを自動許容します。

```js
try { window.OrpheSite && window.OrpheSite.result({ game: "GAME-PINGPONG", outcome: "finish", metrics: { score: leftScore } }); } catch (e) {} // [site-kit]
try { window.OrpheShell && window.OrpheShell.init({ page: "GAME-PINGPONG" }); } catch (e) {} // [shell]
```

OrpheShellはガードの予約呼出名であり、このリポジトリに実装があるという意味ではありません。1行1文、空catch、限定メソッド/読み取り専用の引数のみ。代入・関数呼出し・template式を引数に入れる、markerだけ貼る、既存行をmarker付きで置換する、unbraced ifの本体を奪う、strict directiveを無効化する変更は失敗します。hookだけの新inline scriptは許可します。新external loader（site-kitを含む）は自動許可しません。既存scriptの削除/入替にもレビュー付き例外が必要です。

例外は `scripts/guard/allow.json` の `{ "example", "file", "reason", "hash-of-diff" }`。reasonは具体的に10文字以上。診断に出るSHA-256は `JSON.stringify({file,before,after})`（本文の改行だけLF正規化、欠落はnull）のハッシュです。パッチの文脈行の変化で流用されないよう、対象ファイルのbase/head全文を結びます。**reviewerが正確な差分・理由・影響を承認した場合だけ**追加し、表はWAIVEDと表示します。1ファイルの全guard違反を対象とするため、その全差分をレビューします。追加承認を自動で作るコマンドはありません。既存libraryのURL/版の更新やSDK変更をUIだけの更新に紛れ込ませません。

## Static analysisの境界・提出・rollback

DOMは依存なしのquote-aware scannerと静的selector照合です。動的式を実行しません。全id/class/controlを保守的に保持し、未対応の複雑selectorがあるHTMLの構造変更は失敗させます。scriptが作るDOM、動的import、CSS計測・可視性、別窓、カメラ、ネットワーク成功、無線挙動はこれだけでは証明できません。動的式/基準版の欠けた参照/既存重複idは生成台帳に残し、新しい違反と分けます。site-kit hookは一度だけの終了地点、数値だけのmetrics、機器名や入力自由文を送らないこともレビューします。

各laneは**1 PR**にまとめ、Markdown表、29例の該当replay結果、1440×900/390×844の画面、代表実機の実施範囲/未確認を添付します。ロールバックは**そのlane PRをrevert**。共有kitやSDKを同時に変えず、関連PRがある場合は順番と依存を明記します。基準版の既存不具合を見つけたら別の修正として扱い、表示変更のガード例外だけで隠しません。
