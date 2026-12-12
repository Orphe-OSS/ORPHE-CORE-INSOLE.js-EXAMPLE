# POSE toolkit migration

Status: migrated; sensor replay diagnostics match exactly. Camera / MediaPipe is not covered by the replay mock; a full-page PASS is not claimed.

## Baseline and scope

The original page constructed two coreProfile({namePrefix:'CR-'}) devices and owned switches, battery status, reset, LED and an onDisconnect alert/re-begin path. Its normal notification is STEP_ANALYSIS. Camera/MediaPipe and p5 capture start automatically; the CORE subscriptions update stride, pronation, foot angle and quaternion charts. There is no end-of-game state.

Files owned here: index.html (toolkit script, connection UI, bilingual stack shell); sketch.js (connection block only); shell.css (page layout and readable graph surfaces); guide.json (instructions/units); scripts/replay/drivers/POSE.json (observability only); this report. README, third-party scripts, camera configuration, model version, drawing, resize, chart options and sensor subscriptions are preserved.

Facts: POSE/index.html, sketch.js and README; docs/EXAMPLE-INVENTORY.md POSE section; SDK src/toolkit/core-toolkit.ts and src/device/orphe-core-insole.ts. The original source has two slots although catalog.device_count says 1. No catalog edit or firmware claim is made here.

## Before evidence

- `REPLAY_BRIDGE=http://127.0.0.1:4300 node scripts/replay/run.mjs POSE`: PARTIAL / nonzero, with all sensor driving assertions satisfied. `.replay-out/run-2026-12-12T10-03-44-503Z/POSE`.
- At 6000ms stride y is 62.00000047683716 / 34.99999940395355 cm; pronation y is 15 / -12 degrees; chart sample counts are 6 / 4; cameraResults is false. Camera alert text is probed.
- Before `.shots/POSE-before-{desktop,mobile}.png` and `-full.jpg`: 1440×900 and 390×844. Looked at both. Camera alert is logged/dismissed only by bridge initSource; no camera data or inference is fabricated.
- Existing logs: POSE/deps.js 404, NotAllowedError camera denial (console error and uncaught promise), p5 VERSION / lerp namespace warnings, device enumeration logs. Native denied-camera modal is not captured. No knownErrors allowlist is added.

## Toolkit API gaps and out-of-scope findings

- No blocking CORE API gap. Public cores/bles, buildCoreToolkit and notification options cover both slots.
- Toolkit v0.5.0 icon spans for settings, LED and battery are not fully keyboard reachable. The generated settings headings repeat exampleModalLabel across slots. Shared SDK markup is not edited here.
- POSE/deps.js is requested by the existing dependency chain but missing. Camera startup has two consumers and uncaught permission-denial behavior. These are pre-existing, and camera code is explicitly out of scope.
- Catalog counts one CORE; page supports two. Owner / catalog lane should reconcile.
- Canvas text, camera projection and LandmarkGrid on small screens retain their existing renderer limitations. They are not reimplemented in CSS/JS.

## Three-minute owner check

1. (0:00–0:40) Open POSE in a supported browser, allow the camera, and stand with your full body visible. Confirm video and landmarks track your movement; repeat with camera denied and verify the guide explains recovery.
2. (0:40–1:20) Mount CORE sensors on the shoes using the established mounting directions. Connect CORE 01, then CORE 02 to distinct devices. Confirm the toolkit shows both connection UIs. Record which slot belongs to which foot.
3. (1:20–2:10) Walk a few steps in the camera view. Confirm both Stride / Pronation overlays and lower graphs update independently while video/landmarks continue. Upper quaternion graphs depend on the existing STEP_ANALYSIS data delivered by the firmware; do not infer support from empty graphs.
4. (2:10–3:00) Turn one toolkit switch off and back on. Confirm the other stream and camera continue. Check narrow-screen guide/connection controls. Record device/FW/tester/date and any camera or reconnect failure for the owner.

TODO(owner): provide actual supported/tested firmware and run the camera + two-CORE checklist; confirm intended 01/02 foot mapping and catalog count; review guard waivers. No README 作成情報/FW fields were changed.

## Every script change

Base: origin/develop (`76ba953793dbe8ba704b8e037a21654984b57887`). Current sketch is identical to base before old line 306 and from old line 405 onward (checked by exact string comparison). Those unchanged sections include ALL camera/MediaPipe, p5 drawing/resize, chart configuration and sensor handlers.

| Current file:line | Before → after | Why connection-only |
|---|---|---|
| index.html:16 | no shell → deferred example-shell | Presentation and environment guide. |
| index.html:24 | legacy site-analytics → site-kit | Already in integrated starting tree; not edited by this session. |
| index.html:92 | SDK only → same v0.5.0 SDK + toolkit | Required toolkit public entry. Existing scripts/order/attributes retained. |
| sketch.js:306–307 (base 306–335) | destructured SDK constructor + createCore + two new instances → `var bles = cores` | One alias keeps every consumer unchanged. CR- scan profile remains the SDK toolkit default. |
| sketch.js:308–309 (base 337–379) | custom toggle / direct begin / timer battery read / reset → two buildCoreToolkit calls | STEP_ANALYSIS remains the normal notification. Toolkit controls connect/disconnect and device status. Shared bridge stays disabled. |
| sketch.js:308–309 (base 314–330 removed) | custom disconnect alert/reset/default begin → SDK autoReconnect:true | Reconnect remains enabled in intent, now owned by SDK and retains STEP_ANALYSIS instead of the old omitted-mode begin. This is a deliberate connection-lifecycle change; no parallel connect path remains. |
| sketch.js:308–309 (base 381–403 removed) | custom resetCoreModule / toggleBrightness → toolkit reset and LED controls | Removed the old device-control handlers with their UI. Commands are supplied by the toolkit; sensor consumers do not use these functions. |

Original `#switch_ble0/1` and most status IDs are created dynamically by the toolkit now. Old icon_reset/icon_brightness IDs belong only to removed controls. Existing camera/chart IDs, tags and classes are preserved. No finished-play hook was added because there is no game ending.

## Guards and waiver proposal

`node scripts/guard/guard.mjs --base origin/develop POSE`:

| scripts | DOM | assets | shared assets |
|---|---|---|---|
| FAIL (2) | FAIL (36) | FAIL (1) | PASS |

The 36 DOM diagnostics are exactly the removed two custom connection/status/LED/reset clusters (12 missing IDs plus 24 old elements/handlers). The toolkit recreates its owned IDs at runtime. The assets diagnostic is the required v0.5.0 toolkit CDN URL; no asset was deleted or downloaded. Script diagnostics are the new toolkit tag and the connection-block replacement. These are reported explicitly, not presented as automatic PASS. No guard allowlist was edited.

Proposed reviewed entries:

```json
[
  {
    "example": "POSE",
    "file": "POSE/index.html",
    "reason": "Approve replacing only the two custom connection/status/reset/LED clusters with v0.5.0 toolkit UI; preserve camera and chart IDs/tags, existing dependencies and dimensions; add bilingual shell presentation. Required toolkit CDN URL is the sole new asset endpoint.",
    "hash-of-diff": "382a6d603f6f9249951da813295bc3ce9a2fdd22ac1128b324a2eeedd03c0450"
  },
  {
    "example": "POSE",
    "file": "POSE/sketch.js",
    "reason": "Approve replacing the constructor/createCore/toggle/reset/LED connection block with bles=cores and two STEP_ANALYSIS toolkit builders; SDK owns reconnect, shared bridge disabled. Camera/draw/resize prefix and all sensor/chart suffix code are byte-identical. Camera replay remains partial, not a full PASS.",
    "hash-of-diff": "5825e671979c15f3efcff4fb9939f1c7c8ebba5c6b275adfbb0367a9aaf48dd9"
  }
]
```

Before self-check: `node scripts/replay/self-check.mjs POSE` remains PARTIAL / nonzero (`.replay-out/self-check-1797069913620`). Both runs' probes and raw write arrays are exactly identical; driving assertions pass. Existing camera errors and the partial driver status prevent an overall pass. No error was suppressed to change this outcome.

## After comparison and write audit

`REPLAY_BRIDGE=http://127.0.0.1:4300 node scripts/replay/compare.mjs --base origin/develop POSE` → **PARTIAL / exit 1**, artifact `.replay-out/compare-1797070087935`. Every probe and every raw write including clock values is exactly equal. No driving assertion fails. Added dimension probe is identical for all six canvases: 318×150 (grid), 1272×715 (p5), four 624×312 charts at desktop. Original scenario/setup is shared by base/head; IDs remain switch_ble0/1 so no setupBase is necessary.

Remaining comparison failures: existing partial status; the same deps.js 404 and camera NotAllowedError in each run; and `new-console-errors` caused by the base snapshot URL prefix differing from the live worktree URL. After removing only `/.replay-base/<snapshot>/` from the base error URLs, the error lists are equal. The harness/result files were not edited and this is not presented as a full PASS.

**Differing writes: none.** All four writes are also byte-for-byte the same as the existing CORETOOLKIT-STARTER replay (`.replay-out/run-2026-12-12T09-59-30-353Z/CORETOOLKIT-STARTER`):

| Slot / characteristic | Bytes (decimal) | Meaning / source |
|---|---|---|
| 0 / DEVICE_INFORMATION (`info`) | `[1,0,100,0,0,0,0,3,3]` | Existing settings rewrite during coreProfile.begin; opcode 1, fixture mount/brightness/ranges preserved. |
| 0 / DATE_TIME (`time`) | `[24,1,1,9,0,0,70]` | Automatic clock sync during begin. |
| 1 / DEVICE_INFORMATION (`info`) | `[1,1,100,0,0,0,0,3,3]` | Same settings rewrite for slot 1 / fixture right mount. |
| 1 / DATE_TIME (`time`) | `[24,1,1,9,0,1,70]` | Slot 1 clock sync during begin. |

Meanings from SDK `src/profiles/core.ts:415,632`, `src/protocol/commands.ts`, `src/protocol/datetime.ts`, `src/device/time-sync.ts`. Values are fixtures, not firmware support claims. The removed delayed battery read is a read-only connection-status operation; no extra page-level write remains.

## After visual / accessibility evidence

`.shots/POSE-after-{desktop,mobile}.png`, `-full.jpg`, `-guide.png`, `-en.png`: Japanese/English, 1440×900 and fresh 390×844, guide open/Escape. The existing Bootstrap container widths are unchanged so p5 still reads the same clientWidth; only the surrounding camera panel and charts get appropriate dark/light backgrounds. Small-screen grid overflow is confined to its own existing panel without resizing buffers. `shell.css` retains the renderer's font and animation limits; p5 / Chart motion was not rewritten.

`.shots/POSE-unsupported-360.png` and `.shots/POSE-zoom200.png`: no document horizontal overflow; Bluetooth absence gives the shell environment explanation and hides only CORE controls (camera instructions remain); Escape returns guide focus to its opener. CSS zoom is a stress test, not a native-browser zoom certification; the shared shell's fixed header clips chips under CSS zoom, as noted for CORE_TIME_SYNC. Camera errors are the baseline errors above. Real camera input, OS permission UI, actual radio/reconnect, mounting and firmware remain unverified.

`node --check POSE/sketch.js` PASS. Exact source prefix/suffix comparisons PASS. Full repository syntax/link checks are recorded in the final combined report.

## Task M — post-merge verification

This section supersedes earlier pending guard / verification notes; firmware and physical-device validation remain unverified.

- Replay `POSE` against `origin/develop`: **partial: sensor probes, canvas dimensions and writes match; camera/deps.js errors remain in both base and current**. Evidence: `.replay-out/compare-1797073126686/summary.json`.
- Guard: WAIVED with two individually reviewed file/hash entries. Full post-merge diagnostics: `.preview/guard-final.log`. Japanese reasons are in `scripts/guard/allow.json`.
- Static syntax, links and site-kit checks pass. Final logs: `.preview/check-*-final.log`.
- `shell.css` hides only the duplicate feedback button in the shared footer. The stack header remains the single entry point; shared shell source is untouched. A shared-shell follow-up can centralize this policy.
- Visually reviewed 1440×900 and 390×844: `.shots/mig-POSE-after.png`, `.shots/mig-POSE-mobile.png`; live public before image: `.shots/mig-POSE-before.png`. Reduced full-page captures are also saved.
- Exactly one feedback entry point at both viewports. No new horizontal document overflow. UI measurements and complete logs: `.preview/view-POSE.json`.
- POSE is not console-error-free: unchanged deps.js 404 and camera NotAllowedError occur in the public baseline, materialized base and current page. No camera mock or error suppression was added to production.
- With Bluetooth absent, the page explains the supported browsers and disables/hides connection controls. Keyboard Enter/Escape and restored focus pass for feedback and guide. Evidence: `.preview/ui-POSE.json`. No feedback was submitted.
- No production page was restored. The existing three-minute physical-device checklist remains the owner handoff; supply the actual or planned FW, device, tester and date before recording any hardware result.

## 2026-12-12 — connection regression checks

ページの実装変更なし。センサー接続は確認しましたが、カメラ/MediaPipeは模擬対象外です。既存のカメラ拒否例外とdeps.jsの404が残ります。標準self-checkはpartialでexit 1です。

以下はWeb Bluetoothの模擬入力です。実機・FWの動作確認ではありません。以前の「すべてPASS」という記述より、この表と残件を優先してください。

| State | 1: 種別 | 2: 自動chooserなし | 3: 同名/重複 | 4: 受信 | 5: 再接続 | 6: 取消 | 7: 非対応 |
|---|---|---|---|---|---|---|---|
| base | PASS | PASS | FAIL | NOT RUN | PASS | FAIL | FAIL |
| before | PASS | PASS | FAIL | NOT RUN | PASS | PASS | FAIL |
| current | PASS | PASS | FAIL | PASS | PASS | PASS | FAIL |
| adopt | PASS | PASS | FAIL | NOT RUN | PASS | PASS | FAIL |

Stateはbase=origin/develop、before=この作業開始時HEAD、current=このworktree、adopt=読み取り専用ex-adoptです。NOT RUNは比較状態で全ケースを再実行していない、またはハンドラーを観測できない項目です。N/Aは該当するスロット・操作・表示がない項目です。PASSの範囲・入力モード・各失敗の根拠は全ケース表（ローカルのみ: `.preview/dt-connect-matrix.md`）を参照してください。

- 接続/再接続/取消: JSON（ローカルのみ: `.preview/dt-connect/current/POSE-lifecycle-core-CR-3.json`）。同一1.2秒入力でハンドラー回数を比較。
- load/reload・checked switchを伴うpersisted pageshowの模擬・重複・Bluetoothなし: JSON（ローカルのみ: `.preview/dt-connect/current-edge/POSE-edge-core-CR-3.json`）。ネイティブbfcacheや実タブ間共有の検証ではありません。
- 形式/モード: JSON（ローカルのみ: `.preview/dt-connect/current-formats/POSE-formats-core-CR-3.json`）。INSOLEのファイル名末尾CR-3はCLI既定値で、INSOLEの入力はkind=insole/INS-SIM-1です。
- 結果・前後証拠・標準チェック・画面確認: dt-connect-findings.md（ローカルのみ: `.preview/dt-connect-findings.md`）。
- SDKの重複ガードは名前ではなくobject/idを比較。同名の別端末は接続できます。2スロットのページでは、日本語の明確な重複理由が不足しています。SDK修正候補（ローカルのみ: `.preview/dt-connect-sdk.patch`）は未適用・未ビルドです。

TODO(owner): 指定されたCORE 3.0/CR-3とCORE 2.0/CR-2、使用予定のINSOLE/FWで実機確認し、確認者・日付・実際のFWを知らせてください。タブ共有・実bfcache・誤った種別の選択も確認対象です。対応FWと動作確認済みFWは記入していません。
