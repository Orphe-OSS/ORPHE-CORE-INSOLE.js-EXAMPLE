# TERMINAL — toolkit migration

Status: migrated; both CORE and INSOLE exact replay PASS; physical devices untested.
Base: `origin/develop` = `76ba953793dbe8ba704b8e037a21654984b57887`.

## Connection scope

The old page created a standalone `buildDeviceSlot(... toolkit: false)` and had a `connectDevice()` function calling `begin()` / `reset()`. The change uses the same helper's toolkit path and the same `device = slot.device` alias. Existing hex parsing, transport write/read commands, logging buffers, lost-data handling, pause/resume, CSV construction and download handlers stay unchanged.

CORE keeps all three notification options; INSOLE keeps streaming modes 1 / 3 / 4. Auto-reconnect and shared bridge remain disabled as in the old page. The existing mode selectors configure the toolkit before its connection switch handler. INSOLE uses public `getInsoleToolkitSession(0).setStreamingMode()`; queued session operations ensure the selected mode is applied before connect. CORE uses the switch's notification attribute read by `toggleCoreModule`. Device information table rendering moves from page-owned `begin().then()` to `onStartNotify`; intentional disconnect state is cleared before toolkit disconnect to preserve the original no-alert behavior.

## Replay driver scope

`TERMINAL.json`: CORE combined STEP_ANALYSIS_AND_SENSOR_VALUES. `TERMINAL-INSOLE.json`: INSOLE streamingMode 3. Both use the same 1.2 second tilt scenario and exercise manual info LED bytes `[02,01,02]`, explicit DATE_TIME write, both Read controls, Pause/Play, CSV export and Clear. Probes capture actual textarea contents, decoded info table, every buffer count, playback state and the actual CSV Blob text.

Test-only instrumentation wraps `URL.createObjectURL` to read the generated CSV Blob and then forwards unchanged to the native method. It does not change sensor input, page processing or download content. Native `Blob.text()` completion is awaited before probing. The initial driver failed because bridge clicks did not scroll off-screen buttons into view; explicit scroll steps fixed the driver without altering the page. A readiness barrier after connect waits for device information before advancing the virtual clock, avoiding incidental asynchronous time-sync scheduling.

## Toolkit API gaps / presentation choices

- No raw-command gap: the toolkit device exposes the same `transport.write`, `commands.readDeviceInformation` and `readDateTime` paths. These consumers are unmodified.
- There is no separate public disconnected CORE notification setter; the toolkit-generated switch notification attribute is set before its handler, as read in SDK `core-toolkit.ts`.
- The page did not load Bootstrap/icons. Only the toolkit connection UI is exposed; optional toolkit modal/LED controls are hidden. Existing terminal commands and mode selectors remain. No new runtime dependency is added beyond the requested toolkit script.
- The shell uses dock mode to retain the existing header/layout. A bilingual guide and unsupported-browser notice are added. This is a continuous terminal, so no game result hook is applicable.

Sources: original `TERMINAL/index.js`, `TERMINAL/README.md`, `assets/js/device-slot.js`; read-only SDK `src/toolkit/{core-toolkit,insole-toolkit,entry}.ts`, `src/session/insole-toolkit-session.ts`, `src/profiles/{core,insole}.ts`.

## Three-minute real-device checklist

1. (0:00–0:40) Select CORE and combined notification mode. Connect using the toolkit switch. Confirm the connection status, decoded information table and hex stream. Tilt the sensor: the incoming hex must change.
2. (0:40–1:15) Click both Read buttons. Confirm info hex/table and decoded time. Send `02,01,02` only on a test CORE using the existing command field; confirm the LED command behaves as previously. Pause: buffer counts must stop; Play: counts resume.
3. (1:15–1:45) Download CSV and open it. Confirm it contains the received bytes/UUID labels. Clear the log and confirm the counter restarts. Switch off intentionally: no unexpected-disconnect alert; reconnect and resume receiving.
4. (1:45–2:40) Reload for INSOLE. Test modes 1, 3 and 4 in turn, disconnecting before each change. Confirm each selected mode actually streams, both Read controls work and CSV exports bytes. Do not change FW or calibration for this check.
5. (2:40–3:00) Cancel one device chooser and retry. Record actual device model, FW, tester, date and any differences. Physical cancellation, wireless loss and all FW variants remain outside replay proof.

TODO(owner): supply the tested or planned FW and perform the checklist. Do not populate README FW fields from mock fixtures. The current guard CLI only lists the old 29 examples, so its owner must add TERMINAL if CLI support is desired. Existing README connection instructions still name the removed button; README edits were prohibited in this task. The original terminal's mobile tables already overflow; this migration only fits the connection section.

## File / line change table

| File / line (head unless marked base) | Before → after | Why connection-only |
|---|---|---|
| `index.html:10-13` | no shell → dock shell and local toolkit CSS | Retain original header and terminal layout. |
| `index.html:104` | no environment notice → shell notice | Browser support / connection status only. |
| base `index.html:120-123` | own connect button → removed | Only toolkit switch can connect/disconnect. |
| `index.html:217` | SDK only → add toolkit v0.5.0 immediately after SDK | Same pinned library family as reference examples. |
| `index.js:98-106` | standalone slot → toolkit slot and explicit prior defaults | Same `device` alias below. |
| `index.js:121-132` | write old button label → only write status | Remove reference to removed connection button. |
| `index.js:210-220` | table after page begin / catch → notification lifecycle and connection-error listener | No raw packet processing or log changes; normal raw command errors do not stop playback. |
| `index.js:223,228` | own disconnect state → synchronize toolkit switch | Preserve distinction between intended disconnect and wireless loss alert. |
| base `index.js:308-347` → head `index.js:323-343` | page begin/reset → toolkit switch configuration/lifecycle | Mode selection through public toolkit/session path; no parallel connection control. |
| `toolkit.css` / `guide.json` | absent → connection-only fitting and bilingual help | No third-party assets, no layout redesign. |
| two `scripts/replay/drivers/TERMINAL*.json` | absent → baseline/head setup twins | Identical scenarios/probes after connection; actual raw data and CSV content checked. |

The first combined self-check was invalidated by source/driver edits during its later run; it is not presented as a PASS. A separate corrected CORE baseline self-check completed with PASS at `.replay-out/self-check-1797069882100/summary.json`. INSOLE is rerun on the stable migrated page.

INSOLE stable self-check: `.replay-out/self-check-1797070097609/summary.json`, PASS (exact probes and unmasked writes). CORE baseline self-check also PASS as above.

Before images reviewed: `.replay-out/self-check-1797069757673/TERMINAL/a/TERMINAL-{0,1000,mobile}.png`; INSOLE baseline snapshots are under the same run's `TERMINAL-INSOLE/a/`. After images reviewed: `.shots/TERMINAL-after-{desktop.png,mobile.png,full.jpg}`, CORE comparison `current/TERMINAL-0.png`, and INSOLE stable self-check `a/TERMINAL-INSOLE-{1000,mobile}.png`. Headless explicit no-Bluetooth test disables the switch and displays browser instructions. The 390 px mobile viewport expands to 698 CSS px because the original terminal table layout overflows; the same overflow is visible before migration. Only the existing bridge-root favicon 404 occurs on the no-device render; replay reports no errors.

| Guard | Result | Scope |
|---|---|---|
| CLI | BLOCKED | `Unknown example: TERMINAL`; shared inventory not modified |
| scripts (direct functions) | FAIL, 2 | toolkit CDN, connection-only adapter |
| dom (direct functions) | FAIL, 4 | removed connection button (id/tag/selector) plus conservative dynamic-selector warning |
| assets (direct functions) | FAIL, 1 | requested toolkit v0.5.0 URL only |

Direct guard invocation uses `gitSnapshot(origin/develop)`, `diskSnapshot(cwd)` and the existing exported guards with empty approvals. Dynamic selector review: all textarea IDs and both send input IDs remain unchanged; only `#connectButton` was removed. Full output: `.replay-out/terminal-guard.json`.

Proposed waiver entries, not installed:

```json
[
  {
    "example": "TERMINAL",
    "file": "TERMINAL/index.html",
    "reason": "Replace only own connection button with pinned v0.5.0 toolkit and dock shell. All raw-terminal controls/IDs retained; dynamic selectors manually reviewed against exact replay.",
    "hash-of-diff": "6e27c24f07578e4c07d53911ac0c83178bdd78b12fc5cb4a10522e0287cf8be0"
  },
  {
    "example": "TERMINAL",
    "file": "TERMINAL/index.js",
    "reason": "Use toolkit slot/device alias and public mode configuration; replace begin/reset with toolkit lifecycle; raw read/write, parsing, buffers, pause, lost-data and CSV code retained.",
    "hash-of-diff": "4304f748831f38358f735482e689f5844c2372c1efab8d0541732ccc5f1cdd9d"
  }
]
```

## Final replay verdict / write differences

`REPLAY_BRIDGE=http://127.0.0.1:4300 node scripts/replay/compare.mjs --base origin/develop TERMINAL TERMINAL-INSOLE`: both PASS, all probes equal. Evidence: `.replay-out/compare-1797070027841/summary.json`. A separate raw JSON comparison also finds the complete writes arrays identical, including DATE_TIME bytes and recorded clock values. No additional toolkit writes, so no reference-page write waiver is needed.

CORE writes: info `[1,0,100,0,0,0,0,3,3]`, time `[24,1,1,9,0,0,79]`, user info `[2,1,2]`, user time `[24,1,1,9,0,0,0]`. INSOLE writes: info `[13,3]`, time `[24,1,1,9,0,0,0]`, the same user info/time commands. `13,3` selects streaming mode 3; `[2,1,2]` is the existing LED command, from SDK profiles/commands.

Final static checks: `node scripts/check-syntax.mjs` PASS (351 scripts), `node scripts/check-links.mjs` PASS, and owned-file `git diff --check` PASS. Final direct guard hashes/counts are in `.replay-out/owned-final-guards.json`; the waiver text above matches those final file hashes. No commit, push, branch creation, PR, shared-file edit or README change was performed by this session.

## Task M — post-merge verification

This section supersedes earlier pending guard / verification notes; firmware and physical-device validation remain unverified.

- Replay `TERMINAL` against `origin/develop`: **equal**. Evidence: `.replay-out/compare-1797073088204/summary.json`.
- Replay `TERMINAL-INSOLE` against `origin/develop`: **equal**. Evidence: `.replay-out/compare-1797073089719/summary.json`.
- Guard: not selectable: absent from the guard CLI inventory; no waiver added. Full post-merge diagnostics: `.preview/guard-final.log`. Japanese reasons are in `scripts/guard/allow.json`.
- Static syntax, links and site-kit checks pass. Final logs: `.preview/check-*-final.log`.
- Added empty favicon in `index.html` to avoid the unrelated origin-root 404. Mobile scroll width remains 698px for a 390px viewport in both base and current; the existing tables were not redesigned.
- Visually reviewed 1440×900 and 390×844: `.shots/mig-TERMINAL-after.png`, `.shots/mig-TERMINAL-mobile.png`; live public before image: `.shots/mig-TERMINAL-before.png`. Reduced full-page captures are also saved.
- Exactly one feedback entry point at both viewports. No new horizontal document overflow. UI measurements and complete logs: `.preview/view-TERMINAL.json`.
- Final local renders have zero console errors. Public before captures may retain the existing favicon 404; their logs are separate.
- With Bluetooth absent, the page explains the supported browsers and disables/hides connection controls. Keyboard Enter/Escape and restored focus pass for feedback and guide. Evidence: `.preview/ui-TERMINAL.json`. No feedback was submitted.
- No production page was restored. The existing three-minute physical-device checklist remains the owner handoff; supply the actual or planned FW, device, tester and date before recording any hardware result.

## 2026-12-12 — connection regression checks

初回の既定をCOREにし、種別ラベルを追加。chooser取消は未接続へ戻し、選択後のGATT NotFoundErrorは失敗として扱います。hex・CSV・送受信本体は保持しています。

以下はWeb Bluetoothの模擬入力です。実機・FWの動作確認ではありません。以前の「すべてPASS」という記述より、この表と残件を優先してください。

| State | 1: 種別 | 2: 自動chooserなし | 3: 同名/重複 | 4: 受信 | 5: 再接続 | 6: 取消 | 7: 非対応 |
|---|---|---|---|---|---|---|---|
| base | FAIL | PASS | N/A | NOT RUN | PASS | FAIL | FAIL |
| before | FAIL | PASS | N/A | NOT RUN | PASS | FAIL | PASS |
| current | PASS | PASS | N/A | PASS | PASS | PASS | PASS |
| adopt | FAIL | PASS | N/A | NOT RUN | PASS | FAIL | PASS |

Stateはbase=origin/develop、before=この作業開始時HEAD、current=このworktree、adopt=読み取り専用ex-adoptです。NOT RUNは比較状態で全ケースを再実行していない、またはハンドラーを観測できない項目です。N/Aは該当するスロット・操作・表示がない項目です。PASSの範囲・入力モード・各失敗の根拠は全ケース表（ローカルのみ: `.preview/dt-connect-matrix.md`）を参照してください。

- 接続/再接続/取消: JSON（ローカルのみ: `.preview/dt-connect/current/TERMINAL-lifecycle-core-CR-3.json`）。同一1.2秒入力でハンドラー回数を比較。
- load/reload・checked switchを伴うpersisted pageshowの模擬・重複・Bluetoothなし: JSON（ローカルのみ: `.preview/dt-connect/current-edge/TERMINAL-edge-core-CR-3.json`）。ネイティブbfcacheや実タブ間共有の検証ではありません。
- 形式/モード: JSON（ローカルのみ: `.preview/dt-connect/current-formats/TERMINAL-formats-core-CR-3.json`）。INSOLEのファイル名末尾CR-3はCLI既定値で、INSOLEの入力はkind=insole/INS-SIM-1です。
- 結果・前後証拠・標準チェック・画面確認: dt-connect-findings.md（ローカルのみ: `.preview/dt-connect-findings.md`）。
- SDKの重複ガードは名前ではなくobject/idを比較。同名の別端末は接続できます。2スロットのページでは、日本語の明確な重複理由が不足しています。SDK修正候補（ローカルのみ: `.preview/dt-connect-sdk.patch`）は未適用・未ビルドです。

TODO(owner): 指定されたCORE 3.0/CR-3とCORE 2.0/CR-2、使用予定のINSOLE/FWで実機確認し、確認者・日付・実際のFWを知らせてください。タブ共有・実bfcache・誤った種別の選択も確認対象です。対応FWと動作確認済みFWは記入していません。
