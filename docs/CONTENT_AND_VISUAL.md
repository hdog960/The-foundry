# Content, simulation and visual pilots

## Content Factory and Runegrave

`content import-runegrave <repo>` reads the pinned TypeScript sources without executing them. It imports explicit realm, enemy, relic and authored-room declarations. It verifies the pin before parsing, then validates the normalized catalog. The current entry stage is a declaration and qualification evidence is required for tested, reachable or qualified stages. Reachability from optional roots is a static graph advisory.

```sh
node bin/foundry.mjs content import-runegrave ../Runegrave > ../catalog.json
node bin/foundry.mjs content batch ../catalog.json examples/content/runegrave-draft-example.json > ../catalog-with-drafts.json
node bin/foundry.mjs content validate ../catalog-with-drafts.json
node bin/foundry.mjs content wiki ../catalog-with-drafts.json implemented
node bin/foundry.mjs content author ../catalog.json examples/content/runegrave-author-template.json
node bin/foundry.mjs content dialogue examples/content/branching-dialogue.json
node bin/foundry.mjs content qualify-runegrave ../Runegrave examples/content/runegrave-room-authoring.json
node bin/foundry.mjs simulate runegrave ../Runegrave first-soul 2000
```

The normalized catalog uses a v1 envelope and game-defined kinds and data. Each entry has a stable ID, title and stage. `requires` lists hard prerequisites and `references` lists ordinary links. The graph detects duplicate IDs, missing targets and prerequisite cycles. Draft batches insert into a new report and cannot overwrite an existing ID or award qualification. Wiki export defaults to qualified entries. The explicit implemented-stage export includes six enemy types, 25 rooms and eight relics, with nine planned realms and the draft omitted.

The pinned Runegrave worker runs the actual checked-in route and inventory code in a scratch child under Node permission controls. Before simulation it reconciles every authored room and relic with the importer. Across 2,000 seeds it replayed every route, observed all 25 room configurations and reported visit frequencies, wave sizes and single-relic combat profiles. It does not cover rendered play, boss combat, save migration, talisman quotas or a procedural-world generator. See [simulation evidence](../evidence/runegrave-simulation.json). The existing project suite remains authoritative. Foundry replaces a manual read-and-copy inventory with one import and one runtime reconciliation command. Baseline preparation time is unmeasured.

`content author` merges reusable template defaults into new drafts, validates links and accepts explicit edits by ID. A batch targets the current `baseVersion` and, for a pinned catalog, its `baseRevision`. An absent catalog version starts at zero. An edit increments the version and returns the entry to drafted while removing its previous runtime evidence. Catalogs support a category, a relative asset path and public, spoiler or developer visibility. The wiki command returns Markdown and records. The public and spoiler views expose basic metadata and deliberately authored `playerData`. The developer view includes raw game data and evidence.

The isolated Runegrave authoring pilot replaced the wave plans for rooms 04 and 12 in a disposable copy of the pinned TypeScript inputs. Both edits passed draft validation, TypeScript emission and all 319 tests in 58 files from the pinned game’s own Node suite. The runtime replay inspected 128 seeds, saw all 25 configurations, and found the two edited rooms in 37 and 38 routes respectively. At six camera heights per room, the actual encounter implementation spawned 48 enemies across the edited waves on legal floor and opened connected exits. Scripted hits exercised wave transitions and exit reachability. The report includes reviewable source replacements keyed to their original Git blob. The exported catalog counted two reachable encounter revisions and zero fully qualified entries, with a player-facing wiki preview for both revisions. Promotion, rendered play and balance review remain open. [Isolated build, runtime and wiki evidence](../evidence/content-runegrave-room-authoring.json)

`content dialogue` validates quest stages, conditional branches, flag changes, retry paths, endings and source-locale text keys. Add a catalog argument to resolve reward IDs. A bounded exploration reports unreachable choices and reached states with no path to an ending. The example covers four reachable states, including a retry and two endings, and produces a catalog of seven localization keys. Game-specific relationship scores and runtime integration of dialogue remain adapter work. [Dialogue validation evidence](../evidence/content-branching-dialogue.json)

## Visual Forge

Use Python 3.12 with the optional pinned package in `packages/visual/requirements.txt`. Set `FOUNDRY_PYTHON` to that executable. Use FFmpeg for optional FLAC export. Build from trusted source directories and write to a fresh directory outside the source tree.

```sh
node bin/foundry.mjs visual inventory <asset-directory>
node bin/foundry.mjs visual build ../Primal-Knight/assets/menu examples/visual/primal-menu.json <new-primal-output>
node bin/foundry.mjs visual build ../Vielward/assets examples/visual/veilward-wanderer.json <new-veilward-output>
node examples/visual/benchmark-frame-sets.mjs ../Primal-Knight ../Vielward
node bin/foundry.mjs visual diff <baseline-image> <candidate-image> [mask-image]
node bin/foundry.mjs visual audio <pcm16.wav> [new-output.wav|new-output.flac]
```

The Primal Knight menu run repacked 11 existing illustrated emblems into a trimmed atlas and thumbnails. The Veilward run repacked 32 frames from the approved eight-direction sheet, preserving the authored foot pivot and generating eight directional walk previews. Each command produced a browsable gallery, metadata with provenance and content hashes, and a fresh atlas. The benchmark read both game pins from Git and compared the original explicit manifests against compact file and grid frame sets. The compact Primal Knight manifest reduced authored scalar values from 46 to 13 (72%) and reproduced all 14 output files byte-for-byte. The compact Veilward manifest reduced them from 298 to 22 (93%) and reproduced all 43 output files byte-for-byte. This measures repeated preparation inputs. The paired build timings varied across the four runs per variant. [Atlas evidence](../evidence/visual-pilots.json) · [Paired benchmark](../evidence/visual-frame-sets.json)

A file set derives frame IDs from filenames and shares pivot and provenance metadata. A grid set derives rectangles from a source image, optional pixel origin, cell size, row names and per-row count. An animation pattern picks frame columns and timing for each direction. Both formats accept explicit frames and animations alongside the new sets.

Inventory records file identities, dimensions, transparency, raster format mismatches and exact duplicates where supported. The benchmark found two identical-source pairs among the Primal Knight emblems, fortress with stations and power with training. The pixel diff compares premultiplied RGBA and accepts a mask for known dynamic regions. Audio validation and normalization cover 16-bit PCM WAV, with FLAC transcoding optional. Artist signoff, audio behavior in a running game and broader platform coverage remain open.

The FoldFarer screenshot comparison captured the old and repaired second-thumb ACT paths from their pinned browser builds at the same 844 × 390 viewport. The old path left dialogue closed, and the repaired path opened dialogue and released movement on touch-down. The image comparator flagged 55,235 changed pixels and reported their bounds. The dialogue and moving scene both contribute to the changed region. [Comparison report](../evidence/visual-foldfarer-diff.json) · [Before](../evidence/visual/foldfarer-act-before.png) · [After](../evidence/visual/foldfarer-act-after.png)

```sh
node bin/foundry.mjs replay <before-repo> --scenario foldfarer-second-thumb-act --browser <chromium> --screenshot <before.png>
node bin/foundry.mjs replay <after-repo> --scenario foldfarer-second-thumb-act --browser <chromium> --screenshot <after.png>
node bin/foundry.mjs visual diff <before.png> <after.png>
```

## Additional representative integrations

Run `content import-bit-bazaar <repo> <chromium>` to retrieve the normalized catalog from the actual pinned browser build. A fresh context initialized 180 integrated items, 180 distinct PNG thumbnails and 232 unique mount positions. Prices are labeled as earned perfected shelf rows. See evidence/bit-bazaar-content.json.

Run `simulate hearth <repo> 560` for an accelerated household aging test. The pinned module completed 120 celebrations with 120 duplicate claims rejected and 20 save round trips. Running to 9,000 requested days reproduced D-03 on day 8,405. Village time is accelerated and activity completion is a synthetic fixture. These runs do not represent a rendered campaign or the full game economy. See evidence/hearth-aging-560.json and evidence/hearth-aging-9000.json.
