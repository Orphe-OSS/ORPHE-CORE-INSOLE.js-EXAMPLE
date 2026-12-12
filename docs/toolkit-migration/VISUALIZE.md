# VISUALIZE — already uses Toolkit; presentation update

Status: already migrated at baseline; presentation complete and replay verified. The task classified this page as custom-connect, but both the starting worktree and `origin/develop` already use `buildDeviceSlot(..., { toolkit:true })`. `assets/js/device-slot.js` returns `window.cores[id]` / `window.insoles[id]` and invokes `buildCoreToolkit` / `buildInsoleToolkit`. There is no page-owned ORPHE constructor, begin/stop handler, or parallel connection control to migrate. Retain this existing shared adapter; do not duplicate it locally.

## Sources and unchanged behavior

- `VISUALIZE/sketch.js:171–181`: both slots use Toolkit; CORE `SENSOR_VALUES` with autoReconnect, INSOLE streaming mode 4 with autoReconnect. `README.md` documents these modes and mixed devices.
- `assets/js/device-slot.js:createDevice/buildDeviceSlot`: toolkit-owned devices, selectors, query/localStorage type choice, page reload and locking behavior. Read only in this task.
- `sketch.js:sideOf/updatePanelOrderWhenReady`: device-side settings choose panel order. `ChartFeed`, `HISTORY=100`, `RENDER_INTERVAL_MS=33` and all sample subscriptions are retained.
- SDK read-only `src/toolkit/{entry,core-toolkit,insole-toolkit}.ts`: toolkit globals and device ownership. Existing `gait-report/app.js:installDevice` independently confirms the public InsoleToolkit usage.
- LP tokens are inherited from `assets/css/example-shell.css`; reference `lp/core/css/landing.css` was read.

No game end state exists: this is a continuous chart monitor, so no result hook is appropriate. README creation/FW information is untouched.

## TODO(owner)

- Supply actual firmware/device/confirmer/date after the checklist. Which firmware will be used? CORE-only testing does not validate the INSOLE pressure or mixed-device paths.

## File-by-file changes / script change table

| File:line | Before → after | Scope |
|---|---|---|
| `index.html:16–19` | No shell → shell CSS/deferred JS and local `shell.css`; existing ORPHE logo used as favicon | Presentation-only sanctioned tags; favicon removes the baseline `/favicon.ico` 404. |
| `index.html:32–110` | Unexplained chart list → bilingual intro, guide action, unsupported-browser/status slot, labelled Toolkit controls, chart captions and reading notes | Existing IDs/classes/tags and all canvas elements retained. Each chart has a frame; original column width remains unchanged. |
| `shell.css` | New | Local spacing, typography, 44px connection selectors, focus, caption surfaces. Actual canvas background stays original `#212529` so the existing white data series remains visible. |
| `guide.json` | New | JA/EN needs, controls, cancellation/retry, no-device state, normalized/angle/raw-pressure explanations with source pointers. |
| `sketch.js` and every existing script tag | Existing → unchanged | No connection, input, chart, side-order, timing or subscription code change. `git diff origin/develop -- VISUALIZE/sketch.js` is empty. |
| Existing driver/scenario | Existing → unchanged | `setupBase` is not necessary because both versions already connect with Toolkit switches. |

## Guard and waiver

`node scripts/guard/guard.mjs --base origin/develop VISUALIZE`: **Scripts PASS / DOM PASS / Assets PASS / Shared assets PASS**. No waiver entry is needed; do not add one to `allow.json` for this page.

## Three-minute real-device checklist

1. **0:00–0:45 — connect.** Open `VISUALIZE/?slot0=core&slot1=insole` over HTTPS in a supported browser. Connect CORE in 01 and INSOLE in 02. Cancel one chooser first and verify you can retry. Empty plots must not be interpreted as zeros.
2. **0:45–1:30 — motion.** Hold the CORE still, then tilt it slowly and return it. The acceleration, gyro, quaternion and Euler lines must update as before. The CORE column must have no pressure chart.
3. **1:30–2:15 — pressure/side.** With the INSOLE safely in hand or used in its intended footwear, gently change pressure and orientation. All six pressure channels must receive values; confirm the panel order follows the actual left/right device settings. Do not infer the side from 01/02 alone.
4. **2:15–3:00 — retry.** Disconnect/reconnect one slot; its charts must resume while the other keeps running. Turn both switches off. Record actual FW, browser, device(s), confirmer/date and observations. If no INSOLE is available, record that path as untested.

## Limitations / toolkit API gaps

- No blocking toolkit API gap: this page already uses the SDK toolkit correctly.
- Existing Chart.js axis/legend text is low-contrast and small on the original dark plot. New external captions have readable contrast, but fixing canvas font/colors would change drawing code and is outside this task. A white plot surface would hide the existing white series, so it was not applied to the plot itself.
- Toolkit settings/battery icon spans and the shared type-selector's Japanese confirmation text are SDK/shared UI limitations. No shared code was changed.
- No claims of Bluetooth radio, physical pressure calibration, firmware compatibility or device-browser validation are made from replay.

## Screenshots and presentation checks

Before: `.shots/VISUALIZE-before-desktop.png` (1440×900), `VISUALIZE-before-mobile.png` (390×844 fresh load), `VISUALIZE-before-full.jpg` (0.4 full page). All opened. Baseline ordinary render logs contain only `/favicon.ico` 404; replay itself has no errors.

After: `.shots/VISUALIZE-after-desktop.png`, `VISUALIZE-after-mobile.png` (fresh load), `VISUALIZE-after-full.jpg`, `VISUALIZE-after-en.png`, `VISUALIZE-after-guide-mobile.png`, `VISUALIZE-after-360.png`. All opened, plus connected desktop replay. No horizontal overflow at 1440/390/360; guide Tab/Escape closes and returns focus to its opener. Bridge logs empty. Visible desktop canvases remain 568×284 (the hidden, unused CORE pressure canvas retains its default 300×150). Original plot colors are preserved, as described above.

## Replay and write verdict

- Before exact self-check: PASS, `.replay-out/self-check-1797069673591/`.
- After exact self-check: PASS, `.replay-out/self-check-1797069858054/`.
- `REPLAY_BRIDGE=http://127.0.0.1:4300 node scripts/replay/compare.mjs --base origin/develop VISUALIZE`: **PASS**, `.replay-out/compare-1797069856769/summary.json` / `index.html`.
- Existing mixed CORE + INSOLE driver is unchanged. At 1800 ms chart sample counts are CORE 360 / INSOLE 180, and at 6000 ms CORE 1200 / INSOLE 600. Last acceleration samples and all six latest pressure values match exactly. Both driving assertions pass. Both runs have zero errors/unsupported writes.
- **Every write difference: none**, including raw DATE_TIME and setup clock. Ordered handshake: CORE info `[1,0,100,0,0,0,0,3,3]`, time `[24,1,1,9,0,0,60]`; INSOLE info `[13,4]`, six calibration requests `[16,0,0]` through `[16,0,5]`, time `[24,1,1,9,0,1,10]`. SDK sources: `profiles/core.ts:begin`, `profiles/insole.ts:begin/setStreamingMode`, `protocol/pressure-calibration.ts`, `device/time-sync.ts`. The baseline itself is an existing Toolkit page and sends these identical writes; no handshake waiver is needed.

Forced missing Web Bluetooth: connection-only wrappers hidden and browser guidance visible, chart frames/guide remain available, no console errors. Opened `.shots/VISUALIZE-after-no-bluetooth.png` and `VISUALIZE-after-zoom200.png` (CSS 200% zoom); no page-wide overflow, but the shared shell header clips its title/chips vertically in this CSS-zoom emulation. Shared shell CSS is outside ownership; report this for its owner. Actual browser zoom remains unverified (its media-query behavior differs). Report: `.shots/visualize-access.json`. These are Chrome emulations, not Safari/Firefox or physical-browser validation.

## Task M — post-merge verification

This section supersedes earlier pending guard / verification notes; firmware and physical-device validation remain unverified.

- Replay `VISUALIZE` against `origin/develop`: **equal**. Evidence: `.replay-out/compare-1797073107456/summary.json`.
- Guard: PASS without a waiver. Full post-merge diagnostics: `.preview/guard-final.log`. Japanese reasons are in `scripts/guard/allow.json`.
- Static syntax, links and site-kit checks pass. Final logs: `.preview/check-*-final.log`.
- `shell.css` hides only the duplicate feedback button in the shared footer. The stack header remains the single entry point; shared shell source is untouched. A shared-shell follow-up can centralize this policy.
- Visually reviewed 1440×900 and 390×844: `.shots/mig-VISUALIZE-after.png`, `.shots/mig-VISUALIZE-mobile.png`; live public before image: `.shots/mig-VISUALIZE-before.png`. Reduced full-page captures are also saved.
- Exactly one feedback entry point at both viewports. No new horizontal document overflow. UI measurements and complete logs: `.preview/view-VISUALIZE.json`.
- Final local renders have zero console errors. Public before captures may retain the existing favicon 404; their logs are separate.
- With Bluetooth absent, the page explains the supported browsers and disables/hides connection controls. Keyboard Enter/Escape and restored focus pass for feedback and guide. Evidence: `.preview/ui-VISUALIZE.json`. No feedback was submitted.
- No production page was restored. The existing three-minute physical-device checklist remains the owner handoff; supply the actual or planned FW, device, tester and date before recording any hardware result.
