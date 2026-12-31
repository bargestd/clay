# Placeable lights

Research, 27 Dec 2026, for lights that a person or an AI agent places and edits, and for the lights entities carry. The page to look at and answer is `page/index.html`; every claim's link is in `reports/` (`papers.md`, `aaa-games.md`, `accra-night.md`, `engines.md`). **Built in the playground the same day** (`playground/lights.html`; what it costs and what is left: `docs/worklog/placeable-lights-session.md`). Differs from the table below: panels are exact for matt surfaces on Medium up, no LTC texture; the road lamp's beam is a formula, no texture row; Medium draws a shape's shine as a point's.

The research itself timed nothing: costs come from other people's machines, or are sums, and are marked so.

## What there is today

- A Light tool since 10 Dec 2026 (`src/editor/modules/lights.tsx`, `src/render/lights/placed.ts`): nine kinds, two shapes (point, spot), candela, kelvin or a colour, reach, beam, night only, glow. No light placed with it is saved in `world.json`.
- The pool under it (`src/render/lights`, `wasm/accra-lights`): Low none, Medium 32 lights within 70 m, High 96 within 140 m, Ultra 128 within 200 m; 4, 8 and 12 to a pixel.
- Wrong with it, shot in the game (`tools/lights/today.mjs`): a tube and a neon are dots; a lamp behind a wall lights the road in front of it; posts throw no shadow from it.
- Entities: street lamps have a colour, masts, gates and water features little more than on and off; beach bars and market stalls have no light settings found. An agent has nothing to call.

## Decided (his to change; a change is dated here)

| # | Decision | Why | Turned down |
|---|---|---|---|
| 1 | Extend our own light system; one record for placed lights and entities' lights | Capped, in Rust, in every material already | three.js's lights: its clustered and IES lights need WebGPURenderer |
| 2 | Shapes: point, spot, tube, panel, disc. Bulb, flood, neon are presets of them | Covers the games read and the 25 Accra fittings | Barn doors, box and pyramid spots |
| 3 | Tube, disc and sphere by the nearest-point method, no texture; panels the same on Medium, LTC on High and Ultra if it earns its cost in the playground | The terrain has no texture slot left | LTC for every shape |
| 4 | Lumens and kelvin shown, candela stored | Lamp boxes say lumens; the shader wants candela | Watts, plain numbers |
| 5 | Leaks: a stop plane set by itself when a light is placed on a wall, floor or ceiling; then a small pool of kept shadow maps on High and Ultra, spots first | The plane is one dot product; games keep the still part of a shadow and refresh a few a frame | A shadow for every light; room meshes baked per light |
| 6 | Lights belong to the model (set in the model editor); a placed copy keeps only the fields changed on it (in the world), by the light's stable id; the copy wins field by field | GTA V keeps them on the model, Cyberpunk allows both; no source gives a rule for who wins, so this is ours | Ids by position in a list |
| 7 | Behaviour by preset: steady, evening voltage sag, failing tube, flame, battery, sodium warm-up, generator; a phase of its own per light | What the Accra study found reason for; the patterns are art, not measured | 100 Hz mains flicker: false 20 Hz strobe |
| 8 | One set of functions for the panel and for agents: kinds, place, set, list, remove, measure, look. Units in the names, refusals said, a whole batch or none | An agent works best when it can read back and see | An agent writing code to make a light |
| 9 | Beam patterns: a short built-in list, made in the pipeline, starting with a road lamp's | One small texture row each | Raw IES upload |

## The block's room

The light block is 11,008 of the 16,384 bytes WebGL2 guarantees. Two more vec4 a light make 15,104; a third does not fit. Tube and panel axes, sizes, the stop plane and the shadow tile must go in those two.

## His calls (27 Dec 2026: every recommendation taken)

1. **Leaks**: stop planes on every preset with lights, plus a few shadows on High and Ultra.
2. **Entities' lights**: the model editor for all copies, the world editor for one.
3. **Low**: the glow at the lamp only, no light cast.
4. **Dead street lamps**: a share set for each road, three in four working to start.
5. **Power cuts**: the power area is stored now, the cuts are built later.
6. **The playground**: a night compound (porch, kiosk, wall, street lamp, one person, wet and dry ground): `playground/lights.html`.

Added 27 Dec 2026, his ask: a light can be a lamp (22 of them: bulbs, tubes, ceiling lights, pendants, floods, two torches) on one of six mounts. In the game and both editors since the same day; the worklog has what they cost.

Changed 27 Dec 2026: no light that reaches a pixel is left out any more, so many lamps in one place leave no edge; `lightsPerPixel` now says how many get the material's whole sums (Medium 4, High 4, Ultra 8). The street's lamps are worked out in Rust.

## Weak points

- No Ghanaian source gave mounting heights and almost none wattages: heights, hours and behaviours of the presets are estimates. Chop bars, Jamestown, Makola, churches, beach bars and home floods at night: no usable source found.
- Not read: the Frostbite course notes, the Heitz and Hill line and disk slides, the idTech 6 deck.
- GTA V's and Cyberpunk's field lists come from modders' tools, not the studios.
