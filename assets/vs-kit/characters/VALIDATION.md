# Character kit validation / キャラクターの検証記録

2026-12-12、この作業ツリーで実施したソフトウェア上の確認です。実機・FWの検証記録ではありません。
Software checks performed in this worktree on 2026-12-12. No hardware or firmware validation is claimed.

## 実装範囲 / Delivered files

| File | 内容 / Responsibility |
|---|---|
| `athlete.js` | 3体格、8肌色、9髪型、5衣装、顔・名札・小物。Procedural hero and appearance options. |
| `official.js` | 審判・スターター・コーチ、旗・開始合図・ホイッスル・数字表示。Official variants and gestures. |
| `crowd-person.js` | 軽量観客、4姿勢、人数分の行列を書き込む `createCrowdBatch`。Instanced spectator batch. |
| `rival-hologram.js` | 選手と同じ骨格・動作を使う発光ライバル。Shared-rig ghost, wireframe or solid. |
| `robot.js` | ミットを持つオリジナルの練習用ドローン。Training drone and pose demonstration. |
| `mascot.js` | 靴と動きの輪を組み合わせたオリジナルの応援役。Abstract shoe-and-motion mascot. |
| `skeleton.js` | 17関節の名前・親子関係・初期位置。Shared rig description. |
| `motion.js` | 選手37動作、追加のスタッフ・応援動作、接地軌道。Pure numerical animation sampling. |
| `_controller.js` | クロスフェード、歩数/分と速度、関節上書き、手足IK、視線。Animation and sensor-facing controls. |
| `_shared.js` | 形状結合、シード付き乱数、512²文字/顔テクスチャ、統計、破棄。Private generation helpers. |
| `index.js` | 6 descriptors、共通骨格、12プリセット。Public character exports. |
| `README.md` | 日英の利用例、センサー連携の境界、出典。Bilingual usage and source references. |
| `tests/motion.test.mjs` | 骨格・動作・周期・接地・シード・descriptorの検証。Seven pure tests. |
| `tests/geometry.test.mjs` | 実際のthree.js形状・IK・接地・予算・破棄の検証。Eight tests with the caller-supplied r160 module. |
| `VALIDATION.md` | この記録。This evidence and limitations. |

## 自動検証 / Automated checks

実行コマンド / Commands:

```sh
THREE_MODULE="$PWD/.preview/characters-three.mjs" node --test assets/vs-kit/characters/tests/*.test.mjs
node scripts/check-syntax.mjs
node scripts/check-links.mjs
```

- Node tests: **15 passed, 0 failed, 0 skipped**. The scratch module is the same three.js r160 JavaScript URL used by the existing games, not an added npm dependency.
- Syntax: **OK (321 scripts)**. Links: **OK**. These scripts inspect the shared worktree, including files maintained by the other sessions.
- All 135 uniform × build × hairstyle combinations were created with accessories enabled and checked against the triangle/draw budgets.
- Every listed motion was sampled with real bones; matrices remained finite. Pure motion tests cover 101 phases and boundary inputs.
- Foot contact cancels root travel at constant cadence/speed. Tests include height scales 0.8, 1.0 and 1.2, translated roots and yaw rotation. Forward and lateral contact strokes are checked separately.
- Reachable hand/foot targets, clamping of unreachable targets, sensor override persistence, zero cadence, one-shot completion and the start of cross-fades were checked.
- Each generated geometry, material, texture and skeleton bone texture emitted its disposal event exactly once; calling `dispose()` twice remained safe and the root was emptied.
- 500 spectators share 12 instanced draws. The pose writer changes the selected instance slot.

## 形状予算 / Geometry budget

既定のオプションで作成した値です。通常の描画パスを数え、影の追加パスは含めません。
Default options; main rendering pass, excluding extra shadow passes.

| Asset | Triangles | Draw calls | Warm create sample |
|---|---:|---:|---:|
| athlete | 2,676 | 1 | 3.2 ms |
| official | 2,946 | 1 | 3.5 ms |
| crowd-person | 164 | 12 | 0.6 ms |
| rival-hologram | 2,616 | 1 | 2.5 ms |
| robot | 2,028 | 2 | 2.4 ms |
| mascot | 1,436 | 2 | 1.3 ms |

全小物を有効にした135通りの選手で、最大4,116 triangles、最大2 draw callsでした。観客の12 draw callsはバッチ全体で共有します。500人なら82,000 triangles / 12 draw callsです。
The 135 fully accessorized athlete variants reached at most 4,116 triangles and 2 draws. A 500-person batch uses 82,000 triangles and 12 draws total.

生成時間はレンダーブリッジのChrome内で、モジュール読込後に1回ずつ測定した値です。すべての端末での速度や60 fpsを保証するベンチマークではありません。毎フレームの更新は作成済みの配列・ベクトル・行列を使い回します。
Create times are single warm samples in bridge Chrome, not device-wide performance guarantees. Steady-state motion and pose writing reuse buffers, vectors and matrices.

## 描画確認 / Render review

専用の `.preview/characters.html` をレンダーブリッジで開き、保存画像を画像ビューアで確認しました。three.js r160、Canvasは最大1280×720、ポスト処理なし。スクラッチページ・リクエストJSON・画像はgit管理対象外です。
The private preview was rendered through the bridge and its saved screenshots opened for visual inspection. It uses r160, a canvas no larger than 1280×720 and no post-processing. Scratch requests, previews and screenshots are ignored artifacts.

| Coverage | Evidence in this worktree |
|---|---|
| 選手37動作、各6段階、正面と側面 / 37 motions, six phases, front and side | `.preview/characters-motion-{first,0,1,2}-result.json`; `.shots/characters-motion-*.png` |
| 修正したパンチ・キック・横移動 / Revised strikes and sidesteps | `.preview/characters-motion-final-result.json` |
| 衣装5 × 体格3 × 髪型9、8肌色と複数シード / 135 appearance combinations | `.preview/characters-looks-result.json`; `.shots/characters-look-*.png` |
| スタッフ・観客・ロボット・マスコットの19追加動作、各5段階、正面と側面 / 19 supporting motions, five phases | `.preview/characters-support-result.json` |
| 複数角度、表情、全小物、公式スタッフ3種、起き上がり / Angles, expressions, accessories, official roles, recovery | `.preview/characters-review-result.json` |
| 全6種類、390×844、横はみ出しなし / All six at mobile width | `.preview/characters-mobile-result.json`; `.shots/characters-mobile-*.png` |
| 胴体の曲げ、ヘッドバンド、12プリセット / Final torso, headband and cast | `.preview/characters-last-result.json`; `.shots/characters-presets.png` |
| Web Bluetoothを明示的に無効化して描画 / Rendering with navigator.bluetooth undefined | `.preview/characters-bench-result.json` |
| 最終コードの走行・着席描画と共有レジストリの6種類取得 / Final rendering and registry lookup for all six IDs | `.preview/characters-final-smoke-result.json` |

デスクトップ確認は1440×900、動作・外見の一覧は1280×720、モバイルは390×844です。上記の完了した検証runはすべて `ok: true`、`logs: []` でした。レビュー中に見つかった髪・ヘッドバンドのちらつき、腰の隙間、名札の交差、着地姿勢、横移動の交差、起き上がり、ミットの向きを修正しました。
Completed runs listed above reported success and empty logs. Visual review led to corrections to overlapping surfaces, torso bending, landing, lateral steps, recovery and pad orientation.

## 制約・差分 / Limits and deliberate simplifications

- `pose(name, phase)` は動作中の位置を静止表示します。重み付きの姿勢合成ではありません。姿勢の移行は `play()` のクロスフェードで行います。
- 観客の姿勢は簡略化し、クロスフェードしません。人数を増やしても描画回数を一定にする設計です。
- 審判の1〜10カウントは数字と手の合図です。個別の指の骨格はありません。
- ライバルは発光する半透明のワイヤーフレーム/ソリッド表現です。スキャンラインのシェーダーは使いません。
- 接地は一定の歩数・速度、平面、均一な身長倍率を対象にしています。急な速度変化、不均一な親スケール、動く床、衝突処理、地形への追従はゲーム側の仕事です。
- 実際に描画したのはr160のChromeです。r150・Safari・Firefox・Bluefy、Android/iOS実機での描画と速度は未確認です。
- モデルの描画にBLEは不要です。デバイス選択UI、接続、結果記録、フィードバック、GLB書出しは呼び出し側/VIEWER担当です。

Static `pose` uses normalized phase; crowd poses snap; count uses digits rather than fingers. Ghosts use ordinary emissive materials. Ground contact assumes steady motion on a flat surface with uniform scale. Browser/device compatibility beyond bridge Chrome r160 and physical sensor behavior remain unverified. The host page owns connection UI, analytics, feedback and export.

## TODO(owner)

- 実機連携を確認する場合は、使用FW、装着方向の校正方法、歩数/分の算出方法、確認者・確認日を指定し、確認後にREADMEへ記録してください。対応FWと動作確認済みFWは未記入のままです。
- Before claiming hardware support, validate the chosen firmware, mounting-frame calibration and cadence source on the actual game/device setup, then record the tester and date. No firmware value is inferred here.

既存ゲーム・SDKの処理・共有レジストリ・VIEWER・会場ファイルは変更していません。参照した仕様とファイルはREADMEの「根拠」に記載しています。
Existing games, SDK logic, the shared registry/viewer and venue assets were not modified by this session. Sources are listed in README.
