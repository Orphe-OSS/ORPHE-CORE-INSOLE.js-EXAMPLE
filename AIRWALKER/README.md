# Air Walker

> **Status**: `public` — see [`docs/examples-catalog.md`](../../docs/examples-catalog.md) for the full audit.

Show steps, motion, and activity in a visual dashboard.

## 作成情報

| 項目 | 内容 |
|---|---|
| 作成者 | Tetsuaki Baba |
| 対応 FW | 未記入 |
| 前提にしている仕様 | 未記入 |

### 動作確認済み FW

| FW | デバイス | 確認者 | 確認日 |
|---|---|---|---|
| （未確認） | | | |

## このexampleで学べること

- Show steps, motion, and activity in a visual dashboard.

## 使うデータ

- 加速度 (`on('acc')`)
- 歩数 (`on('steps_number')` と加速度からの独自カウント)

## 必要なORPHE CORE数

- 1 台

## 想定読者

- クリエイティブコーダー・スポーツテック開発者

## 実機確認

- **未実機確認** — 静的検証 (パス・参照) のみ。BLE 接続後の挙動はオーナーレビュー待ち。

## 関連example

- (関連 example なし — `docs/examples-catalog.md` の Overlap Families を参照)

## 元データ

このREADMEは `examples/catalog.json` の `airwalker` エントリから自動生成された最小スケルトンです。手動で詳細・スクリーンショット・遊び方を加筆してください。

## 使い方 / How to use

1. 対応ブラウザ（Chrome / Edge のデスクトップ・Android、iOS は Bluefy）で開きます。
2. 01 のスイッチを入れ、ORPHE CORE を1台選びます。
3. CORE をつけた足を動かすと、受信したデータから活動量・歩数が更新されます。開始・終了ボタンはありません。
4. 「検出・換算の設定」で判定の割合・最短間隔・換算係数を調整できます。↻ は各項目の初期値へ戻します。設定と記録はこのブラウザに保存されます。
5. 「今日の記録・履歴」で記録を確認します。0 は初期表示、活動量の空欄は未表示です。保存済みの今日の記録がある場合は復元します。

Open the page in a supported browser and connect one ORPHE CORE with switch 01. Move the foot wearing the CORE to update activity and steps. There is no start or finish button. Open **Detection & conversion settings** for the threshold, minimum interval and conversion factors; ↻ restores a field’s default. **Today & history** shows records stored in this browser.

## 数値と保存について / Values and storage

- 歩数は加速度からの独自カウントです。実際の歩数と一致する保証はありません。
- 熱量と距離は、カウント数に係数を掛けた換算値です。単位表記は元のページの `cal` / `km` を保持しています。
- **「記録を消す」は `localStorage.clear()` を呼ぶため、同じサイトの他ページの保存データも消去します。** 確認ダイアログで取り消せます。
- 切断時は元の実装どおり案内を表示し、ページを再読み込みします。

Steps use this page’s own acceleration-based detector. Energy and distance are count-based estimates, not direct measurements. **Erase data calls `localStorage.clear()`, clearing saved data from other pages on the same origin too.** Cancel in the confirmation dialog to keep the data. Disconnection shows an alert and reloads the page.

根拠: `sketch.js` の加速度購読・`getCalorie` / `getDistance` / `saveWorkout` / `loadHistory`、`index.html` の設定値・`eraseTodayWorkout`。実機・FW確認の記録ではありません。
