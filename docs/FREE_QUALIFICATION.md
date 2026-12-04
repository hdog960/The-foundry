# Free qualification paths

The Foundry tracks toolkit phase acceptance separately from external release qualification. The Mobile Workshop requires representative browser testing, reproducible native packaging, compilation and simulator testing where available. Commerce Engine acceptance uses representative, isolated integrations for The Bit Bazaar, Dominion and Primal Knight. The release command also requires every external gate in `RELEASE_QUALIFICATION.json`.

| What can be run without a phone or store account | Evidence and boundaries |
| --- | --- |
| Local Android emulator | The FoldFarer debug APK installed, launched offline, accepted movement, resumed from background, and preserved progress after force-stop on Android 17 API 37. [Evidence](../evidence/mobile/foldfarer-android.json) |
| Hosted iOS Simulator | The pinned FoldFarer shell compiled, installed, launched and captured a screenshot with Xcode 27.1 on a standard public-repository runner. The selected display fixed the dual-screen capture error. [Workflow run](https://github.com/hdog960/The-foundry/actions/runs/47387003989) · [Receipt](../evidence/free-alternatives/ios-simulator.json) |
| Playwright WebKit | FoldFarer completed the bridge, letter, encounter and save reload in WebKit 27.2 at a touch viewport. The fixture uses Playwright's patched WebKit on Windows. Physical Safari behavior remains a device-level check. [Receipt](../evidence/free-alternatives/foldfarer-webkit.json) · [Playwright browser documentation](https://playwright.dev/docs/browsers#webkit) |
| Local StoreKit | The local Xcode fixture covers synthetic transactions under Xcode trust. Xcode 26.6 compiled and ran the fixture on an iOS Simulator. Declining a pending Ask to Buy request passed without granting an entitlement. The purchase test failed to recover an active entitlement before and after finishing. Its refund and revocation assertions reported no failures. App Store Connect has a separate verification environment. [Run record](../evidence/commerce/storekit-local.json) · [Apple local testing](https://developer.apple.com/documentation/Xcode/setting-up-storekit-testing-in-xcode) |
| Play Billing SDK without a Play account | Billing 9.1.0 returned `BILLING_UNAVAILABLE` on the API 37 AOSP emulator, with zero purchase callbacks. Three durable mock integrations exercise purchase, restore, refund, interruption and reward behavior. Google Play's response simulator and purchase testing still require a configured Play app and licensed tester. [Receipt](../evidence/free-alternatives/play-billing-offline.json) · [Google Play test requirements](https://developer.android.com/google/play/billing/test) |
| Public rewarded demo ads | Google Mobile Ads Next-Gen SDK 1.7.0 displayed a **Test Ad**, recorded an impression, reported one reward of 10 sample units, and dismissed the ad on the API 37 emulator. The Legacy SDK had twice returned `NO_FILL`. Delivery, consent and server-side verification for the designated app placement remain under provider qualification. [Receipt](../evidence/commerce/android-admob-demo.json) · [Google demo ads](https://developers.google.com/admob/android/next-gen/test-ads) |

## Free remote real devices

For Android, Samsung Remote Test Lab provides access to real Galaxy devices. It has a free signup and requires a Samsung account and availability. The existing debug APK is suitable for a controlled smoke test once an authorized lab session is available. The provider's published route was verified. No APK was sent and no physical lab session ran. [Samsung Remote Test Lab](https://developer.samsung.com/remote-test-lab)

Firebase Test Lab documents five physical runs per day on Spark and an iOS Game Loop path on Spark. Its iOS XCTest upload flow requires access to a Firebase project and signed test artifacts, which Google re-signs for lab execution. Its Android console setup also lists a Blaze prerequisite, so the general Spark quota is insufficient proof that an unauthenticated Android console session can run free. No billing was enabled. [Spark quota](https://firebase.google.com/docs/test-lab/usage-quotas-pricing) · [iOS Spark Game Loop](https://firebase.google.com/docs/test-lab/game-loop) · [iOS XCTest signing](https://firebase.google.com/docs/test-lab/ios/run-xctest) · [Android console prerequisites](https://firebase.google.com/docs/test-lab/android/firebase-console)

## Reproduce the WebKit run

```text
npm ci --ignore-scripts --no-audit --no-fund
node node_modules/playwright-core/cli.js install webkit
node bin/foundry.mjs replay <pinned-foldfarer> --scenario foldfarer-first-fold --engine webkit
```

Set `FOUNDRY_TEST_WEBKIT=1` for the optional full-suite test and portfolio campaign. Playwright uses its usual cache, or an isolated `PLAYWRIGHT_BROWSERS_PATH` supplied by the operator. The native fixture build dependencies stay outside the runtime toolkit lock.
