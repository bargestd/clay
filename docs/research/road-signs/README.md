# Road signs that send light back

Asked by Kobina, 26 Dec 2026: great looking road signs on High and Ultra, a surface that reflects light shone on it "day or
night like real road signs", grime and rain stains, and the same reflection on the lane markings. The answer to "how much
research": short notes, then build; sources: the real place, big games, papers and talks, models and open source.

## What was found

**The real signs.** Photographs of Ghana's signs on Wikimedia Commons (CC BY-SA 4.0, looked at only, nothing copied):
[Destination road sign](https://commons.wikimedia.org/wiki/File:Destination_Road_sign_(IMG_7027).jpg),
[N6 signs in Kumasi](https://commons.wikimedia.org/wiki/File:Ghana_N6_signage_in_Kumasi.jpg),
[N8 sign](https://commons.wikimedia.org/wiki/File:N8_road_sign.png),
[East Legon](https://commons.wikimedia.org/wiki/File:Road_sign_in_East_Legon.jpg),
[Typical signs](https://commons.wikimedia.org/wiki/File:Typical_Ghana_road_signage.jpg),
[Bekwai-Kokofu school sign](https://commons.wikimedia.org/wiki/File:School-Bekwai-Kokofu_road_sign_(IMG_0925).jpg).
Direction boards are maps of the junction in white on blue, or on green, with the road's number on a yellow patch, on two
posts that are sometimes banded black and white. Street View at 16 points in Accra gave only the general setting.

**How the sheeting works.** It returns light towards the lamp in a cone about a degree wide. Minimum values for white at an
eye 0.2 degrees off the lamp: 70 (type I), 250 (type III), 580 (type XI) candela a lux a square metre
([FHWA](https://highways.dot.gov/safety/local-rural/maintenance-signs-and-sign-supports/iii-sign-materials)). It falls fast
with the angle ([example values in a patent](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/7261426); the
patent number is unverified). The type III curve in the game is our own fit to such numbers.

**Lane paint** does it with glass beads, far more weakly
([FHWA](https://www.fhwa.dot.gov/publications/research/safety/07059/01.cfm),
[TxDOT on beads](https://www.txdot.gov/manuals/trf/pmh/material_selection/glass_beads-i1021584/introduction.html)), and loses
much of it under water ([FHWA, wet markings](https://highways.dot.gov/safety/other/visibility/synthesis-pavement-marking-research/chapter-5-wet-pavement-marking)).
How much is lost was not found: the 75% used here is an estimate.

**Papers.** Retroreflection is modelled as a lobe about the direction the light came from
([2018](https://www.sciencedirect.com/science/article/abs/pii/S1524070318300018),
[2017](https://www.researchgate.net/publication/317575122_A_physically-based_BRDF_model_for_retroreflection),
[2025](https://arxiv.org/pdf/2512.23696)).

**Games and engines.** Players ask for it in [BeamNG](https://www.beamng.com/threads/adding-retroreflectivity-to-objects.19521/)
and [Unreal](https://forums.unrealengine.com/t/retro-reflection-shading-model-for-materials/136702); there is a small
[Godot shader](https://godotshaders.com/shader/minimal-retroreflective-microfacet/). How GTA V, Forza or Cyberpunk do their
signs was not found: unverified.

**Models.** The sign packs seen on Sketchfab are American or Russian. None was used and none was downloaded.

## Decisions

| Decision | Why | Turned down |
|---|---|---|
| Signs are shaped in Rust (`wasm/accra-signs`): plate, back rails, bolts, posts, feet | Ghana's shapes, any words, 750 to 2,054 triangles near and 16 to 55 far | Sketchfab packs: wrong country |
| Lettering held as distances to its edge | sharp however close | large pictures: blurred close, more memory |
| Overpass and Archivo Narrow lettering | open licences, close to road lettering | the exact Ghanaian typeface: not established |
| Real reflection, from the four head lamps nearest the eye | only a lamp near the eye's own line can send light back to it | glowing signs: lit with no lamp there |
| Boosted for weak light (26 Dec, Kobina: "even a small amount of light makes them visible") | true values with a camera's exposure read as dull | the strictly measured response, first version |
| By day a wide return of the sun, larger than life | the measured one hardly showed by day, and he asked for day | measured only |
| Grime, streaks, rust, fading, peeling from CC0 scans, by each sign's age | no two signs alike | one dirty picture a sign |
| National roads' boards green, city streets' blue | Kobina: "some directional signs have green backgrounds" | all blue |
| High and Ultra only; Low and Medium keep the old signs | asked for those two | |

## Kobina's call

- Which roads have green boards: **decided 27 Dec 2026**, motorways, trunk roads and N routes green, city streets blue.
- The road numbers N1, N4 and N6 are matched to road names from general knowledge: unverified.
- How bright by night (`most`) and by day (`day`): two numbers a material in `src/render/retro.ts`.

## Taken from outside

ambientCG scans, CC0: SurfaceImperfections003 and 013, Leaking012A, 015A and 017B, Scratches005. Overpass and Archivo Narrow,
SIL Open Font License (texts beside the fonts in `public/fonts`).
