# motion-basics — Toolkit connection adapter for the shipped bundle

Status: migrated; post-merge replay and browser verification complete. Physical hardware/FW not tested in this session. This is a lesson tool, not a game with a terminal result, so no game-result hook was added.

## Before / now

Before: the shipped `assets/motion-basics-CVcUN9jB.min.js` contained SDK v0.4.0 and its `tr` connection adapter instantiated `new Jn({profile:sn({namePrefix:'CR-'})})`. Two `data-connect` buttons called that adapter's begin/stop path. The adapter forwarded physical acceleration (G), angular velocity (degrees/s), timestamp and measured rate to the lesson's unchanged `onSample` pipeline. Bare `begin('SENSOR_VALUES',{autoReconnect:true})` retained the device's ranges.

Now: the page loads the exact SDK/toolkit v0.5.0 CDN pair used by CORETOOLKIT-STARTER. One `#toolkit_placeholder` builds CoreToolkit slot 0 using `window.cores[0]`, `SENSOR_VALUES`, autoReconnect true and shared bridge false (matching the original policy). Public device events feed the existing page state callback; the same wildcard sample fields feed the same lesson callback. Both old connect buttons/handlers are removed. The demo can disconnect through this same Toolkit switch. No separate ORPHE begin/stop path remains in the page's active adapter.

Sources: this page's README and bundle (`tr`, `Yr`, `hi`, the `tr({onSample,onState})` caller); read-only SDK `src/toolkit/{entry,core-toolkit}.ts`, `src/device/orphe-core-insole.ts`, `src/profiles/core.ts`; `CORETOOLKIT-STARTER/index.html` and `sketch.js`. `SDK/example/motion-basics/` is absent in the pointed-at read-only checkout; the source branch described in README was not modified or rebuilt.

## Script changes (complete boundary audit)

All six bundle substitutions occur on **line 20** of the existing minified file. The byte offsets below refer to UTF-8 in `origin/develop`. An audit reapplied exactly these substitutions to the baseline and asserted byte-for-byte equality with the result: **all other bundle bytes are unchanged**. Evidence and SHA-256: `.shots/motion-bundle-audit.json`.

| File:line / base byte offset | Before → after | Connection-only purpose |
|---|---|---|
| `assets/motion-basics-CVcUN9jB.min.js:20` / 113988 | `er` checks property existence → truthy `navigator.bluetooth` and secure context | Unsupported-browser connection detection; demo remains available. |
| Same:20 / 114045 | 1165-byte `tr` function with embedded SDK constructor/begin/stop → 62-byte call to `window.createMotionToolkitConnection` | Swap the connection adapter while preserving the lesson's callback interface. |
| Same:20 / 147084 | `tr({onSample,...})` → same callbacks plus `onIntent(){G.unlock(),$r()}` | Preserve the old user-gesture audio unlock and example-stop actions before connecting. No audio implementation changes. |
| Same:20 / 147607 | `Yr` custom connect wrapper → removed | Toolkit owns connection initiation. |
| Same:20 / 153891 | Update two old buttons → update the labelled Toolkit switch text with the same existing translations | Connection label only. |
| Same:20 / 154853 | Bind two old connect click handlers → removed | One connection UI. |
| `toolkit-connection.js:1–72` | New small adapter | Public `buildCoreToolkit`, `cores[0].on/onEvent`, profile range reads and Toolkit switch interaction. Same wildcard fields, unit arrays, timestamp, rate calculation and state semantics; no lesson, chart, threshold or audio code. |
| `index.html:11–14` | Bundled SDK only → v0.5.0 CDN pair + adapter + repository's existing Bootstrap bundle | The local Bootstrap runtime operates SDK-generated settings modal; no new package/font/CDN library was added. Existing module tag and its filename are retained. |
| `index.html` connection area | Two `button[data-connect]` elements → one labelled Toolkit insertion point | Only removed DOM controls are the obsolete connection buttons. Demo buttons and all lesson controls remain. |

Other files: `toolkit.css` is scoped connection/modal styling using the page's existing dark/light theme variables; authored Unicode icon fallbacks avoid a font CDN. README usage/package notes are updated outside the required creation/FW block. Driver/scenario files are new (details below).

The dormant SDK v0.4.0 implementation remains inside the compiled artifact to avoid a broad bundle rewrite. The only active device instance is the toolkit-owned v0.5.0 device; the old constructor call in `tr` is gone. README creation metadata is intentionally preserved even though it describes the original bundle.

## Deliberate shell omission

The shell was tried in dock mode and visually inspected. Its `<script data-example="motion-basics">` collides with this application's existing `document.querySelector('[data-example]')`, which denotes the lesson's **Watch example** button. The existing consumer would update the script element and leave its real control blank/unwired. Per the brief, the shell tags are **omitted**, preserving the existing header, navigation, language/theme controls, layout and site-kit feedback. No consumer selector was renamed. No unused guide file is shipped. The final replay explicitly tests that example button, including starting and stopping the example animation.

## TODO(owner)

- Supply actual CORE firmware, device, confirmer and date after the checklist. Which firmware will be used? Do not fill README FW cells from the synthetic fixture.
- Port the same adapter change into the original motion-basics source branch before its next build; otherwise a future generated bundle will overwrite this surgical migration.
- The creation block still mentions the original embedded v0.4.0 as required by the no-edit instruction. Decide separately how to update historical implementation metadata.

## Three-minute real-device checklist

1. **0:00–0:40 — connect/cancel.** Open over HTTPS in Chrome/Edge or Bluefy. Turn on the single top connection switch, cancel once, then retry and select the CORE. Connection text must leave the pending state and values must begin updating. Start with the device resting on a stable surface.
2. **0:40–1:30 — real lessons.** Select acceleration lesson 1 and keep the CORE still until the mission clears and the magnitude reads about 1 G. Select acceleration lesson 3 and move it by hand in a clear space; the magnitude/peak must respond and the mission must clear when its displayed threshold is reached. Do not throw it for this checklist.
3. **1:30–2:15 — preserved inputs.** In lesson 3, start and stop the existing Watch example action. Return to the live sensor. Toggle motion sound/effects as desired; confirm the original behavior. Open Toolkit settings and close it without changing the notification mode/ranges. Check Japanese/English and light/dark theme once.
4. **2:15–3:00 — disconnect/demo.** Turn off the top switch: state must show disconnected. Start Demo; its CORE animation, waveforms and mission progress must still work without Bluetooth. Stop Demo. Record actual FW/device/browser/confirmer/date and any differences.

Toolkit API gaps: no blocking connection API gap. Toolkit-generated settings/battery/LED spans have the same keyboard-accessibility limitation as other examples. The toolkit has no page-specific lifecycle callback for begin completion; its public `onStartNotify` and reconnect/error events are used to feed the lesson's existing connection state. Shared shell's `data-example` naming collision is reported above, not worked around by editing consumer code.

## Task M — post-merge verification

This section supersedes earlier pending guard / verification notes; firmware and physical-device validation remain unverified.

- Replay `motion-basics` against `origin/develop`: **equal**. Evidence: `.replay-out/compare-1797073107456/summary.json`.
- Replay `motion-basics-demo` against `origin/develop`: **equal**. Evidence: `.replay-out/compare-1797073108680/summary.json`.
- Guard: not selectable: absent from the guard CLI inventory; no waiver added. Full post-merge diagnostics: `.preview/guard-final.log`. Japanese reasons are in `scripts/guard/allow.json`.
- Static syntax, links and site-kit checks pass. Final logs: `.preview/check-*-final.log`.
- Visually reviewed 1440×900 and 390×844: `.shots/mig-motion-basics-after.png`, `.shots/mig-motion-basics-mobile.png`; live public before image: `.shots/mig-motion-basics-before.png`. Reduced full-page captures are also saved.
- Exactly one feedback entry point at both viewports. No new horizontal document overflow. UI measurements and complete logs: `.preview/view-motion-basics.json`.
- Final local renders have zero console errors. Public before captures may retain the existing favicon 404; their logs are separate.
- With Bluetooth absent, the page explains the supported browsers and disables/hides connection controls. Keyboard Enter/Escape and restored focus pass for feedback; the documented shell omission remains. Evidence: `.preview/ui-motion-basics.json`. No feedback was submitted.
- No production page was restored. The existing three-minute physical-device checklist remains the owner handoff; supply the actual or planned FW, device, tester and date before recording any hardware result.
