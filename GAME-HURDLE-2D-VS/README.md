# 2Dハードル 2人対戦 / 2D Hurdle VS

ORPHE CORE を1人1台使い、足の動きと傾きで上下のランナーを操作する2人用ゲームです。
Two players control upper and lower runners with one ORPHE CORE each.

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

## はじめかた

1. このフォルダの `index.html` をローカルサーバーまたは GitHub Pages で開きます。
2. センサーで操作する場合は ORPHE CORE 2台を使います。接続欄でプレイヤー1、2のスイッチを順に入れ、それぞれ別の CORE を選びます。対応ブラウザの案内はページの「あそびかた」にあります。
3. 上のコースがプレイヤー1、下がプレイヤー2です。1人ずつ足を動かし、操作する相手が合っているか確認します。
4. 「始める」で、カウントダウンなしですぐに開始します。足の動きで加速し、前後の傾きでジャンプします。
5. 確認後は Esc で準備画面へ戻ります。切断やガイド表示による自動停止はありません。

画面はパソコン向けです。スマートフォンではコースと数値が小さく表示されます。

## キーボード操作

- プレイヤー1（上）：→で加速、↑でジャンプ。
- プレイヤー2（下）：Dで加速、Wでジャンプ。
- Esc：準備画面に戻ります。

## ハードルの判定・数値の見方

ハードルは10台で、1台につき1回だけ判定します。ランナーがハードルに届く瞬間に、足の高さがバー（0.84 m）以上なら越えられます。届かなければ接触が1回増え、約1秒ほとんど進めなくなります。ジャンプの最高点は約1.32 m、バーより高くいられる時間は約0.49秒です。両者が走り終えると結果が出ます。

以前の版は、ジャンプの最高点（0.78 m）がバーより低く、さらにハードルの前後0.5 mにいる間は毎フレーム接触を数えていたため、越えることも進むこともできませんでした。3Dのハードル（1台につき1回判定）と同じ決まりに直し、ハードルの間隔が画面で見えるよう縮尺も変えています。

mは残り距離、Hitsは接触回数、Timeは経過秒数です。速度はcm/秒、横のバーはスタミナです。加速度の初期基準は0.3 Gで、重力を含む値と比べるため静止中でも進む場合があります。このページには基準の調整用スライダーはありません。

## データ・記録

- SDK読み込み：ORPHE-CORE-INSOLE.js v0.5.0（既存のCDN参照）。
- CoreToolkitの開始モード：`STEP_ANALYSIS_AND_SENSOR_VALUES`。
- ゲーム入力：`converted_acc` の大きさと `euler.pitch`。コードは初回の角度を保持しますが、ジャンプの比較には現在の角度を使っています。
- 結果フック：両者完走時に勝者番号・勝者の秒数・各プレイヤーの接触回数を共通サイトキットへ渡します。機器名・個人名は渡しません。

## 確認状況

キーボード操作の自動試験で、時機よく跳ぶ走者は接触0回で、一度も跳ばない走者は接触10回で、どちらも完走して結果が出ることを確認しています。実機での接続、足の操作でのジャンプの間合い、切断・再接続は別途確認が必要です。「動作確認済み FW」欄は更新していません。

## English instructions

1. Open `index.html` through a local server or GitHub Pages. Use two ORPHE CORE devices for sensor control, one per player.
2. Use the existing connection switches to select a different CORE for Player 1 and Player 2. The guide explains browser requirements.
3. Player 1 is the upper lane; Player 2 is the lower lane. Check each foot separately.
4. Start begins immediately without a countdown. Move to accelerate and tilt forward/back to jump.
5. Press Esc to reset. Disconnection or opening the guide does not automatically pause play.

Keyboard: Player 1 → accelerates and ↑ jumps; Player 2 D accelerates and W jumps. A computer screen is recommended.

**Hurdle rule:** each of the ten hurdles is judged once, at the moment the runner reaches it. You clear it if your feet are at or above the 0.84 m bar; otherwise one hit is counted and you barely move for about a second. The jump peaks at about 1.32 m and stays above the bar for about 0.49 s. Results appear after both players finish. (Earlier versions could not be cleared: the jump peaked at 0.78 m, below the bar, and every frame within 0.5 m of a hurdle counted as another hit.)

Distance is in m, time in seconds and speed in cm/s. The horizontal bar shows stamina. The default acceleration threshold is 0.3 G against magnitude including gravity, so a still device may accelerate. There are no sensitivity sliders on this page.

The existing SDK v0.5.0 starts `STEP_ANALYSIS_AND_SENSOR_VALUES` and listens to `converted_acc` and `euler`. The result hook sends only numeric winner, time and hit counts to the shared site kit; no device or personal names. An automated keyboard run confirms that a runner who jumps on time finishes with 0 hits and one who never jumps finishes with 10. Real-device jump timing and firmware are unverified.

## 関連するゲーム / Related examples

- [110m ハードル走 / 110m Hurdle Game](../GAME-HURDLE/)
- [110mハードル 2人対戦 / 110m Hurdle VS](../GAME-HURDLE-VS/)
