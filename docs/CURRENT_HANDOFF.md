# The Foundry development handoff · 2026-12-04

Repository **hdog960/The-Foundry**, branch **development/toolkit**, assignment owner **Sol**. The nine toolkit phases have accepted results. Use the external handoff receipt for the exact latest SHA. Full release remains blocked at independent device and provider gates.

## Verify the checkpoint

1. In a clean clone, compare `git rev-parse HEAD` and `git ls-remote origin refs/heads/development/toolkit` with the external receipt.
2. Run `npm ci --ignore-scripts --no-audit --no-fund` and `node bin/foundry.mjs resume . --handoff <checkpoint.json> --owner Sol`.
3. Set the reviewed browser, Python, emulator and game fixture settings from [the release campaign](RELEASE_CAMPAIGN.md). Enable the optional Playwright WebKit coverage with the commands in [Free qualification paths](FREE_QUALIFICATION.md).
4. Run the local campaign and `node bin/foundry.mjs release --campaign <matching-receipt>`. Verify `externalQualification` and the candidate SHA before any release action.

## Remaining release work

Check the account-independent [StoreKit fixture run record](../evidence/commerce/storekit-local.json) for the simulator result. Arrange an authorized session on real Android and iPhone hardware. Remote labs avoid a hardware purchase. Capture all original hardware test requirements and device details. Run StoreKit and Play Billing tests with designated test products and authorized test accounts. Configure a test ad placement and verify the host-side callback and reward ledger. Complete these isolated runs with recorded permissions and preserve default-disabled commerce. Record accepted evidence for each external gate, then rerun the exact candidate suite and campaign before creating a stable release.

Rollback is available in a separate checkout at `197968be295cbaf700677a2dad525be9951fdcd3`. Run the locked installation at that revision. Game deployments and saves are independent of Foundry rollback.
