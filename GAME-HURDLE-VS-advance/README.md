# Advanced Hurdle VS

Advanced two-player hurdle race prototype using ORPHE CORE motion input.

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

## What this example shows

- Explore a more elaborate version of the two-player hurdle race concept.
- Use two ORPHE CORE modules as player inputs.
- Compare whether this version adds enough value over `GAME-HURDLE-VS` to keep both pages public.

## Required devices

- 2 ORPHE CORE modules for sensor play
- Keyboard fallback may be useful for screen/layout checks, but promotion needs a two-device check.

## How to run

Open the page from a local server or GitHub Pages:

```text
examples/GAME-HURDLE-VS-advance/
```

Use a Web Bluetooth compatible browser such as Chrome. Connect both ORPHE CORE modules from the CoreToolkit UI before starting a sensor-based play test.

## Data

- Expected notify type: `SENSOR_VALUES`
- Main input: motion values converted into running / jumping controls

## Publication notes

This page should stay unlisted unless it has a clear difference from `GAME-HURDLE-VS`. If the gameplay is effectively the same, keep one maintained VS hurdle page and archive or merge this variant.

## Validation status

Static page/link checks only. Before public promotion, confirm two-device connection, gameplay difference from `GAME-HURDLE-VS`, finish/retry flow, and disconnect/reconnect behavior on Chrome.

## Related examples

- [`examples/GAME-HURDLE-VS/`](../GAME-HURDLE-VS/) — baseline 110m hurdle VS variant
- [`examples/GAME-HURDLE/`](../GAME-HURDLE/README.md) — current public flagship 110m hurdle game

## あそびかた / How to play

1. 1人1台の ORPHE CORE を靴につけ、画面左を01、右を02として接続します。
2. スタートを押すと3秒のカウントダウン後に始まります。音が出ます。
3. 足踏みで加速し、つま先を上げてハードルを越えます。接触すると減速します。
4. 最初の人が110mを走り終えると結果を表示します。「もう一度」で準備に戻り、スタートで再戦します。Escでも準備に戻れます。

加速の余力は画面のバーに表示します。加速を休めると回復します。画面下の「センサーの数値・反応を調整」では、動き・傾きの境目を左右別々に調整できます。未接続時の0は初期値です。接続し直すだけではレースはリセットされません。

Connect one CORE on each player’s shoe: 01 for the left view, 02 for the right. Press Start race and wait for the three-second countdown. Step to accelerate and lift your toes to jump. Hitting a hurdle slows you down. The first finisher ends the race. Race again returns to ready; press Start race again. Escape also resets. Reconnecting alone does not reset the race.

Watch the stamina bar: it recovers while resting. Expand Sensor values and response settings to adjust each player’s thresholds. Zero before connection is an initial value.

横長の大きな画面をおすすめします。接続にはHTTPSまたはlocalhostと、Chrome / Edge（パソコン・Android）、iOSではBluefyが必要です。実機なしの操作は、左が→で加速・↑でジャンプ、右がDで加速・Wでジャンプです。

Use a larger landscape display. Device connection requires HTTPS or localhost and Chrome / Edge on desktop or Android, or Bluefy on iOS. Without devices, player 1 uses Right/Up for acceleration/jump; player 2 uses D/W.
