# Street mind session

The design is `docs/game/street-mind.md`. This session builds it.

## 4 Nov 2026: the brain, step 1 (nothing waits forever), with a network slot

Kobina asked whether a neural network could drive the NPCs. I said yes for movement, and recommended rules for
decisions. Then he said "let's build the brain" and chose **rules now, with a network slot**: every decision sits
behind one function with fixed inputs and outputs, so a trained network can take over any single decision and be
compared against the rules.

### What was wrong (measured before anything changed)

- **A car stopped behind the player's car never counted as waiting.** The game's hold is `C_CAR` with nobody named
  (`lead == NONE`), and `held` needed a named lead that was itself standing. So its `jam` stayed at 0, and so did
  every car's behind it. Nobody ever lost patience. This is why "traffic stopping for him stays stopped".
- **Going round was impossible on narrow roads.** `game_round` allowed 0.75 of the other lane. A 2.5 m lane needs
  about 2.3 m of room to pass the player's car, and only 2.2 m was allowed.
- **A lane change started close behind a stopped car jammed both lanes.** Both look-aheads (`path_of`, `game_ahead`)
  kept the car at its current sideways offset all the way ahead. A car that began a change a few metres behind
  something still saw it in its way, stopped half across, and blocked both lanes. Three more faults made it worse:
  - a change takes at least 18 m, which is too long to get out from 3 m behind;
  - a car half across held behind the car ahead in the lane it was leaving;
  - the car ahead counted that half-across car as already in the free lane, so each waited on the other.
- **Pulling back toward the kerb ignored the game's obstacles.** A car that had gone round the player's car pulled
  back in beside it and stood across it.
- **A full box at a green light counted as waiting for the light**, not as getting nowhere.

### What was built

- `wasm/accra-sim/src/mind.rs`, new:
  - **Nature**: four numbers per driver, from its seed (boldness, patience, kindness, curiosity). Boldness centres
    on 0.3 (his 3/10), with 8% bold ones; okadas get +0.2 and trotros +0.12.
  - **Patience**: the rules' fixed thresholds (9 s creep, 14 s stop waiting for a gap, 40 s go regardless) are now
    each driver's own, 0.6–1.5 times the old values (`jam_k`).
  - **Decision `D_HELD`**: 12 inputs, 4 outputs, thought every 0.5 s while held. It chooses the horn (tap, two taps,
    long, by boldness: a quarter of drivers never honk early) and whether to go round, with how much of the other
    lane to take and how big a gap to accept. Only the driver right behind something stuck honks as a rule; further
    back in the queue only the bold do.
  - **Horn earshot**: none within 45 m for 2 s after another. This replaces "one horn in the city every 2.5 s".
  - **The slot**: `mind_net(d, weights, on)` swaps a network in (12→32→32→4, ReLU, 1,604 weights, 1,536
    multiply-adds, evaluated on the stack). `mind_agree` counts how often it matches the rules. `mind_record` and
    the ring record inputs and the rules' answer for training.
  - **Deadlock breaker**: follows `by` chains once a second and finds loops. Built and measured, but **off at the
    start** (`OFF_AT_START`): giving a car the go made central worse. Standing over 60 s averaged 43 with it and 36
    without, over three seeds. Real loops are rare (0.1–0.3 at a time), and patience ends them.
- `veh.rs`:
  - patience thresholds per driver;
  - box holds name the vehicle waited on (`C_BOX`), and a full box at a green counts as getting nowhere;
  - standing behind the game's car counts as held (`gheld`);
  - `shift_at` carries a lane change ahead in `path_of` and `game_ahead`;
  - a stuck change is re-planned short (5.5 m);
  - a change begun close behind a standing car is planned to clear it, sharper the closer, and none at under 2.5 m;
  - a car half across holds behind the old lane's leader only if its curve would really hit it;
  - one still physically in my lane doesn't block my move out;
  - lane changes keep clear of the game's obstacles (`game_blocks_lane`);
  - going round, when the mind has chosen it, takes its own share of the other lane and its own gap;
  - `honk_as` carries the pattern.
- `game.rs`: `game_round(i, share)` (one hunk; the game session's other hunks in that file are untouched), and
  `game_ahead` uses `shift_at`.
- Sound:
  - `sim.worker.ts`: the recorded horn plays as one shot, two shots 0.28 s apart, or three overlapping 0.3 s apart.
  - `horn.ts` and `life.ts`: the synthesised fallback plays the same patterns. Its tables are made once.
  - The event's voice is `kind + 4 * (pattern - 1)`.
- Checks:
  - `examples/mindcheck.rs` runs on a copy of the crate from before too. `blocked` puts a stopped player car 40 m
    ahead in a lane for 90 s. `city` runs 300 s at 5 places and counts standing over 20 and 60 s on a measure both
    builds share, plus loops, horns and step time. `TRACE=1` with `RUSTFLAGS="--cfg mind"` prints traces.
  - `examples/mindnet.rs` records the rules' decisions and runs with a network in their place.
  - `tools/npc/mind_train.py` trains the network with numpy.

### Measured (native, M3 Pro; before = the crate copied before any change)

| | before | after |
|---|---|---|
| Stopped player car, roads of 2+ lanes: first car got past | 2 of 6 | 6 of 6 |
| Same: queued cars got past | 0 of 72 | 23 of 57 |
| Stopped player car, one lane each way: queued cars got past | 3 of 15 | 4 of 13 (8 of 11 in an earlier run; the picks vary) |
| gamecheck, one lane each way: street car past the player's car | never | after 7.0 s, 0.49 m room, no overlap |
| Standing over 60 s, not at a light (mean of 3 seeds): central | 38.3 | 35.9 |
| Circle | 77.2 | 74.0 |
| Makola | 23.4 | 20.7 |
| Tetteh Quarshie | 11.6 | 3.5 |
| Junction | 7.1 | 0.9 |
| Vehicles in each other (simcheck, pairs a sample): central | 0.70 | 0.15 |
| Circle | 2.81 | 2.77 |
| Makola | 0.41 | 0.27 |
| Horns a minute (camera 40 m up, 600 m radius) | 0.6–5.3 | 17–61 |
| Step, Circle, 700 vehicles + 600 people (median of 3 × 90 s, interleaved) | 0.540 ms | 0.550 ms (+0.010) |
| Module (wasm-opt) | 345 KB | 358 KB |

The network copying the rules (`mindnet`): trained on 549,739 recorded decisions, 366,317 of them distinct. On held-out
decisions it made the same choice 99.6% of the time. Run in the sim on seeds it never saw: the same choice 99.6% of the
time, standing over 60 s 30.4 against the rules' 30.8, step +0.014 ms.

```
Perf: street mind step 1 (wasm/accra-sim mind.rs + veh.rs hooks)
Scales with: vehicles held up (a decision every 0.5 s each); the vehicle cap of each preset
Worker: 0.540 -> 0.550 ms a step (+0.010, +2%), Circle, 700 vehicles + 600 people, native, median of 3 x 90 s interleaved
Main thread: unchanged (no new per-frame work; horn patterns are 1-3 bus shots per horn event)
Draws / triangles / GPU MB: unchanged. Download: +13 KB wasm (345 -> 358 KB)
Per preset: the same on all four (gameplay, by the design); cost bounded by each preset's vehicle cap
Bench flight: not run. Playwright's Chromium is not installed on this machine (tools/lib.mjs launch fails), so
  lifeprof/jamprof could not run; the in-app pane drew the game at 1.2 fps, which says nothing about frame cost
Not measured: in-game frame A/B; the worker in a browser
```

## 4 Nov 2026, evening: the flash-through ("Yes, build it")

Oncoming drivers let a stuck queue through and flash it on, on roads of one lane each way.

- **The request.** A driver who has chosen to go round something of the game's in its lane posts a request, and keeps
  posting it while it waits and while it goes round (`ask_through`). The request names the oncoming direction and a
  stop point 14 m beyond the far end of what is stuck (`game_far_end`), so there is room to get back in. There are
  32 slots, each lasting 1 s unless asked again. The queue behind shares one request.
- **The decision, `D_YIELD`.** It is a second slot, recorded like `D_HELD`. The first oncoming driver coming to the
  stop point decides once a request (`yield_hold`), on its own road or the next one: roads are cut into short pieces,
  and on its own road alone it was usually too close to stop. The rules: it must be able to stop at 2.5 m/s² or less,
  and `kindness + 0.3 × (wait / 20 s, up to 1) − 0.25 × boldness > 0.5`. That is about 4 in 10 at first and 7 in 10
  after 20 s (unit test). It holds at the point while the queue asks, for 15 s at most, and flashes every 3 s.
- **The passing check sees it.** `oncoming_clear` treats a stopped driver letting a queue through, and everyone
  behind it, as not coming.
- **Bugs found on the way:**
  - **`game_round` measured from the wrong end of the road.** For a vehicle driving an edge in reverse, it took the
    centre line at `at(e, s)`, the mirrored point. On a curve the player's car came out 77 m to the side, so nobody
    could go round it. It now uses `at_de`. My `game_far_end` and `game_blocks_lane` had copied the mistake.
  - **`game_round` only passed on the left.** It now passes on the kerb side, onto the verge a little, when the
    obstacle sits left of the vehicle's middle. A player's car parked across the centre line, a few centimetres
    into the lane, held a queue for good.
  - **A long wait now takes up to 1.2 of the other lane.** A lorry or bus on a road of 2.5 m lanes needs that to
    get by at all.

Measured (native; `BUSY=1` picks the one-lane road with the most coming the other way just now):

| | before this round | now |
|---|---|---|
| Busy one-lane roads, 4 seeds: first car got past | 5 of 11 | 9 of 11 |
| Busy one-lane roads, 4 seeds: longest still waiting | 82–83 s | 0–25 s |

Most of that gain is the direction fix. The flash-through alone, on and off on the same build (`OFF=1` against
`OFF=5`), over ten seeds on busy one-lane roads: 13 stops and 51 flashes. 33 of 46 queued cars got past with it and 32
of 46 without; the first car got past in 18 of 24 both ways. Where it mattered, the first car went at 23.2 s against
27.7 s, and at 44.6 s against 45.7 s. In the trace the road turns clear the moment the oncoming driver stops, and the
car goes about 4 s sooner. Most queues that stay stuck have no room at all: a 3.4 m road with the player's car across
it at an angle, which only turning round would solve.

City (no player's car, so no requests): identical to step 1. Step time at Circle, interleaved, on a loaded machine
(load average 8): 0.584 → 0.593 ms (+0.009). gamecheck with 16 obstacles: 0.516 → 0.523 ms (+0.007). simcheck, cars
in each other at central: 0.16 pairs a sample. Module: 358 → 365 KB.

## 4 Nov 2026, late: the flash drawn ("Yes, draw them")

- **Pulses.** `mind::flashing(since)` gives two pulses, 0.25 s on, 0.2 s off, 0.25 s on, from `flash_t`. It is set
  when a driver stops to let a queue through, and every 3 s while it waits.
- **The record.** `out.rs` adds 0.25 to the vehicle's flag word (o[9]) while it is lit. There was no free bit: brake,
  taxi and lamps take bits 0–2, the model bits 3–8 (read mod 64), and the game's panel slot everything from 512
  (`draw.ts`, `materials.ts` `floor(lM.y / 512)`). Every reader takes the word's whole bits (mod 8, by 8, by 512),
  so none of them sees the fraction. The life texture is RGBA32F read with `texelFetch`, so it stays exact.
- **The vehicle shader** (`materials.ts`, part 7, the head lamps): `flash = fract(lM.y) > 0.125`. The glow is 14 by
  day and 24 at night, against 7 at night normally.
- **The night light pass** (`headlights.ts`): while a car flashes, its light on the road doubles and its beam in the
  air is half again as strong.
- **Look-dev.** `ACCRA_FLASH_ALL=1 npm run wasm -- sim` makes every vehicle flash every 2 s (`mind::FLASH_ALL`, an
  `option_env!` folded away otherwise). Rebuild without it afterwards; the live build is the plain one.
- **Seen in the game** (browser pane, High, Independence Avenue). By day a flashing car's head lamps light white; at
  night the road ahead of it lights twice as bright. The pane must be shown before the page loads, or sent a
  `resize`: loaded hidden, its canvas stays 1×1 and screenshots are black.

```
Perf: the flash drawn
Scales with: vehicles drawn (one comparison and one fract a vertex of the near and middle levels, in shaders that
  already run); the night pass's lamps (its cap, Quality.lifeHeadlightMax)
GPU: no new draw, pass, texture or program (the same variants and cache keys); one more ternary a vertex
Main thread: one float read a selected lamp a snapshot (headlights.ts, at night only)
Worker: one comparison a written vehicle record; step at Circle 0.592 -> 0.601 ms against the before copy (the +0.01
  since step 1; this round adds nothing measurable)
Download: wasm 365 KB (unchanged)
Per preset: the same everywhere the lamps are drawn; the night pass's part only where it runs (High, Ultra)
Bench flight / in-game frame A/B: not run (no Playwright Chromium here; the pane draws at about 3 fps)
```

### Open

- **The flash is drawn by the head lamps only.** At a distance by day it is modest. If Kobina wants it to read from
  further away, a short flare sprite on the lens is the next step (one instanced draw, near vehicles only). Drawing them needs
  a bit in the vehicle record (`out.rs` o[9]: brake, taxi and night use bits 0–2, the model starts at bit 3) and the
  headlights shader (the looks session's).
- **Turning round** when nothing can get by (a narrow road blocked across) is not built. Out of sight, those
  vehicles are still taken away after 25 s.
- **Horns are up about tenfold.** His call: the knobs are `EAR_R`, `HORN_GAP` and the boldness thresholds in
  `held_rules`.
- Steps 2 to 6 of the design (incidents and noticing, people's minds, look-at and gestures, the situations table).
- **Uncommitted.** The shared files have other sessions' hunks: `game.rs` (the game session; mine are now `game_round`
  with the direction fix, the share and the kerb-side pass, and `game_ahead`'s `shift_at`), `sim.worker.ts`,
  `life.ts` and the rebuilt `src/wasm/sim`. Commit through a temporary index with only these hunks, and build the
  wasm from the staged Rust.

## 5 Nov 2026: committed

Kobina: "Yes, commit it". Committed as 51461d7 through a temporary index: this session's whole files, and only its
hunks of game.rs (game_ahead's shift_at, game_round's share, direction and kerb-side pass), sim.worker.ts (horn
patterns), life.ts (the horn's pattern) and materials.ts (the flash). The game session's hunks in those files stay in
the working tree. src/wasm/sim in the commit was built from the staged Rust in a scratch export; there `cargo test`
passed (4), every example built (and mindcheck with `--cfg mind`), `tsc --noEmit` passed, and mindcheck blocked ran.
The working tree's src/wasm/sim is still the build of the whole working tree, which the game runs.
