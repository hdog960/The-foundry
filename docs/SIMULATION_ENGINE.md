# Simulation Engine qualification

```sh
node bin/foundry.mjs simulate runegrave <reviewed-checkout> first-soul 32
node bin/foundry.mjs simulate dominion <reviewed-checkout>
node bin/foundry.mjs simulate primal <reviewed-checkout>
node bin/foundry.mjs simulate hearth <reviewed-checkout> 560
node bin/foundry.mjs simulate hearth <reviewed-checkout> 9000
```

The commands require the reviewed repository origin and exact commit. Foundry copies an explicit list of committed regular source blobs into a disposable directory and reports their Git blob IDs. The Node worker has scoped filesystem reads and denies filesystem writes and child process creation. The reviewed code uses local fixtures. The Dominion harness replaces its sole transport import with the in-process mock. Run only the reviewed pins in trusted local Git checkouts.

## Runegrave combat

Foundry replays 32 seeded First Soul routes by default and checks the imported catalog against the original runtime. The combat benchmark takes up to 16 of the same seeds, uses a 420 × 260 world at 120 fixed ticks per second and compares six separately assigned relic loadouts. Each route supplies its eight actual authored chambers and a separate Rootbound Warden trial. The benchmark starts each encounter with fresh health, uses scripted movement and aim, and passes every shot through the actual projectile, collision, hostile encounter and Mortal Hearts implementations. Relics are assigned as test inputs. Reports include landed hits, enemy and player damage, healing, kills, duration in ticks, boss phase and defeated counts, per-room outcomes and a replay digest. The 20-second cutoff applies to each encounter.

The recorded run compared 864 encounters. All six tested loadouts cleared 144 of 144 under the script. The damage relic reduced aggregate encounter time from 32,598 to 24,113 ticks. The ward build healed seven half-hearts across the trials. A deliberately inactive hero replay fell to the Warden. The comparison measures the chosen script and sample. [Runegrave simulation evidence](../evidence/runegrave-simulation.json)

## Dominion multiplayer

The reviewed transport harness covers two peers, lost acknowledgments, duplicate and reordered packets, disconnect/reconnect, malformed packets and explicit resynchronization. Foundry also boots two copies of the committed game engine with the committed transport running over an in-process mock. It exercises the actual host and guest end-turn controls, drops the host's reply, reorders snapshots, delivers competing and wrong-version packets, resumes after disconnect, checks obsolete-room callbacks and compares the resulting authoritative state digest. These are offline multiplayer faults, with peer signaling, browsers, devices and real network timing outside the fixture. [Dominion simulation evidence](../evidence/dominion-multiplayer-simulation.json)

## Primal Knight economy

The pinned game cohort runs 72 earned sieges across three seeds and two spending policies. It exercises the actual Gold, Essence and Knowledge income and original prices, unaffordable and capped ranks, saved progress, duplicate reward prevention, route pacing and reloads. Across 12 attempts per cohort, the combat spending cohorts earned waves 44–45 and 121.64–124.21 minutes of game-clock combat time. The growth spending cohorts earned waves 42–43 and 113.25–116.49 minutes, and acquired all three measured economy ranks. The game-clock time is accelerated. Per-siege outcomes, costs, currencies and permanent ranks are in the report. [Primal Knight simulation evidence](../evidence/primal-economy-simulation.json)

## Hearth & Harbor long-duration progression

The original aging code passed 560 synthetic days with 20 save cycles and 120 duplicate milestone checks. The 9,000-day stress run reports the known aging failure at day 8,405, when it records a milestone without advancing the age. Day 8,405 reproduces the failure with the pinned inputs, and the accelerated test clock measures synthetic progression only. [Baseline](../evidence/hearth-aging-560.json) and [failure](../evidence/hearth-aging-9000.json)
