# FoldFarer second-thumb ACT replay

| Revision | Chromium runs | Observation before either thumb was released |
|---|---:|---|
| `048de9b39048c506fd26050553718db346e12bf1` | 3 failures | Tavi moved, the ACT contact landed, dialogue stayed closed and movement stayed active. |
| `335b9765e50da6e0f9033cdf89c91924eaa5ec0d` | 3 passes | The same scenario opened dialogue on touch-down and cleared active movement. |

The game repair changed ACT from a synthesized-click handler to immediate touch/pen pointer-down handling with later-click suppression. The reproduction uses a synthetic Folio checkpoint adapted from FoldFarer's existing Chromium mobile QA and dispatches actual touch input through Chromium's DevTools protocol. It waits for observable movement before adding the ACT thumb. It checks dialogue and input ownership while both contacts remain down, then cancels both contacts. Both sides use the same 844 × 390 touch viewport, input fixtures and 700 ms assertion deadline. Timing and actor positions can vary by frame.

## Reproduce

Create two detached worktrees from a trusted FoldFarer clone containing those revisions. From Foundry run the same command against each worktree. Supply a locally installed Chromium-family executable. The optional screenshot path must be new.

```sh
node bin/foundry.mjs replay <worktree> --scenario foldfarer-second-thumb-act --browser <chromium> --screenshot <new-png>
```

Exit 1 carries a completed failing assertion. Exit 0 carries a passing assertion. Exit 2 indicates a setup or runner error. The [six-run evidence](../evidence/foldfarer-act/runs.json) includes exact Git blobs, browser version, actions and checkpoints, results, and capped request and runtime metadata. The first run per revision also records a screenshot hash. Console message bodies and URL query strings are omitted. Chrome 158.0.8127.89 produced all six runs. Physical iPhone, Safari, offline mode, saves and other gameplay paths have separate qualification gates.

## Compare with the existing workflow

The game QA script requires a separately provisioned Playwright browser and a local static server, then runs a combined multi-viewport input, save and offline test. Its full scenario remains the authority for those behaviors. Reproducing just this historical assertion with the existing workflow requires selecting the two revisions, standing up the server, isolating the input portion and checking the result at each revision. Foundry reuses the input and synthetic save sequence, supplies the reviewed local responses internally, and emits one complete JSON result per revision.

With both worktrees and the locked install already present, the three failing CLI invocations took 2.84–3.00 seconds each and the passing invocations took 2.23–2.46 seconds each. The first pair includes screenshot capture. The eliminated setup comprises the separate server and its lifecycle plus manual assembly of both evidence reports. Baseline elapsed time is unmeasured, so no speedup figure is claimed.

## Extend the pilot

The current CLI allowlist binds this scenario to the exact two FoldFarer commits. It serves approved committed inputs from memory through browser route interception. No network listener is opened. A fresh context starts with synthetic storage, blocks service workers, downloads and WebSockets, and rejects requests beyond the reviewed asset map. Chromium sandboxing is enabled. Browser route rules are scoped controls for reviewed scenarios. App code runs in Chromium, so arbitrary game repositories must stay on the read-only inspection path.

Run the browser fixture regression by setting `FOUNDRY_TEST_CHROMIUM` to a trusted local Chromium executable before running `node bin/foundry.mjs test`. The suite exercises committed byte selection, bounded event recording, uncaught errors and the exact-revision gate.

## Integrated campaign and reduction

`replay <FoldFarer repo> --scenario foldfarer-first-fold --browser <chromium>` starts from the reviewed synthetic Folio checkpoint. The browser mends the bridge, earns the letter through actual dialogue, navigates to the Scrapper, completes the original combat, verifies the journal and reloads the earned state. It exercises keyboard, touch, mouse, battle timings, numerical health and save transitions. [Campaign evidence](../evidence/diagnostics/foldfarer-campaign.json)

`reduce-replay <historical FoldFarer repo> --browser <chromium>` tries removing optional preparatory actions while preserving the exact observable failure. The historical ACT case removed journal inspection and actor inspection. Four runs verified reduction and the final witness. Required movement and the second-thumb touch remain. [Reduction evidence](../evidence/diagnostics/foldfarer-act-reduction.json)

`typecheck <repo> --scope src --strict` checks committed TypeScript with local bundled type libraries and a standalone configuration. It never executes scripts or resolves project dependencies from the host filesystem. The Runegrave pin checked 85 source files with zero findings. `debug --deep` adds candidate duplicate element identities, missing CSS resources, debugger statements, tracked placeholders, save-authority collisions, unreferenced modules, credential shapes and configuration concerns. It classifies results as candidates where project evidence is needed. [Typecheck evidence](../evidence/diagnostics/runegrave-typecheck.json)

The browser runner records rejected promises and failed requests separately from console warnings and uncaught errors. Scenario timeout returns a bounded setup result. Logs omit raw message bodies, personal storage and query strings.
