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

Android SDK was unavailable on this Windows host and native iOS compilation requires a supported Mac and Xcode. Compiled apps, simulators, physical devices, code signing, native launch visuals, save migration across origins, platform lifecycle and app-store preparation remain pending. The local file copy preserves the existing PWA files without deploying them. [Native prep evidence](../evidence/mobile/foldfarer-native.json) · [Capacitor environment requirements](https://capacitorjs.com/docs/getting-started/environment-setup)

## Maintain

The browser audit uses Chromium's experimental safe-area override and evaluates modeled geometry independently. Treat the insets as repeatable test inputs. Extend a reviewed scenario to add controller, keyboard, physical device or native qualification. Recheck asset references at any new source pin. Set `FOUNDRY_TEST_FOLDFARER` to the existing pinned checkout to include the staging integrity integration test. The unit layout and rejected-source tests run offline without the game checkout.

## Offline service-worker pilot

Run `node bin/foundry.mjs mobile offline-foldfarer <foldfarer-root> --browser <chromium>`. It starts an ephemeral IPv4 loopback server serving only the nine pinned web assets. A fresh browser context initializes a synthetic save once, waits for the actual service worker, verifies all six shell cache entries, and moves Tavi before forcing an offline reload. After reload it checks the active worker, companion flag, area and restored position. No offline request reached the server in three passing runs. Interrupted updates and stale cache migration remain separate checks. [Offline evidence](../evidence/mobile/foldfarer-offline.json)
