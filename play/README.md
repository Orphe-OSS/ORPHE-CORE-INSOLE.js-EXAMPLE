# ORPHE Play

持っているセンサーの数から、短いコースや全ゲーム一覧を選ぶ入口です。ビルド不要の HTML / CSS / ES modules です。事実・画面・操作の検証記録は [REVIEW.md](REVIEW.md) を参照してください。

## 作成情報

| 項目 | 内容 |
|---|---|
| 作成者 | kikyu |
| 対応 FW | 未記入 |
| 前提にしている仕様 | このページはセンサーに直接接続しません。各 example の接続方式を使います。共有 API は `window.OrpheSite`、CORE の接続共有は既存 `HUB/` を使います。SDK は追加で読み込みません。 |

### 動作確認済み FW

| FW | デバイス | 確認者 | 確認日 |
|---|---|---|---|
| （未確認） | | | |

## 一覧の正本とコース

- `catalog.json` の ID / demo URL / 公開状態を正本にします。公開条件は `public` または `public-candidate`、`public_navigation !== hidden`、`type !== internal-test` です。
- `playlist.json` は schema 2 です。`devices[]` は持ち物の選択、`courses[]` はその持ち物で使うコースです。`course.device` と `course.id` は別の値です。
- `kind: "course"` は合計 10〜25 分の**編集上の試遊枠**、`kind: "catalogue"` は時間を指定しない全一覧です。時間は実測値・ゲーム制限時間・30 人全員の完了時間ではありません。接続、装着、交代は別に取ります。
- 既存の `core-1` / `core-2` / `insole` / `none` URL は引き続き使えます。ただし、コース内の順番・長さは変更しています。過去の `i` を新しい順番として信用せず、ゲーム側で現在の catalog ID も照合してください。
- `core-1` は 3 本 / 10 分、`core-2` は 3 本 / 11 分、`move-5` は 5 本 / 19 分、`versus` は 3 本 / 11 分、`classroom` は 3 本 / 11 分、`insole-1` は 2 本 / 10 分、`insole` は 3 本 / 11 分、`none` は 3 本 / 10 分です。
- `all-core` から公開対象の 24 ゲームすべてを開けます。`all-core-1` / `all-insole` / `all-none` は持ち物別の自由選択です。

### メタデータの読み方

`entries[id]` に日英のタイトル、短い説明、最初の画面で行う操作 `first`、デバイスなし操作 `controls`、根拠 `sources` を置きます。

- `requirements` の `min` / `max` はソース上の台数です。`min: null` は最少台数未確認。実機で確認したという意味ではありません。コードから読み取った INSOLE 1 枚の入力は `requirementNote` で通しプレイ未確認と表示します。
- `wear` は装着場所。裏付けがない場合は `unknown`。`space` は動きの種類です。必要面積は全ゲームで未確認（`spaceVerified: false`）です。
- `players: "unknown"` は人数未確認。コースで 1 個の CORE を使うピンポンは `players: "1"` とし、「ひとりで練習」を選ぶよう案内します。
- `noDeviceCheck`: `complete` はキーで開始から終了まで確認、`pointer` はマウス操作で確認、`sound` は音源の再生状態の確認・終了なし（聴感は未確認）、`partial` は入力のみ確認・終了未確認、`pending` は未確認。表示はこの区別を維持します。
- `verificationNote` は catalog と README の実機確認記録が一致しない場合の注記です。FW の確認済み表は変更していません。
- `hub` は `HUB/index.html` の 6 ゲームだけです。対応可否と、実機接続が維持できたかは別です。

## 開く・つぎへ・展示

通常モードでもゲームを同じページの dialog / iframe 内で開き、常に「コースへ」「つぎのゲームへ」を表示します。各ゲームの変更や共通 shell の完成を待たずに次へ進めます。通常モードには「単独で開く」リンクもあります。元の href と Ctrl / Cmd / Shift クリックも維持します。

リンクには `course=<id>&i=<zero-based index>&lang=ja|en` と `stop.params` を付けます。INSOLE 対応の既存ゲームには `device=insole|core` を渡します。ゲーム側の未実装の query は作りません。ゲーム内のモード（SOLO、VS、ひとりで練習）は画面で選びます。

`play/?kiosk=1&course=classroom&lang=ja` で展示モードです。

- CORE コースでは「接続を共有する」を選べます。通常はオフ、展示ではオン。最初に HUB の接続画面を開き、必要な 01 / 02 をつないでから上の「ゲームを開く」を押します。
- HUB の iframe と `window.__orpheHub.open()` / `showMenu()` を使います。対応外ゲームでは個別接続が必要です。持ち物を変えたときは HUB を閉じます。埋め込み時はメニューを選択コースのゲームに絞り、選択と上部の「つぎへ」を同期します。
- 展示では外部リンクと feedback を隠します。ブラウザをロックする機能ではありません。
- 自動戻りは初期状態オフ。有効にすると画面操作が 3 分ないとコースへ戻ります。センサーだけの入力は延長に数えません。
- 普通のゲームページ、埋め込みゲーム、HUB の実機接続、Bluefy での接続は今回未確認です。

## 進捗・言語・計測

- 訪問は `orphe.site.play.v1` に保存します。`visited[courseId][catalogId] = true` です。結果は `OrpheSite.history(resultKey)` がある場合だけ表示します。「開いた」は完了ではありません。
- リセットはそのコースの表示だけです。`hiddenResults[courseId][catalogId]` に結果の署名を保存し、Site Kit の履歴は削除しません。保存不可でもメモリ上で動作します。
- 言語は URL の `lang`、保存値、ja の順。ギャラリーと Play で同じ保存キーを使います。
- `shared.js` の `track()` は Site Kit 呼び出しの例外を吸収する薄いラッパーです。新しい分析基盤は実装していません。イベントはコース ID、stop ID、固定の選択値、件数の bucket のみ。検索文字列、名前、センサー情報は送りません。
- イベント: `play-course-select` / `play-stop-open` / `play-next` / `kiosk-on` / `gallery-filter` / `gallery-search` / `gallery-open`。言語変更・進捗リセット・接続共有・自動戻りも固定値だけで計測します。
- この worktree には `assets/js/site-kit.js` がまだありません。既存の `site-analytics.js` は維持しています。Kit 不在でもページは動きます。Kit 担当による loader の統合と本番送信確認は別途必要です。

## 検証

```sh
node play/check-playlist.mjs
node scripts/check-links.mjs
node scripts/check-syntax.mjs
python3 play/review-browser.py play/review-scenarios.json
```

最後のコマンドはオーナーが起動する render bridge (`127.0.0.1:4300`) を使います。結果・ログ・スクリーンショットは `.shots/`（git-ignored）に保存します。ブラウザや npm パッケージは追加しません。ゲームの入力試験は実機を偽装せず、画面の開始ボタンとキー / ポインター入力で行いました。`review-keyboard.json` と `review-extra-inputs.json` も同じ実行器で使えます。各 run の失敗時は終了コード 1、既存ゲームの console ログは個別に判断します。

## TODO(owner)

1. 実機確認に使う FW、確認者、確認日、台数、端末を決めてください。Play の FW 表には記入していません。
2. 30 人の授業に使う端末数、床の広さ、交代時間を現場で確かめてください。時間と配置は運営案です。
3. catalog と README の実機確認範囲の不一致、最少台数未確認の例を正本で整理してください。
4. Site Kit loader / data-page / resultKeys を統合してください。通常の単独ページの「つぎへ」は引き続き共通 shell の担当です。
5. ゲーム側の未解決事項、旧タイトル、外部フォントなど、担当外の発見は REVIEW.md の一覧を参照してください。
