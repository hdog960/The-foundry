# The Foundry toolkit and release status · 2026-12-04

**All nine Foundry toolkit phases have accepted evidence.** A clean candidate must also pass the full suite and the matching portfolio campaign before it can be released.

| Phase | Points | Acceptance evidence |
| --- | ---: | --- |
| Foundation and portfolio audit | 5 / 5 | Authenticated discovery of all eight game repositories, pinned adapter and committed-tree audits, CLI contract and foundation tests |
| Diagnostic Engine | 15 / 15 | Synthetic fault coverage, historical FoldFarer replay and reduction, real campaign and save/reload, Runegrave semantic scan and release-wide campaign |
| Visual Forge | 10 / 10 | Primal Knight menu and Veilward character atlases and previews reproduce byte-for-byte while reducing repeated authoring inputs by 72% and 93% |
| Simulation Engine | 10 / 10 | Deterministic Runegrave routes and combat, Dominion game authority and transport, Primal Knight economy, and Hearth & Harbor long-duration saves |
| Content Factory | 15 / 15 | Versioned batch tools, dialogue and locale validation, runtime Bit Bazaar catalog and isolated authored Runegrave rooms that compiled and passed engine checks |
| Persistence Guardian | 10 / 10 | Corruption and concurrent publication fixtures, actual browser migration and restore for Bit Bazaar, and interrupted caching and save continuity in FoldFarer |
| Mobile Workshop | 15 / 15 | Browser checks in Chromium and Playwright WebKit, reproducible packaging, Android API 37 emulator play and save recovery, and Xcode 27.1 iOS Simulator build, install, launch and capture |
| Commerce Engine | 15 / 15 | Representative isolated Bit Bazaar, Dominion and Primal Knight workflows with durable purchase, refund, receipt, reward, and restart checks. The fixtures preserve all synthetic game-save bytes. |
| Development Command System | 5 / 5 | New-session cold resume, reviewed command ownership, FAST/FULL/RELEASE coverage and exact-commit evidence |

The Mobile Workshop criterion explicitly calls for recording unavailable hardware and signing prerequisites. The Commerce Engine criterion calls for representative integrations with the three game projects. Both have evidence without requiring real store transactions. [Original acceptance criteria](MASTER_ROADMAP.md) · [Free qualification paths](FREE_QUALIFICATION.md)

Game teams use [the deployment qualification record](RELEASE_QUALIFICATION.json) to track real-device runs, storefront tests and ad-provider verification for their own releases. The Foundry release report displays the record alongside the toolkit result. Find the latest candidate and verification steps in [Current handoff](CURRENT_HANDOFF.md).
