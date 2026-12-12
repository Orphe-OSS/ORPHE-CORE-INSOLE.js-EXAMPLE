# FSR Visualise

Potential pressure/FSR visualization example.

## 作成情報

| 項目 | 内容 |
|---|---|
| 作成者 | Yuya Kikukawa（kiku） |
| 対応 FW | 未記入 |
| 前提にしている仕様 | 未記入 |

### 動作確認済み FW

| FW | デバイス | 確認者 | 確認日 |
|---|---|---|---|
| （未確認） | | | |

## Run

リポジトリルートでローカルサーバを起動し、Chrome で開きます。

```bash
python3 -m http.server 8080
# → http://localhost:8080/p5.ORPHE.FSR_visualise_0327_submit/
```

## 使い方 / How to use

専用の4ch FSR入力を想定した試作デモです。元の説明では ORPHE CORE 3.0 ボードとFSRを使います。通常の ORPHE CORE / ORPHE INSOLE との適合は未確認です。

1. ページが開く名前付き別窓を使います。元のタブが空白になるのは既存処理です。
2. 01・02のスイッチで専用機材を接続します。01は左の図、02は右の図です。
3. 圧力入力を変え、円の大きさと音量を見比べます。受信値の折りたたみ欄には4chと合計を表示します。

Use the named popup window; the original tab is hidden by the existing implementation. Connect the dedicated hardware through slots 01 and 02, which feed the left and right diagrams. Vary the FSR inputs and compare circles, sound levels and the expandable received values. Standard CORE/INSOLE compatibility is unverified.

図は800×640の固定サイズです。全体を見るには大きな画面を使います。小さな画面では枠内を横にスクロールします。表示値の物理単位は未確認です。

The diagram remains 800 × 640. Use a large screen or scroll within the frame. Physical units are unverified.

根拠: `sketch.js` の `window.onload`（別窓）、`quat` 購読（w/x/y/zの4chへの対応）、`setup`（固定図）、`draw`（円と音量）。スクリプト、音声開始、別窓処理は変更していません。
