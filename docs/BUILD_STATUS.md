# The Foundry qualification status · 2026-12-04

**70% of weighted phase acceptance is verified.** Phases 0, I, II, III, IV, V and VIII met their representative acceptance criteria in the tracked evidence. Mobile Workshop and Commerce Engine retain 15 points each. The local release preflight and campaign have separate exact-commit receipts; a passed suite does not award physical-device or provider qualification.

| Phase | Points | Acceptance evidence |
| --- | ---: | --- |
| Foundation and portfolio audit | 5 / 5 | Authenticated discovery of all eight game repositories, pinned adapter and committed-tree audits, CLI contract and foundation tests |
| Diagnostic Engine | 15 / 15 | Synthetic fault coverage, historical FoldFarer red/green replay and reduction, protected source package, actual campaign with save/reload, Runegrave semantic scan and a release-wide local campaign |
| Visual Forge | 10 / 10 | Primal Knight menu and Veilward character workflows, equivalent atlas and preview bytes with 72% and 93% fewer repeated authoring inputs, image and audio tests |
| Simulation Engine | 10 / 10 | Deterministic Runegrave routes and combat, Dominion transport and game authority, Primal earned economy and Hearth multi-year saves, with known failures preserved |
| Content Factory | 15 / 15 | Versioned batch tools, dialogue and locale validation, runtime Bit Bazaar catalog, isolated Runegrave authored rooms that compiled and played through engine checks, source-backed completeness and wiki filtering |
| Persistence Guardian | 10 / 10 | Corruption and concurrent publication fixtures, pinned Bit Bazaar v1/v3 historical and real browser verification, FoldFarer offline cache interruption and save continuity |
| Mobile Workshop | 0 / 15 | Actual browser and Android native emulator results available. Physical-device, lifecycle and signing/packaging gates stay open. |
| Commerce Engine | 0 / 15 | Three restart-safe game-specific local sandbox pilots. Authorized StoreKit, Play Billing and test-ad provider acceptance stays open. |
| Development Command System | 5 / 5 | A new session independently cloned, installed and resumed the exact live branch from the tracked handoff. FAST/FULL/RELEASE coverage, reusable skills and exact-commit receipts are implemented. |

The exact current SHA and executable next actions are in the [handoff](CURRENT_HANDOFF.md) and external resume receipt. Game repositories retain their original production release status. The Foundry 1.0 release is withheld while [external qualification gates](EXTERNAL_BLOCKERS.md) remain open.
