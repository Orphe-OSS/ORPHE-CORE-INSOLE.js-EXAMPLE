# quaternion-validation toolkit migration

Status: migrated. Before/after replay PASS, including all five diagnostic flows, both saved report contents and all 20 raw writes. Real-device validation remains pending.

## Files and scope

- `index.html`: retains the existing console layout; replaces connect0/connect1/disconnectAll with two InsoleToolkit slots. Adds the v0.5.0 toolkit tag after the unchanged SDK tag, existing local Bootstrap bundle for settings, and shell CSS/script in dock mode. The dock avoids a second header. Adds bilingual connection instructions, browser notices and guide access; existing diagnostic labels remain unchanged.
- `app.js`: builds two public toolkit slots and aliases `devices = insoles`. Toolkit owns selection, duplicate-device protection, connection and reconnection. Public device events and `getInsoleToolkitSession(...).addStateListener(...)` feed the existing connection status/initialization. Test-time connection locks remain. Simulator mode still uses the SDK's stand preset, now through the toolkit.
- `toolkit.css`: scoped styling for the toolkit and its settings dialog, using the console's existing colors. No global Bootstrap stylesheet or new font/library is added. The JS bundle already exists in the repository and is unchanged.
- `guide.json`: Japanese/English connection workflow, diagnostic explanation and recovery notes, sourced from the existing page/README.
- `scripts/replay/drivers/quaternion-validation.json`: new driver written and run against the unmodified page first. After migration, only current connection selectors differ from `setupBase`.
- `scripts/replay/scenarios/quaternion-validation-motion.json`: 34-second, two-INSOLE synthetic yaw input for the real page's diagnostics. This is a test fixture, not physical-device evidence.
- `metrics.js`, `style.css`, README and all firmware/creation fields are unchanged. No result hook: this is a diagnostic utility, not a finished play.

Facts come from the original quaternion-validation README/index/app/metrics, and the supplied SDK's `src/toolkit/insole-toolkit.ts`, `src/toolkit/insole-toolkit-session.ts`, `src/toolkit/entry.ts`, `src/profiles/insole.ts`, `src/protocol/pressure-calibration.ts`, `src/protocol/datetime.ts`, and `src/device/time-sync.ts`. The published v0.5.0 toolkit was also inspected. No unreleased SDK is loaded by the page.

## Every script change

Base: origin/develop `76ba953793dbe8ba704b8e037a21654984b57887`. Line numbers below refer to the current files.

| File:line | Before → after | Why / retained behavior |
|---|---|---|
| index.html:13 | no shell → deferred example-shell, dock | Guide and environment UI without replacing the existing header. |
| index.html:234 | SDK only → same SDK plus v0.5.0 toolkit | Required public connection entry. |
| index.html:235 | no Bootstrap JS → existing local bundle | SDK settings modal support; no shared asset edits. |
| app.js:1 | constructor globals → toolkit globals | Declaration comment follows actual public APIs. |
| app.js:13–30 | createDevice/new OrpheCoreInsole/createInsoleSimulator → two buildInsoleToolkit calls, devices=insoles | Same two INSOLEs, realtime SENSOR_VALUES, streamingMode 4, real-device reconnect/forced chooser, stand simulator. Build precedes alias because simulator mode replaces public slots. Bluetooth notice applies only to hardware mode. |
| app.js:151–176 | constructor event handlers → public event subscribers; early onConnect flag removed | Ready state now waits for the toolkit's completed notification setup. Deliberate switch-off moves the former disconnectAll cleanup to the disconnected slot; the other slot remains active. Existing reconnect/error handlers remain. |
| app.js:213–241 | direct begin and transport.device duplicate comparison → public session ready listener + completeConnection | Toolkit owns selection and duplicate protection. Existing readDeviceInformation, live-state reset, success/error display and automatic smoke scheduling remain. Small in-flight flag prevents duplicate finalization. No toolkit internals are accessed. |
| app.js:243–258 | old connect button text/disabled state → toolkit switch disabled state and UI inert during a test | Retains the existing busy lock, including settings while measurements run. Existing connected card/detail values stay unchanged. |
| app.js:622–641 | updateControls toggles disconnectAll → that one line removed | Disconnect is now the toolkit switch; all diagnostic control conditions remain. |
| app.js:783 | three old connection listeners → removed | No parallel page-level connection path. All diagnostic/download listeners remain. |
| app.js:823–827 | simulator calls connectDevice twice → clicks toolkit switches | Same 200ms automatic startup and stand preset, through the single connection path. |

Exact source comparisons PASS for: live-state accumulation helpers; every sensor callback; CsvStreamLogger and all test start/finish/evaluation/mode commands; rendering and JSON/Markdown export. `metrics.js`, `style.css` and README are byte-identical to origin/develop. Raw mode-3/mode-4 commands still use `devices[id].commands`, the toolkit's public SDK device.

## Replay evidence

Commands use `REPLAY_BRIDGE=http://127.0.0.1:4300`.

| Check | Verdict | Artifact |
|---|---|---|
| `node scripts/replay/run.mjs quaternion-validation` before migration | PASS | `.replay-out/run-2026-12-12T10-12-00-869Z/quaternion-validation` |
| `node scripts/replay/self-check.mjs quaternion-validation` before migration | PASS, exact reproducibility | `.replay-out/self-check-1797070341717` |
| `node scripts/replay/compare.mjs --base origin/develop quaternion-validation` | PASS, exact probes and writes | `.replay-out/compare-1797070440779` |

The driver reaches automatic 10-second smoke, a six-second static test, rotation on both slots, five-second mode-3 regression and short walk recording. It observes visible rows, elapsed/run titles, result rows and actual JSON/Markdown Blob contents. The latter are identical (27,701 / 3,028 characters in the baseline). No app-private values, sensor callbacks or result rows are fabricated. `URL.createObjectURL` instrumentation preserves the original download call and only records its Blob.

Final live rows show both LIVE, mode 4, 99.5 Hz, norms approximately 1.000036 / 1.000013 and zero fixture loss. Mode-3 results have 1,000 pressure samples and zero quaternion samples per slot at 200.0 Hz. The fixture's rotation result is WARN because the synthetic yaw does not match the physical 90-degree target; this is equal before/after and is not a hardware accuracy claim. All five result rows and both full report contents match. Replay logs/errors: none. File System Access CSV selection/writing and long-duration drift are not exercised.

## Write audit

**Differing writes: none**, including replay clock values. Exactly 20 writes occur on both sides:

| Device / replay time / clock | Characteristic | Bytes (decimal) | Meaning |
|---|---|---|---|
| 0 / setup / 200 | DEVICE_INFORMATION (`info`) | `[13,4]` | Opcode 0x0d, streaming mode 4. |
| 0 / setup / 200 | `info` | `[16,0,0]`, `[16,0,1]`, `[16,0,2]`, `[16,0,3]`, `[16,0,4]`, `[16,0,5]` | Six pressure-calibration requests (opcode 0x10, channel 0–5). |
| 0 / setup / 200 | DATE_TIME (`time`) | `[24,1,1,9,0,0,20]` | Automatic begin clock synchronization. |
| 1 / setup / 1200 | `info` | `[13,4]` and the same six calibration requests above | Same INSOLE initialization for slot 1. |
| 1 / setup / 1200 | `time` | `[24,1,1,9,0,1,20]` | Slot 1 automatic clock synchronization. |
| 0 and 1 / 24000 / 26200 | `info` | `[13,3]` each | Existing diagnostic switches to mode 3. |
| 0 and 1 / 29700 / 31900 | `info` | `[13,4]` each | Existing diagnostic restores mode 4. |

Sources: SDK `profiles/insole.ts` begin/setDataStreamingMode, `protocol/pressure-calibration.ts` encodePressureCalibrationRequest, and datetime/time-sync modules. Dates/revisions/firmware in replay are fixtures only.

Reference run: `node scripts/replay/run.mjs VISUALIZE` PASS, `.replay-out/run-2026-12-12T10-15-20-097Z/VISUALIZE`. Its INSOLE slot sends `[13,4]`, all six `[16,0,channel]` requests and the same seven-byte time command shape (`[24,1,1,9,0,1,10]`, its own setup clock 1100). This is a current-working-tree reference; VISUALIZE is owned by another concurrent session. CORETOOLKIT-STARTER was separately run for the CORE pages. There are no differing writes requiring a new exception.

## Guards and proposed waivers

The requested CLI command `node scripts/guard/guard.mjs --base origin/develop quaternion-validation` exits 2: `Unknown example`. The CLI is restricted to the older example inventory. Without changing shared files, the same exported guard functions were run directly:

```js
import {diskSnapshot, gitSnapshot, applyAllow} from './scripts/guard/common.mjs';
import {guardScripts} from './scripts/guard/scripts.mjs';
import {guardDOM} from './scripts/guard/dom.mjs';
import {guardAssets, guardSharedAssets} from './scripts/guard/assets.mjs';
const base = gitSnapshot(process.cwd(), 'origin/develop');
const head = diskSnapshot(process.cwd()), example = 'quaternion-validation';
for (const check of [guardScripts, guardDOM, guardAssets])
  console.log(applyAllow(check(base, head, example, {includeShared:false}), [], base, head));
console.log(applyAllow(guardSharedAssets(base, head, [example]), [], base, head));
```

Run the snippet with `node --input-type=module`. Result:

| scripts | DOM | assets | shared assets |
|---|---|---|---|
| FAIL (4) | FAIL (7) | FAIL (1) | PASS |

Scripts: toolkit and existing Bootstrap tags, connection changes in app.js, and the newly reached unchanged Bootstrap file. DOM: three removed connection button IDs plus their three button contracts; one fail-closed dynamic-selector review. The existing connectCard/connectDetail and dynamically rendered live/result IDs remain and are observed by the driver. Assets: required toolkit CDN URL only. These are disclosed exceptions, not an automatic guard PASS. No allowlist was changed.

Proposed entries after orchestrator review:

```json
[
  {
    "example": "quaternion-validation",
    "file": "quaternion-validation/index.html",
    "reason": "Approve replacing only connect0/connect1/disconnectAll with two public InsoleToolkit switches; retain diagnostic DOM, existing console design and SDK version; add required v0.5.0 toolkit and existing Bootstrap bundle, bilingual connection guide and dock shell. Review dynamic selectors against exact replay DOM probes.",
    "hash-of-diff": "fb377c3a9be0ff6bb86b3f63c0f8677b95f9f9cdf2e5c6a9913acd7718a5fd0f"
  },
  {
    "example": "quaternion-validation",
    "file": "quaternion-validation/app.js",
    "reason": "Approve toolkit slot construction/alias, public session/event lifecycle and single-switch cleanup/locking; preserve all sensor accumulation, diagnostic algorithms, raw mode commands, CSV code and report exports. Five workflows, report bytes and all 20 writes are identical in base/head replay.",
    "hash-of-diff": "220f29b6ef5450270d9171df8004a53a9da95d9a5d9796a48d22445fcccee3ee"
  },
  {
    "example": "quaternion-validation",
    "file": "assets/js/bootstrap.bundle.min.js",
    "reason": "Existing unchanged local Bootstrap bundle is newly reached only for toolkit settings modal behavior; no shared file mutation or downloaded dependency.",
    "hash-of-diff": "ef9cbd6e35807ae80b5e0f97db5e1d4a2927f6457a440cdea68fca59d0745e43"
  }
]
```

## Screenshots and browser checks

- Before: `.shots/quaternion-validation-before-{desktop,mobile}.png`, `-full.jpg`, at 1440×900 and 390×844, inspected before editing.
- After: `.shots/quaternion-validation-after-{desktop,mobile}.png`, `-full.jpg`, `-en.png`, `-guide.png`, inspected at the same sizes. No horizontal document overflow. Dock shell does not collide with the original header. English applies to new connection instructions and guide; the existing diagnostic console remains Japanese to preserve the new page's current presentation and generated content.
- `.shots/quaternion-validation-simulator.png`, `-toolkit-settings.png`: real SDK `?sim=1` (not the replay transport), two LIVE streams, automatic smoke PASS, settings opens at mode 4 and closes with Escape; switching both off returns 接続待ち. Logs empty.
- `.shots/quaternion-validation-unsupported-360.png`, `-zoom200.png`: absent Web Bluetooth hides hardware connection slots and explains supported browsers; no overflow at 360px or 200% CSS zoom. Guide focus returns to its opener on Escape. CSS zoom is a stress check, not native-browser zoom certification; fixed dock buttons can overlap the page's status badge at that zoom.
- All final quaternion bridge runs have empty logs. Full repository `node scripts/check-syntax.mjs` PASS (378 scripts), `node scripts/check-links.mjs` PASS. Original metrics/style/README and the consumer source ranges described above compare byte-for-byte equal.

## Toolkit API gaps and limits

No blocking public API gap. Public `insoles`, builder, session listener, device events and commands cover selection, completion, simulator and mode changes. No second ORPHE connection path remains.

v0.5.0 toolkit settings/battery icon spans are not fully keyboard reachable; generated settings heading IDs repeat between slots. Fixing SDK markup is outside this scope. New connection rows, guide buttons and modal controls have visible focus/touch sizing, but the existing diagnostic console's small controls and Japanese-only generated output were not redesigned. Hardware radio, duplicate physical selection, real reconnect, calibration, CSV filesystem dialogs, and long-duration accuracy remain unverified.

## Three-minute owner check

1. (0:00–0:45) Open hardware mode in a supported browser, with two distinct INSOLEs. Connect INSOLE 01 then 02 using the toolkit switches. Confirm both LIVE, mode 4, and the automatic ten-second result; gently tilt each separately and check its corresponding quaternion/yaw changes.
2. (0:45–1:30) After smoke ends, start the existing rotation test on both slots. Rotate each as directed by the page, finish the test, and check that both result rows and live values respond. Judge the real result rather than expecting the fixture's WARN/PASS.
3. (1:30–2:15) Set the mode-3 regression duration to five seconds and run it. Confirm pressure continues while quaternion stops, then both return to mode 4 and live quaternion values resume. Connection/settings controls must remain locked during the test.
4. (2:15–3:00) Save JSON and Markdown and inspect the new results. Turn one switch off: that slot must show disconnected while the other continues. Reconnect and confirm fresh values. Record the actual firmware, devices, tester/date and any failure; no validation record is filled automatically.

TODO(owner): run the physical checklist and supply supported/tested firmware; review waiver entries; decide whether the existing `v1.2.1` console eyebrow and exported `sdkVersion:'1.2.1'` should be reconciled with the actual v0.5.0 CDN. Those pre-existing version strings were left unchanged to keep report output identical. The guard owner should decide whether to include modern examples in its CLI inventory. Update legacy README connection-button wording in the documentation lane without inventing FW data.

## Task M — post-merge verification

This section supersedes earlier pending guard / verification notes; firmware and physical-device validation remain unverified.

- Replay `quaternion-validation` against `origin/develop`: **equal**. Evidence: `.replay-out/compare-1797073126686/summary.json`.
- Guard: not selectable: absent from the guard CLI inventory; no waiver added. Full post-merge diagnostics: `.preview/guard-final.log`. Japanese reasons are in `scripts/guard/allow.json`.
- Static syntax, links and site-kit checks pass. Final logs: `.preview/check-*-final.log`.
- Visually reviewed 1440×900 and 390×844: `.shots/mig-quaternion-validation-after.png`, `.shots/mig-quaternion-validation-mobile.png`; live public before image: `.shots/mig-quaternion-validation-before.png`. Reduced full-page captures are also saved.
- Exactly one feedback entry point at both viewports. No new horizontal document overflow. UI measurements and complete logs: `.preview/view-quaternion-validation.json`.
- Final local renders have zero console errors. Public before captures may retain the existing favicon 404; their logs are separate.
- With Bluetooth absent, the page explains the supported browsers and disables/hides connection controls. Keyboard Enter/Escape and restored focus pass for feedback and guide. Evidence: `.preview/ui-quaternion-validation.json`. No feedback was submitted.
- No production page was restored. The existing three-minute physical-device checklist remains the owner handoff; supply the actual or planned FW, device, tester and date before recording any hardware result.

## 2026-12-12 — connection regression checks

useSharedBridge: falseを明示。既存の自動スモーク試験・計測・シミュレータ動作は保持しています。再接続検証は、自動試験によるスイッチ無効化の終了を待って行いました。

以下はWeb Bluetoothの模擬入力です。実機・FWの動作確認ではありません。以前の「すべてPASS」という記述より、この表と残件を優先してください。

| State | 1: 種別 | 2: 自動chooserなし | 3: 同名/重複 | 4: 受信 | 5: 再接続 | 6: 取消 | 7: 非対応 |
|---|---|---|---|---|---|---|---|
| base | PASS | PASS | FAIL | NOT RUN | N/A | PASS | FAIL |
| before | PASS | PASS | FAIL | NOT RUN | PASS | PASS | PASS |
| current | PASS | PASS | FAIL | PASS | PASS | PASS | PASS |
| adopt | PASS | PASS | FAIL | NOT RUN | PASS | PASS | PASS |

Stateはbase=origin/develop、before=この作業開始時HEAD、current=このworktree、adopt=読み取り専用ex-adoptです。NOT RUNは比較状態で全ケースを再実行していない、またはハンドラーを観測できない項目です。N/Aは該当するスロット・操作・表示がない項目です。PASSの範囲・入力モード・各失敗の根拠は全ケース表（ローカルのみ: `.preview/dt-connect-matrix.md`）を参照してください。

- 接続/再接続/取消: JSON（ローカルのみ: `.preview/dt-connect/current/quaternion-validation-lifecycle-insole-CR-3.json`）。同一1.2秒入力でハンドラー回数を比較。
- load/reload・checked switchを伴うpersisted pageshowの模擬・重複・Bluetoothなし: JSON（ローカルのみ: `.preview/dt-connect/current-edge/quaternion-validation-edge-insole-CR-3.json`）。ネイティブbfcacheや実タブ間共有の検証ではありません。
- 形式/モード: JSON（ローカルのみ: `.preview/dt-connect/current-formats/quaternion-validation-formats-insole-CR-3.json`）。INSOLEのファイル名末尾CR-3はCLI既定値で、INSOLEの入力はkind=insole/INS-SIM-1です。
- 結果・前後証拠・標準チェック・画面確認: dt-connect-findings.md（ローカルのみ: `.preview/dt-connect-findings.md`）。
- SDKの重複ガードは名前ではなくobject/idを比較。同名の別端末は接続できます。2スロットのページでは、日本語の明確な重複理由が不足しています。SDK修正候補（ローカルのみ: `.preview/dt-connect-sdk.patch`）は未適用・未ビルドです。

TODO(owner): 指定されたCORE 3.0/CR-3とCORE 2.0/CR-2、使用予定のINSOLE/FWで実機確認し、確認者・日付・実際のFWを知らせてください。タブ共有・実bfcache・誤った種別の選択も確認対象です。対応FWと動作確認済みFWは記入していません。
