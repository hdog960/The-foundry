# Qualification evidence · 2026-12-04

Tested implementation commit `9a12f587ee09a76ce7ce5688a998d8a4f43f03f7` on Windows with Node v24.22.1 and Git 2.56.0.windows.2. The authenticated GitHub connector successfully read each portfolio README. Full tree scans were made from separate pinned clones. The existing Foundry main branch originally contained only README.md at `6f4b90b24261d2571d95d6816466dea3e927fa85`.

| Check | Observed result |
|---|---|
| Fresh single-branch clone and npm ci --offline --ignore-scripts --no-audit --no-fund | Six packages installed from the populated local cache |
| node bin/foundry.mjs test | 9 passed, 0 failed, 0 skipped |
| Deliberate isolated defects | Syntax, malformed JSON, missing page resource, unresolved relative import, undeclared package, cycle and redacted credential candidate all detected |
| Forbidden work | Non-root input, redirected Git environment, stale path, unsupported contract, changing owner/branch/SHA and dirty files covered in regression suites |
| Repeat portfolio audit | Same reports for all eight pins after excluding wall-clock timings |
| Veilward protection | 4 of 4 existing locked assets match. Fixture also covers changed and missing blobs |
| Runegrave static source scan | 85 files, 406,303 bytes, zero skipped files or findings after fixing the type-only cycle false positive |
| Live resume | Generated a checkpoint outside the source tree, then verified the clean fresh clone against the actual remote branch at 9a12f587ee09a76ce7ce5688a998d8a4f43f03f7 |

For independent reproduction, clone each game into sibling directories named after its repository and check out its exact SHA from [the matrix](COMPATIBILITY_MATRIX.md). Use the CLI examples in the README. The foundation suites create disposable fixture repositories under the system temp directory. Browser gameplay, store transactions, native builds, real devices, release-wide fuzzing and a genuine game defect replay have no passing evidence at this checkpoint.

Exact-head verification for the documentation-inclusive transition is recorded by the accompanying checkpoint and verification receipt outside Git. A commit cannot embed its own SHA.

## Phase I browser replay increment

The selected FoldFarer scenario reproduced three historical failures and three passing repairs at their exact revisions in Chromium 158.0.8127.89. All eleven Foundry tests passed with the browser fixture enabled. See [replay evidence](BROWSER_REPLAY.md).

## Content, visual and simulation increment

Runegrave runtime confirmed 25 authored rooms, eight relics and six enemy types in the normalized import. The route runner observed every authored room and matched the replay for 2,000 seeds. The atlas pilots produced 11 Primal Knight emblems and 32 Veilward sprites with eight animation previews. All fourteen tests passed with Chromium and Pillow enabled before these modules were staged. See CONTENT_AND_VISUAL.md and the evidence directory.

## Latest pilot evidence

- The Bit Bazaar actual browser catalog produced 180 decorations, 180 distinct PNG previews and 232 unique mount positions without uncaught errors. The original historical persistence fixture passed its eight reported checks using synthetic storage.
- Hearth and Harbor passed 560 accelerated days and 20 save round trips. The 9,000-day stress request stopped at day 8,405 after detecting a capped age milestone.
- FoldFarer tablet layout passed. Four phone profiles reported the journal target below the configured 30 CSS pixel floor. Capacitor generated Android and iOS project sources and each contained nine matching offline asset hashes.
- Offline commerce passed 11 transaction fixture observations, 24 seasonal boundaries and three pinned source audits. No store or ad-provider sandbox ran.
- FAST, FULL and RELEASE entrypoints distinguish targeted checks, the complete local suite and open qualification gates. The local release gate stays closed.

The integrated release preflight executed 35 tests with zero failures or skips. The readiness command correctly returned exit 1 for the eight open phases. Exact committed-head results are recorded in the qualification receipt.

## FoldFarer browser persistence

The exact compatibility pin also passed a loopback Chromium offline reload with the actual service worker, real touch movement and synthetic Folio checkpoint preservation in three runs. The six required caches were present and no request reached the server while offline. See MOBILE_WORKSHOP.md.

## Version 1.0 campaign evidence

- The FoldFarer historical chronology, action reduction and integrated campaign are in evidence/diagnostics. A new Codex session reproduced checkout and owner validation without access to earlier conversation history.
- Runegrave verified the authored room build and original regression suite. Visual Forge recorded two equivalent-output benchmarks and measured repetitive inputs. Runegrave, Dominion, Primal Knight and Hearth & Harbor simulation reports describe scripted rather than rendered play.
- The Bit Bazaar browser migration exercised real startup and restore with synthetic saves. The FoldFarer interrupted cache installation left the active shell and checkpoint intact.
- The mobile folder contains Android debug compile, package asset verification and emulator results. The platform gates document physical-device and signing requirements.
- Commerce reports show an isolated SQLite-backed integration for each pinned game, durability across process interruption and unchanged game-save hashes. Store and ad-provider acceptance remains open.
- A registry advisory snapshot reported zero known advisories for the locked Foundry Node dependencies on 2026-12-04.

## Account-independent mobile and commerce evidence

- The pinned FoldFarer shell compiled, installed and launched on Xcode 27.1 iOS Simulator. The capture workflow succeeded and preserved its evidence artifact. Windows Playwright WebKit 27.2 replayed the same pinned bridge, letter, encounter and save restore at a touch viewport. [iOS Simulator](../evidence/free-alternatives/ios-simulator.json) · [WebKit replay](../evidence/free-alternatives/foldfarer-webkit.json)
- Native Play Billing 9.1.0 returned `BILLING_UNAVAILABLE` on the AOSP emulator without Google Play. The probe started no purchase and observed zero purchase callbacks. [Play Billing receipt](../evidence/free-alternatives/play-billing-offline.json)
- The Android AdMob Next-Gen SDK displayed the public Google rewarded **Test Ad** and observed one impression, one client reward of 10 sample units, and dismissal. The fixture granted zero game entitlements. The earlier Legacy SDK returned `NO_FILL` on both attempts. [Demo receipt](../evidence/commerce/android-admob-demo.json)
- Xcode 26.6 compiled the corrected local StoreKit fixture and executed two iOS Simulator tests. Declining a pending Ask to Buy request passed. The purchase test failed two assertions because the active entitlement was absent before and after finishing. The refund and revoked eligibility assertions had no reported failures. [StoreKit run record](../evidence/commerce/storekit-local.json)
