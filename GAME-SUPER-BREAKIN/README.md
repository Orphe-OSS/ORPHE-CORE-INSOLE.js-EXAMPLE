# SUPER VIRTUAL BREAKIN' — Cypher Battle

ORPHE CORE を両足の甲に着けて、足踏み・足のひねり・両足ジャンプで踊るブレイキンの Virtual Sports Example です。
夜の倉庫のサイファー（円形のダンスフロア）で、ビートに乗ってライバルと 2 ラウンドのバトルをし、ジャッジ 3 人の票で勝敗が決まります。
立ったままの小さな動きを、画面の中のダンサーがトップロック／フットワーク／パワームーブ／フリーズに置き換えて踊ります。

## 作成情報

| 項目 | 内容 |
|---|---|
| 作成者 | Claude（依頼: Yuya Kikukawa） |
| 対応 FW | 未記入 |
| 前提にしている仕様 | ORPHE CORE 2 台（足の甲）/ STEP_ANALYSIS_AND_SENSOR_VALUES / SDK v0.5.0 |

### 動作確認済み FW

（未確認。実機での確認前のプロトタイプです）

## What It Does

- Uses ORPHE CORE impact (acceleration), twist (yaw gyro) and two-foot landing events as the game input,
  through the shared input layer `../assets/js/super-motion.js` (`SuperMotion`).
- Shows a breaking battle as a browser game: a warehouse cypher with a crowd, DJ booth, judges and an LED wall,
  a procedurally animated dancer (IK), and a fully synthesised breakbeat soundtrack (no audio or image files).
- Keyboard and the auto-play demo go through the same `SuperMotion` events as the sensors.

## 遊び方

1 プレイは約 80 秒。自分の番（32 拍）とライバルの番（16 拍）を 2 ラウンド繰り返し、最後にジャッジ 3 人が札を上げます。

| 入力 | ORPHE CORE（両足の甲） | キーボード |
| --- | --- | --- |
| トップロック | ビートに合わせて足踏み（1 拍に 1 歩） | `F` 左足・`J` 右足（`←` `→` でも可） |
| フットワーク | 倍の速さで足踏み（半拍に 1 歩） | `F` `J` を倍速で交互に |
| パワームーブ | 足をその場でひねり続ける | `S`（`↓`）長押し |
| フリーズ | 両足ジャンプ → 着地したら動かない | `Space`（`↑`）→ 何も押さない |
| スタート / もう一度 | タイトル・リザルトで、両足でかかと落とし 2 回（続けて。下の「足でスタート / もう一度」） | `Enter` |
| タイトルへ戻る | — | `Esc` |
| サウンド ON / OFF | — | `M` |

- 画面上部のバーと **DJ CALL** が、今やると得な技（TOPROCK → FOOTWORK → POWER MOVE → FREEZE）を知らせます。
  コールどおりに出すとボーナス。従わずに自由に踊っても点は入ります。
- 足踏みは拍とのずれで PERFECT / GREAT / GOOD / OFF BEAT。下のビートレーンの中央の線がビートです。
- ひねり続けると回転数が増え、3 回転でフレア、7 回転でヘッドスピンに上がります。
- フリーズは拍に合わせて着地すると ON BEAT。そのまま動かずにいると 1 拍ごとに加点（最大 4 拍）。
  セットの最後（28 拍目あたり）でジャンプして、終わりまで止まっていると **FINISH FREEZE**。
- 良い動きを続けると右下の HYPE が上がり、得点が最大 2 倍になります。止まると下がります。
- タイトル画面でも足を動かすと技が出ます（練習。点は入りません）。

### 足でスタート / もう一度（両足でかかと落とし 2 回）

SUPER VIRTUAL シリーズ共通のしぐさです（`SuperMotion.restartGate`）。START / RETRY の横のヒントが明るいあいだだけ数え、数えるたびに丸が 1 つ点きます。
このゲームは両足ジャンプが技（フリーズ）なので、ジャンプや技の練習で始まらないように、次のようにしています。

- 2 回は **続けて（1 秒以内）**。かかと落としの「トントン」は通り、間をあけたジャンプ 2 回では始まりません。
- リザルトは、画面が出てから 2 秒は数えません。
- タイトルは、画面が出てから 2 秒は数えません。足踏み（左右交互に 2 歩）やひねりで練習すると、止めてから 2 秒たつまで数えません。
- CORE を 2 台つないでいるときだけ使えます。`Enter` と START / RETRY のボタンは、いつでも使えます。

### 勝敗と評価

- ジャッジは TECHNIQUE（足踏みの正確さとコンボ）・VARIETY（技の種類とつなぎ）・SHOW（回転・ホールド・フィニッシュ）の 3 人。
  部門ごとに点の高い方へ 1 票で、2 票取った方が勝ち。ライバルも同じ式で採点されます。
- 評価は 3 部門の合計（300 点満点）で S（255〜）/ A（225〜）/ B（190〜）/ C（150〜）/ D。
- 自己ベスト（総得点と評価）はこのブラウザに保存されます（`localStorage` の `breakin.best`）。

### 感度の調整（右上の ORPHE CORE パネル）

パネルは、ほかの SUPER VIRTUAL と同じく、タイトル画面の右上にいつも出ています（開閉のボタンはありません）。プレイ中は小さくなって右上に残ります。

| 項目 | 内容 | 既定値 |
| --- | --- | --- |
| 足踏み | 加速度の大きさがこの値を超えると 1 歩（`SuperMotion.th.stompG`） | 2.2 G |
| ジャンプ着地 | 両足の着地の衝撃がこの値を超えるとフリーズ（`th.hopG`） | 2.6 G |
| ひねり | ヨー方向の角速度がこの値を超え続けるとパワームーブ（`th.spinDps`） | 300 dps |
| 判定の遅れ補正 | センサー由来の足踏みの時刻を、この分だけ前へずらして判定する | 60 ms |
| 鏡写し | ON: 左足で踏むと画面の左側の足が出る | ON |

- パネルのランプ（L STOMP / R STOMP / SPIN / JUMP）は、その動きを検出するたびに光ります。IMPACT メーターの縦線が足踏みのしきい値です。
- 値はこのブラウザに保存されます（`localStorage` の `breakin.cfg`）。
- スイッチを ON にして CORE を選びます（01 = 左足 / 02 = 右足）。キーボードだけでも最後まで遊べます。

### ORPHE らしさと改善メモ

- ダンサーの足は ORPHE のシューズ CG、DJ ブースに ORPHE ロゴ、フロア中央にループのマーク、タイトルとリザルトにロゴ
  （共通部品 `../assets/js/orphe-brand.js`。画像ファイルは足していません）。
- 左下の「改善メモ」で、遊びながら気づいたことをその場で残せます（開いているあいだはバトルが一時停止）。回し方は `../assets/PLAYTEST.md`。

## URL パラメータ

| パラメータ | 内容 |
| --- | --- |
| `?demo=1` | 自動プレイ。お手本どおりに踊り、リザルトまで進みます（画面確認用） |
| `?demo=1&fast=1` | 1 ラウンドに縮めた自動プレイ（リザルトまで約 25 秒） |
| `?quality=low` | 影・床の映り込み・MSAA を切り、観客と粒子を減らします（既定は高品質） |

## 実装メモ

- three.js r160（import map で unpkg から）。ポストプロセスはブルーム＋独自の仕上げパス（放射ブラー・色収差・周辺減光）。
- ダンサーは `dancer.js` の手続きモーション。姿勢を「骨盤・胸・頭の向きと手足の先の位置」で決め、腕と脚は 2 関節の IK。
- 音は `audio.js` が Web Audio で合成（100 BPM のブレイクビーツ、歓声、スクラッチ、エアホーン）。曲の時刻はゲームの時計が基準で、
  ブラウザが申告する出力の遅れ（`AudioContext.outputLatency`、最大 250 ms）の分だけ早めに鳴らして、聞こえるビートを画面にそろえます。
- センサー・キーボード・デモはすべて `SuperMotion` の `stomp` / `spin` / `hop` イベントとして入り、`main.js` の同じ関数（`actStomp` / `actSpin` / `actHop`）を通ります。
  ライバル（CPU）も同じ関数と同じ採点式を使います。
- `lab.html`（`?lab=top` / `six` / `wind` / `flare` / `head` など。`?lab=feet` は足元のシューズ）は技の形を確かめる開発用のページです。
- 仕様の詳細・センサーの対応表・実機で調整が必要な点は [SPEC.md](SPEC.md) にあります。

## 既知の制限

- 実機（ORPHE CORE）での確認はまだしていません。しきい値・判定幅・遅れ補正は初期値です（SPEC.md ⑥）。
- センサーでフリーズを出すには両足の CORE が必要です。1 台なら `Space` でも出せます。
- ランキングはありません（自己ベストのみ）。
