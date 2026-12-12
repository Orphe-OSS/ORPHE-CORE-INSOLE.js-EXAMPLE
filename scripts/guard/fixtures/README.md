# Guard regression sources

- `pilots/*.base.html` / `*.head.html`: minimal reductions of `origin/develop` (`76ba953793dbe8ba704b8e037a21654984b57887`) versus the presentation pilots in `feat/renewal-base` (`ex-base`). Script tags, attributes, order and the Ping Pong inline script are copied verbatim; presentation text and unrelated controls are omitted. PRONATION retains the real `div.container` → `main.container` change.
- `results-hooks.json`: all 58 marked hook lines read from `feat/game-results` (`ex-results`), with original file/line provenance. Tests parse every line and insert it into an existing function. `check-hooks.mjs <worktree>` additionally checks the real files against `origin/develop` without changing them.

These are guard inputs, not runnable examples, and make no firmware or hardware claims.
