# 110m Hurdle Game

ORPHE COREを足に装着して走る動きで進み、ハードルを越えてゴールを目指すVirtual Sports Exampleです。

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

ORPHE CORE を左右の足に1台ずつ装着して遊びます。足踏みで加速し、つま先を上げてハードルを跳び越え、110mのタイムに挑戦します。

1. 01から左足、02から右足の CORE を接続します。
2. 必要なら「センサー値・反応の調整」で、左右の受信値を確認します。
3. 「レースを始める」を押し、3秒のカウントダウン後に足を動かします。
4. 完走するとタイムと接触回数が表示されます。「もう一度」で準備に戻ります。

キーボードでも遊べます。←で加速、→でジャンプ、Escで準備画面に戻ります。パソコンの大きな画面をおすすめします。
接続には HTTPS / localhost と対応ブラウザが必要です（パソコン・Android は Chrome / Edge、iOS は Bluefy）。

Wear one ORPHE CORE on each foot. Connect left with 01 and right with 02, check the readings, then press Start race. After the three-second countdown, step to accelerate and lift your toes to jump. Finish to see your time and hits. Race again returns to ready. Keyboard: ← accelerate, → jump, Esc reset.

## 記録 / Records

完走後に名前の入力画面が出ます。名前を入力すると、このブラウザのランキングに保存されます。ランキングは過去の記録ファイルとブラウザ内の記録を合わせたものです。名前は今回追加した結果計測には渡しません。

A name prompt appears after finishing. Enter a name to save a local ranking entry. Rankings combine a frozen snapshot with this browser’s saved records. The added result hook records only time and hits, never the entered name.

## 表示・設定 / Readings and settings

- 残り距離はm、速度はm/s、タイムは秒です。
- 加速度の初期基準は0.3 G、ジャンプの傾きの基準は0.1 radです。重力を含む加速度なので、静止中にも加速する場合があります。
- 通知モードは `STEP_ANALYSIS_AND_SENSOR_VALUES`。操作は `converted_acc` と `euler.pitch` を使い、2台の入力を1人の走者に反映します。
- 切断しても自動停止しません。Escで準備に戻し、接続を確認してください。

Distance is in m, speed in m/s and time in seconds. Acceleration includes gravity; the default 0.3 G threshold can accelerate while still. Jump pitch defaults to 0.1 rad. The implementation uses `converted_acc` and `euler.pitch` from `STEP_ANALYSIS_AND_SENSOR_VALUES`. Both CORE inputs control one runner. Disconnection does not automatically pause the game.

## 確認の範囲 / Validation limits

画面確認・静的チェック・模擬入力による比較は、実機確認の代わりにはなりません。実機では両足の加速・つま先上げ、完走、名前入力、再戦、切断後の復帰を確認してください。対応FW・確認済みFWは未記入のままです。

Presentation checks and synthetic replay do not validate hardware. Verify both feet, toe lifts, finish, the name prompt, retry and reconnect on actual devices.

## Related examples

- [110m Hurdle VS](../GAME-HURDLE-VS/)
- [400m Hurdle VS](../GAME-HURDLE-400M-VS/)
- [100m Sprint VS](../GAME-SPRINT-100M-VS/)
