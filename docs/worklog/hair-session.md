# The street's hair: Kobina's hair project as the NPCs' hair

Kobina, 19 Nov 2026: "I've got a new hair system in /Users/kobina/WebstormProjects/web-3D-hair-PoC — bring it in as our
new hair system, by default, wire the hairstyles into the NPCs. choose the lowest fidelity for now. removing the old
hairs we had and the tooling around it. and replacing the tooling with the new one".

## What was built (19 Nov 2026, uncommitted)

**His project, as it is.** `src/hair/vendor/` is his `src/` copied with `cp` (README there); `tools/hair/vendor/` is the
rest of his project the tools use (his `index.html`, `public/textures`, `public/thumbs`, `scripts/bake-head.ts`).
Nothing of his is edited, but one line (29 Nov 2026, Kobina's yes): `hair/worker.ts`'s `/// <reference lib="webworker" />`
is an `// ACCRA` comment instead, as it made every global key and mouse event in the project a plain `Event` (74 type
errors, `npm run build` stopped at its type check). The file uses nothing from that lib. A fresh `cp` of his `src/`
brings it back: take it out again.

**The street people's heads** (`tools/hair/heads.py`, `tools/hair/heads/{m,f}.glb`, `heads.json`, and his
`bake-head.ts` output in `tools/hair/heads/{m,f}/`): the Sketchfab man's and woman's bald heads, fitted by his own bake
to his reference cranium (scale 0.843 for the man, 0.971 for the woman).

**The bake** (`tools/hair/bake.ts`, `bun tools/hair/bake.ts`, about 7 s for the sixteen): runs his `HairSystem`
headless on each street head and keeps level 3, his coarsest (what his glTF export gives a game). That level is the
style's cards, the stand-in cards for short hair and an afro's coat, and an afro's body. One change of place: each
head's fit is undone, so the cards sit on the street heads in their rest pose. Long hair is grown against the head
joined to a neck and shoulders (`bust`). Writes `public/data/v1/npc/hair.bin` and `hair.json`, plus each slot's scalp
map: how much of the skin shows as hair, as his head material paints it. Options: `--only=3,11`, `--stats`,
`--slots=<file>`. A rebake is byte-identical.

**The slots** (`src/hair/slots.ts`): the simulation's sixteen hairstyles (a man's eight, a woman's eight, ped.rs) are
sixteen of his styles with his settings, grooming and hairline, as built in `SLOT_DEFAULTS`. The head tie's slot (13)
is now a short ponytail sleeked flat. The editor saves changes in the world edits, `settings.hair` (`s0..s15`, `c0..c3`).
`headScalp(sex)` gives each street head its own hairline and ear clearance (see the look check below).

**In the game** (`src/hair/street.ts`, `src/hair/scalp.ts`, `src/hair/library.ts`, `src/npc/life.ts`, the sim's
`out.rs` `H_HAIR` lists):
- a draw per style in view, instanced over the people within `Quality.hairCards` who wear it, riding their head bone,
  lit by his Marschner hair shading, dissolving over the range's last fifth;
- the people's skin under the hair, and wherever no card is drawn (far level, beyond the range, under a cap or a load),
  takes the hair's colour from the style's scalp map;
- built people (Low and Medium) wear the styles through `BUILT_FIT`, fitted at the crown.

`Quality.hairCards`: 8 / 15 / 25 / 35 m (Low / Medium / High / Ultra); 0 = no cards and nothing fetched for them.

**Removed:** the old hairstyles. Gone:
- `src/npc/hair.ts`, `hairLook.ts`, `hairShell.ts` and `Quality.hairShells`;
- `tools/npc/people/hair.py` and `lowhair.py`;
- the hairstyle geometry in the people pack (rebuilt without it).

Brows, lashes and beards are kept: `tools/npc/people/facehair.py` and `src/npc/faceHair.ts`.

**The tooling:** his editor is the hair tool.
- People library → Hair tab: his viewer in the stage (`/__hair/editor?head=m|f&style=`, served by `tools/vite.hair.ts`
  from the editor's own origin, so the two share his localStorage `hair-groom-v1`).
- `src/editor/ui/hairTab.tsx` hands a slot to his viewer and takes the grooming back, and sets his LOD menu to 3.
- Panel: Style, Weight, colours, "As it came", and Bake. Bake POSTs the record to `/__hair`, which runs the bake and
  swaps the new pack into the street with no reload (`life.reloadHair`).
- Save keeps the record in the world edits.
- "Wider" opens his viewer over the whole window.

**Servers** (`.claude/launch.json`):
- `accra-hair` :5297: the look server, shots to the scratchpad;
- `accra-hair-editor` :5296: the editor with his viewer;
- `hair-poc` :5298: his original project, for comparison.

## The look check (19 Nov, High, in the game, frozen street: `docs/screens/look/hair-views.js`)

Rings of 8 to 15 views round each head: close front, both sides and back, 1.4 m round, from above, and at 8 and 20 m.
They were taken at a bus shelter in shade (afro taper, sponge twists, curly afro, box braids) and in the open sun (360
waves, feed-in cornrows, a grey afro puff). Each was compared with his viewer at LOD 3, on the same street head and in
the same colour.

Found and fixed:
1. **The man's hair came down to his brows and over his ears**, in his viewer too on that head: his hairline and ear
   clearance are drawn for his reference face. The street man's face is shorter on the same cranium. Measured in his
   head space against his `head.bin`: nose +16 mm, ears +17 mm and 3.5 mm back. The woman is within 5 mm of his.
   `headScalp()` raises the man's hairline and ears by that much (fades are measured from the ears, so they rise
   too). The bake and the editor use it wherever a slot has no hairline of its own.
2. **The scalp paint left out his follicles' mean shade** (0.375 of the coverage): short styles on dark skin read as
   bald with flecks. It is added in `scalpCover`.
3. **A man's scalp got 0 to 22% of its paint** (`src/npc/materials.ts`): the style, the sex and the head weight shared
   one varying, and the weight was decoded wrongly. Now `32 + style + 16 × woman` is the integer part (the same at
   every vertex of a person) and the weight is the fraction. Body pixels still skip the lookup.

Seen and left (the lowest level's own look, the same in his viewer):
- feed-in cornrows break into patches;
- sponge twists are hard triangular shards close up;
- an afro's mass is near black in shade (melanin 1 has no sheen where no sun reaches it);
- grey hair paints the pulled-back sides flat light grey.

## Measured (19 Nov, High, Browser pane, canvas 2630 x 1856 at dpr 2, M3 Pro)

**The first numbers written here (0.002 to 0.003 ms a draw of all hair) were wrong and are withdrawn.** They synced on
a `readPixels` of the canvas, which does not wait for the work drawn into `composer.inputBuffer`; they timed the
submission, not the GPU.

Method now: the street frozen (`setFrozen`) at the bus shelter (2201.5, -6024), three heads with cards at about 5 m.
The scene pass only, rendered synchronously into `composer.inputBuffer` K = 3 times, then
`readRenderTargetPixels(inputBuffer, 0, 0, 1, 1, Uint16Array)` while it is bound (it waits for that target). Two
measures, 15 interleaved rounds in random order, medians:
- **on/off**: the hair meshes' `visible` false against true;
- **one more draw**: every hair mesh drawn N = 20 extra times in its `onAfterRender` (`renderBufferDirect`), the
  difference over N.

| Heads | Level | Scene pass, base | Hair on/off | One more draw of all hair | One more draw of all bodies |
|---|---|---|---|---|---|
| as built (slots 1, 4, 14) | LOD 3 | 7.79 ms | 0.06 ms | 0.041 ms | about 0.8 ms |
| as built | LOD 0 | 8.08 ms | 0.16 ms | 0.41 ms | about 0.8 ms |
| heaviest (every slot weight on afro / curly afro / box braids) | LOD 3 | 7.89 ms | 0.05 ms | 0.077 ms | about 0.8 ms |
| heaviest | LOD 0 | 8.24 ms | 0.36 ms | 0.57 ms | about 0.8 ms |

The base differs by 0.3 to 0.35 ms between the two packs' runs (taken minutes apart, the machine shared): that is the
noise floor of a one-pack-a-page comparison, so read the on/off and per-draw columns, which are taken inside one run.

Triangles a head: LOD 3 616 (short locs) to 5,692 (an afro); LOD 0 8,210 (360 waves) to 63,420 (curly afro).
Pack: hair.bin 1.32 MB at LOD 3, 20.9 MB at LOD 0 (+19.6 MB download); the life system's GPU estimate 52.3 MB with
LOD 3, 70.9 MB with LOD 0 (+18.6 MB). Box braids at LOD 0 pass 65,535 vertices and take 32-bit indices (`wide`).

Before (the old hairstyles): not re-measured with the corrected method; the old figure (0.0024 ms, canvas read) is as
wrong as the others. The people pack fell by 2.85 MB without the old hairstyles (people.bin −0.29, people0.bin −0.68,
people00.bin −1.88 MB).

## LOD 0 on trial (19 Nov, Kobina: "let's use LOD 0 and see how it performas", then "test it on high")

`bun tools/hair/bake.ts --lod=0` bakes his game-engine export at level 0: his finest cards, the stand-ins at that level
and an afro's body. It is not his viewer's LOD 0, which adds strands (2e6 a square metre) and shells; those are not
in his export and were not brought. **The live pack is LOD 0** (backups in the session's scratchpad: hairpack-lod3,
hairpack-lod0). The bake's default and the editor's Bake button are still level 3, and the editor's viewer still opens
at LOD 3: pressing Bake now puts LOD 3 back.

Seen at the shelter, High, in shade, close (0.7 m) all four sides and 1.4 m:
- sponge twists: soft coils on top instead of LOD 3's hard shards; the fade at the sides and back reads;
- afro taper: fuller, finer edge at the temples; from behind still a flat black mass to the nape;
- curly afro: bigger and denser, the curls hang to the brows; in shade still a near-black silhouette with no curl
  inside it;
- **a dotted line of grey specks across an afro at the eye's height**, in every view level with the hair (at LOD 3 too,
  fainter): where the view is level, something in the afro is seen edge-on. Not yet traced; not checked in his viewer.

Not seen at LOD 0: the open-sun styles (360 waves, feed-in cornrows, the grey puff), Low and Medium, a crowd.

## Gotchas
- His viewer's pages fetch `assets/`, `textures/`, `thumbs/` by their own paths. `tools/vite.hair.ts` answers them only
  when the referer is `/__hair/editor`.
- Screenshots of the iframe in the pane can lag: check its DOM through JS.
- The live street keeps the old pack until `life.reloadHair()` or a reload. The look server has no hot reload: reload
  it after a shader edit.
- A frozen street (`src/core/freeze.ts`) keeps the snapshot's hair lists, so the camera can go round a head.
