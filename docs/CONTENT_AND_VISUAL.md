# Content, simulation and visual pilots

## Content Factory and Runegrave

`content import-runegrave <repo>` reads the pinned TypeScript sources without executing them. It imports explicit realm, enemy, relic and authored-room declarations. It verifies the pin before parsing, then validates the normalized catalog. The current entry stage is a declaration and qualification evidence is required for tested, reachable or qualified stages. Reachability from optional roots is a static graph advisory.

```sh
node bin/foundry.mjs content import-runegrave ../Runegrave > ../catalog.json
node bin/foundry.mjs content batch ../catalog.json examples/content/runegrave-draft-example.json > ../catalog-with-drafts.json
node bin/foundry.mjs content validate ../catalog-with-drafts.json
node bin/foundry.mjs content wiki ../catalog-with-drafts.json implemented
node bin/foundry.mjs simulate runegrave ../Runegrave first-soul 2000
```

The normalized catalog uses a v1 envelope and game-defined kinds and data. Each entry has a stable ID, title and stage. `requires` lists hard prerequisites and `references` lists ordinary links. The graph detects duplicate IDs, missing targets and prerequisite cycles. Draft batches insert into a new report and cannot overwrite an existing ID or award qualification. Wiki export defaults to qualified entries. The explicit implemented-stage export includes six enemy types, 25 rooms and eight relics, with nine planned realms and the draft omitted.

The pinned Runegrave worker runs the actual checked-in route and inventory code in a scratch child under Node permission controls. Before simulation it reconciles every authored room and relic with the importer. Across 2,000 seeds it replayed every route, observed all 25 room configurations and reported visit frequencies, wave sizes and single-relic combat profiles. It does not cover rendered play, boss combat, save migration, talisman quotas or a procedural-world generator. See [simulation evidence](../evidence/runegrave-simulation.json). The existing project suite remains authoritative. Foundry replaces a manual read-and-copy inventory with one import and one runtime reconciliation command. Baseline preparation time is unmeasured.

## Visual Forge

Use Python 3.12 with the optional pinned package in `packages/visual/requirements.txt`. Set `FOUNDRY_PYTHON` to that executable. Use FFmpeg for optional FLAC export. Build from trusted source directories and write to a fresh directory outside the source tree.

```sh
node bin/foundry.mjs visual inventory <asset-directory>
node bin/foundry.mjs visual build ../Primal-Knight/assets/menu examples/visual/primal-menu.json <new-primal-output>
node bin/foundry.mjs visual build ../Vielward/assets examples/visual/veilward-wanderer.json <new-veilward-output>
node bin/foundry.mjs visual diff <baseline-image> <candidate-image> [mask-image]
node bin/foundry.mjs visual audio <pcm16.wav> [new-output.wav|new-output.flac]
```

The Primal Knight menu run repacked 11 existing illustrated emblems into a trimmed atlas and thumbnails. The Veilward run repacked 32 frames from the approved eight-direction sheet, preserving the authored foot pivot and generating eight directional walk previews. Each command produced a browsable gallery, metadata with provenance and content hashes, and a fresh atlas. Both game trees stayed clean. The v1 manifest examples record their source revisions. The 780 ms and 1,112 ms measurements cover preparation commands on this host. One batch operation replaces per-frame crop, pivot bookkeeping, thumbnail creation and gallery assembly. These measurements do not establish savings against an equally automated pipeline. See [atlas evidence](../evidence/visual-pilots.json).

Inventory records file identities, dimensions, transparency and exact duplicates where supported. The pixel diff compares premultiplied RGBA and accepts a mask for known dynamic regions. Artwork inspection and creator signoff remain separate from automated checks. Audio validation and normalization currently cover 16-bit PCM WAV, with FLAC transcoding optional. Artist review, audio behavior in a running game and broader platform coverage remain open.

## Additional representative integrations

Run `content import-bit-bazaar <repo> <chromium>` to retrieve the normalized catalog from the actual pinned browser build. A fresh context initialized 180 integrated items, 180 distinct PNG thumbnails and 232 unique mount positions. Prices are labeled as earned perfected shelf rows. See evidence/bit-bazaar-content.json.

Run `simulate hearth <repo> 560` for an accelerated household aging test. The pinned module completed 120 celebrations with 120 duplicate claims rejected and 20 save round trips. Running to 9,000 requested days reproduced D-03 on day 8,405. Village time is accelerated and activity completion is a synthetic fixture. These runs do not represent a rendered campaign or the full game economy. See evidence/hearth-aging-560.json and evidence/hearth-aging-9000.json.
