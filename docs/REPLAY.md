# Replay harness / デバイスなしの回帰確認

同じ模擬入力を変更前・変更後のページに流し、ページが返した値とデバイスへの書込みを比較します。ページと SDK はそのまま使い、テスト専用の Bluetooth をページ起動前に注入します。実機での動作確認の代わりにはなりません。

Replay feeds identical synthetic input through the unmodified SDK into an unmodified page. It compares observable page behavior and Bluetooth writes. It is a regression gate, **not hardware validation**.

## 実行 / Run

Node ≥ 22（組込み WebSocket が必要です）。npm install / build は不要です。ブラウザの外部 CDN への接続は必要です。

```sh
# This program's render bridge (run from this worktree):
export REPLAY_BRIDGE=http://127.0.0.1:4300
node scripts/replay/run.mjs LIGHT
node scripts/replay/run.mjs --all
node scripts/replay/self-check.mjs --all
node scripts/replay/compare.mjs --base HEAD --all
node scripts/replay/compare.mjs --base <before-change-ref> GAME-PINGPONG

# Outside this sandbox, omit REPLAY_BRIDGE to start local Chrome and a loopback server:
env -u REPLAY_BRIDGE CHROME_PATH=/path/to/chrome node scripts/replay/run.mjs LIGHT

# Unit tests (no Chrome, no npm dependencies):
node --test scripts/replay/tests/*.test.mjs

# Optional integration tests against the read-only SDK checkout; Node supporting TS stripping:
REPLAY_SDK=/path/to/ORPHE-CORE-INSOLE.js node --test scripts/replay/tests/*.test.mjs
# On Node 22.6–22.17 add --experimental-strip-types before --test.
```

`--all` は**登録済みdriver全部**です。58 examples 全部の検証済みという意味ではありません。初期対象は9つです。`run` は `.replay-out/run-*/<EXAMPLE>/result.json` と PNG、`self-check` / `compare` はさらに `summary.json`、PRに貼れる `summary.md`、左右に画像を並べた `index.html` を保存します。bridge原本は `.shots/replay/` です。これらの生成物と `.replay-base/` はコミットしません。

`--all` means all **registered drivers**, not verified coverage of all 58 examples. Artifacts remain local. A successful result requires the run to complete, every driving assertion to pass, and no unexpected console errors or unsupported commands.

## 信頼できる範囲 / What the gate proves

- `self-check` は同じページを新しいブラウザプロファイルで2回実行します。probe は許容差を使わず完全一致で比較します。書込みも順序と生のバイト列を比較します（self-check は時刻同期もマスクしません）。自己比較に失敗したdriverを更新の合否判定に使わないでください。
- `compare --base` は指定したコミットの対象exampleと共有 `assets/` を `git archive` で `.replay-base/<full-commit>/` に展開します。今のharness・driver・シナリオを両方に使います。作業ツリーやブランチは切り替えません。
- 比較対象は指定時刻のprobe、書込み、新規console errorです。比較は最初の差のパスと値を表示し、差・未定義probe・assert失敗・実行失敗で終了コード1になります。
- スクリーンショットは目視比較用です。画像の全画素一致を自動合否にしていません。canvasしか観測できない場合は領域hashをprobeに指定できます。
- ファイルに含まれる全コード、全プレイ経路、他のブラウザ、他のCDN配信、CSS変更の無害性を証明するものではありません。driverの観測範囲外の変更は通ることがあります。
- Bluetooth電波、接続権限の実UI、OSスタック、FW推定アルゴリズム、実センサーの雑音、個体別校正、人の動き・遊びやすさ・安全性、音の聴感は確認できません。

A passing comparison establishes equality **only for the supplied input and probes in the tested environment**. It is not a mathematical proof of all behavior. Use the same Chrome/OS/fonts/CDN versions, retain the artifacts, and still run the owner’s physical-device checks.

## Driverを追加する / Driver format

`scripts/replay/drivers/<EXAMPLE>.json` を作ります。example自体を変更しません。

```json
{
  "url": "YOUR-EXAMPLE/index.html?lang=ja",
  "clock": "virtual",
  "seed": 42,
  "devices": [{ "id": 0, "kind": "core", "model": "CR-3", "side": "left" }],
  "scenario": "paired-tilt.json",
  "setup": [
    { "waitFor": "document.readyState === 'complete' && document.querySelector('#switch_ble0')", "timeout": 60000 },
    { "advance": 100 },
    { "click": "#switch_ble0" },
    { "advance": 1000 }
  ],
  "probes": [{ "name": "score", "expr": "window.score", "at": [1000, 8000], "tolerance": 0 }],
  "assertions": [{ "expr": "window.score > 0", "message": "Sensor input must score" }],
  "screenshots": [0, 8000]
}
```

この例のシナリオ・device台数・式は対象ページに合わせてください。probeとassertionは必須です。「ロードできた」「接続済み」だけで合格させず、センサー入力によるページの変化を確認します。`scenario` は `scenarios/` 内のJSON名またはオブジェクトです。シナリオ側に `devices` がある場合はdriver側より優先されます。

| Field / step | Meaning |
|---|---|
| `clock` | `real` default; `virtual` recommended for gates. CLI `--clock real\|virtual` overrides it. |
| `seed` | Seed for page `Math.random`; a scenario `seed` overrides it. No crypto randomness is replaced. |
| `viewport` | `{ "w":1440, "h":900 }` default. A final 390×844 mobile shot is also taken. |
| `waitFor` | Real-time readiness barrier for DOM, assets and async network loading; does not advance virtual time. |
| `advance` / `wait` | Milliseconds. In virtual mode advance the page clock; in real mode wait. |
| `until` | Condition expression; pump virtual time in 20 ms increments and yield to native I/O, with a real timeout. Use only where a fixed advance plus readiness barrier is insufficient. |
| `click` / `clickAt` | Native browser pointer click using selector or `[x,y]`. Scroll the target into view first where needed. |
| `key` | `Enter`, `Space`, arrows, letters; `type: down\|up\|tap`. |
| `eval` | Trusted JavaScript expression, promises awaited. Use for UI operations or observability, not injecting sensor callbacks or scores. |
| `actions` | Additional steps with `at` in scenario milliseconds. Actions run before probes at the same time. |
| `probes` | Named JS expression returning JSON. `at` array in scenario ms; omitted means end. Avoid time-varying strings and undefined/NaN values. |
| `tolerance` | Compare only: numeric absolute tolerance, or `{ "absolute":0.001, "relative":0.01 }`, applied recursively to numbers. Self-check is always exact. |
| `assertions` | End-of-run expressions returning true; must establish that the input drove the example. |
| `screenshots` | Scenario times, in ms. A screenshot does not advance the virtual clock. |
| `mediaClock` | Opt-in virtual `HTMLMediaElement.currentTime`, used by DDR. Decode/play still use Chrome; sound quality is not tested. |
| `initSource` | Optional trusted instrumentation, injected after the mock, before page scripts. Keep small and disclose any changed behavior. |
| `knownErrors` | Explicit reviewed string allowlist, empty in all pilots. Full errors are still saved and newly added occurrences fail comparison. Never use this to hide broken gameplay. |

時刻は20 ms単位にしてください。シナリオ時間0はsetup完了後です。ページの仮想時計は読込前の0から始まり、setup中も進みます。`eval` から `__replay.play()` のpromiseを返すと、仮想時計を進める前に待ってしまいます。runnerと同じく `__replay.play(); true` としてください。

Probes can access classic-script global `let` bindings by name, DOM text, or existing debug APIs. Do not replace game scoring or dispatch SDK sensor callbacks. Example canvas probe:

```json
{ "name": "canvas", "expr": "__replay.hashCanvas('#game', [0, 0, 200, 120])", "at": [2000] }
```

Canvas hashing reads pixels through a temporary 2D canvas. Cross-origin taint throws and fails the run. WebGL buffers may be cleared after rendering: test that a hash changes with input before relying on it. Rendering hashes are machine-specific; prefer semantic probes.

## シナリオ / Scenarios

単位: `duration` / `at` / frame `t` は **ms**、motionの `params.duration` / `period` / `flight` は **seconds**、`distance` / `height` / `stride` は **m**、姿勢角は **rad**、加速度は **G**、角速度は **degrees/s**、圧力は **ADC counts** です。

```json
{
  "seed": 42,
  "duration": 6000,
  "timeline": [
    { "at": 0, "device": 0, "motion": "walk", "params": { "cadence": 120, "steps": 6 } },
    { "at": 0, "device": 1, "motion": "walk", "params": { "cadence": 120, "steps": 6, "phase": 0.5 } }
  ]
}
```

`cadence` は両足合計の steps/min。`steps` はそのdeviceの接地回数。120なら各足の周期は1秒で、左右の `phase: 0.5` が半周期ずれます。同じdeviceの次のtimeline行が前のmotionを置き換えます。durationは20 ms単位に切り上げます。

| Motion | Main parameters |
|---|---|
| `stand` | 静止。重力込み1 G、角速度0、単位姿勢。 |
| `walk`, `run`, `stamp` | `cadence`, `steps`, `phase`, `height`, `stride`, `angle` (pitch), `pronation` (roll rad); paired contact events. |
| `jump` | crouch → take-off → ballistic flight → landing → recovery; `flight` seconds. |
| `tilt` | `axis: roll\|pitch\|yaw`, `amplitude` rad, `period` seconds, `phase` cycles. |
| `kick`, `punch`, `tap` | `duration`, `distance`, translation `axis: x\|y\|z`, pitch `angle`. Smooth outward/return pulse. |
| `shake` | `hz`, `distance`, `axis`, pitch `angle`, `phase`. |

位置と姿勢の同じ連続軌道から、加速度 `R(q)^-1 (position''/g + up)` とbody角速度 `2 q^-1 q'` を求めます。これは制御されたテスト入力で、生体力学モデルや実際のFWの推定精度を主張するものではありません。パケット化でセンサーの設定レンジに量子化・飽和します。圧力の歩行ピーク形状はSDK simulatorの `WALK_PRESSURE_PEAKS` とwrapped Gaussianから移植し、IMUは独立の位置・姿勢軌道から導出します。圧力を荷重Nや医学的基準として扱いません。

Step Analysisは模擬FW出力です。歩行timelineは接地イベントを生成します。ゲームの決まった入力には `steps: [{"at":4000,"device":1,"direction":4,"pronation":15}]` を指定できます。`direction` はSDK/DDRが使う0..4、stepの `pronation` はdegreesです。walkの姿勢 `pronation` (rad) と区別し、生成する解析値には `pronationDegrees` を使います。独自のFW歩容推定は実装していません。

### Mock control API

```js
__replay.load(scenario);     // before connecting; clears fixture devices, logs and write history
__replay.play();             // returns done; virtual mode needs explicit advance/to
__replay.pause();
__replay.seek(2000);         // paused source cursor only; does NOT rewind the page or timer state
await __replay.advance(20);  // page clock; real mode waits
await __replay.to(4000);     // scenario cursor; play must already be active
await __replay.done;
__replay.state;              // connected devices, notification counts, step count
__replay.writes;             // device fixture ID, scenario at, page clock, characteristic, bytes
__replay.log;
__replay.disconnect(0);
__replay.injectFailure({ operation: 'requestDevice', name: 'NotFoundError' });
__replay.injectFailure({ operation: 'connect', device: 0, name: 'NetworkError' });
```

`seek` is useful for inspecting a source segment. For reproducible rewinds, start a **new page**, repeat setup and replay from zero. `load` should run before connecting; it replaces fixture device identities.

Inject `page-mock.js` as a classic script **before** any page script. Default injection is real clock with two CORE fixtures. To select virtual mode or firmware fixtures, put `window.__REPLAY_CONFIG__ = {clock:'virtual', seed:42, scenario:...}` before the mock (runner does this). Injection is never part of public pages.

Devices support `kind: core|insole`, `model: CR-2|CR-3`, `side`, `accIndex`, `gyroIndex`, `revision`, `firmwarePreset`, optional `firmwareBytes` and `stepFormat: merged`. CORE and legacy INSOLE emit sub-4 motion; modern INSOLE emits header 59 only at declared steps. Chooser filters are OR across filters, AND within each filter. `choices: [1,0,0]` sets explicit order; otherwise the first matching unconnected fixture is selected. Shared service UUIDs match both kinds exactly as advertised; use names/explicit choices in mixed tests.

`events: [{at:2000,disconnect:0}, {at:2500,failure:{operation:'connect',device:0,name:'NetworkError'}}]` injects timed faults. Operations: `requestDevice`, `connect`, `service`, `read`, `write`, `notify`. Each queued failure is consumed once. Reconnection uses the same mock device through the SDK's normal flow; it is not forced by the harness.

## パケットの根拠と制限 / Protocol sources and limits

Reference: SDK v0.5.0, read-only checkout specified by the program. No production SDK logic is modified.

| Behavior | Source |
|---|---|
| Service/characteristic IDs | `src/protocol/uuids.ts` |
| CORE CR-3 104-byte header 50, 4×200 Hz samples, 50 packets/s; CR-2 header 40, Q14, int8 | `src/profiles/core.ts`; CR-3 golden packet in `tests/profiles/core-profile.test.ts`; CR-2 ~50 Hz documented in this repo `scripts/devtest/overlay.js` |
| INSOLE headers 50/55/56, 200/200/100 Hz, 50 packets/s | `src/profiles/insole.ts`, `src/modes/insole.ts`, `src/simulator/insole-packet.ts` |
| Acceleration/gyro ranges and sensitivity | `src/protocol/imu-range.ts` |
| Settings, LED, reset, streaming opcodes | `src/protocol/commands.ts`, profiles |
| Read info / time synchronization handshake | `tests/helpers/{core-device,insole-device}.ts`, `src/protocol/datetime.ts`, `src/device/time-sync.ts` |
| Firmware wire bytes, optional test fixtures | `tests/helpers/fw-payload.ts`, `tests/device/device-modes.test.ts`, `tests/simulator/insole-simulator.test.ts` |
| INSOLE pressure calibration response | `src/protocol/pressure-calibration.ts`; mock returns SDK's unprogrammed placeholder, never invented individual calibration |
| CORE sub 0/1/2/4 and INSOLE legacy 51 / merged 59 Step Analysis | `src/profiles/core.ts`, `src/gait/packet.ts`, `src/gait/analyzer.ts` |
| Pressure shapes and INSL1.0 / INSL1.1 peaks | `src/simulator/synthetic.ts` |

FWは既定で「不明」です（SDK simulatorと同じ方針）。`core-test` / `insole-test` はSDKテストにあるFW名・日付の**テスト用payload**です。実機の対応FWや動作確認済みFWとして記録してはいけません。VISUALIZEのINSOLE fixtureは後者で、6ch校正応答とINSL1.1配置判定の経路も通します。

未対応の範囲: FIFOリングバッファ・drain・欠損再送、広告statusイベントの内容、実際のLEDの光、個体別圧力校正、姿勢reset後のFW推定器の状態、無線・OS・chooserの実UI。未知のwriteは記録した上で `NotSupportedError` にし、合格させません。reset/LEDは受理・記録し、設定のrange/mount/brightnessとINSOLE配信モードをreadへ反映します。フレーム番号・serialは生成しますが、意図的なパケット欠落・serial wrapテストはdriverでまだ網羅していません。

The virtual clock controls `performance.now`, `Date.now`/no-argument Date, timers, RAF and seeded Math.random. It does **not** virtualize workers, CSS animations, Web Animations, network scheduling, GPU work, Web Audio callbacks or crypto. Native I/O readiness must be awaited before time-sensitive setup. DDR additionally virtualizes the media playback clock; all pilots retain native audio decoding.

## 非公開の記録 / Private recordings

```sh
node scripts/replay/run.mjs VISUALIZE --recording /absolute/private/sensor-left.csv --format sdk
node scripts/replay/run.mjs VISUALIZE --recording /absolute/private/trial_samples.csv --format lab
node scripts/replay/run.mjs GAME-PK --recording /absolute/private/run.json
# SDK pair + supplied trial.sync offsets:
node scripts/replay/run.mjs VISUALIZE --recording /absolute/private/dataset-trial-directory
```

Use a driver with matching device count/kind and observables. Recording devices override driver devices. These commands illustrate loading; a one-device recording will not satisfy a two-device pilot's assertions. Create a separate driver instead of weakening the pilot.

`readRecording(path, options)` / `adaptRecording(data, options)` は `recordings.mjs` からimportできます。入力ファイルは実行時に読むだけです。元ファイルや被験者情報はコミットしません。アダプターはセンサー列だけを残し、名前・機器名・メモ・パスを落とします。生成JSON/画像にはセンサー由来の値が残り得るので、外部共有前に確認してください。

| Recording | Adapter / limitations |
|---|---|
| SDK `sample-data/sensor-{left,right}.csv` | `timestamp` seconds → ms, G, dps, quaternion. `press1..6` is **N**, not ADC: omitted by default. A caller may provide a verified `pressureToADC` conversion; no guessed calibration. Source: SDK `sample-data/README.dataset.md`. |
| `lab-recorder/*_samples.csv` | elapsed/device ms, G/dps and raw ADC. No quaternion in FIFO export; identity is explicitly reported as filler. `_trial.json` contains metadata, not sensor samples, and is rejected. Source: `lab-recorder/recorder-core.js`. |
| SUPER START / JUMP / RELAY JSON | `sampleColumns` + `samples`, as in `GAME-SUPER-START/recorder.js`; no quaternion, so orientation consumers are out of scope. |
| SUPER BOXING raw JSON | `samples.columns` with `L` / `R` rows; uses `t,ax..az,gx..gz,qw..qz`, discards personal metadata/video. Source: repository's shipped `super-virtual-boxing-*.min.js` recorder schema. |
| SUPER HURDLE JSON / CSV | `streams` or `t_ms,stream,v1...`; merge sensor fields by device timestamp/serial/frame. Source: `GAME-SUPER-HURDLE/telemetry.js`. Firmware gait output is not reconstructed. |
| SUPER PINGPONG **raw** CSV | `time_s,player,quat_w..quat_z`; other physical fields absent. The match-summary CSV with paddle angles lacks quaternion calibration and is rejected. Source: `GAME-SUPER-PINGPONG/main.js`, `report.js`. |
| UDON raw CSV | `t_ms,foot,ax_g..az_g,gx_dps..gz_dps`; state/event text is discarded. Source: `UDON/raw-recorder.js`, `scripts/udon/replay.js`. |
| devtest reports | Counts and diagnostics only, not a sample recording: deliberately rejected. Source: `scripts/devtest/overlay.js`. |

Adapters preserve the supplied sample order within each device, normalize the common time origin, then hold/resample to the selected packet rate. They do not reproduce original delivery gaps. Passing a dataset directory reads `sensor-left.csv`, `sensor-right.csv` and `trial.json.sync`, applies the documented right offset, and normalizes one common origin. A single CSV cannot infer that alignment. The bridge accepts at most 4 MB per job; trim long private recordings before using it. Collections containing multiple runs/sessions must be reduced to one session first. Missing fields and conversion limitations are listed in the result; a driver must not claim coverage of those missing fields.

## Pilot status / 検証結果

The initial drivers all request **virtual** clock. The final full self-check passed all 9 drivers with exact probes and writes, including Step Analysis motion/merged-packet support. All 9 also passed comparison against HEAD (76ba953793dbe8ba704b8e037a21654984b57887). `real` mode is available for exploratory runs; it is not presumed deterministic.

| Driver | Observable / driving assertion | Automation notes |
|---|---|---|
| LIGHT | Exact LED opcode/pattern bytes through the page radio control | CSS-hidden radio is selected via its visible label. |
| VISUALIZE | CORE/INSOLE chart sample counts, acceleration arrays, pressure arrays | Mixed devices via URL slots; INSOLE test FW + calibration handshake. |
| GAME-PINGPONG | Two paddle coordinates, sensor pitch, game stage, scores | First sensor data starts the countdown; native p5 RAF is clocked. |
| GAME-HURDLE | Distance/hits/pitch HUD and last sensor-triggered jump | Wait for full document and module; scroll START instantly before click. |
| GAME-DDR | Score/combo and Step Analysis gaits | Real media loading barrier, then virtual `currentTime`; scoring from sensor directions. |
| PRONATION | Rolling averages, pronation arrays and classification | Step Analysis degrees separate from pose radians. |
| GESTURE-DEMO | Detection count and gesture history | Sensor acceleration peaks, no direct detector calls. |
| MOVEYOURFEET | Integrated movement and final score/grade | p5 button listens to mouse-down; native click, not `element.click()`. |
| GAME-PK | Shots taken/score/phase | Wait for sensor recording after countdown; one physical kick pulse. |

## Compare report / 差の読み方

1. `base-run` / `current-run`: first resolve resource errors, missing selectors or driving assertions; this is not a meaningful behavior comparison yet.
2. `probe`: inspect `path`, `base`, `current` and the screenshot at that scenario time. Intentional UX/logic changes still produce a failure; review and update the driver only when the new behavior is intended.
3. `writes`: inspect the ordered command bytes and scenario timestamps. Page-clock timing remains in raw JSON but is omitted from write comparison. Base/current comparison masks only the seven current-time bytes on the DATE_TIME characteristic; self-check still compares those raw bytes exactly. Device, order, scenario time, characteristic and length remain compared.
4. `new-console-errors`: compare error occurrence counts, not just unique messages. Full logs are retained.
5. Side-by-side images: inspect desktop/mobile overflow, unreadable text, clipped controls and missing game state. A matching probe does not imply accessible UI.

A new driver's checklist: meaningful input → observable change → no errors → exact self-check twice → compare base/current → visual review → state physical-test limits.

### この実装で見つかった範囲外の事項 / Out-of-scope observations

- PRONATIONの390×844画像で、canvas内の分類名と左右の値が重なります。
- GAME-DDR / GAME-PINGPONG / MOVEYOURFEET / GAME-PKはモバイル画像で文字・操作部が小さくなります。スクリーンショットは再生後のviewport切替であり、スマートフォン上の操作試験ではありません。
- GESTURE-DEMOの接続設定欄が装飾されていない状態です。mobileでは接続・Hz・検出数が詰まっています。
- MOVEYOURFEETは最初のタイマー表示で、p5が未定義の `text()` 引数についてconsoleの案内を出します。例外ではありませんが、ページ側の改善候補です。
- `scripts/check-links.mjs` はgit-ignoredの `.replay-base/` / `.replay-out/` を探索します。部分的なbase展開にはホームの `index.html` がないため、VISUALIZEのホームリンクを誤検出します。このcheckerの担当に生成物除外を依頼してください。この実装ではcheckerを変更しません。

### TODO(owner)

- 実機で確認するCORE/INSOLE、FW、代表動作を選び、別の実機試験計画で確認してください。ここでは対応FW・動作確認済みFWを記入していません。
- 非公開データの圧力N→ADC再生が必要なら、その記録で使った校正式を提示してください。無い場合は圧力の回帰判定対象から外します。
- 残りのexamplesは個別driverと同じ自己比較が必要です。FIFO主体のページには未実装のFIFO mockが必要です。9つのpilot合格を全58件の合格として扱わないでください。

### 検証ログ / Verification evidence (2026-12-12)

| Pilot | Trusted clock | Final observed input effect | Exact self-check | HEAD compare |
|---|---|---|---|---|
| LIGHT | virtual | LED write `[2,1,2]` | PASS | PASS |
| VISUALIZE | virtual | CORE 1200 / INSOLE 600 chart samples, nonzero pressure | PASS | PASS |
| GAME-PINGPONG | virtual | both paddle positions follow pitch; score 2:0 | PASS | PASS |
| GAME-HURDLE | virtual | sensor jump, distance 41.5 m remaining, 3 hits | PASS | PASS |
| GAME-DDR | virtual + mediaClock | score 100 through Step Analysis | PASS | PASS |
| PRONATION | virtual | rolling averages +15 / −15, PRONATION / SUPINATION | PASS | PASS |
| GESTURE-DEMO | virtual | 3 detections | PASS | PASS |
| MOVEYOURFEET | virtual | finished score 94.10693359375, grade A | PASS | PASS |
| GAME-PK | virtual | 1 sensor-triggered shot, saved by goalkeeper | PASS | PASS |

- Self-check artifacts: `.replay-out/self-check-1797065715804/` (all nine, no console errors).
- HEAD comparison artifacts: `.replay-out/compare-1797065723274/` (all nine, no differences/new console errors).
- Negative control: `self-check.mjs LIGHT --clock real` exited 1 because DATE_TIME write bytes differed. Real mode has not been certified for any pilot.
- Negative comparison check: changing the recorded DDR score from 100 to 101 produced `probe:score:10500.score` as the first difference.
- 21 Node tests passed with `REPLAY_SDK` pointing to the supplied v0.5.0 checkout. This includes actual SDK connects, mode changes, calibration response, CORE/INSOLE decoder round-trips, physics, clock, errors, adapters and comparison logic.
- `node scripts/check-syntax.mjs` passed. Replay's `.mjs` files were also checked directly with `node --check`.
- The unchanged link checker passed when `.replay-out`, `.replay-base` and `.shots` were excluded **in memory** from its traversal. Unmodified invocation still reports the partial baseline's missing home link; it does not exclude generated artifacts.
- All nine pilot desktop (1440×900) and mobile (390×844) shots were opened and reviewed. The comparison report itself was rendered through the bridge at both sizes, including a reduced full-page screenshot.
- Local Chrome launch path is implemented but **not exercised in this sandbox**. No physical device, Bluefy, Safari or Firefox run was performed. Browser-native Bluetooth absence is replaced only inside these mock runs; unsupported-browser explanations remain outside this harness's scope.

Exact bridge commands used:

```sh
REPLAY_BRIDGE=http://127.0.0.1:4300 node scripts/replay/self-check.mjs --all
REPLAY_BRIDGE=http://127.0.0.1:4300 node scripts/replay/compare.mjs --base HEAD --all
REPLAY_BRIDGE=http://127.0.0.1:4300 node scripts/replay/self-check.mjs LIGHT --clock real
REPLAY_SDK=../ORPHE-CORE-INSOLE.js node --test scripts/replay/tests/*.test.mjs
```

## Extended baseline controls

- `node scripts/replay/run.mjs GAME-HURDLE-VS --motionless` preserves fixture settings and scenario duration, replaces all motion with `stand`, removes recorded frames and declared gait steps. Driving assertions failing is expected for this negative control; compare the saved semantic probes with the moving baseline. It is not a passing gameplay run.
- Drivers can declare `status: "partial" | "blocked"` and `reason`. Their screenshots/probes remain available; `diagnosticOk` describes execution, but `ok` is false and compare/self-check return an `incomplete-driver` failure. Consequently `--all` is not green while registered incomplete drivers exist. This is an intentional coverage warning, not permission to omit failures or claim camera/heart-rate validation.
- Dotted example names (including `p5.ORPHE.FSR_visualise_0327_submit`) are accepted; `..`, path separators, absolute and hidden paths are rejected.
- For a canvas-only menu, `{ "canvasClick": { "selector": "canvas", "x": 0.5, "y": 0.85 } }` dispatches a DOM mousemove/down/up/click sequence at fractional canvas coordinates. It scales to the current canvas rectangle and scrolls into view. This gesture is synthetic (not a trusted native click), so use ordinary `click` for DOM buttons and media permission. It calls no page function and never uses geometry as a behavioral probe.

### Blocking alerts in diagnostic runs

The remote bridge has no documented native-dialog step. Use the existing `initSource` hook when a page's `alert()` blocks completion (BOXING result, or POSE's denied-camera startup). This is opt-in per driver, changes modal blocking only, and must be disclosed in its notes:

```json
{
  "initSource": "window.__replayAlerts=[]; window.alert=message=>window.__replayAlerts.push(String(message));",
  "probes": [{ "name": "alerts", "expr": "window.__replayAlerts.slice()" }]
}
```

Preserve all console errors. Do not suppress camera/network failures or claim an alert-free screenshot tests the native modal appearance. POSE remains partial without actual camera/inference coverage. No page game functions, sensor callbacks, confirm/prompt answers or camera frames are replaced by this hook.

## Presentation-loading and DATE_TIME regression guard

`src/protocol/datetime.ts` in the reference SDK defines DATE_TIME as a separate characteristic UUID `f53eeeb1-b2e8-492a-9673-10e0f1c29026`, with **7 bytes**: `[year - 2000, month, day, hour, minute, second, 10ms subsecond]`. `src/device/time-sync.ts` writes PC current time plus half the estimated RTT. The leading `24` in `[24,1,1,9,0,0,79]` is the year 2024, **not command opcode 24**. `src/protocol/commands.ts` separately lists DEVICE_INFORMATION opcodes 1, 2, 3, 4 and 13; none of them is masked.

`compare.mjs` replaces the **seven payload fields only** on recorded `characteristic: "time"` (or that exact UUID) with a current-time marker. Device, scenario timestamp, write order/count, characteristic and payload length still matter. Malformed lengths and all other command bytes remain strict. Full raw packets remain in `result.json`. `self-check.mjs` remains stricter: exact raw DATE_TIME bytes as well as exact probes. This mask is not evidence of wall-clock synchronization accuracy.

Playback already starts explicitly at the runner's `__replay.play()` step **after driver setup**, never on page load. The runner now also awaits `__replay.settle()` before setup: full document load and 100 ms of native fetch/body quiet. This uses native waits and keeps virtual time at zero, so additional deferred presentation scripts/fetches do not consume game time. `__replay.state.startedAt` records the actual page-clock start; fixed setup advances therefore give the same start instant. Driver-specific `until` steps still advance virtual time and need their existing semantic readiness conditions; the harness does not rewind the game or erase meaningful state.

Regression fixture: `scripts/replay/tests/fixtures/readiness-{base,extra}.html` share the same real-SDK sensor game; the extra version loads two deferred scripts and fetches catalog/guide data. `REPLAY_BRIDGE=http://127.0.0.1:4300 node --test scripts/replay/tests/readiness.test.mjs` verifies identical semantic probes, a playback start at 1000 virtual ms, and identical ordered writes (including raw DATE_TIME in this fixture). Artifacts are `.replay-out/readiness-fixture/results.json` and `.shots/replay/readiness-fixture/`. The ordinary comparison tests separately verify the reported 79-vs-73 subsecond difference is masked, while exact self-check, LED changes, wrong destination, changed ordering/timing and wrong lengths still fail.

## Connection migrations: base-only driver fields

Any top-level driver key `k` may have a `kBase` twin. `compare --base` uses the twin only for the archived page; without a twin it uses `k`. `run` and both `self-check` runs always use `k`. This applies to `setupBase`, `probesBase`, `assertionsBase`, `urlBase`, `initSourceBase`, and other top-level fields. Empty arrays, `false`, `0`, and empty strings are explicit overrides. Overrides are shallow, not merged, and do not mutate the source driver.

接続UIの移行では、旧ボタンを `setupBase`、Toolkitスイッチを `setup` に指定します。接続後のシナリオとprobeの名前・意味を揃えます。`probesBase` は名前が変わった参照先の読取りに使えますが、差を隠すために値を書き換えてはいけません。接続時writeの差も通常通りFAILに残ります。移行記録で各writeのSDK上の意味と既存Toolkitページでの再現を示してください。

Each comparison extracts into its own `.replay-base/<commit>-<unique>/` directory, so concurrent comparisons in this shared worktree cannot remove a snapshot another session is using. Unit coverage: `scripts/replay/tests/runner.test.mjs`.
