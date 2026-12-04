# The Foundry

The Foundry is a reusable development toolkit for games. It provides diagnostics, visual tools, simulation, content production, persistence, mobile preparation, optional commerce infrastructure, and development continuity. Give a future Codex developer the [universal integration prompt](docs/UNIVERSAL_CODEX_INTEGRATION_PROMPT.md) to get started.

## Install and verify

Use Node 24 and Git 2.48 or newer. Verify the commit in the [stable release](https://github.com/hdog960/The-Foundry/releases/tag/v1.0.0). Clone Foundry outside the game, check out the tag detached, and record its resolved SHA.

```sh
git clone https://github.com/hdog960/The-Foundry.git
cd The-Foundry
git checkout --detach v1.0.0
git rev-parse HEAD
npm ci --ignore-scripts --no-audit --no-fund
node bin/foundry.mjs doctor
node bin/foundry.mjs test
```

The lockfile pins Ajv, the TypeScript parser, Playwright Core and their dependencies. Initial installation needs the npm registry or a populated cache. Use `npm ci --offline --ignore-scripts --no-audit --no-fund` with that cache. All inspection commands work offline. Live remote verification in `resume` requires GitHub. The toolkit has no dependency on any game and games need no runtime changes.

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

## Onboard a game

Run `node bin/foundry.mjs onboard <game-root> --expect <foundry-sha> --topic debugging` after the locked install. Use the SHA you verified from the release tag.

Onboarding checks the environment and builds a read-only inventory, list of authority documents, reuse leads and static baseline. Known projects can use a bundled adapter. Unfamiliar GitHub repositories get a draft adapter in the report, and other origins get generic discovery. Review a draft before saving it outside the game. Run `node bin/foundry.mjs adapter <game-root> --adapter <sidecar>` to validate it. [Copy the integration prompt](docs/UNIVERSAL_CODEX_INTEGRATION_PROMPT.md)

## Historical browser replay

Use `replay` with the reviewed FoldFarer scenario to reproduce the second-thumb ACT failure against both Git revisions. The command uses an existing Chromium executable and produces a portable JSON report. See [browser replay](docs/BROWSER_REPLAY.md) for the exact pins, input sequence and fixture test.

## Prototype content, simulation and visual tools

The [pilot guide](docs/CONTENT_AND_VISUAL.md) covers versioned content import and validation, deterministic Runegrave route simulation, atlas builds, image comparison, and local audio inspection. These modules use source files or reviewed snapshots and keep the game repositories read-only.

## Command-system, persistence, mobile and commerce pilots

`test --mode FAST --base <sha>` selects reviewed Foundry suites from committed changes in a clean checkout. Shared changes fall back to FULL. FULL is the default. `release` runs the full Foundry suites and reports unmet readiness gates. A failing exit code indicates an unmet toolkit requirement. The report also lists separate device and provider checks that game owners can use for deployment.

See [Persistence Guardian](docs/PERSISTENCE_GUARDIAN.md), [Mobile Workshop](docs/MOBILE_WORKSHOP.md), and [Commerce Engine](docs/COMMERCE_ENGINE.md) for their verified commands and remaining platform work.

## Qualification

Use [the release-wide campaign](docs/RELEASE_CAMPAIGN.md) at an exact fresh candidate. [Free qualification paths](docs/FREE_QUALIFICATION.md) cover native simulators, browser engines and local commerce fixtures. Install the optional Foundry qualification skill from `skills/foundry-module-qualification` alongside the discovery skill. It routes each module's evidence and handoff workflow.
