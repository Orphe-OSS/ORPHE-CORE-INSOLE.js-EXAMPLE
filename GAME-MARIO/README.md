# ORPHE CORE 2D Action Game

> **Status**: `public-candidate` — see [`docs/examples-catalog.md`](../../docs/examples-catalog.md) for the full audit.

1台のORPHE COREを足に装着して、前傾・後傾・振動でキャラクターを操作する2Dアクションゲームです。ゲームとして遊びながら、足の姿勢と動きの変化を入力に使う方法を確認できます。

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

- オイラー角と加速度をゲーム入力に変換する基本パターン
- しきい値を画面上のスライダーで調整しながら動きを確認する方法
- 1台のセンサー値でゲーム入力を作る最小構成

## 使うデータ

- オイラー角
- 加速度

ゲーム操作はセンサー値だけで成立します。`index.html` ではCoreToolkitから `SENSOR_VALUES` で通知を開始し、オイラー角と加速度を参照します。

## 必要なORPHE CORE数

- 1 台

## 起動方法

1. ローカルサーバを起動します。
2. ブラウザで `GAME-MARIO/` を開きます。
3. 画面上部のCoreToolkit UIからORPHE COREへ接続します。
4. 接続が完了したら、画面下部のゲーム領域で操作を確認します。

GitHub Pagesでも試せます。

<https://orphe-oss.github.io/ORPHE-CORE-INSOLE.js-EXAMPLE/GAME-MARIO/>

## 操作の考え方

- 前傾しながら足を動かす: 前進
- 後傾しながら足を動かす: ジャンプ
- 大きく後傾する: 後退
- 画面上のスライダー: 前進・ジャンプ・後退のしきい値や音量を調整

実際の反応は装着位置や動き方に影響されるため、展示やワークショップで使う場合は事前に実機でしきい値を調整してください。

## 実機確認

- **未実機確認** — 静的検証のみ。BLE接続後の挙動はオーナーレビュー待ちです。
- 1台接続、前進、ジャンプ、後退、スライダー調整、BGM/SFXの確認が必要です。

## 実装メモ

- `index.html` はCoreToolkitを使う現在の公開候補です。
- このexampleは1台接続に整理しています。2台対応に戻す場合は、接続完了判定と入力値の集約方法を再設計してください。
- `test.html` は簡易接続テスト用で、ゲーム本体ではありません。
- `index.html` から読み込まれていなかった旧 `scripts.js` は削除しました。センサーの購読は `index.html` の `mystart()` で `on('euler')` などを 1 回だけ登録しています。

## 関連example

- [`examples/GAME-BOXING/`](../GAME-BOXING/README.md) — Boxing Game

## 画面の使い方 / Page guide

- 「あそびかたを見る」で手順を確認できます。`?lang=en` で新しい案内を英語に切り替えます。
- 接続するとカウントダウンが始まります。実機なしでは **START GAME** を押し、← → で移動、↑ でジャンプします。
- センサー値・動きの調整・音量はゲーム画面の下で開けます。未接続でも 0 が表示されるため、接続と値の変化を確認してください。
- ゲーム画面は900×540固定です。小さい画面では図だけ横にスクロールできますが、大きな画面でのプレイをおすすめします。
- ゲームオーバー後は **REGAME** で再開します。ゴール後には再戦ボタンがないため、再読み込みと再接続が必要です。
- ゲームオーバー・ゴール時に結果をこのブラウザへ記録します。

Open **How to play** for instructions (`?lang=en` for English). Connecting starts a countdown. Without a device, press **START GAME** and use the arrow keys. Open the panel below the game to adjust motion thresholds and volume. The fixed 900 × 540 canvas scrolls horizontally on small displays; a larger display is recommended. **REGAME** restarts after game over; after a goal, reload and reconnect. Results are stored in this browser.
