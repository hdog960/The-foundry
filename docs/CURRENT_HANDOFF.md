# The Foundry development handoff · 2026-12-04

Repository **hdog960/The-Foundry**, branch **development/toolkit**, assignment owner **Sol**. Use the external checkpoint receipt for the latest exact SHA and live resume. This handoff contains the work needed to resume without prior chats.

## Verify the checkpoint

1. Compare your local SHA and `git ls-remote origin refs/heads/development/toolkit` with the checkpoint. Verify the role owner from your assignment.
2. In a fresh clone run `npm ci --ignore-scripts --no-audit --no-fund`, then `node bin/foundry.mjs resume . --handoff <checkpoint.json> --owner Sol`.
3. Use [the release campaign](RELEASE_CAMPAIGN.md) and [the compatibility pins](COMPATIBILITY_MATRIX.md) to run FULL and the exact-candidate campaign. Supply all documented test inputs. Verify result counts and skipped tests before release evaluation.
4. Read [progress](BUILD_STATUS.md), [open defects](DEFECT_REGISTER.md), [evidence](QA_EVIDENCE.md), and [external gates](EXTERNAL_BLOCKERS.md). The repository owner controls each project's creative, commercial and publication decisions.

## Completion work

Finish physical-device verification of the pinned FoldFarer shell with an authorized device and verify installation, orientation, interruption, pause/relaunch, and save preservation. For the sandbox gate, confirm the designated test app and provider roles before connecting store and ad providers. Run the provider test matrices without production transactions. Record the exact game and Foundry revisions, platform versions, provider environment and receipts with secrets stripped. Address Foundry defects discovered by these runs and use separate assignments for game-owned defects.

Repeat the exact-head campaign and final test suite after any repairs. Record the owner-controlled approvals, update the roadmap evidence and publish the stable 1.0 release only after the release command passes. The 1.0 designation is reserved for that gate.

## Rollback

The prior verified checkpoint is `249356afbfc44aa551fa94f0a40247cf99636d50`. From a separate Foundry checkout run `git checkout --detach 249356afbfc44aa551fa94f0a40247cf99636d50` and the locked installation above. A Foundry rollback is independent of all game releases.
