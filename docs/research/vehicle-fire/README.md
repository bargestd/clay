# Fire, smoke and explosions of vehicles

What `src/game/blaze.ts`, `wasm/accra-ground/src/blaze.rs` and the sheets in `public/fx` are built on, and why. Short by request: the page of
this set is the paint's (`docs/research/car-paint`). 1 Jan 2027. Seen and tried in `playground/fire.html`.

## What was found

| Question | Found | Source |
|---|---|---|
| How smoke on cards is lit so it has a body | The same puff lit from six sides, kept as six numbers a pixel; any light is a blend of them | [Unity, six-way lighting](https://unity.com/blog/engine-platform/realistic-smoke-with-6-way-lighting-in-vfx-graph), [its manual](https://docs.unity3d.com/Packages/com.unity.visualeffectgraph@17.6/manual/six-way-lighting.html) |
| How few pictures pass for a smooth film | Each picture also says where its gas goes by the next; the two are bent towards each other before they are blended | [80.lv on Star Citizen](https://80.lv/articles/vfx-of-star-citizen-working-on-explosions/), [SideFX on Killzone](https://www.sidefx.com/community/killzone-shadowfall/). The talks' own slides were not read: unverified |
| What a big game's explosion is made of | Layers, each with its own time: flash, fireball, black smoke, debris with trails, dust along the ground, embers | [Simon Schreibt on Battlefront II](https://simonschreibt.de/gat/battlefront-ii-layered-explosion/) (somebody else's reading of it), [a UE5 breakdown](https://loronsodev.github.io/posts/explosion-fx) |
| How it is kept cheap | Drawn at half size away from the picture, then laid over it by depth so edges stay sharp | [GPU Gems 3, ch. 23](https://developer.nvidia.com/gpugems/gpugems3/part-iv-image-effects/chapter-23-high-speed-screen-particles), [nearest-depth upsampling](https://docs.nvidia.com/gameworks/content/gameworkslibrary/graphicssamples/opengl_samples/particleupsamplingsample.htm) |
| Smoke as real volumes | The Last of Us Part II: a 3D grid in front of the camera | [SIGGRAPH history](https://history.siggraph.org/learning/volumetric-effects-of-the-last-of-us-part-two-by-kovalovs) |
| How hot and how long a car burns | 3.5 MW for one car; about 5 MW for a compact at about 18 minutes, 8.5 to 11 MW for a hybrid and a minivan | [Energies 2019](https://doaj.org/article/1347aa999c2c499096b868252f78aa46), [NIST](https://www.nist.gov/node/1879386) |
| How big a fuel fireball is | Its width and its time go with the cube root of the fuel | [HSE RR1185](https://hse.gov.uk/research/rrhtm/rr1185.htm), [Roberts 1982](https://www.icheme.org/media/25180/the-assessment-of-major-hazards-icheme-symposium-series-71-1982-14-roberts.pdf). The constants (5.8 and 0.45) are from memory: unverified |
| How GTA V or RDR2 do theirs | Nothing by their makers was found | |

## What was decided

1. **Our own fluid, filmed once.** `tools/fire/bake` (Rust) simulates a fuel burst, a smoke puff and a flame on a grid of up to 256³ and films each in 64
   pictures: light from six sides, how thick, how hot, where the gas goes next. `node tools/fire/build.mjs` packs them. Nothing came from outside.
   - Turned down: *plain noise puffs* (almost free, but they read as sprites, which is what is not wanted); *marching a baked 3D volume* (about 12 MB
     on the card and still coarse, and dear close up, where it matters most).
2. **A fuel fire is dirty.** The colour comes from the heat in the picture: orange, deep red, then soot; never a white star. The flash is under a
   tenth of a second. The ball is dark by about 1.5 s, and then *the same ball goes on as its own black smoke*, so nothing is swapped for something else.
3. **Size goes with the cube root of the strength.** Strength 1 (a car's tank) is a ball 7 to 10 m wide.
4. **No two alike.** Each blast picks how many balls, how large, which way it leans, and their times. In fives they were told apart.
5. **The smoke shades itself in Rust**: the thick puffs between each puff and the sun or the sky dim it, a part of them a frame.
6. **Fire lights the street by the game's own light system** (`LocalLights.moving`), not a new one.
7. **The wind is the game's one wind** (`src/core/wind.ts`), read each frame; nothing is handed in.
8. **Soot is laid on the picture by depth** where there is a post chain (High, Ultra), so it lies on anything without fighting it. Low and Medium have no
   depth picture: there it is a cloth of 17 × 17 points on the ground.

## What was learnt on the way

- **A puff's card has eight sides**, to save its empty corners. The late pictures of the ball reach into those corners, and a large puff near the camera showed
  the cut as a long straight line. The shader now fades every puff out inside its card, whatever the picture holds.
- **ETC1S shows its 4 × 4 squares** once a texel covers about two pixels. There each picture is read twice, a texel and a half to either side.
- **Leaving out smoke hidden behind smoke does not pay**: 5 to 7 % of the puffs. Tried, measured, taken out.

## Still open

- The pictures are 256 points for a ball 10 m across: soft from nearer than about 5 m.
- On Low and Medium smoke meets walls in a straight line (no depth picture), and soot on a wall is kept to 1.6 m over the ground, for nothing would cut
  it off at the wall's top.
