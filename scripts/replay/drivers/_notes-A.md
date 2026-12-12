# Replay baseline A

Assigned pages only; no example or assets changes. Synthetic replay is not physical device/FW validation.

## Coverage summary

All clocks are **virtual**. `C0/C1` below means `#switch_ble0` / `#switch_ble1`; `S` means `#start-btn`. Full selector/probe notes are in each JSON driver and the exact evidence sections below.

| Example | Status | Input effect / result | Stand control | Driving selectors | Existing bug / limit |
|---|---|---|---|---|---|
| GAME-HURDLE-VS | ok | P1 wins 20.63 s; hits 4 / 5; distinct jumps | no jumps; neither finishes by 24 s | C0, C1, S | gravity exceeds default accel threshold; mobile result clips |
| GAME-HURDLE-VS-advance | ok | P1 wins 20.63 s; hits 4 / 5; distinct jumps | no jumps; neither finishes by 24 s | C0, C1, S | same gameplay issue; result overlay overlaps |
| GAME-HURDLE-2D-VS | partial | both jump; 630 hits by 12 s; still at first hurdle | jump history 0; no airborne state | C0, C1, S | insufficient jump height + repeated hit per frame; no result |
| GAME-HURDLE-400M-VS | ok | P2 wins 44.98 s; hits 7 / 4 | no jumps; neither finishes by 50 s | C0, C1, S | gravity exceeds default accel threshold; mobile result clips |
| GAME-SPRINT-100M-VS | partial | steps 57 / 69; P1 10.62 s result | steps 1 / 1, no finish | C0, C1, S | undefined playStep, 126 retained errors |
| GAME-SHOOTING | ok | roll movement, 325 missiles at 8 s, game over | x stays 200; no missiles | C0 | callbacks continue accumulating missiles after game over |
| GAME-SHOOTING2 | ok | both steering axes, lasers, displayed final 304 | no shots/movement; final 307 | C0 | 16 G three-axis boundary fixture; internal score 305 vs final 304 |
| GAME-MARIO | ok | movement/jumps, 1 enemy + 1 coin, score 100 game over | x stays 200; score 0; no result | C0 | does not cover boss clear or restart |
| GAME-RHYTHM | ok | score 1800 / max combo 3 / gameClear | score 0 / max combo 0 | inline connect handler, canvas START (0.5,0.85) | help says step; acc listener is empty; actual roll overlap scores |
| GAME-BOXING | ok | 1810 points, 17 hits, 190 punches, completed 20 notes | 0 score/hits/punches, 20 misses | #connectLeft, #connectRight, #startBtn | alert recorded/dismissed; no calibration coverage |

## Harness responses to B

- **Orchestrator DATE_TIME request implemented:** only the separate DATE_TIME characteristic's seven current-time bytes are masked in base/current comparison. The first byte 24 is a year, not an opcode. Self-check retains raw strict equality. All DEVICE_INFORMATION commands remain strict. SDK source references and regression tests are documented in REPLAY.md.
- Runner now waits for document/native fetch-body readiness at virtual time zero before driver setup; replay still starts explicitly after setup. New shared-SDK base/extra-deferred-script fixtures verify identical input phase, probes and writes. The final stable all-driver sweep completed after this update: 24 PASS and 5 explicit PARTIAL; no probe or write differences. Prior per-page baseline values remain recorded below.

- The first full sweep `.replay-out/self-check-1797066592012/` completed all 29 pairs: 24 complete runs passed, 5 partial runs stayed non-gating, all diagnostic probes matched. The CLI correctly rejected the sweep because POSE changed after its initial fingerprint. The stable rerun is now complete; see the final certification below.

- **Request 5 (POSE blocking alert): use the existing driver `initSource` option now, exactly as BOXING does:** `window.__replayAlerts=[]; window.alert=message=>window.__replayAlerts.push(String(message));`. Add a probe `window.__replayAlerts.slice()`. This records/dismisses only the modal, never camera data or inference, and leaves error logs intact. It is injected before page code, so document loading can finish. Native CDP dialog control is not exposed by the remote bridge; no bridge change is needed. Keep POSE partial and disclose this instrumentation. See the new docs recipe.
- Fingerprinting is now limited to runtime code + the selected drivers/scenarios; unrelated notes no longer invalidate a self-check. Shared code changes still do.

- Dotted safe names now supported, traversal/separators still rejected (runner test).
- `status: partial|blocked` is now explicit in run reports; `diagnosticOk` records the execution outcome, `ok` remains false. Compare/self-check report `incomplete-driver` and exit nonzero even for equal diagnostic probes. This deliberately prevents a false all-green coverage claim; complete drivers must still pass exact checks.
- Added `--motionless` to run/self-check/compare: identical duration/fixtures, stand timeline, no recorded frames or declared gait steps. Driving assertions may (and usually should) fail in this negative control.
- OH1 and POSE remain diagnostic limits. No heart-rate/camera model has been invented. An OH1 fixture needs an independently verified wire contract; not adding one in this baseline pass.
- `canvasClick: {selector, x, y}` supports a DOM pointer gesture at fractional canvas coordinates (mouse move/down/up/click); no page functions called. For canvas-only menus; no layout data becomes a probe.

## Verification

- Required LIGHT virtual self-check PASS: `.replay-out/self-check-1797066209672/`.
- All ten standalone baselines, motionless controls and desktop/mobile visual reviews are recorded below.

## Page source observations (left unchanged)

- `GAME-HURDLE-{VS,VS-advance,400M-VS}/index.html`: the converted acceleration magnitude includes gravity and the default threshold is 0.3 G, so stand accelerates. Pitch/jump/collision/result probes are necessary. The race stops on the first finisher; the other player's result remains `—`.
- `GAME-HURDLE-2D-VS/index.html`: `JUMP_V0=5`, `GRAVITY=16`, hurdle height 0.84. Even continuous ballistic height is only 0.78125 m. `checkHurdleCollision` lacks a per-hurdle consumed marker and invokes `hitHurdle` every frame within 0.5 m. Observed 510 hits at 10 seconds and 2733 at 50 seconds. Marked partial; no scoring/physics fix or error suppression.
- `GAME-SPRINT-100M-VS/index.html:534`: `Player.step` calls undefined `this.playStep()`. Sensor steps still increment before that call; the SDK catches/reports the exceptions. Marked partial, retains every error and meaningful step/result probes. The loser remains `running` after the race freezes, so further sensor steps keep accumulating.
- `GAME-SHOOTING/sketch.js`: sensor callbacks keep moving the player/adding missiles after `isGameOver`, while `draw` stops updating/removing them. Baseline exposes that growing count. Instructions mention high score, but this script has no score counter/result number.
- `GAME-SHOOTING2/main.js`: the `acc` callback compares normalized magnitude to 1.5. Driver uses explicitly synthetic three-axis 16 G boundary pulses to exercise this path; it is not a recommended physical movement. `gameOver` records final score before `animate` increments it again (observed display 304 / internal 305).
- `GAME-RHYTHM/sketch.js`: help text says step when notes overlap, but the `acc` listener does nothing and the roll-controlled overlap automatically scores. Driver records current behavior.
- `GAME-MARIO/sketch.js`: `acc` (normalized) feeds movement/jump thresholds. The 4 Hz vertical trajectory triggers movement/jumps, a defeated enemy and a coin before game over. No boss-clear claim.
- `GAME-BOXING/js/game.js`: default `maxAcceleration=10` permits start without calibration. The result is a native `alert`; driver records its entire text and dismisses it, then screenshots the final HUD. Calibration, pause/resume, native modal appearance and sound quality are not covered.

## Visual review

Opened desktop 1440×900 and mobile 390×844 result/diagnostic screenshots for all ten pages. No canvas hashes used.

- VS / advance / 400M: result overlay overlaps start and monitor panels; at mobile width its right side is clipped. Narrow HUD columns wrap units onto separate lines.
- 2D VS: 1200×630 canvas shrinks to mobile width; HUD text becomes tiny. The diagnostic shot visibly shows repeated hurdle hits.
- Sprint: result panel is readable; connection/motion/HUD columns are crowded behind it on mobile.
- Shooting: game-over result is readable, but canvas extends below the desktop viewport and fills the lower mobile viewport.
- Shooting2: mobile result/UI remains a very small overlay in the upper-left while the WebGL view occupies the screen.
- Mario / Rhythm: mobile page scales down the entire fixed-width content; instructions and result text are very small.
- Boxing: final score/progress/punch statistics remain visible at both sizes; native result alert appearance is not captured.

## Facts and limits

All selectors, inputs, states, score formulas and bug observations come from the unchanged example `index.html` / `sketch.js` / `main.js` / `js/game.js` listed above, and the existing replay API in `docs/REPLAY.md` and `scripts/replay/page-mock.js`. Fixtures are synthetic CORE CR-3 packets, not a statement about real firmware compatibility. No example README/FW fields were changed. No outside assets/dependencies were added.

`git diff origin/develop -- <the ten assigned examples> assets` was empty; baseline pages match origin/develop `76ba953793dbe8ba704b8e037a21654984b57887`. Harness worktree HEAD was `8005b4b72155ed8ee156dbaa1fe842481a9bf22f`.

## TODO(owner)

- Decide/fix the 2D hurdle collision/jump-height behavior and Sprint missing sound method in the page-owning sessions before promoting their partial drivers to gates.
- Review Shooting2's normalized acceleration threshold and intended range; the present firing scenario is an explicit protocol-boundary test.
- Review the existing visual issues above and the Shooting/Shooting2/Rhythm behavior discrepancies in their respective page sessions.
- Hardware/FW, permission UI, Safari/Firefox/Bluefy, audio listening and all unplayed menu/restart/calibration routes remain unverified.

## Final baseline runs and motionless controls

Commands use `REPLAY_BRIDGE=http://127.0.0.1:4300`. Each baseline below was produced with `node scripts/replay/run.mjs <EXAMPLE>` (several names in one invocation where noted by the shared output directory). Each stand run used the same command plus `--motionless`; every control differed and failed one or more driving assertions as expected. Status partial always remains non-gating. Probes below are the exact saved values, not rounded summaries.

### GAME-HURDLE-VS

- Driver: `scripts/replay/drivers/GAME-HURDLE-VS.json`; scenario: `scripts/replay/scenarios/game-hurdle-vs.json`.
- Status: **ok**; clock: **virtual**. Baseline: `.replay-out/run-2026-12-12T09-07-51-931Z/GAME-HURDLE-VS/result.json`.
- Stand: `.replay-out/run-2026-12-12T09-08-43-493Z/GAME-HURDLE-VS/result.json`; probe difference: confirmed; failed driving assertions: 2.
- Baseline errors: 0; unsupported commands: 0.
- Selectors: #switch_ble0, #switch_ble1, #start-btn; observed result text #winner-time, #p1-final-time, #p2-final-time.
- Both CORE fixtures use different pitch periods/amplitudes. No keyboard movement or direct game calls.
- Default accel threshold is 0.3 G against magnitude including gravity; stand can accelerate. Jump history, collisions and race records distinguish motion.

Baseline probes:

```json
{
  "probe:race:2000": {
    "players": [
      {
        "state": "running",
        "finished": false,
        "time": 0,
        "hits": 1,
        "ground": false,
        "stamina": 0.10749999999999876,
        "distance": 13.589920798424984
      },
      {
        "state": "running",
        "finished": false,
        "time": 0,
        "hits": 0,
        "ground": true,
        "stamina": 0.10749999999999876,
        "distance": 19.099999999999962
      }
    ],
    "lastJump": [
      7940,
      7340
    ],
    "result": [
      "0.00",
      "—",
      "—"
    ]
  },
  "probe:race:10000": {
    "players": [
      {
        "state": "running",
        "finished": false,
        "time": 0,
        "hits": 2,
        "ground": true,
        "stamina": 0.07749999999999824,
        "distance": 55.20146459877489
      },
      {
        "state": "running",
        "finished": false,
        "time": 0,
        "hits": 3,
        "ground": true,
        "stamina": 0.07749999999999824,
        "distance": 50.037262950843015
      }
    ],
    "lastJump": [
      15580,
      14940
    ],
    "result": [
      "0.00",
      "—",
      "—"
    ]
  },
  "probe:race:24000": {
    "players": [
      {
        "state": "finish",
        "finished": true,
        "time": 20.633333333333333,
        "hits": 4,
        "ground": true,
        "stamina": 0.07749999999999987,
        "distance": 110.15771670678546
      },
      {
        "state": "running",
        "finished": false,
        "time": 0,
        "hits": 5,
        "ground": false,
        "stamina": 0.07749999999999987,
        "distance": 89.74198391820464
      }
    ],
    "lastJump": [
      29980,
      29920
    ],
    "result": [
      "20.63",
      "20.63 s",
      "—"
    ]
  }
}
```

Stand final probe:

```json
{
  "players": [
    {
      "state": "running",
      "finished": false,
      "time": 0,
      "hits": 8,
      "ground": true,
      "stamina": 0.07749999999999824,
      "distance": 77.47873543322414
    },
    {
      "state": "running",
      "finished": false,
      "time": 0,
      "hits": 8,
      "ground": true,
      "stamina": 0.07749999999999824,
      "distance": 77.47873543322414
    }
  ],
  "lastJump": [
    0,
    0
  ],
  "result": [
    "0.00",
    "—",
    "—"
  ]
}
```

### GAME-HURDLE-VS-advance

- Driver: `scripts/replay/drivers/GAME-HURDLE-VS-advance.json`; scenario: `scripts/replay/scenarios/game-hurdle-vs-advance.json`.
- Status: **ok**; clock: **virtual**. Baseline: `.replay-out/run-2026-12-12T09-07-51-931Z/GAME-HURDLE-VS-advance/result.json`.
- Stand: `.replay-out/run-2026-12-12T09-08-43-493Z/GAME-HURDLE-VS-advance/result.json`; probe difference: confirmed; failed driving assertions: 2.
- Baseline errors: 0; unsupported commands: 0.
- Selectors: #switch_ble0, #switch_ble1, #start-btn; observed result text #winner-time, #p1-final-time, #p2-final-time.
- Both CORE fixtures use different pitch periods/amplitudes. No keyboard movement or direct game calls.
- Default accel threshold is 0.3 G against magnitude including gravity; stand can accelerate. Jump history, collisions and race records distinguish motion.

Baseline probes:

```json
{
  "probe:race:2000": {
    "players": [
      {
        "state": "running",
        "finished": false,
        "time": 0,
        "hits": 1,
        "ground": false,
        "stamina": 0.10749999999999876,
        "distance": 13.589920798424984
      },
      {
        "state": "running",
        "finished": false,
        "time": 0,
        "hits": 0,
        "ground": true,
        "stamina": 0.10749999999999876,
        "distance": 19.099999999999962
      }
    ],
    "lastJump": [
      7940,
      7340
    ],
    "result": [
      "0.00",
      "—",
      "—"
    ]
  },
  "probe:race:10000": {
    "players": [
      {
        "state": "running",
        "finished": false,
        "time": 0,
        "hits": 2,
        "ground": true,
        "stamina": 0.07749999999999824,
        "distance": 55.20146459877489
      },
      {
        "state": "running",
        "finished": false,
        "time": 0,
        "hits": 3,
        "ground": true,
        "stamina": 0.07749999999999824,
        "distance": 50.037262950843015
      }
    ],
    "lastJump": [
      15580,
      14940
    ],
    "result": [
      "0.00",
      "—",
      "—"
    ]
  },
  "probe:race:24000": {
    "players": [
      {
        "state": "finish",
        "finished": true,
        "time": 20.633333333333333,
        "hits": 4,
        "ground": true,
        "stamina": 0.07749999999999987,
        "distance": 110.15771670678546
      },
      {
        "state": "running",
        "finished": false,
        "time": 0,
        "hits": 5,
        "ground": false,
        "stamina": 0.07749999999999987,
        "distance": 89.74198391820464
      }
    ],
    "lastJump": [
      29980,
      29920
    ],
    "result": [
      "20.63",
      "20.63 s",
      "—"
    ]
  }
}
```

Stand final probe:

```json
{
  "players": [
    {
      "state": "running",
      "finished": false,
      "time": 0,
      "hits": 8,
      "ground": true,
      "stamina": 0.07749999999999824,
      "distance": 77.47873543322414
    },
    {
      "state": "running",
      "finished": false,
      "time": 0,
      "hits": 8,
      "ground": true,
      "stamina": 0.07749999999999824,
      "distance": 77.47873543322414
    }
  ],
  "lastJump": [
    0,
    0
  ],
  "result": [
    "0.00",
    "—",
    "—"
  ]
}
```

### GAME-HURDLE-2D-VS

- Driver: `scripts/replay/drivers/GAME-HURDLE-2D-VS.json`; scenario: `scripts/replay/scenarios/game-hurdle-2d-vs.json`.
- Status: **partial**; clock: **virtual**. Baseline: `.replay-out/run-2026-12-12T09-07-51-931Z/GAME-HURDLE-2D-VS/result.json`.
- Stand: `.replay-out/run-2026-12-12T09-08-43-493Z/GAME-HURDLE-2D-VS/result.json`; probe difference: confirmed; failed driving assertions: 1.
- Baseline errors: 0; unsupported commands: 0.
- Selectors: #switch_ble0, #switch_ble1, #start-btn; observed result text #winner-time, #p1-final-time, #p2-final-time.
- Both CORE fixtures use different pitch periods/amplitudes. No keyboard movement or direct game calls.
- Default accel threshold is 0.3 G against magnitude including gravity; stand can accelerate. Jump history, collisions and race records distinguish motion.
- Limitation: Existing collision bug prevents a normal result: max ballistic jump height 5^2/(2*16)=0.78125 m is below 0.84 m hurdle; every frame inside 0.5 m calls hitHurdle again. Observed 510 hits at 10 s and first hurdle stall. Input/jump diagnostics only.

Baseline probes:

```json
{
  "probe:race:2000": {
    "players": [
      {
        "state": "running",
        "finished": false,
        "time": 0,
        "hits": 30,
        "ground": false,
        "stamina": 0.10749999999999807,
        "distance": 13.335798915278412
      },
      {
        "state": "running",
        "finished": false,
        "time": 0,
        "hits": 30,
        "ground": true,
        "stamina": 0.10749999999999807,
        "distance": 13.335798915278412
      }
    ],
    "lastJump": [
      4040,
      3440
    ],
    "result": [
      "0.00",
      "—",
      "—"
    ]
  },
  "probe:race:10000": {
    "players": [
      {
        "state": "running",
        "finished": false,
        "time": 0,
        "hits": 510,
        "ground": true,
        "stamina": 0.07749999999999754,
        "distance": 13.551068491261196
      },
      {
        "state": "running",
        "finished": false,
        "time": 0,
        "hits": 510,
        "ground": true,
        "stamina": 0.07749999999999754,
        "distance": 13.551068491261196
      }
    ],
    "lastJump": [
      11680,
      11040
    ],
    "result": [
      "0.00",
      "—",
      "—"
    ]
  },
  "probe:race:12000": {
    "players": [
      {
        "state": "running",
        "finished": false,
        "time": 0,
        "hits": 630,
        "ground": false,
        "stamina": 0.07749999999999754,
        "distance": 13.604401824594559
      },
      {
        "state": "running",
        "finished": false,
        "time": 0,
        "hits": 630,
        "ground": false,
        "stamina": 0.07749999999999754,
        "distance": 13.604401824594559
      }
    ],
    "lastJump": [
      14080,
      14180
    ],
    "result": [
      "0.00",
      "—",
      "—"
    ]
  }
}
```

Stand final probe:

```json
{
  "players": [
    {
      "state": "running",
      "finished": false,
      "time": 0,
      "hits": 630,
      "ground": true,
      "stamina": 0.07749999999999754,
      "distance": 13.604401824594559
    },
    {
      "state": "running",
      "finished": false,
      "time": 0,
      "hits": 630,
      "ground": true,
      "stamina": 0.07749999999999754,
      "distance": 13.604401824594559
    }
  ],
  "lastJump": [
    0,
    0
  ],
  "result": [
    "0.00",
    "—",
    "—"
  ]
}
```

### GAME-HURDLE-400M-VS

- Driver: `scripts/replay/drivers/GAME-HURDLE-400M-VS.json`; scenario: `scripts/replay/scenarios/game-hurdle-400m-vs.json`.
- Status: **ok**; clock: **virtual**. Baseline: `.replay-out/run-2026-12-12T09-07-51-931Z/GAME-HURDLE-400M-VS/result.json`.
- Stand: `.replay-out/run-2026-12-12T09-08-43-493Z/GAME-HURDLE-400M-VS/result.json`; probe difference: confirmed; failed driving assertions: 2.
- Baseline errors: 0; unsupported commands: 0.
- Selectors: #switch_ble0, #switch_ble1, #start-btn; observed result text #winner-time, #p1-final-time, #p2-final-time.
- Both CORE fixtures use different pitch periods/amplitudes. No keyboard movement or direct game calls.
- Default accel threshold is 0.3 G against magnitude including gravity; stand can accelerate. Jump history, collisions and race records distinguish motion.

Baseline probes:

```json
{
  "probe:race:2000": {
    "players": [
      {
        "state": "running",
        "finished": false,
        "time": 0,
        "hits": 0,
        "ground": false,
        "stamina": 0.10749999999999876,
        "distance": 19.099999999999962
      },
      {
        "state": "running",
        "finished": false,
        "time": 0,
        "hits": 0,
        "ground": true,
        "stamina": 0.10749999999999876,
        "distance": 19.099999999999962
      }
    ],
    "lastJump": [
      7940,
      7340
    ],
    "result": [
      "0.00",
      "—",
      "—"
    ]
  },
  "probe:race:10000": {
    "players": [
      {
        "state": "running",
        "finished": false,
        "time": 0,
        "hits": 2,
        "ground": true,
        "stamina": 0.07749999999999824,
        "distance": 79.84205853370574
      },
      {
        "state": "running",
        "finished": false,
        "time": 0,
        "hits": 2,
        "ground": true,
        "stamina": 0.07749999999999824,
        "distance": 79.84205853370574
      }
    ],
    "lastJump": [
      15580,
      14940
    ],
    "result": [
      "0.00",
      "—",
      "—"
    ]
  },
  "probe:race:50000": {
    "players": [
      {
        "state": "running",
        "finished": false,
        "time": 0,
        "hits": 7,
        "ground": false,
        "stamina": 0.08500000000000042,
        "distance": 325.19695065735937
      },
      {
        "state": "finish",
        "finished": true,
        "time": 44.983333333333334,
        "hits": 4,
        "ground": true,
        "stamina": 0.08500000000000042,
        "distance": 400.16948210639254
      }
    ],
    "lastJump": [
      55940,
      56080
    ],
    "result": [
      "44.98",
      "—",
      "44.98 s"
    ]
  }
}
```

Stand final probe:

```json
{
  "players": [
    {
      "state": "running",
      "finished": false,
      "time": 0,
      "hits": 9,
      "ground": true,
      "stamina": 0.07750000000000151,
      "distance": 328.6526772829839
    },
    {
      "state": "running",
      "finished": false,
      "time": 0,
      "hits": 9,
      "ground": true,
      "stamina": 0.07750000000000151,
      "distance": 328.6526772829839
    }
  ],
  "lastJump": [
    0,
    0
  ],
  "result": [
    "0.00",
    "—",
    "—"
  ]
}
```

### GAME-SPRINT-100M-VS

- Driver: `scripts/replay/drivers/GAME-SPRINT-100M-VS.json`; scenario: `scripts/replay/scenarios/game-sprint-100m-vs.json`.
- Status: **partial**; clock: **virtual**. Baseline: `.replay-out/run-2026-12-12T09-07-42-657Z/GAME-SPRINT-100M-VS/result.json`.
- Stand: `.replay-out/run-2026-12-12T09-08-43-493Z/GAME-SPRINT-100M-VS/result.json`; probe difference: confirmed; failed driving assertions: 2.
- Baseline errors: 126; unsupported commands: 0.
- Selectors: #switch_ble0, #switch_ble1, #start-btn; result #winner-time, #p1-final-time, #p2-final-time.
- Player 1/2 receive 3/2 Hz vertical translation; no keyboard stepping.
- Limitation: Existing Player.step() calls undefined this.playStep() (index.html:534), producing SDK-caught console errors for sensor steps. No error allowlist or patch. Race may still finish but is not a valid gate.

Baseline probes:

```json
{
  "probe:race:2000": {
    "players": [
      {
        "steps": 11,
        "lastStep": "right",
        "state": "running",
        "distance": 12.331944444444439,
        "time": 0
      },
      {
        "steps": 9,
        "lastStep": "right",
        "state": "running",
        "distance": 6.711111111111113,
        "time": 0
      }
    ],
    "result": [
      "0.00",
      "—",
      "—"
    ]
  },
  "probe:race:10000": {
    "players": [
      {
        "steps": 57,
        "lastStep": "right",
        "state": "finish",
        "distance": 100.16249999999997,
        "time": 10.616666666666665
      },
      {
        "steps": 49,
        "lastStep": "right",
        "state": "running",
        "distance": 92.57499999999987,
        "time": 0
      }
    ],
    "result": [
      "10.62",
      "10.62 s",
      "—"
    ]
  },
  "probe:race:14000": {
    "players": [
      {
        "steps": 57,
        "lastStep": "right",
        "state": "finish",
        "distance": 100.16249999999997,
        "time": 10.616666666666665
      },
      {
        "steps": 69,
        "lastStep": "right",
        "state": "running",
        "distance": 92.57499999999987,
        "time": 0
      }
    ],
    "result": [
      "10.62",
      "10.62 s",
      "—"
    ]
  }
}
```

Stand final probe:

```json
{
  "players": [
    {
      "steps": 1,
      "lastStep": "right",
      "state": "running",
      "distance": 0.21250000000000005,
      "time": 0
    },
    {
      "steps": 1,
      "lastStep": "right",
      "state": "running",
      "distance": 0.21250000000000005,
      "time": 0
    }
  ],
  "result": [
    "0.00",
    "—",
    "—"
  ]
}
```

### GAME-SHOOTING

- Driver: `scripts/replay/drivers/GAME-SHOOTING.json`; scenario: `scripts/replay/scenarios/game-shooting.json`.
- Status: **ok**; clock: **virtual**. Baseline: `.replay-out/run-2026-12-12T09-07-42-657Z/GAME-SHOOTING/result.json`.
- Stand: `.replay-out/run-2026-12-12T09-08-43-493Z/GAME-SHOOTING/result.json`; probe difference: confirmed; failed driving assertions: 1.
- Baseline errors: 0; unsupported commands: 0.
- Selector: #switch_ble0; the game starts on page load.
- Game-world x is observed as sensor-driven movement, not canvas/layout geometry. No canvas hash.

Baseline probes:

```json
{
  "probe:game:1000": {
    "over": false,
    "x": 400,
    "missiles": 0,
    "enemies": 2,
    "roll": 0.23208521775242735
  },
  "probe:game:4000": {
    "over": false,
    "x": 377.9050787490396,
    "missiles": 0,
    "enemies": 5,
    "roll": -0.08376284172783029
  },
  "probe:game:8000": {
    "over": false,
    "x": 0,
    "missiles": 325,
    "enemies": 9,
    "roll": 0
  },
  "probe:game:30000": {
    "over": true,
    "x": 0,
    "missiles": 1760,
    "enemies": 13,
    "roll": 0
  }
}
```

Stand final probe:

```json
{
  "over": true,
  "x": 200,
  "missiles": 0,
  "enemies": 5,
  "roll": 0
}
```

### GAME-SHOOTING2

- Driver: `scripts/replay/drivers/GAME-SHOOTING2.json`; scenario: `scripts/replay/scenarios/game-shooting2.json`.
- Status: **ok**; clock: **virtual**. Baseline: `.replay-out/run-2026-12-12T09-07-51-931Z/GAME-SHOOTING2/result.json`.
- Stand: `.replay-out/run-2026-12-12T09-08-43-493Z/GAME-SHOOTING2/result.json`; probe difference: confirmed; failed driving assertions: 1.
- Baseline errors: 0; unsupported commands: 0.
- Selectors: #switch_ble0; observed #final-score. No bot mode, keyboard firing or page function calls.
- The acc listener uses normalized values with threshold 1.5; this scenario intentionally uses three-axis 16 G boundary pulses to exercise firing, not realistic hand input.
- Game-world player coordinates prove sensor steering; no CSS/layout probes.
- Existing result mismatch: animate increments score after gameOver() captures final-score; observed final SCORE: 304 vs internal score 305.

Baseline probes:

```json
{
  "probe:game:1000": {
    "over": false,
    "score": 127,
    "lastShot": 1704067202000,
    "x": -4.498260358481161,
    "y": 2.5377073581709397,
    "shots": 4,
    "final": "SCORE: 0"
  },
  "probe:game:2000": {
    "over": false,
    "score": 187,
    "lastShot": 1704067202800,
    "x": -0.4900223738348592,
    "y": 3.656425115191004,
    "shots": 4,
    "final": "SCORE: 0"
  },
  "probe:game:6000": {
    "over": true,
    "score": 305,
    "lastShot": 1704067204800,
    "x": -1.7755951029268353,
    "y": 1.2868822585375435,
    "shots": 4,
    "final": "SCORE: 304"
  }
}
```

Stand final probe:

```json
{
  "over": true,
  "score": 308,
  "lastShot": 0,
  "x": 0,
  "y": 0,
  "shots": 0,
  "final": "SCORE: 307"
}
```

### GAME-MARIO

- Driver: `scripts/replay/drivers/GAME-MARIO.json`; scenario: `scripts/replay/scenarios/game-mario.json`.
- Status: **ok**; clock: **virtual**. Baseline: `.replay-out/run-2026-12-12T09-12-10-112Z/GAME-MARIO/result.json`.
- Stand: `.replay-out/run-2026-12-12T09-08-43-493Z/GAME-MARIO/result.json`; probe difference: confirmed; failed driving assertions: 2.
- Baseline errors: 0; unsupported commands: 0.
- Selector: #switch_ble0; connection starts countdown automatically.
- Positions are game-world state only. Scenario uses normalized acceleration through the actual SDK, no keyboard movement.

Baseline probes:

```json
{
  "probe:game:2000": {
    "state": "play",
    "gamestage": 1,
    "score": 100,
    "hiScore": 0,
    "clearTime": 0,
    "player": {
      "x": 762.5555555555563,
      "y": 335.3999999999999,
      "vx": 293.3333333333336,
      "vy": 224,
      "ground": false,
      "power": "big"
    },
    "coins": 0,
    "alive": 8
  },
  "probe:game:6000": {
    "state": "play",
    "gamestage": 1,
    "score": 100,
    "hiScore": 0,
    "clearTime": 0,
    "player": {
      "x": 1870.6388888888857,
      "y": 402,
      "vx": 279.9999999999985,
      "vy": 0,
      "ground": true,
      "power": "small"
    },
    "coins": 1,
    "alive": 8
  },
  "probe:game:12000": {
    "state": "over",
    "gamestage": 2,
    "score": 100,
    "hiScore": 100,
    "clearTime": 0,
    "player": {
      "x": 2298.7222222222254,
      "y": 402,
      "vx": -200,
      "vy": -300,
      "ground": true,
      "power": "small"
    },
    "coins": 1,
    "alive": 8
  }
}
```

Stand final probe:

```json
{
  "state": "play",
  "gamestage": 1,
  "score": 0,
  "hiScore": 0,
  "clearTime": 0,
  "player": {
    "x": 200,
    "y": 388,
    "vx": 0,
    "vy": 0,
    "ground": true,
    "power": "big"
  },
  "coins": 0,
  "alive": 9
}
```

### GAME-RHYTHM

- Driver: `scripts/replay/drivers/GAME-RHYTHM.json`; scenario: `scripts/replay/scenarios/game-rhythm.json`.
- Status: **ok**; clock: **virtual**. Baseline: `.replay-out/run-2026-12-12T09-06-28-655Z/GAME-RHYTHM/result.json`.
- Stand: `.replay-out/run-2026-12-12T09-08-43-493Z/GAME-RHYTHM/result.json`; probe difference: confirmed; failed driving assertions: 1.
- Baseline errors: 0; unsupported commands: 0.
- Selectors: button[onclick="ble.begin('SENSOR_VALUES');"], canvas; START hit area is canvas fraction (0.5, 0.85) from mousePressed().
- Canvas START uses a DOM pointer gesture, not a game function call. Sensor roll alone scores; the acc listener is empty although help text mentions stepping.

Baseline probes:

```json
{
  "probe:rhythm:4000": {
    "state": "playing",
    "score": 0,
    "combo": 0,
    "maxCombo": 0,
    "lane": 0,
    "notes": 3
  },
  "probe:rhythm:12000": {
    "state": "playing",
    "score": 800,
    "combo": 0,
    "maxCombo": 3,
    "lane": 2,
    "notes": 3
  },
  "probe:rhythm:32000": {
    "state": "gameClear",
    "score": 1800,
    "combo": 0,
    "maxCombo": 3,
    "lane": 1,
    "notes": 3
  }
}
```

Stand final probe:

```json
{
  "state": "gameClear",
  "score": 0,
  "combo": 0,
  "maxCombo": 0,
  "lane": 2,
  "notes": 3
}
```

### GAME-BOXING

- Driver: `scripts/replay/drivers/GAME-BOXING.json`; scenario: `scripts/replay/scenarios/game-boxing.json`.
- Status: **ok**; clock: **virtual**. Baseline: `.replay-out/run-2026-12-12T09-07-14-716Z/GAME-BOXING/result.json`.
- Stand: `.replay-out/run-2026-12-12T09-08-43-493Z/GAME-BOXING/result.json`; probe difference: confirmed; failed driving assertions: 2.
- Baseline errors: 0; unsupported commands: 0.
- Selectors: #connectLeft, #connectRight, #startBtn. Result/HUD #score, #totalPunches, #successfulHits, #achievementRate.
- Different 4/3 Hz lateral translations generate threshold-crossing sensor punches. Default maxAcceleration=10 permits start without calibration; calibration not covered.
- Completion alert is recorded in __replayAlerts and dismissed by initSource to avoid blocking the virtual timer. Full text is probed; final screenshot is the completed HUD, not the native modal. No scoring, sensor callback or game function is replaced.

Baseline probes:

```json
{
  "probe:round:10000": {
    "alerts": [],
    "state": "playing",
    "score": 210,
    "maxCombo": 2,
    "stats": {
      "totalPunches": 40,
      "successfulHits": 2,
      "totalPower": 632.627375330663,
      "maxPower": 16.030732211549743,
      "perfectHits": 2,
      "goodHits": 0,
      "missHits": 0,
      "comboSuccess": 0,
      "comboTotal": 0
    },
    "lastPunch": {
      "left": 1704067211620,
      "right": 1704067211660
    },
    "notes": 3,
    "total": 20,
    "display": [
      "210",
      "40",
      "2",
      "10.5%"
    ]
  },
  "probe:round:30000": {
    "alerts": [],
    "state": "playing",
    "score": 1158,
    "maxCombo": 4,
    "stats": {
      "totalPunches": 120,
      "successfulHits": 11,
      "totalPower": 1898.8489305905166,
      "maxPower": 16.030732211549743,
      "perfectHits": 7,
      "goodHits": 4,
      "missHits": 2,
      "comboSuccess": 0,
      "comboTotal": 0
    },
    "lastPunch": {
      "left": 1704067231620,
      "right": 1704067231660
    },
    "notes": 13,
    "total": 20,
    "display": [
      "1158",
      "120",
      "11",
      "57.9%"
    ]
  },
  "probe:round:50000": {
    "alerts": [
      "ゲーム終了!\n\nCLEAR!\n最終スコア: 1810 / 2000\n達成率: 90.5% (目標: 70%)\n最大コンボ: 6\n\nPerfect: 9\nGood: 8\nMiss: 3\n\nパンチ回数: 190\n成功率: 8.9%\n平均パンチ力: 15.8"
    ],
    "state": "idle",
    "score": 1810,
    "maxCombo": 6,
    "stats": {
      "totalPunches": 190,
      "successfulHits": 17,
      "totalPower": 3006.7927914428747,
      "maxPower": 16.030732211549743,
      "perfectHits": 9,
      "goodHits": 8,
      "missHits": 3,
      "comboSuccess": 0,
      "comboTotal": 0
    },
    "lastPunch": {
      "left": 1704067249120,
      "right": 1704067249160
    },
    "notes": 20,
    "total": 20,
    "display": [
      "1810",
      "190",
      "17",
      "90.5%"
    ]
  }
}
```

Stand final probe:

```json
{
  "alerts": [
    "ゲーム終了!\n\nFAILED...\n最終スコア: 0 / 2000\n達成率: 0.0% (目標: 70%)\n最大コンボ: 0\n\nPerfect: 0\nGood: 0\nMiss: 20\n\nパンチ回数: 0\n成功率: 0%\n平均パンチ力: 0"
  ],
  "state": "idle",
  "score": 0,
  "maxCombo": 0,
  "stats": {
    "totalPunches": 0,
    "successfulHits": 0,
    "totalPower": 0,
    "maxPower": 0,
    "perfectHits": 0,
    "goodHits": 0,
    "missHits": 20,
    "comboSuccess": 0,
    "comboTotal": 0
  },
  "lastPunch": {
    "left": 0,
    "right": 0
  },
  "notes": 20,
  "total": 20,
  "display": [
    "0",
    "0",
    "0",
    "0.0%"
  ]
}
```

## Exact self-check and test evidence

- `REPLAY_BRIDGE=http://127.0.0.1:4300 node scripts/replay/self-check.mjs GAME-HURDLE-VS GAME-HURDLE-VS-advance GAME-HURDLE-2D-VS GAME-HURDLE-400M-VS GAME-SPRINT-100M-VS GAME-SHOOTING GAME-SHOOTING2 GAME-MARIO GAME-RHYTHM GAME-BOXING`
- Report: `.replay-out/self-check-1797066522558/{summary.json,summary.md,index.html}`. **8 complete drivers PASS** with exact probes and ordered writes. 2 partial drivers deliberately return non-success; their diagnostic probes also matched exactly, with no probe/write differences. Sprint retained the same 126 existing errors in each run. No tolerance or `knownErrors` allowlist was added.
- `REPLAY_SDK=../ORPHE-CORE-INSOLE.js node --test scripts/replay/tests/*.test.mjs`: **25/25 PASS**, including actual SDK decode/connect tests and new dotted-name, negative-control, partial-status and canvas-gesture tests.
- `node scripts/check-syntax.mjs`: **OK (257 scripts)**. `git diff --check`: clean.
- Source matching origin/develop was verified by Git diff. After the timing regression fix, `compare.mjs --base origin/develop LIGHT GAME-HURDLE-VS` passed both pages with no errors; the other nine assigned pages were covered by baseline/self-check/stand runs, without a separate compare invocation.

## Files changed by A

- Ten `scripts/replay/drivers/GAME-*.json` files listed above: selectors, meaningful probes, driving assertions, result/diagnostic screenshots, coverage/status notes.
- Ten corresponding lowercase `scripts/replay/scenarios/game-*.json`: separate paired pitches, paired sprint frequencies, shooting/steering, action/rhythm and boxing fixtures. Shooting2's raw boundary fixture is explicitly labeled.
- `scripts/replay/runner.mjs`: safe dotted names, `--motionless`, canvas-menu step translation, explicit incomplete status and diagnostic execution outcome.
- `scripts/replay/page-mock.js`: opt-in canvas DOM pointer gesture only; existing Bluetooth/packet behavior unchanged.
- `scripts/replay/comparison.mjs`: partial/blocked drivers cannot pass the gate.
- `scripts/replay/compare.mjs`: clear PARTIAL/BLOCKED report labels.
- `scripts/replay/self-check.mjs`: fingerprint only runtime code and selected inputs; independent authors' notes/other drivers do not invalidate this pair.
- `scripts/replay/tests/runner.test.mjs`: tests for the additions.
- `docs/REPLAY.md`: documents negative controls, incomplete coverage, safe names, canvas gestures and the existing initSource recipe for recorded/dismissed alerts.
- `scripts/replay/drivers/_notes-A.md`: this report and exact baseline probe values. B's files were read only.

The generated self-check HTML report was also rendered through `/run` at 1440×900 and 390×844, plus a reduced full-page JPG. All three shots were opened; layout and PARTIAL/PASS labels are readable. Bridge reply `ok:true`, logs empty. Screenshots: `.shots/replay-A-report-{desktop.png,mobile.png,full.jpg}`.

## Orchestrator follow-up: presentation-only timing differences

The SDK source confirms DATE_TIME is a separate characteristic, not a DEVICE_INFORMATION command; the first byte `24` is year 2024. `comparison.mjs` now masks its seven calendar/subsecond bytes only for base/current comparison. It preserves device, characteristic, scenario time, order and length, and every non-time command byte. Exact self-check still checks raw time bytes.

`page-mock.js` tracks native fetch/body completion and exposes `settle()`. `runner.mjs` awaits full document/native-fetch readiness before setup without advancing virtual time. Scenario playback already starts explicitly after setup; it never started at page load. `state.startedAt` now exposes that clock anchor for diagnostics.

Added files: `tests/readiness.test.mjs`, `tests/fixtures/readiness-base.html`, `readiness-extra.html`, shared `readiness-game.js`, extra `readiness-extra.js` / `readiness-extra-guide.js`, and `readiness-catalog.json`. The two pages use the same real SDK and UI connection/start steps; only the extra page includes two deferred scripts and catalog/guide fetches. No page game functions or callbacks are injected.

- Full SDK + bridge test command: `REPLAY_BRIDGE=http://127.0.0.1:4300 REPLAY_SDK=../ORPHE-CORE-INSOLE.js node --test scripts/replay/tests/*.test.mjs`: **28/28 PASS**, no skips.
- Focused recheck additionally asserted both extra fetch promises really resolve: **2/2 PASS**.
- Fixture results: `.replay-out/readiness-fixture/results.json`. Both variants: start at virtual **1000 ms**; 200 samples at scenario 1000 ms, 400 at 2000 ms; final energy **514.83349609375**, pitch **0.26038398038497385**. Semantic probes and raw ordered writes are identical. Logs empty.
- Opened both fixture pages' desktop/mobile screenshots in `.shots/replay/readiness-fixture/`: readable, no overlap/overflow.
- Comparison unit test reproduces the reported `[24,1,1,9,0,0,79]` vs `[24,1,1,9,0,0,73]`: ordinary comparison passes, exact self-check fails as designed; LED-byte, device, scenario-time and length changes still fail.
- The orchestrator's actual brushed-up integration checkout was not modified or run from this worktree; the paired fixture proves the deferred-script/fetch path here. Integration should rerun its real compare gate with this harness change.

## Direct comparison smoke check after timing update

- `REPLAY_BRIDGE=http://127.0.0.1:4300 node scripts/replay/compare.mjs --base origin/develop LIGHT GAME-HURDLE-VS`: **2/2 PASS**, exit 0, no errors on either side. Report: `.replay-out/compare-1797067392340/{summary.json,index.html}`.
- The generated comparison report was rendered and opened at desktop 1440×900 and mobile 390×844. PASS labels, Japanese/English copy and paired images are readable; bridge logs empty. `.shots/replay-A-compare-{desktop,mobile}.png`.
- Latest syntax check after fixture additions: `node scripts/check-syntax.mjs`: **OK (261 scripts)**. `git diff --check`: clean.

### Baselines remain unchanged after startup settling

All ten A driver pairs in the final sweep have completed: every semantic probe matches its standalone baseline recorded above, and each pair has identical raw ordered writes. The eight complete drivers have zero errors. The partial Sprint driver retains exactly 126 errors; 2D remains partial without runtime errors. Machine-readable comparison: `.replay-out/session-A/baseline-after-settle.json`. All remaining drivers have now completed; see the final certification below.

## Final certification of the shared harness

- `REPLAY_BRIDGE=http://127.0.0.1:4300 node scripts/replay/self-check.mjs --all` completed on stable sources. Report: `.replay-out/self-check-1797067209750/{summary.json,summary.md,index.html}`.
- **29 pairs: 24 PASS, 5 PARTIAL. Zero semantic-probe or ordered-write differences. Zero unexpected failures among complete drivers.** All 9 original drivers, 8 complete A drivers and 7 complete B drivers pass.
- PARTIAL: GAME-HURDLE-2D-VS, GAME-SPRINT-100M-VS, OH1, POSE and p5.ORPHE.FSR_visualise_0327_submit. Exit 1 is intentional: incomplete drivers must never appear as passing coverage. Their diagnostic probes also match exactly. Existing Sprint and POSE errors remain visible.
- Runtime/input fingerprint: `6983a1c6b26feb104dd02e521d6255feb8a36d99f1499349638c389eef4b29ac`; source fingerprint: `465f3c129acbca136eea2fa2c84c73c5e10257f5c9de6e3d4676c7a7147c7ad0`.
- `_notes-B.md` Harness requests re-read before completion; no unaddressed new request. OH1/camera fixtures remain explicitly unsupported, not fabricated.
- Final `git diff --check` clean; assigned example directories and assets remain unmodified. No commits, pushes, branches or PRs were created.

Final aggregate report also rendered and opened at 1440×900 / 390×844: `.shots/replay-A-final-summary-{desktop,mobile}.png`. PASS labels and stacked mobile comparisons are readable; bridge `ok:true`, logs empty.
