# Orphe Piano for ORPHE-CORE-INSOLE.js

This example is a browser port of [`Orphe-OSS/Orphe-Piano`](https://github.com/Orphe-OSS/Orphe-Piano).

For the current interaction, sensor, scene, and sound-routing details, see [`SPEC.md`](./SPEC.md).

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

## 演奏の始め方 / Quick start

1. 左右の靴に ORPHE CORE を1台ずつ装着し、上の接続スイッチで **01を左足、02を右足**に接続します。
2. **Sound On** を押して音源を読み込みます。ボタンが Sound Off に変わると音が有効です。
3. 歩いたり足を傾けたりして演奏します。動くと音楽の進み具合が増え、止まると少しずつ戻ります。
4. **Sound Off** で消音します。接続を終了するときは上のスイッチを切ります。

Connect the left-foot CORE as 01 and the right-foot CORE as 02. Press **Sound On**, then walk and tilt your feet. **Sound Off** mutes the instrument; the top switches disconnect the devices.

「左を試す」「右を試す」は左右の発音テストです。テストでもLED制御を試すため、未接続時にデバイスの選択画面が開くことがあります。Test left / Test right also attempt an LED command; when disconnected, they may open the device chooser.

「音色・音量・反応を調整する」で Scene・音量・音と波紋の長さ・感度を開けます。「音源・進み具合・左右の状態」で受信値を確認できます。**Progressは歩数そのものではありません。** 言語と詳しい使い方は「使い方・言語」から開きます。

Open **Scene, volume and response** for settings and **Samples, progress and foot status** for readouts. **Progress is not a step count.** Open **Guide / language** for instructions and language switching. The instrument has no fixed ending or game-result hook.

## Source Project Analysis

The original app is an iOS project built with Swift 3.1, `Orphe-SDK-Swift-1.1.0`, C4, and libpd. Its runtime flow is:

- `ConnectViewController.swift` scans and connects up to two Orphe devices, sets SDK scene mode, and enables high gesture sensitivity.
- `Player.swift` receives sensor and gesture notifications, then sends `sensorValues` and `gesture` lists to Pure Data via `g_message`.
- `Resources/pd-patches/*.pd` maps Euler angles, gyro motion, steps, and kicks to note numbers, sampled piano playback, accompaniment bangs, and LED/light triggers.
- `ViewController.swift` renders two animated circles and changes ORPHE lights when the Pure Data patch emits trigger messages.

## Porting Scope

This Web version keeps the musical interaction model but replaces iOS/libpd dependencies with ORPHE-CORE-INSOLE.js (`OrpheCoreInsole`) and Web Audio:

- CoreToolkit connects two ORPHE CORE modules using `STEP_ANALYSIS_AND_SENSOR_VALUES`.
- `on('euler')`, `on('gyro')`, `on('converted_acc')`, `on('steps_number')`, `on('gait')`, and `on('landing_impact')` replace the Swift notification bridge.
- The reachable `Resources/pd-patches/allpiano/piano*.wav` sample set is copied into `examples/ORPHE-PIANO/allpiano/`.
- The browser UI treats walking and strong motion as a decaying progress value: every STEP, motion STEP, KICK, or test event from either CORE advances the meter, and stopping gradually rolls the meter and scene backward.
- Scene thresholds are spaced every eight progress events: 0, 8, 16, 24, 32, 40, 48, 56, 64, and 72.
- Scene 1-9 use eight-step arpeggios. Euler roll/pitch plus gyro z selects rise/fall/wave/wide arpeggio profiles instead of selecting a single random note.
- Scene 10 combines the Scene 9-style piano arpeggio with a `piano7.wav` granular burst.
- TOE/FLAT/HEEL is inferred from the current Euler pitch or foot angle at step/gait event time.
- Scene 8 accompaniment plays `piano1.wav`, `piano2.wav`, and `piano3.wav` on the original 16-step counter positions.
- Jump hits can happen in every scene and are mapped to `piano11.wav` and `piano12.wav`.
- KICK-like motion routes high notes through a three-tap delay based on the Pure Data `DelayEffect`.
- Canvas rings and ORPHE LED patterns replace the C4 visual and Pure Data light callbacks.

## Fidelity Notes

- ORPHE-CORE-INSOLE.js does not expose the original Swift `STEP_TOE`, `STEP_FLAT`, `STEP_HEEL`, and `KICK` gesture callback. This port reconstructs STEP behavior from step/gait updates and motion thresholds. KICK is tuned for airborne vigorous movement by accumulating `on('converted_acc')` energy when no recent gait/step analysis event is present.
- TOE/FLAT/HEEL labels are threshold-based approximations. Tune the pitch/foot-angle thresholds in `classifyStepPosition()` if the mounted device orientation differs.
- Pure Data sends a `Scene11` flag at StepSUM 47, but the source patch has no `r Scene11` receiver. The browser port cuts this no-sound scene and keeps Scene 10 as the last musical scene.
- Exact threshold tuning still requires two real ORPHE CORE devices in Chrome.

Open `examples/ORPHE-PIANO/index.html` from a local HTTPS or localhost server in Chrome to use Web Bluetooth.
