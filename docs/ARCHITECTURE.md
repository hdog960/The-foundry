# Foundation contracts

| Boundary | Responsibility | Protected invariant |
|---|---|---|
| `core/snapshot` | Read a full local Git worktree root and enumerate objects at one commit | Git object IDs select file content. No shell interpolation, lazy fetch or project scripts. Dirty work stays outside snapshot claims. |
| `core/adapter` | Validate a trusted sidecar with the checked-in JSON Schema and check its paths against that tree | Schema version 1. Unknown fields, stale paths, unsupported origins and execution permission are rejected. |
| `intelligence` | Inventory filenames and package metadata, rank context paths | Return evidence paths and a SHA. Heuristic matches are leads for inspection. |
| `diagnostics` | Parse committed sources with the pinned compiler and compare protected Git blobs | Confidence, severity and scan limits are visible in each report. Warnings never rewrite sources. |
| `command` | Checkpoint an explicit assignment and verify resume conditions | Bind ownership declaration, repository, branch and SHA. Keep credentials and machine-specific paths out of records. |
| `bin` | Parse a fixed command and flag allowlist, render JSON and set exit status | A game cannot register an executable from an adapter. |

The dependency direction runs from the CLI to the independent inspection modules and then to core. Add future packages through explicit command registration with module-specific input validation. Keep simulation hooks as inert references until a separately reviewed execution policy exists. Ajv validates the published schema. TypeScript 5.8.3 matches Runegrave's compiler generation. Git supplies blob identities and committed content, and Node supplies the test runner. No database, hosted indexing service or automatic updater is needed.

## Adapt a new game

Copy the nearest sidecar from `adapters/`. Set a stable ID, exact GitHub owner/repository, project name and repo-relative paths. Source and asset lists may include directories. Runtime entrypoints, registries, fixtures, hooks and authority records must name files. Include the project's protected systems in plain language. Build and test strings document reviewed entrypoints. Device strings describe intended coverage. Performance thresholds use positive numbers with units in their keys, for example `p95FrameMs`. Empty arrays or objects mean that the adapter makes no declaration. Use `adapter <root> --adapter <sidecar>` to validate. An unadapted local Git project can use audit, context and debug directly.

## Inventory decisions

Review `adapters/recovery-catalog.json` and match each path and blob to `evidence/portfolio.json`. An adaptable workflow needs extraction and regression tests. Project-specific rules stay with their game. Byte-identical test or tool paths are reported as duplicated. No selected utility was retired or marked obsolete without owner evidence. A capability with zero filename matches is unobserved. Native, billing and device support require direct qualification. The Veilward guard consumes the existing lockedAssets contract in place.

## Compatibility and changes

`formatVersion: 1` and the adapter schema identify persisted formats. Keep old sidecars and regression fixtures when extending contracts. A breaking change needs a new version, reader compatibility or explicit migration, and rollback instructions. The first implementation supports plain GitHub HTTPS/SSH origins for adapters and publicly readable GitHub branches for live resume. Audit has no remote dependency. Git worktrees must contain the objects required for the selected scan.
