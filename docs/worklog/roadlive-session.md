# Work log: the live road preview (road edits seen before Save)

**Keep this file current.** Written so a new session can continue without this one's history.

Session: "live roads" (Claude Desktop, shared checkout), 4 to 5 Dec 2026. Kobina, 4 Dec: "when I make an edit I can't
see it live. it has to bake before. if we're rendering all things from data. why can't I preview the road edit. before
saving ... meanwhile I see curbs, walls even building edits live. why?" Asked to choose, he picked **"Real live
roads"**: the road as the bake will make it, on screen while editing. On 5 Dec, mid-task: "use playwright (upgrade it
if need be)" (Playwright 1.65.2 now; memory `no-playwright-use-pane`).

## Why road edits were not live

Kerbs, walls and buildings are drawn by the game's own workers from data the page holds. A road is not: the
carriageways, junctions, kerbs, sidewalks, drains, markings, decks and furniture are laid out by the pipeline's roads
stage (`pipeline/accra_pipeline/roads.py`, some 5,000 lines, whole-city context) and shipped as road packs. So an edit
showed as a ghost until Save baked it (about 5 minutes).

## What was built

The roads stage itself, unchanged, run on a window round each edit by a warm Python process the dev server starts, and
its chunks swapped into the page. It is the bake's own code, so the preview is what the bake will make, not a likeness.
I had first said I would port the stage to Rust; that would have been a second implementation that drifts from the
bake, so I did not (Kobina has to be told: see "To tell Kobina").

- `tools/roads/live/serve.py`: the server (JSON lines on stdin and stdout). Per document: which areas the edits touch
  (`areas.py`: roads, nodes, signals, surfaces, lanes, drawn bridges, compared with what the packs hold), a window for
  each, the stage run in a forked child per area, the chunks it lays out compared with the live ones (`diff.py`,
  `base.py`), the ones that differ written as road packs with the bake's own writer (`pack.write_packs`). A newer
  document stops the older one's runs; answers are cached per area.
- `tools/roads/live/root.py`, `hooks.py`: a private copy of the pipeline package (`pipeline/cache/live/root`, clones
  and links) whose `roads.py` gets five guarded hooks (`LIVE`: the window's training pairs, the chunks wanted, no pool).
  The tree's `roads.py` is never changed. If roads.py moves where a hook goes, `apply` says which and the preview stays
  off.
- `tools/roads/live/core.py`: the window. "near" (default): every road whose line reaches the edited chunks (+300 m),
  whole, and every road whose line passes within 100 m of one of theirs, measured along the lines in 50 m cells; a
  hand-laid site (viaducts, cuts, earthworks, railway bridges) whole when one of its roads is taken. The points, areas
  and buildings round the roads taken. `LIVE_WINDOW=box` keeps the old box rule. The chunks laid out: the edited ones,
  and the ring round them as ground only (`cells`, `context_only`), for the tests of what stands near the border.
- The surface classifier (paved or unpaved for untagged roads) is trained on the whole city's pairs, captured once a
  bake (`capture.py`, in a second root), with the pairs of every edited road as the edits make them.
- `tools/vite.roadlive.ts`: the dev server's side, `POST /__roadlive` (answers as NDJSON), `GET /__roadlive` (state),
  `GET /__roadlive/pack/<run>/packs/r_x_y.bin`.
- The page: `src/editor/roadLive.ts` (watches the edits, sends them once they stand 400 ms, swaps the answer in),
  `src/workers/gen.worker.ts` (`roadLive`: a chunk's road data from the preview's pack), `src/workers/pool.ts`,
  `src/workers/protocol.ts`, `src/editor/modules/cityRoads.tsx` (the ghosts go once the preview is in),
  `src/editor/reloadCanvas.tsx` (a bake's packs going live drop the preview).

## Checked against the bake

`tools/roads/live/test.py` sends documents to the server and compares the preview's chunks with a whole-city run of
the stage with the same edits (282 s). Two edits: Abosoe Okai Link (way 478124463) to 10 m, near Kwame Nkrumah
Circle; a stretch of Nii Martey Tsuru Street (way 299973584) at 8 m and 2 lanes, near the Flowerpot interchange.

| chunk | result |
|---|---|
| 38,8 / 38,9 / 56,23 / 56,24 | the same as the whole-city run, item for item |
| 37,8 | the same items; the drains in another order (the preview keeps the live packs' order on purpose, so the editor's index-keyed edits of drains, kerbs and furniture still point at the same ones; the bake re-keys them as it always does) |

The neighbours the preview leaves alone that the whole-city run changes (36,7, 36,8, 37,7, 57,25): the second edit
splits a surface-tagged road, which adds training pairs, which moves the classifier's threshold (0.74 to 0.70), which
flips untagged roads from paved to unpaved anywhere in the city. That is the stage's own behaviour, not the preview's:
an edit in one place changes roads kilometres away at the bake. The preview shows it near the edits only and says so
in the status ("roads elsewhere change on Save").

Two more edits (5 Dec), against a whole-city run with both: a node of an Osu street moved (3579273173 to 2595.95,
-7201.8) and Saka Tsuru Loop, Dansoman (way 29548278, asphalt, 300 m, in 27,7 and 28,7) set to dirt in the
surfaces table.

| chunk | result |
|---|---|
| 45,5 (the node) / 27,7 | the same as the whole-city run, item for item |
| 28,7 | first: one cable span the bake does not have (below). Now the same items; the bake's drain and marking lines along one long road carry more in-line vertices (every point within 5 nm of the preview's): the same on screen |

The span: the window run laid out only the edited chunks, so a utility pole 14 m outside them, on JS Addo Street's
carriageway, was tested against ground not laid out, passed, and its span to the next pole (midpoint inside 28,7) went
in. The run now lays out the ring of chunks round the edited ones as ground only (carriageways, footways, landings: a
hook in `_tiles` stops them there), and of each only the 60 m strip along the edited chunks (`Live.strip`), which is
what the poles, signs, billboards and guardrails near the border are tested against; only the cable spans chain along a
road (one pole step, 38 m) and a billboard's test reaches 3.5 m. With it, against fresh whole-city runs: 28,7 the same
71 spans and 116 furniture, every item within 5 nm; the Circle and Flowerpot chunks the same as before it. Cost (load
average 4 to 5 from other sessions, so a few tenths of a second is noise): the Osu node 1.6 -> 1.5 s, the Dansoman
surface 3.1 -> 3.1 s, the Circle 5.6 to 5.8 -> 5.7 to 6.5 s, both width edits 13.3 to 14.4 -> 13.8 to 13.9 s. Whole ring
chunks laid out as ground cost 1.7, 3.6 and 7.0 s; laid out in full, 2.0 and 4.2 s. `LIVE_RING=0` turns it off.

What the preview does not show for the surface edit: the bake changes six chunks round it too (27,8, 28,6, 28,8, 29,6,
29,7, 29,8: shoulders, drains, footways, markings). The stage guesses paved or unpaved for untagged roads with a
classifier and a spatial prior from the tagged roads near them (sigma 400 m), so a road set to dirt pulls untagged roads
round it towards dirt at the bake. Kobina's call: whether a surface he sets should do that, or change that road only.

## Times (M3 Pro, the server warm)

| | before the speedups | now |
|---|---|---|
| an edit near the Circle (14.9 km2 window, the Circle's 5 viaduct routes) | 9.7 s | 5.5 s |
| an edit near Flowerpot (window 63.5 km2 -> 26.8 km2: the motorway's box had pulled in half the east) | 20.3 s | 7.5 s |
| the same document again | 0.0 s | 0.0 s |
| comparing and writing the packs | | 0.02 to 0.05 s |
| server start (city at hand, buildings tiled on disk already) | | 4.4 to 6.6 s |

The server holds about 1.2 GB (`footprint`: 1162 MB, most of it OSM's roads, points and areas and the satellite
images); each run is a forked child sharing it. On 5 Dec the Mac had 13.1 of 14.3 GB of swap in use with the other
sessions, so the server goes after 20 minutes with no edit (`IDLE`, exit 75) and the dev server starts it again with
the next one. On disk: `pipeline/cache/live` 950 MB (the buildings in tiles 341 MB, the capture root 450 MB, the live
chunks split 136 MB).

What made it faster, every one checked against the whole-city run again:
- the window measured along the roads' lines, not their boxes (the motorway's 9.3 km box);
- the Sentinel-2 images loaded once in the server and shared with each run (1.0 s a run);
- `cuts.catmull` for one point in plain floats in the server's own copy: the same operations in the same order, the
  same doubles at 400,000 random points (100.6 us -> 3.4 us a point; 14,000 calls a run, 2.5 s -> 0.1 s). The server
  checks 2,000 points at start and leaves it off if one differs.

## Seen in the game (5 Dec, Playwright, :5252, High, 1600x900 with the editor open)

`tools/roads/live/livecheck.mjs`: Abosoe Okai Link (271 m, 5 m wide) set to 10 m in the editor's own way
(`patchScope`), never saved. 56 views before and 56 with the preview in: the ring's air (top and four obliques) and far
(8), straight down over the middle and both ends, the driver's eye along it every 30 m both ways (22), four round each
end and the middle, four each side of both chunk seams it crosses. Shots in `docs/screens/look/roadlive/478124463/`,
the telling pairs on one sheet `docs/screens/look/roadlive/abosoe-okai-link-10m.jpg` (all git-ignored).

- The ghost showed at the edit and went when the preview came in, 7.5 s after the edit (status: "the edits laid out
  as the bake will, 3 chunks in 6.6 s"). Undo brought the live packs back. `public/edits` was not written.
- The road is the bake's: twice as wide, its kerbs, the corners of both junctions, the main road's brick footway at
  the corner, the drains, the poles and the street furniture all moved by the stage (the kerb paint went from yellow
  and black or black and white to plain, as the stage lays a 10 m road). No holes, no seams at the chunk borders, no
  ground through the widened road (the road bed follows the road chunks), nothing left of the old road, no ghost left.
- What is wrong in the pictures, all of it the stages that only Save runs: the widened road runs up to the plot walls,
  gates and a few building fronts on its west side and at its south end, where it had a footway and an open drain.
  Save's plots stage moves the walls back and clearance cuts the buildings back.
- Not checked: driving it (the colliders read the same preview chunks), night, the lane graph (cars keep to the old
  centre line, which did not move here).

```
Perf: the live road preview (editor, dev server only)
Scales with: the edits on the page (the check), the chunks an answer changes (1 to 6 so far)
Frame (capped page, rAF intervals, Playwright headless on the M3 Pro, 1600x900, High, editor open):
  3 s before the edit: p50 16.7, p99 16.7, max 16.7 ms
  from the edit to 3 s after the preview: p50 16.7, p99 16.7, max 33.3 ms; 1 frame of 661 over 20 ms, at 0.04 s
  after the edit (the editor making the ghost, as before this work); none at the swap (7.53 s)
Main thread: the check of the edits every 300 ms, 18 us; the swap posts one message and asks for the changed
  chunks again (their road and detail layers rebuilt in the gen workers, uploaded under the existing budget)
Worker: the existing chunk rebuild; the gen worker's pack cache is the same bounded LRU
Draws / triangles / GPU memory: those of the bake's chunks for the same edits (the same writer, the same data)
Off: everywhere but a dev server with /__roadlive; nothing in a build (no Quality field: it is not in the game)
Server: 1.2 GB while warm, gone after 20 idle minutes; 5.5 to 7.5 s an area on this machine
Not measured: an uncapped frame (the swap showed no long frame at 60 Hz); a slider dragged for a minute
```

## Not live yet (still on Save)

- Walls and plots, buildings cut back by a wider road (clearance): they come from the bake's other stages (Save runs
  roads about 220 s, the interchange kits, plots about 700 s, walls, then the lane graph). Seen in the game on the
  check road widened to 10 m: the carriageway runs up to the boundary wall on its east side, where it had a kerb and
  an open drain; the bake moves the wall back about a quarter of an hour after Save. Making the plots live the same
  way would be the next step.
- The lane graph (traffic), the editor's kerb picking and the place worker's deck ceilings read the live packs.
- grade.bin (cuttings, earthworks); the road bed under roads does follow (it comes from the road chunks).
- Classifier flips far from the edits (above).

## How to run it

In the project's dev server since 5 Dec (Kobina: "Yes, add it"): `roadLive(root)` in `vite.config.ts`, so every dev
server that merges the project config has `/__roadlive` (:5173, and `tools/vite.roadlive.config.ts` on :5252 with no
hot reload, for checks). Two guards came with it:
- the page sends nothing until the first edit (the edits as loaded are taken as sent: `based` in
  `src/editor/roadLive.ts`), so opening the editor starts no Python server; checked on :5252, 85 s with the editor open,
  state "off", no server;
- one preview server a machine (`hold()` in `serve.py`: a lock on `pipeline/cache/live/serve.lock`; they would
  otherwise share the root and hold 1.2 GB each). A server started for another dev server (or `test.py`) asks the
  holder to go (SIGUSR1); an idle holder hands over within 2 s (exit 75: its dev server shows "off" and asks for it
  back with its next edit, about 5 s to start again); one laying out an edit keeps it, and the asker answers "in use by
  the dev server on :NNNN ... edit again in a moment" (exit 76, state "busy"). Checked: the :5252 server handed over
  to `test.py`'s, which ran, and nothing was left running after it.

In the game on :5252 after the change (`livecheck.mjs --only=top_mid,road_f04,road_b04 --revert`): state "off" until
the edit, the server started by the edit, the preview in 14.7 s after it (a cold start: 5 to 7 s of it is the server
starting), the edit taken out and the old road back, `public/edits` as it was. Frames (capped at 60 Hz, headless, load
average 4 to 5): 4 of 1098 over 20 ms, each 33 ms: two at the edit (the editor's ghost, as before), one at 10.6 s
(while the server was starting and laying out, on the same cores), one 0.8 s after the preview came in (the first run,
4 Dec, had none at the swap). Not looked into further.
Editing `vite.config.ts` restarts every dev server that imports it (on 5 Dec only :5173 and :5252 were up). Logs:
`pipeline/cache/live/serve.log`.

- `pipeline/.venv/bin/python tools/roads/live/test.py '{"way": 478124463, "width": 10}' --against <root>`: exactness.
- `node tools/roads/live/livecheck.mjs`: the in-game check (Playwright), shots in `docs/screens/look/roadlive/<way>/`.

## To tell Kobina

- The approach changed from a Rust port to running the bake's own stage, and why.
- The numbers above, and what is not live yet.
- The classifier finding (an edit anywhere can flip roads elsewhere at the bake): his call whether the stage should
  keep the threshold fixed between bakes, and whether a surface he sets should pull the guessed surfaces of untagged
  roads round it (the spatial prior: six chunks round Saka Tsuru Loop changed at the bake when it was set to dirt).
- I restarted the :5173 dev server twice on 4 Dec by editing `vite.config.ts`.
