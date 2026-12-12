# LIGHT — Toolkit migration

Status: migrated; physical hardware not tested. Scope: connection and presentation only. No game end state exists, so no result hook is added.

## Sources and baseline

- Baseline comparison: `origin/develop` (`76ba953793dbe8ba704b8e037a21654984b57887`). Starting worktree HEAD: `b8e540f0c88adefeb82eed16c59eb6867198acfb` (includes the brushed-up LIGHT shell).
- `LIGHT/sketch.js`: two locally created CORE devices, a custom checkbox calling `begin()`/`stop()`, unchanged `commands.setLED` and `setLEDBrightness` consumers. Controls were enabled immediately before the begin promise resolved.
- Read-only SDK `src/profiles/core.ts`: default notification `STEP_ANALYSIS`; lines 634–670 implement settings/time sync and notification selection. `src/toolkit/core-toolkit.ts`: public `buildCoreToolkit`, `cores`/`bles`, options and events. `CORETOOLKIT-STARTER/index.html` + `sketch.js`: exact v0.5.0 script URLs and public toolkit pattern.
- Existing `LIGHT/README.md` records a brightness-control issue. This migration makes no claim that it is fixed. No FW metadata has been changed.
- Design tokens: read-only landing page `css/landing.css`, inherited here through the existing example shell.

## Before screenshots

- `.shots/LIGHT-before-desktop.png` (1440×900), `.shots/LIGHT-before-mobile.png` (390×844, fresh load), `.shots/LIGHT-before-full.jpg` (half-scale full page). Desktop/mobile opened and visually reviewed; bridge logs empty.

## TODO(owner)

- Run the three-minute hardware checklist below and supply the actual firmware, device, confirmer and date. Which firmware will you use? Leave README FW fields untouched until that information is supplied.
- Recheck the existing brightness issue on that device/FW.

## Change table (all production script changes)

| File:line (head) | Before → after | Why this is connection-only |
|---|---|---|
| `index.html:49–50,99–100` | Custom `onclick="toggleConnect(this)"` checkboxes → labelled Toolkit insertion points | Removes the second ORPHE connection path; existing LED input IDs, values, handlers and tag names stay intact. |
| `index.html:161` | SDK only → SDK then matching v0.5.0 toolkit CDN tag | Same two SDK tags as CORETOOLKIT-STARTER. |
| `sketch.js:1–9` | `createCore(0/1)` → `const bles = window.cores`, `buildCoreToolkit` per slot | Same device class and `CR-` profile; explicit `STEP_ANALYSIS` preserves the old default. `autoReconnect:false,useSharedBridge:false` preserve the old bare-begin connection policy. Unsupported-browser guard disables connection. |
| `sketch.js:11–18` | `toggleConnect` directly called begin/stop and enabled controls immediately → notification/disconnect events enable/disable the same controls | Toolkit owns connection; pending/cancelled connections no longer enable LED commands. Selected default radio remains the same. |
| `sketch.js:21–40` | `sendLEDMessage` and both slider listeners → byte-for-byte unchanged | No changes to LED selection, OFF payload, brightness value conversion or writes. |

Other files: `shell.css` fits the Toolkit row and adds focus visibility; `index.html` keeps the pilot layout and separates new JA/EN copy with `data-shell-only`; `guide.json` removes the obsolete optimistic-switch status and describes Toolkit retry; `README.md` updates only usage text, not the creation/FW block; driver adds `setupBase` for the old checkbox while keeping scenario/probe/assertion unchanged.

## Three-minute real-device checklist

1. **0:00–0:40 — connect/cancel.** Open over HTTPS in Chrome/Edge (or Bluefy on iOS). Turn on 01, cancel the chooser once: the LED controls must stay disabled. Turn on 01 again and choose the CORE; controls must enable after connection. Keep the sensor still with its light visible.
2. **0:40–1:30 — output.** Select 01→03→05 and OFF. The physical light must change and then turn off. Move the brightness slider and record whether the existing README issue still occurs; do not mark it fixed on mock evidence.
3. **1:30–2:20 — second slot.** If a second CORE is available, connect it as 02 and choose a different pattern. Each card must control only its own sensor. Disconnect 01; only its controls must disable, while 02 still responds.
4. **2:20–3:00 — reconnect and record.** Reconnect 01, select 03, then disconnect both. Record browser, device(s), actual FW, confirmer/date, LED/brightness outcomes. Physical LED output and radio permissions remain unverified until this is done.

Toolkit API gaps: no blocking API gap for this page. Toolkit's settings/battery/LED icon spans are not keyboard controls (SDK-owned markup, unchanged here); main connection switches and page LED controls have labels/focus. Toolkit-only reset/settings are additional standard connection-toolkit UI, not edits to the LED command consumers.

## Replay and writes

- Before existing-driver exact self-check: PASS, `.replay-out/self-check-1797069379148/`.
- After exact self-check: PASS, `.replay-out/self-check-1797069546773/` (raw writes included).
- `REPLAY_BRIDGE=http://127.0.0.1:4300 node scripts/replay/compare.mjs --base origin/develop LIGHT`: PASS, `.replay-out/compare-1797069535447/summary.json` and `index.html`. Both runs successful; no errors/unsupported writes. `probe:led:2000` is `[[2,1,2]]` on both sides. The same scenario and post-connect action select pattern 03.
- Ordered writes on both sides: DEVICE_INFORMATION `info` `[1,0,100,0,0,0,0,3,3]` (settings), DATE_TIME `time` (7 bytes), DEVICE_INFORMATION `info` `[2,1,2]` (LED on, pattern index 2). No extra command or changed command byte.
- **Every raw write difference:** the DATE_TIME payload changes `[24,1,1,9,0,0,79]` → `[24,1,1,9,0,1,8]`; setup clock 750 → 1000 ms, scenario time remains 0. SDK `src/protocol/datetime.ts` and `src/device/time-sync.ts` define these as year/month/day/hour/minute/second/10ms current-time fields plus estimated RTT, not an opcode. The existing seven-byte DATE_TIME-only comparison mask covers this; no new comparison exemption was added.
- Existing toolkit evidence: inspected `.shots/toolkit-starter-run.json` produced by the concurrent migration session, with successful CORETOOLKIT-STARTER run `.replay-out/run-2026-12-12T09-57-20-768Z/CORETOOLKIT-STARTER/`. Slot 0 writes the identical settings `[1,0,100,0,0,0,0,3,3]` followed by DATE_TIME `[24,1,1,9,0,0,70]`. Slot 1 has its right-side settings and another seven-byte DATE_TIME. Thus this is the standard SDK handshake; no new LED write occurs on Toolkit connect.

## Guard result and proposed waiver

`node scripts/guard/guard.mjs --base origin/develop LIGHT`:

| Scripts | DOM | Assets | Shared assets |
|---|---|---|---|
| FAIL (2): toolkit tag + connection script | FAIL (2): only the two removed custom connect inputs | FAIL (1): requested toolkit CDN URL | PASS |

All remaining existing DOM and assets pass. The assets exception is necessary because this page did not load the toolkit before; this is the specified v0.5.0 URL, not a new package/version. No `allow.json` was edited. Proposed reviewer entries (review the entire corresponding file diff):

```json
[
  {"example":"LIGHT","file":"LIGHT/index.html","reason":"Replace only the two custom connection checkboxes with labelled CoreToolkit mounts; add the required v0.5.0 toolkit CDN script; retain LED controls and pilot presentation.","hash-of-diff":"043c72763cfd4c0053bee698d4184ed328d39c02ed8c79d72f5675d564f3f0e2"},
  {"example":"LIGHT","file":"LIGHT/sketch.js","reason":"Use toolkit-owned CORE objects and connection lifecycle to enable existing controls; preserve STEP_ANALYSIS, connection policy and all LED/brightness command consumers.","hash-of-diff":"bf75ffa8eb1670c3f5513d7319c96708c6e9b8f4fdeee2744d1a116a0bac4b2d"}
]
```

## Presentation verification

After: `.shots/LIGHT-after-desktop.png`, `LIGHT-after-mobile.png`, `LIGHT-after-full.jpg`, `LIGHT-after-en.png`, `LIGHT-after-guide-mobile.png`, `LIGHT-after-360.png`; all opened and visually reviewed. The connected mobile replay screenshot was also opened. No page-wide horizontal overflow at desktop/360px; guide opens, Tab works, Escape closes and focus returns to the guide button. Bridge logs empty. Existing shell supplies reduced-motion behavior and supported-browser guidance.

Forced `navigator.bluetooth = undefined`: both toolkit switches disabled, English unsupported-browser guidance visible, no errors. `.shots/LIGHT-after-no-bluetooth.png` and CSS 200% zoom screenshot `LIGHT-after-zoom200.png` opened; no horizontal overflow. This is an emulation of missing Web Bluetooth/zoom in Chrome, not a Safari/Firefox/device-browser run. Raw bridge report: `.shots/light-access.json`.

## Task M — post-merge verification

This section supersedes earlier pending guard / verification notes; firmware and physical-device validation remain unverified.

- Replay `LIGHT` against `origin/develop`: **equal**. Evidence: `.replay-out/compare-1797073089719/summary.json`.
- Guard: WAIVED with two individually reviewed file/hash entries. Full post-merge diagnostics: `.preview/guard-final.log`. Japanese reasons are in `scripts/guard/allow.json`.
- Static syntax, links and site-kit checks pass. Final logs: `.preview/check-*-final.log`.
- `shell.css` hides only the duplicate feedback button in the shared footer. The stack header remains the single entry point; shared shell source is untouched. A shared-shell follow-up can centralize this policy.
- Visually reviewed 1440×900 and 390×844: `.shots/mig-LIGHT-after.png`, `.shots/mig-LIGHT-mobile.png`; live public before image: `.shots/mig-LIGHT-before.png`. Reduced full-page captures are also saved.
- Exactly one feedback entry point at both viewports. No new horizontal document overflow. UI measurements and complete logs: `.preview/view-LIGHT.json`.
- Final local renders have zero console errors. Public before captures may retain the existing favicon 404; their logs are separate.
- With Bluetooth absent, the page explains the supported browsers and disables/hides connection controls. Keyboard Enter/Escape and restored focus pass for feedback and guide. Evidence: `.preview/ui-LIGHT.json`. No feedback was submitted.
- No production page was restored. The existing three-minute physical-device checklist remains the owner handoff; supply the actual or planned FW, device, tester and date before recording any hardware result.

## 2026-12-12 — connection regression checks

ページの実装変更なし。接続、同名別ID、重複、LED操作、再接続、取消、非対応環境を模擬入力で確認しました。ページ自身のパケット購読は0件です。

以下はWeb Bluetoothの模擬入力です。実機・FWの動作確認ではありません。以前の「すべてPASS」という記述より、この表と残件を優先してください。

| State | 1: 種別 | 2: 自動chooserなし | 3: 同名/重複 | 4: 受信 | 5: 再接続 | 6: 取消 | 7: 非対応 |
|---|---|---|---|---|---|---|---|
| base | PASS | PASS | FAIL | N/A | PASS | PASS | FAIL |
| before | PASS | PASS | FAIL | N/A | PASS | PASS | PASS |
| current | PASS | PASS | FAIL | N/A | PASS | PASS | PASS |
| adopt | PASS | PASS | FAIL | N/A | PASS | PASS | PASS |

Stateはbase=origin/develop、before=この作業開始時HEAD、current=このworktree、adopt=読み取り専用ex-adoptです。NOT RUNは比較状態で全ケースを再実行していない、またはハンドラーを観測できない項目です。N/Aは該当するスロット・操作・表示がない項目です。PASSの範囲・入力モード・各失敗の根拠は全ケース表（ローカルのみ: `.preview/dt-connect-matrix.md`）を参照してください。

- 接続/再接続/取消: JSON（ローカルのみ: `.preview/dt-connect/current/LIGHT-lifecycle-core-CR-3.json`）。同一1.2秒入力でハンドラー回数を比較。
- load/reload・checked switchを伴うpersisted pageshowの模擬・重複・Bluetoothなし: JSON（ローカルのみ: `.preview/dt-connect/current-edge/LIGHT-edge-core-CR-3.json`）。ネイティブbfcacheや実タブ間共有の検証ではありません。
- 形式/モード: JSON（ローカルのみ: `.preview/dt-connect/current-formats/LIGHT-formats-core-CR-3.json`）。INSOLEのファイル名末尾CR-3はCLI既定値で、INSOLEの入力はkind=insole/INS-SIM-1です。
- 結果・前後証拠・標準チェック・画面確認: dt-connect-findings.md（ローカルのみ: `.preview/dt-connect-findings.md`）。
- SDKの重複ガードは名前ではなくobject/idを比較。同名の別端末は接続できます。2スロットのページでは、日本語の明確な重複理由が不足しています。SDK修正候補（ローカルのみ: `.preview/dt-connect-sdk.patch`）は未適用・未ビルドです。

TODO(owner): 指定されたCORE 3.0/CR-3とCORE 2.0/CR-2、使用予定のINSOLE/FWで実機確認し、確認者・日付・実際のFWを知らせてください。タブ共有・実bfcache・誤った種別の選択も確認対象です。対応FWと動作確認済みFWは記入していません。
