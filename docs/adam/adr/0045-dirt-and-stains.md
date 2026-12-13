# ADR-0045: Dirt and stains on the skin, the clothes and the hair

Status: accepted, 2 Dec 2026, after Kobina's note:

> let's make clothing and body dirt and stains. let's do thorough research to achieve the best AAA like GTA 6 results at
> the lowest cost possible

## What the research found

| Game | How it does it | What we take |
| --- | --- | --- |
| GTA V (the game's own structs) | Each person's blood and dirt is drawn into a render target over six cylinders (torso, head, arms, legs). Wounds, splatters and soaks have their own sizes, a wet and a dry look, and a drying time; a soak runs with gravity. Fewer people get a high-resolution target the further off they are | The layers: wound, splatter, soak, wet to dry |
| The Last of Us Part II (SIGGRAPH 2020) | Blood and wetness in a render target in UV space. Drips follow gravity, soak into cloth and stay on skin; water reddens as it washes the blood off | Drips down, cloth against skin, water washes |
| Red Dead Redemption 2 (a mod's account of it) | Dirt builds in stages. Fresh mud is glossy, dries matte and stays. Rain and swimming take most of it, never all | Mud wet to dry, a wash that leaves something |
| Kingdom Come: Deliverance (players' guides) | A trough takes off coarse dirt, soap and thorough washing the rest | What sets and what doesn't |
| GTA 6 (trailer analyses, secondhand; nothing is published on how) | Irregular sweat, dirt and stains on shirts, sand, wet skin | The look to match |
| Looman (Unreal) | Sphere masks in the rest's space, each tested at each pixel; a render target a hit costs 1.6 to 4.5 ms on his laptop GPU | Stains in the rest's space, but not tested a pixel |

How colours behave is from the research: blood goes from red to brown as its haemoglobin oxidises; sweat dries to a salt
line on dark cloth and, with the body's oils, yellows light cloth; wet soil is darker than dry. A stain's colour works
with the cloth's as Kubelka and Munk have it (absorption over scattering), so wine on white is wine and on navy nearly
nothing. The colours themselves and how fast each thing dries or washes were set by eye, not measured.

Not read: the Left 4 Dead 2 and Uncharted 4 slides (too large to fetch; the latter's wetness shading is only known by
its title here) and two pages that refuse automated reading.
Nothing was downloaded.

Sources: [GTA V structs](https://alexguirre.github.io/rage-parser-dumps/dumps/gta5/b2802.html),
[The Last of Us Part II](https://history.siggraph.org/wp-content/uploads/2022/08/2020-Talks-Kovalovs_GPU-Driven-Effects-of-The-Last-of-Us-Part-Two.pdf),
[RDR2 dirt](https://www.rdr2mod.com/persistent-and-natural-dirt-v1-4/),
[Looman](https://tomlooman.com/unreal-engine-render-character-wounds/),
[GTA 6 graphics](https://sixthstar.net/guides/gta-6-graphics).

## Decision

**No textures, no render targets, no extra draws.** The skin's program is at the GPU's 16 texture units and has no spare
attribute, so the way GTA V and The Last of Us do it has nowhere to go here, and it costs memory a person.

1. **Dirt is an order and a level**, as the wet is: for each vertex, the level at which it shows there. Grime: palms,
   soles, knees, elbows, the seat, hems, cuffs and collars first. Dust: what faces up and what is hollow. Mud: by its
   height, thrown higher up the back of the legs.
2. **A stain is a distance.** Each stain's signed distance is written once for each vertex, in one of four channels (a
   kind of stuff each). The pixel gives the distance its edge: wandering, streaks down, drops round it. On skin, which
   soaks nothing up, a run has a core of a few millimetres. One stain and a hundred cost a pixel the same. At most four
   kinds at once.
3. **The detail is noise on the rest**, so it stays on the body and the cloth in any pose. Noise finer than a pixel is
   left out, so far people are cheaper.
4. **The body's numbers** are, once it is first dirty, one texel more a vertex in the wet's vertex texture. **A garment's** are two attributes of
   four bytes, made only when it is first dirty. **A placed shoe** takes its own, from its sole up.
5. **Wet and dry**: mud dark, glossy and damp round its edge, then pale, matte and cracked; blood red and glossy, then
   brown. Rain and water rinse what they reach: the skin most, cloth
   less, and grime and stains in cloth least.
6. **The hair** takes the soil's dust over its colour and dulls.

The editor: **Dirt**, in the status bar beside the wet. Twelve presets, seven amounts, five soils, seven stains to put on
with a click (size, how far it runs, the paint's colour), undo and clean, and time (hold, real time, ×20, ×120).

## Cost

Measured in Chrome on this Mac, 1210 × 1212, milliseconds a frame (the median of 60 frames; three runs with the dirt code
and three with it taken out, in turns; the middle of the three):

| | Clean | Dirty or stained |
| --- | --- | --- |
| The whole body | no difference | +1.0 to 1.2 |
| A chest filling the frame | no difference | +1.4 to 2.0 |
| A face filling the frame | no difference | +0.9 to 1.6 |

The runs themselves differ by 0.3 to 1.3 ms, so what is smaller than that isn't known.

- **Compiled in only while dirty** (`CHM_DIRT`). With the code in the program and only its branch off, a clean character
  cost 0.15 to 0.5 ms more: so a clean one's program is now as it was before. The first turn to dirty compiles: one frame
  of about 150 ms, once (after it, 5 to 14 ms the first frame back to either). A game would compile it at load.
- CPU: 12 to 20 ms when a character is first dirty or its body changes (about 50 ms with its placed shoes' the first
  time); up to 2.5 ms when a stain is put on. None after.
- Memory, once dirty: 8 bytes a garment vertex, 16 a body vertex. No textures but the wet's own.

## What it doesn't do

- It is the editor's. The street's people don't draw it; they come with the integration (Phase 12).
- It isn't saved with the character: it is how they are now, as the wet is.
- Dirt and stains are the character's, not the garment's: a clean shirt put on takes the same ones.
- Jewellery, eyes and teeth stay clean. Placed shoes take dust, grime, mud and sand but no stains.
- A stain's age is the youngest one's: a new stain reads fresh, and the older ones with it.

## Files

| File | What |
| --- | --- |
| `src/human/dirt.ts` | The soils, the stains, the sim, the orders, the fields, the shaders, the presets |
| `src/editor/human/DirtControl.tsx` | The status bar's control and the stain tool |
| `src/editor/human/stage.ts`, `wardrobe/view.ts` | The body's, the garments' and the placed shoes' |
| `src/human/wet.ts`, `skin.ts`, `hair/runtime.ts` | Room in the texture, the skin's cavities, the hair's dust |
| `docs/adam/dirt/` | The renders |
