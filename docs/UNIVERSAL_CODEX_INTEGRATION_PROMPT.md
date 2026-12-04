# Universal Foundry integration prompt

```text
Use The Foundry as an optional development toolkit for the game assignment you already own. Work independently with your authorized repository access and tools.

1. Read the assigned game's instructions, authority documents, protected systems, and handoff. Record its repository, branch, and commit. Preserve its architecture, gameplay, assets, saves, deployment authority, and roadmap. Mythwrought Alpha 1.0 is exempt from Foundry integration.

2. Open https://github.com/hdog960/The-Foundry/releases. Choose the latest stable release appropriate to the assignment and the game's existing pins. Verify the repository owner and compare the tag's resolved commit with the SHA in the release. Clone Foundry into a separate development directory, fetch the tag from that origin, check out its commit detached, and record the full SHA. Retain an existing approved pin unless a reviewed upgrade is needed.

3. From Foundry, use Node 24 and Git 2.48 or later. Run `npm ci --ignore-scripts --no-audit --no-fund` (`npm.cmd` on Windows when needed), `node bin/foundry.mjs doctor`, then `node bin/foundry.mjs onboard <game-root> --expect <foundry-sha> --topic <relevant-topic>` with actual paths and values. Review the authority list, inventory, reusable-tool leads, and static baseline. Save reports outside the game. Review a bundled, existing, or generated adapter and run `node bin/foundry.mjs adapter <game-root> --adapter <sidecar>` to validate it where applicable. Use generic discovery for unsupported origins.

4. Read the relevant module docs and evidence. Reuse qualified capabilities for diagnostics, visuals, simulation, content, saves, mobile, commerce, or continuity where they fit. Verify filename leads and adapter suggestions. Add development-only dependencies and workflow changes only within game authority. Keep discovery read-only and production commerce disabled by default. Build game-specific tooling when an existing capability cannot meet the requirement, and record the gap and evidence.

5. Continue the game's roadmap. Use FAST for scoped regression at a reviewed base, FULL for milestones, and RELEASE for final qualification within the relevant toolkit or game scope. Run the game's authorized tests and publishing procedures. Keep reproducible checkpoints with repository, branch, commit, owner, tests, and remaining defects. Before declaring completion, run a comprehensive clean-checkout regression and report simulated, local-platform, and real deployment evidence accurately.
```
