# Replay baseline B

Scope: AIRWALKER, POSE, OH1, CORETOOLKIT-STARTER, CORE_TIME_SYNC, SENSOR-CALIBRATION, WORKSHOP_07, p5.ORPHE.FSR_visualise_0327_submit, drum_test, ORPHE-PIANO. Examples and harness are read-only in this session. Synthetic input is not hardware/FW validation.

## Harness requests

1. **Dotted driver name (blocking FSR CLI):** `runner.mjs:safeName` currently rejects `p5.ORPHE.FSR_visualise_0327_submit`. Please accept this exact directory/driver name while continuing to reject traversal (`..`), separators and absolute paths. Needed for `run.mjs`, `self-check.mjs`, `compare.mjs` with the assigned example name.
2. **Non-gating status:** drivers with `status: partial|blocked` need explicit reporting/non-success in compare/self-check (current runner ignores status), so partial CORE coverage cannot be mistaken for camera/heart-rate/full-page coverage. Keep diagnostic screenshots/results if possible.
3. **OH1 heart-rate fixture (optional; partial until available):** `OH1/bluejelly.js` uses `optionalServices: [0x180d]`, `getPrimaryService(0x180d)`, characteristic `0x2a37`; `OH1/sketch.js:oh1.onRead` reads `data.getInt16(0)` (big endian) and writes `#bpm`. Current mock only has CORE/INSOLE services and cannot connect this heart-rate sensor. A separate fixture and validated HR payload contract are required; do not pretend an ORPHE fixture is OH1. CORE channels can be covered independently.
4. **POSE camera (known scope limit):** `POSE/sketch.js:setup` starts both MediaPipe `Camera(videoElement)` and p5 `createCapture`, requiring camera frames. No camera fixture exists. Keep this partial with screenshots and CORE stride/pronation diagnostics; do not inject `onResults` or replace pose inference to claim coverage.

5. **POSE camera-error alert blocks screenshots:** `POSE/camera_utils.js:35` calls `alert("Failed to acquire camera feed: " + c)` immediately after the observed camera permission error. This keeps `document.readyState` incomplete and a screenshot-only bridge job also stalls. Please provide dialog dismissal/capture support (prefer native `Page.handleJavaScriptDialog`), or a documented harness option to record and auto-dismiss alerts for partial diagnostics. Do not mock camera data. Need screenshot of the unmodified denied-camera page and, if reachable, independent CORE telemetry. Current initial baseline `.replay-out/run-2026-12-12T09-05-05-537Z/POSE/result.json` has the error logs but no shots.

## Verification

- Initial required LIGHT virtual self-check passed: `.replay-out/self-check-1797066209379/`.
- Baseline source commit: `8005b4b72155ed8ee156dbaa1fe842481a9bf22f`. No example, shared asset, README or harness file was edited by this session.

### Harness request updates

- Dotted names and explicit `status` handling are now present in the other session's `runner.mjs` diff. FSR CLI baseline ran successfully as a **partial diagnostic**, deliberately `ok:false`.
- The new `--motionless` flag will be used for stand controls without modifying driver/scenario files.
- Self-check currently fingerprints all of `scripts/replay`, including the other session's drivers/notes. Concurrent unrelated edits can invalidate a completed pair. If this repeatedly blocks certification, narrow the fingerprint to harness code + selected drivers + their scenarios (retain genuine shared-harness mutation detection).

### POSE startup observation

Initial baseline timed out waiting for `document.readyState === complete`. Logs: `POSE/deps.js` 404 (loaded by bundled `control_utils_3d.js`) and `Failed to acquire camera feed: NotAllowedError: Permission denied`. A diagnostic bridge run without a readiness barrier is in progress to obtain screenshots. No camera/inference result will be fabricated.


## Existing page observations (not fixed)

- `SENSOR-CALIBRATION/recorder.js`: `stopRecording()` displays statistics but the 50 ms progress interval overwrites `#recording-status` with `Recording... 0.0s` at the same deadline. Both 1-second recordings reached the completed checkmark; screenshots show the overwritten summary. Raw and converted acc/gyro are appended under the same `acc`/`gyro` types: 400 acc + 400 gyro entries per 1-second trial, mixing normalized and physical units. This baseline intentionally preserves that behavior.
- `drum_test/scripts.js:soundplay`: a later device's below-threshold `else` can clear `gesture` after an earlier device has played a sound. Observed blank gesture text while audio calls occurred 11 times. The driver records actual forwarded `SoundFile.play` calls to avoid treating blank text as no input effect.
- `p5.ORPHE.FSR_visualise_0327_submit/sketch.js`: direct load opens a named popup and hides the original body. The driver enters the same named-window route via `window.name`. The page treats quaternion components as legacy FSR values; normal motion yields negative channels and a saturated visualization. The volume-bar code says it caps at 20 but the `map` output is not clamped. None of this demonstrates real pressure compatibility.
- `POSE`: missing `deps.js`, camera permission error followed by blocking `alert`, and p5 global collision notices for `VERSION`/`lerp`. Camera inference is outside this baseline.
- `OH1/sketch.js`: HR parser uses `getInt16(0)` without interpreting flags; no HR packet compatibility claim is possible from this run. Displayed stride is only x (our forward-walk fixture has y stride, so displayed stride remains 0).

## Visual review (1440 x 900 and 390 x 844)

Opened desktop and mobile screenshots for AIRWALKER, CORETOOLKIT-STARTER, CORE_TIME_SYNC, WORKSHOP_07, SENSOR-CALIBRATION, OH1, ORPHE-PIANO, drum_test and FSR. Also opened POSE desktop/mobile after the documented alert recorder: camera area stays blank, landmark-grid labels wrap, and CORE charts receive input. Existing layout observations: home button overlaps several page headings/logos; CORETOOLKIT-STARTER canvas text clips on mobile and telemetry tables are tiny; CORE_TIME_SYNC/WORKSHOP_07/drum_test/FSR shrink to small desktop layouts on mobile; SENSOR-CALIBRATION mobile uses a very small two-column layout; OH1 columns wrap tightly; piano is responsive but uses low-contrast logo/canvas text. No CSS was changed.

### Exact self-check result

Seven complete drivers passed `REPLAY_BRIDGE=http://127.0.0.1:4300 node scripts/replay/self-check.mjs AIRWALKER CORETOOLKIT-STARTER CORE_TIME_SYNC WORKSHOP_07 SENSOR-CALIBRATION ORPHE-PIANO drum_test` with virtual clock, exact probes and writes, no unexpected errors: `.replay-out/self-check-1797066523147/summary.json`. CLI exit 0. Harness fingerprint `76dffc53891774b4bf55448c346ade4168d3dc571272bc85ae7edb25c33b2058`. Selected-input fingerprint fix from A prevents unrelated driver edits invalidating this run.

### POSE alert request resolved

Harness owner documented that the existing `initSource` is the supported dialog diagnostic route (see `_notes-A.md`, Request 5 response, and updated `docs/REPLAY.md`). POSE now records/dismisses `window.alert` into `__replayAlerts`, with its full text probed. Camera errors and missing deps remain visible in logs. No camera data/inference or page callbacks are replaced; native modal appearance is not tested.

## Facts and scope

Inputs/probes/selectors come from each assigned page's existing `index.html` and `sketch.js`; calibration uses `SENSOR-CALIBRATION/recorder.js`, drums use `drum_test/scripts.js`, and OH1 service details come from `OH1/bluejelly.js`. Synthetic packet/motion definitions come from `docs/REPLAY.md` and `scripts/replay/page-mock.js`. The scenarios do not claim physiological realism or real FW compatibility. No example README or FW field was edited. No dependency, build step, external asset, analytics or feedback code was added.

`git diff origin/develop HEAD -- <all ten assigned examples> assets` is empty, as is the working-tree diff for those paths. All runtime/page modifications seen elsewhere in git status belong to the concurrent session. No git commit, push, branch or PR action was performed.

## TODO(owner)

- Provide/validate an OH1 heart-rate wire fixture before promoting OH1 from partial.
- Choose a deterministic camera input strategy and resolve POSE's existing `deps.js`/camera failure behavior before full camera coverage; CORE-only results do not validate MediaPipe.
- Confirm the legacy FSR firmware/payload mapping before pressure coverage; normal CORE quaternion replay only tests the existing mapping code.
- Page-owning sessions should review the existing summary-timer/unit-mixing issues in SENSOR-CALIBRATION, drum gesture clearing, FSR popup/bar clamping, and mobile layout observations above.
- Real hardware/FW, camera, HR strap, audio listening, native Bluetooth permissions, Bluefy/Safari/Firefox and routes not exercised by these drivers remain unverified.

## Final driver table

`SW0` = `#switch_ble0`; `SW1` = `#switch_ble1`. Every row owns `drivers/<EXAMPLE>.json` plus the linked scenario. All clocks are virtual. Partial rows are diagnostics, never passing gates. Full probe IDs and instrumentation are listed in each driver’s `notes`.

| Example / driver | Scenario | Status | Probes prove | Stand control | UI selectors / instrumentation | Existing issues |
|---|---|---|---|---|---|---|
| [AIRWALKER](AIRWALKER.json) | [airwalker-motion.json](../scenarios/airwalker-motion.json) | ok | 2/6/9 steps at 2/5/8 s; final activity 5.47; 1600 samples | DIFF: 0 steps, activity 0 | `SW0` | No new functional bug observed; heading overlap on mobile |
| [POSE](POSE.json) | [pose-motion.json](../scenarios/pose-motion.json) | partial | stride y 62/35 cm; pronation +15/-12; chart samples 6/4; cameraResults false | DIFF: stride/pronation 0, chart samples 0/0 | `SW0, SW1; alert recorder` | Missing deps.js; denied camera; blank camera area; wrapped grid labels |
| [OH1](OH1.json) | [oh1-motion.json](../scenarios/oh1-motion.json) | partial | CORE acceleration 0.01/0.01, quaternion w 0.95/1.00 at 1.8 s; BPM empty | DIFF: CORE acceleration 0/0, quaternion 1/1; no stride events | `SW0, SW1; no #startOH1` | HR parser does not inspect flags; HR untested; cramped mobile columns |
| [CORETOOLKIT-STARTER](CORETOOLKIT-STARTER.json) | [coretoolkit-starter-motion.json](../scenarios/coretoolkit-starter-motion.json) | ok | asymmetric stride y 0.620/0.350, pronation +15/-12, both telemetry tables | DIFF: gait/stride/pronation empty; identity orientation | `SW0, SW1` | Canvas text clips on mobile; telemetry very small |
| [CORE_TIME_SYNC](CORE_TIME_SYNC.json) | [core_time_sync-motion.json](../scenarios/core_time_sync-motion.json) | ok | acc x -0.453125/z 0.8916015625; DATE_TIME writes; 3 round trips | DIFF: acc 0/0/1; time writes correctly unchanged | `button[onclick="activateNotify();"], [onclick="getCoreTime();"], [onclick="doAdjustCoreTime();"]` | Mobile scales down desktop layout |
| [SENSOR-CALIBRATION](SENSOR-CALIBRATION.json) | [sensor-calibration-motion.json](../scenarios/sensor-calibration-motion.json) | ok | 2 complete recordings; each 1300 records; max acc 3.0662374073365593 | DIFF: same record counts, max acc 1 | `SW0, [data-gesture="walk"], [data-gesture="kick_low"]` | Summary overwritten by progress timer; normalized/converted data mixed under same types |
| [WORKSHOP_07](WORKSHOP_07.json) | [workshop_07-motion.json](../scenarios/workshop_07-motion.json) | ok | 400 sample rolling buffer; DFT peak bin 6, magnitude 18.102195233410054 | DIFF: all DFT bins zero | `SW0` | Mobile scales down desktop layout |
| [p5.ORPHE.FSR_visualise_0327_submit](p5.ORPHE.FSR_visualise_0327_submit.json) | [p5.orphe.fsr_visualise_0327_submit-motion.json](../scenarios/p5.orphe.fsr_visualise_0327_submit-motion.json) | partial | legacy quat mapping: final fsr [995,-102,0,0]/[994,0,108,0]; totals 893/1102 | DIFF: [1000,0,0,0] per side; totals 1000/1000 | `SW0, SW1; named-window initSource` | Popup hides original body; no bar clamp; normal quaternions unsuitable as pressure |
| [drum_test](drum_test.json) | [drum_test-motion.json](../scenarios/drum_test-motion.json) | ok | 11 forwarded SoundFile.play calls (samples 5 and 2); asymmetric RMS | DIFF: 0 audio calls, lastGestureTime 0 | `SW0, SW1; observing SoundFile.play` | Later quiet device clears gesture text after other device played |
| [ORPHE-PIANO](ORPHE-PIANO.json) | [orphe-piano-motion.json](../scenarios/orphe-piano-motion.json) | ok | progress 17/52/70, scenes 3/7/9; final G#4/A#6; 30 LED writes | DIFF: progress 0, scene 1, no note/LED commands | `SW0, SW1, #soundToggle` | Low-contrast logo/canvas text; no new functional bug observed |

## Recorded baseline and negative-control values

All ten stand runs changed the sensor-dependent probes and failed their driving assertion as expected. The seven complete baseline runs have no unexpected errors or unsupported writes; OH1/FSR execute without errors but remain partial; POSE retains missing-dependency and camera errors. Stand failure is expected negative-control evidence, not a baseline failure.

Commands used (all with `REPLAY_BRIDGE=http://127.0.0.1:4300`):

```sh
node scripts/replay/run.mjs AIRWALKER CORETOOLKIT-STARTER CORE_TIME_SYNC SENSOR-CALIBRATION WORKSHOP_07 drum_test ORPHE-PIANO OH1 p5.ORPHE.FSR_visualise_0327_submit
node scripts/replay/run.mjs POSE
node scripts/replay/run.mjs AIRWALKER CORETOOLKIT-STARTER CORE_TIME_SYNC WORKSHOP_07 SENSOR-CALIBRATION --motionless
node scripts/replay/run.mjs OH1 ORPHE-PIANO drum_test p5.ORPHE.FSR_visualise_0327_submit --motionless
node scripts/replay/run.mjs POSE --motionless
```

All seven final complete baselines also match their self-check probes, comparable writes and driver hashes exactly. All ten driver JSONs/initSource snippets passed parse/buildJob validation. No pixel hashes are used. The base/current `compare.mjs` command was not run in this session; unchanged page/assets source against origin/develop and the exact same-page self-check are the baseline evidence.

### AIRWALKER

- Baseline: `.replay-out/run-2026-12-12T09-11-08-640Z/AIRWALKER/result.json`.
- Stand: `.replay-out/run-2026-12-12T09-07-01-815Z/AIRWALKER/result.json`.
- Screenshots reviewed: desktop end/result and mobile, 1440×900 / 390×844. Artifacts in baseline directory.
- Baseline errors: `[]`.

Exact baseline probes:

```json
{"probe:behavior:2000":{"steps":2,"active":true,"accCount":400,"activity":"5.47","summary":["2","0.3","0.007","00:00:01 "],"recent":[0.0625,0.0625,0.0625,0.0625]},"probe:behavior:5000":{"steps":6,"active":true,"accCount":1000,"activity":"2.77","summary":["6","0.9","0.021","00:00:04 "],"recent":[1.0052245571955285,1.004404640517778,1.0035642739995847,1.0028118966975408]},"probe:behavior:8000":{"steps":9,"active":true,"accCount":1600,"activity":"5.47","summary":["9","1.3","0.032","00:00:07 "],"recent":[0.0625,0.0625,0.0625,0.0625]}}
```

Exact stand probes:

```json
{"probe:behavior:2000":{"steps":0,"active":false,"accCount":400,"activity":"0.00","summary":["0","0","0","00:00:00"],"recent":[0.0625,0.0625,0.0625,0.0625]},"probe:behavior:5000":{"steps":0,"active":false,"accCount":1000,"activity":"0.00","summary":["0","0","0","00:00:00"],"recent":[0.0625,0.0625,0.0625,0.0625]},"probe:behavior:8000":{"steps":0,"active":false,"accCount":1600,"activity":"0.00","summary":["0","0","0","00:00:00"],"recent":[0.0625,0.0625,0.0625,0.0625]}}
```

### POSE

- Baseline: `.replay-out/run-2026-12-12T09-12-51-558Z/POSE/result.json`.
- Stand: `.replay-out/run-2026-12-12T09-12-53-224Z/POSE/result.json`.
- Screenshots reviewed: desktop end/result and mobile, 1440×900 / 390×844. Artifacts in baseline directory.
- Baseline errors: `["[log:error] Failed to load resource: the server responded with a status of 404 (Not Found) http://127.0.0.1:4300/w/ex-replay/POSE/deps.js", "[error] Failed to acquire camera feed: NotAllowedError: Permission denied", "[exception] Uncaught (in promise) NotAllowedError: Permission denied @http://127.0.0.1:4300/w/ex-replay/POSE/index.html:0"]`.

Exact baseline probes:

```json
{"probe:behavior:2000":{"stride":[{"x":0,"y":62.00000047683716,"z":0},{"x":0,"y":34.99999940395355,"z":0}],"pronation":[{"x":15,"y":15,"z":15,"angle":12},{"x":-12,"y":-12,"z":-12,"angle":12}],"samples":[2,1],"cameraResults":false},"probe:behavior:6000":{"stride":[{"x":0,"y":62.00000047683716,"z":0},{"x":0,"y":34.99999940395355,"z":0}],"pronation":[{"x":15,"y":15,"z":15,"angle":12},{"x":-12,"y":-12,"z":-12,"angle":12}],"samples":[6,4],"cameraResults":false},"probe:camera-alerts:6000":["Failed to acquire camera feed: NotAllowedError: Permission denied"]}
```

Exact stand probes:

```json
{"probe:behavior:2000":{"stride":[{"x":0,"y":0,"z":0},{"x":0,"y":0,"z":0}],"pronation":[{"x":0,"y":0,"z":0,"angle":0},{"x":0,"y":0,"z":0,"angle":0}],"samples":[0,0],"cameraResults":false},"probe:behavior:6000":{"stride":[{"x":0,"y":0,"z":0},{"x":0,"y":0,"z":0}],"pronation":[{"x":0,"y":0,"z":0,"angle":0},{"x":0,"y":0,"z":0,"angle":0}],"samples":[0,0],"cameraResults":false},"probe:camera-alerts:6000":["Failed to acquire camera feed: NotAllowedError: Permission denied"]}
```

### OH1

- Baseline: `.replay-out/run-2026-12-12T09-11-08-640Z/OH1/result.json`.
- Stand: `.replay-out/run-2026-12-12T09-08-44-305Z/OH1/result.json`.
- Screenshots reviewed: desktop end/result and mobile, 1440×900 / 390×844. Artifacts in baseline directory.
- Baseline errors: `[]`.

Exact baseline probes:

```json
{"probe:behavior:1800":{"core":[{"acc":"0.01","quat":"0.95","stride":"0.00"},{"acc":"0.01","quat":"1.00","stride":"0.00"}],"heartRate":""},"probe:behavior:5600":{"core":[{"acc":"0.00","quat":"1.00","stride":"0.00"},{"acc":"0.00","quat":"1.00","stride":"0.00"}],"heartRate":""}}
```

Exact stand probes:

```json
{"probe:behavior:1800":{"core":[{"acc":"0.00","quat":"1.00","stride":""},{"acc":"0.00","quat":"1.00","stride":""}],"heartRate":""},"probe:behavior:5600":{"core":[{"acc":"0.00","quat":"1.00","stride":""},{"acc":"0.00","quat":"1.00","stride":""}],"heartRate":""}}
```

### CORETOOLKIT-STARTER

- Baseline: `.replay-out/run-2026-12-12T09-11-08-640Z/CORETOOLKIT-STARTER/result.json`.
- Stand: `.replay-out/run-2026-12-12T09-07-01-815Z/CORETOOLKIT-STARTER/result.json`.
- Screenshots reviewed: desktop end/result and mobile, 1440×900 / 390×844. Artifacts in baseline directory.
- Baseline errors: `[]`.

Exact baseline probes:

```json
{"probe:behavior:1800":[{"sq":["0.951","0.095","0.294","-0.029"],"el":[null,"0.600","0.200","0.000"],"sd":[null,"0.000","0.030","0.003"],"svg":[null,"0.000","0.000","0.000"],"sva":[null,"0.217","-15.352","2.789"],"gait":["1","1","0.000","0.620"],"stride":["12.000","0.000","0.620","0.000"],"pronation":["1.000","15.000","15.000","15.000"]},{"sq":["0.998","-0.037","-0.050","-0.002"],"el":[null,"-0.100","-0.075","0.000"],"sd":[null,"0.000","0.036","0.006"],"svg":[null,"-0.044","-0.059","-0.004"],"sva":[null,"0.139","2.366","1.564"],"gait":["1","1","0.000","0.350"],"stride":["12.000","0.000","0.350","0.000"],"pronation":["1.000","-12.000","-12.000","-12.000"]}],"probe:behavior:5600":[{"sq":["1.000","0.000","0.000","0.000"],"el":[null,"0.000","0.000","0.000"],"sd":[null,"0.000","0.000","0.000"],"svg":[null,"0.000","0.000","0.000"],"sva":[null,"0.000","0.000","1.000"],"gait":["1","1","0.000","3.100"],"stride":["12.000","0.000","0.620","0.000"],"pronation":["1.000","15.000","15.000","15.000"]},{"sq":["1.000","0.000","0.000","0.000"],"el":[null,"0.000","0.000","0.000"],"sd":[null,"0.000","0.000","0.000"],"svg":[null,"0.000","0.000","0.000"],"sva":[null,"0.000","0.000","1.000"],"gait":["1","1","0.000","1.400"],"stride":["12.000","0.000","0.350","0.000"],"pronation":["1.000","-12.000","-12.000","-12.000"]}]}
```

Exact stand probes:

```json
{"probe:behavior:1800":[{"sq":["1.000","0.000","0.000","0.000"],"el":[null,"0.000","0.000","0.000"],"sd":[null,"0.000","0.000","0.000"],"svg":[null,"0.000","0.000","0.000"],"sva":[null,"0.000","0.000","1.000"],"gait":["","","",""],"stride":["","","",""],"pronation":["","","",""]},{"sq":["1.000","0.000","0.000","0.000"],"el":[null,"0.000","0.000","0.000"],"sd":[null,"0.000","0.000","0.000"],"svg":[null,"0.000","0.000","0.000"],"sva":[null,"0.000","0.000","1.000"],"gait":["","","",""],"stride":["","","",""],"pronation":["","","",""]}],"probe:behavior:5600":[{"sq":["1.000","0.000","0.000","0.000"],"el":[null,"0.000","0.000","0.000"],"sd":[null,"0.000","0.000","0.000"],"svg":[null,"0.000","0.000","0.000"],"sva":[null,"0.000","0.000","1.000"],"gait":["","","",""],"stride":["","","",""],"pronation":["","","",""]},{"sq":["1.000","0.000","0.000","0.000"],"el":[null,"0.000","0.000","0.000"],"sd":[null,"0.000","0.000","0.000"],"svg":[null,"0.000","0.000","0.000"],"sva":[null,"0.000","0.000","1.000"],"gait":["","","",""],"stride":["","","",""],"pronation":["","","",""]}]}
```

### CORE_TIME_SYNC

- Baseline: `.replay-out/run-2026-12-12T09-11-08-640Z/CORE_TIME_SYNC/result.json`.
- Stand: `.replay-out/run-2026-12-12T09-07-01-815Z/CORE_TIME_SYNC/result.json`.
- Screenshots reviewed: desktop end/result and mobile, 1440×900 / 390×844. Artifacts in baseline directory.
- Baseline errors: `[]`.

Exact baseline probes:

```json
{"probe:behavior:1000":{"acc":"x:-0.31982421875, y:0, z:0.94775390625","timestamp":"YY MM DD HH MM SS ss: 24 01 01 09 00 01 00 ","sync":"Result: \n            取得した各round trip値[0,0,0]\n            round trip合計値：0[ms]\n            round trip平均値：0[ms]\n            round trip平均値/2：0[ms]\n            PC現在時刻：1704067201200\n            CR設定時刻：1704067201200","timeWrites":[[24,1,1,9,0,0,79],[24,1,1,9,0,1,20]]},"probe:behavior:4000":{"acc":"x:-0.31982421875, y:0, z:0.94775390625","timestamp":"YY MM DD HH MM SS ss: 24 01 01 09 00 01 00 ","sync":"Result: \n            取得した各round trip値[0,0,0]\n            round trip合計値：0[ms]\n            round trip平均値：0[ms]\n            round trip平均値/2：0[ms]\n            PC現在時刻：1704067201200\n            CR設定時刻：1704067201200","timeWrites":[[24,1,1,9,0,0,79],[24,1,1,9,0,1,20]]},"probe:behavior:6000":{"acc":"x:-0.453125, y:0, z:0.8916015625","timestamp":"YY MM DD HH MM SS ss: 24 01 01 09 00 01 00 ","sync":"Result: \n            取得した各round trip値[0,0,0]\n            round trip合計値：0[ms]\n            round trip平均値：0[ms]\n            round trip平均値/2：0[ms]\n            PC現在時刻：1704067201200\n            CR設定時刻：1704067201200","timeWrites":[[24,1,1,9,0,0,79],[24,1,1,9,0,1,20]]}}
```

Exact stand probes:

```json
{"probe:behavior:1000":{"acc":"x:0, y:0, z:1","timestamp":"YY MM DD HH MM SS ss: 24 01 01 09 00 01 00 ","sync":"Result: \n            取得した各round trip値[0,0,0]\n            round trip合計値：0[ms]\n            round trip平均値：0[ms]\n            round trip平均値/2：0[ms]\n            PC現在時刻：1704067201200\n            CR設定時刻：1704067201200","timeWrites":[[24,1,1,9,0,0,79],[24,1,1,9,0,1,20]]},"probe:behavior:4000":{"acc":"x:0, y:0, z:1","timestamp":"YY MM DD HH MM SS ss: 24 01 01 09 00 01 00 ","sync":"Result: \n            取得した各round trip値[0,0,0]\n            round trip合計値：0[ms]\n            round trip平均値：0[ms]\n            round trip平均値/2：0[ms]\n            PC現在時刻：1704067201200\n            CR設定時刻：1704067201200","timeWrites":[[24,1,1,9,0,0,79],[24,1,1,9,0,1,20]]},"probe:behavior:6000":{"acc":"x:0, y:0, z:1","timestamp":"YY MM DD HH MM SS ss: 24 01 01 09 00 01 00 ","sync":"Result: \n            取得した各round trip値[0,0,0]\n            round trip合計値：0[ms]\n            round trip平均値：0[ms]\n            round trip平均値/2：0[ms]\n            PC現在時刻：1704067201200\n            CR設定時刻：1704067201200","timeWrites":[[24,1,1,9,0,0,79],[24,1,1,9,0,1,20]]}}
```

### SENSOR-CALIBRATION

- Baseline: `.replay-out/run-2026-12-12T09-11-08-640Z/SENSOR-CALIBRATION/result.json`.
- Stand: `.replay-out/run-2026-12-12T09-07-01-815Z/SENSOR-CALIBRATION/result.json`.
- Screenshots reviewed: desktop end/result and mobile, 1440×900 / 390×844. Artifacts in baseline directory.
- Baseline errors: `[]`.

Exact baseline probes:

```json
{"probe:behavior:2400":{"recordings":[{"gesture":"walk","duration":1000,"sampleCount":1300,"types":{"acc":400,"quat":250,"gyro":400,"euler":250},"acc":[{"x":-0.020538330078125,"y":0,"z":0.061431884765625},{"x":-0.32861328125,"y":0,"z":0.98291015625},{"x":-0.040740966796875,"y":0,"z":0.05828857421875},{"x":-0.65185546875,"y":0,"z":0.9326171875},{"x":-0.06024169921875,"y":0,"z":0.053192138671875},{"x":-0.9638671875,"y":0,"z":0.85107421875}],"maxAcc":3.0662374073365593}],"total":"1","summary":"Recording... 0.0s"},"probe:behavior:6800":{"recordings":[{"gesture":"walk","duration":1000,"sampleCount":1300,"types":{"acc":400,"quat":250,"gyro":400,"euler":250},"acc":[{"x":-0.020538330078125,"y":0,"z":0.061431884765625},{"x":-0.32861328125,"y":0,"z":0.98291015625},{"x":-0.040740966796875,"y":0,"z":0.05828857421875},{"x":-0.65185546875,"y":0,"z":0.9326171875},{"x":-0.06024169921875,"y":0,"z":0.053192138671875},{"x":-0.9638671875,"y":0,"z":0.85107421875}],"maxAcc":3.0662374073365593},{"gesture":"kick_low","duration":1000,"sampleCount":1300,"types":{"acc":400,"quat":250,"gyro":400,"euler":250},"acc":[{"x":-0.181884765625,"y":0,"z":-0.045623779296875},{"x":-2.91015625,"y":0,"z":-0.72998046875},{"x":-0.183868408203125,"y":0,"z":-0.049041748046875},{"x":-2.94189453125,"y":0,"z":-0.78466796875},{"x":-0.18475341796875,"y":0,"z":-0.05059814453125},{"x":-2.9560546875,"y":0,"z":-0.8095703125}],"maxAcc":3.0662374073365593}],"total":"2","summary":"Recording... 0.0s"},"probe:behavior:7200":{"recordings":[{"gesture":"walk","duration":1000,"sampleCount":1300,"types":{"acc":400,"quat":250,"gyro":400,"euler":250},"acc":[{"x":-0.020538330078125,"y":0,"z":0.061431884765625},{"x":-0.32861328125,"y":0,"z":0.98291015625},{"x":-0.040740966796875,"y":0,"z":0.05828857421875},{"x":-0.65185546875,"y":0,"z":0.9326171875},{"x":-0.06024169921875,"y":0,"z":0.053192138671875},{"x":-0.9638671875,"y":0,"z":0.85107421875}],"maxAcc":3.0662374073365593},{"gesture":"kick_low","duration":1000,"sampleCount":1300,"types":{"acc":400,"quat":250,"gyro":400,"euler":250},"acc":[{"x":-0.181884765625,"y":0,"z":-0.045623779296875},{"x":-2.91015625,"y":0,"z":-0.72998046875},{"x":-0.183868408203125,"y":0,"z":-0.049041748046875},{"x":-2.94189453125,"y":0,"z":-0.78466796875},{"x":-0.18475341796875,"y":0,"z":-0.05059814453125},{"x":-2.9560546875,"y":0,"z":-0.8095703125}],"maxAcc":3.0662374073365593}],"total":"2","summary":"Recording... 0.0s"}}
```

Exact stand probes:

```json
{"probe:behavior:2400":{"recordings":[{"gesture":"walk","duration":1000,"sampleCount":1300,"types":{"acc":400,"quat":250,"gyro":400,"euler":250},"acc":[{"x":0,"y":0,"z":0.0625},{"x":0,"y":0,"z":1},{"x":0,"y":0,"z":0.0625},{"x":0,"y":0,"z":1},{"x":0,"y":0,"z":0.0625},{"x":0,"y":0,"z":1}],"maxAcc":1}],"total":"1","summary":"Recording... 0.0s"},"probe:behavior:6800":{"recordings":[{"gesture":"walk","duration":1000,"sampleCount":1300,"types":{"acc":400,"quat":250,"gyro":400,"euler":250},"acc":[{"x":0,"y":0,"z":0.0625},{"x":0,"y":0,"z":1},{"x":0,"y":0,"z":0.0625},{"x":0,"y":0,"z":1},{"x":0,"y":0,"z":0.0625},{"x":0,"y":0,"z":1}],"maxAcc":1},{"gesture":"kick_low","duration":1000,"sampleCount":1300,"types":{"acc":400,"quat":250,"gyro":400,"euler":250},"acc":[{"x":0,"y":0,"z":0.0625},{"x":0,"y":0,"z":1},{"x":0,"y":0,"z":0.0625},{"x":0,"y":0,"z":1},{"x":0,"y":0,"z":0.0625},{"x":0,"y":0,"z":1}],"maxAcc":1}],"total":"2","summary":"Recording... 0.0s"},"probe:behavior:7200":{"recordings":[{"gesture":"walk","duration":1000,"sampleCount":1300,"types":{"acc":400,"quat":250,"gyro":400,"euler":250},"acc":[{"x":0,"y":0,"z":0.0625},{"x":0,"y":0,"z":1},{"x":0,"y":0,"z":0.0625},{"x":0,"y":0,"z":1},{"x":0,"y":0,"z":0.0625},{"x":0,"y":0,"z":1}],"maxAcc":1},{"gesture":"kick_low","duration":1000,"sampleCount":1300,"types":{"acc":400,"quat":250,"gyro":400,"euler":250},"acc":[{"x":0,"y":0,"z":0.0625},{"x":0,"y":0,"z":1},{"x":0,"y":0,"z":0.0625},{"x":0,"y":0,"z":1},{"x":0,"y":0,"z":0.0625},{"x":0,"y":0,"z":1}],"maxAcc":1}],"total":"2","summary":"Recording... 0.0s"}}
```

### WORKSHOP_07

- Baseline: `.replay-out/run-2026-12-12T09-11-08-640Z/WORKSHOP_07/result.json`.
- Stand: `.replay-out/run-2026-12-12T09-07-01-815Z/WORKSHOP_07/result.json`.
- Screenshots reviewed: desktop end/result and mobile, 1440×900 / 390×844. Artifacts in baseline directory.
- Baseline errors: `[]`.

Exact baseline probes:

```json
{"probe:behavior:2200":{"samples":400,"tail":[-0.00286865234375,0.005767822265625,0.01434326171875,0.022796630859375,0.031005859375,0.0389404296875,0.046478271484375,0.0535888671875],"powers":[0,2.587037247895738e-16,0.00032113201166703817,1.9934095737214733e-15,4.025479556845686e-15,8.829966913329477e-15,18.102195233410054,4.219867465431165e-15,1.1848237568184907e-14,1.493475013799517e-16,0.0002005196908661761,4.634855206476896e-15,4.095338253562415e-15,4.073291778766131e-15,5.6932820496245094e-05,5.056717444716191e-15,1.7524107522421954e-15,3.8791039090626916e-15,0.08259139298351453,4.713164194021403e-15,2.335316674836615e-15,2.0574288473312652e-15,0.00047009582237844265,3.3054562946364663e-16],"peakBin":6},"probe:behavior:3200":{"samples":400,"tail":[-0.00286865234375,0.005767822265625,0.01434326171875,0.022796630859375,0.031005859375,0.0389404296875,0.046478271484375,0.0535888671875],"powers":[0,2.587037247895738e-16,0.00032113201166703817,1.9934095737214733e-15,4.025479556845686e-15,8.829966913329477e-15,18.102195233410054,4.219867465431165e-15,1.1848237568184907e-14,1.493475013799517e-16,0.0002005196908661761,4.634855206476896e-15,4.095338253562415e-15,4.073291778766131e-15,5.6932820496245094e-05,5.056717444716191e-15,1.7524107522421954e-15,3.8791039090626916e-15,0.08259139298351453,4.713164194021403e-15,2.335316674836615e-15,2.0574288473312652e-15,0.00047009582237844265,3.3054562946364663e-16],"peakBin":6}}
```

Exact stand probes:

```json
{"probe:behavior:2200":{"samples":400,"tail":[0,0,0,0,0,0,0,0],"powers":[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"peakBin":1},"probe:behavior:3200":{"samples":400,"tail":[0,0,0,0,0,0,0,0],"powers":[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"peakBin":1}}
```

### p5.ORPHE.FSR_visualise_0327_submit

- Baseline: `.replay-out/run-2026-12-12T09-11-08-640Z/p5.ORPHE.FSR_visualise_0327_submit/result.json`.
- Stand: `.replay-out/run-2026-12-12T09-08-44-305Z/p5.ORPHE.FSR_visualise_0327_submit/result.json`.
- Screenshots reviewed: desktop end/result and mobile, 1440×900 / 390×844. Artifacts in baseline directory.
- Baseline errors: `[]`.

Exact baseline probes:

```json
{"probe:behavior:1800":{"fsr":[{"left":989,"toe":-146,"right":0,"heel":0},{"left":994,"toe":0,"right":108,"heel":0}],"volume":[1,0,0,0,1,0,1,0],"total":["843","1102"]},"probe:behavior:5800":{"fsr":[{"left":995,"toe":-102,"right":0,"heel":0},{"left":994,"toe":0,"right":108,"heel":0}],"volume":[1,0,0,0,1,0,1,0],"total":["893","1102"]}}
```

Exact stand probes:

```json
{"probe:behavior:1800":{"fsr":[{"left":1000,"toe":0,"right":0,"heel":0},{"left":1000,"toe":0,"right":0,"heel":0}],"volume":[1,0,0,0,1,0,0,0],"total":["1000","1000"]},"probe:behavior:5800":{"fsr":[{"left":1000,"toe":0,"right":0,"heel":0},{"left":1000,"toe":0,"right":0,"heel":0}],"volume":[1,0,0,0,1,0,0,0],"total":["1000","1000"]}}
```

### drum_test

- Baseline: `.replay-out/run-2026-12-12T09-11-08-640Z/drum_test/result.json`.
- Stand: `.replay-out/run-2026-12-12T09-08-44-305Z/drum_test/result.json`.
- Screenshots reviewed: desktop end/result and mobile, 1440×900 / 390×844. Artifacts in baseline directory.
- Baseline errors: `[]`.

Exact baseline probes:

```json
{"probe:behavior:2000":{"stage":5,"gesture":"","acc":[{"x":0.06055464540887855,"y":0,"z":0.045046184969998085},{"x":0,"y":0.04283063702329769,"z":0.04551347750493054}],"euler":[{"pitch":0.390327486122199,"roll":0,"yaw":0},{"pitch":0,"roll":0.7551913978966669,"yaw":0}],"lastGestureTime":3900,"notes":[{"sample":5,"at":2350},{"sample":5,"at":2866.6666666666665},{"sample":5,"at":3383.3333333333335},{"sample":5,"at":3900}]},"probe:behavior:6000":{"stage":5,"gesture":"","acc":[{"x":0.06055464540887855,"y":0,"z":0.045046184969998085},{"x":0,"y":0.03363617364080458,"z":0.05267839197571025}],"euler":[{"pitch":0.390327486122199,"roll":0,"yaw":0},{"pitch":0,"roll":0.56882038983926,"yaw":0}],"lastGestureTime":7666.666666666667,"notes":[{"sample":5,"at":2350},{"sample":5,"at":2866.6666666666665},{"sample":5,"at":3383.3333333333335},{"sample":5,"at":3900},{"sample":5,"at":4416.666666666667},{"sample":2,"at":5083.333333333333},{"sample":2,"at":5600},{"sample":2,"at":6116.666666666667},{"sample":2,"at":6633.333333333333},{"sample":2,"at":7150},{"sample":2,"at":7666.666666666667}]}}
```

Exact stand probes:

```json
{"probe:behavior:2000":{"stage":5,"gesture":"","acc":[{"x":0,"y":0,"z":0.0625},{"x":0,"y":0,"z":0.0625}],"euler":[{"pitch":0,"roll":0,"yaw":0},{"pitch":0,"roll":0,"yaw":0}],"lastGestureTime":0,"notes":[]},"probe:behavior:6000":{"stage":5,"gesture":"","acc":[{"x":0,"y":0,"z":0.0625},{"x":0,"y":0,"z":0.0625}],"euler":[{"pitch":0,"roll":0,"yaw":0},{"pitch":0,"roll":0,"yaw":0}],"lastGestureTime":0,"notes":[]}}
```

### ORPHE-PIANO

- Baseline: `.replay-out/run-2026-12-12T09-11-08-640Z/ORPHE-PIANO/result.json`.
- Stand: `.replay-out/run-2026-12-12T09-08-44-305Z/ORPHE-PIANO/result.json`.
- Screenshots reviewed: desktop end/result and mobile, 1440×900 / 390×844. Artifacts in baseline directory.
- Baseline errors: `[]`.

Exact baseline probes:

```json
{"probe:behavior:2000":{"progress":"17","scene":"Scene 3 auto","notes":[{"note":"G5","motion":"step heel fall 1/8"},{"note":"B4","motion":"kick fall 5/8"}],"led":[{"device":1,"bytes":[2,1,1]},{"device":0,"bytes":[2,1,3]},{"device":1,"bytes":[2,1,3]},{"device":0,"bytes":[2,1,1]},{"device":0,"bytes":[2,1,4]},{"device":1,"bytes":[2,1,1]},{"device":0,"bytes":[2,1,1]}]},"probe:behavior:6000":{"progress":"52","scene":"Scene 7 auto","notes":[{"note":"C#6","motion":"step heel fall 3/8"},{"note":"F6","motion":"kick fall 1/8"}],"led":[{"device":1,"bytes":[2,1,1]},{"device":0,"bytes":[2,1,3]},{"device":1,"bytes":[2,1,3]},{"device":0,"bytes":[2,1,1]},{"device":0,"bytes":[2,1,4]},{"device":1,"bytes":[2,1,1]},{"device":0,"bytes":[2,1,1]},{"device":1,"bytes":[2,1,3]},{"device":0,"bytes":[2,1,2]},{"device":0,"bytes":[2,1,1]},{"device":1,"bytes":[2,1,2]},{"device":1,"bytes":[2,1,1]},{"device":0,"bytes":[2,1,1]},{"device":0,"bytes":[2,1,2]},{"device":1,"bytes":[2,1,4]},{"device":0,"bytes":[2,1,3]},{"device":1,"bytes":[2,1,2]},{"device":0,"bytes":[2,1,4]},{"device":0,"bytes":[2,1,3]},{"device":1,"bytes":[2,1,1]},{"device":0,"bytes":[2,1,3]}]},"probe:behavior:10000":{"progress":"70","scene":"Scene 9 auto","notes":[{"note":"G#4","motion":"step heel fall 5/8"},{"note":"A#6","motion":"step heel fall 1/8"}],"led":[{"device":1,"bytes":[2,1,1]},{"device":0,"bytes":[2,1,3]},{"device":1,"bytes":[2,1,3]},{"device":0,"bytes":[2,1,1]},{"device":0,"bytes":[2,1,4]},{"device":1,"bytes":[2,1,1]},{"device":0,"bytes":[2,1,1]},{"device":1,"bytes":[2,1,3]},{"device":0,"bytes":[2,1,2]},{"device":0,"bytes":[2,1,1]},{"device":1,"bytes":[2,1,2]},{"device":1,"bytes":[2,1,1]},{"device":0,"bytes":[2,1,1]},{"device":0,"bytes":[2,1,2]},{"device":1,"bytes":[2,1,4]},{"device":0,"bytes":[2,1,3]},{"device":1,"bytes":[2,1,2]},{"device":0,"bytes":[2,1,4]},{"device":0,"bytes":[2,1,3]},{"device":1,"bytes":[2,1,1]},{"device":0,"bytes":[2,1,3]},{"device":1,"bytes":[2,1,2]},{"device":0,"bytes":[2,1,2]},{"device":0,"bytes":[2,1,1]},{"device":0,"bytes":[2,1,3]},{"device":0,"bytes":[2,1,3]},{"device":1,"bytes":[2,1,1]},{"device":1,"bytes":[2,1,1]},{"device":0,"bytes":[2,1,3]},{"device":0,"bytes":[2,1,1]}]}}
```

Exact stand probes:

```json
{"probe:behavior:2000":{"progress":"0","scene":"Scene 1 auto","notes":[{"note":"--","motion":"streaming"},{"note":"--","motion":"streaming"}],"led":[]},"probe:behavior:6000":{"progress":"0","scene":"Scene 1 auto","notes":[{"note":"--","motion":"streaming"},{"note":"--","motion":"streaming"}],"led":[]},"probe:behavior:10000":{"progress":"0","scene":"Scene 1 auto","notes":[{"note":"--","motion":"streaming"},{"note":"--","motion":"streaming"}],"led":[]}}
```

## Partial status guard verification

`node scripts/replay/self-check.mjs OH1 POSE p5.ORPHE.FSR_visualise_0327_submit` exited 1 as intended. All three report `incomplete-driver`, never PASS. Their diagnostic probes were identical across the two runs, but this does not promote them to gates. Report: `.replay-out/self-check-1797066829441/summary.json`. POSE still preserves its camera/dependency errors.

## Harness requests

### From the orchestrator (2026-12-12): time-sync writes make a presentation-only change look like a difference

Field report from the first real use of `compare.mjs` (integration worktree, three brushed-up pilot pages):
`LIGHT` was reported as different although its scripts are byte-identical:

```
base    writes[1].bytes = [24, 1, 1, 9, 0, 0, 79]
current writes[1].bytes = [24, 1, 1, 9, 0, 0, 73]     first difference: $.1.bytes.6
```

The brushed-up page loads two more deferred scripts and fetches `catalog.json` / `guide.json`, so the page
reaches "connect" a few virtual milliseconds earlier or later, and the datetime the SDK writes to the device on
connect (command 24) carries that offset. This is not a behaviour change of the example, and it will happen on
every brushed-up page, so the gate would fail everywhere.

Please fix it in the harness (not per driver), with a test, and document it in `docs/REPLAY.md`:

1. Preferred: make the comparison robust by construction — writes whose payload is the current time
   (identify them from the SDK source: `src/protocol/datetime.ts`, `src/device/time-sync.ts`,
   `src/protocol/commands.ts` in the reference checkout) are compared by command and length, with the time
   fields masked; list exactly which commands are treated this way and why.
2. Also check whether probes can suffer the same shift: a page that becomes ready N ms earlier sees the
   scenario at a different phase. If scenario playback starts at "page loaded" rather than at "driver says
   go", make it start at an explicit, driver-controlled instant after the page is settled (the same virtual
   time on base and current), so extra presentation scripts cannot shift the input relative to the logic.
   Prove it: add a test page fixture with and without an extra deferred script + fetch, and show identical
   probes and writes.
3. Re-run `self-check --all` afterwards.
