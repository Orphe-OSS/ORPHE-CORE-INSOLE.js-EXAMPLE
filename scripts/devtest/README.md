# devtest — 実機テストの補助（ローカル専用）

ページを開いて、接続して、いつもどおり遊びます。接続・エラー・ゲーム結果は自動保存されます。見た目、音、操作感の OK / NG とメモだけ、必要に応じてパネルに入力します。**自動記録は実機合格の判定ではありません。**

```bash
python3 scripts/devtest/serve.py
# http://localhost:8080/__devtest/ でフォルダ名から探します。

python3 scripts/devtest/serve.py --port 8766 --site-preview
python3 scripts/devtest/serve.py --results-dir ~/Desktop/devtest-results
python3 scripts/devtest/serve.py --no-autosave
```

Python 3.9 以降の標準ライブラリだけで動きます。localhost のみで待ち受けます。既存のサーバーが使うポートは避けてください。終了は Ctrl+C です。

## 保存先と公開範囲

既定の保存先は **リポジトリ外の `~/orphe-devtest-results`** です。`--results-dir` もリポジトリ外を指定してください。機器名、FW、確認者、メモ、エラー内容、URLのqueryとreferrerを含むため、結果フォルダを公開しません。確認者の初期値は空欄です。以前入力した値がブラウザに残っている場合だけ復元します。

記録は localhost の devtest サーバーにだけ送ります。Site Kit の解析ペイロードには渡しません。`scripts/` は既存の `.github/workflows/pages.yml` で公開対象外です。example のHTMLファイルは変更せず、配信時だけスクリプトを差し込みます。

## 何が、いつ残るか

- **訪問ログ `visits.jsonl`**：HTMLを配信するたび、タイムゾーン付きローカル日時、path、query、referrerを1行追記します。未接続・エラー前でも残ります。これは配信の記録であり、プレイ完了ではありません。`--no-autosave` でも残ります。
- **`view-<session>.json`**：1回のページ表示につき1ファイルです。デバイス（接続試行を含む）、ページエラー、ゲーム結果のどれかがあれば、20秒ごと、`pagehide`、タブがhiddenになるときに更新します。接続成功時とゲーム結果の発生時にも保存します。ページ離脱時にゲーム側が後から出すquit結果も観測します。「保存」は同じファイルをすぐ更新します。リロードは別のページ表示になります。
- **heartbeat**：別スレッドのWorkerが5秒ごとに、直近のカウンター、性能値、メインスレッドの最終応答からの時間を送ります。フル記録がなくても同じファイルに `heartbeat-only` の痕跡を残します。フル記録のメモや結果を上書きしません。
- **終了時**：`sendBeacon` を使い、利用できない場合は `fetch(..., keepalive:true)` を使います。ブラウザの強制終了、OSの停止、長いバックグラウンド停止では最後の送信を保証できません。最後に受け取った記録と訪問ログが残ります。
- **`--no-autosave`**：自動スナップショットとheartbeatを止めます。「保存」と訪問ログは使えます。

保存はロック内で読み込み・更新し、一時ファイルに書き、`fsync` 後にatomic renameします。古い順序のスナップショットが後着しても新しい記録に戻りません。heartbeatには別の連番を使います。

## デバイスと結果

`OrpheCoreInsole.prototype.begin` を観測し、ページ独自UI・CoreToolkit・InsoleToolkitを同じ形式で記録します。既存の旧SDK対応も保持しています。

- BLE名、FW（`firmware.releaseDate`）、モード、役割、接続／切断／再接続、受信レート、SDKから通知された欠損、エラーを記録します。
- 種別はBLE名から決めます。`CR-2` / `CR-3` は ORPHE CORE、`INS…` は ORPHE INSOLE です。InsoleToolkitのプロファイル名だけでは判定しません。不明な名前は `?` のままです。
- SDKのsecondaryには機器名・FWが転送されません。devtestが動いているprimaryから、同じorigin・slotのローカル `BroadcastChannel` で補完します。親ページ内のprimaryも対象です。primaryをこのサーバーで開いていない場合、BroadcastChannelが使えない場合、15秒以上新しい情報がない場合は `metadataSource: unavailable` です。過去に取得した値には取得時刻が付きます。最新とみなしてFW表へ転記しません。
- ゲーム結果は `OrpheSite.history()` から、現在のページIDと一致し、ページを開いた時刻以降のものだけを集めます。履歴の上限で消えても、すでに観測した結果は保持します。Site Kit未読込、result未実装のページには結果はありません。共有localStorageにある他ページの結果は混ぜません。
- `startDebug` / `relayDebug` / `__adventure` / `hurdleDebug` / `pingpongDebug` / `UdonGame` があれば既存の内部値も記録します。

## 重さの読み方

毎回のスナップショットに、次の `performance` を保存します。

- `frameIntervalMs`：画面表示中のフレーム間隔 p50 / p95 / max（ms）とフレーム数。p50/p95は1ms幅の累積ヒストグラムで、2001ms以上は最終バケットです。maxは実測値です。非表示時間は除外します。
- `longTaskMs` / `longTaskCount` / `longTaskMaxMs`：Long Tasks APIで観測した長時間処理の累計・回数・最大時間。非対応ブラウザは `null` で、0と区別します。
- `timerDriftMs` / `timerDriftMaxMs`：2秒タイマーの遅延。背景タブの間引きと区別するためvisibilityも記録します。
- `heartbeat.staleMs`：Workerが最後にメインスレッドの更新を受けてからの時間。メインスレッドが止まっている間も増えます。ただしバックグラウンドの停止でも増えるため、フリーズの断定には使いません。

Workerもブラウザ／OS全体の停止には耐えません。すべてのフレームを配列保存せず、固定長ヒストグラムを使います。

## 一覧とレポート

`/__devtest/` は `catalog.json` とディレクトリ内の `index.html` を合わせた一覧です。非表示設定の例もフォルダ名で探せます。必要機材はcatalogの記載を使い、スキャンだけで見つかったページは未確認とします。

状態は「未訪問 / 開いた / 接続記録 / エラー / 結果 / 手動 OK・NG」です。接続・エラー・結果は過去の記録を含み、手動判定は最新のページ表示のものです。全手動項目が今回のOKになった場合だけ手動OKと表示します。前回から持ち越した判定を今回のOKにしません。

`/__devtest/report.html` はページ表示ごとの最新記録を表示します。メモ、機器別・ページのエラー、ゲーム結果、性能値、手動判定を確認できます。前回の手動判定は「前回の判定」と表示します。READMEのFW表への自動転記案は出しません。実際に試したFWと項目を確認して記載してください。PR用の集計表には機器名とメモを入れません。

## `--site-preview`

既定はOFFです。ONでは `<head>` の直後に Site Kit の `configure({enabled:true, analytics:false, ...})` をキューします。新しいSite Kitのローカル無効設定を解除し、フィードバックボタンと結果履歴を確認できます。HTMLや `assets/js/site-kit.js` は書き換えません。

このブランチの旧Site Kit（v1.0.0）は `configure` を無視しますが、もともとlocalhostでフィードバック・履歴が使え、解析通信は公式ホストだけなので同じ確認ができます。OFFは既存の旧Site Kitを無効化するオプションではありません。

## オフラインのテスト

```bash
python3 -m unittest discover -s scripts/devtest -p 'test_*.py' -v
node --test scripts/devtest/*.test.mjs
```

一時ディレクトリと合成デバイスだけを使用します。既定の結果フォルダを読みません。物理機器のFW適合、入力判定、実際の音や画面の合格を証明するテストではありません。
