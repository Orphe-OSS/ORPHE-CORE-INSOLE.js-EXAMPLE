# 100m Sprint VS

Two-player 100m sprint race using ORPHE CORE motion input.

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

- Turns rapid foot motion into a 100m sprint race.
- Uses two ORPHE CORE modules, one for each player.
- Provides a simpler Virtual Sports candidate than the hurdle variants because there are no jumps.

## Required Devices

- 2 ORPHE CORE modules for sensor play.
- Keyboard fallback can be used for layout checks, but public promotion requires a two-device ORPHE CORE check.

## Controls

- Player 1 keyboard fallback: alternate left / right arrow keys rapidly.
- Player 2 keyboard fallback: alternate `W` / `E` rapidly.
- Sensor play: connect both ORPHE CORE modules from the CoreToolkit UI, then start the race.

## Data

- Notify type: `STEP_ANALYSIS_AND_SENSOR_VALUES`
- Main input: motion values converted into running controls.

## Run

Open the page from a local server or GitHub Pages in Chrome.

```text
http://localhost:8767/examples/GAME-SPRINT-100M-VS/
```

## Publication Status

`public-candidate` for the Virtual Sports category.

Do not list this in public navigation until human real-device validation passes.

## Human Validation Checklist

- Page opens in Chrome.
- Keyboard fallback starts, advances both players, and can finish a race.
- Two ORPHE CORE modules connect from the CoreToolkit UI.
- Both players receive independent sensor input.
- Running motion advances each player at a usable speed.
- Finish / retry flow works.
- Restart keeps or cleanly resets the BLE connection.

## Related Examples

- [`examples/GAME-HURDLE/`](../GAME-HURDLE/README.md) — current public flagship Virtual Sports example.
- [`examples/GAME-HURDLE-400M-VS/`](../GAME-HURDLE-400M-VS/) — 400m hurdle VS candidate.
- [`examples/GAME-HURDLE-VS/`](../GAME-HURDLE-VS/) — 110m hurdle VS variant.

## あそびかた / How to play

1. 1人1台の ORPHE CORE を靴につけ、画面左を01、右を02として接続します。別々のCOREを選びます。
2. スタートを押すと3秒のカウントダウン後に始まります。音が出ます。
3. 足を上げて戻す動きで加速します。先に100mを走り終えた人が勝ちです。
4. 「もう一度」で準備に戻り、スタートを押して再戦します。Escでも準備に戻れます。

接続欄の「足踏みの反応を調整」で上昇・戻りの境目を調整できます。下部の傾き・加速度設定は旧ハードル版のモニター用で、走る判定には使いません。未接続時の0は初期値です。

Connect one CORE on each player’s shoe: 01 for the left view, 02 for the right. Press Start race, wait for the three-second countdown, then step to accelerate. The first finisher wins. Race again returns to ready; press Start race again. Escape also resets. The connection cards contain the running thresholds; the lower legacy monitor settings do not control running.

横長の大きな画面をおすすめします。スマートフォンでは案内・接続・設定を確認できます。接続にはHTTPSまたはlocalhostと、Chrome / Edge（パソコン・Android）、iOSではBluefyが必要です。実機なしでは左が←/→、右がW/Eの交互入力です。

Use a larger landscape display to race. Device connection requires HTTPS or localhost and Chrome / Edge on desktop or Android, or Bluefy on iOS. Keyboard input: alternate Left/Right for player 1 and W/E for player 2.

### 既存の制限 / Existing limitation

`Player.step()` が未定義の `this.playStep()` を呼びます。模擬センサー入力でエラーを確認しています。UI更新ではこのゲーム処理を変更していません。リプレイは既存ドライバーの `partial` 状態のままで、合格とは扱いません。

`Player.step()` calls an undefined `this.playStep()`. Synthetic sensor input produces errors. This presentation update preserves that logic; the existing replay driver remains partial, not passed.
