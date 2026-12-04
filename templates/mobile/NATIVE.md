# FoldFarer native preparation

The staged `www/` tree is the complete reviewed web shell for this pilot. Capacitor packages those files locally. Keep the original web deployment and its PWA origin independent from the app's native WebView origin. The existing browser save namespace is unchanged, and its data remains scoped to its original origin.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm exec --offline -- cap add android
npm exec --offline -- cap add ios --packagemanager SPM
npm exec --offline -- cap copy android
npm exec --offline -- cap copy ios
```

Run Android steps with an installed Android Studio SDK and use a supported Mac/Xcode for iOS. The local npm cache must already contain the pinned packages for offline installation. First native dependency resolution may need the platform's public repositories. In Android Studio and Xcode configure the landscape orientations, version name and monotonically increasing build number. Use the assets listed in bundle-receipt.json as source for native icon and launch artwork, then check rendering and dimensions on both platforms. Reserve app identifiers and signing configuration through each game's existing release authority.

Validate offline first launch from a fresh native install. Verify safe areas, orientation, background and resume, interruption of active sound, save preservation, import/export user intent, and rollback in both native target environments. Add bridge methods only when reviewed and used by the game. Capture permissions and any storage or sharing data flows in its privacy inventory. Commercial bridges require separate authorization.

[Capacitor installation](https://capacitorjs.com/docs/getting-started) · [Capacitor platform requirements](https://capacitorjs.com/docs/getting-started/environment-setup) · [Screen orientation](https://capacitorjs.com/docs/guides/screen-orientation) · [Native icons and splash screens](https://capacitorjs.com/docs/guides/splash-screens-and-icons)
