# Penalty Kick Game

> **Status**: `public-candidate` — see [`docs/examples-catalog.md`](../../docs/examples-catalog.md) for the full audit.

1台のORPHE COREを足に装着して、キック動作の強さと向きでシュートを操作するペナルティキックゲームです。マウス操作でも遊べるため、センサー接続前にゲーム内容を確認できます。

## 作成情報

| 項目 | 内容 |
|---|---|
| 作成者 | Yuya Kikukawa（菊川裕也） |
| 対応 FW | 未記入 |
| 前提にしている仕様 | 未記入 |

### 動作確認済み FW

| FW | デバイス | 確認者 | 確認日 |
|---|---|---|---|
| （未確認） | | | |

## このexampleで学べること

- 加速度の大きさをキックの強さとして使う方法
- オイラー角の変化をシュート方向に変換する方法
- CoreToolkit UIから1台のORPHE COREに接続する構成

## 使うデータ

- 加速度 (`on('converted_acc')`, 実Gスケール)
- オイラー角 (euler)

## 必要なORPHE CORE数

- 1 台

## あそびかた / How to play

1. HTTPS または localhost でこのページを開きます。接続にはパソコン・Android の Chrome / Edge、iOS の Bluefy を使います。
2. 足につけた ORPHE CORE を、01 のスイッチから選びます。実機なしで試す場合は接続を省略します。
3. 「スタート」を押します。CORE 接続時は、カウントダウン表示が終わってから足を振ってキックします。実機なしではマウスでドラッグして狙い、離してシュートします。
4. 1本の結果が出たら Space キーかゲーム画面のクリックで次へ進みます。5本で試合終了です。
5. 結果画面の「もう一度」で再開します。R キーはリセットです。キーボードだけでの照準操作はありません。

Open over HTTPS or localhost. For Bluetooth, use Chrome / Edge on desktop or Android, or Bluefy on iOS. Connect the CORE on your foot with 01, then press Start. Swing after the countdown finishes. Without a device, drag with a mouse to aim and release to shoot. Press Space or click the field after each shot to continue. After five shots, use Play again. R resets; keyboard-only aiming is not available.

「受信値とセンサー設定」は開いた状態で表示します。接続前の 0 は初期値です。加速度は G、角度は rad（ラジアン）で表示します。設定を変える前に、足の動きで値が変わるか確認してください。

Sensor readings and settings starts expanded to preserve the graphs' initial dimensions. Zero before connection is an initial value. Acceleration is shown in G and angles in radians.

出典: `index.html` の接続・開始処理、`processKick`、`game_3d.js` の `setupInput` / `nextShot` / `gameOver`。画面のガイドは `guide.json` にあります。

[公開ページ](https://orphe-oss.github.io/ORPHE-CORE-INSOLE.js-EXAMPLE/GAME-PK/)

## 実機確認

- **未実機確認** — CoreToolkitの接続構造は整理済みですが、BLE接続後のキック判定はオーナーレビュー待ちです。
- 1台接続、START、キック検出、スコア更新、RESTARTを確認してください。

## 関連example

- [`examples/GAME-SHOOTING2/`](../GAME-SHOOTING2/README.md) — 3D Shooting Game

## 元データ

このREADMEは公開候補としての確認観点を残しています。実機確認後に `examples/catalog.json` の status を更新してください。
