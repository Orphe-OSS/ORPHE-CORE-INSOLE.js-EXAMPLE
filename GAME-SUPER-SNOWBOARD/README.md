# SUPER VIRTUAL SNOWBOARD — BLUEBIRD RUN

ORPHE CORE を両足の甲に着け、つま先／かかとへの体重移動でカービングし、ジャンプとひねりでトリックを決める Virtual Sports Example です。
晴れた雪山のコースを三人称視点で滑り降り、旗門（ゲート）とキッカー 4 台を越えてゴールを目指します。1 プレイは約 80〜90 秒です。

## 作成情報

| 項目 | 内容 |
|---|---|
| 作成者 | Claude（依頼: Yuya Kikukawa） |
| 対応 FW | 未記入 |
| 前提にしている仕様 | ORPHE CORE 2 台（足の甲）/ STEP_ANALYSIS_AND_SENSOR_VALUES / SDK v0.5.0 |

### 動作確認済み FW

| FW | デバイス | 確認者 | 確認日 |
|---|---|---|---|
| OL4R535xxBCGENE v3.0（CR-3。確認者の報告のまま） | ORPHE CORE 3.0 ×2 | shiratsumu | 2026-12-18 |

## What It Does

- Uses the tilt of both feet (toe side / heel side) from ORPHE CORE as a snowboard edge, a two-foot hop as the pop off a kicker, and a twist of the feet as a spin.
- Shows a sunny mountain run as a browser game: slalom gates, four kickers, carving spray and tracks, a synthesised soundtrack.
- Runs entirely on the keyboard too, and has an auto-play demo (`?demo=1`).

## 遊び方

タイトル画面でスタンスを選びます。**REGULAR**（左足が前。つま先側 = 右ターン）か **GOOFY**（右足が前。つま先側 = 左ターン）。
**START**（または Enter、その場で両足ジャンプ）でカウントダウンが始まります。カウントダウン中はまっすぐ立って静止してください（傾きのゼロ点を取ります）。

| やること | ORPHE CORE（両足の甲） | キーボード |
|---|---|---|
| カービング | つま先側／かかと側に体重をのせる | ← → |
| 踏み切り（HOP） | その場で両足ジャンプ | Space |
| スピン（180° ずつ） | 足（体）をひねる。大きくひねるほど多く回る | A / D（押している間は回り続ける） |
| グラブ | 空中でつま先側／かかと側に踏む | 空中で ← → |
| クラウチング／ブレーキ | 前足／後ろ足に体重 | ↑ / ↓ |
| スタート／もう一度 | 両足ジャンプ | Enter |
| タイトルに戻る／消音 | — | Esc / M |

コツ:

- **ゲート**は 2 本の旗（ポール）のあいだを通ります。旗の矢印は通る側（内側）を指しています。続けて通ると FLOW が上がり、得点が最大 2 倍になります。
- **キッカー**の手前で画面中央に輪が出ます。輪がしぼんで重なる瞬間に跳ぶと PERFECT POP で高く飛べます。
- **空中**ではトリック名が緑のときに着地すれば成功です。回っている途中で着地すると転びます。回転は着地の前に止めましょう。

画面下とタイトルの接続パネルにある ORPHE のシューズは、足（キーボードでは入力）の傾きどおりに動きます。旗・横断幕・ボードの ORPHE ロゴは共通部品 `../assets/js/orphe-brand.js` から描いています。
右下の「改善メモ」で、気づいたことをその場で書けます（開いている間はゲームが止まります）。書き方は [../assets/PLAYTEST.md](../assets/PLAYTEST.md)。

### スコアと評価

ゲート通過（200 点、中心近くは PERFECT で +100）、トリック（回転・グラブ・滞空 × 踏み切り × キッカーの大きさ）、タイムボーナスの合計です。
リザルトで S〜D の評価が出ます。詳しくは [SPEC.md](SPEC.md) の「⑤ スコアと評価」。

### URL パラメータ

| パラメータ | 内容 |
|---|---|
| `?demo=1` | 自動プレイ。タイトル → スタート → リザルトまで AI が遊びます（キーボードと同じ経路で入力） |
| `?demo=1&fast=1` | 短いコース（約 25 秒）でリザルトまで |
| `?fast=1` | 短いコースを自分で滑る（確認用） |
| `?quality=low` | 影とブルームを切り、低解像度で描く（遅い PC 用） |

## このExampleで学べること

- 共通入力層 `SuperMotion`（`../assets/js/super-motion.js`）の `lean()` をボードのエッジとして使う方法
- 共通層にない検出（離地、ひねり角の積分）を `motion-ext.js` で足し、同じイベントとして流す方法
- ルール（`sim.js`）と見た目を分け、キーボード・デモ AI・センサーを 1 本の入力経路にまとめる構成

## 使うデータ

- オイラー角（pitch）: つま先側／かかと側の傾き（エッジ）、左右差から前足／後ろ足の体重
- 加速度: 離地（0 G 近く）と着地の衝撃（ホップ）
- 角速度（ヨー）: ひねりの角度（スピン）

## 必要なORPHE CORE数

2 台（CORE 01 = 左足、CORE 02 = 右足。どちらも足の甲）。キーボードだけでも遊べます。

## ファイル構成

| ファイル | 役割 |
|---|---|
| `index.html` / `style.css` | 画面と HUD、接続パネル |
| `main.js` | 入力 → ルール → 見た目・音・HUD のつなぎ、画面遷移、カメラ、デモ |
| `course.js` | コース定義と雪面の高さ関数 |
| `sim.js` | ルール（カービング、ゲート、踏み切り、回転、着地、得点）。調整値は `TUNE` |
| `ai.js` | デモ用の AI |
| `world.js` / `rider.js` / `fx.js` | 雪山、ライダー、ポストプロセスと粒子 |
| `audio.js` | Web Audio の合成音と音楽（音源ファイルなし） |
| `motion-ext.js` | 離地とひねり角の検出（しきい値は `th`） |
| `brand.js` | ORPHE のロゴを描く関数と、足の傾きどおりに動くシューズの表示 |
| `SPEC.md` | 仕様（センサーの対応表、得点、実機で調整が必要な点） |

## Run

リポジトリのルートで静的サーバーを立てて開きます。

```
npx http-server -p 8080 -c-1 .
# http://localhost:8080/GAME-SUPER-SNOWBOARD/
```

ORPHE CORE の接続には Web Bluetooth に対応したブラウザ（Chrome / Edge）が必要です。

## 既知の制限

- 実機での確認は、ORPHE CORE 3.0 ×2 で 1 人が遊んで確かめた分（2026-12-18）だけです。しきい値・軸の向きは机上の値のままで、[SPEC.md](SPEC.md) の「⑥ 実機で調整が必要な点」にまとめています。
- 画面の確認はヘッドレスブラウザ（ソフトウェア描画）で行いました。実際の GPU での滑らかさ・音量バランスは未確認です。
- ランキングはありません（自己ベストのみ localStorage に保存）。

### ファイルを変更したとき（キャッシュ対策）

`index.html` の import map と `main.js` / `style.css` の `?v=` を同じ値に更新してください。
