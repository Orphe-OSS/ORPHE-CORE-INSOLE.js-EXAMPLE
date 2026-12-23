# SUPER VIRTUAL TABLE TENNIS — swing the sensor, play the rally

ORPHE CORE を **ラケットを持つ手に握って振る** 卓球の Virtual Sports Example です。
夜のアリーナで CPU と 1 対 1。振った瞬間に当たり、振りの速さが球の強さに、振り方（下から上 / 上から下 / 振り抜く向き）が球種とコースになります。
選手の移動は自動なので、「いつ振るか」と「どう振るか」だけに集中できます。

## 作成情報

| 項目 | 内容 |
|---|---|
| 作成者 | Claude（依頼: Yuya Kikukawa） |
| 対応 FW | 未記入 |
| 前提にしている仕様 | ORPHE CORE ×1（ラケットを持つ手に握る）/ SENSOR_VALUES / SDK v0.5.0 |

### 動作確認済み FW

（未確認。実機での確認前のプロトタイプです）

## What It Does

- Hold one ORPHE CORE in your racket hand and swing: the gyro peak is the moment of impact, swing speed becomes ball speed.
- Low-to-high swing = drive (topspin), high-to-low = cut (backspin), follow-through direction = course. A strong swing at a high ball is a smash.
- Serve with a small upward flick (toss), then swing as the ball falls.
- 1 vs 1 against a CPU opponent: first to 5 or 11 points, deuce, serve change, three difficulty levels.
- Everything is generated in code: arena, crowd, players, ball physics (gravity, drag, Magnus force, table and net bounces) and all sounds. No image or audio files.
- ORPHE touches: both players wear ORPHE shoes (shared 3D model), and the ORPHE logo is on the table, LED boards, court mat, big screen and UI.

## 遊び方

タイトルで難易度（EASY / NORMAL / HARD）と長さ（5 点 / 11 点）を選び、START を押します。
センサー接続中は、強く 3 回振ってもスタートします。
リザルトの「もう一度」も同じです（ラケットを強く 3 回振る）。結果が出てから 2 秒は数えないので、ひと呼吸おいてから振ってください。

打点に出る **輪がボールに向かって縮みます。輪が閉じる瞬間に振る** のが理想のタイミングです（PERFECT）。
良いタイミングで強く打つと相手が崩れ、浮いた球（CHANCE!）が返ってきます。高い球を強く振るとスマッシュです。

### センサー（ORPHE CORE ×1。ラケットを持つ手に握る）

| 体の動き | ゲームの動き |
| --- | --- |
| ラケットを振る | スイング。振った瞬間に当たる。振りの速さ = 球の強さ |
| 下から上へ振る | ドライブ（上回転。山なりで深く入り、弾んでから伸びる） |
| 上から下へ振る | カット（下回転。低くおそい球。相手が持ち上げにくい） |
| 左へ / 右へ振り抜く | コース（左 / 右） |
| 小さく振り上げる | サーブのトス。落ちてきたところを振る |
| 高い球（CHANCE!）を強く振る | スマッシュ |
| 強く 3 回振る（タイトル・リザルト） | スタート・もう一度 |

使う CORE は 1 台だけです（2 台目はつなぎません）。

握る向きは決めなくて大丈夫です（静止しているときの重力の向きから「上」を求めます）。
打つ前にラケットを後ろへ引いても空振りにはなりません（早すぎる振りは数えず、次の振りをすぐ受け付けます）。
カウントダウンの間は手を止めてください（そこで基準を取ります）。

### スタート前の試し振り

センサーを接続すると、タイトル画面で振るだけで試し振りができます。強さ（%）と球種（DRIVE / CUT / FLAT）が出て、
右上のパネルに振りの値（dps・power・lift・aim）が残ります。感度や向きは、ここで振りながら合わせてください。

右上のパネルの「調整」:

- **スイングの始まり / 最大の強さ**（dps）: 軽く振っても反応しない・強く振っても弱い、というときに
- **遅れの補正**（ms）: ちょうどで振ったつもりが LATE になるなら増やす、EARLY になるなら減らす
- **コースの決め方**: 振り抜く向き（既定）/ タイミング（早い = 引っぱる、遅い = 流す）/ おまかせ
- **左右のコースを反転 / ドライブとカットを反転**: 逆に出るときに
- **タイミングの輪を出す**: 慣れたら消せます

### キーボード（センサーなしで最後まで遊べます）

| キー | 動作 |
| --- | --- |
| `Space` 長押し → 離す | スイング。**離した瞬間に当たる**。押した長さ = 強さ（約 0.4 秒で最大） |
| `F` | すぐ振る（強さ 62%） |
| `←` `→`（`A` `D`） | コース（左 / 右） |
| `↑`（`W`）/ `↓`（`S`） | ドライブ / カット（押しながら振る） |
| `Shift` | 踏み込み（強打。押しながら振ると球が 1.1 倍速い。キーボードだけ） |
| `Space`（自分のサーブ） | 1 回目でトス、落ちてきたらもう 1 回で打つ |
| `Enter` / `Space` | START・もう一度 |
| `1` `2` `3` | 難易度（タイトル） |
| `P` / `Esc` | ポーズ / タイトルへ |

## URL パラメータ

| パラメータ | 内容 |
| --- | --- |
| `?demo=1` | 自動プレイ。タイトルからリザルトまで進む |
| `?demo=1&fast=1` | 3 点先取・演出短縮の自動プレイ（動作確認用） |
| `?quality=low` | 影とポストプロセスなしの軽い描画 |
| `?diff=easy\|normal\|hard` | 難易度 |
| `?target=5\|11` | 先取点 |
| `?seed=数字` | 乱数の種（同じ展開を再現） |
| `?aa=off` / `?aa=msaa` | 確認用。縁をなめらかにする処理（SMAA）を切る / 以前の MSAA ×4 に戻す（SMAA なし） |

## スコアと評価

取った点、勝利ボーナス（難易度で倍率）、点差、タイミング（PERFECT / GOOD の割合）、スマッシュの決定打、最長ラリー、最速球速の合計です。
評価は S〜D（勝ち: S / A / B、負け: B / C / D）。くわしい配点は [SPEC.md](SPEC.md) にあります。
自己ベスト（スコア・最長ラリー・最速球速）はブラウザに保存されます。

## ORPHE らしさと改善メモ

- 自分も相手も ORPHE のシューズ（共通の 3D モデル）を履いています。得点したときとリザルトのカメラは、足もとまで映します。
- ORPHE のロゴは卓球台の側面・LED 看板・コートマット・大型ビジョン・ウェア（ループのマーク）と、タイトル / HUD / リザルトにあります。
- 右下の「改善メモ」で、遊びながら気づいたことを書き残せます（メモ欄を開いている間、ゲームはキーに反応しません）。リザルトのスコアと評価も一緒に記録されます。

## ファイル

| ファイル | 役割 |
| --- | --- |
| `index.html` / `style.css` | 画面と UI |
| `main.js` | 進行・入力・カメラ・HUD・デモ |
| `sim.js` | ボールの物理、打球の計算、ルール、CPU の判断（node でも動く） |
| `world.js` | アリーナ（台・ネット・看板・客席・照明） |
| `players.js` | 選手（腕と脚の IK、足運び、ORPHE のシューズ） |
| `fx.js` | ボール・軌跡・火花・タイミングの輪・ポストプロセス（ブルーム・SMAA） |
| `audio.js` | 効果音・歓声・BGM（Web Audio で合成） |
| `motion-ext.js` | 手に握った CORE のスイング検出（このゲーム専用。共通層の候補） |
| `SPEC.md` | 仕様（センサーの対応表としきい値、実機で調整が必要な点） |

共通部品（`../assets/js/super-motion.js`、`orphe-brand.js`、`playtest-notes.js`）はそのまま使い、変更していません。

## 実機での注意

実機では未確認です。振りのしきい値、ドライブ / カットの向き、コースの左右、遅れの補正は、実際に握って振りながら調整が必要です。
調整する場所と、うまくいかないときの切り替え先は [SPEC.md](SPEC.md) の「6. 実機で調整が必要な点」にまとめています。
