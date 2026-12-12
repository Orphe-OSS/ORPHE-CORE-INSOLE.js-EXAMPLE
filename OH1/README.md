# OH1 Heart Rate

> **Status**: `public` — see [`docs/examples-catalog.md`](../../docs/examples-catalog.md) for the full audit.

Polar OH1などのBLE心拍センサーとORPHE COREを同じ画面で扱う統合exampleです。心拍数と足のモーションデータを並べて確認したい研究・実験用途に向いています。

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

- ORPHE CORE以外のBLEデバイスを同じWebアプリに組み込む方法
- 心拍数と足のセンサーデータを同じUIで表示する構成
- CoreToolkitを使ってORPHE COREの接続UIを用意する方法
- 外部BLE連携を含むexampleを、ORPHE CORE単体exampleと分けて考える理由

## 使うデータ

- 心拍数
- 加速度 (acc, 正規化)
- クォータニオン (quat)
- ストライド (stride)

## 必要なORPHE CORE数

- 1-2 台

現在の画面には `CORE01` と `CORE02` の2枠があります。最低1台でも確認できますが、2台接続の実験にも使える構成です。別途、BLE心拍センサーが必要です。

## 起動方法

1. ローカルサーバを起動します。
2. ブラウザで `OH1/` を開きます。
3. `OH1 Connect` から心拍センサーへ接続します。
4. `CORE01` / `CORE02` のCoreToolkit UIからORPHE COREへ接続します。

GitHub Pagesでも試せます。

<https://orphe-oss.github.io/ORPHE-CORE-INSOLE.js-EXAMPLE/OH1/>

## 実機確認

- **未実機確認** — 静的検証のみ。BLE接続後の挙動はオーナーレビュー待ちです。
- 心拍センサー接続、1台/2台のORPHE CORE接続、心拍数表示、acc/quat/stride表示を確認してください。

## 実装メモ

- ORPHE CORE単体のexampleではありません。外部BLEデバイスが必要です。
- OH1側は `bluejelly.js`、ORPHE CORE側はCoreToolkitを使っています。
- CoreToolkit化の見本というより、外部BLE連携の見本として扱うのが安全です。

## 関連example

- (関連 example なし — `docs/examples-catalog.md` の Overlap Families を参照)

## 表示の読み方 / Reading the display

心拍計とCOREは別々に接続します。空欄は未受信です。ONLINE は接続状態で、受信の保証ではありません。CORE欄は `ACC.x`（正規化加速度のX成分）、`QUAT.w`（姿勢のW成分）、`STRIDE.x`（歩幅のX成分）を表示します。詳しい値は各カードの折りたたみ欄にあります。

Connect the heart-rate sensor and CORE separately. Empty fields mean no received value; ONLINE indicates a connection, not confirmed data reception. Each CORE card shows normalized acceleration X, orientation W and stride X in its expandable values panel.

画面上部の「使い方」で必要な機器・手順を確認できます。スマートフォンでは心拍計、CORE 01、CORE 02 の順に縦に並びます。心拍の解析、接続、受信処理は変更していません。根拠は `sketch.js` と既存の起動手順です。

Open How to for requirements and steps. On phones, the cards stack in order: heart-rate sensor, CORE 01, CORE 02. Decoding, connection and sensor callbacks are unchanged.
