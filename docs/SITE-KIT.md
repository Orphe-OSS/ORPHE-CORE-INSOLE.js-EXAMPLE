# ORPHE Site Kit

共通の計測・プレイ結果・報告 UI です。依存ライブラリとビルドは不要です。SDK サイトにも `assets/js/site-kit.js` を**同じ内容のまま**コピーしてください。FW の動作やセンサーデータは変更しません。

## 読み込み

example のタグ（ディレクトリ名を `data-page` に指定）:

```html
<script src="../assets/js/site-kit.js" data-page="GAME-PINGPONG" defer></script>
```

ギャラリー:

```html
<script src="assets/js/site-kit.js" data-page="gallery" defer></script>
```

SDK 側の例（パスの深さに合わせて `src` を変更）:

```html
<script src="../assets/js/site-kit.js" data-page="sdk-start" data-site="sdk" defer></script>
```

`data-site="sdk"` または URL の `/ORPHE-CORE-INSOLE.js/` で SDK の報告先に切り替わります。それ以外は examples のリポジトリです。page/game/metric のイベント表記は小文字になります。SDK のページ名には `sdk-` を付け、examples と区別してください。example の `_` / `.` はタグ生成時に `-` にします。

```sh
node scripts/apply-site-kit.mjs          # gallery + catalog.json の58ページ
node scripts/apply-site-kit.mjs --check  # タグが非正規・不足・重複なら失敗
node scripts/check-site-kit.mjs          # 上記 + node --test
```

既存 `site-analytics.js` は kit を読み込む互換 shim です。両方が含まれても kit は一度だけ初期化します。defer の有無を問いません。新しいコードでは kit タグだけにしてください。ギャラリー・58ページの HTML はタグ1行だけを変更しています。

## ページから使う API

```js
// 終了処理で1回だけ呼ぶ。描画ループから呼ばない。
if (window.OrpheSite) {
  OrpheSite.result({
    game: 'GAME-PINGPONG', // 省略すると data-page
    outcome: 'finish',    // finish | win | lose | quit | timeout
    metrics: { score: 12, durationS: 63.2 }, // 有限数だけ。最大12項目
    mode: '2p',           // 任意の短い固定ラベル。外部には送らない
    buckets: { score: [0, 10, 20, 50, 100] } // 任意。昇順の境界
  });
}

window.OrpheSite && OrpheSite.track('tutorial-step', { step: 3 });
window.OrpheSite && OrpheSite.feedback.hide(); // プレイ開始時
window.OrpheSite && OrpheSite.feedback.show(); // 結果画面・メニュー復帰時
window.OrpheSite && OrpheSite.feedback.open({ kind: 'bug' });
var past = window.OrpheSite ? OrpheSite.history('GAME-PINGPONG') : [];
// past: newest first; {game, outcome, metrics, buckets, mode?, at: Unix milliseconds}
```

`result()` は保存した結果（無効な入力なら null）、`track()` は受理したかを返します。metrics の元のキー（例 `durationS`）はローカルに残り、イベントパスでは `durations` になります。`props` は最大8個の数値・booleanだけを直近の診断イベントとdebugに残し、外部計測やlocalStorageへは渡しません。自由文・識別子らしいキーは破棄します。例の `step: 3` はユーザーが報告を送るときの状況確認に使えます。

kit の前に呼ぶ場合:

```js
window.OrpheSite = window.OrpheSite || { q: [], push: function () { this.q.push([].slice.call(arguments)); } };
OrpheSite.push('track', 'tutorial-step', { step: 3 });
OrpheSite.push('result', { outcome: 'finish', metrics: { score: 12 } });
```

キューは最大60件を読みます。`feedback.open` / `feedback.hide` / `feedback.show` / `optOut` も `push()` で使えます。ゲームの終了検出は各ページの担当です。タグを付けただけではゲームの結果は記録されません。過去の独自ランキングも自動移行しません。

追加 API: `OrpheSite.lang`（ja/en）、`optOut()`（状態）、`optOut(true|false)`（変更）、`stats()`（ローカル集計）、`clearHistory()`（結果・利用回数を消去）、`feedback.isVisible()`。公開メソッドは例外をページへ出しません。

## イベントの約束

| 種類 | パス | 内容 |
|---|---|---|
| ページ表示 | `/examples/<page>` / `/sdk/<page>` | 固定ID。実URL・検索条件は送らない |
| ページ内操作 | `ev/<page>/<name>` | `[a-z0-9-]` の固定イベント名 |
| 3つの入口 | `door/<from-page>/<start\|play\|build>` | 同一originの start/play/develop へのリンク、または `data-door` |
| 外部リンク | `out/<page>/<host>` | HTTP(S) のホストだけ。パス・検索条件なし |
| Bluetooth | `ble/<page>/<attempt\|ok\|cancel\|fail>[/<error-name>]` | `requestDevice` の結果。NotFoundError は cancel |
| Bluetooth非対応 | `ble/<page>/unsupported` | 1ページ表示につき1回 |
| JavaScriptエラー | `err/<page>` | 件数だけ。本文や stack は送らない |
| プレイ結果 | `result/<game>/<outcome>` | ページから明示的に呼んだ結果 |
| 数値の分布 | `result/<game>/<metric>/<bucket>` | 区間ごとの件数 |
| 報告 | `feedback/<page>/<open\|github\|copy\|form>` | 操作だけ。報告文を計測に混ぜない |

全イベントは小文字。結果の `game` とタグの `data-page` は同じ名前を使ってください。イベントや mode、metric はコード中の定数とし、入力文・メール・デバイス名・番号を渡さないでください。デバイス番号らしい metric キーは破棄しますが、任意の数値が何を意味するかまでは kit は判定できません。

数値は半開区間です。12と19.9はともに `10-lt-20`（10以上20未満）。整数だけに見える `10-19` は使いません。既定の境界は `0, 1, 10, 20, 50, 100, 200, 500, 1000, 10000, 100000, 1000000`。最低未満は `lt-0`、最大以上は `1000000-plus`。負符号は `neg`、小数点は `p`。カスタム境界は昇順・最大24個です。無効なら既定に戻します。値は絶対値 `1e12` までです。

1ページロードで最大60 hits（表示・結果・診断を含む）。同一パスは1秒に1回まで。上限後もプレイ結果のローカル保存は続きます。複数の数値を送るほど上限に早く到達するため、必要な指標だけを選んでください。

## 送信とプライバシー

- 送信先は既存 `https://kikyu.goatcounter.com/count` だけ。`location.hostname === 'orphe-oss.github.io'` の場合のみ送信します。
- GoatCounter の公開 pixel API に `p/t/e/ns/r/rnd` を渡します。`t` も固定パス、`r` は空。credentials は omit、referrerPolicy は no-referrer。Cookie を使わず、URLの query/hash、ページタイトル、画面サイズ、センサー値を付けません。新しいグローバルは `OrpheSite` だけで、count.js は追加しません。
- `ns=true` を表示とイベントの両方に指定します。訪問者をまとめず、その都度の回数として数えるためです。GoatCounter API の `count` は通常は visitor 数ですが、この kit の新しいパスではセッションを作らないため hit 回数として読みます。以前の URL ベースの集計と直接比較しないでください。
- `orphe.site.optout` と `navigator.globalPrivacyControl === true` を最初の hit より前から尊重します。停止後も明示的な `result()` のローカル保存は継続します。送信停止中は利用状況のローカルカウンターも増やしません。設定変更前の送信は取り消せません。
- `?sitekit-debug=1` または `localStorage['orphe.site.debug']='1'` で、受理された hit を console と `OrpheSite.debug.hits` に出します。`sent` は送信を試みたことを表し、到達の証明ではありません。`optedOut` も記録します。localhost では外部送信ゼロ。**公式ホストでは debug も通常の送信条件に従います。**
- Web Bluetooth の監視はデバイス選択だけです。GATT接続やストリーミングの成功を表しません。元の引数・this・promise・解決値・例外をそのまま返します。変更不可の実装には介入しません。
- 報告用のエラー詳細はメモリに最大3件、stack は各3行まで。kit イベントは直近20件。送信操作までネットワークにも localStorage にも出しません。

| localStorage キー | 用途・上限 |
|---|---|
| `orphe.site.results.v1` | 新しい順の結果。1ゲーム50件・全体500件 |
| `orphe.site.activity.v1` | パスごとの回数。最大500種類 |
| `orphe.site.optout` | 計測停止の boolean |
| `orphe.site.debug` | デバッグの `1` |

両サイトは同じ origin の保存領域を共有します。quota・利用不可・壊れたJSONにはメモリへ退避し、ページを止めません。localStorage の読み書きはタブ間で原子的ではないので、同時に複数タブから保存した結果やカウンターが競合する場合があります。展示では1つのハブを使う運用を推奨します。ローカル記録は認証済みの競技成績ではありません。

## 報告 UI

ボタンの既定位置は右下です。home-button.js の既定の左上とは重なりません。

```html
<script src="../assets/js/site-kit.js" data-page="GAME-HURDLE" data-feedback-position="bottom-left" defer></script>
```

`top-left` / `top-right` / `bottom-left` / `bottom-right`、`data-feedback="off"` をタグ・body・htmlに設定できます。タグを優先します。`GAME-HURDLE` は右下のタイマーを避けて左下にしています。同じ隅に home-button が指定されている場合は左右を反転します。読み込み・resize・表示状態の変更時だけ操作部品と固定パネルの矩形を調べ、重なる場合はその上（上配置なら下）に移します。描画ループやスクロール中には走らせません。fullscreen では隠し、同一originの親ページに報告ボタンがあれば iframe 側は隠します。クロスoriginの親ページにはアクセスしません。

スタイルは `orphe-sk-` / `#orphe-sk-root` に限定します。viewport指定のない古いページでは**報告UIだけ**を実画面幅へ補正し、ゲームのレイアウトは変えません。キーボード focus trap、Esc、復帰先focus、44pxの操作領域、背景の inert、縮小モーション対応があります。初期言語の優先順位は `?lang` → html `data-lang` → ギャラリー保存設定 → html `lang` → ja。以後はhtmlの言語変更を監視し、ページの切り替え操作に追従します。

診断欄には page・query/hashを除いたURL・時刻・user agent・viewport・言語・script URLから検出できたSDK版・requestDevice結果・直近エラー・kitイベントが入ります。ユーザーが編集・削除できます。送信順は GitHub、コピー、設定されている場合だけフォームです。GitHubを開くだけでissueは作成されません。

GitHub 公式ドキュメントは上限超過時の414を説明していますが、固定の数値上限は公開していません。このkitはURL全体（percent-encoding後）を保守的に**2000 ASCII文字以内**に制限します。日本語・絵文字を壊さず本文を短縮し、短縮の案内を表示します。全文はコピーから取得できます。

`CONFIG` の2つの値だけでフォームを追加できます（現在は両方 null）:

```js
feedbackFormUrl: 'https://docs.google.com/forms/d/e/FORM_ID/viewform?usp=pp_url&entry.FIELD_ID={report}',
feedbackEndpoint: 'https://script.google.com/macros/s/DEPLOYMENT_ID/exec'
```

上は形式の例で、実在するIDではありません。フォームは作成したprefill URLの本文値を `{report}` に置き換えます。endpointには明示的な送信クリックで `text/plain;charset=UTF-8` のJSON `{kind, report}` をPOSTします。CORSで読めるJSON `{ "ok": true }` を成功応答にしてください。opaque応答や通信エラーは「未確認」と表示し、成功扱いしません。Apps Script側の実装・公開範囲・CORSは運営者の設定が必要です。送信テストは未実施です。

SDK側へkitをコピーするときは、同じサイトルートの `privacy/index.html` も用意してください。ダイアログのプライバシーリンクはscript URLから計算します。

## 数字を読む

[stats](../stats/index.html) はこのブラウザの利用回数と保持中の結果を表示し、CSV保存・消去ができます。結果の集計は保存上限内の結果から作るため、過去全件の数ではありません。[privacy](../privacy/index.html) で送信を止められます。

GoatCounter の集計を読むCLI（実APIはこの作業中に呼んでいません）:

```sh
# GOATCOUNTER_TOKEN は環境から渡す。ファイルや履歴にtokenを書かない。
node scripts/analytics-report.mjs --start 2026-12-01T00:00:00Z --end 2026-12-12T00:00:00Z
node scripts/analytics-report.mjs --json
# 認証・通信なしのfixture実行
node scripts/analytics-report.mjs --fixture scripts/site-kit/fixtures/hits.json
```

read-onlyの統計権限を持つtokenを使用します。省略時は直近7日、時刻をUTCの時間単位に切り下げます。`GET /api/v0/stats/hits` を limit=100、`exclude_paths` のIDでページ送りします。リクエスト間隔300ms、429は最大3回、各通信20秒まで。tokenをログに出さず、別ホストへのリダイレクトを拒否します。

表示・3つの入口・ok/attempt・プレイ数・結果別件数・数値分布・報告を開いた回数を出します。古いURL形式の集計は除外します。ライブAPIのrate limitや収集上限、opt-out、広告ブロッカー、ネットワーク不通で集計に欠けが出るので、厳密な利用者数や競技結果と扱わないでください。

## 検証

```sh
node scripts/check-links.mjs
node scripts/check-syntax.mjs
node scripts/check-site-kit.mjs
node scripts/site-kit/bridge.mjs        # gallery / Bootstrap / p5 / three.js / HUB / stats / privacy
node scripts/site-kit/bridge-checks.mjs # 320px・コピー・CSV・opt-out・GPC・iframe/fullscreen
node scripts/site-kit/bridge-collisions.mjs # 固定パネルとの衝突確認
node scripts/site-kit/bridge.mjs --all  # 全タグ対象 + stats/privacy、1440×900・390×844
```

bridgeの応答（ログ含む）と画像は `.shots/kit-*` に保存します。Bluetoothのキャンセルはページ側mockです。実機・Bluefy・Safari・Firefoxと本番集計への到達は別途確認が必要です。

参照した仕様:

- 既存送信先: `assets/js/site-analytics.js` の変更前の内容。
- ページ集合: `catalog.json` / README。SDK表示版: 各ページのscript URLだけから検出。
- home-button配置と親子関係: `assets/js/home-button.js` / `HUB/README.md` / `HUB/index.html`。
- デザイントークン: 指定されたSDK LPの `css/landing.css`。追加フォント・画像なし。
- [GoatCounter events](https://www.goatcounter.com/help/events)、[JS API](https://www.goatcounter.com/help/js)、[pixel API](https://www.goatcounter.com/help/pixel)、[JSON API](https://www.goatcounter.com/help/api)、[OpenAPI](https://www.goatcounter.com/api.json)、[count.js の no_session / ns 対応](https://github.com/arp242/goatcounter/blob/master/public/count.js)。
- [GitHub issue URLと414](https://docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/creating-an-issue#creating-an-issue-from-a-url-query)。

## 今回の確認結果と引き継ぎ

- `check-site-kit`: Nodeテスト21件、タグ59ページの正規化・再実行一致を確認。既存の `check-links` / `check-syntax` / `git diff --check` も通過。
- bridgeで全61ページを開き、60ページの1440×900・390×844の画像を確認。gallery、VISUALIZE（Bootstrap）、GAME-PINGPONG（p5）、GAME-HURDLE（three.js）、HUB、stats、privacyではダイアログも確認。
- 結果イベント・数値区間・模擬 NotFoundError・promise同一性・初回からのopt-out/GPC・保存容量不足・二重読み込み・日本語の長いissue URLを検証。追加のUI確認は320px、英語、Tab/逆方向Tab、Esc、編集した診断情報、clipboard失敗時の全文表示、CSVの内容、消去、iframe、fullscreen。逆方向TabとfullscreenはDOMイベント/状態による模擬です。
- 実デバイス・Safari・Firefox・Bluefy・本番GoatCounterへの到達・実tokenによるAPI取得は未確認。GitHubのissue作成やフォーム送信は行っていません。
- 実行ログ・画像は `.shots/`。`kit-contact-*.jpg` は全体の比較用、`kit-corrected-*` は配置調整後、`kit-check-*.json` は追加の操作結果です。

ボタンの重なりと対応:

| ページ | 観察・対応 |
|---|---|
| privacy | 320px幅の設定欄を避けるためtop-rightを指定。ヘッダーの操作部品も共通処理で回避 |
| GAME-HURDLE | 右下のタイマーを避けるため、タグでbottom-leftを指定 |
| GAME-SUPER-HURDLE / GAME-SUPER-START / GAME-SUPER-RELAY / GAME-SUPER-JUMP | モバイルのセンサー設定操作と重なったため、共通の矩形判定で上に移動。調整後は操作部品との交差なし |
| GAME-SUPER-ADVENTURE | モバイル下部の音・全画面・設定操作を同じ方法で回避 |
| GAME-SUPER-BOXING | 音量・下部リンクとの重なりを同じ方法で回避 |
| GAME-SUPER-PINGPONG | 衝突確認では操作部品との交差なし |
| HUB内iframe | 親のボタンだけを表示。親をhideした場合は子が表示され、fullscreenでは両方非表示 |

ページ側の既存問題（所有範囲外、変更していません）:

- `POSE`: `deps.js` 404、カメラ権限拒否、スクリーンショット取得が45秒でtimeout。通常動作の目視確認は完了していません。
- `p5.ORPHE.FSR_visualise_0327_submit/sketch.js:81`: `window.name` が `ORPHE-CORE` 以外だと別窓を開き、元ページのbodyをhiddenにします。最初の画像は白画面でした。名前付きウィンドウの条件をinitSourceで与えた追加確認ではページとダイアログを表示できました。p5の `midiToFreq` グローバル名衝突の既存ログもあります。bridge runnerはこの名前付き条件を再現します。
- `GAME-SPRINT-100M-VS` / `GAME-HURDLE-400M-VS` / `GAME-HURDLE-VS`: desktopで横幅超過を観察。
- `SENSOR-CALIBRATION` など一部の既存ページはモバイルで本文が縮小／幅超過するレイアウトです。example自身のCSSは変更していません。
- 多くの既存ページで bridge origin の `/favicon.ico` が404になります。新しいstats/privacyはdata URLアイコン指定でこの要求を出しません。kit由来のJS例外は確認されませんでした。

TODO(owner): フォームを使う場合の送信先とCORS設定、実デバイスと対象ブラウザでの確認、本番での計測到達確認。各ゲーム担当は終了箇所の `result()` とプレイ中の `feedback.hide()` / 終了後の `show()` を接続してください。SDK担当はkit本体とprivacy導線を反映してください。
