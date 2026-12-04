# The Foundry 1.0 qualification

The repository release records the exact toolkit commit, passed test counts, and campaign result. Use that commit to reproduce the [release campaign](RELEASE_CAMPAIGN.md) with a locked install and the reviewed game pins in the [compatibility matrix](COMPATIBILITY_MATRIX.md).

| Area | Covered by |
| --- | --- |
| Foundation and continuity | Adapter and configuration validation, immutable Git reads, exact pins, a clean install, command-mode tests, live owner and branch verification, and onboarding from clean checkouts |
| Diagnostics | Synthetic faults, redaction, severity and evidence checks, historical FoldFarer failure/repair replays, and Runegrave source qualification |
| Visual, simulation and content | Atlas exports and provenance, deterministic multi-game replay, authored content validation, and runtime catalogs |
| Persistence and mobile | Save corruption and migration, interrupted writes, browser reload, touch and layout checks, native asset integrity, and emulator and simulator evidence |
| Commerce | Mock purchase and reward callbacks, durability, season boundaries, default-disabled production, Android SDK availability, public test ads, and native Xcode-local purchase, restore, refund and decline |

See the [evidence register](QA_EVIDENCE.md), [benchmarks](BENCHMARKS.md), [security boundaries](SECURITY.md), and [defect register](DEFECT_REGISTER.md) for details. The mobile and commerce records distinguish browser, emulator, simulator, mock, and provider evidence. Game owners qualify physical-device and production integrations for their own deployments, using the [device and provider checklist](EXTERNAL_BLOCKERS.md).
