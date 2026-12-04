# StoreKit and Play Billing sandbox bridge contract

The Foundry adapters are disabled by default. Enabling a bridge requires an explicit `mode: 'sandbox'`, a Foundry app and account, a platform application identifier, an account binding and a host-supplied `resolveVerified` function. The function accepts an opaque request or lookup handle and retrieves authenticated provider state inside the host authority. Bind the Foundry app and user from the authenticated server session. Provider data and identity bindings originate from that authority.

Both adapters return a function suitable for the purchase ledger's `verify` option.

```js
const verify = storeKitBridge({
  mode: 'sandbox',
  app,
  account,
  applicationId: bundleId,
  accountBinding: sandboxAppAccountToken,
  resolveVerified: resolveVerifiedAppleTransaction
});
const ledger = purchaseLedger(sandboxCatalog, {account, verify, store});
```

The resolver returns `{payload, transaction, revision}` for Apple and additionally `packageName` for Play. Android can also return an authenticated terminal `disposition` of `refunded` or `revoked` after reconciling voided purchase data. The bridge emits only the scoped ledger snapshot. It does not create a native purchase or perform remote provider verification.

The host assigns one stable opaque `transaction` per provider, environment, app and original purchase. For Apple non-consumables, use the verified `originalTransactionId` as the canonical lookup input. For Play, use the purchase token from the authenticated package/token lookup. Keep the lookup and raw identifiers inside the authority. Assign a positive monotonic integer `revision` to each new canonical state and reuse it for duplicates. Reconcile out-of-order provider observations before publishing state. The bridge checks record shape and accepts the host's sequence.

## Apple StoreKit 2

1. In an authorized test build, fetch the approved product using StoreKit and initiate purchase only from a player action. Pass the authenticated account's UUID via `appAccountToken`. Keep `pending` and `userCancelled` as native UI outcomes. A successful verified StoreKit transaction supplies its compact JWS for backend verification. Handle `Transaction.updates` and current entitlements along the same route. Finish a transaction after successful delivery. Use `AppStore.sync()` for an explicit restore action. [StoreKit transactions](https://developer.apple.com/documentation/StoreKit/Transaction) and [explicit sync](https://developer.apple.com/documentation/storekit/appstore/sync%28%29)
2. Verify device-submitted JWS and signed notification V2 data on the backend with Apple's App Store Server Library and Apple trust roots configured for the reviewed bundle and Sandbox environment. Return the verified and decoded transaction only after account, product and environment checks. Reconcile refunds and revocations using verified provider evidence. App Store Server API lookups use a server-held In-App Purchase key. [Apple server library](https://github.com/apple/app-store-server-library-node), [App Store Server API](https://developer.apple.com/documentation/appstoreserverapi) and [notification setup](https://developer.apple.com/help/app-store-connect/configure-in-app-purchase-settings/enter-server-urls-for-app-store-server-notifications)
3. The local adapter supports a directly owned, quantity-one non-consumable with a matching app-account UUID. It maps a signed full refund to `refunded` and an applicable signed revocation to `revoked`. Escalate partial refunds, unsupported ownership types and other product classes to the host authority. [Apple decoded transaction fields](https://developer.apple.com/documentation/appstoreserverapi/jwstransactiondecodedpayload) and [revocation type](https://developer.apple.com/documentation/appstoreserverapi/revocationtype?changes=_7)

The [local StoreKit fixture](../templates/commerce/storekit-local/README.md) supplies an account-free Xcode Simulator test with a bundled `.storekit` catalog. It uses Xcode test trust. App Store Sandbox qualification requires an authorized developer team, a registered bundle with In-App Purchase capability, an approved test product, a Sandbox Apple Account and a development-signed build on a supported test device. Use a separately designated sandbox notification endpoint, configure its credentials in the host authority, and keep provider keys out of the repo and chat. [Xcode testing setup](https://developer.apple.com/documentation/Xcode/setting-up-storekit-testing-in-xcode), [sandbox setup](https://developer.apple.com/documentation/storekit/testing-in-app-purchases-with-sandbox), and [In-App Purchase key access](https://developer.apple.com/help/app-store-connect/configure-in-app-purchase-settings/generate-keys-for-in-app-purchases/)

## Google Play Billing

1. In the authorized test build, enable pending one-time purchases on the Billing client. Use the approved product details and purchase option in an explicit user-initiated flow, and pass the authenticated account's opaque `obfuscatedAccountId`. Send purchase tokens from callback and `queryPurchasesAsync` results to the backend. Re-query on resume to catch purchases that completed during interruption. For an approved non-consumable, acknowledge the verified payment after durable delivery. [Play Billing integration](https://developer.android.com/google/play/billing/integrate)
2. Resolve the token using `purchases.productsv2.getproductpurchasev2` for the configured package with server-side Android Publisher credentials. Preserve the package name used in the authenticated lookup, and verify the returned obfuscated account ID, SKU and test purchase context. The local bridge accepts one quantity-one test-card line item with a supported purchase option. It maps provider pending, purchased and cancelled states to the ledger's matching outcomes. [Purchase lookup](https://developers.google.com/android-publisher/api-ref/rest/v3/purchases.productsv2/getproductpurchasev2) and [response fields](https://developers.google.com/android-publisher/api-ref/rest/v3/purchases.productsv2)
3. On Real-time Developer Notifications, refresh the state through the Developer API. Reconcile voided purchase records against the same token, verified package and previously authenticated test purchase before attaching a terminal disposition. Preserve that verified base snapshot if a later lookup cannot supply it. A cancellation alone does not identify a refund or revocation. [Real-time notifications](https://developer.android.com/google/play/billing/rtdn-reference) and [voided purchases](https://developers.google.com/android-publisher/api-ref/rest/v3/purchases.voidedpurchases/list)

Play qualification requires the owner's approved Play package and test product, a license tester signed into a Play-capable device, and an authorized backend service identity for Android Publisher. Google's license testers can sideload a debug build with the configured package name and use designated test instruments. The owner must authorize any test-track upload, notification configuration and test order refund. Keep service credentials in the backend. [Developer API setup](https://developers.google.com/android-publisher/getting_started) and [Play Billing test instructions](https://developer.android.com/google/play/billing/test)

## Verification

```sh
node --test tests/commerce-provider-bridges.test.mjs
node --test tests/commerce*.test.mjs
```

The local tests use synthetic authority responses and exercise normalized snapshots through the purchase ledger. The native test matrix is separate. In approved test builds, cover success, pending approval and cancellation, app termination before delivery, restore after reinstall or account reload, refund and revocation, duplicate callbacks and cross-environment rejection. Keep production initialization disabled during all test runs and record redacted outcomes.

The Xcode fixture's simulator qualification record identifies the exact source revisions and reports whether the native tests ran. [Local StoreKit qualification record](../evidence/commerce/storekit-local.json)
