# External qualification for game deployment

Each game team applies these checks to its supported devices and approved commerce integrations. The [external qualification record](RELEASE_QUALIFICATION.json) preserves the available development evidence and lists what each external test requires.

## Physical devices

The FoldFarer debug shell compiled, ran offline and restored progress on an Android 17 API 37 Pixel 6 emulator. Xcode 27.1 compiled, installed, launched and captured the same pinned shell on an iOS Simulator. Chromium and Playwright WebKit also ran the reviewed browser gameplay scenario. [Android receipt](../evidence/mobile/foldfarer-android.json) · [iOS Simulator run](https://github.com/hdog960/The-foundry/actions/runs/47387003989) · [WebKit receipt](../evidence/free-alternatives/foldfarer-webkit.json)

Physical checks can use authorized remote devices. Samsung Remote Test Lab offers real Android devices with a free account. Firebase Test Lab's iOS path needs an authorized project and a signed test bundle. A paired testing setup remains another option. Real-device touch behavior, WebView and Safari differences, audio interruptions, hardware performance, and physical save and lifecycle behavior require physical evidence. Production signing and release distribution require their own app-owner authorization. [Samsung Remote Test Lab](https://developer.samsung.com/remote-test-lab) · [Firebase iOS signing instructions](https://firebase.google.com/docs/test-lab/ios/run-xctest)

## Store and ad providers

The offline mock integrations and verified bridge shapes do not carry real purchase authority. App Store Connect sandbox must use a registered test app, reviewed products, a Sandbox Apple Account and provider verification. Play Billing requires the configured package and test SKU, a licensed tester, and authority for the Android Publisher lookup. The Play Billing Lab response simulator also uses a licensed tester. The native AOSP probe recorded `BILLING_UNAVAILABLE` and zero callbacks. [Apple sandbox guidance](https://developer.apple.com/documentation/storekit/testing-in-app-purchases-with-sandbox) · [Google test requirements](https://developer.android.com/google/play/billing/test) · [Play Billing evidence](../evidence/free-alternatives/play-billing-offline.json)

Use a designated test ad placement and verified provider callback for the real integration. Google's public rewarded demo displayed a test impression and produced one SDK reward callback on the emulator. Real app placement, consent and server verification remain open. [Demo receipt](../evidence/commerce/android-admob-demo.json) · [Google demo ads](https://developers.google.com/admob/android/next-gen/test-ads)

The Foundry retains the game owners' authority over updates, publishing and monetization. Mythwrought Alpha stays independently owned and available to Foundry only through read-only discovery.
