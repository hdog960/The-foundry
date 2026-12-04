# External qualification gates

## Mobile

The locked FoldFarer shell compiled as an Android debug APK and passed offline first launch, actual direction input, background return, force-stop/relaunch and progression preservation on the API 37 Pixel 6 emulator. Evidence distinguishes WebView emulation from physical hardware. The pinned iOS simulator app compiled, installed and launched on the free standard Xcode 27 runner. The initial screenshot step required an explicit display on the dual-screen simulator. The workflow now selects its primary display.

The remaining device gate needs access to physical Android and iPhone test devices, or an authorized test operator on those devices. A debug Android install uses explicit device selection. iPhone development signing needs a paired compatible device with Developer Mode, a supported Xcode host, and an authorized Apple development team. Distribution and TestFlight need their separate account roles, identifiers and owner approval. [Android device setup](https://developer.android.com/studio/run/device) · [Apple device testing](https://developer.apple.com/documentation/xcode/running-your-app-on-simulated-or-physical-devices) · [iOS simulator pilot](https://github.com/hdog960/The-foundry/actions/runs/47384239392)

## Commerce

The Bit Bazaar, Dominion and Primal Knight passed representative mock integration with durable receipts and unchanged synthetic gameplay saves. The next step needs the owner to select an approved disposable test app and authorize its products, provider roles and test accounts. Verify real StoreKit and Play Billing sandbox flows and provider-backed test ads, with no production spend or activation. Use scoped delegated access instead of sharing credentials. StoreKit sandbox requires a registered test application and Sandbox Apple Accounts. Google requires a Play Console app and licensed test accounts for test purchases. [Apple sandbox guidance](https://developer.apple.com/documentation/storekit/testing-in-app-purchases-with-sandbox) · [Google Play Billing testing](https://developer.android.com/google/play/billing/test)

The Foundry follows existing game ownership and publication gates. Unapproved art, game fixes and live products remain separate assignments. Mythwrought Alpha is available to Foundry only for read-only applicability.
