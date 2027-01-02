# Accra Flight

A browser flight game over a faithful 3D Accra. Brief: `BRIEF.md`. Design: `docs/ARCHITECTURE.md`. Each session keeps
a worklog in `docs/worklog/`; several sessions share this checkout, so stage and commit only your own files.

## A new task asks about research first

Kobina, 22 Dec 2026, on the sea and the shore: "do thorough research, gather the findings and decisions into an
interactive html. in fact make a rule that all new tasks should ask if they should do this and the sources they should
focus on (white papers, how large scale modern AAA games handle the issue in question, etc, all)". In every session:

1. **Before work starts on a new task** (a feature, a system, a rebuild, a quality pass), ask Kobina once, both
   questions together (`AskUserQuestion`):
   - **Research first?** Yes, with an interactive page; yes, short notes in the reply; no, build straight away.
   - **Which sources?** (several may be picked) White papers and conference talks; how large modern AAA games do it;
     the real place (photographs, Street View, measurements); open source, engine documents and web demos. "All" is an
     answer.
2. **Not asked** when his message already answers it, nor for a question, a fix, a follow-up or a small change to what
   exists, nor by a helper or side session whose brief carries the research.
3. **What research leaves behind**: `docs/research/<topic>/` with a `README.md` (what was found, what was decided, what
   is still his call), the reports with a link for every claim and "unverified" where there is none, and
   `page/index.html`. The page shows what is wrong today in the game's own shots, the findings, each decision with why and
   what was turned down, what it costs on each preset, something live to try where a picture explains better than words,
   and **his calls** as choices he can click and send back.
4. **The build follows the page.** A decision he changes is changed in the README too, with the date.

## It is built in a playground first

Kobina, 27 Dec 2026, on placeable lights: "don't start from the game world. start from a playground which makes it easier
and faster to prototype and iterate. in fact make this a rule so that if we're building anything of this nature we do it
in a new/old playground and before wiring it into the game and editor". In every session, for a new system, tool, effect,
kind of object or model:

1. **It starts in a playground** (`playground/<name>.html`): an old one where one fits, else a new one. Only what it needs
   is loaded, every other system off, so a change shows at once.
2. **The playground runs the real code**: the module, shader and wasm the game will import live in `src/` and `wasm/`,
   and the page is a thin host round them. Never a copy that is written again for the game.
3. **All of it is proved there**: the look, the controls when it is selected, saving and loading, what an agent calls,
   and the cost on each preset.
4. **Then it is wired into the game and the editor**, once Kobina has seen it in the playground. The page stays, for the
   next change to it.

Not for a fix or a small change to what is already in the game, nor for what only exists in the city (a road, a real
building on its plot).

## What we already have is used first

Kobina, 28 Dec 2026, on cans in the mall that were not the cans we had designed: "why do I always have to tell you to
re-use things we already have? add it to the rules to always look for options that can be reused or leveraged in our
assets before making any new thing". In every session, before any model, texture, label, material, shader, sound,
animation, generator, tool or editor control is made:

1. **Look first, and write down what was looked for.** The game's own packs and tables (`public/textures`, `public/models`,
   `src/render`, `src/game`, the crates in `wasm/`), what made them (`tools/`, `pipeline/`), the playgrounds, the engine kit
   (`docs/game/kit.md`), the worklogs, and his external drive (read only).
2. **In this order**: the thing as it is, placed again; the thing with another label, colour or size; a part of it, or the
   code that draws it, given a new row in its table; an outside model he already has. Something new only when none of
   these will do.
3. **The best one we have is the one used.** Where two versions of a thing exist (a plain tin and the designed can), the
   better replaces the other everywhere, and the poorer is taken out.
4. **The report says it**: what was reused and from where, and for each new thing, what was looked at and why it would
   not do.

## Performance comes first, in every session and every change

Kobina's target, set on 11 Oct 2026: **120 fps on 120 Hz screens and 60 fps on 60 Hz screens, at every quality
preset** (Low, Medium, High, Ultra), with the picture at GTA V's level on the presets that carry it. 60 fps is the
floor. This replaces the older 60 and 30 fps targets in the brief and the architecture.

Whatever a prompt asks to add, the frame rate stays. A feature that does not fit is reshaped until it does (cheaper
form, shorter range, higher preset only), and Kobina is told what fits where, with numbers. It is never added now
and optimised later.

**Before adding or changing anything that runs in the game, load the `perf-gate` skill and follow it.** That means
any feature, effect, shader, material, model, prop, generator, simulation, data format, library or quality value,
whether or not the request mentions speed. It is short and sends you to the others:

| Skill | Load it |
|---|---|
| `perf-gate` | first, always: the budgets, the ten design questions, the contract a feature signs, the report |
| `perf-measure` | before and after: the tools, and why numbers on this machine lie unless taken a certain way |
| `perf-rust-wasm` | for CPU-side code: generation, simulation, culling, anything per entity, the wasm boundary |
| `perf-gpu` | for shaders, materials, passes, textures, draw calls, WebGPU |
| `perf-world` | for models, placement, LOD, streaming, traffic, anything that scales with the city |

When you hand work to a subagent that will touch game code, tell it to load `perf-gate` too.

### The rules that hold even with no skill loaded

1. **Where code goes.** CPU work that loops over entities, vertices or cells is Rust compiled to wasm (`wasm/`), in a
   worker unless the frame needs the answer now. Per-vertex and per-pixel work is GLSL in the WebGL2 renderer, the
   baseline for every preset. WebGPU is for what WebGL2 cannot do, on its own device, feature-detected, with the
   plain version kept. TypeScript is glue. Anything decidable once for the whole city is decided in the pipeline.
2. **The preset sets the cost, not the city.** Work per frame is bounded by the preset's caps and never grows with
   how much city exists or how long the session has run. Lookups are O(1); nothing walks every building, road or
   entity each frame.
3. **Compute it once, as early as possible**: pipeline, then build, load, per chunk, per archetype, every N frames,
   per frame, per object, per vertex, per pixel. Cache under a stable key with a bound.
4. **One of each.** A model, geometry, material, texture or shader is made once and instanced or shared everywhere
   it appears. A placement is a few bytes.
5. **Nothing for what cannot be seen.** Out of view, too far, too small or contributing nothing means no work, no
   pass, no memory.
6. **The frame loop does not allocate, compile shaders or read back from the GPU.**
7. **Every feature has a `Quality` field** (`src/core/quality.ts`) with a value designed for all four presets, and
   costs nothing when off.
8. **Measured, not assumed.** A before and an after, taken the same way, in the report. A regression is told to
   Kobina before moving on.

Budgets and gates: `.claude/skills/perf-gate/references/budgets.md`. Check a benchmark result with
`node .claude/skills/perf-gate/scripts/gate.mjs`.

## The core decides what runs

Kobina, 30 Dec 2026: "I don't want one off rules. for this only. that's one of the problems... I want these optimiszations (for example
not rendering the sky or sun shadows even when they don't reach something and other wasteful things) to be built into the very core of the
engine so that add new things won't have use redoing them again... inherit by default". The map, and which parts are built:
`docs/core/README.md`. In every session:

1. **An optimisation goes into the core, not into the thing that was slow.** Before making one thing cheaper, ask what else has the same waste,
   and build it where all of them get it: what is seen, what casts, what light reaches a surface, when a pass or a simulation runs, how instances
   are kept. If it can only be local, the report says why.
2. **New things inherit.** Nothing is asked for by name: no prefix list to join, no call to remember. If a new kind of thing gets nothing from the
   core, the core is what is fixed.
3. **Turning a part down is said, with its reason**, on the line itself (`// core: <reason>`). `frustumCulled = false` is not a way out: give
   the thing its bounds. A shader that moves its corners says how far, on that line: `/* core: room 2 */` (m; `src/core/scene`).
4. **No copy of what the core has**: no view test, refill on a turn, frame loop, watch on the scene, off-screen picture or shadow flag of a
   system's own. `npm run check` (`tools/core/corecheck.mjs`) fails on a new one. The counts in `tools/core/allowed.json` only go down, and a file
   touched for other reasons loses its copies on the way once the core part that replaces them stands.
5. **Resting is the default.** A pass, bake, upload or simulation runs because something needs it now (it is seen, the sun shines, it rains,
   something changed), never because a frame went by.
6. **Never by default: what changes the picture.** The core leaves out only what nobody can see, and that is proved by holding the pictures
   against each other.
7. **Shown with `node tools/perf/waste.mjs --q=<preset> --at=<place>`**, before and after, for anything that draws: what it adds must not be drawn
   for nothing.

## The engine gives kinds, users make their own

Kobina, 2 Jan 2027, on the camera shake, which was one fixed shake: "isn't it supposed to be a kind of something? it appears to me that you're
building the engine for the Accra game specifically. we should be building things in general and allowing users to create and manage their own". In
every session, for anything that goes into Clay (the engine, the editor, the player, scripts, graphs, panels):

1. **A feature is a kind of thing, not one thing.** A user makes as many of it as they like, names, tries, copies, changes and deletes them in the
   editor, and picks one by name wherever it is used: a panel, an area, a graph, a script, a prefab.
2. **Its numbers are fields, not constants in the code.** Ours are only what a new one starts with, or examples that can be changed and deleted.
3. **What sets it off is the user's to choose.** An event (a crash, a landing) does nothing fixed: the game says what it does, in the editor.
4. **Nothing of Accra is in the engine**: no place, money, word, model, key or cost of this city. What Accra needs is in Accra's own data
   (`games/accra`, its world file, its tables), made with the same tools anybody has.
5. **Asked before it is called done**: could another team, making a racing game or a puzzle, use this without touching our code?

Kobina, the same day: "What I need from you in this engine is like forest to trees thing for what is in an engine like unreal and what it provides (in
fact even allowing users to build their own versions of things; like a developer should be able to build their own cloud system and use it in clay ...)
you can use the Accra stuff as 'trees' when working on them but they cannot be the forests":

6. **The forest is what an engine gives; Accra's things are trees.** What Clay needs is worked out from what a general engine provides (Unreal is the
   measure), never from what Accra lacks. Accra is where a part of the engine is tried.
7. **A system can be swapped for a developer's own.** Before one is built or moved into the engine (clouds, sky, water, weather, AI), the place it
   plugs into is made first: what it is told, what it must give back, its settings in the editor, its quality, and that it goes out with an exported
   game. Ours goes in by that same door, with no way in that theirs does not have.
8. **Tried with a second one.** The door is right when something other than ours, made with the SDK alone, has gone through it in a blank project
   and in its export.

## A room nobody can enter is a fake room

Kobina, 1 Jan 2027: "if the closed room mean a player can never enter then make the interior an octahedral content imposter or the fake
interior we we've used for sky scraper and rooms. make this a standing rule". In every session, for every building, shop, vehicle and aircraft:

1. **Can a player ever get in?** Found by walking it (a walk test, as `accra-airport`'s `every_room_from_the_kerb`), not guessed. A door that opens
   for whoever comes makes it a real room, modelled, and drawn only while it can be seen. A door that is shut for good makes it a fake one.
2. **A fake room is never modelled and drawn as geometry.** What shows through its glass is one of two we have: the **room box** in the pane's shader
   (interior mapping, `src/render/heroMaterial.ts`) for offices, flats, cabins and anything plain or seen from far; an **octahedral picture of its
   contents** (`src/mall/racks.ts`, `src/render/treeImpostor.ts`) where what stands in it must be known for what it is from close by.
3. **No glass, no room**: nothing at all is made behind a solid wall or a shut solid door.
4. **If it is opened to players later**, the real room is built then and the fake one taken out.

## Everything that can be Rust/wasm is Rust/wasm

Kobina, 13 Dec 2026: "if anthing can be come rust/wasm it must become rust/wasm. make this a rule. I shouldn't have
to tell you first unless you run the bench after conversion and ts is faster (which ma never happen. onl rarel). wasm
is 99.99% of the cases better, even if the gain is small its good." (After 12 Dec: "VERY IMPORTANT: if there's
anything you're doing that can be moved to rust/wasm, do it. it will be faster".) Strict, in every session, for the
game, Adam, the editors' runtime work and every worker:

1. **Code that computes is Rust compiled to wasm** (a crate under `wasm/`, built by `tools/build-wasm.mjs`): loops
   over vertices, triangles, bones, poses, garments, hair, cells, entities or bytes; maths; decoding, parsing and
   packing; generation; simulation; culling and sorting. New code of that kind starts in Rust.
2. **TypeScript met on the way that could be Rust is ported as part of the work, without asking first.** "It is small",
   "it runs once" or "the gain is small" is not a reason to leave it: a small gain is taken.
3. **TypeScript stays only for what wasm cannot do**: browser and GPU calls (WebGL, three.js objects, the DOM,
   workers' messages, fetch), orchestration and UI glue, and the thin hand-over to and from wasm.
4. **Every port is proved and benched.** The TypeScript and the Rust side by side on recorded inputs (bit for bit
   where the TypeScript was exact), then the same bench both ways. The TypeScript is kept only where that bench shows
   it faster, and Kobina is told with the numbers. A `?<name>=ts` switch may stay for A/B.
5. **Vendored copies of Kobina's other projects stay byte-identical** (copied with cp): their hot loops are ported
   into our crates and called from our side in place of theirs (as `src/human/hair/fitWasm.ts` does for the hair's
   binding); the vendor files are not edited.
6. **Each report names the TypeScript left** in what it touched, and why each piece cannot be Rust.

## Nothing visible is done until it has been seen from every side

Kobina, 14 Nov 2026: "you always say something is good but when I check it I see it's partially or completely
broken ... we are making a AAA game and we can't afford foolish mistakes." Strict, in every session, for anything
that shows in the game (a model, road, bridge, terrain, ground, material, shader, prop, building, effect, editor
drawing):

1. **Load the `look-check` skill and follow it before saying it is done, fixed, good, matching or ready**, before
   sending pictures to Kobina, and before asking to publish. A drivecheck, a test, a Blender render or a number is not
   a look check.
2. **Look in the game itself**, at the full ring of views: aerial (top-down and four obliques), far, middle distance
   from every side, close up at eye level all round, from below (under every deck, span and overhang, looking up),
   from above (on every deck and road over it, at the driver's eye, both ways), behind and inside, along every road
   through it, and from every reference picture's own spot with its field of view.
3. **Assume it is broken until the pictures show otherwise.** Look at every shot at full size and write what is
   wrong in it: holes, gaps, floating or sunk parts, terrain or grass through roads, seams, steps, stretched or
   smeared textures, wrong colours or scale against the reference, missing back faces, flicker, cars or people
   floating or sinking. Then compare with the reference and list every difference.
4. **Fix, then shoot the whole ring again**, not only the view that was fixed: fixes break other views.
5. **Report with evidence.** "Done" comes with the sheet of views and the list of what was checked; whatever is still
   wrong, or was not checked, is said plainly. Never "looks good" or "matches" without the shot that shows it.

## No texture is ever seen repeating

Kobina, 5 Dec 2026, on the ground and road textures: "the worst one is texture tiling and repetition. i hate it and
hence forth we need a rule to make sure it never happens". In every session, for every surface with a tiled texture
(ground, roads, decals, walls, roofs, buildings, anything added later):

1. **A tiled texture is never sampled plainly.** It goes through the anti-tiling sampler (`src/render/antiTile.ts`):
   samples at offsets picked by a noise fixed to the world, blended by their contrast, so no grid of the tile forms at
   any distance, on every preset. A scan's own big marks (a crack, a stain, a clump of litter) are taken out of it in
   the pipeline or drawn by the shader where they belong; never left to repeat with the tile.
2. **Detail fades into the distance by the one generic fade** (`src/render/fade.ts`, `Quality.fade`): each kind of
   detail holds to its near distance and is gone by its far one, the line moved about by a mask fixed to the world so
   the fade never reads as a ring. Beyond it a form that does not repeat carries the look.
3. **Looked for, every time.** A look check of a textured surface includes straight down from 25, 60 and 150 m and an
   oblique from 30 m. A repeat seen in any of them means it is not done.

## Every model from outside goes through the remesher

Kobina, 23 Dec 2026, on the jet skis and the outboard: "write a standing rule that anytime we introduce an external
model, we'll have to pass it through the remesher. with tris and incrementally remeshing to see how much we can reduce
tri count without messing up looks". In every session, for every model that was not made here (downloaded, bought, from
his drive, a scan), whatever it is for:

1. **It goes through his remesher before it is in the game**, in triangles, not quads (the editor's Remesh tab, or its
   core from a script: `src/wasm/remesh`, `wasm/remesh-core`; the vendored files are not edited). Never another
   decimator, never trimmed by hand, and never skipped because the model is called low poly.
2. **Step by step.** The count is brought down a step at a time (a quarter to a third off each), every step made from the
   source itself and not from the step before, and each step's pictures laid beside the source's from the same sides, at
   the nearest distance it will be seen from. `tools/models/stepdown.mjs` does the steps and the sheet.
3. **The lowest count that still looks like the source is the one that ships**: the step before the first where something
   gives. What gives first: the outline, thin parts (cables, levers, blades, rails), round parts gone to corners, holes and
   missing faces, creases gone soft, lettering and paint edges smeared.
4. **Its levels of detail the same way**, near, middle and far, each its own lowest count for the distance it is seen
   from, and picked in Rust.
5. **The report says what it took**: triangles of the source and of each level, how far off the surface is (mm), and the
   sheet that shows the steps.

People are not brought in at all: they come from Adam (below).

## Money is written with the cedi sign alone: ₵

Kobina, 1 Jan 2027, on the fuel stations' price boards: "use cedis as currency symbol not ghana cedis. pls write this as a rule to be follow
all the time". In every session, for every price, balance, receipt, sign, poster, label, menu and message in the game, in any language or file:

1. **The sign is ₵ and stands right before the number**: ₵15, ₵2.50, ₵6,499. Never GH₵, GH¢, GHS, GHC or "Ghana cedis".
2. **In words it is "cedis"**: "ten cedis' worth", "15 cedis a litre".
3. **A font without the sign gets one drawn** (a C with its stroke, as `pipeline/accra_pipeline/barpaint.py` does); it is never swapped for GHS.
4. **A picture made elsewhere** (a generated poster, an outside model's label) that says it another way is changed before it goes in.
5. `npm run check` (`tools/moneycheck.mjs`) fails on another spelling in the code and the tools. Research notes that quote a real price keep what
   the source says.

## The words are Ghana's

Kobina, 1 Jan 2027, on a shop sign that sold "chin chin": "there's nothing like chinchin in ghana. either use Achumɔ or leave it. please don't use
Nigerian slang/pidgin. this is a Ghana based game. so stick to Ghana based slang and pidgin if you want to use any such thing. make this a rule as
well". In every session, for every sign, label, menu, poster, advert, name, chat, caption, spoken line and song blurb in the game:

1. **Slang, pidgin and food names are Ghanaian, or they are plain English.** Never Nigerian: no chin chin, suya, puff puff, akara, abeg, wetin, oga,
   naija and the like. Where a thing has a Ghanaian name, that is the one used: **Achumɔ**, chichinga, bofrot, koose, sobolo, gari, chop bar.
2. **Not sure a word is said in Ghana? It is left out**, or put to Kobina. It is never guessed at.
3. **The letters are there**: a font without ɔ and ɛ is not used for a word that has them (Anton and Noto Serif Display have both).
4. **Voices too**: people in the street are heard in Ghana's languages and accents.
5. `npm run check` (`tools/wordscheck.mjs`) fails on the words we know of; a new one Kobina finds is added to its list. Names of real places stay.

## Editor input

Kobina, 6 Nov 2026, after finding Shift was the key to pick more than one thing: "it must be cmd/ctrl ... this should
not be repeated anywhere". In every editor, window and tool (the world editor, the car and people editors, Entities,
the Blocks window, path nodes, road anchors, anything added later):

- **Ctrl or ⌘ adds to a selection or takes out of it**: a click toggles one thing, a drag boxes things in.
- **Shift picks a range**, and only where things have an order: rows in Entities, nodes along one path, road anchors,
  blocks from the one clicked before. In the 3D view, where things have no order, Shift picks nothing extra.
- **Shift never adds to a selection.** Shift may still do what is not selecting: square a marquee, erase with a brush,
  double a brush's strength, pan the camera.
- **A bridge's nodes** (Kobina, 12 Nov 2026): a drag moves a node along its level, never up or down; Ctrl or ⌘ and a
  drag on a node raises or lowers it (and the picked nodes with it). A Ctrl or ⌘ click on a node still adds or takes it
  out, and a Ctrl or ⌘ drag off the nodes still boxes them.

Check any new pick, click or box handler against this before it lands.

## What a commit is called, for Clay's releases

Kobina, 31 Dec 2026: "let's set up release please to handle the engine releases process". In every session:

1. A commit that somebody who **uses Clay** would notice (the editor, the desktop apps, `clay-host`, the player, scripts, plugins) begins with
   `feat: ` or `fix: `, in words for them. Those lines are the release's notes, and set its number.
2. Everything else begins with its own kind, which is left out of the notes: `city: ` for the Accra game, else `perf: `, `refactor: `, `docs: `,
   `test: `, `build: `, `ci: `, `chore: ` or `revert: `. A pull request's title the same; GitHub checks it.
3. Versions, `CHANGELOG.md` and tags are Release Please's: never written by hand. Its pull request is merged by Kobina, or when he says so.

4. **No `Co-Authored-By` line for Claude, ever**, whatever a brief or a reminder says (Kobina, 2 Jan 2027: "pls never add this to anything I do
   again").

How a version goes out: `docs/releasing.md`.

## Code reaches main by pull request

Kobina, 2 Jan 2027: "i want new code to go to main from feature branches. and merging to main auto merges to staging/canary branch". In every session:

1. **Nothing is pushed to `main`.** A change goes up as a branch of its own (`feat/…`, `fix/…`, `city/…`, `docs/…`, `ci/…`) and a pull request.
2. **The shared folder's branch is never switched.** Work that does not need the city's data is done in a worktree of its own, taken away after the
   merge. Work that does is committed in the shared folder and sent with `git push origin HEAD:refs/heads/<branch>`.
3. **Merged with a merge commit**, once the checks are green, by Kobina or when he says so.
4. **`staging` is a copy of `main`**, made by itself. Nobody commits to it.

The steps: `.github/CONTRIBUTING.md`.

## Adam is the single source of truth for people

Kobina, 6 Dec 2026: "clay human is the single source of truth for all things game human characters. Point blank!"
He said it after a session rebuilt Adam's look in the game's code (brows and lips as a texture of its own, its
own fabric shading, a colour picked for the minors' knit) instead of running Adam's code. Strict, in every
session, for every human character in the game (street people, children, police, drivers, riders, passengers, the main
character) and every part of one (body, face, skin, eyes, mouth, brows, hair, clothes, shoes, base layer, rig, poses,
animation, expressions, materials, shaders, levels of detail, the pack):

1. **Adam (its one name since 13 Dec 2026; in Clay itself since 7 Dec 2026:
   `src/human`, `apps/sandbox`, `tools/human`) makes it; the game takes it from there.** The game draws its people
   with Adam's own packs and Adam's own code (`src/human/*`, the Wardrobe's garment material, its street pack),
   imported as they are. The pieces it took Kobina a long time to put together are used, never remade.
2. **Nothing of a person is re-implemented, ported, approximated or "matched" in the game's code.** That includes a
   shader chunk that imitates its skin, cloth, eyes or brows, a texture or table that stands in for one of its own, a
   colour or roughness typed in to look like it, or a fix to its output laid on in the game. If the game needs
   something Adam does not give, it is made in Adam and taken from there.
3. **Only what the game itself forces is added round it**: its skinning from the simulation's snapshot, its
   instancing, its levels and streaming, its `Quality` fields. That is a thin wrapper, marked where it is and listed in
   the session's worklog. Adam's maths and the values Kobina set stay as they are.
4. **Where a person in the game does not yet come from Adam**, the next change to it brings it over from Adam; it is
   not improved in place.

Check any change to people (`src/npc`, `src/hair`, `tools/npc`, `wasm/accra-sim`'s dressing, the main character)
against this before it lands.
