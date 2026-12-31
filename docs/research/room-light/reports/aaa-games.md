# How large games light rooms with bounced light

Researched 27 Dec 2026. Each claim links to the page or slides that say it ("p" and "slide" are the page in the file).
**sum** = worked out here from linked numbers. **unverified** = not read at its source. **reading** = our conclusion, not theirs.

## The short answer

- Before ray tracing hardware, nearly every game here **baked bounce into probes or volumes** and looked it up per pixel. No game found path traces rooms live on ordinary hardware.
- The nearest match to our idea has shipped: **Call of Duty bakes the bounce of each group of lights on its own and adds the groups up at run time**, each scaled by how bright its lights are now.
- The nearest match to "a grid kept inside the room" has shipped too: **Treyarch's convex GI volumes**, cut to the shape of the room.
- **Leaking through walls is the fault everybody reports.** What worked best was not cleverer probes but telling the shader what is inside and what is outside.
- Some large games shipped **without any bounce from lamps** (Ghost of Tsushima), so this is a real step up, not the minimum.

## 1. Bounce stored per group of lights: Call of Duty (UberBake)

Source for this section: [UberBake paper, 2020](https://www.activision.com/cdn/research/The_design_and_evolution_of_the_UberBake_light_baking_system_FINAL.pdf).
- **Stored**: lightmaps on walls and floors; small probe grids round each prop; one probe web over the whole map for moving things (p4-5).
- **Switched lights**: lights that change are put in "dynamic light sets". Each is baked alone; final light = base + each set x its weight. The weight is the average strength of the set's lights, so shooting out one of two halves the set (p6).
- **Why it stays small**: walls keep a lamp's bounce in its own room. Only places above 1% of the mean bounce where the set shines directly are stored; storing all of it would take gigabytes on large maps (p6).
- **Size**: largest map 132 sets, 28 MB without them and 77 MB with (table 1), so about 0.4 MB a set (**sum**).
- **Cost on PS4**: 1.47 ms with every set forced to update, 0.21 to 0.61 ms on the other maps. In play it ran in idle GPU time and did not change the frame time (p9, table 1). Work is done when a light changes, not every frame.
- **Overlap**: artists were first told to keep to under 3 sets in one place. The second game reached 16; it took 20 ms until the shaders were rewritten, then under 2 ms (p6-7).
- **Doors**: baked as another added set, light through the open door, scaled by how far it is open. Reported faults: leaks because the open door itself blocks nothing, no bounce off a closed door, and each door is baked as if all others were shut (p7, p9).
- **Bake**: 5 to 20 minutes a map without sets, 6 to 133 with (table 1, which gives two figures a map; this is the whole spread).
- **People**: moving things do not change the bounce but receive it. A small grid round each is refilled from the map's probes, so millions of pixels do not each search for probes (p5).

## 2. A volume cut to the room: Treyarch, Call of Duty

Source: [Volumetric Global Illumination at Treyarch, 2016](https://www.activision.com/cdn/research/Volumetric_Global_Illumination_at_Treyarch.pdf).
- **Stored**: light from six directions (an "ambient cube") in compressed volume textures (p27).
- **Lookup**: 3 texture samples with the hardware's own smoothing (p29). **Reading**: this fits WebGL2, which has 3D textures.
- **Leaks**: smarter blending was not reliable enough, and planes or distance fields in the voxels gave bad artefacts (p31-32). They **shaped the volume to the room** instead: boxes, then convex shapes added and subtracted, with soft edges (p33-47).
- **Voxels in walls**: the sample point is moved, or the voxel is thrown out near geometry (p51-53). Seams between volumes are smoothed (p55-56).
- **Cost**: under 2 ms for reflections and GI together (p69; the slide does not name the machine).
- **Good**: same or better quality than lightmaps, lights all geometry alike, volumes can move and change (p68-74).
- **Bad**: takes time to set up, hard to teach, coarser or heavier than lightmaps (p75-77).

## 3. Inside and outside kept apart

- **The Division** ([slides, GDC 2016](http://mrakobes.com/Nikolay.Stefanov.GDC.2016.pdf)): one volume for indoors, one for outdoors, a stencil picks per pixel, and coordinates are clamped inside rooms (p56). Reported fault: a sharp jump at the doorway (p66).
- **Ghost of Tsushima** ([talk, 2021](https://www.advances.realtimerendering.com/s2021/jpatry_advances2021.pdf)): many interiors with very thin walls. Cones, planes and small shadow maps on probes all failed or cost too much (p51). The fix: mark each probe indoor or outdoor, give each surface a 0 to 1 "interior" value by property, vertex colour or decal, and weight the probes by it (p52).
- **Far Cry 3** ([slides, unofficial copy](https://api.sambuz.com/doc/1-pdf-document-710664)): outdoor probes turned interiors too blue. Artists put closed volumes in the problem buildings, each lit by **one chosen probe**, with a blurred edge (slides 55-56).
- **Assassin's Creed Shadows** ([talk, 2025](https://www.realtimerendering.com/advances/s2025/content/Advances%202025%20-%20Raytracing%20the%20world%20of%20Assassin's%20Creed%20Shadows.pdf)): even with ray tracing, probe visibility tests did not keep daylight out, because outdoors is many times brighter (p103-106). They reused the indoor planes of the baked version: a hit indoors only reads indoor probes (p107-108).
- **The Last of Us Part II** ([slides, 2020](https://s3.amazonaws.com/nd.images/research/2020_siggraph/LightingTechTlou2.pptx)): each probe carries 8 bytes saying how near the walls are in six directions (slides 39-42). Artists still had to move some probes or adjust the test (slide 45).
- **Infinite Warfare** ([slides, 2017](https://advances.realtimerendering.com/s2017/Precomputed%20Lighting%20in%20CoD%20IW_20_PPS.pdf)): a tiny depth map per face of the probe web, 16 bytes each (p55-58). Later called memory-hungry, hard on large maps, and prone to visible steps ([2024 talk, p41](https://advances.realtimerendering.com/s2024/content/Iwanicki/Advances_SIGGRAPH_2024_Neural_LightGrid.pdf)).
- **Quantum Break** ([notes, 2015](https://www.advances.realtimerendering.com/s2015/SIGGRAPH_2015_Remedy_Notes.pdf)): each probe is also weighted by which way the surface faces, which fixes many typical leaks (p105).

## 4. GTA V and Red Dead Redemption 2

No Rockstar talk on GTA V's interiors was found. What follows comes from modding tools that read its files.
- **GTA V, two ambients**: a surface has a **natural** and an **artificial** ambient, each with an up and a down colour, scaled per vertex by the red and green vertex colours ([CodeWalker shader](https://github.com/dexyfex/CodeWalker/blob/master/CodeWalker.Shaders/Common.hlsli)). That is the viewer's reconstruction of the game.
- **Reading**: indoor "bounce" there is a hand-set colour from above and below with painted darkening. It is cheap, and it does not know where the lamp is.
- **Rooms**: each has its own timecycle (colour and light settings) with a blend amount, and switches such as "no directional light" and "no exterior lights" ([room panel](https://github.com/dexyfex/CodeWalker/blob/master/CodeWalker/Project/Panels/EditYtypMloRoomPanel.Designer.cs)).
- **Doorways**: portals join a room to a room, with "disable timecycle modifier", "hide when door closed" and "use light bleed" ([portal panel](https://github.com/dexyfex/CodeWalker/blob/master/CodeWalker/Project/Panels/EditYtypMloPortalPanel.Designer.cs)). The names are the tool's; exact behaviour is **unverified**.
- **Lamps**: marked interior only, exterior only, or both, where "both" lets light cross the doorway ([Sollumz light flags](https://docs.sollumz.org/documentation/lighting-.ydr/light-flags)).
- **RDR2, probes**: an irradiance probe field holds sky and bounced light and is dimmed by large-scale occlusion. Artists use volumes to carve outdoor fog out of interiors ([Rockstar slides, 2019](https://advances.realtimerendering.com/s2019/slides_public_release.pptx), notes on ambient light and fog volumes).
- **RDR2, interiors**: baked occlusion darkens rooms, interior reflection maps load when the player is near a building, and most fixed lamps have baked shadow maps ([frame study](https://imgeself.github.io/posts/2020-06-19-graphics-study-rdr2), an outsider's reading of captures).
- Whether lamps bounce in either game was **not found**.

## 5. Probe numbers from the rest

| Game | Spacing | Stored, and size | Cost | Lamps bounce? |
|---|---|---|---|---|
| [The Division](http://mrakobes.com/Nikolay.Stefanov.GDC.2016.pdf) p21-22, 54-55 | 4 m | what each probe sees; volume 32x16x32 over 100x50x100 m | 0.95 ms Xbox One, 0.47 ms GTX 760 | yes, live |
| [Far Cry 3](https://api.sambuz.com/doc/1-pdf-document-710664) slides 15, 22-24 | 4 m rays | 152 bytes a probe; 760 KB consoles, 11.5 MB PC | under 0.5 ms GPU | PC only: 210 KB a sector against under 15 KB |
| [The Last of Us II](https://s3.amazonaws.com/nd.images/research/2020_siggraph/LightingTechTlou2.pptx) slides 15-17 | placed by artists, 6 m search | 40 bytes a probe, up to 64k an area | not given | baked |
| [Infinite Warfare](https://advances.realtimerendering.com/s2017/Precomputed%20Lighting%20in%20CoD%20IW_20_PPS.pdf) p61 | denser near geometry | about 100k probes, 60 MB | 0.2 to 0.4 ms | baked |
| [Quantum Break](https://www.advances.realtimerendering.com/s2015/SIGGRAPH_2015_Remedy_Notes.pdf) p101, 106-112 | 0.5, 2 and 8 m | up to 65k probes per 128 m cell | over 3 ms, unoptimised | baked |
| [Ghost of Tsushima](https://www.advances.realtimerendering.com/s2021/jpatry_advances2021.pdf) p16-18, 50, 60 | 12.5 m; denser webs in villages | about 5,000 probes a web | 0.06 ms a web, PS4 | **no** |
| [AC Unity](https://www.realtimerendering.com/advances/s2025/content/Advances%202025%20-%20Raytracing%20the%20world%20of%20Assassin's%20Creed%20Shadows.pdf) p5 | 0.5 m | 15 GB on disc for 4 km2, 4 times of day | not given | not stated |
| [AC Shadows, baked](https://www.realtimerendering.com/advances/s2025/content/Advances%202025%20-%20Raytracing%20the%20world%20of%20Assassin's%20Creed%20Shadows.pdf) p5 | 0.5 to 2 m | 10 GB on disc for 256 km2, 33 key frames | not given | not stated |
| [Cyberpunk 2077, raster](https://www.nvidia.com/en-us/geforce/news/cyberpunk-2077-ray-tracing-overdrive-mode-interview/) | 1.5 to 4 m, set by hand per place | probes, diffuse only | not given | yes, near the camera |
| [Unreal volumetric lightmaps](https://dev.epicgames.com/documentation/en-us/unreal-engine/volumetric-lightmaps-in-unreal-engine) | denser near geometry | bricks of 4x4x4; 30 MB on one Paragon map | 0.02 ms a character, PS4 | baked |

- **Reading**: 4 m is outdoor spacing. A 3 m high room needs about 0.5 to 1 m to show a ceiling lit above a lamp; 0.5 m is what Quantum Break used at its finest and Unity throughout.
- **Our size** (**sum**): a room 8x6x3 m at 0.5 m is 17x13x7 = 1,547 probes. At 24 bytes each (four RGB numbers in half floats) that is about 37 KB per light group. A hundred rooms with two groups each is about 7.4 MB.

## 6. Time of day, breakage and moving people

- **Time of day, by key frames**: Far Cry 5 blends baked key frames, which are right only for the day baked ([p47](https://www.advances.realtimerendering.com/s2018/The%20Challenges%20of%20Rendering%20an%20Open%20World%20in%20Far%20Cry%205%20(With%20Notes).pdf)). AC Shadows needed 11 times of day, and more again for seasons ([p4-5](https://www.realtimerendering.com/advances/s2025/content/Advances%202025%20-%20Raytracing%20the%20world%20of%20Assassin's%20Creed%20Shadows.pdf)).
- **Time of day, by relighting**: The Division stores what each probe sees and lights it live. Blending baked volumes came first and was dropped: lights popped and it did not suit day and night ([p36, p63](http://mrakobes.com/Nikolay.Stefanov.GDC.2016.pdf)).
- **Breakage**: Tsushima mostly left movable and breakable things out of the bake ([p60](https://www.advances.realtimerendering.com/s2021/jpatry_advances2021.pdf)). Control kept its bake from fixed objects and **chosen lights** and added 1 m rays for what moves ([chapter 46, sections 46.1.2 and 46.4](https://developer.download.nvidia.com/ray-tracing-gems/rtg2-chapter46-preprint.pdf)).
- **People, the known fault**: with one probe per person, Ellie was too bright above and too dark below, and a ball that rolled indoors kept outdoor light ([slides 21, 24](https://s3.amazonaws.com/nd.images/research/2020_siggraph/LightingTechTlou2.pptx)).
- **People, the fix**: eight corners of the body's box are filled from probes and read per pixel (slides 16-17). Quantum Break lights people and rooms from **the same data**, which is why they match ([p92-105](https://www.advances.realtimerendering.com/s2015/SIGGRAPH_2015_Remedy_Notes.pdf)).
- **Odd bright or dark spots**: this kind of probe can ring near a strong lamp or window; both [Naughty Dog (slides 32-35)](https://s3.amazonaws.com/nd.images/research/2020_siggraph/LightingTechTlou2.pptx) and [Sucker Punch (p46-49)](https://www.advances.realtimerendering.com/s2021/jpatry_advances2021.pdf) had to correct it.

## 7. Live ray and path tracing, for scale

- **Cyberpunk Overdrive**: replaces the probes with per-pixel bounce and two bounces; with one, some rooms looked darker than they should ([interview](https://www.nvidia.com/en-us/geforce/news/cyberpunk-2077-ray-tracing-overdrive-mode-interview/)).
- **Metro Exodus Enhanced**: a probe grid refreshed by rays each frame, bounces adding up over time, up to 256 lights a sample ([4A Games](https://www.4a-games.com.mt/4a-dna/in-depth-technical-dive-into-metro-exodus-pc-enhanced-edition)).
- **AC Shadows, ray traced**: diffuse 7.12 ms on PS5 when not overlapped with other work and 2.65 ms on an RTX 4070, plus about 1 ms for probes, 73 MB of probes ([p37, p129-130](https://www.realtimerendering.com/advances/s2025/content/Advances%202025%20-%20Raytracing%20the%20world%20of%20Assassin's%20Creed%20Shadows.pdf)). The authors still say probe blending always leaks (p133).
- **Lumen**: about 8 ms on current consoles at 1080p for its 30 fps level; walls should be 10 cm thick or more, and small glowing meshes are unreliable ([Epic](https://dev.epicgames.com/documentation/en-us/unreal-engine/lumen-technical-details-in-unreal-engine)). The 30 fps label is from [Epic's 2022 talk, p192](https://advances.realtimerendering.com/s2022/SIGGRAPH2022-Advances-Lumen-Wright%20et%20al.pdf).
- **Reading**: 3 to 8 ms with ray tracing hardware rules this out for a WebGL2 game with a 60 fps floor.

## 8. Can it be limited to a place or to chosen lights? Yes, both

- **By place**: AC Shadows' "selective" mode ray traces **only in the Hideout**, because players rebuild it and it cannot be baked ([Ubisoft Q&A](https://www.ubisoft.com/en-gb/game/assassins-creed/news/4XbPPtFyQEtIMWrA9xVDmZ/assassins-creed-shadows-tech-qa)). This is the clearest precedent for "path tracing for these scenes only".
- **By volume**: Treyarch's rooms, Far Cry 3's closed volumes and The Division's indoor volume (sections 2 and 3).
- **By light, in the bake**: Control bakes selected lights; Call of Duty's level designers tag which lights are dynamic (sections 1 and 6).
- **By light, as a setting**: Unreal has "indirect lighting intensity" (0 to 6) and an "affect ray tracing global illumination" switch per light ([light component](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/ULightComponentBase)). Unity has "indirect multiplier", where 0 means direct light only for its real-time GI ([light manual](https://docs.unity.com/en-us/engine/current/manual/lighting-overview/lighting-birp/class-light)).
- **A trap**: in Lumen a large indirect scale makes the bounce change with the view ([Epic](https://dev.epicgames.com/documentation/en-us/unreal-engine/lumen-technical-details-in-unreal-engine)). A baked grid does not have that problem (**reading**).

## What games suggest we do

1. **Bake per room, per light group, and add up** (Call of Duty). A lamp switched, dimmed or broken only changes a weight. No path tracing in the frame.
2. **Keep the grid inside the room's shape** (Treyarch): a box first, joined boxes for L-shaped rooms, a soft edge at doorways.
3. **Mark surfaces and people indoor or outdoor** as well (Tsushima, The Division). Do not count on per-probe wall tests alone.
4. **Light people, goods and walls from the same grid**, per pixel, never one value per person.
5. **Space probes 0.5 to 1 m, move or drop those inside walls or furniture**, and correct ringing.
6. **Re-add only when a weight changes**, into one volume per room near the player; cap the rooms held and the groups that overlap (start at 3).
7. **Two settings per light**: "bounces in the room" on or off, and bounce strength, default 1.
8. **Treat an open door or shopfront as one more group**, scaled by the daylight and by how far the door is open.
9. **Low preset**: GTA V's way, an up and a down colour per room, which can be averaged from the same bake.
10. **Trace at least two bounces.** One leaves rooms too dark.

## What speaks against the leading idea

- **Daylight does not fit neatly.** Lamps only scale; the sun also moves. Open markets and shopfronts need several baked sun positions, or The Division's way of relighting stored surfaces.
- **Groups multiply.** Each adds memory and work, and doors combined with lamps are only right if every combination is baked.
- **It is only right for the room as baked.** Moved furniture, a broken wall or a new stall leaves old bounce behind. Editing a room must trigger a new bake, and moving people cast no bounce.
- **Rooms need shapes.** Treyarch names set-up time and training as the main costs. If our room boxes are not already reliable, that is the real work.
- **Covered markets are not rooms.** With open sides, a box edge will show as The Division's sharp jump did.
- **A coarse grid is blurry.** It will light the ceiling softly but not draw contact shadows under tables; the games add screen-space or baked occlusion.
- **A simpler rival**: one upward fill light per lamp, or GTA V's two ambients, costs almost nothing. It should be shown beside the bake in the playground before the bake is chosen.

## Could not be read

- **God of War**: only the abstract, which says one volume-texture system lights places, people and fog, with a GPU baker in the game ([GDC Vault](https://gdcvault.com/play/1026323/)). No spacing, size or cost. The Ragnarok slides did not download.
- **Marvel's Spider-Man**: only a [Russian write-up](https://dtf.ru/gamedev/765306-kak-osveshaetsya-manhetten-procedurnye-otrazheniya-i-istochniki-sveta-v-marvels-spider-man): 128 m tiles split into 16 m zones for diffuse light. Nothing on interiors.
- **Watch Dogs**: the interview page refused us. A search extract says it had dynamic GI; **unverified**.
- **Uncharted 4, Horizon**: no source on their indirect light found. The [Decima 2017 slides](https://www.advances.realtimerendering.com/s2017/DecimaSiggraph2017.pdf) have no mention of probes or indirect light in their text.
- **Far Cry 4 and 6, AC Unity's own talk, Modern Warfare's separate 2020 talk**: not opened.
- **Player complaints**: only search extracts were seen (Cyberpunk mods that remove fill lights under path tracing); **unverified**, so the faults above are the developers' own.
- **Slides are text only here**: pictures, and numbers inside pictures, were not seen.
