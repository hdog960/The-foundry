# Play Billing unavailable-path fixture

This disposable Android app calls the pinned Google Play Billing SDK 9.1.0 to connect. It records the setup result, readiness and purchase callback count. No product query, purchase, acknowledgement or grant path exists in the fixture. Use an AOSP image without the Play Store and do not use a production package ID.

Use JDK 21, Gradle 9.8.2 and Android SDK 37. Run `gradle :app:assembleDebug` in this directory or use a matching installed Gradle wrapper with `-p <fixture-directory>`. Install the debug APK on the selected emulator using `adb -s <serial> install -r app/build/outputs/apk/debug/app-debug.apk`. Launch `com.example.foundrybillingpilot/.BillingProbeActivity`. Read the `FoundryBillingProbe` log tag to verify `setupResponse=3 ready=false purchaseCallbacks=0`. Result 3 is Play Billing's `BILLING_UNAVAILABLE`.

Authorized Play purchases and Play Billing Lab's response simulator use a package configured in Play Console and require a license tester. [SDK release notes](https://developer.android.com/google/play/billing/release-notes) · [Billing response codes](https://developer.android.com/google/play/billing/errors) · [Play Billing tests](https://developer.android.com/google/play/billing/test)
