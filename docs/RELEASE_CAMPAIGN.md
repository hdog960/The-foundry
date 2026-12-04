# Release-wide qualification

Use a fresh checkout of the candidate and the eight isolated game commits listed in the compatibility matrix. The portfolio parent also contains the two detached FoldFarer historical worktrees named `foldfarer-act-before` and `foldfarer-act-after`. Their revisions are recorded in BROWSER_REPLAY.md.

```text
npm ci --ignore-scripts --no-audit --no-fund
node bin/foundry.mjs test
node bin/foundry.mjs campaign <portfolio-parent> --browser <chromium> --python <python> --expect <foundry-sha>
node bin/foundry.mjs release --campaign <saved-campaign-report.json>
```

Capture the campaign stdout as a JSON receipt outside the source checkout. The local campaign stops before execution for a dirty Foundry checkout, a mismatched candidate or a changed portfolio pin. Each reviewed operation records expected and actual exit codes and elapsed time. It exercises real builds, source and type diagnostics, actual gameplay and save continuity, extended simulations, assets and visual production, mobile browser and packaging checks, and commerce fixtures. A historical defect check passes only when its expected game failure reproduces. This retains regression evidence while the affected game remains under its separate owner.

Enable browser, visual and game fixture tests by declaring the paths `FOUNDRY_TEST_CHROMIUM`, `FOUNDRY_PYTHON`, `FOUNDRY_TEST_FOLDFARER`, `FOUNDRY_TEST_RUNEGRAVE`, `FOUNDRY_TEST_HEARTH`, `FOUNDRY_TEST_BIT_BAZAAR`, `FOUNDRY_TEST_DOMINION`, and `FOUNDRY_TEST_PRIMAL`. FULL runs the entire local test suite. RELEASE also requires those prerequisites, a passing campaign receipt linked to the exact candidate, all weighted toolkit criteria, and accepted evidence for the five external checks in [the release qualification record](RELEASE_QUALIFICATION.json). Set `FOUNDRY_TEST_WEBKIT=1` after installing pinned Playwright WebKit to add the reviewed WebKit replay to the suite and campaign. FAST uses only scoped tests for clean recognized changes. Record execution times and any skipped, simulated or externally controlled test accurately.

## Scope and evidence

The campaign is a repeatable local development check. Native install on an emulator and device qualification use separate recorded evidence. Production store activation and payment flows require actual authorization and designated sandbox roles. Optional no-cost iOS simulator CI uses the standard `xcode-27` runner in this public repository, a read-only workflow token and an isolated qualification branch. [GitHub standard hosted runners](https://docs.github.com/en/actions/reference/runners/github-hosted-runners) · [Capacitor toolchain requirements](https://capacitorjs.com/docs/getting-started/environment-setup)

The dependency check is a separate registry advisory snapshot. Run `npm audit --omit=dev --json` from a locked install. Preserve the result and date, then check the optional Python and native toolchain lock separately when they change. Repository files and reports are data during discovery. Reviewed browser and copied game execution are explicitly selected by scenario and exact revision.

After the final accepted repair, repeat qualification on the exact final commit, record any owner-controlled gates and then create the approved 1.0 release. Upgrade and rollback use separate checkouts at the recorded commits. No game installation, save namespace or independent release schedule changes automatically.
