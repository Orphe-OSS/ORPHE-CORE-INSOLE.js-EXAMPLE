# GAME-RHYTHM · Toolkit migration

## Scope and sources

Own constructor + inline `ble.begin('SENSOR_VALUES')` becomes `cores[0]` + `buildCoreToolkit(..., 'SENSOR_VALUES')`. The sensor listeners, 400 × 600 canvas, sound, note generation, collisions, scoring and restart stay byte-for-byte unchanged apart from the one allowed result hook at the finished transition. README metadata/FW fields are untouched.

Sources: `GAME-RHYTHM/sketch.js` (roll → star, automatic collision scoring, 30-second round, R restart); `README.md` (unknown FW); SDK `src/toolkit/core-toolkit.ts` (public globals, signature, CORE CR- name filter, default range preservation, optional Bootstrap controls); `CORETOOLKIT-STARTER/sketch.js` (usage pattern); `docs/BRUSHUP-PLAYBOOK.md`; `docs/EXAMPLE-UX-STANDARD.md`. LP tokens inherited verbatim from `assets/css/example-shell.css`, checked against the read-only LP `css/landing.css`.

## Presentation and limits

Stack shell, Japanese/English introductory copy and guide, toolkit label, connection notices, fixed-size scrollable game frame. The old h1 remains as an eyebrow to preserve its DOM. A viewport meta makes mobile text readable. No drawing scale or game-input change. The original canvas help still mentions stepping although the acceleration handler is empty; new surrounding copy explains this truthfully. Start remains pointer/touch-only and restart remains keyboard-only because changing inputs is outside this migration. The game animation does not acquire reduced-motion behavior.

Toolkit's optional Bootstrap modal/icon controls are hidden by page-local CSS. These pages did not load Bootstrap or bootstrap-icons; no new dependency is permitted. The generated main switch remains the sole connection path. Settings/LED/battery keyboard accessibility and a dependency-free toolkit UI are SDK follow-ups, not duplicated page implementations.

## Three-minute physical-device check (not yet executed)

1. 0:00–0:30: Open in a supported browser, power one CORE, toggle 01 and cancel once. The switch must return off; no START until orientation data arrives. Connect again and select the CORE.
2. 0:30–1:00: Tilt the CORE gently sideways while holding it securely. START must appear; press it. The star must track tilt and overlaps must increase Score, play hit sounds and update Combo.
3. 1:00–1:40: Complete the 30-second round. Verify one result in browser history, matching the canvas Score and Max Combo. Press R and verify a fresh round starts at zero.
4. 1:40–2:20: Toggle 01 off and on. Check disconnect/reconnect state and resumed star movement; a frozen star is not evidence of an active connection.
5. 2:20–3:00: Check a small screen: only the game frame scrolls sideways; guide opens/closes with keyboard and Escape. Record CORE model, actual FW, tester, date and outcome separately; do not fill README FW fields based on this synthetic test.

## TODO(owner)

- Which FW will be used for the above physical check, and which FW actually passes? No hardware/FW validation has been claimed or recorded.
- Review the later change request for canvas-only START keyboard access, touch restart and obsolete canvas instructions. These are deliberately outside the connection/presentation diff.

## Line-level executable change table

| File:line (head) | Before → after | Reason |
|---|---|---|
| `index.html:12` | legacy `site-analytics.js` → existing integrated `site-kit.js` tag | Foundation already in starting worktree; sanctioned guard replacement, not added by this migration. |
| `index.html:13` | no shell → deferred `example-shell.js` | Required presentation foundation; no page game code. |
| `index.html:25–28` | inline begin button → toolkit placeholder and external label | Removed the only old connect control, including its inline handler. |
| `index.html:38` | no toolkit bundle → v0.5.0 toolkit, directly after unchanged v0.5.0 device SDK | Required SDK connection UI, same URL as CORETOOLKIT-STARTER. |
| `sketch.js:1–4` | own `new OrpheCoreInsole({profile:coreProfile({namePrefix:'CR-'}),id:0,events…})` → `var ble=cores[0]` plus `buildCoreToolkit(...,'SENSOR_VALUES')` | Same CORE profile/slot/mode; `useSharedBridge:false, autoReconnect:false` preserves original direct-connect behavior. All consumers still use `ble`. Error presentation belongs to toolkit. |
| `sketch.js:119` | no result call → guarded one-line `OrpheSite.result` | Explicitly permitted result hook, only at `GAME_CLEAR` transition, before `return`; finite score/maxCombo/durationS. |
| `drivers/GAME-RHYTHM.json:24,66–80` | old connect selector → switch selector; retain original in `setupBase` | Connection-only test difference; scenario, timings, probes, assertions unchanged. |

No other page JavaScript changed. `style.css`, local p5 files and README are unchanged.

## Guard result and proposed waiver (review required)

`node scripts/guard/guard.mjs --base origin/develop GAME-RHYTHM` at base `76ba953793dbe8ba704b8e037a21654984b57887`:

| Scripts | DOM | Assets | Shared assets |
|---|---|---|---|
| FAIL 2: toolkit tag + constructor replacement | FAIL 1: removed inline connect button only | FAIL 1: toolkit CDN URL new to this page | PASS |

The assets guard treats a new SDK toolkit URL as a new third-party resource even though it is the explicitly required v0.5.0 dependency. No asset deleted/renamed; no other URL added. Raw evidence: `.shots/rhythm-guard.txt`. `scripts/guard/allow.json` was not edited. Proposed entries for the orchestrator after reviewing the entire diff:

```json
[
  {
    "example": "GAME-RHYTHM",
    "file": "GAME-RHYTHM/index.html",
    "reason": "Owner-authorized toolkit migration: replace inline begin button with toolkit placeholder, load the existing v0.5.0 toolkit CDN URL, and apply shell presentation. No other DOM control removed.",
    "hash-of-diff": "b8ae687dd6657fc7e1cd76c617829233879eec040e7a5da665358353b508d45f"
  },
  {
    "example": "GAME-RHYTHM",
    "file": "GAME-RHYTHM/sketch.js",
    "reason": "Owner-authorized connection-only migration: alias ble to cores[0], build SENSOR_VALUES toolkit; retain sensor consumers and add the one permitted result hook at round completion.",
    "hash-of-diff": "2a4d24a34e839cd39053ed2105a538355f5e5e3353b3e055c0f0e7489207aef8"
  }
]
```

## Screenshots and browser checks

Viewed `.shots/rhythm-before-desktop.png` (1440×900) and `rhythm-before-mobile.png` (390×844 fresh load). Original mobile had no viewport meta and rendered as a tiny desktop page. Baseline logs: only root `/favicon.ico` 404. A data favicon removes that request on the migrated page.

Viewed final `.shots/rhythm-after-desktop.png`, `rhythm-after-mobile.png`, `rhythm-after-mobile-full.jpg`, Japanese guide `rhythm-guide-ja.png`, English body `rhythm-after-en.png`, and English mobile guide `rhythm-guide-en-mobile.png`. Also captured `rhythm-after-full.jpg`, `rhythm-after-laptop.png` (1366×768), `rhythm-after-360.png`, `rhythm-no-bluetooth-mobile.png`. Render responses: `rhythm-render.json`, `rhythm-final-render.json`, `rhythm-a11y.json`; all `ok:true`, logs empty. Mobile document scrollWidth = innerWidth = 390; canvas remains 400×600. Unsupported Bluetooth shows browser guidance. Tab reaches guide controls; Escape closes it and returns focus to the invoking guide button. Existing canvas-only start remains the accessibility limitation above. Hardware, audible output quality, 200% zoom, fullscreen and HUB were not exercised in this page check.

## Replay verdict: migrated, exact match

- Unmodified-page `self-check` PASS after the shared harness stabilized: `.replay-out/self-check-1797069433105/summary.json`. An earlier run was invalidated by the harness changing while it ran; it was not counted as a pass.
- `REPLAY_BRIDGE=http://127.0.0.1:4300 node scripts/replay/compare.mjs --base origin/develop GAME-RHYTHM` PASS: `.replay-out/compare-1797069724297/summary.json`, both runs `ok:true`, all probes equal, no new console errors. At 4s/12s/32s: scores 0/800/1800, maxCombo 0/3/3, states playing/playing/gameClear; remaining probes also exactly equal.
- Initial default-toolkit comparison failed (1800 → 1600). SDK `src/bridge.ts` creates tab IDs using Math.random; Toolkit enables shared bridge by default while original begin did not. Explicit public `useSharedBridge:false` and `autoReconnect:false` preserve original connection behavior and restore exact equality. No scoring or random-seeding patch was made to production or driver.
- Bluetooth write differences: **none**, including raw timestamp bytes in these runs. Both write `info: [1,0,100,0,0,0,0,3,3]` then `time: [24,1,1,9,0,0,60]`, at scenario time 0. `info` is DEVICE_INFORMATION: opcode 1/settings, lr 0, LED brightness 100, motor/reserved 0, auto-run/time bytes 0, acc/gyro range indexes 3/3 (`src/profiles/core.ts:encodeCoreDeviceInformation`, `src/protocol/commands.ts`). `time` is DATE_TIME: YY/MM/DD/hh/mm/ss/10ms (`src/protocol/datetime.ts`); this is the mock clock, not a firmware date.
- Reference `CORETOOLKIT-STARTER` run PASS: `.replay-out/run-2026-12-12T09-57-20-768Z/CORETOOLKIT-STARTER/result.json`. Same slot-0 info bytes, same 7-byte time command with last byte 70 because its setup begins 100ms later. Slot 1 has lr=1 and a later clock. No new application command was introduced.
- `node --check GAME-RHYTHM/sketch.js` PASS; repository `check-syntax` PASS (306 scripts) and `check-links` PASS at this point.

## Task M — post-merge verification

This section supersedes earlier pending guard / verification notes; firmware and physical-device validation remain unverified.

- Replay `GAME-RHYTHM` against `origin/develop`: **equal**. Evidence: `.replay-out/compare-1797073108680/summary.json`.
- Guard: WAIVED with two individually reviewed file/hash entries. Full post-merge diagnostics: `.preview/guard-final.log`. Japanese reasons are in `scripts/guard/allow.json`.
- Static syntax, links and site-kit checks pass. Final logs: `.preview/check-*-final.log`.
- `shell.css` hides only the duplicate feedback button in the shared footer. The stack header remains the single entry point; shared shell source is untouched. A shared-shell follow-up can centralize this policy.
- Visually reviewed 1440×900 and 390×844: `.shots/mig-GAME-RHYTHM-after.png`, `.shots/mig-GAME-RHYTHM-mobile.png`; live public before image: `.shots/mig-GAME-RHYTHM-before.png`. Reduced full-page captures are also saved.
- Exactly one feedback entry point at both viewports. No new horizontal document overflow. UI measurements and complete logs: `.preview/view-GAME-RHYTHM.json`.
- Final local renders have zero console errors. Public before captures may retain the existing favicon 404; their logs are separate.
- With Bluetooth absent, the page explains the supported browsers and disables/hides connection controls. Keyboard Enter/Escape and restored focus pass for feedback and guide. Evidence: `.preview/ui-GAME-RHYTHM.json`. No feedback was submitted.
- No production page was restored. The existing three-minute physical-device checklist remains the owner handoff; supply the actual or planned FW, device, tester and date before recording any hardware result.

## 2026-12-12 — connection regression checks

ページの実装変更なし。CORE 2形式/CORE 3形式の入力、接続ライフサイクルと既存self-checkを確認しました。

以下はWeb Bluetoothの模擬入力です。実機・FWの動作確認ではありません。以前の「すべてPASS」という記述より、この表と残件を優先してください。

| State | 1: 種別 | 2: 自動chooserなし | 3: 同名/重複 | 4: 受信 | 5: 再接続 | 6: 取消 | 7: 非対応 |
|---|---|---|---|---|---|---|---|
| base | PASS | PASS | N/A | NOT RUN | N/A | PASS | FAIL |
| before | PASS | PASS | N/A | NOT RUN | PASS | PASS | PASS |
| current | PASS | PASS | N/A | PASS | PASS | PASS | PASS |
| adopt | PASS | PASS | N/A | NOT RUN | PASS | PASS | PASS |

Stateはbase=origin/develop、before=この作業開始時HEAD、current=このworktree、adopt=読み取り専用ex-adoptです。NOT RUNは比較状態で全ケースを再実行していない、またはハンドラーを観測できない項目です。N/Aは該当するスロット・操作・表示がない項目です。PASSの範囲・入力モード・各失敗の根拠は全ケース表（ローカルのみ: `.preview/dt-connect-matrix.md`）を参照してください。

- 接続/再接続/取消: JSON（ローカルのみ: `.preview/dt-connect/current/GAME-RHYTHM-lifecycle-core-CR-3.json`）。同一1.2秒入力でハンドラー回数を比較。
- load/reload・checked switchを伴うpersisted pageshowの模擬・重複・Bluetoothなし: JSON（ローカルのみ: `.preview/dt-connect/current-edge/GAME-RHYTHM-edge-core-CR-3.json`）。ネイティブbfcacheや実タブ間共有の検証ではありません。
- 形式/モード: JSON（ローカルのみ: `.preview/dt-connect/current-formats/GAME-RHYTHM-formats-core-CR-3.json`）。INSOLEのファイル名末尾CR-3はCLI既定値で、INSOLEの入力はkind=insole/INS-SIM-1です。
- 結果・前後証拠・標準チェック・画面確認: dt-connect-findings.md（ローカルのみ: `.preview/dt-connect-findings.md`）。
- SDKの重複ガードは名前ではなくobject/idを比較。同名の別端末は接続できます。2スロットのページでは、日本語の明確な重複理由が不足しています。SDK修正候補（ローカルのみ: `.preview/dt-connect-sdk.patch`）は未適用・未ビルドです。

TODO(owner): 指定されたCORE 3.0/CR-3とCORE 2.0/CR-2、使用予定のINSOLE/FWで実機確認し、確認者・日付・実際のFWを知らせてください。タブ共有・実bfcache・誤った種別の選択も確認対象です。対応FWと動作確認済みFWは記入していません。
