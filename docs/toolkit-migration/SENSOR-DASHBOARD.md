# SENSOR-DASHBOARD — toolkit migration

Status: migrated; exact replay probes and Bluetooth writes PASS. Physical devices have not been tested.
Base: `origin/develop` = `76ba953793dbe8ba704b8e037a21654984b57887`.

## Before / after

Before, `buildDeviceSlot(..., toolkit: false)` constructed two standalone SDK devices and `connectDevice()` called `begin()` / `reset()`. Now the same helper builds CoreToolkit or InsoleToolkit per selected slot; the unchanged `devices` alias points at `cores[id]` / `insoles[id]`. The two old buttons are status-only divs (same IDs, child IDs and classes). Only `switch_ble0` / `switch_ble1` connect and disconnect.

The existing notification selector supplies the CORE switch's `notification` attribute before its toolkit handler runs. CORE defaults to STEP_ANALYSIS; INSOLE remains SENSOR_VALUES / streamingMode 4. Both explicitly retain the old `autoReconnect: false` and `useSharedBridge: false` behavior. Mapping moves from `begin().then()` to `onStartNotify`, after device information has been read. Sensor callbacks, formatting, side assignment functions, reset command, 3D camera/models/drawing and resize calculations remain unchanged.

## File / script change table

Line numbers refer to the final working tree; removed code also lists its base range.

| File / line | Before → after | Reason |
|---|---|---|
| `index.html:10-13` | no shell → shell CSS/script and local toolkit CSS | Dock mode preserves the existing header and canvas sizing. |
| `index.html:99` | no environment notice → shell-owned notice | Explain unsupported Web Bluetooth without running connection code. |
| `index.html:109,138` | button with `connectDevice()` → status div, same id/classes/children | Remove the second connection path. Only connection controls change tag. |
| `index.html:178` | SDK only → SDK then toolkit, both v0.5.0 CDN | Use the SDK toolkit UI and objects. No additional runtime library. |
| `sketch.js:66-74` | standalone devices → toolkit slots, explicit old mode/options | Connection construction only. Existing `devices` alias is preserved. |
| `sketch.js:78-89` | no toolkit adaptation → label, unsupported-browser disable, pre-connect notification selection | Connection UI only; does not intercept sensor callbacks. |
| `sketch.js:120-127` | mapping after page-owned begin → notification-start mapping; connection error/disconnect state | Same mapping functions and sensor data consumers. |
| base `sketch.js:196-222` | page-owned `connectDevice()` → removed | All normal ORPHE connection/disconnection belongs to toolkit. |
| `toolkit.css` | absent → local connection UI fitting | 44 px keyboard-operable switch; existing page theme; hide toolkit ancillary controls the page did not previously expose. |
| `guide.json` | absent → short bilingual connection guide | Shell help, existing capabilities only. |
| `scripts/replay/drivers/SENSOR-DASHBOARD.json` | absent → mixed CORE/INSOLE driver | Base setup clicks old buttons; head setup clicks toolkit switches. All sensor scenarios/probes/actions match. |

No result hook: this is a continuous dashboard, not a game with an end state. README, FW fields and shared code were not changed.

## Evidence

- Unmodified-page driver run: `.replay-out/run-2026-12-12T09-56-08-924Z/SENSOR-DASHBOARD/`. Initial assertion incorrectly required both feet to be rotated at the same walking instant; fixed to require both quaternions and a rotated foot. No page behavior was changed to satisfy it.
- Unmodified self-check: `.replay-out/self-check-1797069422647/summary.json` — exact probes and raw writes PASS.
- Scenario: CORE + INSOLE, 2.4 seconds of walking, CORE reset at 1.8 seconds. Probes include every displayed sensor number and status value, timestamps/packet numbers, quaternion inputs used by the shoe renderer, side mapping and reset bytes. No sensor callback is replaced.
- Before screenshots: `.shots/SENSOR-DASHBOARD-before-{desktop.png,mobile.png,full.jpg}`; opened and reviewed at 1440×900 and 390×844.
- No-device baseline logs: p5 reserved WEBGL warning and bridge-root favicon 404. Replay has no unexpected errors.

## Guard scope and waiver request

`node scripts/guard/guard.mjs --base origin/develop SENSOR-DASHBOARD` exits 2 with `Unknown example`: the CLI only accepts the old 29-page inventory. Shared guard files were not changed. The same exported `guardScripts`, `guardDOM`, `guardAssets` functions were invoked directly with `gitSnapshot(origin/develop)` / `diskSnapshot(cwd)` / `applyAllow(..., [])`. Full output: `.replay-out/dashboard-guard.json`.

Expected differences: scripts (toolkit CDN + connection adapter), DOM (only the two removed connection buttons), assets (only the explicitly requested v0.5.0 toolkit URL). No removed local assets or renamed sensor selectors.

## Toolkit API gaps / scope choices

- CoreToolkit has no mode-setting method for the disconnected switch; this page follows the toolkit source's `notification` attribute read in `toggleCoreModule`, setting it during capture before the toolkit's change handler. It does not touch private maps or SDK methods.
- Toolkit ancillary Bootstrap/icon controls are hidden, because this page has no Bootstrap/icon dependency and did not expose those settings before. Existing notification, side selection and Reset Attitude remain usable. No new framework or duplicated settings implementation was added.
- Public SDK sources used: `src/toolkit/{core-toolkit,insole-toolkit,entry}.ts`, `src/session/insole-toolkit-session.ts`, `src/profiles/{core,insole}.ts`, plus this repository's `assets/js/device-slot.js` and original README/sketch. Context7 had no matching SDK documentation; repository source and the pinned CDN in the actual replay are the evidence.

## Three-minute physical-device checklist

1. (0:00–0:45) Open with `?slot0=core&slot1=insole`. Set CORE to STEP_ANALYSIS_AND_SENSOR_VALUES. Use each toolkit switch to connect one CORE and one INSOLE. Confirm both statuses and left/right assignment.
2. (0:45–1:30) Tilt each sensor independently. Confirm the corresponding shoe rotates and its acceleration/rotation numbers update. Apply and release pressure to INSOLE: its six pressure values must respond. Walk with CORE as normally used and confirm its existing gait/stride fields update.
3. (1:30–2:00) Use Reset Attitude on CORE. Confirm it remains connected and orientation resets as on the previous page. Select another side and verify the same device's display follows that selection.
4. (2:00–2:45) Switch both off: status must clear. Switch on again and repeat a small tilt. Also cancel one chooser attempt and retry via the same switch.
5. (2:45–3:00) Record actual model, FW, tester, date and observed differences. Do not mark either FW verified from this replay.

TODO(owner): carry out the checklist and provide the actual tested FW (or intended test FW), tester and date. No FW fields were filled. Approve exact file waivers only after reviewing the diff. Extend the guard CLI inventory in its owning session if these pages should be supported.

## Final verdict

`REPLAY_BRIDGE=http://127.0.0.1:4300 node scripts/replay/compare.mjs --base origin/develop SENSOR-DASHBOARD`: PASS, no probe differences and no Bluetooth-write differences. Evidence: `.replay-out/compare-1797069540951/summary.json`. Writes remain CORE info `[1,0,100,0,0,0,0,3,3]`, each device's seven-byte DATE_TIME, INSOLE streaming `[13,4]`, CORE reset `[3]`. No toolkit-only extra writes to justify against a reference page.

After screenshots: `.shots/SENSOR-DASHBOARD-after-{desktop.png,mobile.png,full.jpg}` and comparison `current/SENSOR-DASHBOARD-1600.png` / `SENSOR-DASHBOARD-mobile.png`, all opened for review. Web Bluetooth explicitly absent: both switches disabled, Japanese browser guidance visible, 390 px viewport / 390 px scroll width. Existing black dashboard theme and shoe renderer retained; dock shell does not overlap the header. Only baseline p5 warning/favicon 404 in the no-device render; no replay errors.

| Guard (direct exported functions) | Result | Reviewed scope |
|---|---|---|
| scripts | FAIL, 2 | toolkit CDN; connection adapter |
| dom | FAIL, 2 | old connection buttons become read-only statuses |
| assets | FAIL, 1 | requested toolkit v0.5.0 CDN only |

Proposed `allow.json` entries (not installed; owner review required):

```json
[
  {
    "example": "SENSOR-DASHBOARD",
    "file": "SENSOR-DASHBOARD/index.html",
    "reason": "Replace only the two connection controls with toolkit switches; retain status children; add pinned toolkit CDN and dock shell. Reviewed mixed-device replay is identical.",
    "hash-of-diff": "e53d42e7bd1097e5c1bc2173875ad65021965c90fae175f98731739bd79640db"
  },
  {
    "example": "SENSOR-DASHBOARD",
    "file": "SENSOR-DASHBOARD/sketch.js",
    "reason": "Use toolkit device-slot objects and connection lifecycle; remove page-owned begin/reset path; keep all sensor consumers, drawing and Reset Attitude unchanged. Exact replay probes and writes match.",
    "hash-of-diff": "0320310e3b432eecec45dc8794157759ca7e76c7364c4372cd19e75b949258dc"
  }
]
```

Visual review caught InsoleToolkit settings appended to body (outside the slot host). Final CSS hides those optional settings too and lets the retained status panel grow to fit its three lines. Final confirmation: `.shots/SENSOR-DASHBOARD-final-{full.jpg,mobile.png}`; no sensor script change followed the passing comparison.

Final static checks: `node scripts/check-syntax.mjs` PASS (351 scripts), `node scripts/check-links.mjs` PASS, and owned-file `git diff --check` PASS. Final direct guard hashes/counts are in `.replay-out/owned-final-guards.json`; the waiver text above matches those final file hashes. No commit, push, branch creation, PR, shared-file edit or README change was performed by this session.

## Task M — post-merge verification

This section supersedes earlier pending guard / verification notes; firmware and physical-device validation remain unverified.

- Replay `SENSOR-DASHBOARD` against `origin/develop`: **equal**. Evidence: `.replay-out/compare-1797073088204/summary.json`.
- Guard: not selectable: absent from the guard CLI inventory; no waiver added. Full post-merge diagnostics: `.preview/guard-final.log`. Japanese reasons are in `scripts/guard/allow.json`.
- Static syntax, links and site-kit checks pass. Final logs: `.preview/check-*-final.log`.
- Conflict resolved in `sketch.js`: retained toolkit connection and renewal measure-start hook, once per connection. `.preview/sensor-hook.json` observes one CORE and one INSOLE event, with mode only. Added empty favicon in `index.html` to avoid the unrelated origin-root 404.
- Visually reviewed 1440×900 and 390×844: `.shots/mig-SENSOR-DASHBOARD-after.png`, `.shots/mig-SENSOR-DASHBOARD-mobile.png`; live public before image: `.shots/mig-SENSOR-DASHBOARD-before.png`. Reduced full-page captures are also saved.
- Exactly one feedback entry point at both viewports. No new horizontal document overflow. UI measurements and complete logs: `.preview/view-SENSOR-DASHBOARD.json`.
- Final local renders have zero console errors. Public before captures may retain the existing favicon 404; their logs are separate.
- With Bluetooth absent, the page explains the supported browsers and disables/hides connection controls. Keyboard Enter/Escape and restored focus pass for feedback and guide. Evidence: `.preview/ui-SENSOR-DASHBOARD.json`. No feedback was submitted.
- No production page was restored. The existing three-minute physical-device checklist remains the owner handoff; supply the actual or planned FW, device, tester and date before recording any hardware result.

## 2026-12-12 — connection regression checks

初回の既定をCOREにし、CORE / INSOLE選択に見えるラベルを追加。接続済み表示は通知開始後に限定し、開始失敗時の表示を解除しました。センサー値・描画・左右割当処理は保持しています。

以下はWeb Bluetoothの模擬入力です。実機・FWの動作確認ではありません。以前の「すべてPASS」という記述より、この表と残件を優先してください。

| State | 1: 種別 | 2: 自動chooserなし | 3: 同名/重複 | 4: 受信 | 5: 再接続 | 6: 取消 | 7: 非対応 |
|---|---|---|---|---|---|---|---|
| base | FAIL | PASS | FAIL | NOT RUN | PASS | FAIL | FAIL |
| before | FAIL | PASS | FAIL | NOT RUN | PASS | PASS | PASS |
| current | FAIL | PASS | FAIL | PASS | PASS | PASS | PASS |
| adopt | FAIL | PASS | FAIL | PASS | PASS | PASS | PASS |

Stateはbase=origin/develop、before=この作業開始時HEAD、current=このworktree、adopt=読み取り専用ex-adoptです。NOT RUNは比較状態で全ケースを再実行していない、またはハンドラーを観測できない項目です。N/Aは該当するスロット・操作・表示がない項目です。PASSの範囲・入力モード・各失敗の根拠は全ケース表（ローカルのみ: `.preview/dt-connect-matrix.md`）を参照してください。

- 接続/再接続/取消: JSON（ローカルのみ: `.preview/dt-connect/current/SENSOR-DASHBOARD-lifecycle-core-CR-3.json`）。同一1.2秒入力でハンドラー回数を比較。
- load/reload・checked switchを伴うpersisted pageshowの模擬・重複・Bluetoothなし: JSON（ローカルのみ: `.preview/dt-connect/current-edge/SENSOR-DASHBOARD-edge-core-CR-3.json`）。ネイティブbfcacheや実タブ間共有の検証ではありません。
- 形式/モード: JSON（ローカルのみ: `.preview/dt-connect/current-formats/SENSOR-DASHBOARD-formats-core-CR-3.json`）。INSOLEのファイル名末尾CR-3はCLI既定値で、INSOLEの入力はkind=insole/INS-SIM-1です。
- 結果・前後証拠・標準チェック・画面確認: dt-connect-findings.md（ローカルのみ: `.preview/dt-connect-findings.md`）。
- SDKの重複ガードは名前ではなくobject/idを比較。同名の別端末は接続できます。2スロットのページでは、日本語の明確な重複理由が不足しています。SDK修正候補（ローカルのみ: `.preview/dt-connect-sdk.patch`）は未適用・未ビルドです。

TODO(owner): 指定されたCORE 3.0/CR-3とCORE 2.0/CR-2、使用予定のINSOLE/FWで実機確認し、確認者・日付・実際のFWを知らせてください。タブ共有・実bfcache・誤った種別の選択も確認対象です。対応FWと動作確認済みFWは記入していません。
