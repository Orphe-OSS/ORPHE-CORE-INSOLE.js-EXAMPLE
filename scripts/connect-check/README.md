# Toolkit connection checks

These are browser tests, not a firmware compatibility claim. They run the real page/SDK through the existing replay Web Bluetooth mock and the render bridge. They never connect physical sensors.

```sh
node scripts/connect-check/run.mjs --state=current --tag=current --shots=yes
node scripts/connect-check/run.mjs --state=current --tag=current-edge --variant=edge
node scripts/connect-check/run.mjs --state=current --tag=current-formats --variant=formats
node scripts/connect-check/run.mjs --state=current --tag=current-insole-formats --variant=formats --kind=insole SENSOR-DASHBOARD TERMINAL
node scripts/connect-check/settings.mjs
node scripts/connect-check/report.mjs --strict
```

`--state=base` materializes `origin/develop` inside this worktree and uses the old controls. `--state=before` materializes `HEAD` (the unedited migration). `--state=adopt` reads bridge root `ex-adopt`; it writes no screenshot or source there. A snapshot also copies catalog.json to avoid unrelated shell fetch failures. Record the checked git refs in the findings; `HEAD` is not a permanent name for the before state.

`--variant=lifecycle` (default) covers chooser cancellation, a normal retry, two distinct identities with the same name, and two disconnect/reconnect cycles. Packet counters reset for the same 1.2-second synthetic walking window each time. `on`, `onRaw`, and `onEvent` wrappers forward to the real registered handlers; SDK-internal registrations are excluded. LIGHT has no page packet subscriber, so its zero packet callbacks are expected. The DOM is observed, never populated by the test.

`--variant=edge` records fresh load, a checked switch plus `pageshow(persisted=true)`, fresh navigation, duplicate identity selection (two-slot pages), and another navigation with navigator.bluetooth absent. This is a **pageshow simulation**, not proof of native browser bfcache eligibility or a cross-tab primary/secondary interaction. Native userActivation is recorded/enforced for requestDevice. The injected chooser cancellation still appears in the SDK's console log; the no-dialog assertion concerns page alerts.

`--variant=formats` changes the packet fixture between CR-3 and CR-2 encoding and checks connection configuration for the page's offered modes. The CORE2/CORE3 names come from the task; INS-SIM-1 comes from SDK `src/simulator/insole-simulator.ts`. Names are independent of device identities. Header 40/50 and step packets are the existing harness layouts; no firmware version or release-date fixture is asserted. Format selection is set at the connection boundary through the existing page selector or the toolkit switch's notification attribute / session mode API; this does not automate opening the settings modal. During/end probes must change for data pages. Header 40's lower sample count is expected; it must not be compared with header 50 as listener duplication.

The fixture model changes on the next mock chooser result, never in a page data handler. `--fixture-kind=core --kind=insole --model=CR-2 --variant=data SENSOR-DASHBOARD` deliberately tests a mismatched chooser result admitted by the service-UUID filter. This negative test is separate from supported INSOLE operation.

JSON evidence is under `.preview/dt-connect/<tag>/`. `ok` means the bridge completed; it does **not** mean the seven cases passed. `report.mjs` creates `.preview/dt-connect-matrix.{md,json}` with case verdicts and retained console diagnostics. `--strict` exits nonzero for any unresolved current-state case, including SDK or existing camera failures. Missing or partial full-case evidence is `NOT RUN`, never silently promoted to PASS or N/A. Full encoding/mode sweeps focus on current plus the regression-relevant comparison pages; other comparison states retain their default-mode diagnostics. N/A is reserved for pages without the corresponding slot/control/data display. The owner-requested standard replay self-check is a separate determinism check.

A clean run intentionally contains errors from rejected duplicate/cancel fixtures. Inspect every other console error. POSE's missing deps.js and denied camera are existing limitations; they are not evidence of a Bluetooth parser failure. No test source is loaded by a production HTML page.

The INSOLE evidence filenames retain the CLI default `CR-3` model suffix; that CORE encoding selector is unused for INSOLE. The fixture kind and INS-SIM-1 name identify the INSOLE tests. Quaternion live values refresh every 500 ms, so the driver pauses packets and allows a display refresh before the final probe. It waits through the automatic smoke test before operating disabled switches.

`settings.mjs` opens the real CORE_TIME_SYNC and motion-basics toolkit modals, checks that the two retained sensor modes are the only options, and captures desktop/mobile images after the CSS transition. It does not perform a live mode change.
