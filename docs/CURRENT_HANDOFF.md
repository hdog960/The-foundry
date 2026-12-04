# Foundry development handoff · 2026-12-04

Repository **hdog960/The-Foundry**, branch **development/toolkit**, assignment owner **Sol**. Resume with the exact SHA in the latest checkpoint JSON. The original foundation transition was `138eca6f28808cb7bcdb3adbe4cbc10acf841b14`. The browser replay checkpoint was `4bf0473e8c5a9ecbe4076debe0012ab8521bf79d`. The content, visual and Runegrave simulation checkpoint was `f914e74100f6cf116c338dee79bfc34ece019099`. The integrated modules checkpoint was `23d1b1c879f343185b69e78a3304660ae5f6ea59`.

## Resume

1. Confirm the assignment owner. In a fresh clone of the named branch compare `git rev-parse HEAD` and `git ls-remote origin refs/heads/development/toolkit` with the checkpoint SHA. Resolve divergence before editing.
2. Run `npm ci --ignore-scripts --no-audit --no-fund` and `node bin/foundry.mjs resume . --handoff <checkpoint.json> --owner Sol`.
3. Set `FOUNDRY_TEST_CHROMIUM` to an installed Chromium executable and `FOUNDRY_PYTHON` to Python with pinned Pillow. Set `FOUNDRY_TEST_FOLDFARER`, `FOUNDRY_TEST_RUNEGRAVE` and `FOUNDRY_TEST_HEARTH` to the isolated pins in the compatibility matrix. Run `node bin/foundry.mjs test`. Missing optional prerequisites are reported as skipped tests during FULL. Run `node bin/foundry.mjs release` to see open readiness gates.
4. Read [progress](PROGRESS.json), [defects](DEFECT_REGISTER.md), [evidence](QA_EVIDENCE.md) and the [master assignment](MASTER_ROADMAP.md). The adapter schema, read-only discovery and distinct game ownership remain protected.

## Next work

Complete Phase I by extending the replay layer beyond the FoldFarer ACT scenario. Add failure reduction that preserves required actions, a representative integrated gameplay scenario with save/reload and an interrupted service-worker update scenario building on the verified offline reload, and a same-scenario baseline for diagnosis effort. Record exact revision, expected and actual behavior and retained replay inputs. Use a disposable browser profile. Evaluate Phase I acceptance against the full master requirements before awarding points.

Continue isolated pilots for the later modules. Integrate Foundry's draft output with a real isolated content build and validate reachability and original artwork provenance. Extend simulation to actual Runegrave combat and Hearth economy or generational hooks. Preserve historical saves while adding a browser profile for interrupted caching and save migration. Expand Dominion and Primal Knight tests from discovery to approved mock integration. Android SDK access, a supported Mac with Xcode, physical devices, creator artwork signoff and store sandboxes are external qualification gates.

Two newly reproduced game observations are logged as D-02 and D-03. They remain under game ownership. Keep commerce disabled until the appropriate game roadmap authorizes it. Continue local qualification while platform gates remain open. Preserve runnable increments and update the evidence and handoff at each substantial checkpoint. Escalate models only for a genuinely complex open problem under the user's transition procedure.

To roll back this checkpoint, run a separate clean checkout of `f914e74100f6cf116c338dee79bfc34ece019099`. Existing games do not consume the toolkit at runtime.
