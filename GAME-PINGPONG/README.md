# Ping Pong Game

> **Status**: `public` — see [`docs/examples-catalog.md`](../../docs/examples-catalog.md) for the full audit.

Simple competitive game concept using ORPHE input.

## 作成情報

| 項目 | 内容 |
|---|---|
| 作成者 | Yuya Kikukawa（kiku） |
| 対応 FW | 未記入 |
| 前提にしている仕様 | 未記入 |

### 動作確認済み FW

| FW | デバイス | 確認者 | 確認日 |
|---|---|---|---|
| （未確認） | | | |

## あそびかた / How to

パソコンなどの大きい画面を使ってください。小さい画面ではゲーム内の固定文字が切れます。設定は折りたたみ欄から開けます。

1. 必要なら「ゲーム設定」で速度・パドルの大きさ・感度を調整します。
2. 01 に左プレイヤー、02 に右プレイヤーの ORPHE CORE を接続します。
3. **両方の角度データを受信すると、3秒のカウントダウンが自動で始まります。**
4. CORE の前後の傾きでパドルを上下に動かします。先に3点を取った方の勝ちです。
5. 勝敗が出たら ReGame でもう一度遊べます。

Use a larger screen, such as a laptop; fixed game text is clipped on small screens. Open the settings disclosure to adjust Game settings if needed. Connect the left player’s CORE as 01 and the right player’s as 02. A three-second countdown starts automatically when angle data arrives from both. Tilt to move your paddle; first to three wins. Press ReGame after the result to play again.

パドルのキーボード操作はありません。実機2台が必要です。切断時は接続待ちへ戻ります。上部の「あそびかた / How to」から接続・音声の対処方法を確認できます。

There are no keyboard paddle controls: two real devices are required. Disconnecting returns the game to connection waiting. How to contains connection and audio troubleshooting.

出典: `index.html` の接続処理・設定欄、`sketch.js` の `Paddle.update` / `beginGameCountdown` / `regame`。ガイドは `guide.json` にまとめています。

## このexampleで学べること

- Simple competitive game concept using ORPHE input.

## 使うデータ

- オイラー角 (euler)
- 加速度 (`on('converted_acc')`, 実Gスケール)

## 必要なORPHE CORE数

- 2 台

## 想定読者

- ゲームプレイヤー

## 実機確認

- **未実機確認** — 静的検証 (パス・参照) のみ。BLE 接続後の挙動はオーナーレビュー待ち。

## 既知の課題

- test.html broken local SDK path was fixed in PR #40

## 関連example

- (関連 example なし — `docs/examples-catalog.md` の Overlap Families を参照)

## 元データ

このREADMEは `examples/catalog.json` の `game-pingpong` エントリから自動生成された最小スケルトンです。手動で詳細・スクリーンショット・遊び方を加筆してください。
