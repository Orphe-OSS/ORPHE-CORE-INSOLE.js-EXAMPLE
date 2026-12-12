# 400m Hurdles VS

Two-player 400m hurdle race using ORPHE CORE motion input.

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

## What It Does

- Extends the Virtual Sports concept to a longer 400m hurdle race.
- Uses two ORPHE CORE modules, one for each player.
- Adds pacing, stamina, and jump timing compared with the 100m sprint candidate.

## Required Devices

- 2 ORPHE CORE modules for sensor play.
- Keyboard fallback can be used for layout checks, but public promotion requires a two-device ORPHE CORE check.

## Controls

- Player 1 keyboard fallback: up arrow to jump, right arrow to accelerate.
- Player 2 keyboard fallback: `W` to jump, `D` to accelerate.
- Sensor play: connect both ORPHE CORE modules from the CoreToolkit UI, then start the race.

## Data

- Notify type: `STEP_ANALYSIS_AND_SENSOR_VALUES`
- Main input: motion values converted into running and jumping controls.

## Run

Open the page from a local server or GitHub Pages in Chrome.

```text
http://localhost:8767/examples/GAME-HURDLE-400M-VS/
```

## Publication Status

`public-candidate` for the Virtual Sports category.

Do not list this in public navigation until human real-device validation passes.

## Human Validation Checklist

- Page opens in Chrome.
- Keyboard fallback starts, advances both players, jumps, and can finish a race.
- Two ORPHE CORE modules connect from the CoreToolkit UI.
- Both players receive independent sensor input.
- Running and jump motions are usable during the race.
- Finish / retry flow works.
- Restart keeps or cleanly resets the BLE connection.

## Related Examples

- [`examples/GAME-HURDLE/`](../GAME-HURDLE/README.md) — current public flagship Virtual Sports example.
- [`examples/GAME-SPRINT-100M-VS/`](../GAME-SPRINT-100M-VS/) — 100m sprint VS candidate.
- [`examples/GAME-HURDLE-VS/`](../GAME-HURDLE-VS/) — 110m hurdle VS variant.

## あそびかた / How to play

1. 1人1台の ORPHE CORE を靴につけ、画面左を01、右を02として接続します。
2. スタートを押すと3秒のカウントダウン後に始まります。音が出ます。
3. 足踏みで加速し、つま先を上げてハードルを越えます。接触すると減速します。
4. 最初の人が400mを走り終えると結果を表示します。「もう一度」で準備に戻り、スタートで再戦します。Escでも準備に戻れます。

加速の余力は画面のバーに表示します。加速を休めると回復します。画面下の「センサーの数値・反応を調整」では、動き・傾きの境目を左右別々に調整できます。未接続時の0は初期値です。接続し直すだけではレースはリセットされません。

Connect one CORE on each player’s shoe: 01 for the left view, 02 for the right. Press Start race and wait for the three-second countdown. Step to accelerate and lift your toes to jump. Hitting a hurdle slows you down. The first finisher ends the race. Race again returns to ready; press Start race again. Escape also resets. Reconnecting alone does not reset the race.

Watch the stamina bar: it recovers while resting. Expand Sensor values and response settings to adjust each player’s thresholds. Zero before connection is an initial value.

横長の大きな画面をおすすめします。接続にはHTTPSまたはlocalhostと、Chrome / Edge（パソコン・Android）、iOSではBluefyが必要です。実機なしの操作は、左が→で加速・↑でジャンプ、右がDで加速・Wでジャンプです。

Use a larger landscape display. Device connection requires HTTPS or localhost and Chrome / Edge on desktop or Android, or Bluefy on iOS. Without devices, player 1 uses Right/Up for acceleration/jump; player 2 uses D/W.
