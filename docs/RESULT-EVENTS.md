# Result and usage events / 結果・利用イベント

This is the handoff for the additive `[site-kit]` instrumentation in the newer examples. All facts about boundaries, units and modes below come from this worktree's existing source and READMEs, not device assumptions. `catalog.json` and root `README.md` supply the page inventory and SDK loading conventions. No firmware metadata was changed.

## Shared interpretation

- One `result` is one completed or explicitly abandoned **play**, not a frame, point, jump attempt, report redraw or player. For two-player matches a single payload holds numbered player metrics, never names.
- No new state, listeners, timers, storage, network code, dependencies or script tags. Each added source line is a guarded try/catch statement ending `// [site-kit]`. Removing those lines restores the original JS byte-for-byte.
- `metrics` contains numbers only, from existing displayed game state. Units are in the keys (`timeS`, `reactionMs`, `distanceM`). Missing metrics are omitted, never replaced by a fabricated zero. Quit payloads are generally empty.
- Tools emit at most three insertion sites per HTML page, with counts or fixed mode labels only. No raw samples, device names, hardware identifiers, filenames, human names, typed notes, pressure values or 歩容 values go into the kit. Local exports retain their original contents and behavior.
- `mode` uses the game's existing competition/rule/device mode. It is **not** a claim of real hardware use: keyboard, touch and sensor input can coexist. This change uses input labels for UDON and START, and preserves competition/rule modes elsewhere. Explicit automated test-play modes can generate results; title attract demos cannot.
- Bucket edges below are **proposals**, not a field passed to `OrpheSite.result`: the provided kit contract has no `buckets` option. Configure matching edges in the shared kit, with lower-inclusive edges and an underflow/overflow bucket; compare modes separately (especially long/triple). Exact numeric payloads stay available to the kit's local history, while its network output must be bucketed.
- Explicit menu/reset actions are covered; tab closure, navigation, browser reload, hub iframe removal and device disconnection alone do not synthesize a quit. A disconnect can pause rather than finish a play. No unload listener was added.
- `measure-start` means the stated user action/session boundary, not proof of sensor samples. `record-saved` in the older in-memory recorders means the application's own save boundary, not independent verification of a downloaded file.

## Verification / 検証

Bridge requests and JSON responses are retained under `.shots/` (local ignored artifacts). Each HTML entry point affected by a JS change was rendered at requested 1440×900 and 390×844, with desktop, mobile and half-scale full-page screenshots. The source change is JS-only; legacy layout and missing favicon issues are reported below rather than repaired out of scope. `initSource` installed the requested `OrpheSite.calls` spy before page scripts. Results below are synthetic/keyboard browser evidence, not physical sensor or firmware verification.

### Completed checks

- `node scripts/check-syntax.mjs` — OK (212 scripts).
- `node scripts/check-links.mjs` — OK.
- `git diff --check` — clean.
- `python3 .shots/verify_evidence.py` — byte-preservation and marker shape checks, seven completed plays, all seven quit paths, numeric payload validation, resize/no-duplicate check, START branches, HURDLE VS timeout, absent/throwing kit checks.

| Game | Actual bridge play | Observed result count | Additional coverage | Not exercised |
|---|---|---|---|---|
| UDON | Existing demo stomps from `?screen=play&p=0&auto=1&course=komori`, not a prefilled result; 17 steps to the existing combo-weighted goal | 1 finish, 7.431 s, combo 15 | F/J then quit: 1 quit | CORE/INSOLE input; partial-serving boil quit branch |
| HURDLE | Enter, hold ArrowLeft until finish; 21.404 s, 10 hits, rank 8 | 1 finish | Reset twice after finish adds none; running Escape twice emits 1 quit; VS only P1 runs: 1 timeout and no P2 finish time | Both humans finishing VS; physical inputs |
| PINGPONG | Set existing solo/3-point/assist-off settings, start via existing action, hold W; final 1–3, best rally 4, total hits 6 | 1 lose | Existing quit action twice during VS emits 1 quit | Solo win, completed VS/coop, physical inputs. Initial `?demo=1` trial exceeded 110 s without a result; retained as failed test evidence, then replaced by this completed keyboard trial |
| RELAY | Enter; after gun hold/release existing `relayDebug.key` according to existing `race.awaiting` (no race metrics mutated); four legs, 36.823 s, rank 1 | 1 finish | Escape twice during start procedure: 1 quit | DQ/penalty/drop branches and physical input |
| START | Enter; wait for fired phase, wait 170 ms, Space; measured 190.567 ms | 1 finish | Three new attempts: no input = 1 timeout; Space during hold = 1 lose; Escape twice = 1 quit. Page also finishes with kit missing or throwing | Physical motion/reaction timing and mixed inputs |
| ADVENTURE | Existing `?autoplay=1` plays the course; score 38165, 47.392 s | 1 finish | Enter then Escape twice during play: 1 quit | Game over / easy mode / physical inputs |
| JUMP | Existing `?bot=perfect`, long jump; natural three attempts 9.09/9.06/9.18 m | 1 finish, 9.18 m, rank 1 | Start then Escape twice: 1 quit | Triple jump, no-mark branch and physical height detection |

The completed-game spy arrays were unchanged after an additional wait and viewport change. This is evidence for the exercised lifecycle paths, not a claim to have tested every rules branch. The JUMP test's optional helper checked `mode==='card'` (not a game mode) and therefore never advanced a round; all three rounds advanced through the game's existing automatic `between` timeout.

### Visual and log review; outside this change

- Viewed desktop/mobile contact sheets `.shots/contact-{0,4}.jpg` and `.shots/more-contact-{0,4,8,12,16}.jpg`, covering all 27 affected page entry points. Individual full-page shots are retained at half scale. Additional result-state screenshots are in the named branch-test sets.
- Successful runs had no application exceptions or resource failures other than the bridge-origin `/favicon.ico` returning 404. `SENSOR-DASHBOARD` also prints an existing p5 reserved-variable warning for `WEBGL`. HTML/shared-assets fixes are outside this brief.
- At a requested 390 px viewport the following pages expand the layout viewport: lab-recorder 846 px, TERMINAL 698 px, fifo-guide 636 px, gait-report 741 px, music-shoe 504 px; calibrated-pressure is 391 px. These are observed existing layout issues; this change adds no DOM/style.
- The exhibition mobile view compresses its dashboard columns; SENSOR-DASHBOARD and several developer tools retain English copy. Bilingual copy, focus/contrast/tap-target redesign and browser-support UI were not changed under the additive-JS-only brief.
- Physical BLE, firmware, sound quality, Safari/Firefox/Bluefy, actual kit/local history/network bucketing, and downloaded-file persistence were not validated. Sensor-only tool paths are explicitly labelled in their tables.

## UDON

| Boundary | Outcomes | Metrics / units | Mode | Proposed bucket edges |
|---|---|---|---|---|
| beginBoil (settled rhythm, before boil animation); goTitle only while an unfinished play exists<br>`UDON/game.js:847`<br>`UDON/game.js:951` | finish / quit | steps (count), combo (max streak), timeS (seconds; existing run.clock in ms / 1000) | demo / core / insole | steps: [10,30,60,100,200]; combo: [5,10,20,50,100]; timeS: [10,30,60,120,240] |

A serving is one play. Early “finish now” uses the existing points/target decision and emits quit. Title/result tabs and the result renderer do not emit. The synthetic ?screen=result preview bypasses beginBoil and is not a real finished play.

Bridge evidence: `.shots/udon.json` and `-request.json`.

Observed payloads: `[["result",{"game":"UDON","outcome":"finish","metrics":{"steps":17,"combo":15,"timeS":7.430700000017882},"mode":"demo"}]]`.

## GAME-SUPER-HURDLE

| Boundary | Outcomes | Metrics / units | Mode | Proposed bucket edges |
|---|---|---|---|---|
| onRaceFinish after all active runners finish or the existing VS timeout; resetGame only while running<br>`GAME-SUPER-HURDLE/main.js:591`<br>`GAME-SUPER-HURDLE/main.js:1007` | finish / timeout / quit | solo: timeS (s), hits (count), rank (place); vs: p1Hits, p2Hits (counts), p1TimeS, p2TimeS (s), p1Rank, p2Rank (places). DNF time and rank omitted. | solo / vs | timeS, p1TimeS, p2TimeS: [12,15,20,25,30,45,60]; hits, p1Hits, p2Hits: [1,3,5,8,10]; rank, p1Rank, p2Rank: [1,2,3,4,8] |

One event per whole race, including VS (not one per runner). timeout means at least one human DNF after the existing 15 s wait. A finished race is not automatically a win. Countdown cancellation is outside the started-play window.

Bridge evidence: `.shots/hurdle.json` and `-request.json`.

Observed payloads: `[["result",{"game":"GAME-SUPER-HURDLE","outcome":"finish","metrics":{"timeS":21.40419999998808,"hits":10,"rank":8},"mode":"solo"}]]`.

## GAME-SUPER-PINGPONG

| Boundary | Outcomes | Metrics / units | Mode | Proposed bucket edges |
|---|---|---|---|---|
| finishMatch over event; enterLobby when play or in-match calibration is abandoned<br>`GAME-SUPER-PINGPONG/main.js:234`<br>`GAME-SUPER-PINGPONG/main.js:518` | solo: win / lose; vs: finish; coop: win / lose; abandoned: quit | p1Score, p2Score (points), rally (best rally count), hits (total hit count) | solo / vs / coop | p1Score, p2Score: [1,3,5,7,11,15]; rally: [1,5,10,20,30,50,100]; hits: [1,10,30,60,100,200] |

One event per match, not per point, coop goal celebration or report render. In VS neither participant is designated the viewer, so finish is neutral. Attract matches are excluded by existing !attract branch. ?demo uses bots during an actual match and does count. No rehabilitation/ROM scores are sent.

Bridge evidence: `.shots/pingpong-keyboard.json` and `-request.json`.

Observed payloads: `[["result",{"game":"GAME-SUPER-PINGPONG","outcome":"lose","metrics":{"p1Score":1,"p2Score":3,"rally":4,"hits":6},"mode":"solo"}]]`.

## GAME-SUPER-RELAY

| Boundary | Outcomes | Metrics / units | Mode | Proposed bucket edges |
|---|---|---|---|---|
| endRace: DQ branch before return, or after finalPlace is calculated; toTitle during call/race/recall<br>`GAME-SUPER-RELAY/main.js:395`<br>`GAME-SUPER-RELAY/main.js:612`<br>`GAME-SUPER-RELAY/main.js:621` | finish / lose (DQ) / quit | timeS (s), rank (place), drops (count), penaltyS (s); DQ and quit have no metrics | penalty / dq | timeS: [35,40,45,50,60,90]; rank: [1,2,3,4,8]; drops: [1,2,3,5]; penaltyS: [1,3,5,10,20] |

All four legs are one play. Under penalty rules a false-start recall automatically retries and does not end the play. Under dq rules it ends once as lose. No runner names, swing or motion statistics are sent.

Bridge evidence: `.shots/relay.json` and `-request.json`.

Observed payloads: `[["result",{"game":"GAME-SUPER-RELAY","outcome":"finish","metrics":{"timeS":36.82280895666347,"rank":1,"drops":0,"penaltyS":0},"mode":"penalty"}]]`.

## GAME-SUPER-START

| Boundary | Outcomes | Metrics / units | Mode | Proposed bucket edges |
|---|---|---|---|---|
| onReaction / onFoul at the decision; toTitle only while state=call<br>`GAME-SUPER-START/main.js:116`<br>`GAME-SUPER-START/main.js:272`<br>`GAME-SUPER-START/main.js:292` | finish / lose (false start) / timeout (no start) / quit | reactionMs (ms) when already numeric; absent for before-gun false start, no start and quit | keyboard / core; omitted for quit | reactionMs: [0,100,150,200,250,300,500,1000,2500] |

Each start attempt is one play. Result is decided before the run-out/card animation; leaving after the decision never emits quit. Keyboard mode follows keyAt; for a no-key foul uses existing sensorLive snapshot. Mixed keyboard/sensor input is not separately classified. The millisecond unit preserves existing measured precision without recomputing timing.

Bridge evidence: `.shots/start.json` and `-request.json`.

Observed payloads: `[["result",{"game":"GAME-SUPER-START","outcome":"finish","metrics":{"reactionMs":190.56666667262652},"mode":"keyboard"}]]`.

## GAME-SUPER-ADVENTURE

| Boundary | Outcomes | Metrics / units | Mode | Proposed bucket edges |
|---|---|---|---|---|
| onGoal after the title-demo guard; gameover case after quiet guard; toTitle during nonterminal play<br>`GAME-SUPER-ADVENTURE/main.js:440`<br>`GAME-SUPER-ADVENTURE/main.js:495`<br>`GAME-SUPER-ADVENTURE/main.js:538` | finish / lose / quit | finish: score (points), timeS (s), combo (max count); lose: distanceM (farthest m), combo; quit: none | normal / easy | score: [5000,10000,20000,30000,40000,50000]; timeS: [30,45,60,90,120,180]; distanceM: [50,100,200,300,400]; combo: [1,2,3,5,10] |

One whole course, not each heart/checkpoint. Title autoplay emits nothing. Explicit ?autoplay=1 starts a real test play and counts. Numeric distance uses the same farthest variable as the result screen before display rounding.

Bridge evidence: `.shots/adventure.json` and `-request.json`.

Observed payloads: `[["result",{"game":"GAME-SUPER-ADVENTURE","outcome":"finish","metrics":{"score":38165,"timeS":47.39166666666462,"combo":1},"mode":"normal"}]]`.

## GAME-SUPER-JUMP

| Boundary | Outcomes | Metrics / units | Mode | Proposed bucket edges |
|---|---|---|---|---|
| beginFinal after comp.final is built; toTitle when comp exists without final<br>`GAME-SUPER-JUMP/main.js:392`<br>`GAME-SUPER-JUMP/main.js:745` | finish / lose (no mark) / quit | distanceM (best competition mark, m), rank (place); no mark / quit: none | long / triple | long distanceM: [4,6,7,8,9,10]; triple distanceM: [8,12,15,17,18,20]; rank: [1,2,3,4,8] |

Three attempts are one competition/play. No per-attempt result, replay or card-render event. No mark omits distance instead of inventing zero. Best competition mark includes wind-aided marks as the existing standings do; this is not the separate legal personal-best record.

Bridge evidence: `.shots/jump.json` and `-request.json`.

Observed payloads: `[["result",{"game":"GAME-SUPER-JUMP","outcome":"finish","metrics":{"distanceM":9.18,"rank":1},"mode":"long"}]]`.

## SENSOR-DASHBOARD

| Usage boundary | Events | Props | Outcomes / metrics / buckets |
|---|---|---|---|
| connectDevice begin promise fulfilled<br>`SENSOR-DASHBOARD/sketch.js:214` | measure-start | mode=core/insole | Not game results; no score buckets |

Real BLE path not exercised.

Bridge evidence: `.shots/tool-SENSOR-DASHBOARD.json` and `-request.json`; baseline screenshot set `.shots/tool-SENSOR-DASHBOARD-*.jpg`.

## lab-recorder

| Usage boundary | Events | Props | Outcomes / metrics / buckets |
|---|---|---|---|
| startRecording after successful sessions; exportTrial csv; saveAndNext after session summary append<br>`lab-recorder/app.js:813`<br>`lab-recorder/app.js:1289`<br>`lab-recorder/app.js:1302` | measure-start / export-csv / record-saved | start: count=active devices, mode=fifo; saved: count=session trials | Not game results; no score buckets |

No device: start, review and saving not exercised. record-saved means appended to the in-memory session with downloads scheduled, not confirmed disk persistence.

Bridge evidence: `.shots/tool-lab-recorder.json` and `-request.json`; baseline screenshot set `.shots/tool-lab-recorder-*.jpg`.

## FOOT-ANGLE

| Usage boundary | Events | Props | Outcomes / metrics / buckets |
|---|---|---|---|
| existing onStartNotify callback<br>`FOOT-ANGLE/sketch.js:290` | measure-start | mode=core | Not game results; no score buckets |

Real notify callback not exercised. One event per notify subscription; two devices/characteristics can produce more than one, not per sensor sample.

Bridge evidence: `.shots/tool-FOOT-ANGLE.json` and `-request.json`; baseline screenshot set `.shots/tool-FOOT-ANGLE-*.jpg`.

## TERMINAL

| Usage boundary | Events | Props | Outcomes / metrics / buckets |
|---|---|---|---|
| createHexLog.download after download anchor click<br>`TERMINAL/index.js:87` | export-csv | count=buffer entries (hex tokens and separators, not CSV rows) | Not game results; no score buckets |

DOM click exercised, including empty export; no raw hex, characteristic value or filename is sent.

Bridge evidence: `.shots/tools-extra.json` and `-request.json`; baseline screenshot set `.shots/tool-TERMINAL-*.jpg`.

## balance-sway

| Usage boundary | Events | Props | Outcomes / metrics / buckets |
|---|---|---|---|
| toggleTrial start branch; stopTrial while active; exportCsv after anchor click<br>`balance-sway/balance-sway.js:1018`<br>`balance-sway/balance-sway.js:1023`<br>`balance-sway/balance-sway.js:1085` | measure-start / measure-done / export-csv | start: mode=demo/live; done/export: count=samples | Not game results; no score buckets |

Demo and live-without-data start/stop and CSV exercised. No CoP, load or sway metrics.

Bridge evidence: `.shots/tool-balance-demo.json` and `-request.json`; baseline screenshot set `.shots/tool-balance-sway-*.jpg`.

## balance-tuner

| Usage boundary | Events | Props | Outcomes / metrics / buckets |
|---|---|---|---|
| toggleAudio after setEnabled resolves successfully<br>`balance-tuner/balance-tuner.js:766` | audio-start | mode=tuner/harmony | Not game results; no score buckets |

Audio-on exercised; sound not listened to.

Bridge evidence: `.shots/tool-balance-tuner.json` and `-request.json`; baseline screenshot set `.shots/tool-balance-tuner-*.jpg`.

## calibrated-pressure

| Usage boundary | Events | Props | Outcomes / metrics / buckets |
|---|---|---|---|
| refetchCalibration after fetch resolves<br>`calibrated-pressure/sketch.js:129` | calibration-read | mode=insole | Not game results; no score buckets |

Real calibration re-fetch not exercised; SDK may return fallback/null, so this counts completed requests, not calibrated channels.

Bridge evidence: `.shots/tool-calibrated-pressure.json` and `-request.json`; baseline screenshot set `.shots/tool-calibrated-pressure-*.jpg`.

## data-modes

| Usage boundary | Events | Props | Outcomes / metrics / buckets |
|---|---|---|---|
| startRun after successful formal measurement; finishRun after finalized results<br>`data-modes/app.js:672`<br>`data-modes/app.js:736` | measure-start / measure-done | mode=existing preset.id; count=started devices / finalized device results | Not game results; no score buckets |

No device: formal measurement paths not exercised. Host label, raw values and continuity statistics are not sent.

Bridge evidence: `.shots/tool-data-modes.json` and `-request.json`; baseline screenshot set `.shots/tool-data-modes-*.jpg`.

## device-test

| Usage boundary | Events | Props | Outcomes / metrics / buckets |
|---|---|---|---|
| runAll entry and after the complete test loop<br>`device-test/device-test.js:219`<br>`device-test/device-test.js:238` | measure-start / measure-done | count=test count; done also failed=count | Not game results; no score buckets |

Real device suite not run. No observed text or device information is sent.

Bridge evidence: `.shots/tool-device-test.json` and `-request.json`; baseline screenshot set `.shots/tool-device-test-*.jpg`.

## exhibition

| Usage boundary | Events | Props | Outcomes / metrics / buckets |
|---|---|---|---|
| user changes swap_pitch_roll after applying it<br>`exhibition/app.js:550` | mode-change | mode=swapped/default | Not game results; no score buckets |

Orientation-display switch exercised; does not count idle demo frames or automatic connection outcomes.

Bridge evidence: `.shots/tool-exhibition-switch.json` and `-request.json`; baseline screenshot set `.shots/tool-exhibition-*.jpg`.

## fifo-guide

| Usage boundary | Events | Props | Outcomes / metrics / buckets |
|---|---|---|---|
| startRecording with active devices; stopRecording after successful finalization<br>`fifo-guide/app.js:393`<br>`fifo-guide/app.js:466` | measure-start / measure-done | start: count=active devices, mode=fifo; done: count=finalized devices | Not game results; no score buckets |

No device: FIFO start/drain not exercised. No serials or loss ranges sent.

Bridge evidence: `.shots/tool-fifo-guide.json` and `-request.json`; baseline screenshot set `.shots/tool-fifo-guide-*.jpg`.

## fifo-vs-realtime

| Usage boundary | Events | Props | Outcomes / metrics / buckets |
|---|---|---|---|
| startNormal or startFifo after setup; finalizeRun after per-device results<br>`fifo-vs-realtime/app.js:217`<br>`fifo-vs-realtime/app.js:285`<br>`fifo-vs-realtime/app.js:306` | measure-start / measure-done | mode=normal/fifo; start count=active devices; done count=grandTotal samples | Not game results; no score buckets |

No device: realtime/FIFO runs not exercised. Three insertion sites, two event names; no serials sent.

Bridge evidence: `.shots/tool-fifo-vs-realtime.json` and `-request.json`; baseline screenshot set `.shots/tool-fifo-vs-realtime-*.jpg`.

## gait-report

| Usage boundary | Events | Props | Outcomes / metrics / buckets |
|---|---|---|---|
| startRecording; completeReport; downloadCsv after anchor click<br>`gait-report/app.js:248`<br>`gait-report/app.js:256`<br>`gait-report/app.js:300` | measure-start / measure-done / export-csv | start/done: mode=demo/live; export: no props | Not game results; no score buckets |

Demo collection and CSV exercised; no 歩容 numbers or counts are sent.

Bridge evidence: `.shots/tool-gait-complete.json` and `-request.json`; baseline screenshot set `.shots/tool-gait-report-*.jpg`.

## hula-motion-sonifier

| Usage boundary | Events | Props | Outcomes / metrics / buckets |
|---|---|---|---|
| manual session startRecording / stopRecording; successful enableAudio<br>`hula-motion-sonifier/app.js:1892`<br>`hula-motion-sonifier/app.js:1901`<br>`hula-motion-sonifier/app.js:2395` | measure-start / measure-done / audio-start | done: count=recorder.samples.length; others empty | Not game results; no score buckets |

Manual start/stop exercised without device. Separate capture/debug recorders are not instrumented (three-site limit). No manual label or note is sent.

Bridge evidence: `.shots/tool-hula-stop.json` and `-request.json`; baseline screenshot set `.shots/tool-hula-motion-sonifier-*.jpg`.

## insole-core-combo

| Usage boundary | Events | Props | Outcomes / metrics / buckets |
|---|---|---|---|
| startRecording enables CORE rows; stopRecording ends CORE collection before FIFO drain<br>`insole-core-combo/app.js:328`<br>`insole-core-combo/app.js:349` | measure-start / measure-done | mode=fifo-core | Not game results; no score buckets |

Start/stop without hardware exercised. Done marks end of collection, not completion of FIFO drain/download.

Bridge evidence: `.shots/tool-combo-record.json` and `-request.json`; baseline screenshot set `.shots/tool-insole-core-combo-*.jpg`.

## music-shoe

| Usage boundary | Events | Props | Outcomes / metrics / buckets |
|---|---|---|---|
| app Loop.rec enters REC or completes first loop; lab startRec / valid stopRec / downloadCSV<br>`music-shoe/lab.js:100`<br>`music-shoe/lab.js:128`<br>`music-shoe/lab.js:165`<br>`music-shoe/app.js:871`<br>`music-shoe/app.js:878` | index: measure-start / record-saved; lab: measure-start / record-saved / export-csv | index start mode=loop, saved count=loop events; lab start mode=lab, saved count=takes, export count=rows | Not game results; no score buckets |

Loop recording exercised with a keyboard note. Lab start without sensor exercised; valid take saving/export require samples. No custom labels sent. record-saved is in-browser memory, not durable disk persistence.

Bridge evidence: `.shots/tool-music-loop.json` and `-request.json`; baseline screenshot set `.shots/tool-music-shoe-*.jpg`.

## quaternion-validation

| Usage boundary | Events | Props | Outcomes / metrics / buckets |
|---|---|---|---|
| beginRun after activeRun setup; finishActiveRun after results append<br>`quaternion-validation/app.js:376`<br>`quaternion-validation/app.js:495` | measure-start / measure-done | mode=smoke/static/rotation/walk/mode3; count=devices | Not game results; no score buckets |

No device: test runs not exercised in baseline render. No quaternion, drift, position, identifiers or free-text instruction sent.

Bridge evidence: `.shots/tool-quaternion-validation.json` and `-request.json`; baseline screenshot set `.shots/tool-quaternion-validation-*.jpg`.

## showcase

| Usage boundary | Events | Props | Outcomes / metrics / buckets |
|---|---|---|---|
| Realtime Recorder.start; successful FIFO start; successful Step Analysis start<br>`showcase/app.js:633`<br>`showcase/app.js:707`<br>`showcase/app.js:845` | measure-start | mode=realtime/fifo/step-analysis; latter two: count=active devices | Not game results; no score buckets |

Realtime start/stop exercised without hardware. FIFO and Step Analysis start need devices; demo frames are not counted.

Bridge evidence: `.shots/tool-showcase-record.json` and `-request.json`; baseline screenshot set `.shots/tool-showcase-*.jpg`.

## step-analysis

| Usage boundary | Events | Props | Outcomes / metrics / buckets |
|---|---|---|---|
| startDemo after device guard; downloadStepCsv after anchor click<br>`step-analysis/app.js:697`<br>`step-analysis/app.js:765` | measure-start / export-csv | start mode=demo; export count=rows | Not game results; no score buckets |

Demo + CSV exercised; live streaming has no separate user measurement boundary here and is left to kit Bluetooth events. No 歩容 values sent.

Bridge evidence: `.shots/tool-step-export.json` and `-request.json`; baseline screenshot set `.shots/tool-step-analysis-*.jpg`.

## HUB — deferred, unchanged

| Boundary | Proposed event | Why no insertion |
|---|---|---|
| Existing `openGame` successful iframe selection | `mode-change`, mode=allowlisted game path | All application logic is inline in `HUB/index.html`; this brief explicitly forbids HTML edits. No unloaded JS file was created. |

## motion-basics — deferred, unchanged

| Boundary | Proposed events | Why no insertion |
|---|---|---|
| User starts demo/live lesson, changes lesson, completes its mission | At most three `track` hooks in the original source; lesson ids only | README identifies this as a built bundle with source in SDK `example/motion-basics/` on `feat/motion-basics-example`. Inserting inside the minified single-line application requires modifying an existing line, violating additive-only; appending a page-load event is not genuine usage. |

## GAME-SUPER-BOXING — read-only recommendation

| Bout boundary | Proposed outcome | Metrics / mode / buckets |
|---|---|---|
| Bout is irreversibly decided (README confirms a KO win; other endings require source confirmation), before result animation and local recording ZIP finalization | win / lose; quit only when leaving an unfinished bout | Source-owner must confirm existing displayed numeric fields. Candidate punch count: [10,25,50,75,100]; round count: [1,2,3]. Mode may use existing opponent difficulty or keyboard/core source if the source already records it. |

From `GAME-SUPER-BOXING/README.md`: a bout can span rounds and knockdowns; there is practice, pause, three opponents, three difficulties, keyboard and simulated CORE input, and optional per-bout recording. Place the hook in the original SDK source's **single bout-completion transition**, never every punch, knockdown, round bell, pause, practice completion or ZIP export. The README does not name that function or its metric variables, so an exact source line cannot be stated honestly. Built files were not edited.

## TODO(owner)

- Integrate kit script tags/data-page values in the separate site-kit step; confirm lower-inclusive per-game bucket configuration. The actual kit/network bucketing and history integration are not present here and were not tested.
- Authorize a separate inline HTML change for HUB or provide its external source; instrument motion-basics and BOXING in their original build sources and regenerate through their normal release process.
- Confirm which actual CORE/INSOLE firmware and devices will be used for hardware checks. No physical device or FW validation was performed and no example README FW cell was filled.
- Decide whether explicit automated demonstration plays should be separately excluded/labelled by a future shared convention; existing competition mode labels were preserved here.

## Exact additions / 追加行の全文

This inventory is generated from the final working tree. Each path/line identifies the inserted statement. All other lines in these JS files are unchanged.

### FOOT-ANGLE/sketch.js

`FOOT-ANGLE/sketch.js:290`

```js
try { window.OrpheSite && OrpheSite.track('measure-start', { mode: 'core' }); } catch (_) {} // [site-kit]
```

### GAME-SUPER-ADVENTURE/main.js

`GAME-SUPER-ADVENTURE/main.js:440`

```js
try { window.OrpheSite && OrpheSite.result({ game: 'GAME-SUPER-ADVENTURE', outcome: 'lose', metrics: { distanceM: farthest, combo: p.bestCombo }, mode: gameMode }); } catch (_) {} // [site-kit]
```

`GAME-SUPER-ADVENTURE/main.js:495`

```js
try { window.OrpheSite && mode === 'play' && !sim.p.finished && !sim.p.over && OrpheSite.result({ game: 'GAME-SUPER-ADVENTURE', outcome: 'quit', metrics: {}, mode: gameMode }); } catch (_) {} // [site-kit]
```

`GAME-SUPER-ADVENTURE/main.js:538`

```js
try { window.OrpheSite && OrpheSite.result({ game: 'GAME-SUPER-ADVENTURE', outcome: 'finish', metrics: { score: sim.p.score, timeS: sim.p.time, combo: sim.p.bestCombo }, mode: gameMode }); } catch (_) {} // [site-kit]
```

### GAME-SUPER-HURDLE/main.js

`GAME-SUPER-HURDLE/main.js:591`

```js
try { window.OrpheSite && state === 'running' && OrpheSite.result({ game: 'GAME-SUPER-HURDLE', outcome: 'quit', metrics: {}, mode }); } catch (_) {} // [site-kit]
```

`GAME-SUPER-HURDLE/main.js:1007`

```js
try { window.OrpheSite && OrpheSite.result({ game: 'GAME-SUPER-HURDLE', outcome: mode === 'vs' && (P[0].dnf || P[1].dnf) ? 'timeout' : 'finish', metrics: mode === 'vs' ? { p1Hits: P[0].hits, p2Hits: P[1].hits, ...(P[0].dnf ? {} : { p1TimeS: P[0].runTime, p1Rank: P[0].place }), ...(P[1].dnf ? {} : { p2TimeS: P[1].runTime, p2Rank: P[1].place }) } : { timeS: P[0].runTime, hits: P[0].hits, rank: P[0].place }, mode }); } catch (_) {} // [site-kit]
```

### GAME-SUPER-JUMP/main.js

`GAME-SUPER-JUMP/main.js:392`

```js
try { window.OrpheSite && comp && !comp.final && OrpheSite.result({ game: 'GAME-SUPER-JUMP', outcome: 'quit', metrics: {}, mode: comp.event }); } catch (_) {} // [site-kit]
```

`GAME-SUPER-JUMP/main.js:745`

```js
try { window.OrpheSite && OrpheSite.result({ game: 'GAME-SUPER-JUMP', outcome: comp.final.best == null ? 'lose' : 'finish', metrics: comp.final.best == null ? {} : { distanceM: comp.final.best, rank: comp.final.place }, mode: comp.event }); } catch (_) {} // [site-kit]
```

### GAME-SUPER-PINGPONG/main.js

`GAME-SUPER-PINGPONG/main.js:234`

```js
try { window.OrpheSite && (phase === 'play' || (phase === 'calib' && calibState?.returnTo === 'play')) && OrpheSite.result({ game: 'GAME-SUPER-PINGPONG', outcome: 'quit', metrics: {}, mode: settings.mode }); } catch (_) {} // [site-kit]
```

`GAME-SUPER-PINGPONG/main.js:518`

```js
try { window.OrpheSite && OrpheSite.result({ game: 'GAME-SUPER-PINGPONG', outcome: coop ? (winner === 'both' ? 'win' : 'lose') : settings.mode === 'solo' ? (winner === 0 ? 'win' : 'lose') : 'finish', metrics: { p1Score: ev.score[0], p2Score: ev.score[1], rally: ev.bestRally, hits: ev.totalHits }, mode: settings.mode }); } catch (_) {} // [site-kit]
```

### GAME-SUPER-RELAY/main.js

`GAME-SUPER-RELAY/main.js:395`

```js
try { window.OrpheSite && (state === 'race' || state === 'call' || state === 'recall') && OrpheSite.result({ game: 'GAME-SUPER-RELAY', outcome: 'quit', metrics: {}, mode: tuning.rule }); } catch (_) {} // [site-kit]
```

`GAME-SUPER-RELAY/main.js:612`

```js
try { window.OrpheSite && OrpheSite.result({ game: 'GAME-SUPER-RELAY', outcome: 'lose', metrics: {}, mode: tuning.rule }); } catch (_) {} // [site-kit]
```

`GAME-SUPER-RELAY/main.js:621`

```js
try { window.OrpheSite && OrpheSite.result({ game: 'GAME-SUPER-RELAY', outcome: 'finish', metrics: { timeS: race.time, rank: finalPlace, drops: race.drops, penaltyS: race.penalty }, mode: tuning.rule }); } catch (_) {} // [site-kit]
```

### GAME-SUPER-START/main.js

`GAME-SUPER-START/main.js:116`

```js
try { window.OrpheSite && state === 'call' && OrpheSite.result({ game: 'GAME-SUPER-START', outcome: 'quit', metrics: {} }); } catch (_) {} // [site-kit]
```

`GAME-SUPER-START/main.js:272`

```js
try { window.OrpheSite && OrpheSite.result({ game: 'GAME-SUPER-START', outcome: 'finish', metrics: { reactionMs: ms }, mode: keyAt != null ? 'keyboard' : 'core' }); } catch (_) {} // [site-kit]
```

`GAME-SUPER-START/main.js:292`

```js
try { window.OrpheSite && OrpheSite.result({ game: 'GAME-SUPER-START', outcome: result.type === 'false-start' ? 'lose' : 'timeout', metrics: result.ms == null ? {} : { reactionMs: result.ms }, mode: keyAt != null ? 'keyboard' : attempt.debug.sensorLive ? 'core' : 'keyboard' }); } catch (_) {} // [site-kit]
```

### SENSOR-DASHBOARD/sketch.js

`SENSOR-DASHBOARD/sketch.js:214`

```js
try { window.OrpheSite && OrpheSite.track('measure-start', { mode: kind }); } catch (_) {} // [site-kit]
```

### TERMINAL/index.js

`TERMINAL/index.js:87`

```js
try { window.OrpheSite && OrpheSite.track('export-csv', { count: fileBuffer.length }); } catch (_) {} // [site-kit]
```

### UDON/game.js

`UDON/game.js:847`

```js
try { window.OrpheSite && run && !run.done && state.screen === 'play' && OrpheSite.result({ game: 'UDON', outcome: 'quit', metrics: { steps: run.count, combo: run.maxCombo, timeS: run.clock / 1000 }, mode: state.mode === 'demo' ? 'demo' : state.device }); } catch (_) {} // [site-kit]
```

`UDON/game.js:951`

```js
try { window.OrpheSite && OrpheSite.result({ game: 'UDON', outcome: run.points >= run.target - 1e-9 ? 'finish' : 'quit', metrics: { steps: run.count, combo: run.maxCombo, timeS: run.clock / 1000 }, mode: state.mode === 'demo' ? 'demo' : state.device }); } catch (_) {} // [site-kit]
```

### balance-sway/balance-sway.js

`balance-sway/balance-sway.js:1018`

```js
try { window.OrpheSite && OrpheSite.track('measure-start', { mode: appState.runningDemo ? 'demo' : 'live' }); } catch (_) {} // [site-kit]
```

`balance-sway/balance-sway.js:1023`

```js
try { window.OrpheSite && appState.trial.active && OrpheSite.track('measure-done', { count: appState.trialSamples.length }); } catch (_) {} // [site-kit]
```

`balance-sway/balance-sway.js:1085`

```js
try { window.OrpheSite && OrpheSite.track('export-csv', { count: rows.length }); } catch (_) {} // [site-kit]
```

### balance-tuner/balance-tuner.js

`balance-tuner/balance-tuner.js:766`

```js
try { window.OrpheSite && appState.audioEnabled && OrpheSite.track('audio-start', { mode: appState.audioMode }); } catch (_) {} // [site-kit]
```

### calibrated-pressure/sketch.js

`calibrated-pressure/sketch.js:129`

```js
try { window.OrpheSite && OrpheSite.track('calibration-read', { mode: 'insole' }); } catch (_) {} // [site-kit]
```

### data-modes/app.js

`data-modes/app.js:672`

```js
try { window.OrpheSite && OrpheSite.track('measure-start', { mode: preset.id, count: activeIds.length }); } catch (_) {} // [site-kit]
```

`data-modes/app.js:736`

```js
try { window.OrpheSite && OrpheSite.track('measure-done', { mode: run.presetId, count: results.length }); } catch (_) {} // [site-kit]
```

### device-test/device-test.js

`device-test/device-test.js:219`

```js
try { window.OrpheSite && OrpheSite.track('measure-start', { count: tests.length }); } catch (_) {} // [site-kit]
```

`device-test/device-test.js:238`

```js
try { window.OrpheSite && OrpheSite.track('measure-done', { count: tests.length, failed }); } catch (_) {} // [site-kit]
```

### exhibition/app.js

`exhibition/app.js:550`

```js
try { window.OrpheSite && OrpheSite.track('mode-change', { mode: swapPitchRoll ? 'swapped' : 'default' }); } catch (_) {} // [site-kit]
```

### fifo-guide/app.js

`fifo-guide/app.js:393`

```js
try { window.OrpheSite && OrpheSite.track('measure-start', { mode: "fifo", count: active.length }); } catch (_) {} // [site-kit]
```

`fifo-guide/app.js:466`

```js
try { window.OrpheSite && OrpheSite.track('measure-done', { count: finalized }); } catch (_) {} // [site-kit]
```

### fifo-vs-realtime/app.js

`fifo-vs-realtime/app.js:217`

```js
try { window.OrpheSite && OrpheSite.track('measure-done', { mode: r.mode, count: grandTotal }); } catch (_) {} // [site-kit]
```

`fifo-vs-realtime/app.js:285`

```js
try { window.OrpheSite && OrpheSite.track('measure-start', { mode: 'normal', count: ids.length }); } catch (_) {} // [site-kit]
```

`fifo-vs-realtime/app.js:306`

```js
try { window.OrpheSite && OrpheSite.track('measure-start', { mode: 'fifo', count: activeIds.length }); } catch (_) {} // [site-kit]
```

### gait-report/app.js

`gait-report/app.js:248`

```js
try { window.OrpheSite && OrpheSite.track('measure-start', { mode: state.sessionSource }); } catch (_) {} // [site-kit]
```

`gait-report/app.js:256`

```js
try { window.OrpheSite && OrpheSite.track('measure-done', { mode: state.sessionSource }); } catch (_) {} // [site-kit]
```

`gait-report/app.js:300`

```js
try { window.OrpheSite && OrpheSite.track('export-csv', {}); } catch (_) {} // [site-kit]
```

### hula-motion-sonifier/app.js

`hula-motion-sonifier/app.js:1892`

```js
try { window.OrpheSite && OrpheSite.track('measure-start', {}); } catch (_) {} // [site-kit]
```

`hula-motion-sonifier/app.js:1901`

```js
try { window.OrpheSite && recorder.isRecording && OrpheSite.track('measure-done', { count: recorder.samples.length }); } catch (_) {} // [site-kit]
```

`hula-motion-sonifier/app.js:2395`

```js
try { window.OrpheSite && OrpheSite.track('audio-start', {}); } catch (_) {} // [site-kit]
```

### insole-core-combo/app.js

`insole-core-combo/app.js:328`

```js
try { window.OrpheSite && OrpheSite.track('measure-start', { mode: 'fifo-core' }); } catch (_) {} // [site-kit]
```

`insole-core-combo/app.js:349`

```js
try { window.OrpheSite && OrpheSite.track('measure-done', { mode: 'fifo-core' }); } catch (_) {} // [site-kit]
```

### lab-recorder/app.js

`lab-recorder/app.js:813`

```js
try { window.OrpheSite && OrpheSite.track('measure-start', { count: active.length, mode: "fifo" }); } catch (_) {} // [site-kit]
```

`lab-recorder/app.js:1289`

```js
try { window.OrpheSite && kind === 'csv' && OrpheSite.track('export-csv', {}); } catch (_) {} // [site-kit]
```

`lab-recorder/app.js:1302`

```js
try { window.OrpheSite && OrpheSite.track('record-saved', { count: state.trials.length }); } catch (_) {} // [site-kit]
```

### music-shoe/app.js

`music-shoe/app.js:871`

```js
try { window.OrpheSite && OrpheSite.track('measure-start', { mode: 'loop' }); } catch (_) {} // [site-kit]
```

`music-shoe/app.js:878`

```js
try { window.OrpheSite && OrpheSite.track('record-saved', { count: this.events.length }); } catch (_) {} // [site-kit]
```

### music-shoe/lab.js

`music-shoe/lab.js:100`

```js
try { window.OrpheSite && OrpheSite.track('measure-start', { mode: 'lab' }); } catch (_) {} // [site-kit]
```

`music-shoe/lab.js:128`

```js
try { window.OrpheSite && OrpheSite.track('record-saved', { count: state.takes.length }); } catch (_) {} // [site-kit]
```

`music-shoe/lab.js:165`

```js
try { window.OrpheSite && OrpheSite.track('export-csv', { count: rows.length }); } catch (_) {} // [site-kit]
```

### quaternion-validation/app.js

`quaternion-validation/app.js:376`

```js
try { window.OrpheSite && OrpheSite.track('measure-start', { mode: activeRun.type, count: ids.length }); } catch (_) {} // [site-kit]
```

`quaternion-validation/app.js:495`

```js
try { window.OrpheSite && OrpheSite.track('measure-done', { mode: run.type, count: run.deviceIds.length }); } catch (_) {} // [site-kit]
```

### showcase/app.js

`showcase/app.js:633`

```js
try { window.OrpheSite && OrpheSite.track('measure-start', { mode: 'realtime' }); } catch (_) {} // [site-kit]
```

`showcase/app.js:707`

```js
try { window.OrpheSite && OrpheSite.track('measure-start', { mode: 'fifo', count: fifoActiveIds.length }); } catch (_) {} // [site-kit]
```

`showcase/app.js:845`

```js
try { window.OrpheSite && OrpheSite.track('measure-start', { mode: 'step-analysis', count: gaitActiveIds.length }); } catch (_) {} // [site-kit]
```

### step-analysis/app.js

`step-analysis/app.js:697`

```js
try { window.OrpheSite && OrpheSite.track('measure-start', { mode: 'demo' }); } catch (_) {} // [site-kit]
```

`step-analysis/app.js:765`

```js
try { window.OrpheSite && OrpheSite.track('export-csv', { count: state.allRows.length }); } catch (_) {} // [site-kit]
```

