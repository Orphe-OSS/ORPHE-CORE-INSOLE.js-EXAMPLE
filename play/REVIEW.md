# Play / Gallery visitor review

この記録は 2026-12-12 に render bridge のヘッドレス Chrome で行った**仮想訪問者のウォークスルー**です。実際の子ども、購入者、30 人の授業を観察した記録ではありません。センサーは接続していません。最初のゲーム画面へはスクロールなし・2 タップで到達できます。人が操作して 20 秒以内に始められるか、Bluetooth 選択・接続にかかる時間は未確認です。

手順：既存 `play/README.md` と `playlist.json` を読む → Play とギャラリーの画面を操作 → 実装を読む → 24 ゲームの README / 初期画面 / 関連入力コードを照合 → 修正 → 再走査。配色・書体は指定の LP `css/landing.css` のトークンをそのまま使用しました。コミット・push・PR・依存追加・担当外ファイルの編集はしていません。

## Aoi — Android 390×844、両足に CORE

| 手順 | 期待 | 変更前に起きたこと・迷い | スクリーンショット |
|---|---|---|---|
| Play に着地、まだスクロールしない | 何を押せば遊べるか分かる | 大見出し・説明・画像で画面が埋まり、CORE 選択が画面外に続きました | [before-aoi-top](../.shots/before-aoi-top.png) |
| 「持っているものから選ぶ」を押す | 両足のセンサーを選べる | 選択へ移動できましたが「24 つの遊び」。短い順番か全一覧か不明でした | [before-aoi-selected](../.shots/before-aoi-selected.png) |
| CORE 2 個を押す → 最初のカードまで下へスクロール | すぐ最初のゲームに入る | コース説明・スタンプ・説明・リセットを越えてカードへ。装着は分かっても最初に触るスイッチは不明でした | [before-aoi-card](../.shots/before-aoi-card.png) |
| うどんの「遊ぶ」を押す | 遊び始める | ゲームは未接続画面。「はじめる」が無効で、上の 01 / 02 をつなぐ必要がありました | [before-aoi-game](../.shots/before-aoi-game.png) |
| 次のゲームを探す | 一続きで次へ | この checkout の共通 home-button は一覧へ戻るだけで、コースの「つぎへ」は未実装でした。Play に戻って長い一覧から選び直す必要がありました | `assets/js/home-button.js` 読み取り |

変更後：持ち物 → その場の開始カードを先頭に配置しました。CORE 2 個は「左右に 1 個ずつ」と説明し、うどん → 草原 → ハードルの 3 本 / 11 分の試遊枠を標準にしました。最初の画面に接続スイッチと開始ボタンの順を表示します。ゲームは dialog 内で開き、上の「つぎのゲームへ」から草原へ進めます。

再走査：着地 → CORE 2 個をタップ（スクロールなし）→「このゲームを開く」→ うどんの初期画面 →「つぎのゲームへ」→ 草原 →「コースへ」。センサーなしなので接続と実際の足踏みは確認していません。ゲーム内の日本語・ボタンサイズの問題はカードでは直せません。

- [変更後の最初の画面](../.shots/after-aoi-top.png)
- [ゲーム内の戻る・つぎへ](../.shots/after-aoi-game.png)
- [つぎへで草原へ](../.shots/after-aoi-next.png)

## Ken — CORE 1 個、ノート PC

| 手順 | 期待 | 変更前に起きたこと・迷い | スクリーンショット |
|---|---|---|---|
| LP の Play ドアから着地 | 自分の 1 個でできることを知る | 大きな紹介画像が先にあり、デバイス選択・実際のカードは下でした | [before-ken-top](../.shots/before-ken-top.png) |
| CORE 1 個の一覧を下へスクロール | 持ち方と最初の操作が分かる | 「CORE ×1」「手に持つ」はあるものの、接続と START の順はありません。10 本の「コース」は長すぎました | [before-ken-card](../.shots/before-ken-card.png) |
| 号砲の「遊ぶ」を押す | 接続と反応ゲームを始める | 本体は「SUPER VIRTUAL START」という別の大きなタイトル。右上の 01 と START を自分で探す必要がありました | [before-ken-game](../.shots/before-ken-game.png) |
| 戻ってピンポンを探す・下へスクロール | CORE 1 個で遊べるモードを知る | 一覧は 1 人と表示していても、ゲームの初期選択は 2 人対戦。「ひとりで練習」を選ぶ案内がありませんでした | [audit pingpong](../.shots/audit-game-super-pingpong.jpg) |

変更後：選択肢を「CORE 1 個 / センサーが 1 つ」とし、号砲のカードに「片手に持つ、右上の 01 で接続 → START」を表示しました。1 個の標準コースは手持ち 2 本 → 靴につけるうどんの 3 本 / 10 分。ピンポンは「1 個ならひとりで練習」を明記しました。単独ページの初期タイトルが違う草原にも対応名を添えています。

再走査：1 個の先頭カード → キーボードでリンクにフォーカスして Enter → 号砲 →「つぎへ」でリレー → 戻る → English → スマホ幅 → 再訪の言語保持。実機の持ち方の適否・BLE の成功は未確認です。

- [変更後の PC 先頭](../.shots/after-ken-top.png)
- [変更後の号砲](../.shots/after-ken-game.png)
- [英語のスマホ画面](../.shots/after-play-en-mobile.png)

## Teacher — 30 人、CORE 10 個、授業準備

| 手順 | 期待 | 変更前に起きたこと・迷い | スクリーンショット |
|---|---|---|---|
| CORE 2 個のコースを選び、カードを下へスクロール | 教室でできる 3 本を絞る | 24 本、装着・人数・動きが混在。合計時間も、1 台の画面と何人で使うかも読み取れませんでした | [before-play-full](../.shots/before-play-full.jpg) |
| ページ末尾までスクロール | 展示の入口を見つける | 準備と troubleshooting を越えた最後に展示リンクがありました | [before-teacher-bottom](../.shots/before-teacher-bottom.png) |
| 展示モードを開く | 3 本を順に実施する | 同じ 24 本の大きなタイル。動く場所・人数の情報は展示 CSS で隠れていました | [before-teacher-kiosk](../.shots/before-teacher-kiosk.png) |
| 最初のゲームを選ぶ | 接続と切り替えの手順を把握 | HUB は 6 ゲーム対応で、全 24 本の接続を共有できるわけではありません。初回のオフスクリーン click は bridge 上で発火せず、この試行だけでは HUB の故障とは判断できません | [before-teacher-hub](../.shots/before-teacher-hub.png) |

変更後：「授業・展示の準備」を先頭に置き、3 人×10 組、各組に 1 CORE と 1 画面という**運営案**を明記しました。号砲 3 分 → リレー 4 分 → 座ってピンポン練習 4 分。準備と交代は別、必要面積・授業での実施は未確認と表示します。展示モードの直接リンク、最少台数、装着、動き、最初の操作を維持しました。対応ゲームだけに接続共有のチェックを表示します。ハブ内メニューも選択コースに絞り、直接 3 本目を選んでも上部の進行が 3 / 3 になることを確認しました。

再走査：先頭の授業リンク → 運営案 → 展示モード → HUB の 01 接続案内 →「ゲームを開く」→ 号砲 →「つぎへ」→ リレー →「つぎへ」→ ピンポン → 最後はコースへ戻る。同じ HUB iframe を保持することを確認しましたが、BLE が継続することの実機証明ではありません。

- [運営案](../.shots/after-teacher-plan.png)
- [3 本の展示画面](../.shots/after-teacher-kiosk.png)
- [最初の接続案内・コースの 3 本だけのメニュー](../.shots/after-teacher-hub.png)
- [3 本目](../.shots/after-teacher-third.png)

## Playlist の全件照合

24 ゲームの初期画面を bridge で開き、全文・ボタン一覧・スクリーンショットを保存しました。`audit-udon.json` / `audit-game-hurdle.json` / `audit-game-super-hurdle.json` の 3 バッチです。既存の旧ゲーム内にキー操作の断片があるものもありますが、開始から終了までの導線を確認できないものは新たな「デバイスなし対応」として宣伝していません。24 枚の全景は [contact 0](../.shots/audit-contact-0.jpg) / [contact 1](../.shots/audit-contact-1.jpg) / [contact 2](../.shots/audit-contact-2.jpg) で目視しました。

下表の時間は entries の試遊枠。短いコースでは反復して試す時間を足しています。すべて実測時間・実測面積ではありません。HUB は `HUB/index.html` の GAMES 6 件との一致をスクリプトで確認しています。台数・人数は資料または入力経路の確認であり、今回の実機検証ではありません。

| ID | デバイス 最少〜最大 | 装着 / 動き | 人数 | 試遊枠 分 | HUB | 主な根拠 |
|---|---|---|---|---|---|---|
| `udon` | CORE: 1〜2 / INSOLE: 1〜2 | 靴 / 足踏み | 1 | 3 | 対応 | [UDON/README.md](../UDON/README.md) / [UDON/index.html](../UDON/index.html) |
| `move-your-feet` | CORE: 2〜2 | 靴 / 足踏み | 1 | 2 | 非対応 | [MOVEYOURFEET/README.md](../MOVEYOURFEET/README.md) / [MOVEYOURFEET/index.html](../MOVEYOURFEET/index.html) |
| `game-hurdle` | CORE: 2〜2 | 靴 / 足踏み | 1 | 3 | 非対応 | [GAME-HURDLE/README.md](../GAME-HURDLE/README.md) / [GAME-HURDLE/index.html](../GAME-HURDLE/index.html) |
| `game-super-hurdle` | CORE: 2〜2 / INSOLE: 2〜2 | 靴 / 足踏み | 1–2 | 3 | 対応 | [GAME-SUPER-HURDLE/README.md](../GAME-SUPER-HURDLE/README.md) / [GAME-SUPER-HURDLE/index.html](../GAME-SUPER-HURDLE/index.html) |
| `game-pingpong` | CORE: 2〜2 | 未確認 / 未確認 | 2 | 3 | 非対応 | [GAME-PINGPONG/README.md](../GAME-PINGPONG/README.md) / [GAME-PINGPONG/index.html](../GAME-PINGPONG/index.html) |
| `drum-test` | CORE: 2〜2 | 足 / 手 / 腕・足を振る | unknown | 3 | 非対応 | [drum_test/README.md](../drum_test/README.md) / [drum_test/index.html](../drum_test/index.html) |
| `game-super-start` | CORE: 1〜1 | 手 / 座って手を動かす | 1 | 2 | 対応 | [GAME-SUPER-START/README.md](../GAME-SUPER-START/README.md) / [GAME-SUPER-START/index.html](../GAME-SUPER-START/index.html) |
| `game-super-relay` | CORE: 1〜1 | 手 / 座って腕を振る | 1–4 | 3 | 対応 | [GAME-SUPER-RELAY/README.md](../GAME-SUPER-RELAY/README.md) / [GAME-SUPER-RELAY/index.html](../GAME-SUPER-RELAY/index.html) |
| `game-super-adventure` | CORE: 1〜2 / INSOLE: 1〜2 | 靴 / 足踏み | 1 | 5 | 対応 | [GAME-SUPER-ADVENTURE/README.md](../GAME-SUPER-ADVENTURE/README.md) / [GAME-SUPER-ADVENTURE/main.js#accelNow](../GAME-SUPER-ADVENTURE/main.js) |
| `game-super-pingpong` | CORE: 1〜2 | 足の甲 / 太もも / 座位 | 1–2 | 4 | 対応 | [GAME-SUPER-PINGPONG/README.md](../GAME-SUPER-PINGPONG/README.md) / [GAME-SUPER-PINGPONG/index.html](../GAME-SUPER-PINGPONG/index.html) |
| `game-ddr` | CORE: 最少未確認〜2 | 靴 / 足踏み | 1 | 4 | 非対応 | [GAME-DDR/README.md](../GAME-DDR/README.md) / [GAME-DDR/index.html](../GAME-DDR/index.html) |
| `orphe-piano` | CORE: 最少未確認〜2 | 靴 / 足踏み | unknown | 3 | 非対応 | [ORPHE-PIANO/README.md](../ORPHE-PIANO/README.md) / [ORPHE-PIANO/index.html](../ORPHE-PIANO/index.html) |
| `game-boxing` | CORE: 最少未確認〜2 | 手 / 腕・足を振る | 1 | 4 | 非対応 | [GAME-BOXING/README.md](../GAME-BOXING/README.md) / [GAME-BOXING/index.html](../GAME-BOXING/index.html) |
| `game-super-boxing` | CORE: 2〜2 | 手 / 腕・足を振る | 1 | 5 | 非対応 | [GAME-SUPER-BOXING/README.md](../GAME-SUPER-BOXING/README.md) / [GAME-SUPER-BOXING/index.html](../GAME-SUPER-BOXING/index.html) |
| `game-super-jump` | CORE: 1〜2 / INSOLE: 1〜2 | 靴 / その場でジャンプ | 1 | 5 | 非対応 | [GAME-SUPER-JUMP/README.md](../GAME-SUPER-JUMP/README.md) / [GAME-SUPER-JUMP/main.js#jumpSample](../GAME-SUPER-JUMP/main.js) |
| `game-sprint-100m-vs` | CORE: 2〜2 | 靴 / 足踏み | 2 | 4 | 非対応 | [GAME-SPRINT-100M-VS/README.md](../GAME-SPRINT-100M-VS/README.md) / [GAME-SPRINT-100M-VS/index.html](../GAME-SPRINT-100M-VS/index.html) |
| `game-hurdle-400m-vs` | CORE: 2〜2 | 未確認 / 未確認 | 2 | 4 | 非対応 | [GAME-HURDLE-400M-VS/README.md](../GAME-HURDLE-400M-VS/README.md) / [GAME-HURDLE-400M-VS/index.html](../GAME-HURDLE-400M-VS/index.html) |
| `game-hurdle-vs` | CORE: 2〜2 | 未確認 / 未確認 | 2 | 4 | 非対応 | [GAME-HURDLE-VS/README.md](../GAME-HURDLE-VS/README.md) / [GAME-HURDLE-VS/index.html](../GAME-HURDLE-VS/index.html) |
| `game-hurdle-vs-advance` | CORE: 2〜2 | 未確認 / 未確認 | 2 | 4 | 非対応 | [GAME-HURDLE-VS-advance/README.md](../GAME-HURDLE-VS-advance/README.md) / [GAME-HURDLE-VS-advance/index.html](../GAME-HURDLE-VS-advance/index.html) |
| `game-hurdle-2d-vs` | CORE: 2〜2 | 未確認 / 未確認 | 2 | 4 | 非対応 | [GAME-HURDLE-2D-VS/README.md](../GAME-HURDLE-2D-VS/README.md) / [GAME-HURDLE-2D-VS/index.html](../GAME-HURDLE-2D-VS/index.html) |
| `game-pk` | CORE: 1〜1 | 靴 / キック | 1 | 3 | 非対応 | [GAME-PK/README.md](../GAME-PK/README.md) / [GAME-PK/index.html](../GAME-PK/index.html) |
| `game-shooting` | CORE: 1〜1 | 未確認 / 未確認 | 1 | 3 | 非対応 | [GAME-SHOOTING/README.md](../GAME-SHOOTING/README.md) / [GAME-SHOOTING/index.html](../GAME-SHOOTING/index.html) |
| `game-shooting2` | CORE: 1〜1 | 靴 / 立位 | 1 | 3 | 非対応 | [GAME-SHOOTING2/README.md](../GAME-SHOOTING2/README.md) / [GAME-SHOOTING2/index.html](../GAME-SHOOTING2/index.html) |
| `game-mario` | CORE: 1〜1 | 靴 / 足踏み | 1 | 4 | 非対応 | [GAME-MARIO/README.md](../GAME-MARIO/README.md) / [GAME-MARIO/index.html](../GAME-MARIO/index.html) |

修正した事実・確度：

- リレーのキーボード開始は **Enter**。Space で走るだけでは開始手順として不十分でした（README「遊び方」、main.js の keydown）。座っても遊べる説明を反映しました。
- うどんは「デバイスなし」から**したく画面を経て、うどんづくり開始**を押します。CORE は 1〜2 個、INSOLE は 1〜2 枚です（README 35–50, 357–359）。
- ピンポンの 1 個は「ひとりで練習」限定。デフォルトの対戦とは異なるため、カードと先頭案内の両方に書きました（README 30–35、index の mode-card）。
- ドラムのキーはコード上 **a〜q の 17 音**。開始・終了画面はありません（scripts.js preload / keyPressed）。人数は明記がなく、1 人と断定していた値を未確認にしました。
- ピアノ、旧ボクシング、ステップビートの最少台数は未確認に変更。ピアノはどちらの stream でも音を出す経路、ボクシングは片側接続でも開始を許す条件、ステップビートは各 device の gait callback があります。2 枠の存在だけで「最低 2 個」とは結論できません（sketch.js handleInstrumentEvent、js/game.js startGame、main.js setupOrpheCORE）。
- 旧対戦ハードル 4 種（110m、advance、2D、400m）の靴装着と「その場で足踏み」は、README / 最初の画面から具体的な装着・必要空間を確認できず **未確認**に変更しました。
- 100m sprint の英語説明にあった jumping を削除。ハードルなしの足踏み競走という README / 初期画面に合わせました。
- INSOLE 1 枚の ADVENTURE / JUMP は各 device から入力を受けるコード経路を確認していますが、実機での通しプレイ未確認を追加しました（accelNow / jumpSample、共通 insole.js）。
- JUMP の「三段跳びの踏み切り判定に未解決課題」は現行 README に残っていません。古い断定を削除し、今回の実機未確認に置き換えました。BOXING は「防御を調整中」から「実機レビュー後の変更が実機未確認」に更新しました（現行 README 冒頭）。
- catalog が実機確認済みまたは接続・受信確認、README が未確認となっている 9 ゲームは、勝手に一方を採用せず不一致をカードに表示しました。
- 対応 FW / 動作確認済み FW は記入していません。

## デバイスなし操作の実行記録

ゲームの状態を成功に書き換えたり、センサーを接続済みに偽装したりしていません。開始ボタン・キー / ポインターを操作し、状態の読み取りと画面で判断しました。読み取り用 debug getter を使ってキーのタイミングを合わせた試験もあります。センサー入力・身体動作・音が実際に聞こえることの確認とは別です。

| ID | 操作 | 観測結果 | 画面 |
|---|---|---|---|
| `udon` | 「CORE なしでおためし」→ 開始、F / J。スマホ幅でも足ボタンをタップ | 終了・カレーうどん。キーとタップの両方で確認 | [verified-udon](../.shots/verified-udon.png) |
| `game-super-start` | Space → 号砲後 Space | 終了・反応 225 ms | [keys-start](../.shots/keys-start.png) |
| `game-super-relay` | Enter → Space を押し、交代で離す | 終了・400m / 36.88 秒 | [verified-relay](../.shots/verified-relay.png) |
| `game-super-hurdle` | START → ← / → | FINISH・24.87 秒 | [keys-hurdle](../.shots/keys-hurdle.png) |
| `game-super-jump` | Enter → ←、踏み切りで Space、次の試技 | 3 回終了・最終結果 | [finish-jump](../.shots/finish-jump.png) |
| `game-super-pingpong` | ひとりで練習 → 3 点 → 開始、W | 試合終了・CPU に 0–3 | [finish-pingpong](../.shots/finish-pingpong.png) |
| `game-ddr` | START → 矢印キー → 曲の終わりまで待つ | 終了・入力受付を確認。今回は得点 0 | [verified-ddr](../.shots/verified-ddr.png) |
| `game-shooting` | 矢印 / M → 待つ → Space | GAME OVER、Space で再開 | [finish-shooting-over](../.shots/finish-shooting-over.png) |
| `game-shooting2` | 矢印 / Space | GAME OVER・score 756 | [keys-shooting2](../.shots/keys-shooting2.png) |
| `game-pk` | START → ドラッグして離す → 結果クリック | 5 本終了。キーではなくポインター | [verified-pk](../.shots/verified-pk.png) |
| `drum-test` | a / b | AudioContext が running、音源の playing を確認。終了なし、聴感未確認 | [keys-drum](../.shots/keys-drum.png) |
| `game-super-adventure` | START → ← / Space | 55 秒の試行でハート 0・結果画面へ。クリアではなくゲームオーバー | [verified-adventure](../.shots/verified-adventure.png) |
| `game-super-boxing` | Enter で開始・相手選択、F / J / D / K / S / L | 235 秒の操作で第 3 ラウンド・339 発以上を確認。追加の終了画面待ちも timeout、終了は未確認 | [verified-boxing](../.shots/verified-boxing.png) |

13 本のうち、10 本はキー操作、1 本はポインター操作で終了まで確認しました。ドラムは音源再生、ボクシングは入力とラウンド進行のみ確認しています。`review-extra-inputs.json` の BOXING は終了待ちが timeout となる観測用シナリオです。ゲーム自体の故障と断定せず、ページ上の未確認表示を維持しています。

## Gallery

変更前はデスクトップの最初の画面がヒーローと Play picks で埋まり、検索は下でした。変更後は短い見出しと小さなゲーム画像にし、Play picks は検索の下の開閉式にしました。1440 は 4 列、1024 は 3 列、390 は画像＋説明の横並びカードです。

検索は日英両方のタイトル・説明・操作、カテゴリ、人数を対象にします。ジャンプ / jump、歩容 / gait、ふたり / 2人を補っています。英単語は境界を見て検索し、LED が controlled の末尾に一致する誤検出を避けました。検索やフィルターは URL に残し、確定した変更を history に追加します。戻る / 進むで検索条件・選択状態を復元します。言語は URL と保存値で Play と共有します。

- 修正前：ジャンプ 1 件、gait 12 件、歩容 5 件、LED 9 件、ふたり 0 件。
- 修正後：ジャンプ 9 件、gait / 歩容 各 13 件、LED 1 件、ふたり 9 件。タイトル、空状態、戻る / 進む、英語切替、画像の読み込みは `.shots/final-gallery.json` を参照してください。
- 検索イベントの payload は件数 bucket のみ。入力語は一切入れません。実行ログの `window.__events` で確認しました。
- [前の PC 先頭](../.shots/before-gallery-top.png) → [後の PC 先頭](../.shots/after-gallery-1440.png)
- [1024 / English](../.shots/after-gallery-1024-en.png)、[390 先頭](../.shots/after-gallery-mobile.png)、[390 カード](../.shots/after-gallery-mobile-cards.png)、[空状態](../.shots/after-gallery-empty.png)

README にセンサーなしデモを明記する `showcase` / `exhibition` / `balance-sway` / `motion-basics` / `music-shoe` も「デバイスなし」フィルターに含め、ゲームの入力確認とは別の表示にしました（各ディレクトリの README が根拠）。接続ハブも `HUB/index.html` の 1 台対応ゲームに合わせて CORE 1〜2 個と表示します。

## 検証と限界

必須コマンドはすべて成功：`node play/check-playlist.mjs`、`node scripts/check-links.mjs`、`node scripts/check-syntax.mjs`。追加の `git diff --check` も成功（構文は 215 scripts、到達性は 24 games / 12 routes / 6 HUB games）。ブラウザ再走査は `python3 play/review-browser.py play/review-scenarios.json`。キー試験の代表 3 件は `play/review-keyboard.json`、追加試験は `play/review-extra-inputs.json` で再実行できます。その他の入力試験シナリオと全ログは `.shots/key-jobs.json` / `.shots/finish-jobs.json` に保存しています。

UI では ja / en、1440×900 / 1024×900 / 390×844、キー操作、dialog の戻る・つぎへ・フォーカス、HUB iframe の継続、Kit 不在と例外を投げる stub、Web Bluetooth がない場合の説明を確認しました。画像は width / height と aspect-ratio を確保し、カード画像は lazy。フォーカス枠、44px 以上の操作ボタン、reduced-motion の既存配慮を維持しています。使用する本文色 5 色と bg-2 のコントラスト比は計算上 8.71〜17.80:1 です（埋め込みゲーム自身は対象外）。実機の Android / Bluefy / Safari / Firefox、拡大文字、全ゲーム自身のアクセシビリティ、GoatCounter 本番送信は未確認です。

ゲームの初期画面のログでは既存の favicon.ico 404 があり、2D ハードルに p5 の camera 名警告がありました。ゲームファイルは担当外なので修正していません。変更した入口ページのログとは分けて記録しています。途中の試験で click が画面外に届かない、45 秒を超えた eval が timeout、読取り変数名が違うといったハーネス上の失敗があり、結果の成功を推定せず再実行または未確認表示にしています。

## TODO(owner)

- 実機を使う確認で、使用 FW・台数・端末・確認者・日付を指定してください。HUB 継続と 1 枚 INSOLE を優先して確認してください。
- 教室で使える画面数、椅子・床の配置、準備と交代に取る時間を決めてください。11 分は 1 グループの試遊枠の提案です。
- catalog / README の実機記録の不一致、楽器や旧ゲームの最少台数・人数・装着場所を整理してください。
- Site Kit の loader / data-page と resultKeys を統合し、本番でイベント送信・履歴・feedback を確認してください。現時点では guard 付きの呼び出しと stub 検証です。

## 担当外で見つけたこと

- `assets/js/site-kit.js` が未配置。`home-button.js` は単独ページからのコース「つぎへ」を未実装。この変更は Play 内の dialog で進める方式です。
- 単独の `HUB/index.html` のメニューは UDON / ADVENTURE を 2 台とだけ表示し、1 台対応とずれます。Play から埋め込む場合だけ、所有する `play.js` でコースのゲーム・台数に合わせ、上部の進行も同期します。HUB 本体は変更していません。
- `GAME-HURDLE-2D-VS` の実画面に既存ゲーム名を連想させる文言、複数のゲームに旧 SDK 名 / URL が残ります。今回のページに新しいブランドやキャラクターは足していません。
- 旧ゲームの初期画面に favicon 404、2D ハードルに p5 camera 警告。古い接続待ち画面や小さい文字、英語のみの説明、第三者フォント・既存 CDN 依存が残ります。
- `GAME-BOXING` / `GAME-DDR` / `ORPHE-PIANO` の最少台数、旧 VS の装着、catalog と README の検証範囲は正本側の変更が必要です。
- 現行 JUMP README は旧 playlist の未解決課題記載と異なります。BOXING は直近の実機レビュー後の変更が未検証です。ゲーム担当の最新の試験記録で判断してください。

## 変更ファイル

- `play/index.html`：持ち物を主役にした先頭画面、授業案、ゲーム表示 dialog と接続説明。
- `play/play.js`：短いコース選択、開始時の手順、通常画面にも「つぎへ」、HUB メニュー同期、フォーカス復帰、固定値のイベント。
- `play/play.css`：スマホの先頭に開始ボタンを収める配置、コースボタン・授業案・dialog・展示の情報表示。
- `play/playlist.json`：8 個の短いコースと 4 個の全一覧、24 ゲームの事実・出典・未確認事項・操作検証状態。
- `play/shared.js`：未確認の台数・入力検証の表示、例外を吸収する Site Kit 呼び出し。
- `play/check-playlist.mjs`：全 24 ゲームの到達性、短いコースの時間、最少台数、HUB 順序と対応範囲、根拠ファイルを検証。
- `index.html`：短いギャラリー見出し、検索へ進む skip link、開閉式 Play picks。
- `gallery.js`：日英横断検索、語の境界・人数検索、Back / Forward、固定値イベント、正しい検証表示。
- `assets/css/gallery.css`：コンパクトな先頭画面、4 / 3 列とスマホの横並びカード、画像枠・フォーカス・タップ領域。
- `play/README.md`：現行構造と運用・未確認事項。FW 欄はそのまま。
- `play/REVIEW.md`：本記録。
- `play/review-browser.py`：標準ライブラリだけの bridge 実行器。
- `play/review-scenarios.json`：ページ・検索・履歴・授業・対応外ブラウザ・キーのフォーカスの再走査。
- `play/review-keyboard.json`：うどん・リレー・ステップビートの再現シナリオ。
- `play/review-extra-inputs.json`：PK・草原・ボクシングの入力と終了の観測、うどんのタップ操作。
