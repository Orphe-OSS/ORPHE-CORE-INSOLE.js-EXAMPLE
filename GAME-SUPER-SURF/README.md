# SUPER VIRTUAL SURF — Sunset Heat

ORPHE COREを両足に着け、足踏みでパドル、両足ジャンプでテイクオフ、つま先とかかとの体重移動で波に乗るVirtual Sports Exampleです。
夕焼けのポイントブレイクで波を3本つかまえ、ターン・エアー・チューブライディングでジャッジの点（10点満点）を競います。

## 作成情報

| 項目 | 内容 |
|---|---|
| 作成者 | Claude（依頼: Yuya Kikukawa） |
| 対応 FW | 未記入 |
| 前提にしている仕様 | ORPHE CORE 2 台（足の甲）/ STEP_ANALYSIS_AND_SENSOR_VALUES / SDK v0.5.0 |

### 動作確認済み FW

（未確認。実機での確認前のプロトタイプです）

## What It Does

- Uses ORPHE CORE acceleration and orientation (via the shared `SuperMotion` input layer) as the game input.
- Shows a surfing heat as a browser game: a breaking wave you can ride up, down and through,
  a sunset point break, and a fully synthesised soundtrack.
- Scores each wave like a surf contest (0–10 per wave, best two of three).

## 遊び方

1ヒート = 波3本（ベスト2本の合計、20点満点）。1プレイは100〜110秒ほどです。

| 入力 | ORPHE CORE ×2（両足の甲） | キーボード |
| --- | --- | --- |
| パドル | その場で交互に足踏み | `←` `→`（`A` `D`）を交互に押す |
| テイクオフ | 「POP UP!」の合図で両足ジャンプ | `Space` |
| 波を登る | GOOFY: つま先に体重（かかとを上げる）／ REGULAR: かかとに体重（つま先を上げる） | `↑`（`W`） |
| 波を下る | GOOFY: かかとに体重 ／ REGULAR: つま先に体重 | `↓`（`S`） |
| エアー | リップ（波のてっぺん）へ登りながら両足ジャンプ | `Space` |
| スタート / もう一度 | 両足でかかと落とし 2 回（画面が出て 2 秒後から） | `Enter` / `Space` / クリック |
| タイトルへ | — | `Esc` |

- **スタンス:** タイトル（または ORPHE CORE パネル）で REGULAR（左足が前）/ GOOFY（右足が前）を選びます。波はどちらもレフト（左へ進む）なので、GOOFY は波に顔を向けるフロントサイド（つま先で登る）、REGULAR は波に背を向けるバックサイド（かかとで登る）です。初期値は GOOFY。選んだスタンスはこの端末に覚えます（確認用に `?stance=regular` / `?stance=goofy` も使えます。こちらは保存しません）。
- **パドル:** 沖から波が近づいてくるあいだ、交互に足踏みしてゲージをためます。白い印まで届けば満点です。
- **テイクオフ:** 波に持ち上げられたところで「POP UP!」が出ます。ゲージとタイミングがよいほど速く走り出せます。跳ばなくても自動で立ちますが、出だしが遅くなります。
- **オープンフェイス:** 体重移動で波を上下に走ります（登る側はスタンスで決まります）。上下に大きく動くほど速くなります。リップで切り返すと OFF THE LIP、ボトムで切り返すと BOTTOM TURN。
  技をつなぐと FLOW の倍率（x1.0〜x2.0）が上がります。
- **エアー:** 登っているとき、リップの近くで両足ジャンプ。速いほど・リップに近いほど大きく飛びます（AIR → BIG AIR → 360 AIR）。着水はまっすぐ立って。
- **バレル:** 波が巻いてチューブになります。右の傾きゲージの光る範囲（登る側寄り。GOOFY はつま先、REGULAR はかかと）に白い丸を保ちます。外れ続けると安定ゲージが減り、0でワイプアウトです。
- **注意:** リップに居座ったり、ボトムの平らな海で止まったりすると失速して、カールにつかまります（SPEED UP! の警告が出ます）。
- 画面右上の **ORPHE CORE** パネルのスイッチをONにして、左足（01）・右足（02）のCOREを接続します。
  「左 足踏み」「右 足踏み」「ジャンプ」のランプと HEEL⇔TOE のメーターで、センサーが反応しているかをスタート前に確認できます。
- カウントダウンの「1」で傾きのゼロ点を取ります。カウントダウン中はまっすぐ立って静止してください。

### ORPHE のモチーフと改善メモ

- サーファーは裸足のまま、ORPHE のロゴとシューズは大会にあって自然な場所に置いています: タイトルの「浜辺に脱いだシューズ」（CORE をつなぐと、足の傾き・足踏みどおりに動きます）、ボードのデッキとボトム、ジャージの背中、パドル中のマーカーブイ、リザルトの「POWERED BY ORPHE CORE」。
- 左下の **改善メモ** ボタンで、遊びながら気づいたことを残せます（開いている間はゲームが止まり、キーも足踏みも効きません）。リザルトでは★で楽しさを一言だけ聞きます（`?demo=1` では出ません）。
- 詳しくは `SPEC.md` の 8・9。

### 確認用のオプション

| URL | 内容 |
| --- | --- |
| `?demo=1` | 自動プレイ。AI がキーボードと同じ経路で操作し、リザルトまで進みます |
| `?demo=1&fast=1` | 各区間を短くした早回し（40秒ほどでリザルト） |
| `?quality=low` | ポストプロセスなし・しぶきとメッシュを減らした軽い描画 |
| `?pr=1` | 解像度の倍率を固定（既定は画面に合わせ、重いときは自動で下げます） |

## このExampleで学べること

- 共通入力層 `SuperMotion`（`../assets/js/super-motion.js`）のイベント（`stomp` / `hop`）と連続値（`lean()`）でゲームを作る方法
- センサー・キーボード・デモ（自動プレイ）を同じ入力経路に流し、ゲーム側の処理を1本にする構成
- 足の傾き（体重移動）をボード系スポーツの操作にする考え方
- 砕ける波のような「形が連続して変わるもの」を、1つの計算（`wavemath.js`）で描画と当たり判定の両方に使う方法

## 使うデータ

- `SuperMotion.on('stomp')` — 足踏み（`converted_acc` の大きさ）
- `SuperMotion.on('hop')` — 両足ジャンプの着地（`converted_acc`）
- `SuperMotion.lean()` — つま先／かかとの体重移動（`euler` のピッチ）
- `SuperMotion.calibrate()` — 傾きのゼロ点

## 必要なORPHE CORE数

- 2台（両足の甲。キーボードだけでも遊べます）

## ファイル構成

| File | Role |
| --- | --- |
| `index.html` | マークアップ、SDK・共通入力層・共通のブランド部品と改善メモ・three.js（import map）の読み込み |
| `main.js` | ゲームのルール（パドル・テイクオフ・ライディングの物理・技の判定・得点）と進行、カメラ、デモAI |
| `wavemath.js` | 砕ける波の断面の形（three.js に依存しない純粋な計算）。メッシュとサーファーの位置の両方が使う |
| `wave.js` | 波のメッシュと海のシェーダー（光の透け・泡・反射） |
| `world.js` | 夕焼けの空、太陽、島と岬、浜辺（ヤシ・灯り・ジャッジタワー・大型ビジョン）、カモメ |
| `surfer.js` | サーファーとボード（コードで作るモデル、姿勢は2関節のIK） |
| `fx.js` | ポストプロセス（ブルーム・光芒・レンズの水滴）と、しぶき・霧・航跡 |
| `audio.js` | Web Audioによる音響（海・チューブの響き・効果音・BGM） |
| `ui.js` | HUD、カウントダウン、ジャッジスコア、リザルト、接続パネルの表示 |
| `brand.js` | ORPHE のモチーフ（ロゴの差し込み、ボードのステッカー、マーカーブイ、タイトルのシューズの展示）。共通の `../assets/js/orphe-brand.js` を使う |
| `motion-ext.js` | このゲームだけの検出の追加分（やわらかい両足ジャンプ、つま先／かかとの感度） |
| `style.css` | スタイル |
| `SPEC.md` | 仕様（流れ・ビジュアル方針・センサーの対応表・得点・実機で調整する点・ORPHE らしさ・改善メモ） |

調整する数値は `main.js` 冒頭の `TUNE`（操作と判定）と `WAVES`（3本の波の大きさ・速さ・長さ）、
`motion-ext.js` の `SurfMotionExt`（つま先／かかとの感度）、共通層の `SuperMotion.th`（足踏み・ジャンプのしきい値）にまとめています。
`main.js` がルール、それ以外のモジュールは演出だけを担当します。

## Run

ローカルサーバを起動して、Chromeで開きます。

```text
http://localhost:8080/GAME-SUPER-SURF/
```

three.js（0.160）とそのポストプロセス用アドオンを unpkg から、ORPHE-CORE-INSOLE.js v0.5.0 を jsDelivr から読み込むため、ネットワーク接続が必要です。

### ファイルを変更したとき（キャッシュ対策）

ゲームは複数の ES モジュールでできています。`index.html` で `main.js`・`style.css`・各モジュール（import map）に同じ `?v=ビルドID` を付けているので、
`.js` / `.css` を変更したら、`index.html` 内のビルドID（例 `20261210c`）をすべて同じ新しい値に書き換えてください。

## Public Position

Prototype of a new Virtual Sports event. Not yet validated on real devices —
see `SPEC.md` (section 6) for the points to tune with ORPHE CORE attached.

## Related Examples

- `GAME-SUPER-HURDLE/` — SUPER VIRTUAL シリーズの基準作
- `GAME-SUPER-JUMP/` — 加速度からジャンプの離地・着地を検出する例
