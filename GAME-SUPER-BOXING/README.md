# SUPER VIRTUAL BOXING — 世界バーチャルボクシング

ORPHE CORE を両手に 1 個ずつ握って、本当にパンチして戦う一人称の 3D ボクシングです。キーボードだけでも同じ試合ができます。

**ベータ版です。** パンチの認識は実機の収録で調整してあります。ガード・スリップ・しゃがみは 2026-12-11 の実機レビューで働くことを確かめましたが、そのレビューを受けて入れた変更（下記）は実機ではまだ確認していません。

## 作成情報

| 項目 | 内容 |
|---|---|
| 作成者 | Yuya Kikukawa（kikyu） |
| 対応 FW | 未記入 |
| 前提にしている仕様 | ORPHE CORE 2 台（左右の手に 1 台ずつ握る）/ SENSOR_VALUES（Realtime、200 Hz）/ 加速度 ±16 g・角速度 ±2000 °/s / SDK v0.4.0（ビルドに同梱。CDN からは読み込まない） |

### 動作確認済み FW

| FW | デバイス | 確認者 | 確認日 |
|---|---|---|---|
| （未確認） | ORPHE CORE 3.0 ×2 | Yuya Kikukawa | 2026-12-01 |
| OL4R535xxBCGENE v3.0（CR-3。確認者の報告のまま） | ORPHE CORE 3.0 ×2 | shiratsumu | 2026-12-11 |

- 2026-12-01 の確認は、CPU 戦 1 試合（66 発、1 ラウンド KO 勝ち）をカメラとセンサーの生データつきで収録し、動画と突き合わせたものです。FW の版は記録していません。
- 2026-12-11 の確認は、初めて遊ぶ人による CPU 戦 3 試合です。左右の接続、タイトルの動作チェック、パンチの出方、強さの表示（LIGHT〜MAX に散らばる）、GUARD・スリップ・しゃがみの点灯を確かめました。
- そのレビューで分かった問題（キャリブレーションをやり直せない、「前の手」が分かりにくい、失敗しても「準備完了」と出る、片手が取れないと左右のよけが効かない、練習する場所がない、相手のダウン中に動けない）を 2026-12-12 に直しました。この変更は模擬データと headless Chrome では確かめましたが、**実機ではまだ確認していません**。

## What It Does

- First-person 3D boxing with an ORPHE CORE held in each hand (acceleration, gyro and quaternion at 200 Hz).
- A punch is not sorted into three fixed kinds: its rising angle and how far it comes round the side are measured, the glove flies at that angle, and a stroke near a border (a rising hook) counts as both kinds.
- Read the opponent's guard and punch the opening; guard by holding both fists quiet; slip and duck out of your stance.
- Three opponents, three difficulty levels, guided calibration with a live check before the bout, a motion lab, and optional recording of a bout (camera + raw IMU + game events, saved locally as a ZIP).

## 遊び方

1. Chrome または Edge で開きます（Web Bluetooth が必要です）。キーボードで遊ぶだけなら接続は不要です。
2. 上のバーで「左手 / Left」「右手 / Right」のスイッチを入れ、CORE を 1 台ずつ接続します。
3. タイトルに **「CORE 動作チェック / Live check」** が出ます。パンチすると、リングの選手が同じパンチを打ちます。左右とも動きが出ることをここで確かめます。
4. **スタート** → キャリブレーション（構える → 左手でまっすぐ 2 回 → 右手でまっすぐ 2 回 → 左へ・右へ・しゃがむ。約 20 秒）→ 相手を選んで試合。
5. キャリブレーションは、タイトルと相手選択の **「キャリブレーション」** から何度でもやり直せます。取れなかった項目があると「調整が不完全です」と出るので、やり直してください。
6. タイトルの **「練習 / PRACTICE」** で、ストレート・フック・アッパー・ガード・スリップ・しゃがみを 1 つずつ試せます（リングの選手が同じ動きをします）。

| 動き | CORE | キーボード |
| --- | --- | --- |
| ストレート（前の手はジャブ） | まっすぐ前へ突き出す | `F` / `J` |
| フック | ひじを曲げたまま、腕を横から回して打つ | `D` / `K` |
| アッパー | 下から上へ突き上げる | `S` / `L` |
| ガード | 両手を静かに保つ | `Space` |
| スリップ | 構えから体ごと左右にすばやく倒す | `←` / `→` |
| しゃがみ | 構えからすばやくしゃがむ | `↓` |
| 強打 | 大きく速く振る | 長押しして放す、または `Shift`＋パンチ |
| ダウンから立つ | 左右交互にパンチ | 左右のパンチキーを交互に |

- 相手のグローブが顔の前ならフック、こめかみならストレート、前かがみならアッパーが通ります。
- 試合中は画面下の中央に **◀ SLIP ／ GUARD ／ ▼ DUCK ／ SLIP ▶** があり、いま数えられている防御が点灯します。
- 右上の **REC** を入れると、試合ごとにカメラ映像・センサーの生データ・試合の記録を ZIP で保存します。データはブラウザの中だけで扱い、どこにも送信しません。
- `M` でモーションラボ（波形と判定のログ）、`Esc` でポーズ。
- 実機が無いときは、タイトルの「仮想 CORE / Simulated COREs」か URL の `?sim=1` で、合成したセンサーデータで校正から試合まで試せます。

**まわりを片づけて、腕を伸ばしてもぶつからない場所で遊んでください。CORE はしっかり握ってください。**

## 既知の制限

- 手を下ろす動きとしゃがむ動きは、拳のセンサーでは同じ信号になるため、しゃがみと判定されることがあります。
- 連打しながらのしゃがみは拾えません。
- 座ったままのスリップは、しゃがみと判定されることがあります。
- 2 台を同時につなぐと片方の受信が大きく落ちる Mac があります（ページ側では直せません）。タイトルの動作チェックと、モーションラボの受信レートで確かめてください。

## このフォルダについて

ほかの example と違い、このフォルダは**ビルド済みのファイル**です（`index.html` と `assets/`）。

- ゲームのソースは SDK のリポジトリ [ORPHE-CORE-INSOLE.js](https://github.com/Orphe-OSS/ORPHE-CORE-INSOLE.js) で開発していて、まだ公開していません（`example/super-virtual-boxing/` として公開を準備しています）。
- SDK（v0.4.0）は jsDelivr から読み込まず、ビルドの中に入っています。そのため `scripts/bump-sdk.mjs` の対象になりません。SDK を上げるときは、ソース側でビルドし直して `index.html` と `assets/` を置き換えます。
- スクリプトは `assets/*.min.js` です（`scripts/check-links.mjs` の互換 API チェックは、手書きの example コードが対象なので、ビルド済みの `*.min.js` は対象外です）。

## 素材とライセンス

- 選手モデルは MakeHuman / MPFB2 の CC0 素材（基本メッシュ、ターゲット、リグ、肌）から生成したものです。著作権表示（CC0 公開時点）: Data Collection AB、Joel Palmius、Jonas Hauquier（MakeHuman Team）。
- 音楽と効果音はすべてこのゲームのために合成したものです。フォントはシステムフォント、リングコールはブラウザの音声合成です。
- [three.js](https://threejs.org/)（MIT License, Copyright © 2010-2025 three.js authors）をビルドに含みます。
- [Bootstrap](https://getbootstrap.com/) と [Bootstrap Icons](https://icons.getbootstrap.com/)（MIT License）を jsDelivr から読み込みます。
