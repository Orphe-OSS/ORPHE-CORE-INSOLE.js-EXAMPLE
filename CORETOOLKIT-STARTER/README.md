# CoreToolkit Starter

> **Status**: `public` — see [`docs/examples-catalog.md`](../../docs/examples-catalog.md) for the full audit.

Use CoreToolkit.js to connect and monitor ORPHE CORE modules quickly.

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

- Use CoreToolkit.js to connect and monitor ORPHE CORE modules quickly.

## 使うデータ

- クォータニオン (quat)
- オイラー角 (euler)
- デルタ (delta)
- ジャイロ (gyro)
- 加速度 (converted_acc, 実Gスケール)
- 歩行 (gait)
- ストライド (stride)
- 足角度 (foot_angle)
- プロネーション (pronation)
- 接地衝撃 (landing_impact)

## 必要なORPHE CORE数

- 2 台

## 想定読者

- 初学者・アプリ開発者

## 実機確認

- **未実機確認** — 静的検証 (パス・参照) のみ。BLE 接続後の挙動はオーナーレビュー待ち。

## 関連example

- (関連 example なし — `docs/examples-catalog.md` の Overlap Families を参照)

## 元データ

このREADMEは `examples/catalog.json` の `coretoolkit-starter` エントリから自動生成された最小スケルトンです。手動で詳細・スクリーンショット・遊び方を加筆してください。

## 使い方 / How to use

1. 対応ブラウザ（Chrome / Edge のデスクトップ・Android、iOS は Bluefy）で開きます。
2. 接続カードの 01・02 のスイッチを入れ、それぞれ別の ORPHE CORE を選びます。
3. 「センサーの数値を見る」を開き、CORE を傾けたり歩いたりして値の変化を確認します。
4. 空欄はその値がまだ表示されていない状態です。Acc は G 単位です。

Open the page in a supported browser, connect a different CORE in each slot, and open **View sensor values**. Tilt a CORE to inspect orientation and angles; use it on your shoes to observe gait data. Blank cells have no displayed value yet. Acc is in G.

灰色の p5.js canvas は開発用ひな形で、センサーで変化する描画はありません。表示枠をスクロールできます。小さい画面では canvas 内の固定文が切れる場合があります。センサー表はスマートフォンでは縦に並びます。

The gray p5.js canvas is a development placeholder, with no sensor-driven drawing. Its viewport scrolls; the fixed canvas text may be clipped on small screens. The sensor tables stack vertically on phones.

表示説明の根拠: `sketch.js` の `setup` / `draw` / `windowResized` とセンサー購読、既存README、catalog の `coretoolkit-starter`。実機・FW確認の記録ではありません。
