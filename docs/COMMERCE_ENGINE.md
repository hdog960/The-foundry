# Commerce Engine qualification

The module defaults to disabled and exposes an explicitly enabled, offline sandbox for testing difficult purchase and reward states. It has no game runtime installation step. The sample product, game account, prices and seasonal rewards are fictional.

## Commands

```sh
node bin/foundry.mjs commerce catalog examples/commerce/catalog.json
node bin/foundry.mjs commerce sandbox examples/commerce/purchase-sandbox.json
node bin/foundry.mjs commerce seasons examples/commerce/season-calendar.json
node bin/foundry.mjs commerce revenue examples/commerce/revenue-scenario.json
node bin/foundry.mjs commerce audit <pinned-game-checkout>
node --test tests/commerce.test.mjs
```

Catalog output prepares stable logical IDs, store-specific product IDs, entitlement bundles, descriptions, optional art references, proposed minor-unit pricing and a submission checklist. Proposals are planning inputs. Storefront UI should separately obtain localized price strings from the chosen storefront and pass them through `localizedPrice`. The projection uses one currency, minor currency units and basis-point inputs. For the sample, 500 basis points means 5%, and the advertising bid is 185 minor units per 1,000 impressions. The net is hypothetical.

## Purchase and ad interfaces

A purchase ledger validates the approved catalog and is scoped to one application and account. In sandbox mode the host supplies a verifier that retrieves and authenticates store state, checks app, account and environment bindings, and normalizes a complete purchase snapshot. It returns `app`, `account`, `store`, `sku`, `transaction`, `revision`, `status`, and `environment`. The revision is a trusted sequence for a transaction. Use a provider adapter or server decision to establish it. Game save data, request times and client-supplied claims cannot establish sequence or ownership. Use a stable opaque normalized ID for provider transaction identifiers.

The ledger rejects newer events that would resurrect refunded or revoked transactions, ignores stale snapshots, detects duplicate snapshots and conflicts, and computes ownership across all successful purchases of overlapping bundle contents. A restored purchase can be the first observed verified snapshot. The fixture also exercises restart using trusted replay, rejected assertions, cached offline view, cancellation and failure. Runtime launch and store redemption remain separate integration tasks.

The rewarded-session module requires an explicit player request, availability and consent before starting. Verified completion must match its application, account, request and placement. Duplicate callbacks do not issue another receipt. Cancelled, skipped, failed and expired sessions cannot grant rewards. UTC day caps use the trusted completion clock. A verified callback may arrive after backgrounding while the process stays alive and the session remains valid. Recover an awarded receipt by request ID after a missed acknowledgement. A production adapter needs a provider-supported completion verifier and a named persistence store.

The cosmetic wardrobe supports free defaults, a preview of locked art, a checked equipment change, and safe fallback after a revocation. Bundles use catalog entitlement keys. Equip selections are display preferences, so the host can persist them independently of authoritative ownership.

## Seasonal policy

The calendar requires 24–120 explicitly authored contiguous months and an IANA time zone. Each release has a day in its month and independent, ascending free and premium XP thresholds. The previous release stays active until its successor opens. Releases archive after their successor starts or at the beginning of the first month beyond the calendar. Configure whether archived milestones can be claimed. For an approved archived claim, the verifier checks trusted progress and, on the premium track, a restored or later acquired entitlement. Receipts use stable season and milestone IDs. The simulation observes the millisecond before and after each transition, plus closing. It accounts for leap days and DST.

Claim processing requires trusted clock, progress and entitlement sources from the host. Clock rollback makes the existing view read-only. The host must persist its trusted high-water timestamp and use a transactional receipt store before supporting durable claims. Displaying a prior known season during offline return does not establish elapsed trusted time.

## What the checks establish

| Check | Verified locally |
| --- | --- |
| Store mock | Eleven fixture observations passed for pending, purchase, duplicates, failure, cancellation, verification failure, offline view, replay after restart and refund. |
| Rewarded and cosmetic helpers | Tests covered consent, availability, skipped and unverified ads, timeout, daily cap and concurrent duplicate delivery, receipt recovery and equipment fallback. |
| Seasonal calendar | Twenty-four monthly boundaries passed under America/Chicago. The fixture includes February 29, 2028, and DST. Claims were checked with trusted-time rollback, mock progression, late ownership and concurrent duplicate requests. |
| Revenue sample | One fixed-point result was checked for gross sales, ad income, fees and expenses. |
| The Bit Bazaar | Read-only audit at `426b534372affd7e3f2ca8f0b674cb12ab7bec1c`. Keep earned perfected-row purchases and decoration save identifiers separate from store ownership. |
| Dominion | Read-only audit at `a327b2c48ff2f579035de8c0aaefafab7b6fdb36`. Review competitive fairness before proposing optional cosmetic offers. |
| Primal Knight | Read-only audit at `684f4233d98ee829006303b6f071daa9c82d3583`. Maintain earned Gold, Essence, Knowledge and permanent gameplay ranks as existing gameplay state. |

The audit emits tracked source blob IDs from each repository, binding discovery to the reviewed commits. No game was modified or installed with the module. Eight targeted Node tests passed. StoreKit, Android Billing, an ad network, device recovery, real receipts, and authorized game acceptance await separate work. This reference keeps ledgers and claims in memory. Local state is not tamper-resistant and terminal receipts are not durable across restart. A production integration needs atomic records and reward delivery keyed by receipt ID, replay and revocation reconciliation, identity binding, and a tested authority migration. Subscription and consumable support requires its own approved ledger for renewal, balance and consumption. No privacy or store acceptance certification is claimed.
