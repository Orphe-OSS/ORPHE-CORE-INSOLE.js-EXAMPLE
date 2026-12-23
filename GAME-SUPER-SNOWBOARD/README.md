# SUPER VIRTUAL SNOWBOARD — BLUEBIRD RUN

ORPHE CORE を両足の甲に着け（または ORPHE INSOLE を両足の靴に入れ）、つま先／かかとへの体重移動でカービングし、ジャンプとひねりでトリックを決める Virtual Sports Example です。
晴れた雪山のコースを三人称視点で滑り降り、旗門（ゲート）とキッカー 4 台を越えてゴールを目指します。1 プレイは約 80〜90 秒です。

## 作成情報

| 項目 | 内容 |
|---|---|
| 作成者（CORE 版） | Claude（依頼: Yuya Kikukawa） |
| 作成者（INSOLE 版） | Claude（依頼: Yuya Kikukawa） |
| 対応 FW | CORE: 未記入 / INSOLE: 未記入 |
| 前提にしている仕様 | ORPHE CORE ×2（足の甲）/ STEP_ANALYSIS_AND_SENSOR_VALUES、または ORPHE INSOLE ×2（靴の中）/ SENSOR_VALUES streamingMode 4（クォータニオン + 加速度 + 角速度 + 圧力 6ch、100 Hz。圧力は `converted_press` [N]、配置は `hardware_revision` に合わせる）/ SDK v0.5.0 |

### 動作確認済み FW

| FW | デバイス | 確認者 | 確認日 |
|---|---|---|---|
| OL4R535xxBCGENE v3.0（CR-3。確認者の報告のまま） | ORPHE CORE 3.0 ×2 | shiratsumu | 2026-12-18 |
| （未確認） | ORPHE INSOLE ×2 | — | — |

## What It Does

- Uses the tilt of both feet (toe side / heel side) from ORPHE CORE as a snowboard edge, a two-foot hop as the pop off a kicker, and a twist of the feet as a spin.
- Shows a sunny mountain run as a browser game: slalom gates, four kickers, carving spray and tracks, a synthesised soundtrack.
- Also playable with two ORPHE INSOLE (switch CORE / INSOLE in the connection panel): the pressure under each foot carves (centre of pressure toe / heel), the load share between the feet crouches / brakes, and unloading both feet pops (shared `assets/js/super-motion-insole.js`).
- Runs entirely on the keyboard too, and has an auto-play demo (`?demo=1`).

## 遊び方

タイトル画面でスタンスを選びます。**REGULAR**（左足が前。つま先側 = 右ターン）か **GOOFY**（右足が前。つま先側 = 左ターン）。
**START**（または Enter、両足でかかと落とし 2 回）でカウントダウンが始まります。カウントダウン中はまっすぐ立って静止してください（傾きのゼロ点を取ります）。
かかと落としは、つま先立ちから両足のかかとを同時に「トン」と落とす動きです。歩いて近づく足音やジャンプ 1 回では始まらないので、スタート前に傾きやジャンプでセンサーの反応を確かめられます。

| やること | ORPHE CORE（両足の甲） | ORPHE INSOLE（両足の靴の中） | キーボード |
|---|---|---|---|
| カービング | つま先側／かかと側に体重をのせる | 足裏のつま先側／かかと側に体重をのせる（足を傾けなくても圧力の重心で効く） | ← → |
| 踏み切り（HOP） | その場で両足ジャンプ | その場で両足ジャンプ（両足が床を離れた瞬間に出る） | Space |
| スピン（180° ずつ） | 足（体）をひねる。大きくひねるほど多く回る | 同じ | A / D（押している間は回り続ける） |
| グラブ | 空中でつま先側／かかと側に踏む | 空中でつま先を上げる（かかと側）／下げる（つま先側） | 空中で ← → |
| クラウチング／ブレーキ | 前足／後ろ足に体重 | 前足／後ろ足に体重（左右の足の荷重の比） | ↑ / ↓ |
| スタート／もう一度 | 両足でかかと落とし 2 回（画面が出てから 2 秒後に受け付け） | 同じ（つま先立ちから両足のかかとを同時に「トン」） | Enter |
| タイトルに戻る／消音 | — | Esc / M |

コツ:

- **ゲート**は 2 本の旗（ポール）のあいだを通ります。旗の矢印は通る側（内側）を指しています。次に通るゲートは、旗が少し明るくなり、真ん中の上に小さな目印（▼）が浮きます。続けて通ると FLOW が上がり、得点が最大 2 倍になります。
- **キッカー**の手前で画面中央に輪が出ます。輪がしぼんで重なる瞬間に跳ぶと PERFECT POP で高く飛べます。
- **空中**ではトリック名が緑のときに着地すれば成功です。回っている途中で着地すると転びます。回転は着地の前に止めましょう。

画面下とタイトルの接続パネルにある ORPHE のシューズは、足（キーボードでは入力）の傾きどおりに動きます。旗・横断幕・ボードの ORPHE ロゴは共通部品 `../assets/js/orphe-brand.js` から描いています。
右下の「改善メモ」で、気づいたことをその場で書けます（開いている間はゲームが止まります）。書き方は [../assets/PLAYTEST.md](../assets/PLAYTEST.md)。

### スコアと評価

ゲート通過（200 点、中心近くは PERFECT で +100）、トリック（回転・グラブ・滞空 × 踏み切り × キッカーの大きさ）、タイムボーナスの合計です。
リザルトで S〜D の評価が出ます。詳しくは [SPEC.md](SPEC.md) の「⑤ スコアと評価」。

### ORPHE INSOLE ×2 で遊ぶ（実機）

1. PC の Chrome でページを開きます（手元のリポジトリなら、リポジトリのルートで `python3 -m http.server 8130` → `http://localhost:8130/GAME-SUPER-SNOWBOARD/`）。
2. 右上の接続パネルの「デバイス」で **INSOLE ×2** を押します。ページが読み直され、次からは INSOLE のまま開きます（戻すときは CORE ×2）。
3. INSOLE を両足の靴に入れて電源を入れ、スイッチ 01 を ON → 一覧から INSOLE を 1 つ、02 を ON → もう 1 つを選びます。
   左右は本体の L / R（バッジ）に合わせるので、どちらのスロットにつないでもかまいません。2 足とも「接続中 LIVE」になれば準備完了です。
4. 片足ずつ体重をのせて、パネルの L / R の行と傾きメーター・シューズが実際の足どおりに動くか確かめます。
5. 横向きに立ち（REGULAR は左足が前）、START・Enter、またはつま先立ちから両足のかかとを同時に「トン」と 2 回落としてスタートします。
   カウントダウン中はまっすぐ立って静止してください（INSOLE の立ったときの荷重・体重のかけ方のゼロ点を取ります）。
6. つま先側／かかと側に体重をのせてカービング、キッカーの手前で両足ジャンプして踏み切り、跳びながらひねってスピン、空中でつま先を上げる／下げるとグラブ。
7. 反応が鈍い・出すぎるときは、Chrome のコンソール（F12）で `SuperMotion.insole.state()`（足ごとの圧力と接地）、`SuperMotion.insole.debug(true)`（判定のログ）を見て、
   [SPEC.md](SPEC.md) の「ORPHE INSOLE で最初に確かめること」の順にしきい値を合わせます。

### URL パラメータ

| パラメータ | 内容 |
|---|---|
| `?demo=1` | 自動プレイ。タイトル → スタート → リザルトまで AI が遊びます（キーボードと同じ経路で入力） |
| `?demo=1&fast=1` | 短いコース（約 25 秒）でリザルトまで |
| `?fast=1` | 短いコースを自分で滑る（確認用） |
| `?quality=low` | 影とブルームを切り、低解像度で描く（遅い PC 用） |
| `?device=insole` / `?device=core` | CORE / INSOLE をこのときだけ指定する（接続パネルの「デバイス」の切り替えは保存されます） |
| `?device=insole&insoleSim=1` | 実機なしの擬似 INSOLE（SDK のシミュレータ。立って少し揺れるデータ）。`insoleSim=11` で INSL1.1 の圧力配置 |

## このExampleで学べること

- 共通入力層 `SuperMotion`（`../assets/js/super-motion.js`）の `lean()` をボードのエッジとして使う方法
- 共通層にない検出（離地、ひねり角の積分）を `motion-ext.js` で足し、同じイベントとして流す方法
- 足の甲の CORE と足裏の INSOLE で、同じ操作を違うデータから作る方法（`../assets/js/super-motion-insole.js`）
- ルール（`sim.js`）と見た目を分け、キーボード・デモ AI・センサーを 1 本の入力経路にまとめる構成

## 使うデータ

- オイラー角（pitch）: つま先側／かかと側の傾き（エッジ）、左右差から前足／後ろ足の体重
- 加速度: 離地（0 G 近く）と着地の衝撃（ホップ）
- 角速度（ヨー）: ひねりの角度（スピン）
- ORPHE INSOLE では、圧力 6ch（`converted_press` [N]）: 足裏の圧力の重心の前後（エッジ）、左右の足の荷重の比（クラウチング／ブレーキ）、両足の荷重が抜けた瞬間（踏み切り）、かかとの荷重の割合（かかと落とし）。空中の足の傾き（グラブ）とヨーは IMU。対応表は [SPEC.md](SPEC.md) の「③」

## 必要なORPHE CORE数

2 台（CORE 01 = 左足、CORE 02 = 右足。どちらも足の甲）。または ORPHE INSOLE 2 足（左足・右足）。キーボードだけでも遊べます。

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
| `motion-ext.js` | 離地とひねり角の検出（しきい値は `th`）。INSOLE では離地に荷重を使う |
| `../assets/js/super-motion-insole.js` | （共通）ORPHE INSOLE の圧力・IMU → SuperMotion と同じ値とイベント。しきい値は `SuperMotion.insole.th` |
| `brand.js` | ORPHE のロゴを描く関数と、足の傾きどおりに動くシューズの表示 |
| `SPEC.md` | 仕様（センサーの対応表、得点、実機で調整が必要な点） |

## Run

リポジトリのルートで静的サーバーを立てて開きます。

```
npx http-server -p 8080 -c-1 .
# http://localhost:8080/GAME-SUPER-SNOWBOARD/
```

ORPHE CORE / INSOLE の接続には Web Bluetooth に対応したブラウザ（Chrome / Edge）が必要です。
接続パネル（右上）の「デバイス」で **CORE ×2** か **INSOLE ×2** を選びます（押すと選択を保存してページを読み直します）。INSOLE は本体の L / R を読み、01 / 02 のどちらにつないでも正しい足として扱います。

## 既知の制限

- **ORPHE INSOLE は実機で未確認です**（2026-12-21 時点）。SDK のシミュレータに合成データを流すテストだけで確かめています。
  しきい値（`SuperMotion.insole.th`）は机上の値で、とくにエッジの感度（圧力の重心 0.2 足長 = 傾き 1.0）、前足／後ろ足の体重の効き、かかと落としの衝撃（1.35 G）は最初の実機プレイで合わせる前提です（[SPEC.md](SPEC.md) の「⑥」）。
  コンソールで `SuperMotion.insole.state()`（足ごとの圧力・接地）と `SuperMotion.insole.debug(true)`（判定のログ）が使えます。
- 実機での確認は、ORPHE CORE 3.0 ×2 で 1 人が遊んで確かめた分（2026-12-18）だけです。しきい値・軸の向きは机上の値のままで、[SPEC.md](SPEC.md) の「⑥ 実機で調整が必要な点」にまとめています。
- 画面の確認はヘッドレスブラウザ（ソフトウェア描画）で行いました。実際の GPU での滑らかさ・音量バランスは未確認です。
- ランキングはありません（自己ベストのみ localStorage に保存）。

### ファイルを変更したとき（キャッシュ対策）

`index.html` の import map と `main.js` / `style.css` の `?v=` を同じ値に更新してください。
