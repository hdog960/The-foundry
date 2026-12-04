# Android rewarded-ad demo

This disposable app uses Google's public sample app ID and rewarded test ad unit with Google Mobile Ads Next-Gen SDK `1.7.0`. It observes the complete client callback sequence in Android logcat. The fixture has no game integration, reward ledger, server callback endpoint, publisher account configuration, store account configuration, or billing code. Google automatically treats Android emulators as test devices. [SDK setup](https://developers.google.com/admob/android/next-gen/quick-start) · [Google test ads](https://developers.google.com/admob/android/next-gen/test-ads) · [Rewarded callbacks](https://developers.google.com/admob/android/next-gen/rewarded/single-load)

## Run the demo

1. Copy this directory to a disposable folder. Use JDK 21, Android SDK 37 and Gradle 9.8.2. The build resolves its public dependencies from Google Maven and Maven Central.
2. Run `gradle -p <copy> --no-daemon :app:assembleDebug` from any working directory. The APK is written to `<copy>/app/build/outputs/apk/debug/app-debug.apk`.
3. Boot a fresh Android Emulator Google APIs system image with network access. Open `adb devices -l` and use the explicit emulator serial in every command. Google sign-in is unnecessary for the sample IDs.
4. Run `adb -s <serial> install <copy>/app/build/outputs/apk/debug/app-debug.apk` and `adb -s <serial> shell am start -W -n com.example.foundryrewardeddemo.next/com.example.foundryrewardeddemo.MainActivity`.
5. Wait for `SDK_INITIALIZED`. Tap **Load test ad**, wait for `AD_LOADED`, and tap **Play test ad**. Complete the sample ad and dismiss it. Collect `adb -s <serial> logcat -d -s FoundryNextAds:I` and check for the rewarded SDK callback followed by dismissal. The fixture labels a load or show failure with the SDK error code.

The observed SDK callback is a local signal. A commercial game still needs its own approved ad configuration and server-side reward verification before it can grant an entitlement. [Google's server-side verification guide](https://developers.google.com/admob/android/ssv)

## Local evidence

On a Windows-hosted Android 17 Google APIs emulator, the Next-Gen build displayed a Google creative labeled **Test Ad**. The SDK recorded an impression, one reward callback with sample amount `10`, and dismissal with the same callback count. The run used no publisher configuration, store account, or test purchase. An earlier run using Legacy SDK `25.5.0` initialized and recognized the test device, then returned `ERROR_CODE_NO_FILL` (3) on both loads. The receipt records both runs and hashes the screenshots in the separately delivered `Foundry-AdMob-evidence` folder. [Run evidence](../../../evidence/commerce/android-admob-demo.json) · [Google's Legacy load error reference](https://developers.google.com/admob/android/reference/com/google/android/gms/ads/AdRequest#ERROR_CODE_NO_FILL)
