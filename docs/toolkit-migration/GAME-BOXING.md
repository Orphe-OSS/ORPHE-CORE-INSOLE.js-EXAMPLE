# GAME-BOXING · Toolkit migration

## What changed

- `index.html`: v0.5.0 toolkit tag; remove `connectLeft`/`connectRight` and replace with labelled toolkit slots 01 left / 02 right; retain status spans. Add stack shell and bilingual introduction. Move the existing Start/Pause/Reset div before the arena, retain tags/IDs/classes/disabled states. Put existing settings div inside native details. Preserve charts, notes lanes, opponent media and all game controls.
- `js/game.js`: replace the old button handlers/constructor/begin/reset methods with `initializeConnections()`. `cores[0]` and `cores[1]` feed unchanged converted_acc/converted_gyro callbacks. Lifecycle events update only connection references/status and existing button enablement. One guarded result hook is added after the existing final-result calculations.
- `shell.css`: local layout/theme/focus/tap targets using shared LP tokens. The arena's note geometry/timing rules remain in `css/style.css`. Optional toolkit Bootstrap/icon controls are hidden, because this page did not load those libraries and no new runtime dependency is permitted.
- `guide.json`: Japanese/English instructions, both hands, five-second baseline, Start/Pause/Reset, initial values, ten-second automatic simulated-data path and troubleshooting.
- `scripts/replay/drivers/GAME-BOXING.json`: preserve original setup as `setupBase`; current setup selects `#switch_ble0/1`. Same motion/scenario/timing/probes/alert capture. Scenario file unchanged.

README including every FW field, Chart library, audio files, opponent images and original CSS are untouched.

## Sources and API choices

`js/game.js` is the source for converted sensor fields, baseline default 10, five-second calibration, note timing, generated sequence, scoring, ten-second no-device dummy values, result alert and button enablement. README and task brief establish hand-held left/right CORE usage. SDK `src/toolkit/core-toolkit.ts` and `CORETOOLKIT-STARTER/sketch.js` establish the public API; `src/device/orphe-core-insole.ts:begin` establishes that the old call did not opt into shared bridge or auto reconnect. These are explicitly false now. `forceDeviceSelection:true` replaces the old transport-level forgetRememberedDevice call, retaining a fresh chooser for each side without accessing toolkit internals. `onStartNotify('SENSOR_VALUES')` establishes notify readiness; `onConnect` alone is too early (multiple GATT characteristics). `onDisconnect` clears only the associated hand reference. Subscribe once rather than once per reconnect.

## Line-level script change table (head)

| Location | Before → after | Why |
|---|---|---|
| `index.html:12` | absent → deferred shell tag | Presentation foundation. |
| `index.html:13` | legacy analytics → integrated site kit | Already present at task start; sanctioned foundation replacement. |
| `index.html:220` | absent → v0.5.0 toolkit CDN | Required connection UI; device SDK remains v0.5.0. |
| `js/game.js:414` | two connect-button listeners → `initializeConnections()` | One toolkit route per hand. |
| `js/game.js:499–530` (base 501–619) | constructors, transport forget, begin/reset, button toggle/alerts → slot aliases, toolkit build, public lifecycle subscriptions | Connection-only region. The two converted sensor callback bodies are retained; no `onAccelData`, `onGyroData`, chart, threshold, audio, scoring or recording code edited. |
| `js/game.js:1159` | absent → one guarded result hook | At existing `endGame` result boundary, numeric metrics only, before original alert. |
| `drivers/GAME-BOXING.json` | original selectors → switch selectors + `setupBase` | Test connection changes only. |

## Three-minute real-device check (not executed)

1. 0:00–0:30: Power two COREs. Hold one securely in each hand. Connect 01 to left, 02 to right using separate chooser selections. Move one hand at a time; only its chart must respond. Switch off one hand and confirm its status clears; reconnect it.
2. 0:30–1:00: Press 最大速度測定 (baseline). Move safely for the five-second measurement. Confirm the baseline becomes a number and measurement completes. This test observes acceleration, not force.
3. 1:00–2:00: Press ゲーム開始. Move left/right with the notes. Verify hits, score, combo and audio. On completion dismiss the existing result alert; browser history must contain one result with matching score/maxCombo/hits.
4. 2:00–2:30: Reset and start again. Check score resets, Pause/Resume responds, and both hands still drive independent values. Turn one sensor off and confirm its connection status, then reconnect with its switch.
5. 2:30–3:00: Check mobile labels and keyboard focus on connection, guide, Start/Pause/Reset and settings. Record actual CORE model/FW/tester/date and any failure outside README until owner approves the record.

## Toolkit API gaps and limits

No missing API blocks migration. Toolkit v0.5.0 optional modal/icon controls require Bootstrap and include clickable spans; they are hidden here instead of adding a dependency or a second connection route. A dependency-free, fully keyboard-accessible toolkit control set remains an SDK follow-up. All new page controls are keyboard reachable; original animation timing, native Japanese result alert and sensor-only punch input are retained. New guide/intro are bilingual; original dynamically updated Japanese labels are not rewritten.

## TODO(owner) / outside this diff

- Which FW will be tested, and which FW actually passes? No simulated FW is a validation record.
- Existing README describes old buttons/constructor, old SDK URL and firmware formats. This migration leaves metadata alone; documentation outside connection details still needs a separate factual review.
- Existing Pause/Reset scheduling behavior was not redesigned. The automatic no-device charts are simulated and now visibly labelled. Real audio quality, wireless behavior and physical safety/feel need the checklist above.

## Guard evidence and proposed waiver

`node scripts/guard/guard.mjs --base origin/develop GAME-BOXING` (base `76ba953793dbe8ba704b8e037a21654984b57887`):

| Scripts | DOM | Assets | Shared |
|---|---|---|---|
| FAIL 2 | FAIL 7 | FAIL 1 | PASS |

Scripts flags toolkit tag and connection code. Six DOM diagnostics refer only to removed `connectLeft`/`connectRight` (ID, contract, selector for each). The seventh is the guard's conservative dynamic `.${noteData.side}-lane` warning whenever the HTML skeleton changes. Python source comparison confirmed the entire `notes-area` subtree is byte-identical and the selector expression is unchanged; no second lane with either class was added. The guard cannot auto-prove this dynamic selector, so it remains a reviewed waiver, not a claimed PASS. Assets flags only the required toolkit CDN URL (new to this page). No file or media removed. Source comparison also confirmed the entire JavaScript suffix from `onAccelData` onward is identical after removing the one hook line.

Raw log: `.shots/boxing-guard.txt`. `allow.json` untouched. Proposed entries, after orchestrator review:

```json
[
  {
    "example": "GAME-BOXING",
    "file": "GAME-BOXING/index.html",
    "reason": "Owner-authorized toolkit migration removes only the two old connect buttons; v0.5.0 toolkit added. Dynamic left/right lane selector and its entire target subtree are unchanged; shell layout and existing controls reviewed.",
    "hash-of-diff": "fa7dcdacdb6cb38a852a7b84769671310c1b78233651c9f47c05b4af9f75e8eb"
  },
  {
    "example": "GAME-BOXING",
    "file": "GAME-BOXING/js/game.js",
    "reason": "Owner-authorized toolkit connection migration; sensor-consuming code is unchanged except the permitted one-line result hook.",
    "hash-of-diff": "ecc54216f617f6ab10d2f7ebda97abeab535d6096632043d663d06a26e89a2e1"
  }
]
```

## Replay verdict: migrated, probes match

- Unmodified-page self-check PASS: `.replay-out/self-check-1797069865957/summary.json` (exact probes and raw writes across two runs).
- `REPLAY_BRIDGE=http://127.0.0.1:4300 node scripts/replay/compare.mjs --base origin/develop GAME-BOXING` PASS: `.replay-out/compare-1797070021095/summary.json`. Both runs `ok:true`, no unexpected errors, full end-alert text and all probes exactly equal. At 10s/30s/50s score = 210/1158/1810; final maxCombo 6, successfulHits 17, punches 190, notes 20/20, achievement 90.5%, state idle. Left/right last punch timestamps differ from each other and match base/head exactly.
- Driver intercepts only native alert to record full text and avoid blocking; it does not change sensor handlers or game logic.

### Every differing Bluetooth write

`compare` intentionally masks the seven DATE_TIME bytes; raw bytes were reviewed separately. No command was added, removed, reordered, or changed on DEVICE_INFORMATION. All occur at scenario time 0, before sensor replay.

| Device / characteristic | Base bytes (page clock ms) | Current bytes (page clock ms) | Meaning |
|---|---|---|---|
| 0 / `time` (DATE_TIME) | `[24,1,1,9,0,0,77]` (750) | `[24,1,1,9,0,1,6]` (1000) | Same time-sync command with different handshake clock. |
| 1 / `time` (DATE_TIME) | `[24,1,1,9,0,1,77]` (1750) | `[24,1,1,9,0,2,6]` (2000) | Same time-sync command with different handshake clock. |

Time wire format is YY/MM/DD/hh/mm/ss/10ms (`SDK src/protocol/datetime.ts`). Explicit chooser setup replaces the old remembered-device clear; connect timing changes, game replay starts at the same time (2100ms). Settings are identical: slot 0 `info:[1,0,100,0,0,0,0,3,3]`, slot 1 `info:[1,1,100,0,0,0,0,3,3]` (opcode/settings, side, LED brightness, reserved/motor, auto-run/time, range indexes; `src/profiles/core.ts:encodeCoreDeviceInformation`).

Reference `CORETOOLKIT-STARTER` run `.replay-out/run-2026-12-12T09-57-20-768Z/CORETOOLKIT-STARTER/result.json` sends the identical two info commands and two time commands (`[24,1,1,9,0,0,70]`, `[24,1,1,9,0,1,70]`). Thus every differing write is the same SDK handshake message already used by the reference; only clock bytes differ. No game write added.

## Visual verification

Viewed before `.shots/boxing-before-desktop.png`, `boxing-before-mobile.png`, `boxing-before-full.jpg`; original log contained only root favicon 404 plus normal audio-load messages. Viewed final `boxing-after-desktop.png`, `boxing-after-mobile.png`, `boxing-after-full.jpg`, `boxing-after-en.png`, Japanese guide `boxing-guide-ja.png`, English mobile guide `boxing-guide-en-mobile.png`. Also captured `boxing-after-laptop.png` at 1366×768 and `boxing-after-mobile-full.jpg` (390×844 fresh load, full at 0.4). Render responses `boxing-render.json` and `boxing-a11y.json` are ok, with no errors. Mobile scrollWidth=innerWidth=390. Unsupported-Bluetooth guide explains supported browsers; Escape closes the guide and restores focus. Source checks confirm the two lanes are unchanged. An initial CSS specificity collision exposed the invisible Bootstrap modal's height; final page-local rule now hides the optional toolkit group correctly. New switch targets are 44×44 and labels are associated.

The original arena is tall and still requires scrolling to see its lower statistics. It was not compressed or given different note geometry. 200% zoom, fullscreen, HUB, cancellation/reconnect with real wireless hardware and audible sound quality remain unverified.

## Task M — post-merge verification

This section supersedes earlier pending guard / verification notes; firmware and physical-device validation remain unverified.

- Replay `GAME-BOXING` against `origin/develop`: **equal**. Evidence: `.replay-out/compare-1797073126707/summary.json`.
- Guard: WAIVED with two individually reviewed file/hash entries. Full post-merge diagnostics: `.preview/guard-final.log`. Japanese reasons are in `scripts/guard/allow.json`.
- Static syntax, links and site-kit checks pass. Final logs: `.preview/check-*-final.log`.
- `shell.css` hides only the duplicate feedback button in the shared footer. The stack header remains the single entry point; shared shell source is untouched. A shared-shell follow-up can centralize this policy.
- Visually reviewed 1440×900 and 390×844: `.shots/mig-GAME-BOXING-after.png`, `.shots/mig-GAME-BOXING-mobile.png`; live public before image: `.shots/mig-GAME-BOXING-before.png`. Reduced full-page captures are also saved.
- Exactly one feedback entry point at both viewports. No new horizontal document overflow. UI measurements and complete logs: `.preview/view-GAME-BOXING.json`.
- Final local renders have zero console errors. Public before captures may retain the existing favicon 404; their logs are separate.
- With Bluetooth absent, the page explains the supported browsers and disables/hides connection controls. Keyboard Enter/Escape and restored focus pass for feedback and guide. Evidence: `.preview/ui-GAME-BOXING.json`. No feedback was submitted.
- No production page was restored. The existing three-minute physical-device checklist remains the owner handoff; supply the actual or planned FW, device, tester and date before recording any hardware result.
