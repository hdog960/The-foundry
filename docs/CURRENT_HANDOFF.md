# The Foundry development handoff · 2026-12-04

Repository **hdog960/The-Foundry**, branch **development/toolkit**, assignment owner **Sol**. All nine game-development toolkit phases have accepted evidence. Use the handoff receipt for the exact checkpoint and the verification receipt for the toolkit release result.

## Verify the checkpoint

1. In a clean clone, compare `git rev-parse HEAD` and `git ls-remote origin refs/heads/development/toolkit` with the external receipt.
2. Run `npm ci --ignore-scripts --no-audit --no-fund` and `node bin/foundry.mjs resume . --handoff <checkpoint.json> --owner Sol`.
3. Set the reviewed browser, Python, emulator and game fixture settings from [the release campaign](RELEASE_CAMPAIGN.md). Enable the optional Playwright WebKit coverage with the commands in [Free qualification paths](FREE_QUALIFICATION.md).
4. Run the local campaign and `node bin/foundry.mjs release --campaign <matching-receipt>`. Verify the candidate SHA and the toolkit `pass` result. The `externalQualification` section applies to game deployment.

## Continue from the toolkit candidate

Use the verified toolkit commit for development or prepare the owner-authorized stable tag after confirming the toolkit release result. Future changes require a fresh exact-candidate campaign. Game teams can schedule device, store and ad qualification when their own release plans call for it. Record any new local StoreKit simulator evidence in [the fixture run record](../evidence/commerce/storekit-local.json).

Rollback is available in a separate checkout at `197968be295cbaf700677a2dad525be9951fdcd3`. Run the locked installation at that revision. Game deployments and saves are independent of Foundry rollback.
