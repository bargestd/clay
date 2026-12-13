# Crowds of Adam people: what the big games do, and what we will build

Kobina, 7 Dec 2026: "at 19 people the machine was struggling ... I want 8 LODs which get shown by distance from
camera even on playground. LODs shouldn't just be about tris but also about texture and so on ... make the rendering
of all the [Adam] parts (hair, body, body hair, clothing, shoes, accessories) performant, and a full [Adam]
crazily performant ... a crowd that still performs extremely well even when loaded in a busy city that is very
detailed by itself ... I want all AAA game (especially like GTA 6) techniques and tricks."

This is the summary. The detail, with every source, is in four files:

| File | What it holds |
|---|---|
| [00-clay-inventory.md](00-clay-inventory.md) | What Clay already has (culling, workers, baking, levels, instancing), and what Adam's runtime does every frame that a crowd must stop doing |
| [01-games.md](01-games.md) | How shipped games do their crowds: GTA VI, GTA V, RDR2, Hitman, Assassin's Creed Unity, Watch Dogs Legion, Unreal's City Sample and MetaHuman Crowds, Cyberpunk, Planet Coaster |
| [02-hair-cloth-skin-crowd-papers.md](02-hair-cloth-skin-crowd-papers.md) | The papers: crowd levels, impostors, GPU skinning, hair from strands to cards, cloth near and far, skin, shadows, what people notice |
| [03-engine-gpu-web.md](03-engine-gpu-web.md) | How Unreal, Unity and others draw many skinned people, and what WebGL2, WebGPU, workers and Apple GPUs allow |

## 1. The short answer

1. **No game draws a crowd of full people.** Each draws a few full people near the camera and many cheap ones
   further out, on a ladder of levels. Each level has a distance and a **cap on how many people it holds**.
   - Assassin's Creed Unity: 40 full people within 12 m, then "puppets", then people of 1,700 triangles and 11 bones
     drawn from 29 prebuilt looks.
   - Hitman 2: 25 people within 7 m, 75 within 15 m and 300 within 22 m, out of 1,800.
   - Unreal's Mass and MetaHuman Crowds: a distance and a maximum count per level.

   The caps keep the cost flat however many people gather, which is our own rule: the preset sets the cost, not the
   city.
2. **The cheap people are not skeletons in the CPU.** They are instanced meshes animated on the GPU, either from a
   texture of bone poses or from a texture of vertex positions. A 2026 test with 6,072 people went from 21,369 draw
   calls to 276, and from 28 to 57 fps, by moving to that.
3. **Every part degrades with the level, not only the triangles:**
   - hair: strands, then cards, then a shell ("helmet") mesh, then baked into the far form;
   - cloth: simulated near, skinned further out, then merged into the body;
   - face: a full rig, then jaw, eyes and blink, then nothing;
   - materials and textures: smaller maps and simpler skin past the first levels;
   - bones and animation: fewer bones, and poses updated less often;
   - shadows: real shadows near, then a blob, then none;
   - behaviour: full thinking near, fixed paths far.
4. **The CPU is the wall.** GTA VI runs at 30 fps on consoles, and Digital Foundry puts that down to its crowd
   simulation and its strand hair on every pedestrian. We aim for 120 fps, so we cannot copy that. Strands go to the
   nearest one or two people on High and Ultra, and every other level uses the cheap forms.
5. **Changes of level are blended over a few frames, never snapped.** Snapping is what makes crowds look cheap.
   Unity's tier switches were visible; GTA VI's are "barely visible" (Digital Foundry), and Rockstar's patent blends
   over frames.
6. **Variety comes from parts, palettes and tints, not from more models.** GTA V has 12 clothing slots, each with a
   palette. People notice repeated heads, hair, hats and tops far more than repeated walks.

## 2. Why 19 people struggle today

The playground spawns every person as a full Adam (`HumanKit.spawn`), built for one person in the editor.
Measured numbers come in the perf report. These are the causes, from the inventory:

| Cause | What happens per person | What Clay does instead |
|---|---|---|
| Its own workers | a body worker, a wardrobe worker, a hair worker and up to 4 cloth workers, each loading the pack and wasm | a few shared workers and a pool (`sim.worker`, GenPool) |
| Skinned on the CPU twice a frame | the body worker poses the full rig (1.5 ms); the wardrobe worker poses it again and skins every garment | the GPU skins from a bone texture (`skinGlsl`) |
| Every frame uploads the full mesh | position and normal arrays at editor resolution, every garment, the cloth, the bounds, at any level | one snapshot texture of 60 kB or less, 20 times a second |
| No culling | out-of-view people are updated every frame, the body is never frustum-culled, nothing is occluded | cone and distance in the sim, the occlusion worker, shadow-caster culling |
| No level by distance | the level is fixed at spawn; a far person still poses the full editor mesh | levels by distance in the sim, each its own mesh |
| Nothing shared | about 32 MB of identical skin and wrinkle textures, the hair atlas and head SDF, its own materials | one of each, instanced |
| Every part casts shadows | body, garments, hair cards, shoes and jewels all go in the shadow map | casters culled; far people flattened or blobs |
| Main-thread allocations | matrices, poses and face objects made every frame; the DNA text posted every frame; steering is O(N²) | no allocation in the frame loop |

None of this is a fault of the person's look. It is the editor's one-person runtime asked to be a crowd.

## 3. The eight levels

(13 Dec 2026: six in the game since, one a body mesh. L3 and L4 below are one level, L3, and L5 and L6 one, L4,
each with its lower part under 60 and 18 px; the hidden level is L5. src/human/ladder.ts.)

A person's level is picked by **how tall they are on screen**, so the ladder holds on any window size and lens.
Distances below assume a 1.75 m adult at 1080p with a 60° vertical view (1,640 / distance, in px); a child is shorter
on screen at the same distance and steps down sooner, which is right. Each level also has a **cap per preset**: when
more people qualify, the furthest drop a level. Hysteresis (about 10 % in height, and a short hold) stops people
flickering between two levels. All the numbers are to be measured and set per preset.

| Level | On screen | About | Who is in it (High) |
|---|---|---|---|
| L0 | over 400 px | under 4 m | the nearest 1 to 2 |
| L1 | 200 to 400 px | 4 to 8 m | up to 6 |
| L2 | 110 to 200 px | 8 to 15 m | up to 16 |
| L3 | 60 to 110 px | 15 to 27 m | up to 40 |
| L4 | 35 to 60 px | 27 to 47 m | up to 120 |
| L5 | 18 to 35 px | 47 to 90 m | up to 300 |
| L6 | 8 to 18 px | 90 to 200 m | up to 1,000 |
| L7 | under 8 px | beyond | a dot or nothing |

### What each part does at each level

| | L0 | L1 | L2 | L3 | L4 | L5 | L6 | L7 |
|---|---|---|---|---|---|---|---|---|
| **Body mesh** | editor mesh | close | near (about 7k tris with clothes merged) | middle (about 3k) | middle, fewer bones | far (about 1.6k) | impostor | dot |
| **Skin material** | full: SSS, wrinkle maps, detail maps, pores | full, wrinkle maps off | pre-integrated skin, 1k maps | 512 maps | 256 maps, colour only | vertex colour or 128 map | in the impostor | flat colour |
| **Face** | full rig, expressions, blinks, talking | reduced rig | jaw, eyes, blink | eyes and blink | painted | painted | none | none |
| **Eyes** | full eye shader | full | simple | painted | painted | none | none | none |
| **Hair** | strands, simulated (Ultra and High) | cards, full set, wind | cards, fewer, hashed alpha | cards, fewest | shell mesh baked from the strands | shell, simpler | in the impostor | none |
| **Body hair, brows, lashes** | strands | shells or texture | texture | texture | none | none | none | none |
| **Clothes** | live cloth (Ultra and High) or skinned with wrinkles | skinned, wrinkle normals | skinned, merged into one draw with the body | merged | merged, colour classes | merged, colour classes | in the impostor | none |
| **Shoes** | their own mesh | own mesh | merged | merged | merged | merged | in the impostor | none |
| **Accessories and jewellery** | all, with chain physics | all, chains still | earrings, chains, hats, glasses | hats and glasses | hats only | hats only | in the impostor | none |
| **Skin under clothes** | removed (the hide masks) | removed | removed in the merged mesh | removed | removed | removed | none | none |
| **Bones and influences** | full skeleton, 4 per vertex | full, 4 | body without fingers, 4 | reduced, 2 | about 20 bones, 2 | about 11 bones, 1 | none | none |
| **Pose updates** | every frame | every frame | 30 Hz, interpolated | 15 Hz, interpolated | shared poses (one per clip and moment) | shared poses or a baked loop | impostor frames | none |
| **Physics and cloth** | Rapier ragdoll ready, live cloth, chain physics | ragdoll ready | none until hit, then promoted | none | none | none | none | none |
| **Shadow** | shadow map, full | shadow map | shadow map, drawn with a lower level's mesh | capsule shadow | blob | blob | none or tiny blob | none |
| **Behaviour** | full street mind | full | full | full, every other step | paths only | paths only | moves along a line | moves along a line |

The parts from L2 down are drawn **instanced**: one draw per mesh, level and material for every person who shares
them, with the person's look (skin tone, garment colours, prints) in per-instance data. An Adam person becomes a
few draws at L2 and below, instead of about ten draws and materials of its own.

### What degrades, part by part

What can step down, gently, from one level to the next:

- **Geometry:** triangles; vertices per hair card; cards per head; garments merged into the body; skin under clothes
  removed.
- **Textures:** map sizes (2k, 1k, 512, 256, then none); detail and wrinkle maps off; one texture array for all
  people of a level, so drawing them is one bind.
- **Materials:** subsurface skin, then pre-integrated skin, then a plain lit colour; the eye shader, then painted eyes;
  hair anisotropic shading, then a simpler lobe; the cloth's sheen and fold shading off.
- **Shaders:** fewer texture reads and features per pixel; one shader per level for the whole crowd.
- **Bones:** fewer joints (fingers, face, twist bones go); 4, then 2, then 1 influence per vertex.
- **Animation:** how often a pose is worked out (every frame, then 30, then 15 Hz with interpolation); then poses
  shared by many people; then a baked loop.
- **Simulation:** live cloth and hair physics only near; jewellery chains still; the ragdoll only when hit.
- **Shadows:** the shadow map, then capsules, then a blob, then none.
- **Behaviour:** the street mind's full rules near, simple paths further out.
- **Count:** the cap per level per preset, nearest first.

## 4. Hair far away: impostors, and what is better

Kobina, 7 Dec 2026: "lower fidelity/cost hair that still looks good is using imposters. we made a tool for making
imposters that can be viewed from different angles in the remesh tool code base. let's see how we can incorporate it",
then "if there are better techniques other people use, let's employ the best."

The remesh tool (`~/WebstormProjects/remesh/src/billboard.ts`) shoots a model from many sides into one atlas. Its
"turning" kind (as Unity's BillboardRenderer does) is a single quad facing the camera that shows the shot taken
nearest to where the camera is. It can store what the surface is (base colour, normals, occlusion, roughness and
metalness, lit in place) or the lit picture.

How each way of drawing hair at a distance compares:

| Way | Looks | Cost | Problems for hair on a moving head |
|---|---|---|---|
| **Strands** (ours now, the editor) | best | 2 to 5 ms a head elsewhere (Frostbite) | only for the nearest one or two |
| **Cards** (ours now, close and near) | very good to good | about 10k vertices, then 3k; hashed alpha needs no sorting | none if their textures come from the strands, so they match |
| **Shell ("helmet") mesh with the strands baked onto it** (MetaHuman levels 5 to 7) | good from mid distance | 250 to 500 vertices, skinned with the head, one draw, no transparency | the silhouette is the shell's; a fringe of short cards can soften the edge |
| **Turning billboard** (remesh) for the hair alone | good from one side | one quad | the head turns and nods, so the hair would need shots per head angle as well as per camera angle; a flat quad cuts through the head, so the face and the hair cross wrongly unless depth is stored and written per pixel (dear on Apple GPUs); a visible jump when the shot changes |
| **Octahedral impostor** | better than turning billboards: views from above and below too, the three nearest blended | one quad, three texture reads | the same problems as above for a single part; built for a whole static object (trees) |
| **Impostor of the whole person** (Tecchia, Geopostors; Cyberpunk's far proxy) | good when the person is under about 100 px | one quad a person; memory is views × walk frames | people spot classic impostors within about 15 m (Beacco 2015); switch at one atlas texel per screen pixel |

**What we will do:**

1. **Hair keeps a ladder made from its own strands by Adam: strands, then cards, then a shell mesh.** This is
   MetaHuman's ladder, and it is what the industry does for hair on moving heads. The shell's texture (colour, alpha
   at the edge, normals, occlusion) is shot from the strands, so it matches the cards and the strands.
2. **Kobina's billboard tool makes the far people, L6, with the hair in them.** A whole person seen from many sides is
   the case it is made for. Two things it lacks for walking people: shots from a little above (a person is seen from
   above in a city), and one set of shots per frame of the walk and the idle. Those are additions to the tool, made in
   the remesh project and copied over as it is, never retyped.
3. **The same shooting makes the shell's texture.** Shooting the strands onto the shell is the billboard tool's
   capture (base colour, normals, occlusion) with the camera on the shell's surface instead of round the model.

If the shell is not good enough at L4 and L5 once we see it, an octahedral impostor of the head and hair, depth
written, is the fallback to measure.

## 5. Where each piece runs

Under the Adam rule (CLAUDE.md), **every form of a person comes from Adam**: the level meshes, the merged
meshes, the cards and shells, the baked textures, the bone and pose textures, the impostors. The game and the
playground take them as they are. Only the crowd's own machinery (who is at which level, the instancing, the
`Quality` fields) is added round them.

| Work | Where | Why |
|---|---|---|
| Making each level's meshes, merged outfits, cards, shells, impostors, baked clips | Adam's tools, once per variant (the street pack, extended) | decided once, never at run time |
| Who is at which level, caps, hysteresis, culling by view and distance, the animation budget | Rust in the crowd's worker (accra-sim's people already do most of it) | per person, every frame |
| Poses for near people, shared poses for the rest | Rust in the worker, into a shared buffer | per person; no copies |
| Skinning | the GPU, from one bone texture uploaded once a frame (WebGL2); compute skinning shared by every pass on WebGPU | the CPU skinning twice is the biggest cost now |
| Live cloth and hair simulation | the nearest few, in a fixed number of pooled workers (cloth) and on the GPU (hair strands, WebGPU) | capped per preset |
| Drawing | instanced draws per mesh and level, one texture array per level | a few draws for the whole crowd |
| The main thread | uploads the shared buffers and issues the draws | WebGL only (Kobina's rule) |

## 6. The order of work

Each step is measured before and after on the same playground scene (19 people, then 100, then 1,000), and each has
its `Quality` field. The biggest costs go first.

1. **Measure 19 people now**, by part: the main thread, each worker, the GPU, draws and memory.
2. **Share what is the same for everyone**: one set of skin, wrinkle and detail textures, one hair atlas, one material
   per kind; workers pooled instead of per person.
3. **Stop work for what is not seen**: no pose, no upload and no draw for people out of view; shadows only from
   casters near and in view.
4. **Skin on the GPU**: the body and garments skinned in the vertex shader from one bone texture; the body worker and
   the wardrobe worker no longer skin; no per-frame mesh upload.
5. **Levels by screen height** with hysteresis, caps and a short dithered fade only for people mid-change, the
   playground showing them.
6. **Instanced lower levels** (L2 and below) from Adam's street pack, merged outfits, colour classes and
   identity rows: crowd-bench's path made into Adam's crowd.
7. **The hair ladder's shell** and **the far impostors**, from the strands and from the billboard tool.
8. **The animation budget**: pose rates by level, shared poses for the far levels.
9. **WebGPU on High and Ultra**: compute skinning shared by every pass, GPU culling, strands for the nearest.
10. **The game**: the same crowd in the city, against the city's own frame.

## 7. Sources

Every claim in this summary is in one of the four files above, with its link. Their gaps (what could not be found or
fetched) are listed at the end of each. The numbers in the level tables are proposals to measure, not results.
