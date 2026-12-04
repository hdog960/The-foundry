# Portfolio compatibility

Each row passed the v1 adapter validator, capability indexer, simulation-context generator and static index.html resource check. The evidence covers the listed game revision. Source blobs, candidate classifications, capability counts and sample paths are in [the inventory](../evidence/portfolio.json).

| Game repository | Snapshot | Files | Reviewed reuse entries | Runtime architecture |
|---|---|---:|---:|---|
| Mythwrought | `9f4d86074f65a98d7bbbbf447a20805d2ddf5a6f` | 1592 | 2 | Web game with modular JavaScript and separate stage service workers. |
| Runegrave | `9a7ec72d6d83414141ff2c02aa20f22484afcb17` | 319 | 2 | TypeScript authored sources and checked-in JavaScript for the browser. |
| Fold-farer | `020caae8478deb0e8543355ae6f87d2efbe0917b` | 86 | 2 | Plain JavaScript with inline SVG scenes and a service worker. |
| Hearth-and-harbor | `91c534a86aa86b8459e991627f2dcde66e7ffa18` | 284 | 2 | Browser JavaScript with versioned systems and Node fixture regressions. |
| Vielward | `e9fb2f03c6f34c4202e555e7ed0346f84113dd20` | 235 | 2 | Static browser JavaScript with staged geometry and art regression tests. |
| The-Bit-Bazaar | `426b534372affd7e3f2ca8f0b674cb12ab7bec1c` | 475 | 3 | Versioned static JavaScript game with append-only art catalogs and historical builds. |
| aether-tactics-dominion | `a327b2c48ff2f579035de8c0aaefafab7b6fdb36` | 305 | 2 | Browser JavaScript with versioned tactical engine and network protocol. |
| Primal-Knight | `684f4233d98ee829006303b6f071daa9c82d3583` | 274 | 3 | Browser JavaScript with Python artwork preparation and seeded Node cohorts. |

Veilward also passed independent computation of its four protected asset blob IDs against its existing manifest. Runegrave's 85 source files passed the scoped foundational static checks. The Bit Bazaar's decoration and persistence hooks, Hearth's aging hook, Dominion's protocol tests and Primal Knight's progression fixtures are discovery results. The reviewed campaign exercised gameplay, browser save migration, native shell staging and representative mock commerce at the applicable pins. Mythwrought received read-only review only. [Release campaign](RELEASE_CAMPAIGN.md)

All eight clones had a clean Git status after checkout. The initial index executed no game tools. Subsequent reviewed pilot builds used isolated copies where required. A zero count in a filename-derived category is insufficient evidence to classify a capability as missing. Recovery candidates need behavioral and licensing review before extraction.
