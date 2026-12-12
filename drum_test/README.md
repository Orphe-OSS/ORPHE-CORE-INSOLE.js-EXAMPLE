# Drum Game

> **Status**: `public` — see [`docs/examples-catalog.md`](../../docs/examples-catalog.md) for the full audit.

Sound interaction driven by body motion.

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

## あそびかた

1. 01・02 のスイッチから、別々の ORPHE CORE を2台接続します。
2. 足や手で CORE を動かします。前後・左右・上下の動きと、傾きや向きによって音が変わります。
3. 無理のない範囲で、ゆっくり動きを繰り返して音と模様を楽しみます。開始ボタン、制限時間、結果画面はありません。

**機器なしで試す:** パソコンで小文字の **a〜q** を押すと、17種類の音を試せます。日本語入力をオフにしてください。この操作はセンサーの判定を試すものではありません。

「動かし方・センサー表示」を開くと、センサーが判定した動きを確認できます。
音が出ないときはページを一度クリックまたはタップして、端末の音量を確認します。
切断後はページを開き直し、2台をつなぎ直してください。

### How to play

1. Connect two different ORPHE CORE devices with switches 01 and 02.
2. Move them with your feet or hands. Movement direction and device angles change the sound.
3. Repeat movements comfortably and slowly. There is no separate start button, time limit or result screen.

**Without devices:** Press lowercase **a–q** on a computer keyboard to try 17 sounds. This tests audio, not sensor gesture detection.
Open **Movement and sensor display** to inspect the detected gesture. Click or tap the page and check the volume if there is no sound. Reload and reconnect both devices after a disconnection.

## 操作・環境

- HTTPS または localhost で開きます。接続には Chrome / Edge（パソコン・Android）、iOS では Bluefy を使います。
- 「あそびかた」または右下の「?」でガイドを開きます。`?lang=en` で英語の案内になります。センサー表示の既存の日本語は変わりません。
- 描画は画面全体の大きさで開始します。模様全体を見るには大きい画面を使ってください。サイズ変更後は必要に応じてページを開き直します。
- Bluetooth 非対応環境では接続できませんが、説明を読んだり、パソコンのキーで音を試したりできます。

## このexampleで学べること

- 加速度と角度から動きを判定し、音と模様を切り替える方法です。
- 出典: `scripts.js` の `setup`・`soundplay`・`keyPressed`・`playSound`、既存の画面説明。

## 使うデータ

- 加速度 (`on('acc')`)
- オイラー角 (`on('euler')`)

## 必要なORPHE CORE数

- 2 台

## 想定読者

- クリエイティブコーダー・ゲームプレイヤー

## 実機確認

- **未実機確認** — 静的検証 (パス・参照) のみ。BLE 接続後の挙動はオーナーレビュー待ち。

## 既知の課題

- Directory name reads like a test rather than a public app

## 関連example

- [`examples/GAME-UDON/`](../GAME-UDON/README.md) — Udon Kneading Game
- [`examples/MOVEYOURFEET/`](../MOVEYOURFEET/README.md) — Move Your Feet
- [`examples/GAME-DDR/`](../GAME-DDR/README.md) — ORPHE STEP BEAT

## 元データ

このREADMEは `examples/catalog.json` の `drum-test` エントリから自動生成された最小スケルトンです。手動で詳細・スクリーンショット・遊び方を加筆してください。
