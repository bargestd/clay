# Animals session

Started 22 Dec 2026, a side session of the beach session. Kobina: "I also want horses and horse riders at the beach ...
additionally I want the following animals in the engine and in the game world eventually: 6 dog species in Ghana
(including poodles and bulldogs, german sheperd), 2 kinds of horses, 2 domestic cats, cattle (3 types, one young), west
African dwarf goat, chicken (hen, cock or rooster), dove. do research and let's download some. not draw ours. I want
them preferably rigged. Remember this is for a AAA game. rust/wasm."

## Placements: the format (settled 22 Dec 2026, version 1)

The one list every placed animal comes from. A file is `{ "v": 1, "animals": [ ... ] }`; the same records are taken at
run time by `animals.add(records)` (which gives back a handle to remove them by). Files read by the game:
`public/data/v1/animals/<anything>.json`, named in `public/data/v1/animals/index.json` (`{ "v": 1, "files": [...] }`),
so each session keeps a file of its own (the beaches: `beach.json`).

Map metres: `x` east, `y` north, as every pack. `heading` in degrees clockwise from north. Height is never given: an
animal stands on the ground (or the deck) under it.

| Field | Values | Default |
|---|---|---|
| `id` | text, unique in its file; the seed of its size, pace and habits | required |
| `kind` | `horse`, `dog`, `cat`, `cattle`, `goat`, `hen`, `cock`, `chick`, `dove` | required |
| `coat` | horse `bay` `pinto` `darkbay` `roan` `white` `black`; dog `village` `shepherd` `poodle` `bulldog` `rottweiler` `boxer` ...; the full list is the pack's (`animals.json`, `coats`). One not in the pack is drawn as the kind's first, with one console warning | the kind's first |
| `x`, `y`, `heading` | where it is at the start | required, heading 0 |
| `do` | `stand`, `graze`, `lie`, `wander`, `path`, `led`, `tethered` | `stand` |
| `area` | `wander`: `[[x, y], ...]` a closed outline, or `{ "r": metres }` round its place | `{ "r": 6 }` |
| `path` | `path` and `led`: `[[x, y], ...]` | required for those |
| `loop` | the path: `"loop"` (last to first), `"back"` (there and back), `"once"` | `"back"` |
| `gait` | `walk`, `trot`, `canter`: the fastest it goes on a path or wandering; a corner slows it | `walk` |
| `tether` | `tethered`: metres of rope, from a peg at x, y | 4 |
| `tack` | horse: `none`, `halter`, `saddle` (saddle, cloth, girth, bridle, reins) | `saddle` when ridden, else `none` |
| `cloth` | the saddle cloth's colour, `#rrggbb` | `#e0ad1c` (the pinto's yellow) |
| `tail`, `mane` | a dyed tail or mane, `#rrggbb` (the white horse's yellow tail) | the coat's own |
| `rider` | `true`, or `{ "dna": <a HumanDNA>, "outfit": <uniform or set id> }` | none |
| `handler` | `led`: `true` (yellow bib), or as `rider` | `true` when `led` |
| `size` | 0.8 to 1.2 of the coat's own height | by the id, 0.95 to 1.05 |

```json
{ "v": 1, "animals": [
  { "id": "labadi-pinto", "kind": "horse", "coat": "pinto", "x": 5210.5, "y": -1830.0, "heading": 80,
    "do": "led", "path": [[5210.5, -1830], [5290, -1816]], "loop": "back", "tack": "saddle", "cloth": "#e8c21a", "rider": true, "handler": true },
  { "id": "labadi-white", "kind": "horse", "coat": "white", "x": 5230, "y": -1822, "heading": 200, "tail": "#e8c21a", "tack": "saddle" },
  { "id": "labadi-dog", "kind": "dog", "coat": "village", "x": 5240, "y": -1818, "do": "wander", "area": { "r": 15 } }
] }
```

Riders and handlers are Adam's people (CLAUDE.md); this list only says that there is one, and who.

## What is in (22 Dec 2026)

Twenty-five models, all CC BY downloads (credits: ATTRIBUTION.md, "Animals"), each through Kobina's remesher in triangle
mode at four levels, rigged on one skeleton layout and moved by `wasm/accra-animals`:

| Asked | In | Missing |
|---|---|---|
| 6 dogs incl. poodle, bulldog, German shepherd | `shepherd` `rottweiler` `labrador` `boxer` `jackrussell` `bulldog` (a puppy's model) `poodle` `village` | |
| 2 kinds of horse | `chestnut`, and a draft horse, coats `bay` `darkbay` `white` `roan` `black` `pinto` (the pinto blended from its bay and white) | a real pinto |
| 2 cats | `ginger` `brown` | |
| 3 cattle, one young | `red` `black` `pied`, `white` (the black one's coat recoloured to a zebu's cream), and `calf` | |
| West African dwarf goat | `brown` `black` (recoloured): a horned goat at a dwarf's size | a true dwarf goat |
| hen, cock | two hens, a cock, a chick | |
| dove | `white` `grey`, each with its own flying model | |

The exact coat names are the pack's (`animals.json`).

- **Pipeline** `tools/animals/`: `models.json` -> `extract.py` (Blender) -> `grid.py` (views to read joints from) ->
  `joints.json` -> `rig.py` (Blender's bone heat) -> `tosrc.py` -> `remesh/` (his remesher, `wasm/remesh-core`) ->
  `pack.py <repo>` (weights back, hair, coats, KTX2) -> `node tools/build-wasm.mjs animals`. Raw downloads stay in
  `pipeline/cache/animals/` (not in git). Tack: `tack.py`; the riders' poses: `ridepose.mjs`.
- **Run time**: `wasm/accra-animals` in a worker of its own (mind, gaits, feet on the ground, poses, levels, riders);
  `src/animals/animals.ts` gives its lists to the GPU, `riders.ts` draws the riders and handlers with Adam's street
  pack and stock materials. Pack, worker and riders are fetched only within 1.5 km of a placement file's animals.
- **`Quality`**: `animals` `animalReach` `animalDetail` `animalTex` `animalShadow` `animalRiders`.
- **TypeScript left**: the worker's messages, three.js objects, fetches, the records packed into numbers once at load
  (`wire.ts`, `animals.ts`), the riders' animation texture re-ordered once (`riders.ts`). A loop over a pack at load is
  the one piece that could still go to Rust.

## Checks

- `cargo test` (feet's slip, heads to the ground): passes. Slip a frame, walk/trot: horse 0.4/0.3 mm, dogs about 1/3,
  cattle_black 0.3/0.7, cattle_pied 1.6/4.2, goat 0.7/1.6, cattle_red 15/15 (its legs stand too straight), brown cat 5/13.
- Outline against the source, the worst of side, front and top, % of the outline's area: the eight later models and the
  brown cat and hens: level 0 at most 0.9, level 1 at most 1.4, level 2 at most 3.7, level 3 at most 11.5 (the orange
  cat; the rest under 9). The horse, dogs, cock and dove measured before: 0.9, 1.7, about 5, about 16.
- Fixed while looking: lying hoofed animals had the rump in the air; a flying bird's shadow hung in the sky.
- Seen in the game (High): the full ring round Labadi's led and standing pintos, the other kinds put down by hand on
  the sand (day, seven views), both Laboma horses from two sides, the waiting horses at night. The waiting horses also on
  Low and Ultra. Playground: every kind standing, lying or walking, the goats, cattle and dogs on a slope, both doves flying.
  Not seen: Medium; the male rider close up; the pack's last build (the white horse's new coat) on the white horses in the game.
- White coats (cow, horse) looked like plaster and the black goat like a silhouette: eyes, muzzle, horns and hooves are
  now kept from the model or coloured by their place on the body (`pack.py`: `fulani`, `grey`, `blackgoat`).
- **Frame cost** (22 Dec 2026, `node tools/animals/prof.mjs --url=http://127.0.0.1:5271/`; Apple M3 Pro, Chromium uncapped,
  1920x1080, Low 412x915 at 2.625; animals hidden and shown in turns, 7 rounds, frozen while measured; "near" is eye level
  at Labadi's horses, "beach" 6 m up and further off; Low and Medium are mean frame times over 480 frames, High and Ultra
  medians over 240):

  | Preset | near, hidden -> shown | beach, hidden -> shown | one more drawing, near | draws, triangles near | reference, start and end |
  |---|---|---|---|---|---|
  | Low | 1.53 -> 1.58 (+0.05) | 1.55 -> 1.57 (+0.02) | 0.033 | +6, +22.5 k | 2.03, 2.09 |
  | Medium | 5.87 -> 5.94 (+0.07) | 5.22 -> 5.25 (+0.03) | 0.061 | +7, +21.1 k | 4.80, 4.95 |
  | High | 14.79 -> 15.02 (+0.22) | 12.58 -> 12.51 (-0.06) | 0.134 | +6, +38.8 k | 11.95, 11.94 |
  | Ultra | 28.43 -> 28.53 (+0.10) | 22.87 -> 23.07 (+0.20) | 0.179 | +3, +62.9 k | 22.28, 22.19 |

  Differences under about 0.3 ms are near the noise; "one more drawing" (8 extra, divided by 8) is the steadier figure. No
  `Quality` value was changed. Low's medians are not to be read: its frames come in short and long pairs (0.4 to 2.8 ms).
  Earlier runs the same night were thrown away: the page took minutes to settle (the script now waits for four agreeing
  readings). **The beach itself is over the 120 fps target on High and misses 60 on Ultra with the animals hidden.**
  Not measured: a scene at the presets' caps (only Labadi's horses were there), the worker's time, GPU memory, moving
  animals, the bench flight and its gate, any other hardware.

## The last four, 22 Dec 2026 (later)

Village dog, calf, chestnut horse and poodle, downloaded with Kobina's own Sketchfab sign-in. The first poodle (a show clip) was
the wrong kind; Kobina's picture is a small white one in a puppy cut. No free model of that exists, so `tools/animals/poodle.py`
brings a Shih Tzu to its build, and `pack.py` lays curls on it (`tufts`, `locks`: 16 painted locks, a picture layer of their
own, vertex part code -1). Eyeballs and noses that shine: `wet` in `models.json`, part codes -2 and -3 (poodle, calf only).

- Triangles a level: poodle 21,552 / 4,590 / 1,562 / 466; village 6,996 / 3,000 / 1,099 / 400; calf about 9,000 / 3,800 / 1,300 / 450;
  chestnut 14,700 / 5,544 / 1,832 / 580.
- Fixed: mane and tail roots lit as if facing into the body; the ground shadow drawn over small paws and cut up on a slope (it
  now lies along the ground's slope, worked out in Rust, in the record's twelfth number).
- Seen: playground (all levels, standing, trot, lying); in the game at Labadi on High, 12 views (docs/screens/look/animals7,
  before the slope fix) and on Medium, 12 views (animals8, after it).
- Fixed: torn coats on Low and Medium. `animalTex` leaves out the finest pictures there, and the finer shapes then wore a coarser
  level's picture, laid out for another shape; those presets now draw the shape the picture belongs to (`src/animals/animals.ts`).
  Checked by the beach session (22 Dec, about 22:20): type check clean; in the playground chestnut, bay, red cattle, calf, village
  dog, poodle and goat whole on Low, Medium and High; bay and chestnut with saddle and rider right on Medium and High.
- Fixed 25 Dec 2026: the tack's third level (`tools/animals/tack.py`, drawn close up on Low, further off on the others). Its flat
  pieces cut inside the horse's round, so the bay's cloth showed through the flap (up to 5.6 mm under it), the girth was mostly
  buried, the strap sank into the flap and the chestnut's halter was in bits. `clear()` now moves a coarse piece's corners out until
  all of it stands off what is under it; the girth is built only where it shows; the stirrup irons are there at this level too.
  180 -> 284 triangles a saddled horse at that level, 6 KB of pack; every other shape in the pack is byte for byte the same.
  Seen: playground on Low, both horses, 16 views each, and the bay ridden at a trot; in the game at Labadi on Low, a led bay with its
  rider and a standing chestnut, 6 views (docs/screens/look/animals-saddle, animals-saddle-game). The bay's noseband stands 1 to
  2 cm off its nose at this level. Frame cost not measured (measuring is paused).
- Not seen: the led horse in the game itself on Medium after the coat fix.
- Not measured: the frame cost of these four. Kobina asked on 22 Dec to pause measuring and free the machine.

## Known limits

Hands stay open on the reins (Adam's street people have no finger bones). Horses and walkers do not avoid each other.
A grazing horse's head goes low, not to the ground. The white dove's standing model is weak (the grey is better). Every
animal's textures are fetched where only horses stand.
Origin doubts: the four dogs of one upload (876367) look like image-to-3D output from photographs; "Cow Skin", "cow" and
"Chickens" say nothing of where they come from. All are published as CC BY.
