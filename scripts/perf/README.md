# Real-time input profiling

Development-only scripts. Never load `probe.js` on a public page. No dependencies are installed.

The render bridge must already be running at `http://127.0.0.1:4300`. These tools do not launch a browser or use the owner's ports 8080/8081. Results are local JSON in `.preview/perf/`; screenshots are in the selected bridge root's `.shots/perf/`.

Prepare immutable local reference pages inside this worktree (run before editing pages):

```sh
mkdir -p .preview/perf-develop .preview/perf-before
git archive origin/develop | tar -x -C .preview/perf-develop
git archive HEAD GAME-BOXING GAME-SHOOTING2 assets scripts/replay catalog.json | tar -x -C .preview/perf-before
```

Run one page, with 60 seconds of **real**, not virtual, input:

```sh
node scripts/perf/run.mjs GAME-BOXING before 60000
PERF_TAG=after node scripts/perf/run.mjs GAME-BOXING renewal 60000
node scripts/perf/run.mjs GAME-HURDLE-2D-VS develop 60000
node scripts/perf/run.mjs GAME-HURDLE-2D-VS final 60000
PERF_PRIMARY=1 PERF_TAG=secondary-v6 node scripts/perf/run.mjs GAME-HURDLE-2D-VS final 60000
PERF_PRIMARY=1 PERF_PATCH=1 PERF_TAG=grouped-v6 node scripts/perf/run.mjs GAME-HURDLE-2D-VS final 60000
PERF_INPUT=hand PERF_TAG=hand-before node scripts/perf/run.mjs GAME-SHOOTING2 before 60000
PERF_INPUT=hand PERF_TAG=hand-after node scripts/perf/run.mjs GAME-SHOOTING2 renewal 60000
PERF_INPUT=stand PERF_TAG=stand node scripts/perf/run.mjs GAME-SHOOTING2 renewal 60000
PERF_MATCH=1 PERF_TAG=match node scripts/perf/run.mjs GAME-SUPER-BOXING renewal 60000
PERF_WORKERS=3 node scripts/perf/sweep.mjs
node scripts/perf/retry.mjs GAME-SUPER-JUMP
node scripts/perf/summarize.mjs
```

`renewal` uses the working tree, `before` the saved HEAD pages, `develop` the saved origin/develop pages, and `final` the **read-only** `ex-adopt` bridge root (whose v0.6.0 URLs the bridge resolves to local bundles). `PERF_TAG` prevents overwriting results. `comparisons.mjs` runs the comparison matrix serially. The bridge has a global four-run limit; concurrent jobs affect CPU timings, so use serial reruns when comparing small differences.

The sweep uses existing replay drivers and fixtures. For pages without a driver it connects visible toolkit switches and tries the existing start button; this is an input-load sweep, not a claim that every game mode is exercised. Inspect `autoSetup`, `replay.devices`, `packets`, instance roles, and **all logs**. A zero-input/error run is not a successful measurement. OH1, camera, FIFO, and calibration commands can exceed the mock's coverage.

`retry.mjs` retains the prior result in `perf/attempts/` before remeasuring named pages. With no names it retries bridge failures or zero-input runs. Native prompts are cancelled (no ranking names submitted), alerts recorded, and confirmations declined. `PERF_MATCH=1` enters SUPER-BOXING through its existing skip-calibration and opponent UI, then supplies sensor input; it does not invoke its simulator or keyboard punches. Idle/title-screen and game-over time remain part of other runs unless their driver starts and keeps a game active.

## What is measured

- Packet boundary: the replay characteristic's `characteristicvaluechanged` dispatch, not a direct call into game logic.
- Wildcard events: the overlay's `acc / converted_acc / press / quat` predicate, on **each actual page instance**. Serial packet denominator is distinct CORE header-50 serials. CORE header-40 has no serial: its event/packet ratio can only use this fixture's known 50 notifications/s, never an invented hardware serial.
- Page `on` and `onRaw` listener calls and synchronous listener duration, separately from toolkit/SDK listeners. The SDK namespace and toolkit globals are intercepted before consumer scripts subscribe. Embedded games are also caught through exported `cores`/`bles`; pre-existing listeners in an opaque bundle may remain uninstrumented. FIFO-only pages stay on their connected Realtime idle screen, so their session/transfer callbacks are not exercised.
- Synchronous notification processing ms per second of real elapsed input; BroadcastChannel handler time; instrumented timer/RAF callback busy ms/s; Chart.js update count/time. These are **not total Chrome CPU**: browser style/paint/compositor work and uninstrumented callbacks are excluded. Nested callbacks are not double-counted in the callback total.
- Native RAF interval p50/p95/max. Input arrival to the next render opportunity at 5/30/60 s (last two seconds' distribution), plus scheduled-to-actual packet arrival delay. Current checkpoints use native in-page timers and retain actual timestamps; earlier raw runs used bridge-step checkpoints, which can arrive late under load. A render opportunity is not a hardware display/compositor timestamp or proof every pixel used that sample. Packet counts and arrival scheduling are recorded separately.
- Successful `shoot()` calls for SHOOTING2 (the original cooldown and game-over guard remain in control).

The mock's real-time scheduler catches up overdue 20 ms ticks without discarding them; a slow page can therefore accumulate **scheduling** delay. There is no radio/OS queue simulation and no imposed packet loss. Hardware packet-loss percentages cannot be inferred from this test.

## Input provenance

`scripts/replay/page-mock.js` is reused unchanged. `sensorPacket` encodes CORE 3-style header 50 (104 bytes, four samples, serial uint16) and CORE 2-style header 40 (20 bytes, one sample, no serial); `tick()` sends notifications every 20 ms. These layouts match `../sdk-toolkit/src/profiles/core.ts` and the existing fixtures. Header 50 is documented there as 200 Hz; the 50 Hz header-40 notification rate is a **fixture choice**, consistent with the owner's approximate event rates, not a new firmware specification. Combined-mode fixtures also emit one STEP_ANALYSIS sub-4 quaternion/delta packet per tick. This explains the extra wildcard event and Euler callback over SENSOR_VALUES alone.

Two-device CORE drivers use one CR-3-format and one CR-2-format fixture. One-device pages use their supported slot. INSOLE-only pages keep INSOLE fixtures; they are not presented as CORE hardware tests. No firmware support/verification records are changed.

`hand-motion.mjs` authors recorded-like 100 Hz frames with smooth 160 ms lateral acceleration pulses (2.2 G resultant peak), 800 ms spacing, and modest two-axis tilt. It is **synthetic**, not an owner's recording and not a validated human-motion model. `PERF_INPUT=stand` is the 1 G stationary control. The SHOOTING2 replay scenario contains the first six seconds of the same authored input.

## Bridge ablation

`PERF_PRIMARY=1` opens two genuine mock-Bluetooth primary SDK instances before the page's toolkit connects. The page then becomes a real BroadcastChannel secondary. `PERF_PATCH=1` changes only the test-time secondary ingress to emit the received batch intact; field callbacks and game code are untouched. This is the behavioral ablation behind `.preview/dt-perf-sdk.patch`, not a production SDK replacement. The proposed TypeScript patch additionally preserves legacy field-based bridge consumers and includes a regression test. Its copied-source test results are in `.preview/sdk-patch-tests.log`.
