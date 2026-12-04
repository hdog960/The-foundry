---
name: foundry-module-qualification
description: Run a pinned Foundry workflow for an isolated gameplay, visual, content, save, mobile, commerce or release check and record evidence for a developer handoff.
---

Read the game authority documents and the active Foundry handoff before choosing a module. Run the read-only audit and select the context topic for the assignment. Use the exact reviewed game revision. Preserve saves, creative ownership, release authority and optional module adoption.

Use FAST with an explicit base commit for narrow Foundry changes. Use FULL for a milestone. Use the release campaign at a fresh candidate and the release gate for completion. Record tool versions, revision, scope, expected and actual results, fixture or device limits, and reproduction commands in the evidence ledger. Attach failure evidence and revisit it after a fix. Keep creator and platform acceptance separate from local qualification. Avoid storing credentials or real player saves in diagnostic records.

Use the implementation and evidence guide for each module.

- Historical input failures, campaign replays and diagnostic packages. `docs/BROWSER_REPLAY.md`
- Content authoring and simulated game logic. `docs/CONTENT_AND_VISUAL.md`
- Asset preservation and repeatable visuals. `docs/CONTENT_AND_VISUAL.md`
- Migration and save recovery. `docs/PERSISTENCE_GUARDIAN.md`
- Mobile emulation, offline reload and native staging. `docs/MOBILE_WORKSHOP.md`
- Optional sandbox commerce and entitlements. `docs/COMMERCE_ENGINE.md`

Run the current checkpoint and resume commands when moving an assignment between accounts. Keep the exact commit in an external checkpoint or handoff message. The commit's contents cannot include its own SHA.
