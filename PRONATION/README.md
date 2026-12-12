# Pronation

> **Status**: `public` — see [`docs/examples-catalog.md`](../../docs/examples-catalog.md) for the full audit.

Visualize pronation and landing-related gait data.

## 作成情報

| 項目 | 内容 |
|---|---|
| 作成者 | Yuya Kikukawa |
| 対応 FW | 未記入 |
| 前提にしている仕様 | 未記入 |

### 動作確認済み FW

| FW | デバイス | 確認者 | 確認日 |
|---|---|---|---|
| （未確認） | | | |

## 使い方 / How to

1. 01 のスイッチで ORPHE CORE を選びます。画面には2台分の枠があり、02から2台目を接続できます。
2. 歩いて、プロネーション（着地時の足の傾き）の図と角度を見ます。
3. 「数値を詳しく見る」を開くと、受信した値を表で確認できます。

Connect a CORE with 01 (and optionally a second with 02), walk, and compare the diagram and angle values. Open Detailed values for the received-data tables.

未接続の 0° / NORMAL は初期表示です。測定結果ではありません。細い線は履歴、太い線は履歴配列の移動平均です。小さい画面では図の文字が重なるため、図を見るときはパソコンなどの広い画面を使ってください。受信値の表は小さい画面でも確認できます。NORMAL などの表示はサンプル内の区分であり、体の状態を診断するものではありません。

Before data arrives, 0° / NORMAL is an initial display, not a measurement. Thin lines show history; the thick line shows its moving average. Use a larger screen for the diagram: labels overlap on small screens. The data tables remain readable on small screens. Category labels are not a diagnosis.

ガイドは上部の「使い方を見る / How to use」から開けます。出典は `guide.json` の `sources` を参照してください。

## このexampleで学べること

- Visualize pronation and landing-related gait data.

## 使うデータ

- プロネーション (pronation)
- 接地衝撃 (landing_impact)
- 歩行 (gait)

## 必要なORPHE CORE数

- 1 台

## 想定読者

- 研究者・解析者・スポーツテック開発者

## 実機確認

- **未実機確認** — 静的検証 (パス・参照) のみ。BLE 接続後の挙動はオーナーレビュー待ち。

## 関連example

- [`examples/FOOT ANGLE/`](<../FOOT ANGLE/README.md>) — Foot Angle
- [`starter-templates/STEPS.html`](../../starter-templates/STEPS.html) — Starter: Steps
- [`starter-templates/STRIDE.html`](../../starter-templates/STRIDE.html) — Starter: Stride
- [`starter-templates/PRONATION.html`](../../starter-templates/PRONATION.html) — Starter: Pronation

## 元データ

このREADMEは `examples/catalog.json` の `pronation` エントリから自動生成された最小スケルトンです。手動で詳細・スクリーンショット・遊び方を加筆してください。
