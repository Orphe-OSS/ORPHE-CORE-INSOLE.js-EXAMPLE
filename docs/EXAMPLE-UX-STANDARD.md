# Example UX standard

初めて来た人が、次の操作を一つ選べるページにします。参照実装は `LIGHT/`、`PRONATION/`、`GAME-PINGPONG/`。
採用手順・衝突の対処は [BRUSHUP-PLAYBOOK.md](BRUSHUP-PLAYBOOK.md) にあります。
表示の整備で、接続・入力・描画・判定を変更しません。

## 最初の画面

- [ ] 日本語と英語で、何ができるかを短く説明しています。日本語はです・ます調、「歩容」を使います。
- [ ] 実装・README・catalog に根拠のあるデバイス、台数、装着・持ち方だけを書いています。
- [ ] 次の操作（ガイドを読む／接続／既存デモ）が一つ明確です。主要な操作だけが cyan→lime です。
- [ ] 実機なしでできること、自動開始、音が出る条件が分かります。代替入力は新設しません。
- [ ] 「はじめる / Get started」→ SDK `start/`、「あそぶ / Play」→ examples `play/`、「つくる / Build」→ SDK `develop/` を使います。
- [ ] ゲームは1440×900と1366×768でプレイ領域が見えます。長い設定・説明はその下です。
- [ ] 390×844で操作を組み直しています。固定幅の図は、その部分だけスクロールできます。

## 接続・環境

- [ ] HTTPS / localhost と対応ブラウザ（Chrome / Edge desktop・Android、Bluefy iOS）を案内します。
- [ ] Web Bluetoothがない環境でも説明が読めます。接続だけのwrapperには `data-shell-needs-bluetooth` を使えます。
- [ ] デモ・音・設定まで接続用wrapperに入れて隠していません。
- [ ] 選択中・選択済み・接続UI確認・受信値を区別しています。スイッチONだけで成功と言いません。
- [ ] 取り消し、切断、左右の取り違え、音が出ない場合の次の操作が分かります。

シェルはToolkitの `switch_bleN` のchecked/disabledと `uiN` のinline visibilityを読みます。
checked・非disabled・visibility=visibleがそろった場合だけ「接続UIで確認」と表示します。受信の保証ではありません。
LIGHTの旧UIは完了を待たず操作を有効にするため「接続完了は未確認」です。
SDK/Bluetooth関数の差し替え、センサー値・デバイス名の読み取りはしません。

## 遊ぶ・測る

- [ ] `stack` / `overlay` / `dock` を画面の寸法の決め方から選びました。固定バーの下にHUDを隠していません。
- [ ] シェルの表示・非表示でcanvasのバッファ・CSS寸法・入力座標が変わりません。
- [ ] canvasの色、物理、しきい値、FPS、音声、自動開始、resize処理は元のままです。
- [ ] overlay/dockのcanvas操作・フォーカス・ポインターidleは案内の収納だけです。ゲーム中との判定や結果の送信には使いません。
- [ ] `data-play-selector` は既存の開始／終了UIの属性・classを根拠にしています。スコア更新を監視しません。
- [ ] `OrpheShell.play(true)` を使う場合は、終了・中断・切断でfalseに戻せることを確認します。
- [ ] 案内収納中も「?」からガイドを開けます。ガイドはゲームを一時停止しません。
- [ ] fullscreenではシェルを表示しません。HUBでは既存メニューを残し、シェルはガイドだけ提供します。
- [ ] 数値の単位、初期値、未受信の意味が分かります。表を閉じてもID付き更新対象は残っています。

## 結果・次のページ

- [ ] 既存結果画面を保持しています。シェルの結果画面を重ねていません。
- [ ] `OrpheSite.result()` は終了確定後、リセット前の一度だけ通る箇所にあります。
- [ ] draw/RAFの通常描画に送信処理を置きません。再戦・quit・切断をfinishと混同しません。
- [ ] メトリクスは有限の数値のみ。名前・デバイス識別子・自由入力を送りません。
- [ ] 次へは `play/playlist.json` のcourse/stopsと0始まりのiを利用します。未提供時はcatalog順です。
- [ ] 最終項目ではPlayへ戻ります。catalogにない任意URLには遷移しません。

結果画面が元にないページだけ `OrpheShell.result({title, metrics, outcome, mode, onRetry})` を使えます。
これもkitへ一回送信するため、同じ終了点でkitを重ねて呼びません。onRetry省略はページ再読込（再接続が必要）です。
GAME-PINGPONGは勝利点到達時の `gamestage = 2` の直後に、kitだけへの1行があります。

## 見た目・アクセシビリティ

- [ ] シェルはLPの色・フォントスタックを使います。新しいフォント・画像・CDNは足しません。
- [ ] 本文全体のテーマは `body.shell-theme` で明示的に選びます。独自テーマは保持できます。
- [ ] canvas/Chart/ゲージの描画色はCSSで変えません。明るい図は `shell-light-surface` で囲みます。
- [ ] テキストのコントラスト4.5:1、操作44px、見えるfocus、キーボードからの操作を確認します。
- [ ] native dialogのTab、Shift+Tab、Escape、閉じた後のfocus復帰を確認します。
- [ ] スクロール枠はtabindex=0、説明付き。ページ全体の横スクロールに逃がしません。
- [ ] `prefers-reduced-motion` はシェルに適用します。ゲーム側の未対応は別途報告します。
- [ ] `lang`切替はシェルだけに適用します。本文・htmlのlang・既存の翻訳機構を変更しません。

## 計測・出典・完了

- [ ] analytics・結果履歴・feedbackはsite-kit契約だけです。未導入でもゲームは動きます。
- [ ] SDK v0.6.0 の toolkit 内蔵または standalone を使い、`apply-site-kit.mjs --check` を通します。旧ローカル kit は読み込みません。
- [ ] ソース、README、Playへの導線があります。既知の課題は次の操作を示す短い説明にします。
- [ ] FW、日付、人、装着方向を推測しません。READMEの「作成情報」は変更しません。
- [ ] `guide.json.sources` と報告に根拠を記載し、不明事項は `TODO(owner)` に残します。

各ページで変更前／後のdesktop・mobile、JA/EN、guide開閉、全体縮小画像を保存し、実際に開いて確認します。
ログも読み、新規の例外・404は解消します。未対応ブラウザ相当、360px、200%拡大、採用したfullscreen/HUB/auto-hideも確認します。
`check-syntax`、`check-links`、所有範囲のscript/DOMガード、リプレイ比較が必須です。未提供・未実行は合格にしません。
mockは実機確認ではありません。実機・FW確認はownerの記録を待ちます。

## 参照実装に残る制約

- LIGHT: begin完了前のUI有効化、READMEにある明るさ調整の課題。
- PRONATION: 初期NORMAL、履歴の重複、初回/resizeで異なる比率、p5との `millis` 名衝突。
- GAME-PINGPONG: canvas内の固定文字、resizeなし。mobileのcanvas内文字の切れは描画側の課題です。
- Toolkit: 設定・電池・LEDのクリック付きspanは、CSSだけではキーボード対応にできません。主スイッチには外側のlabelを付けます。
