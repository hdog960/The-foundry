# Mobile Workshop

The FoldFarer pilot reads the committed web files at `020caae8478deb0e8543355ae6f87d2efbe0917b`. It uses the reviewed synthetic Folio checkpoint and a separate Chromium context for each profile. No browser emulator result qualifies physical devices.

## Browser checks

```sh
node bin/foundry.mjs mobile audit-foldfarer <foldfarer-root> --browser <chromium>
node bin/foundry.mjs mobile audit-foldfarer <foldfarer-root> --browser <chromium> --profile tablet-landscape --screenshot <new-png>
```

| Profile | Viewport in CSS pixels | Modeled safe-area insets | Journal control | Result |
|---|---:|---|---:|---|
| Compact landscape | 667 × 375 | None | 29 × 29 | Below target floor |
| iPhone cutout | 844 × 390 | 44 left/right and 21 bottom | 29 × 29 | Below target floor |
| Android gesture area | 800 × 360 | 24 bottom | 29 × 29 | Below target floor |
| Tablet landscape | 1024 × 768 | 20 bottom | 44 × 44 | Passed |
| Portrait to landscape | 390 × 844 then 844 × 390 | None | 29 × 29 | Below target floor after rotation |

The 30 CSS pixel floor comes from FoldFarer's existing mobile QA. The new check extends that floor to the journal action. Each profile checked the start transition, six control boxes, center hit testing, modeled safe area, overlaps, scroll extent and movement cancellation. The orientation run checked the prompt in portrait and verified it disappeared on rotation. Chrome 158.0.8127.89 reported zero uncaught runtime errors. Other mobile interactions have separate coverage requirements.

Each run records navigation timings and the 50th and 95th percentiles of 24 consecutive post-start frame intervals. These values characterize headless Chromium on the current host. They do not measure hardware refresh, CPU or battery behavior. Repeated runs and a controlled previous build are required to claim performance changes. [Browser evidence](../evidence/mobile/foldfarer-layout.json)

## Native staging

```sh
node bin/foundry.mjs mobile prepare-foldfarer <foldfarer-root> --output <new-directory> --app-id com.example.foldfarerpilot --app-name "FoldFarer Pilot"
node bin/foundry.mjs mobile verify-shell <new-directory>
```

The command copies nine committed assets, produces their Git blob and SHA-256 receipt, and stages a locked Capacitor 9.0.0 package. The config uses `www` and a local WebView origin. Choose a separate output outside the input checkout. Capacitor's project generator produced Android Gradle and iOS Swift Package Manager projects in the staging directory. All nine asset hashes matched in both generated native asset directories. Independently staging a second shell reproduced the locked package, config and bundle receipt bytes.

From the staging directory, use the commands in `NATIVE.md` to install the lock and add the target platforms. Verify each copy with `mobile verify-shell <directory> --platform android` or `--platform ios`. Use the generated plan for app identifier, landscape policy, icon sources and pending version decisions.

The local file copy preserves the existing PWA files without deploying them. [Native prep evidence](../evidence/mobile/foldfarer-native.json) · [Capacitor environment requirements](https://capacitorjs.com/docs/getting-started/environment-setup)

## Android native build and emulator

On Windows, `:app:assembleDebug` completed with 62 executed tasks using Temurin JDK 21.0.13.1+2, SDK 37, Gradle 9.8.2, and Android Gradle Plugin 9.4.1. The APK's Android debug signature verified, and all nine web asset byte counts and SHA-256 hashes matched the bundle receipt inside the APK. No release signing keys were needed. [Android evidence](../evidence/mobile/foldfarer-android.json)

In a hardware-accelerated AOSP Android 17 (API 37) Pixel 6 emulator, a fresh debug install opened offline with airplane mode on and Wi-Fi and mobile data off. Touch input moved Tavi from `(355, 654)` to `(377.5, 629.25)` in the Folio. Android reported a successful hot return from Home and a cold launch after `am force-stop`. Continue Adventure reopened gameplay with the moved position and facing. The tested debug shell follows OS orientation, so it can briefly return to portrait before rotating back. The pinned web app's portrait prompt says “iPhone” on Android. The separately delivered `Foundry-Android-evidence` folder contains the debug APK and the fresh launch, Continue Adventure, and restored gameplay screenshots. The repository evidence records their SHA-256 hashes. [Artifact receipt](../evidence/mobile/foldfarer-android.json)

## iOS compilation and browser-engine coverage

The hosted Xcode 27.1 job compiled the pinned FoldFarer shell, installed and launched it on an iOS Simulator, and captured the app on the selected display. The touch-viewport replay also passed in Playwright WebKit on Windows, including save recovery. [iOS Simulator receipt](../evidence/free-alternatives/ios-simulator.json) · [WebKit receipt](../evidence/free-alternatives/foldfarer-webkit.json)

## Remaining platform gates

Reproduce the simulator build on Apple silicon with macOS Tahoe 26.6 or newer, Xcode 27 or newer, command-line tools and a supported runtime. For physical iPhone qualification, use an authorized device lab and signed test bundle or a paired iPhone with Developer Mode and development signing. TestFlight requires an Apple Developer Program team, a registered bundle ID and an authorized App Store Connect role. [Xcode 27 requirements](https://developer.apple.com/documentation/xcode-release-notes/xcode-27-release-notes) · [Apple device setup](https://developer.apple.com/documentation/xcode/running-your-app-on-simulated-or-physical-devices) · [TestFlight](https://developer.apple.com/help/app-store-connect/test-a-beta-version/testflight-overview/)

Physical Android qualification needs an authorized device and an appropriate WebView. Use an authorized remote lab or a device with USB or wireless debugging. Play distribution needs the release app's registered package, authorized Play Console account and upload key. Native visual polish, audio interruption, system share, cross-origin save import and performance on physical hardware remain separate device or release checks. [Android device setup](https://developer.android.com/studio/run/device) · [Android signing](https://developer.android.com/studio/publish/app-signing) · [Free qualification paths](FREE_QUALIFICATION.md)

## Maintain

The browser audit uses Chromium's experimental safe-area override and evaluates modeled geometry independently. Treat the insets as repeatable test inputs. Extend a reviewed scenario to add controller, keyboard, physical device or native qualification. Recheck asset references at any new source pin. Set `FOUNDRY_TEST_FOLDFARER` to the existing pinned checkout to include the staging integrity integration test. The unit layout and rejected-source tests run offline without the game checkout.

## Offline service-worker pilot

Run `node bin/foundry.mjs mobile offline-foldfarer <foldfarer-root> --browser <chromium>`. It starts an ephemeral IPv4 loopback server serving the nine pinned web assets. A fresh browser context initializes a synthetic save once, waits for the actual service worker, verifies all six shell cache entries, and moves Tavi before forcing an offline reload. After reload it checks the active worker, companion flag, area and restored position. [Initial offline evidence](../evidence/mobile/foldfarer-offline.json)

The same run then serves a synthetic successor whose worker differs only in its cache version. A single CSS request returns HTTP 503 during `install` and the installing worker becomes redundant. The old worker stays in control with a complete shell and reloads the persisted checkpoint while offline. After the fault is removed, the successor reaches `activated`, evicts the stale cache, and starts offline with the same persisted state and on-screen position. These checks cover the browser lifecycle on one origin. Native WebView and installed Safari lifecycle have separate device gates. [Interrupted update evidence](../evidence/mobile/foldfarer-update.json)
