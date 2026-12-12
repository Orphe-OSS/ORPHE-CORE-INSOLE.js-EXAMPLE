# 110m Hurdle VS

Two-player 110m hurdle race using ORPHE CORE motion input.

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

## 遊び方 / How to play

足踏みで加速し、つま先を上げて跳ぶ2人用ゲームです。1人1台、ORPHE CORE を2台使います。先に110mを走り切った人が勝ちです。

1. パソコンの大きな画面で開きます。左・右の接続スイッチから、それぞれ別の CORE を選びます。
2. 「センサー値・反応の調整」で、それぞれの入力を確認できます。
3. 「レースを始める」を押し、3秒のカウントダウン後に足を動かします。
4. 結果の「もう一度」で準備に戻り、開始ボタンから再戦します。Escでも準備に戻れます。

センサーなしの操作：左は → 加速・↑ ジャンプ、右は D 加速・W ジャンプです。
接続には HTTPS / localhost と Web Bluetooth 対応ブラウザが必要です（パソコン・Android は Chrome / Edge、iOS は Bluefy）。スマートフォンではコースが狭いため、大きな画面をおすすめします。

Two players use one ORPHE CORE each. Connect a different CORE with each switch, check the sensor readings, then press Start race. Step to accelerate and lift your toes to jump. The first finish wins. Race again returns to ready; press Start race again. Keyboard: left → / ↑, right D / W; Esc resets.

## 表示と設定 / Readings and settings

- 残り距離：m、速度：m/s、タイム：秒。接触はハードルに当たった回数です。
- 加速度の初期基準は0.3 G、ジャンプの傾きの基準は0.1 radです。重力を含む加速度で判定するため、静止中も加速する場合があります。
- 切断による自動停止はありません。Escで準備に戻り、接続を確認します。
- 実装の通知モードは `STEP_ANALYSIS_AND_SENSOR_VALUES`、操作には `converted_acc` と `euler.pitch` を使います。

Distance is in m, speed in m/s and time in seconds. The default acceleration threshold is 0.3 G and jump pitch threshold 0.1 rad. Acceleration includes gravity, so standing still may accelerate. Disconnection does not pause the race automatically. The implementation subscribes to `STEP_ANALYSIS_AND_SENSOR_VALUES` and uses `converted_acc` and `euler.pitch`.

## 確認の範囲 / Validation limits

画面・構文・DOM保持・模擬入力の比較は実機確認の代わりにはなりません。実機では2台の接続、つま先上げ、感度、完走、再戦、切断後の復帰を確認してください。対応FW・確認済みFWは未記入のままです。

Presentation checks and synthetic replay are not physical-device validation. Verify two-device input, toe lifts, sensitivity, finish, retry and reconnection on actual hardware.

## Related examples

- [110m Hurdle Game](../GAME-HURDLE/)
- [400m Hurdle VS](../GAME-HURDLE-400M-VS/)
- [100m Sprint VS](../GAME-SPRINT-100M-VS/)
