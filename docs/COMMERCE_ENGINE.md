# Commerce Engine qualification

The module defaults to disabled and exposes an explicitly enabled, offline sandbox for testing difficult purchase and reward states. It has no game runtime installation step. The sample product, game account, prices and seasonal rewards are fictional.

## Commands

```sh
node bin/foundry.mjs commerce catalog examples/commerce/catalog.json
node bin/foundry.mjs commerce sandbox examples/commerce/purchase-sandbox.json
node bin/foundry.mjs commerce seasons examples/commerce/season-calendar.json
node bin/foundry.mjs commerce revenue examples/commerce/revenue-scenario.json
node bin/foundry.mjs commerce audit <pinned-game-checkout>
node bin/foundry.mjs commerce integrate <pinned-game-checkout>
node --test tests/commerce*.test.mjs
```

Catalog output prepares stable logical IDs, store-specific product IDs, entitlement bundles, descriptions, optional art references, proposed minor-unit pricing and a submission checklist. An optional `seasonIds` field records release IDs intended for a product. Check those IDs against the approved calendar when planning storefront availability. Storefront UI obtains localized price strings from the chosen storefront and passes them through `localizedPrice`. The projection uses one currency, minor currency units and basis-point inputs. For the sample, 500 basis points means 5%, and the advertising bid is 185 minor units per 1,000 impressions. The net is hypothetical.

## Purchase and ad interfaces

A purchase ledger validates the approved catalog and is scoped to one application and account. In sandbox mode the host supplies a verifier that retrieves and authenticates store state, checks app, account and environment bindings, and normalizes a complete purchase snapshot. It returns `app`, `account`, `store`, `sku`, `transaction`, `revision`, `status`, and `environment`. The host assigns the trusted transaction sequence and a stable opaque transaction identifier. [StoreKit and Play Billing bridge contract](COMMERCE_PROVIDER_BRIDGES.md)

The ledger rejects newer events that would resurrect refunded or revoked transactions, ignores stale snapshots, detects duplicate snapshots and conflicts, and computes ownership across all successful purchases of overlapping bundle contents. A restored purchase can be the first observed verified snapshot. The fixture also exercises restart using trusted replay, rejected assertions, cached offline view, cancellation and failure. Runtime launch and store redemption remain separate integration tasks.

The rewarded-session module requires an explicit player request, availability and consent before starting. Verified completion must match its application, account, request and placement. Duplicate callbacks do not issue another receipt. Cancelled, skipped, failed and expired sessions cannot grant rewards. UTC day caps use the trusted completion clock. With a transaction store, a verified callback may arrive in a later process while the session remains valid. Recover an awarded receipt by request ID after a missed acknowledgement. A production adapter needs a provider-supported completion verifier and a named persistence store.

The cosmetic wardrobe supports free defaults, a preview of locked art, a checked equipment change, and safe fallback after a revocation. Bundles use catalog entitlement keys. Equip selections are display preferences, so the host can persist them independently of authoritative ownership.

## Seasonal policy

The calendar requires 24–120 explicitly authored contiguous months and an IANA time zone. Each release has a day in its month and independent, ascending free and premium XP thresholds. The previous release stays active until its successor opens. Releases archive after their successor starts or at the beginning of the first month beyond the calendar. Configure whether archived milestones can be claimed. For an approved archived claim, the verifier checks trusted progress and, on the premium track, a restored or later acquired entitlement. Receipts use stable season and milestone IDs. The simulation observes the millisecond before and after each transition, plus closing. It accounts for leap days and DST.

Claim processing requires trusted clock, progress and entitlement sources from the host. Clock rollback makes the existing view read-only. The optional store persists the high-water timestamp and season receipts. Displaying a prior known season during offline return does not establish elapsed trusted time.

## Durable local mock integration

Pass the optional store created by `openCommerceStore(path)` to purchase, rewarded-ad and seasonal claim helpers. The SQLite reference serializes each read/check/write operation in a transaction. It separates purchase, rewarded and seasonal state by game and account, tracks trusted-clock high-water marks and stores stable receipts. The host can also store a cosmetic selection independently of ownership. Open the database at a trusted path and close it when the host stops using it.

The three integration commands start fresh processes for the purchase and ad setup, recovery, an interrupted SQL transaction and subsequent reconciliation. They use a synthetic game save and a mock provider, with the source boundary verified against explicitly identified blobs. Commerce is disabled in each actual game. Use the reports to reproduce terminal purchase transitions, purchase restoration, pending ads, exactly one local receipt, cosmetic fallback after refund, and late claims against the archived season. Production hosts must authenticate store assertions, bind app and account identities, reconcile refund and revocation, grant game benefits idempotently by receipt ID and migrate authorities deliberately. SQLite on a player-controlled device is mutable storage.

| Fixture | Gameplay boundary checked |
| --- | --- |
| The Bit Bazaar | Mock showcase selection is separate from the synthetic completed rows and owned earned décor. [Evidence](../evidence/commerce/The-Bit-Bazaar-integration.json) |
| Dominion | Mock profile-display selection is separate from profile progression, deck and duel state. [Evidence](../evidence/commerce/aether-tactics-dominion-integration.json) |
| Primal Knight | Mock lobby selection is separate from Gold, Essence, Knowledge and permanent gameplay ranks. [Evidence](../evidence/commerce/Primal-Knight-integration.json) |

The fixture overlay identifiers carry no approved product listing, price, asset, ad placement or launch commitment. The synthetic gameplay file has the same SHA-256 digest before and after each full scenario. A shipped save is outside the fixture.

## What the checks establish

| Check | Verified locally |
| --- | --- |
| Store mock | Eleven fixture observations passed for pending, purchase, duplicates, failure, cancellation, verification failure, offline view, replay after restart and refund. |
| Provider bridges | Five offline tests checked disabled mode, StoreKit and Play response normalization, and ledger acceptance or rejection of scoped snapshots. |
| Rewarded and cosmetic helpers | Tests covered consent, availability, skipped and unverified ads, timeout, daily cap and concurrent duplicate delivery, receipt recovery and equipment fallback. |
| Seasonal calendar | Twenty-four monthly boundaries passed under America/Chicago. The fixture includes February 29, 2028, and DST. Claims were checked with trusted-time rollback, mock progression, late ownership and concurrent duplicate requests. |
| Revenue sample | One fixed-point result was checked for gross sales, ad income, fees and expenses. |
| The Bit Bazaar | Read-only audit at `426b534372affd7e3f2ca8f0b674cb12ab7bec1c`. Keep earned perfected-row purchases and decoration save identifiers separate from store ownership. |
| Dominion | Read-only audit at `a327b2c48ff2f579035de8c0aaefafab7b6fdb36`. Review competitive fairness before proposing optional cosmetic offers. |
| Primal Knight | Read-only audit at `684f4233d98ee829006303b6f071daa9c82d3583`. Maintain earned Gold, Essence, Knowledge and permanent gameplay ranks as existing gameplay state. |

The audit emits tracked source blob IDs from each repository, binding discovery to the reviewed commits. The offline qualification supplies fixed fixture assertions and synthetic provider responses. Native StoreKit, Play Billing, test ads, device recovery, real receipts and owner-authorized game integration require provider and game-owner access. Subscription and consumable support requires an approved authority for renewal, balance and consumption. Populate the [commerce data inventory](COMMERCE_DATA_INVENTORY.md) when selecting providers and preparing store review.
