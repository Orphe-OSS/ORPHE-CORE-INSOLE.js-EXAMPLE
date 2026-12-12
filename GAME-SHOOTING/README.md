# ORPHE CORE Shooting Game

`GAME-SHOOTING` is a simple p5.js shooting game controlled by ORPHE CORE
motion. Tilt moves the player, and a strong motion fires missiles.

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

## あそびかた

- ページを開くとゲームが始まります。待機画面や開始ボタンはありません。
- 01 の接続スイッチから ORPHE CORE を選びます。左右に傾けると移動し、振ると弾を発射します。
- 実機なしでも ←・→ で移動、M で発射できます。
- 敵にぶつかると終了です。Space キーで再開します。この例には得点表示はありません。
- 再開には Space キーが必要なため、パソコンで遊んでください。ガイドを開いてもゲームは止まりません。

The game begins on page load; there is no Start button. Use CORE tilt and acceleration, or the existing arrow-key and M controls. A collision ends play. Space restarts. There is no score display. Use a computer keyboard to restart; opening the guide does not pause play.

接続には HTTPS / localhost と、パソコン・Android の Chrome / Edge または iOS の Bluefy が必要です。接続できないブラウザでもキーボードで遊べます。

Bluetooth requires HTTPS / localhost and Chrome / Edge on desktop or Android, or Bluefy on iOS. Keyboard play remains available without Bluetooth.

出典: `index.html` の接続モード、`sketch.js` の入力・終了・再開処理。`guide.json` に画面用の案内をまとめています。

## What this example shows

- Use ORPHE CORE as a game controller.
- Move the player with roll / tilt.
- Fire missiles from acceleration changes.
- Keep keyboard fallback controls for development.

## Required devices

- 1 ORPHE CORE

## How to run

Open the demo from a local server or GitHub Pages:

```text
examples/GAME-SHOOTING/
```

Use a Web Bluetooth compatible browser such as Chrome. Connect ORPHE CORE from
the CoreToolkit UI, then play the game canvas.

## Controls

- ORPHE CORE roll: move left/right
- Strong motion: fire missile
- Keyboard fallback: left/right arrow keys and `m`
- Space: restart after game over

## Data

- Notify type in the page: `SENSOR_VALUES`
- Main callbacks: Euler, acceleration

## Known implementation notes

- `index.html` initializes CoreToolkit and exposes the shared `bles[0]`
  instance (an `OrpheCoreInsole`) as `window.ble`. `sketch.js` subscribes to
  that same instance with `ble.on('euler', …)` / `ble.on('acc', …)`.
- The legacy `scripts.js` was not loaded by `index.html` and has been removed.
- Relationship with `GAME-SHOOTING2` is still unclear.

## Validation status

Static page/link checks only. BLE connection and game controls need real-device
validation before promotion.
