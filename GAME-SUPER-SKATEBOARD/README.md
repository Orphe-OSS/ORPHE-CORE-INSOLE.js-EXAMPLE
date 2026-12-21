# SUPER VIRTUAL SKATEBOARD — STREET RUN

ORPHE CORE を両足の甲に着け（または ORPHE INSOLE を両足の靴に入れ）、後ろ足の足踏みでプッシュして加速し、その場の両足ジャンプでオーリー、体をひねって 180 / 360 を決める Virtual Sports Example です。
日没直後（ブルーアワー）の商店街の坂道を三人称視点で下り、バリケード・レール・レッジ・ステア・キッカーをつないでコンボを伸ばします。1 プレイは約 60〜100 秒です。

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

- Uses a back-foot stomp from ORPHE CORE as a push, a two-foot hop as an ollie, a twist of the feet in the air as a 180 / 360 spin, a quick swing of one foot as a flip, and the toe-side / heel-side tilt of both feet as steering and grind balance.
- Shows a blue-hour street run as a browser game: a 550 m shopping street with barriers, rails, ledges, stair sets and launch ramps, a combo multiplier, grind sparks, a cheering crowd and a synthesised soundtrack.
- Also playable with two ORPHE INSOLE (switch CORE / INSOLE in the connection panel): the pressure under each foot steers (centre of pressure toe / heel), unloading both feet is the ollie, lifting and putting down the back foot is a push (shared `assets/js/super-motion-insole.js`).
- Runs entirely on the keyboard too, and has an auto-play demo (`?demo=1`).
- The rider wears ORPHE shoes (shared 3D model) and the ORPHE logo / loop mark appear on the deck, signs, ramps and road paint; the title shows the shoes and deck, and the shoes follow your real feet once CORE is connected.
- A 改善メモ (playtest notes) button at the bottom left pauses the game and saves a note together with the input method and the last result (shared `assets/js/playtest-notes.js`; see `assets/PLAYTEST.md`).

## 遊び方

タイトル画面でスタンスを選びます。**REGULAR**（左足が前。右足でプッシュ）か **GOOFY**（右足が前。左足でプッシュ）。
進行方向（画面）に前足を向け、スケートボードに乗るように横向きに立ちます。
**START**（または Enter、両足でかかと落とし 2 回）でカウントダウンが始まります。カウントダウン中はまっすぐ立って静止してください（「1」の表示で傾きのゼロ点を取ります）。
かかと落としは、つま先立ちから両足のかかとを同時に「トン」と落とす動きです。歩いて近づく足音やジャンプ 1 回では始まらないので、スタート前に足踏みやジャンプでセンサーの反応を確かめられます。

| やること | ORPHE CORE（両足の甲） | ORPHE INSOLE（両足の靴の中） | キーボード |
|---|---|---|---|
| プッシュ（加速） | 後ろ足で床を踏む（足踏み） | 後ろ足を上げて下ろす（もう片足は床につけたまま） | ↑ |
| オーリー（ジャンプ） | その場で両足ジャンプ | その場で両足ジャンプ（両足が床を離れた瞬間に出る） | Space |
| スピン（180° ずつ） | 跳びながら足（体）をひねる。軽くひねると 180、大きくひねると 360 | 同じ | A / D（空中で 1 回押すごとに 180°。最大 720） |
| フリップ | 空中で片足を素早く振る（前足 = キックフリップ、後ろ足 = ヒールフリップ） | 同じ | S または ↓ / W（空中で 1 回押すごとに 1 回転。最大 3） |
| 曲がる／グラインドのバランス | つま先側／かかと側に体重をのせる（かかと／つま先が少し上がる） | 足裏のつま先側／かかと側に体重をのせる（足を傾けなくても、圧力の重心で効く） | ← → |
| スタート／もう一度 | 両足でかかと落とし 2 回（画面が出てから 2 秒後に受け付け） | 同じ（つま先立ちから両足のかかとを同時に「トン」） | Enter |
| タイトルに戻る／消音 | — | Esc / M |

コツ:

- **跳ぶ合図**: 障害物が近づくと画面中央に輪が出ます。輪がしぼんで重なった瞬間が跳びどきです。頂点が障害物の真上に来ると PERFECT POP。
- **バリケード**は跳び越えます。**レール／レッジ**は手前でオーリーして乗るとグラインド。**ステア（階段）**は手前ぎりぎりで跳んで飛び越えます（手すりに合わせると HANDRAIL GRIND）。
- **キッカー（ジャンプ台）**は、台の上でジャンプすると BOOST で高く飛べます。コーンや横向きの車を飛び越えます。
- **グラインド中**は画面下のバランスメーターの丸が左右に流れます。逆側に体重をかけて真ん中に戻します。ジャンプで飛び降りて、そのまま空中トリックにつなげられます。
- **空中**では「OK — 着地！」が出てから着地すれば成功です。回っている途中で着地すると SKETCHY（点が半分）か転倒になります（センサーで遊んでいる間は転倒にはなりません）。
- **コンボ**: スピン／フリップをきれいに決める、またはレールに乗るたびに倍率が +1（最大 ×8）。地面を走る時間が 3.8 秒続くか、転ぶと ×1 に戻ります。
- 何もしなくてもゆっくり進みます（時速 19 km ほど）。プッシュすると速くなり、タイムボーナスが付きます。

### スコアと評価

得点 = Σ（技の点 × そのときの倍率）＋ リング（1 個 50 点）＋ タイムボーナスです。
リザルトでスコア、S〜D の評価、ベストトリック 3 つ、スタッツ（タイム・最大コンボ・最長グラインド・最高速・転倒など）が出ます。
評価の目安（全長コース）: S 85,000〜 / A 48,000〜 / B 24,000〜 / C 10,000〜 / D それ未満。詳しくは [SPEC.md](SPEC.md) の「⑤ スコアと評価」。

### 接続パネル（右上「ORPHE CORE」／「ORPHE INSOLE」）

- 「デバイス」で **CORE ×2**（足の甲）か **INSOLE ×2**（靴の中）を選びます。押すと選択をこのブラウザに保存してページを読み直します（CORE と INSOLE の接続 UI は同じページに同時に置けないため）。1 台ずつ混ぜる使い方には対応していません。
- 2 つのスイッチを ON にして、左足（01）・右足（02）を接続します。INSOLE は本体の左右（L / R のバッジ）を読み、01 / 02 のどちらにつないでも正しい足として扱います。
- INSOLE では、カウントダウン中の静止で、傾き（足裏の圧力の重心）・左右の体重の比・立ったときの荷重のゼロ点を取ります。
- 傾きメーター（HEEL — TOE）と、プッシュ／オーリー／スピン／フリップのランプで、センサーが反応しているかをスタート前に確かめられます。
- 「傾きの感度」スライダー（0.8〜3.0、既定 1.6）で、曲がる・バランスの効きを調整できます。値はこのブラウザに保存されます。
- 1 台だけ接続したときは、その足の足踏みでプッシュ、離地を検出したときにオーリーになります。
- CORE がつながっている間は「やさしめ」のルールになります（回りきらない着地を転倒にしない、グラインドのバランスがゆっくり倒れる）。
  実機でしきい値を合わせる前でも、意図しない検出で転びにくくするためです。キーボードだけのときは通常のルールです。

### ORPHE INSOLE ×2 で遊ぶ（実機）

1. PC の Chrome でページを開きます（手元のリポジトリなら、リポジトリのルートで `python3 -m http.server 8130` → `http://localhost:8130/GAME-SUPER-SKATEBOARD/`）。
2. 右上の接続パネルの「デバイス」で **INSOLE ×2** を押します。ページが読み直され、次からは INSOLE のまま開きます（戻すときは CORE ×2）。
3. INSOLE を両足の靴に入れて電源を入れ、スイッチ 01 を ON → 一覧から INSOLE を 1 つ、02 を ON → もう 1 つを選びます。
   左右は本体の L / R（バッジ）に合わせるので、どちらのスロットにつないでもかまいません。2 足とも「接続中 LIVE」になれば準備完了です。
4. 片足ずつ体重をのせて、パネルの L / R の行と傾きメーター・シューズが実際の足どおりに動くか確かめます。
5. 横向きに立ち（REGULAR は左足が前）、START・Enter、またはつま先立ちから両足のかかとを同時に「トン」と 2 回落としてスタートします。
   カウントダウン中はまっすぐ立って静止してください（INSOLE の立ったときの荷重・体重のかけ方のゼロ点を取ります）。
6. 後ろ足を上げて下ろすとプッシュ、その場で両足ジャンプするとオーリー、跳びながらひねると 180 / 360、つま先側／かかと側に体重をのせて曲がる。
7. 反応が鈍い・出すぎるときは、Chrome のコンソール（F12）で `SuperMotion.insole.state()`（足ごとの圧力と接地）、`SuperMotion.insole.debug(true)`（判定のログ）を見て、
   [SPEC.md](SPEC.md) の「ORPHE INSOLE で最初に確かめること」の順にしきい値を合わせます。

### URL パラメータ

| パラメータ | 内容 |
|---|---|
| `?demo=1` | 自動プレイ。タイトル → スタート → リザルトまで AI が遊びます（キーボードと同じ経路で入力） |
| `?demo=1&fast=1` | 短いコース（196 m。リザルトまで 25 秒ほど） |
| `?fast=1` | 短いコースを自分で滑る（確認用） |
| `?quality=low` | 影とポストプロセスを切り、低解像度で描く（遅い PC 用） |
| `?pr=0.5` | 描画解像度の倍率を固定する（確認用） |
| `?device=insole` / `?device=core` | CORE / INSOLE をこのときだけ指定する（パネルの切り替えは保存されます） |
| `?device=insole&insoleSim=1` | 実機なしの擬似 INSOLE（SDK のシミュレータ。立って少し揺れるデータ）。`insoleSim=11` で INSL1.1 の圧力配置 |

## このExampleで学べること

- 共通入力層 `SuperMotion`（`../assets/js/super-motion.js`）のイベント（`stomp` / `hop` / `kick`）と `lean()` を、1 つの競技の操作に読み替える方法
- 共通層にない検出（離地、ジャンプ中のひねり角、踏み切り・着地の衝撃と足踏みの区別）を `motion-ext.js` で足す方法
- 足の甲の CORE と足裏の INSOLE で、同じ操作を違うデータから作る方法（`../assets/js/super-motion-insole.js`。INSOLE は圧力の重心・荷重・離地、CORE は傾き・衝撃）
- ルール（`sim.js`）と見た目を分け、キーボード・デモ AI・センサーを 1 本の入力経路にまとめる構成

## 使うデータ

- 加速度: 足踏み（プッシュ）、両足ジャンプの衝撃（ホップ）と離地（0 G 近く）
- オイラー角: pitch = つま先側／かかと側の傾き（曲がる・バランス）、yaw = ジャンプ中のひねり角（スピン）
- 角速度: 片足の素早い振り（フリップ）
- ORPHE INSOLE では、圧力 6ch（`converted_press` [N]）: 足裏の圧力の重心の前後（曲がる・バランス）、両足の荷重が抜けた瞬間（オーリー）、片足の荷重が抜けて戻る（プッシュ）、かかとの荷重の割合（かかと落とし）。角速度・クォータニオン（ヨー）は CORE と同じ使い方。対応表は [SPEC.md](SPEC.md) の「③」

## 必要なORPHE CORE数

2 台（CORE 01 = 左足、CORE 02 = 右足。どちらも足の甲）。または ORPHE INSOLE 2 足（左足・右足）。キーボードだけでも遊べます。

## ファイル構成

| ファイル | 役割 |
|---|---|
| `index.html` / `style.css` | 画面の骨組みと HUD、接続パネル |
| `main.js` | つなぎ役: 入力 → ルール → 見た目・音・HUD、画面遷移、カメラ |
| `course.js` | コースの定義（セクションの位置、地面の高さ、リング） |
| `sim.js` | ルール（速度、オーリー、トリック、グラインド、転倒、得点、評価）。調整値は `TUNE` |
| `demo.js` | 自動プレイ（ルールの状態だけを見て、人と同じ入力を出す） |
| `motion-ext.js` | SuperMotion のイベント・生データ → スケートボードの 5 つの操作（しきい値は `th`） |
| `../assets/js/super-motion-insole.js` | （共通）ORPHE INSOLE の圧力・IMU → SuperMotion と同じ値とイベント。しきい値は `SuperMotion.insole.th` |
| `world.js` / `skater.js` / `fx.js` | 街並みと障害物、スケーターと板、ポストプロセスと粒子 |
| `brand.js` / `showcase.js` | ORPHE のロゴ・シューズを使うための道具、タイトルの展示（シューズとデッキ） |
| `audio.js` | Web Audio の合成音とビート（音源ファイルなし） |
| `SPEC.md` | 仕様（センサーの対応表、得点、実機で調整が必要な点） |

## Run

リポジトリのルートで静的サーバーを立てて開きます。

```
npx http-server -p 8080 -c-1 .
# http://localhost:8080/GAME-SUPER-SKATEBOARD/
```

ORPHE CORE / INSOLE の接続には Web Bluetooth に対応したブラウザ（Chrome / Edge）が必要です。

## 既知の制限

- **ORPHE INSOLE は実機で未確認です**（2026-12-21 時点）。SDK のシミュレータに合成データ（立つ・体重移動・プッシュ・ジャンプ・かかと落とし・歩く・走る）を流すテストだけで確かめています。
  しきい値（`SuperMotion.insole.th`）は机上の値で、とくに曲がる感度（圧力の重心 0.2 足長 = 傾き 1.0）と、かかと落としの衝撃（1.35 G）は最初の実機プレイで合わせる前提です。
  最初に確かめることとコンソールでの調整のしかたは [SPEC.md](SPEC.md) の「ORPHE INSOLE で最初に確かめること」「コンソールでの調整（INSOLE）」にまとめています。
- INSOLE のプッシュは、後ろ足を下ろしてから約 0.13 秒後に出ます（CORE と同じく、跳ぶ直前の足踏みと区別するための待ち）。
- 実機での確認は、ORPHE CORE 3.0 ×2 で 1 人が遊んで確かめた分（2026-12-18）だけです。しきい値・軸の向きは机上の値のままで、[SPEC.md](SPEC.md) の「⑥ 実機で調整が必要な点」にまとめています。
  とくに、オーリーの検出タイミング、ひねりの向き（`yawSign`）、フリップの誤検出、傾きの感度は最初の実機プレイで合わせる前提です。
- 画面の確認はヘッドレスブラウザ（ソフトウェア描画）で行いました。実際の GPU での滑らかさ・音量バランスは未確認です。
- ランキングはありません（自己ベストのみ localStorage に保存）。

### ファイルを変更したとき（キャッシュ対策）

`index.html` の import map と `main.js` / `style.css` の `?v=` を同じ値に更新してください。
