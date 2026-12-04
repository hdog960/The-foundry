# The Foundry

The Foundry is a development-only CLI for inspecting game repositories at a known commit. This foundation checkpoint supports repository audits, targeted reading lists, static diagnostics, protected asset checks, and development handoffs. Version 1.0 development continues under the [master assignment](docs/MASTER_ROADMAP.md).

## Install and verify

Use Node 24 and Git 2.48 or newer. Clone the development branch in a dedicated directory. Use a revision you have reviewed and record its full SHA before adoption.

```sh
git clone --branch development/toolkit https://github.com/hdog960/The-Foundry.git
cd The-Foundry
npm ci --ignore-scripts --no-audit --no-fund
node bin/foundry.mjs doctor
node bin/foundry.mjs test
```

The lockfile pins Ajv, the TypeScript parser and their dependencies. Initial installation needs the npm registry or a populated cache. Use `npm ci --offline --ignore-scripts --no-audit --no-fund` with that cache. All inspection commands work offline. Live remote verification in `resume` requires GitHub. The toolkit has no dependency on any game and games need no runtime changes.

## Use from the Foundry checkout

```sh
node bin/foundry.mjs audit ../Runegrave --adapter adapters/runegrave.json
node bin/foundry.mjs context ../Runegrave --adapter adapters/runegrave.json --topic simulation
node bin/foundry.mjs debug ../Runegrave --scope src --strict
node bin/foundry.mjs guard ../Vielward --baseline ../Vielward/docs/overworld/protected_assets.json
node tools/portfolio.mjs ../clones
node bin/foundry.mjs checkpoint . --mission examples/sol-mission.json > ../handoff.json
node bin/foundry.mjs resume . --handoff ../handoff.json --owner Sol
```

`help` lists the implemented commands. Except for the test runner, results are JSON on stdout. Check failures use exit 1 and usage or access errors use exit 2. Static candidates appear in the report even when strict mode succeeds. Store reports outside inspected repositories. For independent protection checks, supply a previously reviewed baseline. Reading a lockfile alongside its assets demonstrates internal consistency.

## Extend and maintain

Start with [architecture and adapter rules](docs/ARCHITECTURE.md), [security boundaries](docs/SECURITY.md), [compatibility](docs/COMPATIBILITY_MATRIX.md) and [the current handoff](docs/CURRENT_HANDOFF.md). The optional discovery skill is in `skills/foundry-discovery`. Copy that directory to `~/.codex/skills/` for accounts that will use it.

Upgrade in a fresh checkout, run the locked install and full foundation test suite, and compare the reports at the same game SHA. Retain the prior checkout until comparison passes. To roll back, invoke the prior checkout's CLI at its recorded SHA. No game files or schemas require migration.

## Universal integration prompt

> Before implementing a game-development utility, read this project's authority documents and the pinned Foundry handoff, run Foundry's read-only audit and relevant context command against the exact game commit, inspect recovered tools and their qualification evidence, and reuse applicable qualified capabilities as optional development dependencies. Preserve the game's protected systems and release authority. Build and test a project-specific utility when the existing tools cannot meet the requirement, then record the gap and evidence for future reuse.

## Historical browser replay

Use `replay` with the reviewed FoldFarer scenario to reproduce the second-thumb ACT failure against both Git revisions. The command uses an existing Chromium executable and produces a portable JSON report. See [browser replay](docs/BROWSER_REPLAY.md) for the exact pins, input sequence and fixture test.

## Prototype content, simulation and visual tools

The [pilot guide](docs/CONTENT_AND_VISUAL.md) covers versioned content import and validation, deterministic Runegrave route simulation, atlas builds, image comparison, and local audio inspection. These modules use source files or reviewed snapshots and keep the game repositories read-only.

## Command-system, persistence, mobile and commerce pilots

`test --mode FAST --base <sha>` selects reviewed Foundry suites from committed changes in a clean checkout. Shared changes fall back to FULL. FULL is the default. `release` runs the full Foundry suites and reports unmet readiness gates. A failing exit code indicates an unmet toolkit requirement. The report also lists separate device and provider checks that game owners can use for deployment.

See [Persistence Guardian](docs/PERSISTENCE_GUARDIAN.md), [Mobile Workshop](docs/MOBILE_WORKSHOP.md), and [Commerce Engine](docs/COMMERCE_ENGINE.md) for their verified commands and remaining platform work.

## Qualification

Use [the release-wide campaign](docs/RELEASE_CAMPAIGN.md) at an exact fresh candidate. [Free qualification paths](docs/FREE_QUALIFICATION.md) cover native simulators, browser engines and local commerce fixtures. Install the optional Foundry qualification skill from `skills/foundry-module-qualification` alongside the discovery skill. It routes each module's evidence and handoff workflow.
