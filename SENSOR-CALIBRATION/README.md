# Sensor Calibration

> **Status**: `public` — see [`docs/examples-catalog.md`](../../docs/examples-catalog.md) for the full audit.

Record and inspect sensor data for calibration workflows.

## 作成情報

| 項目 | 内容 |
|---|---|
| 作成者 | Yuya Kikukawa（kikyu） |
| 対応 FW | 未記入 |
| 前提にしている仕様 | 未記入 |

### 動作確認済み FW

| FW | デバイス | 確認者 | 確認日 |
|---|---|---|---|
| （未確認） | | | |

## このexampleで学べること

- Record and inspect sensor data for calibration workflows.

## 使うデータ

- 加速度 (converted_acc, 実Gスケール)
- ジャイロ (gyro)
- オイラー角 (euler)
- 歩行 (gait)

## 必要なORPHE CORE数

- 1 台

## 想定読者

- 研究者・解析者・デバッグ

## 実機確認

- **未実機確認** — 静的検証 (パス・参照) のみ。BLE 接続後の挙動はオーナーレビュー待ち。

## 関連example

- (関連 example なし — `docs/examples-catalog.md` の Overlap Families を参照)

## 元データ

このREADMEは `examples/catalog.json` の `sensor-calibration` エントリから自動生成された最小スケルトンです。手動で詳細・スクリーンショット・遊び方を加筆してください。

## 使い方 / How to use

1. 上部の ORPHE CORE スイッチで1台を接続します。
2. 「記録の設定」で実際の装着位置と記録時間を確認します。
3. 動作ボタンを押し、1秒のカウントダウン後、REC 表示中に動きます。初期設定では1秒で記録を終えます。
4. 記録一覧で件数を確認し、JSONで書き出します。記録はこのブラウザの localStorage に保存されます。

Connect one CORE, check the placement and duration, then press a movement button. Move after the one-second countdown while REC is shown. Recording stops automatically; the default duration is one second. Review the list and export JSON. Records are kept in this browser’s localStorage.

接続中のレンジ変更は機器への書込みを伴います。画面の「使い方」で手順を確認できます。狭い画面ではグラフの枠内を横にスクロールします。

Range changes while connected write settings to the device. Open How to for instructions; graphs scroll within their frame on narrow screens.

根拠: `recorder.js` の `CONFIG`、`startRecording`、`saveRecordings`、`applySensorRange`。画面更新・接続・記録処理は変更していません。
