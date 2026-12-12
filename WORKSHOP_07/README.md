# Workshop #7 / #8: DFT and FFT

This workshop example shows how to use ORPHE CORE sensor data as a signal for
Fourier transform / DFT exercises.

It is linked from the ORPHE CORE WS YouTube lesson materials. The page content
is kept as workshop material rather than rewritten as a beginner example.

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

## 使い方 / How to use

1. ORPHE CORE を1台用意し、01 の接続スイッチで選びます。
2. CORE を繰り返し動かします。400個の受信値がそろうと描画します。
3. 動かす速さを変え、黒い波形と赤・緑の計算結果を見比べます。
4. 終わったら01の接続スイッチを切ります。

Connect one ORPHE CORE with switch 01. Repeat a movement and wait for 400 samples, then vary your pace and compare the black waveform with the red and green calculations. Turn off switch 01 when finished.

黒は加速度の x 成分、赤は1〜10 Hzの正弦波との比較、緑はDFT（波形を周期ごとの成分に分ける計算）の結果です。線ごとに倍率は異なります。計算上は200 samples/s・2秒を使いますが、実際の受信速度を測定しているわけではありません。

Black shows x acceleration, red compares it with 1–10 Hz sine waves, and green shows DFT components. Each line uses a different scale. The code assumes 200 samples/s and a two-second window; it does not measure the incoming sample rate.

未受信の図は灰色です。実機なしで波形を再生する機能はありません。図は400×400の固定サイズなので、小さい画面では図の中を横にスクロールします。ガイドは「使い方を見る」から、計算の設定と元の動画は「計算の設定・教材について」から開けます。

The chart stays grey without incoming data. There is no device-free playback. The fixed 400×400 chart scrolls horizontally on small screens. Open How to use for the guide, or Calculation notes and lessons for settings and the original videos.

## What It Does

- Connects one ORPHE CORE with CoreToolkit.js.
- Reads `SENSOR_VALUES`.
- Uses acceleration data as a time-series signal.
- Visualizes the original signal and a simple DFT-style frequency view.

## Why It Exists

This is workshop material, not a polished beginner app. It is useful when the
goal is to teach signal processing concepts with real foot motion data.

## Requirements

- Chrome / Edge on desktop or Android, or Bluefy on iOS (Web Bluetooth).
- One ORPHE CORE module.
- Open over HTTPS or a local server such as `python3 -m http.server 8767` from the repository root.

## Run

Open:

```text
http://localhost:8767/WORKSHOP_07/
```

Then connect ORPHE CORE from the CoreToolkit switch.

## Validation

Published as workshop / YouTube lesson material.

Human checks:

- Page opens.
- Links are intact.
- The DFT / frequency display is understandable for workshop use.
- Optional: ORPHE CORE connects in Chrome and acceleration data changes the
  plotted waveform.

## Notes

- This page consolidates the old Workshop #7 and Workshop #8 samples.
- It stays under the workshop/archive category rather than the beginner
  Examples path.
