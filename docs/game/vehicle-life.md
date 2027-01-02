# A vehicle's life: fuel, health, fire, dirt, rust, alarms, repair

1 Jan 2027. Kobina's nine points for the vehicles, and the one record they all meet in. Each part is built by one builder at a time; this page is
the agreement between them. Change it here first, then in the code.

**What he asked for**, in his words: "radio"; "fuel gauge and a need to refill"; "crashes ruin the vehicles to some extent but they're still
usable. some heavy crashes that should bend a wheel don't … nice if tyres come off in some crashes and the brake disk grinds the ground. some level of crashes
should cause the vehicle to smoke a bit from the engine side and explode after some more damage. explosions should look real. destroying+burning the car and
leaving soot around … chain explosions. high aging should cause exhaust fumes. explosions should be able to set off some anti theft alarms"; "the bonnet
should be able to come off in some situations"; "repainting"; "dirt accumulation"; "rusting and aging"; "anti theft alarms".

**His choices** (1 Jan 2027): refuelling, repair and respray happen at **places**, free for now. The radio plays songs we find, and a player can load their own
in the game's settings. Nothing is downloaded before he has seen the list.

## The record

`wasm/accra-phys/src/health.rs` owns it: 24 numbers a vehicle, by slot, at `HEALTH_OFF` (`layout.rs`, `src/game/shared.ts` `HL`). Only the physics writes it. The
page reads it once a snapshot. What the page wants changed it asks for with a message (below).

| Number | Meaning | Read by |
|---|---|---|
| body | 1 whole .. 0 a wreck | meter, screens |
| engine | 1 .. 0. Below 0.55 steam, below 0.35 dark smoke, below 0.12 it burns | sound, smoke |
| fuel, tank | share of the tank; litres it holds (0: it burns none: bicycle, canoe with a paddle; an electric car's is its battery) | meter, screens |
| fire | 0 .. 1 | fire, light, sound |
| burnt | 0 .. 1, grows while it burns; 1 after an explosion | paint |
| smoke | 0 .. 1 from the engine | smoke |
| alarm | seconds left | horn, indicators |
| wheels | three bits a wheel: 1 flat, 2 bent, 4 gone | draw, sound |
| off | 1 bonnet gone, 2 boot gone | draw |
| dirt, mud | how dirty; how much of it is wet earth | paint |
| age, rust | 0 new .. 1 worn out; 0 .. 1 | paint, fumes |
| paint, finish | its respray (packed as the record's own paint; 0: as it came); 0 as it came, 1 solid, 2 metallic, 3 pearl, 4 matt | paint |
| fumes | 0 .. 1 smoke at its exhaust | smoke |
| fuse | seconds to its explosion, -1 none | |
| bend | four wheels: how far each leans out of true (rad) | draw |
| grind | 0 .. 1: bare metal on the road now | sparks, sound |
| km | driven since it was taken | |

## Events (physics → page), each 8 numbers: the kind, then

Places are three.js's as every event's are: x east, y up, z **south**. The game worker posts each to the page as the message beside it (`src/game/shared.ts` `GameResponse`).

| Event | Numbers | Message |
|---|---|---|
| `EV_BLAST` 27 | slot, x, y, z, strength (1 a car's), fuel left (0 .. 1), chain's number (0 the first) | `blast`, with `walls`: what stands near it for the soot, eight times (how far or -1, its way out nx, nz), way i being i eighths of a turn from east towards south |
| `EV_WHEEL` 28 | slot, wheel, what (1 burst, 2 bent, 3 came off), x, y, z | `wheel` |
| `EV_LID_OFF` 29 | slot, lid (0 bonnet, 1 boot), x, y, z | `lidOff` |
| `EV_ALARM` 30 | slot (-1: one of the street's), x, y, z, seconds, kind (0 horn, 1 siren) | `alarm` |
| `EV_CATCH` 31 | slot, x, y, z: it caught fire | `caught` |
| `EV_SPARK` 32 | slot, x, y, z, way x, way z, how hard: some ten a second while it slides | `spark` |

`EV_BREAK` (6) has the slot -1 where an explosion, and no vehicle, knocked the thing loose.

## Loose parts

A wheel or a lid that came off is a loose body, in the boxes' records as the mirror is (`props.rs`, `src/game/shared.ts` `LOOSE`): kind 5 a mirror, **6 a wheel, 7 a lid**; its size holds the
vehicle's slot, its variant the model, its `more` which one (a wheel 0 front left, 1 front right, 2 rear left, 3 rear right; a lid 0 bonnet, 1 boot). A wheel's axle is the body's own z. A
lid's middle is half way from its hinge to its free edge as it lies shut. Drawn by the page with the vehicle's own part.

Each begins clear of its own vehicle's hull (`health.rs` `clear_by`): a wheel out along its axle, pushed on out with its top tipping over; the bonnet up and back to one side; the boot up and
behind, or straight behind where it stands upright. One that comes to rest on its vehicle or against it is pushed off it (`parts_off`), and one left standing on its edge tips over.

## After a blast

The tyres still on burn off (the flat bit, ridden on the rims), nothing drives, and the panels are bowed out 4 to 10 cm, most by the engine and the tank (`damage.rs` `bow`, sent as a dent is).
Whoever is in it is hurt as by a car at 86 km/h: the player is thrown out and lies about seven seconds (never killed: `injury.rs`), a driver or a rider of the street's is killed, and so is
anybody within `hl.kill` of it.

## Rain

`IN.rain` (25), 0 .. 1: how hard it rains on the vehicles. The page writes it with the rest of the input; the physics runs the dust off by it. 0 until it does.

## Messages (page → game worker → physics)

`{ type: 'service', slot, what, value?, value2? }`: `fuel` (value: litres to add), `repair` (all of it), `wash`, `tyres`, `paint` (value: packed colour,
value2: finish), `age` (value 0 .. 1, for the editor and tests), `hurt` (value: how much, tests), `blow` (tests).

Also, for tests, the editor and scripts: `wheel` (value: which; value2: 1 burst, 2 bent, 3 off), `fire` (value: seconds of fuse, 0 its own), `alarm` (value: seconds until it goes), `lock`
(its owner's key: a ringing alarm stops), `dirt` (value 0 .. 1; value2: of it mud), `lid` (value: 0 bonnet, 1 boot, torn off). Their order in `SERVICE` (`shared.ts`) is `SERVICES` in
`health.rs`.

## What belongs to whom (1 Jan 2027, while it is built)

One writer a file. Nobody else edits it; what they need in it they write at the end of their report, as the exact lines and where.

| Builder | Files |
|---|---|
| **Physics** | `wasm/accra-phys/**`, `src/wasm/phys/**`, `src/game/shared.ts`, `src/workers/game.worker.ts`, `src/game/playground.ts`, `src/game/pgProtocol.ts`, the crash playground's panel, `wasm/accra-sim/src/{park,game}.rs` for the street's alarms |
| **Fire and smoke** | `src/game/blaze.ts`, `wasm/accra-ground/src/blaze.rs` (and its line in `lib.rs`), `src/wasm/ground/**`, `playground/fire.html`, `src/playground/fire.tsx` |
| **Radio** | `src/sound/radio/**`, `src/game/kit/settings.ts` (its rows), the settings panel's page for songs, `tools/sound/radio.mjs`, `playground/radio.html`, `src/playground/radio.tsx`, `src/workers/instruments.ts`, `src/ui/instruments.ts`, `src/ui/minimapWire.ts` |
| **Places** | `src/services/**`, `tools/services/**`, `public/data/v1/services.json`, `playground/services.html`, `src/playground/services.tsx` |
| **Main session** | `src/npc/**`, `src/game/{draw,game,input,sound,held}.ts`, `src/render/**`, `src/main.ts`, `src/style.css`, `src/core/quality.ts`, the editor, every other file |

Rules for all: CLAUDE.md as a whole. Load `perf-gate` first (and the skill it names for the work), `look-check` before saying a thing looks right. Commit
nothing. Leave other sessions' changes alone. Loops are Rust. Every look in this page's playground is the module the game imports. Off means zero. No picture
or recording is downloaded. A working copy of a build goes in the scratch folder, never in the tree. The machine has 16 GB of disk left: no second copy of `public/data`, no new
`node_modules`, one cargo target folder a builder at most.

## How old and how dirty a car is before anybody touches it

The street's cars have no record: their looks are worked out from their paint number and model, in the shader (`src/npc/wear.ts`) and in the physics alike, so a car is the same car once it is
taken over. `paint` is the packed colour it came with (never the respray), `model` its slot, all in `f32`, `fract(x) = x - floor(x)`:

```
h  = fract(paint * 0.00009173 + model * 0.618)
d  = fract(paint * 0.0000513  + model * 0.377)
age   private:  h < 0.2 ? 0.55 + 1.5 * (0.2 - h) : 0.05 + 0.5625 * (h - 0.2)
      taxi:     0.3 + 0.5 * h          trotro, lorry, bus (roles 4, 5, 6): 0.35 + 0.6 * h
      police, ambulance, fire engine, a motorbike of theirs: 0.1 + 0.2 * h
dirt  private:  0.015 + 0.3 * d * d * d     taxi: 0.05 + 0.25 * d * d      trotro, lorry, bus: 0.1 + 0.42 * d * d      police and the like: 0.05 + 0.15 * d
rust  = clamp((age - 0.5) * 1.1, 0, 1) * (0.4 + 0.6 * d)
mud   = 0
```
