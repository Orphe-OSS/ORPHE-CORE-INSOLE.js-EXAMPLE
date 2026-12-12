# Move Your Feet

> **Status**: `public` — see [`docs/examples-catalog.md`](../../docs/examples-catalog.md) for the full audit.

Exercise-style game using foot movement.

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

1. ORPHE CORE を両足に1台ずつ用意します。
2. 01・02 のスイッチを入れ、それぞれ別の CORE を選びます。
3. 2台がつながったら **START** をクリックまたはタップし、10秒間、無理のない範囲で両足を動かします。音が鳴ります。
4. 結果の動き量と評価を見ます。**RETRY** でもう一度始めます。

結果は加速度の変化を合計した、このサンプル内の値です。距離や消費カロリーではありません。
ゲーム内の文字は固定サイズです。プレイにはパソコンなどの大きい画面を使ってください。
接続が途中で切れたら、ページを開き直して2台を接続します。

### How to play

1. Prepare one ORPHE CORE on each foot.
2. Use switches 01 and 02 to select two different devices.
3. Click or tap **START** and move both feet comfortably for 10 seconds. Sound plays.
4. Read the movement total and grade. Press **RETRY** to play again.

The total measures changes in acceleration within this example, not distance or calories.
Use a larger screen: fixed-size game text can be clipped on a phone.
Reload and reconnect both devices if a connection is lost.

## 操作・環境

- HTTPS または localhost で開きます。接続には Chrome / Edge（パソコン・Android）、iOS では Bluefy を使います。
- ガイドは「あそびかた」から開けます。`?lang=en` で英語の案内になります。ゲーム内の既存の文字は変わりません。
- センサー入力をキーボードで代用する機能はありません。既存の START・RETRY はクリック・タップで操作します。
- Bluetooth 非対応環境でも説明は読めます。実機の計測には対応環境と2台が必要です。

## このexampleで学べること

- 両足の加速度の変化を合計して、模様と音を変える方法です。
- 出典: `scripts.js` の接続・計測・終了処理、`sketch.js` の描画・音・ボタン処理、既存の図と説明。

## 使うデータ

- 加速度 (`on('acc')`)

## 必要なORPHE CORE数

- 2 台

## 想定読者

- ゲームプレイヤー・フィットネス

## 実機確認

- **未実機確認** — 静的検証 (パス・参照) のみ。BLE 接続後の挙動はオーナーレビュー待ち。

## 関連example

- [`examples/drum_test/`](../drum_test/README.md) — Drum Game
- [`examples/GAME-DDR/`](../GAME-DDR/README.md) — ORPHE STEP BEAT

## 元データ

このREADMEは `examples/catalog.json` の `move-your-feet` エントリから自動生成された最小スケルトンです。手動で詳細・スクリーンショット・遊び方を加筆してください。
