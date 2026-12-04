# Persistence Guardian

The toolkit inspects JSON saves and publishes validated recovery copies outside the game's save environment. It never installs a save, selects a browser profile, or overwrites a file. Use protected, disposable copies for development tests.

## Commands

Run from the Foundry checkout. Replace the output paths with unused filenames in a directory you control.

~~~sh
node bin/foundry.mjs saves inspect packages/persistence/examples/profile.json packages/persistence/examples/version-1.json
node bin/foundry.mjs saves migrate packages/persistence/examples/profile.json packages/persistence/examples/version-1.json
node bin/foundry.mjs saves migrate packages/persistence/examples/profile.json packages/persistence/examples/version-1.json /path/to/new-migrated.json
node bin/foundry.mjs saves recover packages/persistence/examples/profile.json /path/to/new-recovery.json /path/to/primary.json /path/to/newest-backup.json /path/to/older-backup.json
node bin/foundry.mjs saves verify-bit-bazaar /path/to/pinned-game-clone
node bin/foundry.mjs saves verify-bit-bazaar-browser /path/to/pinned-game-clone --browser /path/to/chromium
~~~

## Adapt a game

- Choose a reviewed profile. Give it the game's namespace and its actual payload-version field. When the payload carries its namespace, set the namespace field for independent verification. A profile alone cannot prove the source storage namespace for payloads without that field.
- Give each supported numeric version an independent JSON Schema. The profile can require unique string or integer identifiers within named arrays. Nested paths descend through objects and never use array indexes. Inputs are capped at 8 MiB, 128 levels of nested objects and 250,000 JSON nodes. Schemas are trusted developer configuration.
- Define older-version transitions using top-level rename operations and defaults for missing keys. Each strictly forward transition validates its output and checks specified progression fields before and after the operation, including renamed fields. Other fields remain in the output. The game still owns semantic migration logic and qualification.
- Run migration first without an output path. The receipt includes source and output byte counts and SHA-256 digests, version transitions and counts of progression checks. Reports do not print saved values or arbitrary validation error text.
- Keep backup generations in game-owned order. Recovery inspects the primary first, then the supplied backups in order, and publishes the first candidate that validates and can migrate. When no copy qualifies, it reports failure and writes nothing. A valid save at the current version copies byte for byte.
- Treat generated files as review candidates. The developer remains responsible for choosing and testing an in-game import.

The filesystem reference writes an exclusive temporary file in the destination directory, flushes the data, then links the finished file at an unused destination pathname. The destination must support local hard links and atomic link publication. Existing names win, including under concurrent attempts. An abrupt process termination can leave an unpublished temporary file. The tool does not promise directory metadata durability across power loss. On a supported filesystem an ordinary pre-publication failure leaves the destination absent. Check the receipt for a temporary-file cleanup failure.

The independent gameplay reward reference returns the proposed inventory and claim receipt together. The calling game must authorize the claim and persist both fields in the same transaction before acknowledgement. It recognizes valid retries, rejects conflicting reuse of a claim ID and preserves inventory when capacity is insufficient. It cannot authenticate an edited local save or issue any commercial entitlement.

## Historical Bit Bazaar evidence

The reviewed game pin is **426b534372affd7e3f2ca8f0b674cb12ab7bec1c**. The Foundry qualification command copies nine committed blobs to a temporary directory and runs the original historical game regression in a permission-limited Node child process. It uses synthetic browser storage and stubs for UI, confirmation, and downloads. It reuses the game's real v0.49 boot-recovery and save-manager scripts. The two storage namespaces are bit-bazaar-save-v1 and bit-bazaar-save-v3. Both tested formats use payload version 1.

The run passed legacy acceptance, modern shape checks, corrupt startup quarantine with exact-byte preservation, raw export, restored Files backup, preservation of the prior good backup, canceled reset and deliberate double confirmation. Source checks covered the historical normal and Low FX entrypoints and service-worker wiring. The command also prints the Git blob IDs for its inputs. It took about 80 ms for one run of the fixture, including temp file preparation but excluding discovery and copying committed blobs into memory.

Developers previously invoked the game fixture directly in a checkout. The Foundry launcher binds it to a reviewed revision, isolates its bytes and emits structured results without rerouting existing game workflows. Five separate toolkit tests covered multi-hop migration, missing fields, invalid namespace, malformed/oversize saves, duplicate IDs, an interrupted publication, concurrent exclusive writers, missing backups, hard-link recovery, and gameplay reward retry.

## Bit Bazaar browser migration and recovery

The browser command runs the v0.62 preview from the same committed pin in a disposable Chromium context. The real game upgrades a synthetic 20-shelf payload from `bit-bazaar-save-v1` into the independent `bit-bazaar-save-v3` namespace. The test checks a completed row's new physical slot indices, lifetime mastery, selected figure, figure discovery, position orientation, figure-integrity audit, the unchanged source, and an identical reopen.

The archived v0.49 preview starts its decoration-art script before the required decoration-sites script, which raised an uncaught error during browser replay. The v0.62 entrypoint uses the corrected order. The original v0.49 persistence fixture remains available as a separate historical check.

A corrupt v3 payload holds autosaves. The recovery UI's raw export emits a Blob with the exact corrupt bytes. The browser file input then receives a malformed file, a valid backup while a targeted `QuotaExceededError` is injected, and finally that valid backup without the fault. The failed imports preserve the corrupt primary and previous good backup. The final import and reload preserve those recovery copies and reconstruct the chosen shop in the real gameplay runtime. No live player saves are used. The real iOS Files share sheet, native storage quota and native process termination remain device tests. [Browser evidence](../evidence/bit-bazaar-browser-persistence.json)
