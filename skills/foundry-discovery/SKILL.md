---
name: foundry-discovery
description: Audit a game repository with a pinned Foundry checkout, locate existing development tools and prepare revision-bound reading lists or handoffs.
---

Read the game's authority documents before adopting a tool. Work from an isolated clone at the intended commit. In the pinned Foundry checkout run `node bin/foundry.mjs doctor`, then `audit <game-root> --adapter <reviewed-sidecar>`. If the game lacks a sidecar, use plain audit and consult the v1 schema before creating one.

Choose a context topic from the capability inventory. Run `context <game-root> --topic <topic>` with the same sidecar. Inspect recovered tools at their recorded Git blobs and confirm the evidence level. Seek project-specific approval where required by the game's actual authority documents. Keep game commands inert during discovery.

Use scoped `debug` for committed code, and `guard` with an independently reviewed asset manifest. Record candidates separately from reproduced defects. For a handoff, fill the mission fields shown in `examples/sol-mission.json`. Keep the generated checkpoint outside the target checkout. Before resuming, verify branch ownership with the user assignment and run `resume` against a fresh clone.
