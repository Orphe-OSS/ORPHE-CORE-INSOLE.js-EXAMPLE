# ORPHE Play

デバイスから遊びを選ぶ入口です。`catalog.json` を正本として、`playlist.json` にコースの順番・操作の補足だけを持ちます。HTML / CSS / ES modules をそのまま配信します。ビルド・追加依存はありません。

## 作成情報

| 項目 | 内容 |
|---|---|
| 作成者 | kikyu |
| 対応 FW | 未記入 |
| 前提にしている仕様 | このページはセンサーに直接接続しません。各 example の接続方式を使います。共有 API は `window.OrpheSite`、CORE 2 個の接続共有は既存 `HUB/` を使います。SDK は追加で読み込みません。 |

### 動作確認済み FW

| FW | デバイス | 確認者 | 確認日 |
|---|---|---|---|
| （未確認） | | | |

## コースと shell の受け渡し

- `playlist.json` の `courses[].id` は `core-1` / `core-2` / `insole` / `none`。
- `courses[].stops[]` の配列順が遊ぶ順番です。`id` は必ず `catalog.entries[].id` に対応します。
- `i` は **0 始まり**です。リンクは example の `links.demo` に `?course=<id>&i=<index>&lang=ja|en` と `stop.params` を追加します。
- `stop.params.device` は現在のゲームで実装済みのセンサー選択パラメータです。`slot0/slot1` は使いません。
- shell は現在の `course` と `i` を検証し、`stops[i+1].id` から次の catalog entry を引きます。現在ページの catalog ID が `stops[i].id` と一致することも確認してください。最後は `play/?course=<id>&lang=<lang>` に戻します。
- 通常のリンクはゲームへ直接移動します。ゲーム側の「つぎへ」は shell 担当の実装が必要です。この worktree では `assets/js/home-button.js` を変更していません。
- shell が course 側の訪問も更新する場合は、以下の保存形の `visited[courseId][catalogId] = true` をマージできます。結果だけでも Play のチェックマークは付きます。
- 公開判定は `status` が `public` / `public-candidate`、`public_navigation !== hidden`、`type !== internal-test`。gallery の `?all=1` のみ非公開項目も表示します。

### stop のフィールド

| フィールド | 内容 |
|---|---|
| `id` | catalog の ID |
| `minutes` | **編集上の体験時間の目安**。準備を除いた試遊の時間枠であり、実測値やゲームの制限時間ではありません |
| `wear` | `shoe`, `hand`, `insole`, `shoe-or-hand`, `shoe-or-thigh`, `none`, `unknown` |
| `space` | `standing`, `stepping`, `jumping`, `seated`, `swinging`, `kicking`, `screen`, `unknown`。その場で動く目安で、必要面積の保証ではありません |
| `players` | 人数の表示用ラベル。`core-1` のピンポン練習は 1 人に限定します |
| `modes` | そのコースで使う入力。`core`, `insole`, `keyboard`, `touch`, `pointer` |
| `params` | 既存 example が読むクエリ。コース・言語パラメータと合成します |

`entries[id]` は日英の短い説明、入力の根拠 `sources`、最少/最大台数 `requirements`、HUB 対応、画像の上書き、結果の照会キーを持ちます。`resultKeys` はディレクトリ名（例 `UDON` / `GAME-SUPER-START`）を優先し、catalog ID を代替として使います。

## 進捗と Site Kit

- **訪問**は `orphe.site.play.v1` に保存します。cookie・ネットワーク送信はありません。保存不可ならメモリ上で動きます。
- **プレイ済み**は `OrpheSite.history(key)` の結果があるときだけ表示します。結果を創作しません。
- **ベスト**は `finish` / `win` / `lose` の `metrics.score` の最大値を **mode 別**に表示します。時間・距離などは大小どちらが良いかを推測しません。score がなければ「プレイ記録あり」です。
- リセットはコース単位です。既存の Site Kit 履歴は削除せず、現在の結果の数値・モード・時刻の署名を保存して表示対象から外します。新しい結果は表示されます。時刻のない同一結果が履歴上限で入れ替わる場合は区別できません。
- 保存形: `{ visited: { [courseId]: { [id]: true } }, hiddenResults: { [courseId]: { [id]: [signature] } } }`。
- `history`, `feedback.open/hide` はすべて例外を吸収します。Kit がないときにも回遊でき、報告ボタンには準備中のメッセージが出ます。
- 所有範囲の指示どおり `site-analytics.js` の既存タグを維持し、Play にも同じ相対参照を置いています。**この worktree に `site-kit.js` はまだありません。** loader の差し替え・新しい `data-page` の登録は Kit 担当と統合してください。ページビューや報告フォームを別実装していません。
- `shared.js` はこの担当範囲内でのみ共有します。`assets/js/` を編集できないため、サイト全体の共有ファイルへは移していません。

## 展示モード

`play/?kiosk=1&course=core-2&lang=ja`。大きなタイルとモーダル内の「つぎへ」で回遊します。

- 初回の HUB 対応ゲームは HUB の接続画面を開きます。接続したら上部の「ゲームを開く」を押します。
- 既存 `window.__orpheHub.open()` / `showMenu()` を利用し、HUB の iframe を維持します。非対応ゲームへ移っても HUB 自体を破棄しません。別のデバイスコースを選ぶと HUB は閉じます（INSOLE と CORE のスロット競合を避けます）。
- 対応する 6 ゲームは `HUB/index.html` の `GAMES` と一致します。通常の「つなぎっぱなしで遊ぶ」は既存 HUB のメニューへ移動します。
- 外部リンクとフィードバックは展示画面で隠します。埋め込み内の外部リンクも非表示・クリック抑止します。ゲームのホームリンクはこのコースへ戻します。ブラウザそのものをロックする機能ではありません。
- 自動戻りは初期状態 **オフ**。有効にすると画面のキー/ポインター操作が 3 分ない場合に戻ります。センサー入力は延長に使わないため、センサーだけの長いプレイではオフのままにしてください。
- iframe 内の元ゲームの言語・アクセシビリティ・画面の大きさは各 example の実装に依存します。

## デバイスなしの根拠

| ID | 操作 | 根拠 |
|---|---|---|
| `udon` | F / J / Space、タップ | `UDON/README.md`「遊び方」 |
| `game-super-start` | Space | `GAME-SUPER-START/README.md`「遊び方」の操作表 |
| `game-super-relay` | Space 押す/離す、Enter | `GAME-SUPER-RELAY/README.md`「遊び方」 |
| `game-super-adventure` | ← / → / Space、左右タッチ | `GAME-SUPER-ADVENTURE/README.md`「遊び方」 |
| `game-super-pingpong` | W/S、↑/↓、ドラッグ | `GAME-SUPER-PINGPONG/README.md`「あそびかた」 |
| `game-super-hurdle` | SOLO ← / → | `GAME-SUPER-HURDLE/README.md`「必要なORPHE CORE数」、既存ページの KEYBOARD 表示 |
| `game-ddr` | 4 方向矢印キー | `GAME-DDR/README.md`「Keyboard Controls」「Gameplay」 |
| `drum-test` | 小文字 a からのキーで発音 | `drum_test/scripts.js:197` の `keyPressed` → `playSound`。接続条件なし |
| `game-super-jump` | ← 長押し、→ / Space、タッチ | `GAME-SUPER-JUMP/README.md`「遊び方」 |
| `game-super-boxing` | F / J ほかキーボード | `GAME-SUPER-BOXING/README.md` 冒頭・「遊び方」 |
| `game-pk` | ドラッグ・リリース | `GAME-PK/README.md` 冒頭、`game_3d.js` の pointer イベント |
| `game-shooting` | ← / → / M、Space 再開 | `GAME-SHOOTING/README.md`「Controls」、`sketch.js:33–40` |
| `game-shooting2` | 矢印 / Space | `GAME-SHOOTING2/README.md`「操作の考え方」 |

「keyboard fallback may be useful for screen/layout checks」のみのハードル派生例は、デバイスなしコースへは入れていません。シミュレータ専用ページもゲーム扱いにしていません。

## 他の事実の根拠

- 実機確認の表示・難易度・公開状態: **catalog.json のみ**。`device-verified-connect-stream` は「接続・受信を実機確認」、`owner-real-device-check` / `real-device-validated` は「実機確認済み」、その他は「実機確認待ち」。README の日付や FW は転載していません。
- 1 個/1 枚でも動く UDON、1 個の ADVENTURE / SUPER-JUMP、1 個の SUPER-PINGPONG 練習: 各 README の遊び方・必要台数。
- 靴/手への装着、人数、移動: 各 README（`entries[id].sources`）。drum は `drum_test/index.html`、MOVEYOURFEET の 10 秒は `MOVEYOURFEET/index.html`。
- ブラウザ: 共有ブリーフ、ルート README、LP 参照の `scripts/landing/content.js`。充電は `GAME-BOXING/README.md` の接続トラブル、Bluetooth とキーのフォーカスは `GAME-DDR/README.md` の Troubleshooting。
- 配色・書体スタック: 指定された landing.css のトークン。フォント/CDN は追加していません。
- 追加画像: render bridge で撮った既存ページ。640 × 400 JPEG、すべて 200 KB 以下。動きを減らす設定では既存の GIF 2 点も静止画に切り替えます。`_thumbnails/play-*.jpg`。

## 検証

```sh
node play/check-playlist.mjs
node scripts/check-links.mjs
node scripts/check-syntax.mjs
```

ブラウザ検証は `.shots/*-review.json` と `.shots/after-*.png` / `.jpg` に記録しています。Kit の履歴・フィードバックは契約に合わせた stub で確認しています。実機・GoatCounter 本番送信・各ゲーム全体のアクセシビリティ・旧 Safari / Firefox 実機は未確認です。

## TODO(owner) / 統合時に確認すること

1. Kit の読み込みを統合し、`PLAY` と gallery の data-page、ゲームの `resultKeys` を合わせてください。score 以外のベストを表示するなら、各ゲームの指標名と評価方向を決めてください。
2. 通常モードの「つぎのゲームへ」を shell 側で接続してください。新しい i へ移ったときの visited 更新も上記の形に合わせてください。
3. 実機接続・連続切り替え・全ゲームの通しプレイの確認者、使用 FW、確認日を別担当の記録に残してください。このページは FW を仮定していません。
4. `GAME-PINGPONG` と `GAME-SHOOTING` は装着位置・必要な空間の明記を見つけられませんでした。ページには未確認と表示しています。
5. 台数の表現、試遊時間の目安、コース順は編集上の提案です。体験会で長さと負荷を見て調整してください。
6. カタログ変更案: UDON / SUPER-ADVENTURE / SUPER-JUMP / SUPER-PINGPONG の `device_count:2` は最少台数を表していません。最少/最大台数と入力モードを正式フィールドに分けると追加メタデータが不要になります。上表のデバイスなしモードも正式化できます。
7. カタログ変更案: UDON や SUPER-PINGPONG には README に実機確認の経緯がありますが catalog は pending。反対に PK / SHOOTING / SHOOTING2 と旧ハードル派生例には catalog の確認済みと README の未確認が混在します。オーナーの現在の確認範囲を正本にそろえてください。
8. 既存 `GAME-SUPER-JUMP/README.md` の三段跳び判定、`GAME-SUPER-BOXING/README.md` の防御判定の未解決事項はゲーム担当へ。この画面にも短い注記を出しています。
9. 既存の READY / LOADING 画面を写したサムネイルが複数残っています。実機のプレイ中の写真・スクリーンショットがあると、さらに内容を伝えやすくなります。
