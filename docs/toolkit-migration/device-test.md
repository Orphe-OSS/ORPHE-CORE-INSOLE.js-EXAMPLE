# device-test — BLOCKED on toolkit logger configuration

Status: **blocked, not migrated**. Production `device-test/index.html`, `device-test/device-test.js` and README are unchanged. No half-migrated connection path or misleading pass state was added.
Base: `origin/develop` = `76ba953793dbe8ba704b8e037a21654984b57887`.

## Why the page cannot currently keep all its questions on the toolkit path

T1–T6 test real notifications, read/write concurrency, streaming modes and stop/start behavior. They can use `insoles[0]` unchanged. T7 can inspect toolkit connection state and an unused toolkit slot's NO_DEVICE error. **T8 explicitly tests whether the SDK's injected `log` callback can be silenced and re-enabled.** `buildInsoleToolkit()` does not expose construction-time logger configuration, and its `insoles[]` devices were already constructed when the toolkit bundle loaded. Passing `log` in toolkit/session/begin options does not configure their SDK logger.

Evidence from the supplied SDK source:

- `src/toolkit/insole-toolkit.ts:47-57`: private `createToolkitInsole()` constructs the two real devices with profile/id/deviceGuard/onError, without `log`.
- `src/toolkit/insole-toolkit.ts:88`: build options configure a session for the existing object, not its constructor.
- `src/device/orphe-core-insole.ts:103,110,133`: `debugLog` is private readonly, captured from constructor options, and the transport also receives constructor `options.log`.
- `src/device/orphe-core-insole.ts:509-512`: the unselected-device `watchAdvertisements()` operation used by T8 invokes that captured logger. No public logger setter exists.

The pinned v0.5.0 CDN was independently read into ignored `.replay-out/orphe-core-insole{,-toolkit}.js` and has the same limitation. A render-bridge capability probe loaded that exact CDN toolkit and performed the same unselected-device logging operation:

```json
{
  "directConstructorLogCalls": 1,
  "toolkitOptionLogCalls": 0,
  "publicLogSetter": "undefined",
  "toolkitSession": true,
  "deviceConnected": false
}
```

Job: `.replay-out/device-test-capability-job.json`; result: `.shots/device-test-capability-log.json`. The job only used public methods, did not connect any device, and did not change the repository's page. It created the toolkit in a hidden temporary host after taking the baseline screenshots.

Keeping T8 on a standalone constructor probe would still test the standalone SDK rather than the required toolkit path. Replacing `insoles[]` entries with hand-built devices, writing private `debugLog`/transport configuration, or changing T8 to claim success without observing logging would hide this gap. None of these workarounds was used.

**The 1ms timeout is not a blocker:** contrary to the original page's comment that it is constructor-only, v0.5.0 `OperationOptions.connectTimeoutMs` is public (`src/ble/types.ts:149`) and `connectGATT` reads the per-operation value (`src/ble/transport.ts:273`). A toolkit session can forward it through `connect(beginOptions)`. Once logging is supported, the timeout diagnostic should use the toolkit connection path, not its old separate `timeoutProbe.begin()`.

## File / change table

| File | Change | Why |
|---|---|---|
| `device-test/index.html` | None | Keep the entire existing page until all diagnostic questions can be migrated honestly; no shell-only partial migration. |
| `device-test/device-test.js` | None | Preserve T1–T8 and manual diagnostics; no private toolkit mutation or second migrated connection path. |
| `device-test/README.md` | None | FW fields remain unfilled as instructed. |
| `scripts/replay/drivers/device-test.json` | New baseline driver | Connects the unmodified page and runs its actual eight tests; observes test results, full visible table, metrics, counters and generated report. |
| `docs/toolkit-migration/device-test.md` | This record | API gap, evidence, verification limits and owner decision. |

## Replay and guard evidence

The driver feeds a 24-second INSOLE tilt scenario through the real SDK. T4 writes modes `4 → 3 → 4`, T5 stops notification, T6 restarts it, and T7/T8 run their original offline probes. All eight original diagnostic results pass. There is exactly one mock serial gap after the intentional stop/restart; the driver's first draft incorrectly required zero lost events, so that assertion was corrected to require the observed intentional gap. No page test was changed.

Observed diagnostic values on the original page:

| Test | Observation |
|---|---|
| T1 | press 100 Hz / quat 100 Hz |
| T2 | five successful battery reads; press 100 Hz |
| T3 | concurrent notification/read; press 100 Hz |
| T4 | mode 3: press 200 Hz / quat 0 Hz; mode 4: quat 100 Hz |
| T5 | stopped press 0.0 Hz |
| T6 | resumed press 100 Hz (no double listener) |
| T7 | connected; NO_DEVICE code OK |
| T8 | muted 0 logs; verbose 1 log (standalone SDK probe only) |

These rates describe the synthetic fixture and the page's existing assertions, not verified hardware performance or FW support.

`node scripts/guard/guard.mjs --base origin/develop device-test` cannot select this new page (`Unknown example`). Direct invocation of the existing exported guards against the same base: **scripts PASS / DOM PASS / assets PASS**, because production files are untouched. Full output: `.replay-out/owned-final-guards.json`. Proposed waiver: **none**. There are no migration write differences to waive.

Before/current screenshots (same unchanged page), opened for visual review: `.shots/device-test-before-desktop.png` (1440×900), `device-test-before-mobile.png` (390×844), `device-test-before-full.jpg`. The only no-device-render console error is the existing bridge-root favicon 404. Original mobile header/home-link overlap and table width issues remain outside this blocked migration.

## Three-minute real-device checklist after the API gap is resolved

This checklist does **not** mark the current page as toolkit-validated.

1. (0:00–0:30) Connect one INSOLE through the toolkit switch in mode 4, with the page's prior autoReconnect behavior enabled. Confirm connection state and both rate counters move.
2. (0:30–1:20) Run all eight tests. Confirm concurrent reads do not interrupt streaming, mode 3 stops quaternion updates, mode 4 restores them, stop/restart does not double the rate, and T8 proves muted/verbose logging on the toolkit's own diagnostic device.
3. (1:20–2:00) Disconnect via the same switch, reconnect, then select a different INSOLE using the toolkit path. Confirm data resumes without duplicate callbacks.
4. (2:00–2:40) Run the 1ms timeout diagnostic through toolkit/session options. Confirm CONNECT_TIMEOUT when the real connection exceeds 1ms, or accurately record the existing unexpected-fast-connection result. Restore normal options and reconnect.
5. (2:40–3:00) Record actual model, FW, tester, date and visible results. The original five-minute soak and wireless out-of-range test require separate extra time; do not check them off from this three-minute test or replay.

## TODO(owner)

1. SDK owner: provide a supported way to configure the logger of toolkit-created diagnostic devices (e.g. factory/constructor options or a public logger setter that updates both the device and transport). Ship it in a pinned version before migrating this page. Alternatively, explicitly approve retaining T8 as a standalone, non-connecting SDK unit probe; that changes the strict requirement that every question is answered through the toolkit path.
2. Once that decision is made, migrate all connection/selection/timeout controls together; keep T1–T6 processing and assertions unchanged, add base/head setup twins, compare against this baseline, add the shell, and run the physical checklist.
3. Provide actual tested or planned FW, tester and date. No real device was available here and README FW fields were not filled.

Corrected baseline self-check: `.replay-out/self-check-1797070330577/summary.json` — PASS, all eight diagnostic results and full raw writes exactly repeat. The preceding failed assertion draft is retained at `.replay-out/self-check-1797070278745/` for audit; it is not a page failure. Static syntax and link checks pass repository-wide; final direct guard output has no issues for device-test.

Final baseline comparison: `REPLAY_BRIDGE=http://127.0.0.1:4300 node scripts/replay/compare.mjs --base origin/develop device-test` PASS at `.replay-out/compare-1797070404577/summary.json`. This compares the unchanged standalone page with origin/develop; **it is not evidence of toolkit migration**. Both runs have the same probes and writes: initial info `[13,4]`, seven-byte DATE_TIME, test mode writes `[13,3]` then `[13,4]`. No new device-test production code or presentation changes were made. The completed T1–T8 table and rates were also visually reviewed at `.replay-out/self-check-1797070330577/device-test/a/device-test-{24000,mobile}.png`.
