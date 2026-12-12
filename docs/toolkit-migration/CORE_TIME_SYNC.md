# CORE_TIME_SYNC toolkit migration

Status: migrated. Physical device / firmware validation is pending; no README or firmware field was changed.

## Scope and sources

- `index.html`: direct `new OrpheCoreInsole` / notification button replaced by v0.5.0 CoreToolkit; `core = cores[0]` preserves all measurement consumers. One CORE, `SENSOR_VALUES`, CR- name prefix, no range override. Explicit `autoReconnect:false,useSharedBridge:false` preserve the old direct `begin()` defaults.
- `index.html`: stack shell, Japanese-first / English introduction and instructions, viewport, connected-only time commands, labelled switch and retained result IDs. No game-end hook: this is a utility with no finished-play state.
- `shell.css`: responsive cards, readout/empty states and system-glyph toolkit icons. Reuses the repository's existing Bootstrap CSS/bundle for the toolkit's modal; no new package, font, download or build.
- `guide.json`: bilingual workflow, units, connection recovery and sources.
- `scripts/replay/drivers/CORE_TIME_SYNC.json`: `setupBase` retains the old button; current setup changes only its selector to `#switch_ble0`. Scenario/probes/assertions are unchanged.

Facts: original `CORE_TIME_SYNC/index.html` and README (one CORE, converted_acc, time APIs); SDK `src/toolkit/core-toolkit.ts` (public cores/buildCoreToolkit/options), `src/device/orphe-core-insole.ts:399` (opt-in reconnect/shared bridge), `src/ble/transport.ts:331` (read can scan), `src/device/time-sync.ts` (three reads, epoch ms), `src/profiles/core.ts:632` (settings / clock / notification handshake). LP tokens are inherited from example-shell.css and checked against the read-only landing.css. The published v0.5.0 toolkit was also inspected; pages do not load the unreleased SDK.

## Every script change

Line numbers refer to the migrated file. `origin/develop` is `76ba953793dbe8ba704b8e037a21654984b57887`.

| File:line | Before → after | Reason / preserved behavior |
|---|---|---|
| index.html:11 | no shell → deferred example-shell | Presentation, guide and environment status only. |
| index.html:14 | legacy site-analytics → site-kit | Already present in the integrated starting worktree; not edited in this session. |
| index.html:59 | SDK only → SDK then v0.5.0 toolkit | The required public toolkit entry, same SDK version. |
| index.html:60 | no Bootstrap JS → existing local bundle | Toolkit settings modal dependency already shipped in assets; shared file unchanged. |
| index.html:62–64 | constructor / profile / onError → buildCoreToolkit and `var core = cores[0]` | Rebind one name, same device profile and notification. Toolkit owns connection/error UI. |
| index.html:65–73 | always enabled time commands → disabled until onStartNotify, disabled onDisconnect | A read can initiate scanning in SDK transport. Prevents an alternate connection path before/after toolkit use. No time/measurement algorithm changed. |
| index.html:93 (old 55–57 removed) | activateNotify → removed | Its direct begin path and button are replaced by toolkit switch. |

`converted_acc`, `getCoreTime`, and `doAdjustCoreTime` bodies are unchanged. No result formatting, timing calculation, SDK command or sensor callback was rewritten. Home-button script and other existing script order are preserved.

## Replay and writes

Commands (with `REPLAY_BRIDGE=http://127.0.0.1:4300`):

- `node scripts/replay/run.mjs CORE_TIME_SYNC` before: PASS. `.replay-out/run-2026-12-12T09-55-46-017Z/CORE_TIME_SYNC`.
- `node scripts/replay/self-check.mjs CORE_TIME_SYNC` before: PASS, exact reproducibility. `.replay-out/self-check-1797069393859`.
- `node scripts/replay/compare.mjs --base origin/develop CORE_TIME_SYNC`: PASS; exact probes and writes. `.replay-out/compare-1797069536905`.
- `node scripts/replay/run.mjs CORETOOLKIT-STARTER`: PASS reference. `.replay-out/run-2026-12-12T09-59-30-353Z/CORETOOLKIT-STARTER`.

Probes at 1000/4000/6000 ms compare displayed acceleration, received DateTime, complete sync result and raw time writes. Example final acceleration is `x:-0.453125, y:0, z:0.8916015625`. DateTime / sync timestamps are fixed replay fixtures, not measured firmware claims. New logs/errors: none.

**Differing writes: none.** Base and current send exactly:

| Characteristic | Bytes (decimal) | Meaning / SDK source |
|---|---|---|
| DEVICE_INFORMATION (`info`) | `[1,0,100,0,0,0,0,3,3]` | Write settings (`0x01`), preserved fixture mount/brightness/ranges. `profiles/core.ts` encodeCoreDeviceInformation and begin. Also sent by CORETOOLKIT-STARTER slot 0. |
| DATE_TIME (`time`) | `[24,1,1,9,0,0,79]` | begin's automatic clock synchronization. `device/time-sync.ts`, `protocol/datetime.ts`. STARTER uses the same 7-byte command shape, with its own setup clock (`[24,1,1,9,0,0,70]`). |
| DATE_TIME (`time`) | `[24,1,1,9,0,1,20]` | Explicit page sync button; preserved exactly. |

## Guards and waiver proposal

`node scripts/guard/guard.mjs --base origin/develop CORE_TIME_SYNC`:

| scripts | DOM | assets | shared assets |
|---|---|---|---|
| FAIL (5) | FAIL (2) | FAIL (1) | PASS |

Expected diagnostics: replaced inline connection script; added toolkit; newly referenced existing local Bootstrap bundle; removed `activateNotify` button; newly referenced existing local Bootstrap stylesheet; toolkit URL counted as new third-party URL. No other existing DOM contract or asset was lost. The CSS/bundle are needed to make this formerly unstyled page's toolkit work; this is an explicit departure from a literal DOM/assets PASS. No guard configuration was edited.

Review the exact diff before the orchestrator adds these entries to `scripts/guard/allow.json`:

```json
[
  {
    "example": "CORE_TIME_SYNC",
    "file": "CORE_TIME_SYNC/index.html",
    "reason": "Approved toolkit connection migration: replace direct constructor/begin/button, gate DateTime commands on notification/disconnect, load v0.5.0 toolkit and existing Bootstrap assets; preserve measurement bodies and IDs; replay probes and writes identical. Bilingual shell/layout only otherwise.",
    "hash-of-diff": "bf0e84726c917d161d4fe54200227e468682c03f378dbf0012b24d35a18deced"
  },
  {
    "example": "CORE_TIME_SYNC",
    "file": "assets/js/bootstrap.bundle.min.js",
    "reason": "Existing unchanged repository Bootstrap bundle newly reached by CORE_TIME_SYNC solely for the SDK toolkit settings modal; no shared asset edits or downloaded dependency.",
    "hash-of-diff": "ef9cbd6e35807ae80b5e0f97db5e1d4a2927f6457a440cdea68fca59d0745e43"
  }
]
```

## Visual and accessibility evidence

Before: `.shots/CORE_TIME_SYNC-before-{desktop,mobile}.png` and `-full.jpg`. Baseline had only the bridge favicon 404.
After: `.shots/CORE_TIME_SYNC-after-{desktop,mobile}.png`, `-full.jpg`, `-en.png`, `-guide.png`. 1440×900 / 390×844 fresh loads, Japanese and English, guide/Escape tested. Final screenshots supersede the first layout trial.
Additional: `.shots/CORE_TIME_SYNC-unsupported-360.png`, `.shots/CORE_TIME_SYNC-zoom200.png`. No horizontal document overflow at 360px or 200% CSS zoom. The 200% CSS-zoom stress screenshot exposes clipping in the shared fixed shell identity/chips (media queries do not adapt to CSS zoom); this is reported to the shell owner, not claimed as a full native-browser zoom pass. With Web Bluetooth absent the shell explains Chrome / Edge / Bluefy, hides the connection wrapper and leaves time controls disabled; guide focus returns to its opener on Escape. Toolkit-independent instructions remain readable. Existing Japanese generated result text is retained to keep its consumer unchanged; the bilingual guide explains its units.

## Toolkit API gaps / limitations

No blocking API gap: readDateTime/syncTime are public on the toolkit device. v0.5.0 settings/battery/LED controls are clickable spans and are not fully keyboard accessible; fixing the toolkit markup is outside this folder. The switch and page buttons have labels, ≥44px target rows/buttons and visible focus. Headless replay cannot verify radio, device clock accuracy or permissions UI. No camera/audio/gameplay is present.

## Three-minute owner check

1. (0:00–0:45) Open in a supported browser with one CORE on the desk. Verify time buttons are disabled. Cancel the toolkit chooser once, then select the CORE via CORE 01. Gently tilt it: x/y/z must change and time buttons must become available.
2. (0:45–1:30) Press 時刻を取得する. Confirm seven DateTime values appear. Press 時刻補正実行. Confirm three round-trip values, average, PC and CR times appear (not an accuracy certification).
3. (1:30–2:15) Read time again; confirm an updated response. Switch CORE 01 off: time buttons must disable. Reconnect with the same switch; tilt again and confirm fresh values.
4. (2:15–3:00) Open/close the guide with keyboard, check narrow-screen controls, and record the actual device, firmware, tester/date and result for the owner. No firmware claim has been entered here.

TODO(owner): run the above on actual hardware and provide supported/tested FW; review guard waivers. Do not infer firmware support from the replay fixture or the README's historical validation paragraph.

Additional checks: page-scoped inline-JS/guide/driver JSON parsing PASS; byte-for-byte comparison of converted_acc, getCoreTime and doAdjustCoreTime bodies against origin/develop PASS. A real-clock mock bridge check of the two `.time-grid button[onclick]` controls returned disabled `[true,true]` before connection, `[false,false]` after notification started and `[true,true]` after toolkit disconnect, with no logs. (The first diagnostic mistakenly included the toolkit's own Reset button; the corrected selector above targets only time commands.)

## Post-merge completion correction

The earlier PASS was not stable after integration: the bridge pointer clicks missed the time buttons below the 900px viewport. Acceleration already matched, but read/sync stayed empty. The driver now scrolls each time button into view before clicking in both setup and setupBase. No assertion, probe, virtual timing, sensor scenario or page behavior changed. Comparison .replay-out/compare-1797073068123/summary.json is equal, with all three raw writes identical.

## Task M — post-merge verification

This section supersedes earlier pending guard / verification notes; firmware and physical-device validation remain unverified.

- Replay `CORE_TIME_SYNC` against `origin/develop`: **equal**. Evidence: `.replay-out/compare-1797073068123/summary.json`.
- Guard: WAIVED with two individually reviewed file/hash entries. Full post-merge diagnostics: `.preview/guard-final.log`. Japanese reasons are in `scripts/guard/allow.json`.
- Static syntax, links and site-kit checks pass. Final logs: `.preview/check-*-final.log`.
- `shell.css` hides only the duplicate feedback button in the shared footer. The stack header remains the single entry point; shared shell source is untouched. A shared-shell follow-up can centralize this policy.
- Visually reviewed 1440×900 and 390×844: `.shots/mig-CORE_TIME_SYNC-after.png`, `.shots/mig-CORE_TIME_SYNC-mobile.png`; live public before image: `.shots/mig-CORE_TIME_SYNC-before.png`. Reduced full-page captures are also saved.
- Exactly one feedback entry point at both viewports. No new horizontal document overflow. UI measurements and complete logs: `.preview/view-CORE_TIME_SYNC.json`.
- Final local renders have zero console errors. Public before captures may retain the existing favicon 404; their logs are separate.
- With Bluetooth absent, the page explains the supported browsers and disables/hides connection controls. Keyboard Enter/Escape and restored focus pass for feedback and guide. Evidence: `.preview/ui-CORE_TIME_SYNC.json`. No feedback was submitted.
- No production page was restored. The existing three-minute physical-device checklist remains the owner handoff; supply the actual or planned FW, device, tester and date before recording any hardware result.

## 2026-12-12 — connection regression checks

加速度が届かないSTEP_ANALYSIS単独の設定を除去。SENSOR_VALUESと併用モード、時刻操作は保持しています。

以下はWeb Bluetoothの模擬入力です。実機・FWの動作確認ではありません。以前の「すべてPASS」という記述より、この表と残件を優先してください。

| State | 1: 種別 | 2: 自動chooserなし | 3: 同名/重複 | 4: 受信 | 5: 再接続 | 6: 取消 | 7: 非対応 |
|---|---|---|---|---|---|---|---|
| base | PASS | PASS | N/A | NOT RUN | N/A | PASS | FAIL |
| before | PASS | PASS | N/A | FAIL | PASS | PASS | PASS |
| current | PASS | PASS | N/A | PASS | PASS | PASS | PASS |
| adopt | PASS | PASS | N/A | NOT RUN | PASS | PASS | PASS |

Stateはbase=origin/develop、before=この作業開始時HEAD、current=このworktree、adopt=読み取り専用ex-adoptです。NOT RUNは比較状態で全ケースを再実行していない、またはハンドラーを観測できない項目です。N/Aは該当するスロット・操作・表示がない項目です。PASSの範囲・入力モード・各失敗の根拠は全ケース表（ローカルのみ: `.preview/dt-connect-matrix.md`）を参照してください。

- 接続/再接続/取消: JSON（ローカルのみ: `.preview/dt-connect/current/CORE_TIME_SYNC-lifecycle-core-CR-3.json`）。同一1.2秒入力でハンドラー回数を比較。
- load/reload・checked switchを伴うpersisted pageshowの模擬・重複・Bluetoothなし: JSON（ローカルのみ: `.preview/dt-connect/current-edge/CORE_TIME_SYNC-edge-core-CR-3.json`）。ネイティブbfcacheや実タブ間共有の検証ではありません。
- 形式/モード: JSON（ローカルのみ: `.preview/dt-connect/current-formats/CORE_TIME_SYNC-formats-core-CR-3.json`）。INSOLEのファイル名末尾CR-3はCLI既定値で、INSOLEの入力はkind=insole/INS-SIM-1です。
- 結果・前後証拠・標準チェック・画面確認: dt-connect-findings.md（ローカルのみ: `.preview/dt-connect-findings.md`）。
- SDKの重複ガードは名前ではなくobject/idを比較。同名の別端末は接続できます。2スロットのページでは、日本語の明確な重複理由が不足しています。SDK修正候補（ローカルのみ: `.preview/dt-connect-sdk.patch`）は未適用・未ビルドです。

TODO(owner): 指定されたCORE 3.0/CR-3とCORE 2.0/CR-2、使用予定のINSOLE/FWで実機確認し、確認者・日付・実際のFWを知らせてください。タブ共有・実bfcache・誤った種別の選択も確認対象です。対応FWと動作確認済みFWは記入していません。
