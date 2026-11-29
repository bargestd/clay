# The hero's life: paces, tiring, sweat

Kobina, 18 Nov 2026: "let's add more life to our hero: moving should be jogging now, walking when ctrl/cmd is held and
running when shift is held as we already have. running and jogging for a while should cause sweat and tiredness (based
on distance and), getting tired should change running to jogging and jogging to walking after a while. hero regains
some amount of energy after walking for a while but not 100%. more sweat should wet the top clothes. let's test these
in isolation first".

## What was built (18 Nov 2026, uncommitted)

**Where to try it:** `/playground/stamina.html` on a dev server ("Tiring and sweat" on `/playground.html`), and since
the evening of 18 Nov **the game itself** (Kobina, after trying the page: "Yes, switch on"): `tiring: true` in
`src/main.ts`'s GameMode options. The tiring and the sweat run where a page asks for them (GameMode option `tiring`:
the game, and the playground page whose subject has `hero`); the other playground pages turn `stam.on` and `sweat.on`
off when their worker starts, so a test of paces or kerbs is not cut short by a tired player.

**Keys** (`src/game/input.ts`, these are live everywhere): a direction alone is a jog (2.9 m/s, what moving was),
Ctrl or ⌘ held a walk (1.4), Shift a run (5.2); both: a walk. Crawling moved from Ctrl to **Z** (my choice: Ctrl was
its key). `BTN.walk` 16384 / `B_WALK`. ⌘ is second best in a browser, and the file's header says why:
- macOS sends a page no key-up for other keys while ⌘ is down, so a direction pressed with ⌘ stays pressed until ⌘ is
  let go (then every direction is let go);
- ⌘W closes the tab and no page can stop it: with ⌘ or Ctrl down and a direction, `beforeunload` asks first; ⌘A, ⌘S
  and ⌘D are prevented;
- Ctrl with the arrow keys is Mission Control on macOS; on Windows and Linux Ctrl+W is what ⌘W is here.
Checked with made-up key events only: the real ⌘W in his browser is not tried.

**The rules** (`wasm/accra-phys/src/stamina.rs`, the player only, stepped in `lib.rs` after the people; tunables in
`tune.rs`, groups "Tiring" and "Sweat", 19 of them; `foot.walk` is now the walk, `foot.jog` the old pace):
- `energy` 0..1: spent by the metre faster than a walk. A fresh run lasts `stam.runFor` 300 m before it falls to a
  jog (at `stam.runNeeds` 0.3 of the energy), a fresh jog `stam.jogFor` 1,500 m before it falls to a walk; uphill a
  metre costs 1 + `stam.slope` 6 x the grade. Walking gives it all back in `stam.walkBack` 90 s, standing in 45 s.
- `tired` 0..0.5, deep tiredness: `stam.tire` 0.3 of what is spent. The energy only comes back up to 1 - tired, and
  walking does not take tiredness away; standing still, lying or sitting at the wheel does (`stam.restFor` 300 s from
  the deepest). This is his "some amount ... but not 100%".
- the fastest pace there is energy for (`level`), lost at one level and back `stam.back` 0.2 higher, so it does not
  flicker. `lib.rs` asks no faster pace than that whatever key is held.
- `sweat` 0..1 on the skin: by the metre jogged or run, the same for both (`sweat.for` 1,500 m to drenched), drying
  in `sweat.dry` 300 s while he does neither. `wet` 0..1, his top: soaks towards (sweat - 0.35) / 0.65 in
  `sweat.soak` 45 s, dries in `sweat.clothDry` 600 s.
- out of breath (`pant`, eased; `character.rs breathe`): the chest heaves, and winded or deeply tired the back and
  head sink forward (`stam.pant`, 0 hides it). Not asked for: without it tiredness showed only as "he will not run".
- `stam.rate`: all of it N times faster, for a test.
- "based on distance and": the sentence stopped there. Taken as distance and pace (a run costs more a metre), plus
  the slope. Ask him what the second thing was.
- Snapshot: `S.energy` 33, `tired` 34, `sweat` 35, `wet` 36, `pace` 37 (level + 4 x the pace asked). Wasm exports
  `stamina()` (into scratch) and `stamina_set(energy, tired, sweat, wet)`.

**The sweat drawn** (`src/npc/hero.ts`, `materials.ts heroMaterial`, `Quality.heroSweat`: Low 1, Medium, High, Ultra 2):
- `sweatOrder`: once at load, a byte a vertex (51 kB full level, 17 kB light): how soon it shows. Skin by place (the
  forehead 0.06 .. the hands 0.58, legs 0.6); his tops by distance from where they wet first (`WET_FROM`: the spine,
  the shoulder blades, the collar, the armpits, the breastbone, the small of the back, the belly), each with a core
  that comes in at once. In TypeScript at load, not in the pack, so the places can be moved while he judges them;
  it belongs in `tools/npc/hero/build.py` once he is happy.
- the material compares that order with `heroSweatUniform` (x skin, y top; `draw.ts` sets it from the snapshot): skin
  roughness towards 0.3 and a tenth darker, eased over the whole range; cloth darker and deeper in colour with a 1 cm
  edge, damp at the edge and soaked a hand in; at 2 the edge wanders by two octaves of value noise in his rest pose.
- The People window draws him dry (it sizes and colours his clothes).

**The page** (`playground/stamina.html`, `subjects.ts` `stamina`, `Panel.tsx`): the main character (not the street's
man) on the 1 km straight; buttons Fresh / Winded / Worn out, Dry / Sweaty / Drenched, sliders for the sweat and the
top's wetness, "All of it faster", views of his front, back, sides, face, chest; the read-out with bars (energy with
a tick at the most a walk gives back). Scene `stamina`, `PgStatus.stamina`. `window.__pg` now has `frame()`.

## Checks

- `cargo test --release --lib` (wasm/accra-phys): 6 pass, 5 of them `stamina::tests`.
- `cargo run --release --example tire`: the paces through the whole game step and the keys' bits: 2.88 / 1.39 / 5.16
  m/s; Shift from fresh: a jog after 301 m (58 s), a walk after 749 m (212 s; energy 0, tired 0.30, sweat 0.50, top
  0.23); walking 1 min: energy 0.68 and a run is back; 3 min: 0.70, no more; standing 3 min: rested.
- In the page (made-up key events, :5271): the same paces; at `stam.rate` 10 a run fell to a jog at 6 s and a walk at
  21 s, a walk gave back 0.70; ⌘ let go lets the direction go; one of two Ctrl keys let go keeps the walk; Z crawls.
- On `/playground/foot.html` (tiring not asked, as the game): 6 s of running, energy still 1.
- `examples/draincut.rs` does not compile (`Statics::mesh` takes a fifth argument since an earlier commit): not this
  session's, left alone. Every other example builds.

## Look check (18 Nov, High at 1744 x 1600 unless said)

Tool: `tools/look/hero.ts` (22 views round him: `H.level(sweat, wet)`, `H.shoot(folder, tag, views)`), shots in
`docs/screens/look/hero-sweat/` (git-ignored); sheets `sheet-1-top.jpg`, `sheet-2-skin-shirts.jpg` there.
Shot: the 22 views at six levels (dry, top 15, 30, 50, 75, 100 %); his tie-dye tee and long-sleeved V-neck at four
levels; Low (light model, plain edge) at four; mid-run and mid-jog at 50 %; fresh and worn out standing, four moments
of a breath.
Found and fixed: the first noise was 8 mm cells and read as pixels (now 7 and 2.5 cm blobs); a soft edge read as a
shadow (now 1 cm); a patch began as a speck (cores); sweaty skin at roughness 0.2 was polished bronze (0.3, and eased
over the whole range).
Still wrong or not checked:
- night: the page has no night; the game at night not looked at;
- Medium not shot on its own (Low's model with High's edge);
- the city game itself not run with this build (the foot page shares its code path);
- soaked, the whole top is evenly darker: it reads as wet only beside a dry shot;
- on the tie-dye print the patches are faint;
- seen in the dry shots too, so not this change, and not touched: black triangles at his tees' sleeve hems and under
  the V-neck's arms at the back; a see-through sliver at the hip between the hem and the waistband.

## Perf: the hero's tiring and sweat

```
Scales with: nothing (one person). Physics: one step of four numbers a physics step. GPU: his own pixels.
Frame, sweat code in his program against left out (his material swapped on one page, 12 rounds x 120 synchronous
renders each with a 1-pixel read, M3 Pro, 1744 x 1600, High, drenched = every skin and top pixel in the branch):
  close on his chest (he fills the frame): 1.762 -> 1.812 ms (+0.045, median of the pairs)
  the game's camera behind him:            1.657 -> 1.662 ms (+0.008: inside the noise)
  drenched against dry, same program (8 rounds x 200): chest 2.306 vs 2.299, game 2.031 vs 1.985: no difference
Draws / triangles: unchanged. Programs: 1 for him as before (one variant by preset). GPU: +51 kB (17 kB light level).
Main thread: one Vector2 set a frame; at load one pass over his vertices (51,377).
Worker: Stamina::step 11.6 ns a physics step (native, 20 M steps); a step on foot with it 19 to 21 us native.
Download: wasm 2,382,858 -> 2,392,711 B (+9.9 kB).
Per preset: low 1 (plain edge), medium 2, high 2, ultra 2 (noise edge); 0 leaves it out of his program.
Bench flight: not run: the flight has no player on foot, and nothing of this runs without the game.
Not measured: the game's frame in the city with him in it; Low and Medium's cost on their own hardware; wasm step
time in the page.
```

## Gotchas

- A page's frame time drifts as it ages (the same setup: 1.5 ms, then 2.0 ms twenty seconds later), so two page loads
  cannot be compared. A/B on one page: `q = __pg.life.o.q; q.heroSweat = 0; off = __pg.life.kit.hero(d.u, d.liveTex,
  d.hero.model)` (`d = __pg.game.draw`), then swap `d.hero.mesh.material` back and forth, warmed first.
- A hidden Browser pane gives the playground no animation frames (rAF 0 in 1.5 s although `document.hidden` is false):
  the page's snapshot stays zeros, the player never goes to the page's start, keys do nothing. Not a fault of the
  page: `setInterval(() => __pg.frame(), 16)` pumps it; `tools/look/hero.ts` calls `frame()` itself.
- Set a level, then hold the time: held, the worker writes no snapshot and the page keeps the old numbers
  (`H.level` sets, waits, steps once).
- A page shot in its first seconds on Low shows the street's faceless man: his model had not come yet.
- The hero's levels are fetched late; `__pg.game.draw.hero` is null until then.

## Switched on in the game (18 Nov, evening)

- `src/main.ts`: `tiring: true`. Nothing else changed in the game's code.
- Run in the city on the look server (`tools/look/run.html?game=1&ui=0&q=high&bm=kotoka-runway`), made-up keys: jog
  2.90, Ctrl 1.40, Shift 5.06 to 5.14 m/s; at `stam.rate` 10 the run fell to a jog at energy 0.30 (6 s), walking gave
  back up to 1 - tired. (Kobina was pressing keys in the same pane tab during that run: its later lines mix his keys
  with mine.) Physics step in the city: 0.07 to 0.13 ms (`game.note`).
- **His saved outfit has the hat, the top and the shoes off** (`public/edits/world.json` settings.hero `off:
  "hat,tee,shoes"`, shirt `vneck`: his own, never overwritten). So in his game today only his skin shows sweat; the
  wet top shows once he has a top on. For the shots the top was put on in the page's memory only
  (`heroRings.setRingEdits({ ...saved, off: 'hat,shoes' })`).
- Look check in the city (Oxford Street, High, `tools/look/hero.ts` `cityViews` + `cityLevel` through ring.ts; shots
  in `docs/screens/look/hero-sweat-city/`, sheets `sheet-3-city-day.jpg`, `sheet-4-city-night.jpg`):
  - day, bare as saved: dry and drenched, 4 and 8 views; day, top on: dry, 50 %, soaked. Reads as on the page: skin
    shines without going chrome under the city's lighting and post chain, the top darkens in patches then whole.
  - **night: he draws grey and stippled** under a street lamp (his colours gone to the lamp's grey, a screen-door
    stipple with moire rings over skin and cloth, close and far). The same with `qset=heroSweat:0` (no attribute, no
    sweat code in his program): **not this change**, it was so before; cause not looked for (the night pools on a
    finely tessellated skinned mesh is a guess, untested). The sweat cannot be judged at night until that is mended.
- Frame in the city, sweat code in his program against left out (his material swapped on one page, soaked and
  drenched, `lighting.render` run synchronously with a 1-pixel read, 2240 x 1400, High, day, Oxford Street, 10 and 8
  rounds x 30): the game's camera 18.472 -> 18.438 ms (-0.10), close on his chest 15.150 -> 15.130 ms (+0.08): inside
  the noise both ways. (Those frame times are not a frame rate: synchronous renders at that size while another
  session's game page shared the GPU.)
- Not done: the bench flight (no player on foot in it); Low and Medium in the city; the real Cmd+W in his browser.

## More gotchas (the city run)

- A background tab of the Browser pane is frozen (its timers and fetches hang): one game tab, in front.
- With the pane hidden, a page runs at full speed for about five minutes after its load, then its timers crawl
  (run.html's worker timers too, this time): take a ring inside that window, reload for the next. A navigation away
  from a page in that state hangs until `navigate {force: true}`.
- Two bookmarks start the player badly for a run test: `kwame-nkrumah-interchange` puts him in a walled yard,
  `kotoka-runway` drops him from the camera's height (he lands after a few seconds).

## Night stipple and the clothing tears (18 Nov, late)

Kobina: "yes fix it [the night stipple] and then let's fix an issue with the hero when you put clothing on them. the
human body has tears between their neck and shirt collar, upper arm and sleeve, ankle and footwear. I don't know the
cause so you'll have to investigate to find out why".

### The night stipple: two faults in the shop and lobby lights

Found by switching one part of the night frame off at a time on the live page, with a number for "how stippled"
(mean step between neighbouring pixels on his back): 5.57 as it was, 0.015 with the night light pass off, unchanged
with AO or the sun's shadows off. His light under a shop front comes almost wholly from that pass (`NightLightsPass`,
`src/render/lighting/nightLights.ts`: the authored buildings' lobby lights as spheres added to the scene from depth).

1. **The stipple.** The pass took each pixel's surface direction from the change of its *world* position across the
   pixel. A float holds a place kilometres from the map's origin to about half a millimetre, which is a pixel's size
   on anything within a few metres, so the direction flipped from pixel to pixel. Now taken in view space and turned
   to the world: 5.57 -> 0.22, the same brightness. This mends every surface near the camera under those lights, not
   only him.
2. **The grey.** With the stipple gone he was a faceted grey clay figure: the pass knows no surface's colour (it adds
   the same 0.35 grey to everything) and its direction is flat across each triangle. Now **he lights himself** by those
   lights: `heroMaterial` adds up the `Quality.heroPools` (High, Ultra: 8; Low, Medium: 0, they have no such pass)
   lights that light him most through three's own direct-light sum, with the pass's fall-off and cone, on his own
   colours, smooth normals and shine; and he writes stencil bit 0x40 so the pass leaves his pixels alone.
   `NightLightsPass.strongest(x, y, z, n, P, D, C)` picks them (a walk over the lights known, 1,073 on Oxford Street:
   0.33 ms cold), `src/game/draw.ts pickPools` calls it when he has moved half a metre or the lights have changed, at
   night only. He is drawn last of the solid things (`renderOrder` 30) so the bit is only where he shows.
   The stencil bits in use are listed at `SELF_LIT` in nightLights.ts (1 drains, 0x80 flattened shadows, 0x40 this).
   Not done: the street's people and vehicles still take those lights as grey (they are far more than one and would
   need the light on a map, not a list); a car's head lamps on him are the pass's still.

### The tears: four causes, and one left

Checked in the model's data first: with only the trousers on (his saved outfit) 455 vertices of his hands and 684 of
their triangles were hidden and never drawn; with a top on, 639 of his neck's 883 vertices and 88 under his jaw.

1. **Skin wrongly hidden.** `dress.py` marks skin hidden under a garment where a line straight out of it meets the
   cloth within 7 cm (12 for a shirt): that takes skin in the open beside cloth (his hands by the trousers, his neck
   over the collar, his ankle over the shoe) and hides skin right up to every opening, so the cloth sliding on him
   as he moves shows the hole behind its edge. New: `tools/npc/hero/uncover.py`, a step over the built pack. A
   vertex stays covered by a garment only if fewer than 3 of 40 rays within 65 degrees of straight out of it get
   30 cm away past his body and that garment (each garment by itself), and it is more than 2.5 cm (shoes 1.2) over
   his surface from skin that garment leaves open, and it is not his arm or hand under the trousers or shoes; all of
   that only within 15 cm (shoes 3) inside one of the garment's openings (its rings' planes); and skin that stands
   through the cloth by up to 4 cm (or half his thickness there) stays covered, as before. Level 0: his body's drawn
   triangles 29,134 -> 33,941, hidden 26,730 -> 21,923; level 1: 6,424 -> 7,630. 13 s a run; it marks the pack
   (`uncovered` in hero.json) and will not go over one twice.
2. **Cloth had no inside.** His material drew one side only, so every opening (the collar round his neck, a sleeve's
   end, a trouser leg's) showed the world through it. `heroMaterial` is two-sided now for his clothes and shoes; his
   skin's, eyes', teeth's and hair cards' back faces are discarded on the first line of the fragment shader.
3. **Triangles wound inside out** (holes in the cloth): 101 to 142 a shirt, 129 of the trousers, 53 of his skin:
   `uncover.py rewind` winds each as its corners' normals face.
4. **Black cloth under the arms.** `build.py pictures` multiplied each shirt's colour by its occlusion picture, which
   is black under the arms (baked with his arms down) and black outside the panels: 541 of the tie-dye's triangles
   drew jet black. Now the panels' values are spread 32 px past their outlines (their mask drawn from the source
   mesh's UVs) and nothing is darker than `FOLD_FLOOR` 0.65.
5. **Left, and still wrong: the cloth under his arms is crumpled.** `dress.py` fits a shirt with his arms raised and
   brings it down with them; the cloth between sleeve and body ends as a wad of folded faces (181 to 304 sharply
   folded edges a shirt, nine in ten of all it has). It shows as a lump behind each arm standing and a flap running,
   now in the shirt's own colour instead of black. Relaxing those faces in the pack was tried and taken out: smooth
   as he stands, spikes out of his shoulders as he runs (the moved vertices keep their old bone weights). It is the
   fit's to mend in `dress.py`, with the weights. Also left: small holes at the tie-dye's and colour-block's sleeve
   hems (the reduced meshes), skin flecks at the waistband with his own narrowed hips edit (as before).

**The builder cannot run today**: `build.py` fails in `rig.weights` ("index 33 is out of bounds for axis 1 with size
18"): the street man's skeleton it borrows from has more bones than when the hero was built (1 Nov). Not mended here.
So the pack was not rebuilt: `uncover.py IN OUT` went over the live pack, and `build.py --pictures [--out=DIR]`
(new) wrote the three shirts' atlases alone (checked first: unchanged, it reproduced the live atlas byte for byte).
`build.py pack` calls `uncover.patch` on what it writes, so a rebuilt pack has it.

**Live** (his "fix"): `public/data/v1/npc/hero.json`, `hero0.bin` (2,864,076 -> 2,783,724 B), `hero1.bin`
(987,948 -> 959,114 B) and the six shirt atlases. The old pack is in `models/hero-stage/live-backup-2026-11-18/`
(git-ignored); the staged copy in `models/hero-stage/npc/`.

Also: his clothes are drawn before his body (`hero.ts recull`), so skin under cloth is behind its depth when it comes.

### The look page stopped answering: mended

`tools/look/run.html` ticked a frame every 16 ms from a worker whether or not the last frame was done. On a loaded
machine a frame takes longer, the ticks piled up without end and the page answered nothing (a script from the pane
timed out at 45 s, again and again; it looked like a hang in my code and was not). A tick that comes sooner than half
a period after the last frame ended now draws nothing.

### Look check

Shots in `docs/screens/look/hero-night/`, `hero-tears/`, `hero-city2/` (git-ignored).
- Night, city, Oxford Street, High: 22 views of him bare under a shop front (lit by his own lights: his skin, face
  and shading right, no stipple, no edge round him); 12 views dressed, dry and wet, standing between parked cars away
  from the shop fronts (dim from behind, his front a silhouette against the lit pavement: the scene's own night
  level).
- Tears, test page, High: 20 views (collar from four sides, each sleeve from four, each hand, the waist, the ankles
  from four) of the V-neck, the tie-dye, the colour-block and his saved outfit, standing and mid-run, before and
  after; Low (the light model): 12 views standing and running.
- City by day, High: 22 views in his saved outfit and 22 in the tie-dye with shoes.
Still wrong or not checked: 5 above; a wet top under a shop light at night (he stood away from one in that run);
Medium and Ultra; the People window (it draws him with the same material: not opened); kneeling, crawling, falling,
sitting in a car; his hat on.

### Perf: the main character's lights, two-sided clothes and kept skin

```
Scales with: nothing (one person). His lights: at most 8 (Quality.heroPools), picked when he moves 0.5 m.
Frame, old pack + old material -> new, swapped on one page, synchronous renders with a 1-pixel read, M3 Pro,
tie-dye top and shoes on, medians of 12 rounds, a same-against-same round beside each as the noise:
  test page, High, 1744 x 1600, day (no lights of his: no lighting chain there), 50 renders a round:
    the game's camera: 1.655 ms  +0.053 (noise +0.027)      close on his chest: 1.697 ms  +0.092 (noise +0.012)
  test page, Low (light model), 1744 x 1600, 60 renders a round:
    the game's camera: 1.676 ms  +0.000 (noise +0.012)      close on his chest: 1.744 ms  +0.093 (noise -0.046)
  city, Oxford Street, High, 2240 x 1400, 10 renders a round, the machine busy and the pane in use for part of it:
    day:   the game's camera 13.6 to 13.8 ms  +0.17 to +0.25 (noise +0.03)   chest 14.1 to 14.6 ms  +0.26 to +0.45 (noise -0.08 to +0.10)
    night (4 of his lights in reach): camera 13.9 to 15.8 ms  +0.16 to +0.25 (noise +0.05)   chest 16.8 to 21.0 ms  +0.21 to +0.46 (noise -0.09)
  The pass's stencil test alone: +0.04 (noise +0.06); his stencil write alone: -0.03: neither measurable.
Triangles (tie-dye, shoes): 50,294 -> 54,692 at his full level; 13,364 -> 14,627 at his light one. Draws: unchanged.
Programs: one for him, as before (a variant by preset). GPU: his pack 109 kB smaller.
Main thread: the pick of his lights, 0.33 ms cold for 1,073 lights, when he has moved 0.5 m at night, else nothing.
Download: hero0.bin -80 kB, hero1.bin -29 kB, shirt atlases +1 to +15 kB each.
Per preset: low 0, medium 0 (no night light pass there), high 8, ultra 8; two-sided clothes and the pack on all.
Bench flight: not run (no player on foot in it).
Not measured: Medium and Ultra; the city on Low; a quiet machine for the city figures (they are a quarter of a
millisecond in fifteen, taken beside other sessions' pages, and the clean test-page figures are a fifth of them).
```
High's ceiling for one feature is 0.5 ms and Low's 0.1: inside both by the clean figures, inside High's by the
city's.
