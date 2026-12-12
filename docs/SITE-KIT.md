# サイト機能 / Site features

計測・結果保存・報告画面の実装は **ORPHE-CORE-INSOLE.js v0.6.0** にあります。このリポジトリには複製しません。仕様の正本は SDK の [`docs/site-features.md`](https://github.com/Orphe-OSS/ORPHE-CORE-INSOLE.js/blob/v0.6.0/docs/site-features.md) です。リリース前は同じファイルのリリース候補を参照してください。

## ページへの追加

```sh
node scripts/bump-sdk.mjs v0.6.0
node scripts/apply-site-kit.mjs
node scripts/apply-site-kit.mjs --check
```

- toolkit を読み込むページ：そのタグに `data-page` を置きます。追加のサイトモジュールは不要です。
- その他：同じ版の `dist/browser/orphe-core-insole-site.min.js` を `defer` で読み込みます。
- ページ ID は既存値を維持します。`data-site`、`data-lang`、位置指定も引き継ぎます。
- shell 上部、gallery、Play に独自ボタンがある場合は `data-feedback-button="hidden"`。SDK の浮動・接続 UI ボタンを両方抑え、既存ボタンから `feedback.open()` を呼びます。
- standalone だけのページでは、表示用の `assets/js/site-feedback.js` が SDK の `feedback.show()` を呼びます。集計・保存・報告 UI は一切実装しません。canvas が画面を占める GAME-SUPER-BOXING / POSE / motion-basics では既存の操作欄にボタンを置き、同じ補助スクリプトから SDK の `feedback.open()` を呼びます。

```js
window.OrpheSite && OrpheSite.result({
  game: 'GAME-PINGPONG', outcome: 'finish', metrics: { score: 12, durationS: 63.2 }
});
window.OrpheSite && OrpheSite.feedback.open({ kind: 'bug' });
```

`track / result / history / stats / clearHistory / optOut / feedback.open / show / hide / isVisible` は引き続き使えます。ゲームの終了処理は変更しません。プレイ中は `hide()`、安全なメニュー・結果画面で `show()` を呼びます。`isVisible()` は SDK の浮動ボタンだけを表します。shell や toolkit のボタンの表示判定には使えません。

## 旧 kit との差

1. 公式ホストの SDK / examples のパス内だけで自動有効です。その他では UI・保存・イベント登録・通信がすべて無効です。ローカル試験は読み込み前の設定キューで `enabled:true, analytics:false` を指定します。
2. toolkit は内蔵、その他は standalone。両方の bundle が偶然読み込まれてもインスタンスは共有されます。
3. SDK の固定 `PAGE_IDS` 外は通信上 `other`、固定イベント外は `custom`、既知でない外部ドメインは `other`。ローカルの結果の game 名は維持します。このサイトのページ ID・操作名（`gallery-open`、`play-course-select` など）・結果の数値項目（`p1Score`、`reactionMs` など）は SDK の一覧に入っています。新しい名前を増やすときは、SDK の `src/toolkit/site/constants.ts` にも追加してください（追加するまでは `other` / `custom` に数えられ、数値項目はローカルにだけ残ります）。
4. 数値のローカル保存は従来どおりです。送信する数値項目は SDK の固定リストだけです。独自 buckets はローカル専用で、通信は固定区間です。mode と文字列 props は送りません。
5. 上限は 1 ロード 60 件のまま。1 秒以内の重複抑制から結果・接続イベントを除き、発生ごとに数えます。
6. `navigator.bluetooth.requestDevice` は監視・書き換えません。接続計測は toolkit 内で行い、成功は選択成功から接続成功へ変わります。standalone / 独自接続 UI の接続成否は自動計測しません。過去の接続率と単純比較できません。
7. 浮動ボタンは初期非表示。toolkit のヘッダーボタンはページに 1 つです。canvas/iframe との重なり、全画面、pointer lock、開いた modal では SDK が浮動ボタンを抑えます。
8. 報告画面は Shadow DOM 内の native dialog。旧 `.orphe-sk-*` を document から直接検索するコードは使えません。ユーザー操作は公開 API を使い、検証だけ shadowRoot を参照します。SDK はゲーム側の capture キー処理を止めないため、共通 shell が報告画面内のキー伝播だけを止めます。終了画面でのスペース入力が再開操作にならない旧動作を維持します。
9. 診断は URL・日時・ブラウザ・画面サイズ・生のエラーから、固定ページ名・分類・SDK 版・接続状態へ縮小。toolkit が取得済みのプロファイル・モード・数値の FW 版/日付を追加します。デバイス名・番号や自由形式の FW 名は含めません。
10. 送信時は Cookie / referrer を省き、リダイレクトを拒否します。opt-out と GPC は初回から適用。フォーム設定はファイル内 CONFIG ではなく `configureOrpheSite({feedback:{formUrl,endpoint}})` です。明示操作以外のフォーム送信はありません。
11. `track()` の boolean、`result()` の保存レコード / null、`push()` の委譲先の返り値は廃止され、いずれも undefined です。既存の呼び出しは返り値を利用していません。保存結果は `history()` から読みます。`enabled` / `configure()` と設定キューが追加されています。
12. 履歴は保存配列の順番ではなく日時の降順で読み、読み込む activity の型・件数も検証します。旧 `skipgc=t` を opt-out として扱い、`optOut(false)` はその値も消します。キューの opt-out は最初のページビューより先に適用します。
13. script の明示 `data-lang` / configure の lang が言語を固定します。auto では URL query、公式ルートの ja/en パス、保存言語、HTML 言語へフォールバックします。ページ ID 未指定時の公式ルートからの推定も変わるため、このサイトでは ID を明示しています。

履歴のキーと上限は同じです：`orphe.site.results.v1`（1 ゲーム 50 / 全体 500）、`orphe.site.activity.v1`（500 種類）、`orphe.site.optout`、`orphe.site.debug`。同じ origin の SDK サイトと共有します。保存できない場合はメモリに退避します。[記録](../stats/) では CSV 保存と消去、[設定](../privacy/) では送信停止ができます。

## 集計と検証

集計の純粋関数は `scripts/site-kit/aggregate.mjs`、CLI は `scripts/analytics-report.mjs` です。ブラウザーの実装には依存しません。

```sh
node scripts/analytics-report.mjs --fixture scripts/site-kit/fixtures/hits.json
# 実集計：GOATCOUNTER_TOKEN を環境から設定（read-only 統計権限）。ログへ出しません。
node scripts/analytics-report.mjs --start 2026-12-01T00:00:00Z --end 2026-12-12T00:00:00Z
node scripts/check-links.mjs
node scripts/check-syntax.mjs
node scripts/check-site-kit.mjs
# リリース前は SDK のローカル bundle を使用（リポジトリへコピー不要）
ORPHE_SITE_BUNDLE=/path/to/sdk/dist/browser/orphe-core-insole-site.min.js node scripts/check-site-kit.mjs
node scripts/site-kit/bridge.mjs --all
node scripts/site-kit/bridge-checks.mjs
node scripts/site-kit/bridge-collisions.mjs
```

bridge は実行ディレクトリを自動選択し、analytics:false で試験します。1440×900 / 390×844 の画像とログを `.shots/`、一覧を `.preview/fin-adopt-smoke.md` に保存します。実機接続・本番計測到達・フォーム投稿は別途確認が必要です。

## English

The SDK v0.6.0 toolkit owns analytics, local results and feedback. Pages without toolkit load the same-version standalone site bundle. Run `apply-site-kit.mjs` after adding a page; preserve existing page IDs. Existing page feedback buttons suppress both SDK entries with `data-feedback-button="hidden"`. The visibility adapter only calls the SDK's API.

Public APIs and storage keys remain compatible. Off-site pages are inert by default. Tests explicitly enable the module with analytics disabled. Fixed vocabularies limit transmitted page/event/metric names; custom local results remain available. Bluetooth events now come from toolkit connection code, not a browser API wrapper. Standalone does not automatically count connections. The feedback dialog is isolated in Shadow DOM. See the SDK contract for privacy, configuration and diagnostics.
