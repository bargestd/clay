# Kobina's three links, the water close up, and boats that take on water

22 Dec 2026. Two messages of his: "look at the shore waves and foam from this" (anywater, and its post on X), "check ... for
specular highlights as well as and reflections, splash and emergence drops that look like real water droplets, as the close up
view of the current water surface is crap", and Water Pro v4: "the water masking, which we should be able to break or destro,
letting water in a controlled way like when a canoe or boat has a hole in the bottom or side".

Nothing here was benchmarked. Costs are estimates. "Ours" marks what is our design and not a source's.

| Source | May we use it? | Read |
|---|---|---|
| [anywater, "Strand"](https://github.com/apekshik/anywater) | Yes, MIT, code too, with credit in `ATTRIBUTION.md` (its own notices name Ultra Water by Humpalumps and Dave Hoskins' hash) | The code of the shoreline scene |
| [Salmon Run](https://salmon.petergostev.chatgpt.site/?watch=1) | Yes, code too, with credit: Kobina, 22 Dec 2026 (section 3.1). No licence on the page, so he tells the developer | The page, watched, and the shaders it sends the browser |
| [Water Pro v4](https://threejsroadmap.com/assets/water-pro-v4) | Ideas only: a paid package, $199 | Its product page only |

## 1. Why our water smears close up

Read in the vendored sea (`src/render/gpuocean/vendor/shaders/ocean.wgsl`, `noise.js`, `params.ts`), then checked in the running
game with the settings changed live and nothing saved.

1. **No ripple shorter than about 26 cm.** `rippleScale` 0.5 with `CAP_SCALES` 1, 0.72, 0.52.
2. **80% of the ripple energy runs one way**, in long crests (`rippleAniso` 0.8, `rippleBias` 0.8). Seen low down, long crests
   that mirror the sky become long pale streaks.
3. **The mirrored sky is a smooth two-colour blend**, so there is nothing in it to break up.
4. **Ripples are faded out with distance and leave nothing behind**: no roughness takes over, and the ripple picture has no
   smaller copies, so far water is glass and middle water flickers.
5. **One fixed, wide sun spot** (a power of about 600, times 8), so sun on the water is blobs.
6. **Drawn at 0.75 of full size on High** (`Quality.oceanScale` 0.5 / 0.5 / 0.75 / 1).

`rippleScale` 0.13 with `rippleAniso` 0.15 removed the streaks near the camera and left the rest flat: one finer size is not enough.

**Decision.** Three sizes of ripple (about 75, 40 and 15 cm tiles, down to a few centimetres), spread round the wind, with calm and
rough patches between them; every size with smaller copies whose lost slope becomes roughness; the real sky in the mirror, clouds
included; the sun as a small hot spot shaped by that roughness, with a little glow. On High the sea may be drawn at full size within
a few metres, after its cost is shown. Live in `page/close.js`.

## 2. Foam with a body (from Strand)

What it does: a small shallow-water run baked to a loop gives the distance to the moving edge; the front of the foam is a real strip
of mesh, 3 to 20 mm high; the foam is **three layers on three clocks** (the front, the trail carried by the water, and what is left
on the ground); bubbles in two sizes each pop at their own threshold, have a rim and a point of sun, and fade when smaller than a
pixel; ripples at three sizes; the sun in three lobes; drops drawn as stretched quads that each stamp a ring where they land.

**Decision.** Same three layers, driven by our wash instead of a baked loop: the edge is the `tip` of the sea block's columns, the
trail follows `speed`, and what is left on the sand is written into the shore's sand window when the edge falls back (ours). The raised
strip exists near the camera only. Bubbles within about 4 m; past that the foam's own relief, then flat lit white. Live in
`page/edge.js`.

Turned down: the baked loop, which would repeat and could not answer the swell, the tide or a leg.

## 3. Drops, going in, coming out (from Salmon Run)

A drop shows the scene upside down through itself, with a bright rim, one point of sun, and a length set by its speed. A crown is a
thin sheet that tears into threads, which break into drops; the hole closes and throws a jet; each landing drop makes a ring. Coming
out, the water domes, hangs as a web, tears, then runs off in strings that slow to drips. Live in `page/close.js`.

**Decision.** The drops of report 03 (worked out from a seed and the clock) stay; only how they are drawn changes: lens drops within
about 8 m, soft streaks past that. Crown and web are two small sheets of mesh, High and Ultra, for hits hard enough to make one.
Water running down the camera when it comes up (Water Pro has it) is kept for the swimming task: nobody goes under today.

### 3.1 What of its code is worth taking

*As built, 23 Dec 2026: none of it on the shore's side. The drops, crowns and rings are the shore's own shader (`src/render/shore/splash.ts`), in WebGL2,
because they are drawn into the game's frame on every preset and Salmon Run's are WGSL.*

Kobina, 22 Dec 2026: "I think we can use salmon code if we need to, and attribute as well. I'll tell the dev. We're mutuals on
Twitter". Until then this was ideas only. The page carries no licence, so the code stays its developer's: their yes should be in hand
before a build with any of it goes public.

Its shaders are WGSL, as our High and Ultra sea is. A copy for the build is in `ref/salmon/` (local, not in git). I found no credit to
anyone else in them.

| Piece | Fixes | Where it goes |
|---|---|---|
| `water.wgsl`: `transmissionSample`, `refractColor` | Our bending that grabs what is in front of the water, and too strong a bend (01, section 6) | `ocean.wgsl`, nearly as it is |
| `water.wgsl`: `capillaries`, `corrugation` | The close-up smear: three ripple bands | `ocean.wgsl`, with our wind and our textures |
| `solver.wgsl`: `packet`, and the foam's two time windows in `waterFrag` | Foam and ripples stretched by the flow | `ocean.wgsl` |
| `drops.wgsl`: `dropVert`, `dropFrag` | White dots: lens drops, bubbles under water, a size and blur that keep the light even | The splash pass, in GLSL |
| `drops.wgsl`: `splashVert`, `splashFrag` | No splash today: sheets, jets that neck into beads, the hanging web | The splash pass, in GLSL, High and Ultra |
| `drizzle.wgsl` | Rain: the streak, the rebound and the ring share one place and time | The rain pass, in GLSL |
| `optics.wgsl` | Light nets cast by the real surface instead of a pattern | Ultra, if there is room |

**Not taken:** the river's own simulation (it is built for one stream and its rocks), the camera blur, and its models, pictures and
sounds. The permission is about code.

**How it is taken:** each piece starts with a comment that names the page and what was changed; `ATTRIBUTION.md` and the game's credits
list it, in the name the developer wants; and this table is kept true, so he can tell the developer exactly what we use.

## 4. Boats: the sea kept out, and let in

### 4.1 Today

A canoe floats with its keel 0.38 m under (`DRAFT`, `src/gen/place/aquatic.ts`), its floor is near keel level, and nothing keeps the
sea out, so **the sea stands inside it with the nets and the fuel can** (shot: `page/img/canoe_today.jpg`). It bobs from five wave
samples a hull in TypeScript in the place worker (`src/gen/place/buoy.ts`, `Quality.buoyHz`). It has no body in the physics, and the
physics (`wasm/accra-phys`) has no water at all.

### 4.2 How others keep it out

- Water Pro v4 says it keeps boat interiors dry. It says nothing about breaking that.
- [Unity's HDRP excluder](https://docs.unity3d.com/Packages/com.unity.render-pipelines.high-definition@15.0/manual/WaterSystem-waterexcluder.html)
  is a mesh of the boat's inside that marks pixels. It only hides the surface seen from above.
- [Crest](https://crest.readthedocs.io/en/stable/user/clipping.html) cuts the surface with simple shapes or a hull shape. Overlapping
  hulls are a known limit.
- [Sea of Thieves](https://seaofthieves.wiki.gg/wiki/Ships): holes flood the lower deck; you bail with a bucket and plank the hole;
  more hits make a hole worse. Rates are not published (a players' wiki, so secondary).

### 4.3 Decision (ours)

**A volume, not a lid.** Each hull carries a small table: for 16 stations along it, half-width, floor and side height. The sea's
shader asks for the nearest eight hulls at most, after a circle test, "is this point inside?" and drops the pixel if it is. It works
from below, through a hole and where hulls overlap, and needs no order of drawing. The WebGL sea on Low and Medium asks the same.

**Holes.** Each is a place, a size and a plug. Water passes at `Q = 0.62 x area x sqrt(2 g x head)`, where head is the difference in
level between the two sides (or down to the hole itself when one side is lower). The factor sits in the 0.6 to 0.8 used for
[damaged ships](https://eprints.soton.ac.uk/384309/1/OE_20Investigation_20into_20Coefficient_20ACCEPTED.pdf). Over the side it is a weir:
`1.7 x length x height^1.5`. In the sketch a hole 10 cm wide lets in about 9 litres a second, which one bucket (12 litres a second, a
guess) just beats, and one 40 cm wide lets in 110 to 170.

**The water inside** is one volume of water with a flat, leaning surface: its level comes from the hull table, its weight goes to the
physics at its own centre, and it swings to the low side with a delay. That lean is what rolls a boat over.

**The end.** Wawa, the wood of these canoes, has a basic specific gravity of about
[0.32](https://www.fpl.fs.usda.gov/documnts/TechSheets/Chudnoff/African/htmlDocs_africa/Triplochitonscleroxylon.html) to
[0.38](https://tropix.cirad.fr/FichiersComplementaires/EN/Africa/OBECHE%202023.pdf), so an empty canoe fills and wallows and does not
sink. Loaded, or with a heavy engine, it can go down.

**His answers, 22 Dec 2026.** Wallow or sink: "depends on the condition. Wallow sometimes or sink sometimes". What can hole a boat
(crashes, rocks, gunfire, only him): "All the above". So:

- **No dice and no timer: her condition decides.** She floats while the wood's spare lift (its volume x (sea water - wood)) carries
  what is aboard: engine, load, soaked nets, people still in her. More than that and she sinks. Damage takes wood away and age soaks
  it, so an old or badly broken canoe goes sooner. Throwing the load over, or taking the engine off, can save her (ours).
- **Wallowing** is an end state she can be saved from: plug, bail, tow, beach. She drifts, low and hard to steer.
- **In two:** each half is judged by the same rule. The half with the engine usually sinks, the other drifts (ours).
- **Every source makes the same kind of hole** at the place it struck: a crash (size by the energy), a rock or a grounding (the
  bottom, long, along the grain), gunfire (about 1 cm, about 0.13 litres a second at 35 cm down), and anything the player does.
  The game has no guns yet (22 Dec 2026): the call is there for them, nothing more.
  Small holes near each other join into one.
- In the sketch: 2.5 t of load, one 40 cm hole, she goes under in about four and a half minutes; empty, with one or two such
  holes, she was still wallowing after five and a half to six.

**Breaking.** `src/destruct` cuts the hole and throws the splinters, as it does for walls; past a limit the hull parts and each half is
its own volume, open at the break. The kit already has half and broken canoes (`src/render/kit/models.ts`).

**What a canoe is**, from [FAO/IDAF working paper 35](https://www.fao.org/4/an074e/an074e.pdf): in Greater Accra the Ali, Poli and Watsa
canoes average 14.1 m; newer ones 15 to 17 m, 1.42 to 1.98 m wide, sides carved four fingers thick; a loaded one can lie 10 to 15 degrees
over at its mooring and swamps at 40; long ones crack on the beach rollers or on a passing wave. So a crack along the grain is as true
a hole as a round one.

**In Rust:** ~~floating, flooding and the hull table, in `wasm/accra-phys`; `buoy.ts` goes when it lands~~ *As built, 23 Dec 2026:* flooding is
`wasm/accra-shore/src/boats.rs`, beside the splashes it feeds: the physics has no water and no boats, and a page with a holed canoe and no game running
must show her too. The sea's own moving of a boat stays the place worker's (`buoy.ts`, the sea session's), which the flooding lowers, leans and damps.
Boats far away keep a cheap bob. Gameplay is the same on every preset.

Live in `page/boat.js`: 26 x 9 columns under the hull. Its load (2.5 t), bucket and settling are guesses.

## 5. Not verified

- How soaked an old wawa canoe is, and so how much its spare lift falls with age.
- How long a real holed canoe takes to fill, and how a crew saves one.
- Whether crews at Labadi or Jamestown carry a bucket, a bailer or a pump.
- Water Pro's own numbers and how its masking works inside: only its page was read.
- The cost of anything here.
