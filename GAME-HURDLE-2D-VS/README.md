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

## 既知の制限・数値の見方

現在の衝突判定では、ハードル付近で接触回数が増え続け、進みにくくなります。同じ模擬センサー入力による試験でも、最初のハードル付近で減速し続ける挙動が再現されています。表示更新ではゲームの物理・衝突処理を変更していません。通常の操作で完走して結果・再試行まで進む経路は未確認です。実装上は両者の完走後に結果が出ます。

mは残り距離、Hitsは接触回数、Timeは経過秒数です。速度はcm/秒、横のバーはスタミナです。加速度の初期基準は0.3 Gで、重力を含む値と比べるため静止中でも進む場合があります。このページには基準の調整用スライダーはありません。

## データ・記録

- SDK読み込み：ORPHE-CORE-INSOLE.js v0.5.0（既存のCDN参照）。
- CoreToolkitの開始モード：`STEP_ANALYSIS_AND_SENSOR_VALUES`。
- ゲーム入力：`converted_acc` の大きさと `euler.pitch`。コードは初回の角度を保持しますが、ジャンプの比較には現在の角度を使っています。
- 結果フック：両者完走時に勝者番号・勝者の秒数・各プレイヤーの接触回数を共通サイトキットへ渡します。機器名・個人名は渡しません。現在のリプレイでは完走に到達していません。

## 確認状況

DOM・スクリプト・資産の保持チェックと、画面の表示確認を行います。既存のリプレイドライバーは `partial`（入力・ジャンプ診断のみ）です。実機での接続、足の操作、切断・再接続、完走経路は別途確認が必要です。「動作確認済み FW」欄は更新していません。

## English instructions

1. Open `index.html` through a local server or GitHub Pages. Use two ORPHE CORE devices for sensor control, one per player.
2. Use the existing connection switches to select a different CORE for Player 1 and Player 2. The guide explains browser requirements.
3. Player 1 is the upper lane; Player 2 is the lower lane. Check each foot separately.
4. Start begins immediately without a countdown. Move to accelerate and tilt forward/back to jump.
5. Press Esc to reset. Disconnection or opening the guide does not automatically pause play.

Keyboard: Player 1 → accelerates and ↑ jumps; Player 2 D accelerates and W jumps. A computer screen is recommended.

**Known limitation:** the existing collision logic repeatedly counts hits near a hurdle and slows progress. Synthetic sensor replay reproduces this at the first hurdle. Physics and collision code are unchanged in this presentation update. A normal complete race and retry remain unverified. The implementation shows results only after both players finish.

Distance is in m, time in seconds and speed in cm/s. The horizontal bar shows stamina. The default acceleration threshold is 0.3 G against magnitude including gravity, so a still device may accelerate. There are no sensitivity sliders on this page.

The existing SDK v0.5.0 starts `STEP_ANALYSIS_AND_SENSOR_VALUES` and listens to `converted_acc` and `euler`. The result hook sends only numeric winner, time and hit counts to the shared site kit; no device or personal names. The existing replay is marked `partial`, covering input and jumps, not a completed race. Real-device behavior and firmware are unverified.

## 関連するゲーム / Related examples

- [110m ハードル走 / 110m Hurdle Game](../GAME-HURDLE/)
- [110mハードル 2人対戦 / 110m Hurdle VS](../GAME-HURDLE-VS/)
