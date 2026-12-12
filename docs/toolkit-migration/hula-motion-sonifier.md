# hula-motion-sonifier · Toolkit migration

## Status: migrated; replay probes and raw writes match

The page previously created two `OrpheCoreInsole` instances with `insoleProfile()`, connected through its own checkbox handlers, and called `begin('SENSOR_VALUES', { streamingMode: 4 })`. It now uses the public `insoles` array and `buildInsoleToolkit` for both connections. Realtime, Mode 4, pressure/acceleration/gyroscope subscriptions and all downstream processing remain the same. The new page keeps its light design and header; the shell uses `data-layout="dock"` so it does not add a competing header.

## Files and script changes

- `index.html`: retain the original labels/cards/status/readouts; replace only the two original checkboxes/decorative switch spans with labelled toolkit slots. Add the exact v0.5.0 toolkit CDN tag, shell CSS/script, local `toolkit.css`, a browser notice and an empty favicon. The existing device SDK remains pinned to v0.5.0.
- `app.js`: alias `state.devices` to `window.insoles`, build both connection controls, and update connection/side state through the public session callback. Remove the old `begin`/`stop` connection handler and its checkbox listeners. All data handlers, detector calls, audio, capture and export code remain unchanged.
- `toolkit.css`: fit 44×44 keyboard-focusable switches into existing light cards. Hide optional SDK icon/modal tools, which require Bootstrap that this page does not ship. InsoleToolkit appends its settings modals directly to `body`, so those two modal roots are also hidden. The page's existing side selectors and status cards remain.
- `guide.json`: Japanese/English device, connection, audio, recording, keyboard and browser instructions sourced from existing code. No firmware claims.
- `scripts/replay/drivers/hula-motion-sonifier.json`: new driver created and tested against the unmodified page first. Original connection steps retained in `setupBase`; current steps use `#switch_ble0/1`. The scenario, subsequent actions and probes are identical.
- `scripts/replay/scenarios/hula-motion-sonifier.json`: two different synthetic walking traces with different phase/stride/height/pronation. These exercise independent left/right values, detection and real capture controls for 5.8 seconds. This is regression input, not a validated hula motion dataset.
- This report records the evidence and owner checklist.

README/FW metadata, inline design CSS, `hula-detector.js`, `test.html`, existing assets and every sensor/audio/recording control below the connection cards are unchanged. This continuous instrument has no finished-game boundary, so no result hook was added.

| Head location | Before → after | Reason |
|---|---|---|
| `index.html:1522` | absent → deferred dock shell | Required shell; preserves existing header. |
| `index.html:1902` | absent → v0.5.0 toolkit CDN | Required public connection API. Other script tags unchanged from the starting worktree. |
| `app.js:1145–1148` | device-class namespace guard → toolkit/global-array guard | Show an actionable loading error for the dependency actually used. |
| `app.js:1151–1193` (base 1151–1234) | new device instances, diagnostic connection events and `connectDevice` begin/stop logic → `state.devices = window.insoles`, `buildInsoleToolkit` and public state/events | Connection-only replacement. Wait for the settled connected snapshot before using firmware information/pressure calibration to assign sides. Retain cancellation/error/status behavior. |
| `app.js:1194–1196` | pressure/converted_acc/converted_gyro subscriptions → identical subscriptions | Consumers retain the same device variable and function calls. |
| `app.js:1271–1295` (base 1306 onward) | update old input.checked/aria-checked → remove those input updates | Toolkit owns its switch; existing connection state and cards are unchanged. |
| `app.js:2532–2534` (base 2572 onward) | custom checkbox listeners and early return → side selector listener only | Remove the second connection path; all other control listeners remain identical. |
| `drivers/hula-motion-sonifier.json` | old `label[for=connect-N]` setup → `#switch_bleN` setup, old retained as `setupBase` | Test connection changes only. |

## Sources and API choices

The original `app.js:setupDevices/connectDevice/setupDeviceSide` establishes two INSOLE profiles, SENSOR_VALUES/Mode 4, mount-position bit 0 side assignment and the original manual override. Existing `app.js` capture controls and `index.html` establish what the guide describes. The implementation uses `buildInsoleToolkit`, `insoles`, `onStateChange`, `onError` and device `onEvent`/`on` from read-only SDK `src/toolkit/insole-toolkit.ts`, `src/toolkit/entry.ts`, and `src/device/orphe-core-insole.ts`. Existing `gait-report/app.js` provides the same public session callback pattern. No toolkit session/internal transport implementation is patched.

Options are `streamingMode:4`, `sensorDataMode:'realtime'`, `outputs:{sensorValues:true,stepAnalysis:false}`, `autoReconnect:false`. These retain the old explicit begin mode and avoid opting the old page into automatic reconnect. Side assignment waits until `snapshot.transitioning` is false and `snapshot.connected` is true: notification start alone precedes the full INSOLE calibration/time-sync handshake. The displayed device name remains the original local status text; it is not sent to analytics or feedback by this change.

## Replay evidence

1. Unmodified-page self-check PASS: `.replay-out/self-check-1797070313582/summary.json`. The new driver reached connected, sensor-consuming, detecting and recording states on the original page before migration. An initial 6000ms assertion was corrected to 5800ms because both synthetic feet are at rest at exactly 6000ms; the final fixture was then self-checked before page edits.
2. `REPLAY_BRIDGE=http://127.0.0.1:4300 node scripts/replay/compare.mjs --base origin/develop hula-motion-sonifier` PASS: `.replay-out/compare-1797070380948/summary.json`. Base/current both `ok:true`, no unexpected errors. All probes match at 1800/3600/5800ms.
3. Probes read visible left/right total pressure, forefoot/non-heel/heel ratios, all six pressure sensors, all acceleration/gyroscope axes, CoP position, hardware-map revision, assigned sides, detector name/phase/confidence/reason and real capture status/counts. Final trial count 1, pressure count 1160, IMU count 2320, mark count 3 in status, stopped state and rounded elapsed 6s match exactly. Independent foot values match base/head: final left total 395 / acc-x 0.15, right total 22683 / acc-x 0.00. These numbers describe the synthetic fixture only.
4. The driver's only page actions after connecting are scrolling and clicking existing capture controls. It does not override detector/sensor/audio/capture functions. Audio is not enabled during replay, so audible output is unverified.
5. Python source comparisons against `origin/develop` confirmed identical code before `setupDevices`, all side/map functions, the entire sensor-consuming region from `handlePressure` through `bindControls`, and all non-connection control bindings. `hula-detector.js` has no diff. The entire HTML region from `.top-actions` through `</main>` is byte-identical, including every dynamic sensor-map/readout target.

### Bluetooth writes: no differences

Raw `writes` arrays (including timestamps and DATE_TIME bytes) are exactly equal, independently of the compare harness's clock-byte normalization. Each slot sends these eight writes in this order, all before replay input:

| Characteristic | Bytes | Meaning / source |
|---|---|---|
| DEVICE_INFORMATION (`info`) | `[13,4]` | Set streaming Mode 4; SDK `src/protocol/commands.ts` opcode `SET_STREAMING_MODE` (0x0d). |
| DEVICE_INFORMATION (`info`) | `[16,0,0]`, `[16,0,1]`, `[16,0,2]`, `[16,0,3]`, `[16,0,4]`, `[16,0,5]` | Read calibration coefficients for channels 0–5; `src/protocol/pressure-calibration.ts:encodePressureCalibrationRequest`, command 0x10/action 0. |
| DATE_TIME (`time`), slot 0 | `[24,1,1,9,0,0,10]`, page clock 100ms | Same time synchronization; YY/MM/DD/hh/mm/ss/10ms from `src/protocol/datetime.ts`. |
| DATE_TIME (`time`), slot 1 | `[24,1,1,9,0,1,10]`, page clock 1100ms | Same time synchronization. |

Reference toolkit page `VISUALIZE/index.html?slot0=core&slot1=insole`, run through its existing driver, passes with no errors: `.replay-out/run-2026-12-12T10-15-06-216Z/VISUALIZE/result.json`. Its INSOLE slot sends the identical mode/calibration/time bytes and clock 1100ms. No new device write, reordered command, raw command or special scan filter is introduced here.

## Guards and proposed waiver

`node scripts/guard/guard.mjs --base origin/develop hula-motion-sonifier` rejects this page as `Unknown example` because the CLI inventory contains only the 29 old examples. No shared guard inventory was edited. The same exported `guardScripts`, `guardDOM`, `guardAssets` and `guardSharedAssets` functions were then run directly against `gitSnapshot('origin/develop')` and `diskSnapshot`, with no waivers. Results: `.shots/hula-guard.json`; CLI limitation: `.shots/hula-guard-cli.txt`.

| Scripts | DOM | Assets | Shared |
|---|---|---|---|
| FAIL 2 | FAIL 9 | FAIL 1 | PASS |

Scripts flags the toolkit tag and replaced connection region. Eight DOM diagnostics are the removed two input IDs, the inputs/decorative spans and labels' changed `for` attributes. The ninth is the fail-closed dynamic-selector check on changed HTML structure; the target sensor/audio/capture DOM region and selector expressions were source-compared and are unchanged, except the deliberately removed old connection inputs. Assets flags only the required toolkit CDN URL. No existing asset was removed or changed. These are reviewed exceptions, not a claimed guard PASS.

Proposed waiver text for orchestrator review; `scripts/guard/allow.json` remains untouched:

```json
[
  {
    "example": "hula-motion-sonifier",
    "file": "hula-motion-sonifier/index.html",
    "reason": "Owner-authorized toolkit migration replaces only two custom connection checkboxes/decorative spans and their label targets; adds pinned v0.5.0 toolkit and dock shell. Entire sensor/audio/capture DOM and dynamic selector targets are unchanged and reviewed.",
    "hash-of-diff": "2d21fea8243a779f47336f4d425eb37da28fa3dd43daaba3bd275a970343ccd7"
  },
  {
    "example": "hula-motion-sonifier",
    "file": "hula-motion-sonifier/app.js",
    "reason": "Owner-authorized toolkit connection replacement using insoles and public session callbacks; sensor consumers, detector, audio, recording and export code unchanged.",
    "hash-of-diff": "5b8744b3670477d9d58a7a859e1becfd0ab51155f47697fb7a616b7aa16a177a"
  }
]
```

## Visual and keyboard verification

Before: `.shots/hula-before-desktop.png` (1440×900), `hula-before-mobile.png` (390×844), `hula-before-full.jpg`. Initial log contained only the pre-existing missing root favicon and normal debug messages.

After: `.shots/hula-after-desktop.png`, `hula-after-mobile.png`, `hula-after-full.jpg`, `hula-after-mobile-full.jpg`; JA guide `hula-guide-ja.png`, EN mobile guide `hula-guide-en-mobile.png`; unsupported-browser `hula-no-bluetooth-mobile.png`. Full shots are scaled to 0.4. Render logs `hula-render.json`, `hula-final-render.json` and `hula-a11y.json` are `ok:true`, no exceptions/failed requests. A full-page review caught body-level toolkit modal content; the page-local CSS now hides both optional modal roots. The final browser hint uses dark text on the existing light background.

Both switches measure 44×44 with an associated visible label. Mobile scrollWidth=innerWidth=390. With `navigator.bluetooth` absent, connection controls are hidden and the supported-browser notice remains visible; page initialization succeeds. Tab works in the guide, Escape closes it and restores launcher focus. The dock does not overlap the original header. Viewed replay screenshot `hula-motion-sonifier-5800.png` confirms the stopped capture counters; sensor/dashboard and recording probes supply exact equivalence. The earlier replay screenshot precedes the CSS-only hiding of optional body modals; it is not the final presentation screenshot.

## Toolkit API gaps and limits

No missing public API blocks migration. Optional settings/modal/icon tools depend on Bootstrap and icon styles, and some use non-keyboard clickable spans. This migration hides those optional tools to meet the no-new-dependency requirement. A public compact, dependency-free, keyboard-accessible toolkit presentation is an SDK follow-up. The original page retains its side assignment UI and automatic calibration handshake.

Existing page content remains Japanese, as required by the new-page design-preservation scope; the new guide and browser shell are bilingual. The original long dashboard, recorder, gesture thresholds and sensor-map interpretation were not redesigned. Real radio behavior, actual sound, hula detection validity, JSON export with real data, 200% zoom and fullscreen remain unverified.

## Three-minute real-device checklist (not executed)

1. 0:00–0:30: Power two ORPHE INSOLE devices and connect 01/02 separately. Confirm both cards show connected and one is assigned 左, the other 右. If necessary use the existing LEFT/RIGHT selectors. Confirm hardware-map information appears after the handshake.
2. 0:30–1:00: Wear the devices as intended; gently shift weight between feet and lift one foot at a time. The corresponding pressure values/CoP and acceleration must move independently. All six values should be readable; reconnect one slot and confirm its side is restored correctly.
3. 1:00–1:45: Press 「ここを押して音を有効化」. Try the usual gentle Kāholo/Hela/ʻAmi movements. Observe the original gesture/phase/reason display and sound. Record misclassification or sound differences; this replay does not establish detection accuracy.
4. 1:45–2:30: Press 「連続収録開始」, select a gesture interval, move for 5–10 seconds, then 「収録停止」. Pressure/IMU counters must increase and stop. Use the existing 「収録JSON保存」 and inspect that left/right samples and the selected interval are present locally.
5. 2:30–3:00: Disconnect both switches and reconnect one; confirm status clears, the remaining device is independent and data resumes once reconnected. Check mobile/keyboard access to the guide and switches. Record actual device/FW/tester/date and observed failures.

## TODO(owner) / outside scope

- Which actual FW will be used for the three-minute check, and which FW passes? Supply the FW, tester, date and result before any validation record is added. No README metadata was filled; the replay fixture's `insole-test`/`INSL1.1` is not a tested firmware claim.
- The guard CLI needs an inventory path for new pages if it is to accept this page by name; only the session owning shared guard files should change that.
- Final-device connection, pressure calibration and audio behavior must be checked physically; synthetic replay does not validate hardware or dance-recognition quality.

## Task M — post-merge verification

This section supersedes earlier pending guard / verification notes; firmware and physical-device validation remain unverified.

- Replay `hula-motion-sonifier` against `origin/develop`: **equal**. Evidence: `.replay-out/compare-1797073126707/summary.json`.
- Guard: not selectable: absent from the guard CLI inventory; no waiver added. Full post-merge diagnostics: `.preview/guard-final.log`. Japanese reasons are in `scripts/guard/allow.json`.
- Static syntax, links and site-kit checks pass. Final logs: `.preview/check-*-final.log`.
- Visually reviewed 1440×900 and 390×844: `.shots/mig-hula-motion-sonifier-after.png`, `.shots/mig-hula-motion-sonifier-mobile.png`; live public before image: `.shots/mig-hula-motion-sonifier-before.png`. Reduced full-page captures are also saved.
- Exactly one feedback entry point at both viewports. No new horizontal document overflow. UI measurements and complete logs: `.preview/view-hula-motion-sonifier.json`.
- Final local renders have zero console errors. Public before captures may retain the existing favicon 404; their logs are separate.
- With Bluetooth absent, the page explains the supported browsers and disables/hides connection controls. Keyboard Enter/Escape and restored focus pass for feedback and guide. Evidence: `.preview/ui-hula-motion-sonifier.json`. No feedback was submitted.
- No production page was restored. The existing three-minute physical-device checklist remains the owner handoff; supply the actual or planned FW, device, tester and date before recording any hardware result.

## 2026-12-12 — connection regression checks

useSharedBridge: falseを明示。共有タブ問題が解消したという実機確認ではありません。

以下はWeb Bluetoothの模擬入力です。実機・FWの動作確認ではありません。以前の「すべてPASS」という記述より、この表と残件を優先してください。

| State | 1: 種別 | 2: 自動chooserなし | 3: 同名/重複 | 4: 受信 | 5: 再接続 | 6: 取消 | 7: 非対応 |
|---|---|---|---|---|---|---|---|
| base | PASS | PASS | FAIL | NOT RUN | PASS | PASS | FAIL |
| before | PASS | PASS | FAIL | NOT RUN | PASS | PASS | PASS |
| current | PASS | PASS | FAIL | PASS | PASS | PASS | PASS |
| adopt | PASS | PASS | FAIL | NOT RUN | PASS | PASS | PASS |

Stateはbase=origin/develop、before=この作業開始時HEAD、current=このworktree、adopt=読み取り専用ex-adoptです。NOT RUNは比較状態で全ケースを再実行していない、またはハンドラーを観測できない項目です。N/Aは該当するスロット・操作・表示がない項目です。PASSの範囲・入力モード・各失敗の根拠は全ケース表（ローカルのみ: `.preview/dt-connect-matrix.md`）を参照してください。

- 接続/再接続/取消: JSON（ローカルのみ: `.preview/dt-connect/current/hula-motion-sonifier-lifecycle-insole-CR-3.json`）。同一1.2秒入力でハンドラー回数を比較。
- load/reload・checked switchを伴うpersisted pageshowの模擬・重複・Bluetoothなし: JSON（ローカルのみ: `.preview/dt-connect/current-edge/hula-motion-sonifier-edge-insole-CR-3.json`）。ネイティブbfcacheや実タブ間共有の検証ではありません。
- 形式/モード: JSON（ローカルのみ: `.preview/dt-connect/current-formats/hula-motion-sonifier-formats-insole-CR-3.json`）。INSOLEのファイル名末尾CR-3はCLI既定値で、INSOLEの入力はkind=insole/INS-SIM-1です。
- 結果・前後証拠・標準チェック・画面確認: dt-connect-findings.md（ローカルのみ: `.preview/dt-connect-findings.md`）。
- SDKの重複ガードは名前ではなくobject/idを比較。同名の別端末は接続できます。2スロットのページでは、日本語の明確な重複理由が不足しています。SDK修正候補（ローカルのみ: `.preview/dt-connect-sdk.patch`）は未適用・未ビルドです。

TODO(owner): 指定されたCORE 3.0/CR-3とCORE 2.0/CR-2、使用予定のINSOLE/FWで実機確認し、確認者・日付・実際のFWを知らせてください。タブ共有・実bfcache・誤った種別の選択も確認対象です。対応FWと動作確認済みFWは記入していません。
