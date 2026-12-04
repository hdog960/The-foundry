# Defect register

The release-wide tests and reviewed fixtures have no known unresolved P0, P1 or P2 defect in mandatory toolkit functionality. The remaining game-owned observations are tracked against their source revisions.

| ID | Observation and root cause | Repair and retest |
|---|---|---|
| F-01 | Handoff generation failed because diff-tree rejected a combined short option | Split arguments; checkpoint and live resume passed |
| F-02 | Review identified ambiguous Git root selection and inherited environment routing | Require the worktree root, isolate Git variables; subdirectory and redirected-environment regressions pass |
| F-03 | A sidecar could be attributed to an unverifiable origin; native JSON errors could echo input | Reject unsupported origin, redact JSON parse errors; boundary regressions pass |
| F-04 | Windows CRLF normalization could hide a real byte change | Compare raw tracked bytes; CRLF regression passes; clean clone uses explicit LF policy |
| F-05 | Remote lookup created a stale-check window | Re-read local branch, commit, origin and tracked state after remote verification |
| F-06 | Runegrave familyArt and landmarkArt appeared to form a runtime cycle because one import only supplied a type | Keep type-only reference validation and exclude the edge from runtime cycles; regression and Runegrave pilot pass |
| F-07 | Toolkit exit status depended on game deployment prerequisites | Toolkit status derives from the accepted phases, suite, clean checkout and exact campaign. The report retains game deployment evidence. |
| F-08 | Local StoreKit recovery assertions failed after an injected test transaction | The fixture uses a verified app purchase, separate decline and purchase products, and bounded entitlement reads. Both native tests passed. [Run record](../evidence/commerce/storekit-local.json) |

Use P0 for critical, P1 for major, P2 for meaningful and P3 for minor impact. New records need the exact project commit, reproduction, expected and actual behavior, root cause when known, fix, regression and retest. Keep warning candidates separate until reproduced.

## D-01 historical FoldFarer second-thumb ACT failure

Confirmed at 048de9b39048c506fd26050553718db346e12bf1 and repaired by the game owner at 335b9765e50da6e0f9033cdf89c91924eaa5ec0d. A Chromium touch-down replay failed three times before the repair and passed three times after it. See BROWSER_REPLAY.md and evidence/foldfarer-act/runs.json.

## Open game observations

| ID | Game revision | Severity | Reproduction and ownership |
|---|---|---|---|
| D-02 | FoldFarer 020caae8478deb0e8543355ae6f87d2efbe0917b | P2 candidate | Chromium measured the journal button at 29 × 29 CSS pixels in four phone profiles. The 30 px floor comes from existing QA and Foundry extended it to the journal action. See evidence/mobile/foldfarer-layout.json. Game-owner triage remains open. |
| D-03 | Hearth & Harbor 91c534a86aa86b8459e991627f2dcde66e7ffa18 | P3 | From day 1 with aging enabled, run the reviewed synthetic household scenario to day 8,405. The game returns one new milestone even though no resident advances beyond 300 years. The cap reduces the increment to zero while the branch still records the milestone. See evidence/hearth-aging-9000.json. Game-owner repair remains open. |

## Additional game-owned observations

| ID | Scope | Severity | Evidence |
|---|---|---|---|
| D-04 | The Bit Bazaar v0.49 historical HTML | P2 candidate | Historical page script order causes an uncaught decoration registration error. The v0.62 pin passed the Chromium migration and restore pilot without errors. |
| D-05 | Pinned FoldFarer Android emulator portrait orientation | P3 | The portrait rotation prompt says iPhone on Android. The emulator otherwise reached the offline start, played movement and restored the save after native process termination. |
