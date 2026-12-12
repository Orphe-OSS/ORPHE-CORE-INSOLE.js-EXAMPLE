# Gesture Demo

> **Status**: `public` — see [`docs/examples-catalog.md`](../../docs/examples-catalog.md) for the full audit.

Starting point for gesture detection using ORPHE data.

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

- Starting point for gesture detection using ORPHE data.

## 使うデータ

- オイラー角 (euler)
- 換算済み加速度（converted_acc、G）
- 換算済みジャイロ（converted_gyro、°/s）

## 必要なORPHE CORE数

- 1 台

## 想定読者

- アプリ開発者・クリエイティブコーダー

## 実機確認

- **未実機確認** — 静的検証 (パス・参照) のみ。BLE 接続後の挙動はオーナーレビュー待ち。

## 関連example

- (関連 example なし — `docs/examples-catalog.md` の Overlap Families を参照)

## 元データ

このREADMEは `examples/catalog.json` の `gesture-demo` エントリから自動生成された最小スケルトンです。手動で詳細・スクリーンショット・遊び方を加筆してください。

## 使い方 / How to use

1. 対応ブラウザでページを開き、ORPHE CORE 1台を足に装着します。
2. 「01 CORE をつなぎます」のスイッチで選びます。
3. つま先・かかと・足踏みの動きを1つずつ試し、検出回数と表示を見比べます。
4. 受信値と直近10件の履歴は「受信値・検出履歴を見る」で開けます。Sound ON/OFF で検出音を切り替えます。
5. 終了するときは接続スイッチを切ります。ゲーム結果の記録はありません。

`?lang=en` で新しい案内を英語に切り替えます。既存スクリプトが生成する検出名・状態・履歴の言語は元のままです。接続前の IDLE や 0 は測定結果ではありません。

Wear one CORE on your foot, connect using switch 01, and try toe taps, heel taps and level-foot stomps. Open the sensor/history panel to inspect values and the ten most recent detections. Sound ON/OFF controls detection sounds. Disconnect to finish. `?lang=en` switches the new guidance to English; existing runtime labels retain their original language. This continuous tool does not record game results.

実装の根拠は `gesture-detector.js` の `setupOrpheCallbacks` と `GestureDetector` です。検出には、傾きだけでなく加速度のピークが必要です。接続時のモードとレンジは `index.html` の `buildCoreToolkit` の指定を使います。
