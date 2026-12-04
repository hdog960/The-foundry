# StoreKit Testing in Xcode

This simulator-only project exercises Apple's local StoreKit APIs with two fictional non-consumables from `StoreKit/Fixture.storekit`. The host app displays a test label. Only the app-hosted XCTest target invokes StoreKit, and the project has no native device or archive configuration.

Use a Mac with Xcode and an installed iOS simulator runtime. Run from this directory.

```sh
bash run.sh /tmp/foundry-storekit-results
```

The script selects an available iPhone simulator at the highest available iOS runtime. Pass a simulator UDID as the second argument to choose one. It runs the shared `FoundryStoreKit` scheme serially and writes `StoreKitLocal.xcresult`, `tests-summary.json`, the Xcode version and the build log to the results directory. The fixture's product configuration is bundled in the host app and activated in the XCTest through `SKTestSession`. The tests accept verified transactions only when their environment is `.xcode`.

The test matrix resets the StoreKit session and uses a distinct product in each test. It checks loading the configured product and localized price, a verified `Product.purchase()` under `SKTestSession`, entitlement recovery from StoreKit both before and after finishing, a local refund and removal of eligibility, and a declined pending Ask to Buy action that grants no entitlement. The tests use the Xcode-local catalog for purchases.

Xcode's local testing environment and the App Store Sandbox use distinct transaction trust. The Foundry App Store Sandbox provider adapter rejects Xcode local transactions. [Apple's local test setup](https://developer.apple.com/documentation/Xcode/setting-up-storekit-testing-in-xcode), [SKTestSession](https://developer.apple.com/documentation/storekittest/sktestsession), [Ask to Buy tests](https://developer.apple.com/documentation/storekittest/sktestsession/asktobuyenabled), and [Apple test environments](https://developer.apple.com/documentation/StoreKit/testing-at-all-stages-of-development-with-xcode-and-the-sandbox)
