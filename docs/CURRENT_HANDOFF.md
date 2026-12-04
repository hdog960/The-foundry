# Sol handoff · 2026-12-04

Repository **hdog960/The-Foundry**, branch **development/toolkit**. The tested foundation implementation is `9a12f587ee09a76ce7ce5688a998d8a4f43f03f7`. The transition adds the status documents to that implementation. Use the **exact transition SHA from the user's continuation prompt** for the checkout. Role owner is **Sol**. Owner confirmation is supplied by the user's model change and continuation assignment. Work stops here until that change.

## Verify the checkpoint

1. Fetch the named development branch in a fresh clone. Check `git status --short --branch`, `git rev-parse HEAD` and `git ls-remote origin refs/heads/development/toolkit` against the transition SHA. Resolve divergence or concurrent ownership before editing.
2. Run `npm ci --ignore-scripts --no-audit --no-fund`, `node bin/foundry.mjs doctor` and `node bin/foundry.mjs test`.
3. Read ARCHITECTURE.md, SECURITY.md, PROGRESS.json and DEFECT_REGISTER.md. Use the accompanying handoff JSON with `node bin/foundry.mjs resume . --handoff <receipt> --owner Sol`. On another account the original prompt's SHA and the committed mission permit regenerating the sidecar with `node bin/foundry.mjs checkpoint . --mission examples/sol-mission.json` after verifying that SHA independently.
4. For a portfolio replay, clone the pins in COMPATIBILITY_MATRIX.md under a separate parent. Run `node tools/portfolio.mjs <parent>`. Ignore only measured timing when comparing with the saved evidence.

## Next executable assignment

Finish the next Phase I diagnostic increment. First inspect FoldFarer's capture/mobile scripts and Runegrave's browser audits at the listed SHAs. Select one legitimate historical gameplay failure with an identifiable before/fix pair. Review the existing repro and dependencies before running anything. Build a local, reviewed game adapter scenario with a disposable browser profile, deterministic initial state/timing where supported, action log, expected/actual assertion, capped console/request evidence and commit provenance. Replay it against both revisions. Record a red run and the matching passing repair. Add a fixture regression for the harness and compare setup time and diagnosis evidence with the baseline. Protect the shared CLI, read-only discovery and schema v1. Document runtime scope and permissions separately.

After that increment, continue through the original assignment, giving Content Factory and Visual Forge priority. Existing inspection leads include Bit Bazaar's decoration export and historical save fixtures, Runegrave's authored routes and actual combat hooks, Hearth's household aging tests and Dominion's lost-ack fixtures. All later modules and commercial, mobile, creator and final qualification gates remain in scope. No phase credit was awarded for these discoveries.

At substantial checkpoints commit runnable changes, rerun the relevant qualification at the candidate SHA, update the roadmap evidence and preserve cross-account handoff. For genuinely complex architecture, security, persistence or commerce integrity problems, finish independent work and follow the user's escalation procedure. Ordinary implementation and debugging stay with Sol. Roll back by using the prior qualified revision in a separate clean checkout.
