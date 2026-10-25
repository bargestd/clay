# Work log: kerbs where they belong (roads stage)

**Keep this file current.** Written so a new session can continue without this one's history.

Session: "kerbs" (Claude Desktop, worktree `dreamy-spence-7352b6`), started 25 Oct 2026 from the poles session (24 Oct:
Kobina's four pictures of kerbs across carriageways; editing kerbs is built there, `src/editor/modules/kerbs.tsx`).
Task: find and fix the causes in `pipeline/accra_pipeline/roads.py`, rebuild the road packs into a staging folder,
compare. **Live since 25 Oct 2026 08:31 on Kobina's word** ("commit the roads.py kerb fix, copy the staged road packs
and roads.pkl live, and carry the kerb edits into world.json"): committed on main via a temp index (other sessions'
hunks in roads.py left in the working tree), packs and roads.pkl copied, world.json's kerb edits carried.

## Causes (all confirmed in the code and the data)

1. **Zones over both sides.** A way with any kerbed side got `line.buffer(hw + 0.6, flat)`: every outline in it
   became kerb, on both sides. Motorways and links kerb only the median side and have a shoulder outside, so their
   outer edges got kerbs beside the laterite; tertiary roads pick kerbs per side at random, same effect.
2. **Concrete not kerbed.** The cross-sections call `M_CONCRETE_OLD` and `M_CONCRETE_CLEAN` paved (and kerb them),
   but `KERBED` left them out: their own sides got no kerb, and where one met asphalt in a zone, the boundary between
   the two surfaces became a kerb straight across the side road's mouth.
3. **No sliver filter.** Every edge of the kerbed union inside a zone was kept. Gaps narrower than two kerbs back to
   back (roads moved apart by `shift_line`, gores, closed medians) got a kerb along each side, each standing on the
   other carriageway.
4. **Deck ends.** A ground road's round cap reaches half its width out over the deck it goes up onto; the box that
   took kerbs out there reached only 1.2 m.
5. **(found here) Hairline cracks.** The material precedence cuts each surface out of the ones before it; the union of
   the pieces kept cracks under 2 cm wide along those cuts (`buffer(0.01)` closes them), and each crack's two edges
   became kerbs: straight across junctions where a new-asphalt road meets a worn one (Graphic Road at 43,9).
6. **(found here) Kerbs facing the road.** A kerb's facing (carriageway on its left) was decided at one point, its
   middle. A median's ring has its middle at the median's tip, where the test can fall either way: the whole ring
   then faced the carriageway, its stones laid on the asphalt (85,38, 650 m).
7. **(found here) Specks.** Holes in the kerbed surfaces of under 3 m2 (between three roads meeting) got a kerb ring
   round bare ground. Medians already drop islands under 3 m2.

## The fix (roads.py)

- `KERBED` = every paved surface (asphalts, concrete, old concrete, clean concrete, pavers); the profile's `paved` is
  `mat in KERBED` (one list).
- `kerb_zones_of(ground)`: a band 0.6 m either side of each **kerbed side's edge** only (single-sided buffers to
  hw + 0.6 minus hw - 0.6). An unkerbed side is kept clear (single-sided to hw + 0.4), a way with no kerbs as before
  (its surface + 0.4). Painted bands as before (editor, kind 2).
- `_tiles`: the kerbed union is closed by `KERB_GAP` = 0.6 m (mitred buffer +0.3 then -0.3: corners stay sharp),
  holes under 3 m2 filled (`_islands_from`), then its outline is taken. Facing by a vote of points either side all
  along the line (`_facing`), on the kerbed union, then the road surfaces, then as it is.
- `deck_ends_of(bridges)`: the box reaches from 1.2 m back along the road to half the deck's width + 0.6 m onto it.

## How it was run (no shared file written)

- Run roots in the session scratchpad (`mkrun.sh NAME`): a copy of the shared tree's `pipeline/accra_pipeline` (with
  the other sessions' uncommitted viaducts, rail bridges, grounds), `cache/` and `cache/stage/*` as symlinks except
  the two files the roads stage writes (`roads.pkl`, `clear.pkl`), `public/data/v1` symlinks except what it writes
  (`ways*.json`, `signals.json`, `grade.bin`), `blender/sites` copied (it writes the cut and viaduct site files).
  "before" = the shared tree's roads.py as is; "after" = the same with this worktree's diff applied
  (`applyfix.sh`). Checked after the first run: nothing in the shared checkout newer than the run root.
- **The run root needs `src/`**: `clearance.py` protects the authored buildings it reads from `src/hero` (areas and
  landmarks.gen.ts). Without it the first runs protected 0 of 182, cut and dropped some of them, and changed surfaces
  in 42 chunks. With `src` symlinked, "before" came out byte-identical to every live pack and its roads.pkl identical
  to the shared one: the check to make before trusting a run root.
- Pack: `packrun.sh NAME` = `pack.OUT = <scratch>/stage/NAME/v1; pack.run()`.
- Single chunks in seconds: the roads stage with `KERB_DUMP=<file>` (a debug hook in the run root's copy only, not in
  the diff) pickles the per-chunk sources; `kerbdev.py ROOT DUMP --cells=.. [--new] [--draw=x,y,r:out.png]` runs a
  run root's `_tiles` on them, measures and draws (white kerbs, red the wrong ones, ticks on the stones' side).

## Tools

- `tools/roads/kerbcheck.py stats|compare|carry`: reads the road packs of a data folder; per chunk: kerbs, metres,
  metres standing on a paved carriageway / beside a shoulder / at a deck's end (probe 0.45 m to the stones' side),
  breaks; `carry` maps `world.json` kerb edits from one build of the packs to another by geometry.
- `tools/roads/kerbapply.mjs PLAN [world.json]`: writes a `carry` plan into world.json as the editor would (every
  rebuild of the roads stage renumbers kerbs: carry and apply after each, as the packs go live).
- `tools/roads/kerbshots.mjs`: the same poses in two `?data=` folders on the real GPU (`tools/roads/kerbposes.json`).

## Results (25 Oct 2026)

Live before (= the rebuilt "before", byte for byte) and after, `kerbcheck.py compare` (pack-based):

| | before | after |
|---|---|---|
| kerb lines | 40,662 | 30,434 |
| kerb length | 3,970.9 km | 3,037.4 km |
| on a paved carriageway (probe 0.45 m to the stones' side) | 80.80 km | 4.37 km |
| beside a laterite shoulder | 272.35 km | 152.25 km |
| at a deck's end | 0.70 km | 0.20 km |
| breaks (two kerb ends 0.1 to 2 m apart) | 7,727 | 2,439 |
| road packs, gzip (sum of files) | 17,746,138 B | 17,567,930 B |

- Only `kerbs` differ in roads.pkl; surfaces, sidewalks, medians, drains, markings, furniture, axes, bridges are
  identical, and so are ways*.json, signals.json, grade.bin, clear.pkl and the site files. In the packs: 236 of 334
  `r_*` changed; every `p_*`, `w_*`, terrain, overview, ground, water byte-identical to live.
- (The earlier table in this log's history, 40,668 kerbs, came from the run roots without `src/`; the kerb results
  were within 0.1% of these.)
- What is left "on a carriageway" is mostly narrow kerbed medians 0.40 to 0.45 m wide (the probe reaches the other
  carriageway; the stones do not).
- Beside a shoulder, after: 96% (147 km) are tertiary sides whose cross-section gives both a kerb and a 0.6 m shoulder
  (dens <= 0.05, kerb at r < 0.7): by design, left alone, asked.
- Removed, by the way side it ran along (sampled every 8 m): residential unkerbed sides 581 km, tertiary 190,
  unclassified 75, trunk 43, motorway 38 (their outer edges), links 11; kerbed sides 18 km, which on the longest
  stretches drawn were kerbs on cracks inside a carriageway (correct) and narrow-gap cases.
- First try closed gaps under 0.6 m; the shots showed narrow kerbed medians (two painted kerbs over 0.5 m of laterite
  under the 27,36 interchange) turned into bare strips, though two kerbs need only 0.36 m. `KERB_GAP` is 0.4.
- Shots (High, 1600 x 900, editor kerb edits left out of both): `<scratch>/shots2`, page
  https://claude.ai/artifact/HoRkxgoPb8Dz7UZCopK9uK (eight pairs).
- Uncovered: where a kerb stood on a crack between two asphalt surfaces, the crack now shows the ground as a thin brown
  line (22,32). Cause: `_polys` simplifies each surface on its own (0.05 m). Fix: simplify the chunk's surfaces as
  one coverage (`shapely.coverage_simplify`); not done here, because it changes every surface and the furniture placed
  from them (`on_road`), and furniture edits are keyed by index too.

```
Perf: kerbs (roads stage: zones per kerbed edge, gap closing, all paved surfaces, facing, deck ends)
Scales with: kerb metres in the detail chunks (LOD0 radius per preset); no new pass, draw, program or Quality field
Frame: not measured. Data only; the machine was shared (other sessions' pipelines and servers, load 6 to 20)
Draws: unchanged (kerbs are in the detail chunk meshes). Triangles: follow kerb length, -23.5% city-wide
Main thread: unchanged. Worker: kerb generation per chunk follows kerb metres (less). Download: road packs -178 kB
  (-1.0%); download to flyable unchanged (roads stream after buildings)
Per preset: the same data on all four
Pipeline: roads stage 284 s before, 293 s after (first try) at similar load, per-chunk overlays 240 s both
Not measured: frame time; a controlled triangle count (the shot poses' stats move with traffic and streaming)
```

## Kerb edits in world.json across a re-bake

`blocks["ci,cj"].kerbs.edits` is keyed by a kerb's index among its chunk's road lines (kerbs come first in the pack,
so it is its index among the chunk's kerbs, in the order GEOS gave the outline). Any rebuild of that chunk's kerbs can
renumber them, a plain `roads` + `pack` of today's tree included (44,6 below). How to carry them over, as
`kerbcheck.py carry LIVE STAGED --out=plan.json` proposes (it never writes world.json):

- an edit whose kerb is still there (the same line, most of each within 0.6 m of the other): moved to its new index;
- `hidden`, and its kerb is gone: the fix took it out; the edit is dropped;
- reshaped (`pts`), and its kerb is gone: Kobina's line is kept as a drawn kerb (`added`), so his shape stays;
- the kerb is now part of a longer one: listed "by hand" (hiding the longer one would hide more than he did).

Apply the plan to world.json in the same step as the packs go live, and not while the editor is open on a stale page
(the editor saves the whole file).

A reshaped edit is also matched by the line Kobina drew: a new kerb lying where he drew it takes his edit (43,9 #48:
he had redrawn it as a 17 m island ring, and the fix now makes that ring, Kerb 41).

Carried 25 Oct 08:3x (`kerb-edits-carried.json`, `carry-final.txt` in the shared notes folder `kerbs/`; applied with
`node tools/roads/kerbapply.mjs PLAN`, written as the editor writes the file; world.json was re-saved by the editor at
08:32 with a surface edit in 43,5, kept): 52 edits in 8 chunks. 19 moved to their new index; 18 hidden kerbs are gone
with the fix (dropped); 2 reshaped kerbs whose kerb is gone kept as drawn kerbs (43,9 #21, #50: "Kerb (your line)");
13 taken out of the index-keyed edits (an old index would now land on another kerb), for Kobina:

| chunk | old | what he did | now |
|---|---|---|---|
| 37,7 | 25 | hid a 3 m stub | inside Kerb 15, which carries his reshape of old 26 (his line replaces it): covered |
| 37,7 | 28, 31 | hid 1 m stubs | gone; Kerbs 25 and 16 pass 0.4 to 0.5 m away at 43 deg, other kerbs |
| 41,7 | 39, 41 | hid 1 m tails | 0.1 to 0.3 m from Kerb 20 at 12 to 20 deg: may now be the ends of Kerb 20, look |
| 41,7 | 40 | reshaped (his line = the old one within 3 cm) | Kerb 20 runs exactly along it: nothing to do |
| 41,7 | 59 | hid a 2 m stub | gone; Kerb 21 passes 1 m away at 47 deg |
| 43,9 | 19, 20 | hid 12 m, reshaped 23 m | merged into Kerb 18, which carries his reshape of old 24; his #20 line lies along Kerbs 15 and 18: look |
| 44,6 | 43 | hid a 1 m stub | gone; Kerb 24 passes 0.3 m away at 31 deg |
| 44,7 | 26 | hid a 3 m stub | inside Kerb 17, which carries his reshape of old 27: covered |
| 44,7 | 68, 75 | hid 1 m stubs | gone; Kerbs 27 and 38 pass 0.3 to 0.4 m away at 30 to 40 deg |

Checked in the game (live data, the carried edits, High): Graphic Road (43,9) shows his reshaped kerbs and island
rings and nothing across the carriageway; 49,17 his thin median loop (old 14, now Kerb 10).

Live -> staged before (no fix): every edit maps to itself except 44,6, where today's road edits already shifted seven
hidden kerbs by two.

**What happened next (08:32 to 08:37): Kobina's editor tab, open since before the packs went live, saved twice.**
The 08:35 save put the old kerb numbering back in the 8 chunks and added three new reshapes in 43,5 made against the
old kerbs (each within 0.2 to 1.2 m of an old kerb, about 100 m from the new kerb of the same number: the tab's worker
still held the old packs). Re-carried from that file with the old packs as OLD (`carry <old packs> public/data/v1`):
the same outcome in the 8 chunks, and 43,5 #25 -> 20, #29 -> 23, #28 (its kerb gone) as a drawn kerb. Applied 08:37:32:
9 blocks, 21 edits, 3 drawn kerbs. A push notification asked him to reload the tab before saving. If the old numbering
comes back again: `python tools/roads/kerbcheck.py carry "<notes>/kerbs/old-road-packs" public/data/v1
--edits=public/edits/world.json --out=plan.json` then `node tools/roads/kerbapply.mjs plan.json` (the old road packs
are kept in the shared notes folder, `kerbs/old-road-packs`).

## How it went live (25 Oct 2026, 08:31)

1. The diff applied to the shared tree's roads.py (`patch -p1`; it then equals the run root that built the packs).
2. The 236 changed `r_*` copied (rsync -c, each file renamed into place); the live manifest kept (another session set
   its wall figures by hand) with only the road figures moved by after - before (`patchmanifest.py`: 234 packs'
   roadBytes, the road total, `road_lines`); `cache/stage/roads.pkl` replaced (clear.pkl was already equal).
3. world.json's kerb edits carried (above).
4. Nothing downstream reads kerbs (traffic.py reads the ways' cross-sections, unchanged), so no other stage reruns.
5. Backups in the session scratchpad `live-backup/`: the 236 old road packs, the manifest, roads.pkl, world.json (and
   the shared roads.py before the patch). Undo = copy them back and reverse the commit.
6. **An editor tab opened before 08:31 holds the old kerb numbering and saves the whole world.json: reload it before
   the next save**, or the old edits come back onto the new kerbs (then run `node tools/roads/kerbapply.mjs PLAN` again).

## Open

- Hairline cracks between surfaces (above): a change of its own.
- One-sided kerbs on residential / tertiary / unclassified streets (the cross-sections' chance per side, now honoured):
  Kobina to say whether he wants both sides on those.
- Tertiary sides with kerb and shoulder (147 km): Kobina to say.
- The editor keys kerb edits by index, which every rebuild renumbers. Keying by shape (as `carry` matches) would make
  them survive re-bakes: the poles session's `src/editor/modules/kerbs.tsx`.

## Session files (scratchpad, not in the repo)

`mkrun.sh`, `applyfix.sh`, `packrun.sh`, `mkdata.sh` (a `?data=` folder of the staged packs for the scratch server
`accra-kerbs` on :5203: `?data=kerbb` / `?data=kerba`), `kerbdev.py`, `probe1.py`, `probe2.py`, `shoulders.py`,
`removed.py`, `lostkerbed.py`, `findspots.py`. The scratch server serves the shared tree's code with its own vite
cache and a copy of `public/edits` (kerb edits stripped), so it writes nothing back.
