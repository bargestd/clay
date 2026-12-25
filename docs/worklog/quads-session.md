# Quad bikes on the beaches (22 Dec 2026)

Kobina wants quad bikes on Labadi and Laboma beaches: ridden along the sand, standing for hire, and drivable in the game
(`?game=1`). Uncommitted when written.

## What there is

- **The quad** (`tools/npc/quad.py`, `tools/npc/quadlod.mjs`): "Quad Bike 3d" by Tech developers (CC BY 4.0), a copy of
  the file in `models/quad_bike_3d.glb` (git-ignored; the one in Documents is untouched). 2.08 x 1.03 x 1.05 m, slot 43 of
  the vehicle pack, role `quad`, traffic weight 0 (never in the traffic, never a taxi). Wheels turn and steer, the bars turn
  on their column, head and tail lamps, paint through the street's paint (red, blue, yellow, green, black).
- **Riders** (`src/npc/rider.ts`): two of Adam's people, a man and a woman, each in one of their own outfits, posed astride
  by `tools/npc/quadpose.mjs` (`public/data/v1/npc/riders.bin`, 12,320 bytes: seven turns of the bars, two blended).
- **Riding** (`wasm/accra-sim/src/rides.rs`): out along a track and back beside it, 10 to 30 km/h, slower in bends, round
  people, things and each other, or stopping for them.
- **The player's**: F by one for hire gets on it (a ridden one is not there to take). `ROLE_QUAD` in
  `wasm/accra-phys/src/vehicle.rs`: 330 kg, four wheels on raycast springs, less grip and more roll on sand. A ridden quad
  driven into throws its rider, a man or a woman as they rode.

## The data: `public/data/v1/beach-rides.json`

Local metres (x east, y north). `rides`: `id`, `kind` (`quad`; `horse` is free for the animals session: the quads' loader
reads only its own kind), `loop` (`back`: out and back), `count` (riders asked for), `speed` [least, most] km/h, `width` of
the track in m, `path` [[x, y], ...]. `parked`: `id`, `kind`, `x`, `y`, `heading` (compass degrees), `colour` (red, blue,
yellow, green, black). A preset's number (`beachRides`) is dealt over the rides in the file's order.
Tracks: Labadi east and west of the packed umbrellas (they leave no way through between), and Laboma; laid on the dry and
wet sand clear of the sea and of everything solid. The Labadi row was first at (8975, -5262), which is the beach bar's
wooden deck: it stands at (8972, -5270.5) instead.

## The thin wrapper round Adam (nothing of a person made here)

`rider.ts` over `driver.ts` (as the drivers'): the people's own material and Adam's outfit levels, with (1) a person's
record made from the quad's record, (2) the baked pose in place of a clip, (3) the street's own hair cards and material with
the head bone read from that pose. Hairstyles 3 (360 waves) and 9 (high bun). A rider thrown in the game is the drivers' man or
woman (as the okada's is), so their clothes change as they come off.

## Perf: beach quads

- Scales with: riders within reach of the camera, capped by `beachRides`: Low 2, Medium 4, High 6, Ultra 8. 0: nothing
  fetched, made, stepped or drawn. No quad in view: no draws.
- (25 Dec 2026: the quad's levels made again with Kobina's remesher, 11,999 / 4,180 / 1,268: `craft-models-session.md`.)
- Triangles: quad 14,925 near (High and Ultra, within 30 m), 3,323 middle, 1,328 far. Rider about 6,100, 1,600, 450; hair cards
  2,212 (man) on the near and middle levels.
- Counted in the game, 6 m from a rider at Labadi with the row for hire in view (main view, and the near
  quad's and the riders' shadow groups once; the shadows of quads at the middle and far levels, up to 2 more draws of 1,328 a
  quad, and further passes are not in it): Low 4 draws, 11,109 triangles; Medium 4, 12,437; High 8, 31,149; Ultra 8, 35,366.
- Draws: one a level in view for the quads (3 at most), one a sex a level for riders (6 at most), one a sex for hair, and
  the shadow draws where the preset has them.
- Pack: vehicles.bin 4,750,500 -> 4,898,248; vehicles0c.bin 19,006,756 -> 19,399,068; vehicles0g.bin 15,882,252 ->
  16,274,564; vehicles.json 64,366 -> 65,231; vehicles_atlas.webp 128,042 -> 141,922; riders.bin 12,320 new. The near file has no
  5 mm saving (the reduction found nothing to take). The quad's bytes in the vehicle pack are there with it off too.
- Simulation step, native: 62.4 -> 72.8 us in one run, 62.5 -> 65.6 us in a later one (medians of 5 x 6,000 steps, a loaded
  machine). Physics step ridden: 3 to 4 us.
- **Not measured: frame time on any preset** (the main session takes those).

## Checks

- `cd wasm/accra-sim && cargo run --release --example ridecheck -- <traffic.raw>`: speeds, turns, jumps, standing still, running
  into people or each other, the camera away and back, taken by the game.
- `cd wasm/accra-phys && cargo run --release --example quad`: rest, mount, pace, brakes, full lock, hands and feet, dismount;
  for hire taken and ridden not; the rider thrown as a man or a woman.
- `cargo test` in accra-phys does not build: `examples/draincut.rs` (older, not this session's) is out of date with
  `Statics::mesh`. `cargo test --lib` passes.

## Backups

The five vehicle pack files as they were: `pipeline/cache/quads-backup/`.

## Still wrong, or open

- Fingers do not close round the grips: the street's bodies have no finger bones.
- The woman's vest gapes at the shoulders and the man's sleeves stand open, seen close (Adam's street outfits in this pose).
- No vehicle of the game mode's casts a shadow, so the player's quad has none.
- ~~The far level's racks come apart into slats seen close; it is drawn only past 30 m.~~ They hold together since 25 Dec 2026.
- Hairstyle 5 (braided top fade) has an empty crown in its scalp map: anyone of the street's wearing it is bald on top
  wherever the cards are not drawn. In the hair pack, not touched here.
- Quads do not know of the animals session's horses.
- Ridden quads leave no tracks in the sand (the player's does).

## TypeScript left, and why

`src/npc/rider.ts`, `assets.ts`, `life.ts`, `driver.ts`, `src/game/draw.ts`, `sound.ts`, the two workers: fetches, three.js
geometry and materials, GLSL text, and handing the tracks and tables to wasm. `tools/npc/quadlod.mjs` and `quadpose.mjs` run
offline.
