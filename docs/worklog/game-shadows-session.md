# The player's shadow (24 Dec 2026)

The player and the vehicle he drives had no shadow, so he looked a little afloat. The shore session found it on the
beach's small page. A side session of theirs mended it. **Nothing is committed.**

## What was wrong

`src/game/draw.ts` draws the player, the game's vehicles, its people and the head loads that fall off them, each as a mesh
of its own. None had a shadow of any kind:

- the street's flattened shadows are drawn from the street's own records, which these are not in;
- the sun's shadow map, on High and Ultra, holds the city alone: `CASTERS` in `src/render/lighting/index.ts` names no mesh of
  the game's. This was read in the code. The full game was not opened.

## What was made

The street's own shadows, laid on another ground.

- **The shape**: the thing's model drawn a second time, flat along the sun's rays (`castMaterial`), on ground the sun reaches
  only. It uses the same stencil bit as the street's and the animals', so no pixel is darkened twice.
- **The patch**: the street's soft patch (`shadowMaterial`) under each. It is faint where there is a shape, and is the whole
  shadow on Low.
- **The ground**: the street's things stand upright on flat ground. The game's jump, fall, roll over and cross kerbs, so
  the physics measures the ground: one ray under each thing and two along its shadow (`wasm/accra-phys/src/shade.rs`). The
  heights cross in the snapshot, which went from 4,736 to 4,992 numbers.

| File | What changed |
|---|---|
| `wasm/accra-phys/src/shade.rs` (new), `layout.rs`, `lib.rs` | the ground under each thing and along its shadow; four tests |
| `src/game/shade.ts` (new) | the shadows' meshes, and how they are laid on the measured ground |
| `src/game/draw.ts`, `game.ts`, `shared.ts` | each thing hands over its shape and place; the sun goes to the physics |
| `src/npc/materials.ts` | the shadow materials take another way of being laid (`Laying`); the street's is as it was |
| `src/npc/life.ts` | `LifeKit.shade`: the street's shadow materials for the game's records |
| `src/core/quality.ts` | `gameShadows` |
| `src/main.ts`, `src/playground/main.tsx`, `shoreLife.ts` | the field passed on; the test ground's page has a stencil, as the game has |
| `tools/gameshade.mjs` (new) | the look check's shots |

The player's look is untouched. His shadow uses Adam's skinning and his clothes' rings with none of his colours, and shares
his geometry, so what he puts on is in his shadow.

## Under cloud (25 Dec, asked for by the shore session)

`castSun` in `src/npc/materials.ts` is the share of the sun that casts: 1 a clear sky, 0 full cloud. `castFragment` multiplies
the flattened shapes by it, so it covers the street, the animals, the riders and the game's things. The soft patches stay,
as they stand for the sky a thing hides. Under 0.01 the game's shapes are not drawn at all.

The shore's page sets it from its weather (`src/playground/shore.tsx`, the shore session's). Looked at here at 1, 0.5 and 0 on
the road and the sand: at 0.5 a fainter shape, at 0 the patch alone.

**Nothing in the game sets it, so the live game is as it was.** To use it in the rain takes one line beside
`weather.overcastLight` in `src/main.ts`. That changes how rain looks for everyone, so it is Kobina's call.

## The look check (25 Dec)

`node tools/gameshade.mjs --q=<preset> --page=<shore|foot>`; shots in `docs/screens/look/gameshade/` (not in git), sheets
`sheet_before_after.jpg`, `sheet_presets_road.jpg`, `sheet_presets_beach.jpg`. On all four presets, on the beach and on the
test road: standing from six sides, from above, from afar and at the feet, walking, running, jumping, in the car and driving, a low
sun and noon. On the road also kerbs and ramps both ways, in and half in a wall's shade, beside a bicycle, and night.

- His shadow meets his feet, leaves them in a jump and follows kerbs and slopes.
- In shade only the part that reaches sunlight is drawn. Where his crosses the bicycle's or the horse's it gets no darker.
- No flicker in four near-identical views from 9 m and from 26 m.
- After the last two changes (the bicycle's patch, `castSun`) these were shot again: all of High on the road, all of Ultra on
  the beach, and short sets on High and Medium on the beach and Low on the road. The rest is from just before them.

**Not looked at: the full game.** It needs Kobina's word. A street car beside the game's, and a real building's shadow under
the full lighting on High and Ultra, were not seen.

## Faults the look check found, and what was done

| Fault | Now |
|---|---|
| A bicycle's soft patch was a wide box | 0.3 of its width, which is its handlebars', and soft to the middle |
| Up a slope his patch ran on past his head's shadow | shortened by the slope, as the shape is |
| Thin bands across his shadow on the test ground's raised pavement | not in his shadow: they cover that pavement from end to end, on Low too. Giving that page's sun a bias did not remove them; the cause was not found |

## Known limits

- On Low the patch is the whole shadow, and cloud does not change it: it still points away from the sun, as the street's do.
- Two soft patches do add up where they overlap (him against a bicycle on Low), as the street's do.
- A helmet has no shadow. An open door, a dent and cloth moved by the wind are not in the shape.
- A car's shadow has a few tiny light flecks, gaps in its middle-level model. The street's cars use the same model; the two
  were not laid side by side.
- Off a kerb, the shadow on the road can lie up to 16 cm above it for the first stretch, so that it never cuts into the kerb.
- The street's cars and the game's were not seen beside each other: that takes the full game.

## Found on the way, not mended (not this task's)

- `playground/shore.html?wash=0` or `1` on High: the sand's shader fails (`uTide` undeclared, `src/render/terrain.ts`, where
  `SEA_BED` is 0). The default, `wash=2` with WebGPU, is right.
- `playground/foot.html` draws no player: `src/game/game.ts:628` finds no main character on that subject. The look check's
  script puts him in for its own shots.
- That page's raised pavement is banded all over and is drawn as grass from some views (`src/playground/arena.ts`). It looks like two
  surfaces at one height; not looked into.

## Performance

    Perf: gameShadows
    Scales with: the game's own things in play, 16 vehicles, 8 people and 8 loads at most; never the city
    Frame, before -> after: not measured (no benchmarks until Kobina says so)
    Draws: a patch a thing (2 triangles); at 2 one more of its model by day. Him on the test ground on High: 54,788 triangles;
      a saloon 3,748; a bicycle or motorbike its own body, 15,118 to 28,042. On Medium he is 14,473. None of the shapes at night
    Main thread: three texels and a matrix a thing, in a texture that is sent anyway
    Worker: one to three rays a thing a step, in Rust
    Download: accra_phys_bg.wasm 2,461,468 -> 2,463,604 bytes (+1.2 KB gzipped)
    Per preset: Low 1 (the patch), Medium 2, High 2, Ultra 2 (patch and shape). 0 makes none of it
    Not measured: every time in ms; the full game; the TypeScript left is three.js objects and the texels' writing
