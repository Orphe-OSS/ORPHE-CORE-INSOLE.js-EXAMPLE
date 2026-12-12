# LIGHT
![teaser](./teaser.gif)
## 作成情報

| 項目 | 内容 |
|---|---|
| 作成者 | Tetsuaki Baba |
| 対応 FW | 未記入 |
| 前提にしている仕様 | 未記入 |

### 動作確認済み FW

| FW | デバイス | 確認者 | 確認日 |
|---|---|---|---|
| （未確認） | | | |

## 使い方 / How to

1. 01 の「接続」を入れ、選択画面で ORPHE CORE を選びます。2台目は02から接続します。
2. 01〜05 で光のパターンを選び、OFF で消灯します。
3. 終了時は接続スイッチを切ります。

Connect a CORE with switch 01 (02 for an optional second device), choose a light pattern, and use OFF to turn the light off. Turn the connection switch off when finished.

Toolkitの接続スイッチを使います。通知の開始後に操作欄が有効になり、切断時に無効になります。取り消した場合はスイッチをもう一度入れてやり直します。明るさ調整は、下記 Issues に記載された既知の課題です。

Use the Toolkit connection switch. Controls become enabled after notifications start and are disabled on disconnection. If you cancel, turn the switch on again. Brightness control has the known issue recorded below.

上部の「あそびかた / How to」から、必要なもの・操作・対処方法を確認できます。ガイドの事実の出典は `guide.json` の `sources` に記載しています。

## Overview
ORPHE.js LIGHT enables a user to control light emmitance on your ORPHE Core Module. 

## DEMO
if you have a ORPHE CORE, why not try [DEMO](https://orphe-oss.github.io/ORPHE-CORE.js/examples/LIGHT/) now ? 

## Issues
LED Brightness control does not work.

## Compatibility
  * Browser
    * Chrome browser
  * OS
    * macOS, windows, linux, android
  * ORPHE CORE
    * 2.0

## License & Requirements
|  | lisence | link | option | 
| - | - | - | - |
| orphe.js | MIT License  | -- |  -- |
| Bootstrap | MIT License | https://getbootstrap.com/ | v5.1.3 |
| BlueJelly | MIT License | https://github.com/electricbaka/bluejelly |  orphe.js is a customized file based on bluejelly.js | 
| Quaternion.js | MIT License | https://github.com/infusion/Quaternion.js |  v1.4.0 27/03/2022, Copyright (c) 2022, Robert Eisele (robert@xarg.org) |