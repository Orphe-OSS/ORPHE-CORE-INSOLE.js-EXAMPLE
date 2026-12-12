# motion-basics — Toolkit connection adapter for the shipped bundle

Status: migrated; post-merge replay and browser verification complete. Physical hardware/FW not tested in this session. This is a lesson tool, not a game with a terminal result, so no game-result hook was added.

## Before / now

Before: the shipped `assets/motion-basics-CVcUN9jB.min.js` contained SDK v0.4.0 and its `tr` connection adapter instantiated `new Jn({profile:sn({namePrefix:'CR-'})})`. Two `data-connect` buttons called that adapter's begin/stop path. The adapter forwarded physical acceleration (G), angular velocity (degrees/s), timestamp and measured rate to the lesson's unchanged `onSample` pipeline. Bare `begin('SENSOR_VALUES',{autoReconnect:true})` retained the device's ranges.

Now: the page loads the exact SDK/toolkit v0.5.0 CDN pair used by CORETOOLKIT-STARTER. One `#toolkit_placeholder` builds CoreToolkit slot 0 using `window.cores[0]`, `SENSOR_VALUES`, autoReconnect true and shared bridge false (matching the original policy). Public device events feed the existing page state callback; the same wildcard sample fields feed the same lesson callback. Both old connect buttons/handlers are removed. The demo can disconnect through this same Toolkit switch. No separate ORPHE begin/stop path remains in the page's active adapter.

Sources: this page's README and bundle (`tr`, `Yr`, `hi`, the `tr({onSample,onState})` caller); read-only SDK `src/toolkit/{entry,core-toolkit}.ts`, `src/device/orphe-core-insole.ts`, `src/profiles/core.ts`; `CORETOOLKIT-STARTER/index.html` and `sketch.js`. `SDK/example/motion-basics/` is absent in the pointed-at read-only checkout; the source branch described in README was not modified or rebuilt.

## Script changes (complete boundary audit)

All six bundle substitutions occur on **line 20** of the existing minified file. The byte offsets below refer to UTF-8 in `origin/develop`. An audit reapplied exactly these substitutions to the baseline and asserted byte-for-byte equality with the result: **all other bundle bytes are unchanged**. Evidence and SHA-256: `.shots/motion-bundle-audit.json`.

| File:line / base byte offset | Before → after | Connection-only purpose |
|---|---|---|
| `assets/motion-basics-CVcUN9jB.min.js:20` / 113988 | `er` checks property existence → truthy `navigator.bluetooth` and secure context | Unsupported-browser connection detection; demo remains available. |
| Same:20 / 114045 | 1165-byte `tr` function with embedded SDK constructor/begin/stop → 62-byte call to `window.createMotionToolkitConnection` | Swap the connection adapter while preserving the lesson's callback interface. |
| Same:20 / 147084 | `tr({onSample,...})` → same callbacks plus `onIntent(){G.unlock(),$r()}` | Preserve the old user-gesture audio unlock and example-stop actions before connecting. No audio implementation changes. |
| Same:20 / 147607 | `Yr` custom connect wrapper → removed | Toolkit owns connection initiation. |
| Same:20 / 153891 | Update two old buttons → update the labelled Toolkit switch text with the same existing translations | Connection label only. |
| Same:20 / 154853 | Bind two old connect click handlers → removed | One connection UI. |
| `toolkit-connection.js:1–72` | New small adapter | Public `buildCoreToolkit`, `cores[0].on/onEvent`, profile range reads and Toolkit switch interaction. Same wildcard fields, unit arrays, timestamp, rate calculation and state semantics; no lesson, chart, threshold or audio code. |
| `index.html:11–14` | Bundled SDK only → v0.5.0 CDN pair + adapter + repository's existing Bootstrap bundle | The local Bootstrap runtime operates SDK-generated settings modal; no new package/font/CDN library was added. Existing module tag and its filename are retained. |
| `index.html` connection area | Two `button[data-connect]` elements → one labelled Toolkit insertion point | Only removed DOM controls are the obsolete connection buttons. Demo buttons and all lesson controls remain. |

Other files: `toolkit.css` is scoped connection/modal styling using the page's existing dark/light theme variables; authored Unicode icon fallbacks avoid a font CDN. README usage/package notes are updated outside the required creation/FW block. Driver/scenario files are new (details below).

The dormant SDK v0.4.0 implementation remains inside the compiled artifact to avoid a broad bundle rewrite. The only active device instance is the toolkit-owned v0.5.0 device; the old constructor call in `tr` is gone. README creation metadata is intentionally preserved even though it describes the original bundle.

## Deliberate shell omission

The shell was tried in dock mode and visually inspected. Its `<script data-example="motion-basics">` collides with this application's existing `document.querySelector('[data-example]')`, which denotes the lesson's **Watch example** button. The existing consumer would update the script element and leave its real control blank/unwired. Per the brief, the shell tags are **omitted**, preserving the existing header, navigation, language/theme controls, layout and site-kit feedback. No consumer selector was renamed. No unused guide file is shipped. The final replay explicitly tests that example button, including starting and stopping the example animation.

## TODO(owner)

- Supply actual CORE firmware, device, confirmer and date after the checklist. Which firmware will be used? Do not fill README FW cells from the synthetic fixture.
- Port the same adapter change into the original motion-basics source branch before its next build; otherwise a future generated bundle will overwrite this surgical migration.
- The creation block still mentions the original embedded v0.4.0 as required by the no-edit instruction. Decide separately how to update historical implementation metadata.

## Three-minute real-device checklist

1. **0:00–0:40 — connect/cancel.** Open over HTTPS in Chrome/Edge or Bluefy. Turn on the single top connection switch, cancel once, then retry and select the CORE. Connection text must leave the pending state and values must begin updating. Start with the device resting on a stable surface.
2. **0:40–1:30 — real lessons.** Select acceleration lesson 1 and keep the CORE still until the mission clears and the magnitude reads about 1 G. Select acceleration lesson 3 and move it by hand in a clear space; the magnitude/peak must respond and the mission must clear when its displayed threshold is reached. Do not throw it for this checklist.
3. **1:30–2:15 — preserved inputs.** In lesson 3, start and stop the existing Watch example action. Return to the live sensor. Toggle motion sound/effects as desired; confirm the original behavior. Open Toolkit settings and close it without changing the notification mode/ranges. Check Japanese/English and light/dark theme once.
4. **2:15–3:00 — disconnect/demo.** Turn off the top switch: state must show disconnected. Start Demo; its CORE animation, waveforms and mission progress must still work without Bluetooth. Stop Demo. Record actual FW/device/browser/confirmer/date and any differences.

Toolkit API gaps: no blocking connection API gap. Toolkit-generated settings/battery/LED spans have the same keyboard-accessibility limitation as other examples. The toolkit has no page-specific lifecycle callback for begin completion; its public `onStartNotify` and reconnect/error events are used to feed the lesson's existing connection state. Shared shell's `data-example` naming collision is reported above, not worked around by editing consumer code.

## Task M — post-merge verification

This section supersedes earlier pending guard / verification notes; firmware and physical-device validation remain unverified.

- Replay `motion-basics` against `origin/develop`: **equal**. Evidence: `.replay-out/compare-1797073107456/summary.json`.
- Replay `motion-basics-demo` against `origin/develop`: **equal**. Evidence: `.replay-out/compare-1797073108680/summary.json`.
- Guard: not selectable: absent from the guard CLI inventory; no waiver added. Full post-merge diagnostics: `.preview/guard-final.log`. Japanese reasons are in `scripts/guard/allow.json`.
- Static syntax, links and site-kit checks pass. Final logs: `.preview/check-*-final.log`.
- Visually reviewed 1440×900 and 390×844: `.shots/mig-motion-basics-after.png`, `.shots/mig-motion-basics-mobile.png`; live public before image: `.shots/mig-motion-basics-before.png`. Reduced full-page captures are also saved.
- Exactly one feedback entry point at both viewports. No new horizontal document overflow. UI measurements and complete logs: `.preview/view-motion-basics.json`.
- Final local renders have zero console errors. Public before captures may retain the existing favicon 404; their logs are separate.
- With Bluetooth absent, the page explains the supported browsers and disables/hides connection controls. Keyboard Enter/Escape and restored focus pass for feedback; the documented shell omission remains. Evidence: `.preview/ui-motion-basics.json`. No feedback was submitted.
- No production page was restored. The existing three-minute physical-device checklist remains the owner handoff; supply the actual or planned FW, device, tester and date before recording any hardware result.

## 2026-12-12 — connection regression checks

教材が必要とする加速度・角速度が届かないSTEP_ANALYSIS単独の設定を除去。教材と入力処理は保持しています。

以下はWeb Bluetoothの模擬入力です。実機・FWの動作確認ではありません。以前の「すべてPASS」という記述より、この表と残件を優先してください。

| State | 1: 種別 | 2: 自動chooserなし | 3: 同名/重複 | 4: 受信 | 5: 再接続 | 6: 取消 | 7: 非対応 |
|---|---|---|---|---|---|---|---|
| base | PASS | PASS | N/A | NOT RUN | NOT RUN | PASS | FAIL |
| before | PASS | PASS | N/A | FAIL | PASS | PASS | PASS |
| current | PASS | PASS | N/A | PASS | PASS | PASS | PASS |
| adopt | PASS | PASS | N/A | NOT RUN | PASS | PASS | PASS |

Stateはbase=origin/develop、before=この作業開始時HEAD、current=このworktree、adopt=読み取り専用ex-adoptです。NOT RUNは比較状態で全ケースを再実行していない、またはハンドラーを観測できない項目です。N/Aは該当するスロット・操作・表示がない項目です。PASSの範囲・入力モード・各失敗の根拠は全ケース表（ローカルのみ: `.preview/dt-connect-matrix.md`）を参照してください。

- 接続/再接続/取消: JSON（ローカルのみ: `.preview/dt-connect/current/motion-basics-lifecycle-core-CR-3.json`）。同一1.2秒入力でハンドラー回数を比較。
- load/reload・checked switchを伴うpersisted pageshowの模擬・重複・Bluetoothなし: JSON（ローカルのみ: `.preview/dt-connect/current-edge/motion-basics-edge-core-CR-3.json`）。ネイティブbfcacheや実タブ間共有の検証ではありません。
- 形式/モード: JSON（ローカルのみ: `.preview/dt-connect/current-formats/motion-basics-formats-core-CR-3.json`）。INSOLEのファイル名末尾CR-3はCLI既定値で、INSOLEの入力はkind=insole/INS-SIM-1です。
- 結果・前後証拠・標準チェック・画面確認: dt-connect-findings.md（ローカルのみ: `.preview/dt-connect-findings.md`）。
- SDKの重複ガードは名前ではなくobject/idを比較。同名の別端末は接続できます。2スロットのページでは、日本語の明確な重複理由が不足しています。SDK修正候補（ローカルのみ: `.preview/dt-connect-sdk.patch`）は未適用・未ビルドです。

TODO(owner): 指定されたCORE 3.0/CR-3とCORE 2.0/CR-2、使用予定のINSOLE/FWで実機確認し、確認者・日付・実際のFWを知らせてください。タブ共有・実bfcache・誤った種別の選択も確認対象です。対応FWと動作確認済みFWは記入していません。
