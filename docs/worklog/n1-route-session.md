# Work log: the N1's buildings, Tetteh Quarshie to Mallam

**Keep this file current.** Written so a new session can continue without this one's history.

Kobina, 15 Nov 2026: "let's build (model) the buildings on the N1 from Tetteh Quarshie to Mallam".

The N1 here is the George Walker Bush Highway (OSM name), about 14 km. On 8 Oct the M5 session authored its tallest
and named buildings (`src/hero/areas/n1.ts`, 44 specs; Sal Heights, the NPA office and MultiChoice hand-built as
landmarks). This pass does what the route streets did on 15 Oct (`docs/worklog/routes-session.md`): every frontage
building, authored from Street View by helper batches.

## Method

- Inventory, 70 m buffer: `tools/hero/inventory.py n1-route --road="George Walker Bush Highway" --buffer=70` ->
  `docs/hero/n1-route/` (3,526 buildings).
- Frontage, as the route streets: 7 m and up (or named) within 45 m of the carriageways, plus every building within
  12 m (`tools/hero/routes/refpoints.py`): 436 buildings; 44 already authored (n1.ts) and 4 in landmarks: **388 to
  author**, in ten batches of 37 to 39, east to west (scratchpad `n1/mkbatches.py`).
- Street View: Playwright is forbidden on this machine (Kobina, 6 Nov), so `svbatch.mjs` is not run. Each helper
  takes its own pictures in its own Browser pane tab (the tool saves every screenshot to disk; the helper copies the
  ones it used into the scratchpad with the pano's position, heading and fov read from the URL after it loads).
- Helpers write `src/hero/areas/n1Route<k>.ts` (one batch each) with the kit (`src/hero/kit.ts`). Their brief:
  scratchpad `n1/brief.md` (rules: storeys counted, brands out, real names only, `skip` for what is not a building,
  2024 panos, the other carriageway where one is 2016, no game tabs, no Playwright).
- Registered as area `n1-route` (`src/hero/areas/n1Route.ts`, `route: true`), so `Quality.heroRoutes` (High, Ultra)
  switches it; `?qset=heroRoutes:0` is the A/B.
- In-game checks on my own look server `accra-look-n1` (:5281, tools/vite.look.config.ts, no HMR; shots in
  docs/screens/look/, git-ignored): before shots `n1-before/` (driver's eye both ways every 200 m on every carriageway
  piece, obliques from 170 m each side every 600 m: scratchpad `n1/mkviews.py` -> `docs/screens/look/n1-views.json`),
  then per building the helper's best Street View beside the game from the pano's own spot.

## Log

- 15 Nov: inventory, batches, brief; area files created empty (`n1Route1..10.ts`, `n1Route.ts`, index entry); helpers
  on batches 1 to 5; before shots started.
- Batch 5 (Akweteyman to Abeka Lapaz, 39) and batch 2 (Abelemkpe to Akweteyman, 39) written; batches 6, 7 started.
- Batch 4 (Akweteyman, SSNIT and Addae House to Treat Medical Centre, 39) written; batch 8 started. Every pano there
  overcast: colours lifted 15-25 %. A background pane tab does not paint Street View while idle (small screenshots
  every 3 s make it).
  Google's `NNy` in a pano URL is the VERTICAL field of view (refs.json keeps it as read; the game camera's fov is
  vertical too).

- Batch 3 (Akweteyman and Apenkwa, Wala Plaza's chop bar to Opsem House, 39) written; batch 9 started. Panos took
  30 to 90 s each with five helpers on the GPU.
- Batch 1 (Tetteh Quarshie to Achimota: Asandel Garden Centre, the Dzorwulu shops, NHIA, Ayawaso West Municipal
  Assembly, Global Summer Hotel, 39) written; batch 10 started (the last). The raised section's own panos west of
  Botwe Dzorwulu Road are Mar 2016 on the south side: taken from the service road (Aug 2024).
- Batch 6 (Lapaz: Lapaz Community SHS, Stanbic, Papaye, Meacham House, Las Palmas, Justorch Plaza, 39) written. South
  side shot from the eastbound carriageway (westbound Feb 2016 only).
- Batch 7, 8, 9, 10 written. Reviews of 1 to 4 done (fixes not re-shot). Generator fix for kernel specs' clutter.
- Pair shots (`pairs.py`: the helper's best pano beside the game from the pano's spot, 2.5 m up, the URL's vertical
  fov, High, life off) for batches 1 to 5 on :5281, then each helper reviews its own and fixes (scratchpad
  `n1/review.md`).

## STATE AT THE PAUSE (15 Nov, about 16:30; Kobina: "pause all your work, save you progress, let that one finish")

Nothing is committed. Nothing is published (specs ship in the JS bundle: they are live in the working tree for every
dev server). No helper is running.

**Written** (all ten, every id in its batch, typecheck clean, no id written twice across area files):
`src/hero/areas/n1Route1.ts` .. `n1Route10.ts` (388 specs: 1 Tetteh Quarshie-Achimota, 2 Abelemkpe-Akweteyman,
3 Akweteyman-Apenkwa, 4 Akweteyman SSNIT-Treat, 5 Akweteyman-Abeka Lapaz, 6 Lapaz, 7 Lapaz-Kwashieman-Darkuman Rd,
8 Darkuman-Kwashieman junction, 9 Kwashieman-Awoshie, 10 Mallam). Every authored spec (not the kernel ones) built in
node on its outline with `buildHero` (shell + detail): 0 throws, 0 NaN, largest 2,960 faces
(scratchpad `n1/chk/c<K>.ts`, bundled with `npx rolldown ... --platform node`).

**Reviewed in the game** (pairs shot, helper reviewed and fixed its specs, fixes NOT yet re-shot):
batch 1 (30 specs changed), 2 (23), 3 (20), 4 (19). Their `refs/b<K>/reshoot.json` hold the changed ids and extra
views; `pairs.py reviews K 1` already wrote `docs/screens/look/n1-re-<K>-1.json` for 1 to 4.
**Not yet shot / reviewed:** batch 5 (25 of 39 pairs shot before the page froze: re-shoot all), 6, 7, 8, 9, 10
(`pairs.py views K` written for 6, 8, 9; run it for 7 and 10).

**Generator fix (uncommitted, mine):** the building detail layer gave `kernel()` specs roof tanks, stair rooms and
wall units planned from the PACK's height and roof (b1 found a stair room floating 6 m over a one-storey kernel
house). `heroIndices` (src/gen/hero/chunk.ts) now puts kernel-drawn spec indices in a `bare` set;
`buildBuildingDetail` (src/gen/buildingDetail.ts) gives those only their ground-floor shop gates, signs and awnings;
gen.worker.ts `heroSkip` passes the set (two small hunks in a file other sessions also have uncommitted edits in:
commit through a temporary index, HEAD + my hunks). Affects every area's kernel specs city-wide (fewer props, no
floating ones). Not yet seen in the game; perf not measured (it only removes props).

**Why it stopped: the game page in the Browser pane froze** (main thread busy for minutes; `1+1` in javascript_tool
timed out) on every load from about 15:50, with the N1 specs emptied too, and with `heroRoutes:0` (that one reached
ready in 3.7 s, then froze). A bare WebGL2 page in the same tab worked (200 clears + readPixels 194 ms). Other sessions
changed src/gen/walls.ts (15:47), src/destruct/* (15:42, untracked), src/wasm/pkg/accra_gen_bg.wasm (15:46) and
src/wasm/phys (15:23) in that hour; the look server serves the live tree, so their work in progress is in my page.
Not proven which. Also: five Street View tabs plus the game in one pane froze it twice earlier (GPU process shared;
`--gpu-recent-crash` once). Next time: one game tab, no helper on Street View while shooting, and if the page still
freezes, a look tree of my own (git worktree at HEAD + my files, node_modules and public/data symlinked).

**To resume, in order:**
1. Start `accra-look-n1` (:5281; .claude/launch.json entry added by me), resize the tab 1280x800, open
   `/tools/look/run.html?ui=0&q=high&life=0`; check it answers. Shoot as before (scratchpad `n1/pairs.py`, the page
   snippet: `L.shoot('n1-pairs-K', views, {settle: 1500, q: 0.85})` from `docs/screens/look/n1-pairs-K.json`, z =
   `L.ground(x, y) + agl`).
2. Re-shoot rounds for 1 to 4 (`n1-re-K-1.json` -> `n1-re-K-1/`, `pairs.py resheets K 1`) and send each helper its
   sheets (helpers' agents: continue them, or new reviewers with `n1/review.md`).
3. Pairs + review for 5 to 10.
4. Batch 11, the frontage the batches did not hold (list below), and n1.ts fixes (list above and below).
5. Before shots with `heroRoutes:0` (n1-views.json, 342 views; 52 old before-shots in `n1-before/`), after shots,
   the street-scale look check (driver's eye both ways, aerials), the perf A/B (`heroRoutes` on/off, draws,
   triangles, memory, worker ms; the pane's frame intervals are capped), name_index.py, report.

**Scratchpad** (Google imagery: never in the repo):
`/private/tmp/claude-501/-Users-kobina--claude-spares-spare-I7CIji/92515315-8506-43b1-b6e9-6dac44edc260/scratchpad/n1/`:
brief.md, review.md, batches/b1..10.json, refs/b1..10/ (captures + refs.json + reshoot.json), pairs/ (sheets),
mkbatches.py, mkviews.py, pairs.py, chk/, b6work/, b7work/, b8work/.

## Batch 11: frontage not in the batches (from the helpers' reports)

Author (procedural now, visible from the N1):
- b1: the pink seven-storey tower behind `ob@3262.3,879.5` (drawn white-grey, six storeys; SV pink with balconies).
- b2: the green two-storey behind `w751408678`; the blue three-storey and the arcade wing either side of
  `ob@-1297.6,75.4`; the two-storey shops north of `ob@-1606.5,73.4`; the unfinished two-storey west of
  `ob@-1836.8,-92.9`; the umbrella shop row west of `w632214524` (drawn a grey three-storey).
- b3: Addae House's twin `ob@-1980.0,-153.3`; the arched cream house `ob@-2037.1,-143.3`; the tan three-storey and
  grey cladding box east of Calvary Christian Centre (drawn a white two-storey).
- b4: the light-blue gabled houses left of Treat Medical Centre and west of `ob@-2406.8,-214.3`; the restaurant with
  an orange timber balustrade behind `w750275393` (drawn white, arched windows).
- b7: `ob@-3500.1,-554.4`; `ob@-3611.2,-495.7` + `ob@-3600.9,-498.0` (furniture showroom, shade-net gallery);
  `ob@-3635.4,-603.9`; `ob@-3601.2,-600.2`; `ob@-3881.0,-717.9`; Peace Chapel Int'l + the red-and-grey four-storey
  (about `ob@-3920.3,-752.4`, `ob@-3921.7,-764.4`); `ob@-3975.7,-730.8`; `ob@-4109.0,-788.4` (three storeys, data
  3.8 m); `ob@-4228.8,-734.5`; `w980568380` / `ob@-4215.9,-728.8`; `ob@-4261.5,-751.1` / `w980568384`; Little
  Miracles Int. School (about `ob@-4359.4,-949.9`, `ob@-4343.3,-965.2`); `ob@-4449.6,-874.3` / `ob@-4457.0,-873.1`
  are b8's #0 / #2 (done).
- b8: `ob@-4625.8,-1148.7` (unfinished three-storey, arches); `ob@-4827.1,-1216.1` (front of the grey three-storey
  with the mast); `ob@-5127.0,-1808.8` (the school's link block); `ob@-5387.4,-1901.1` (white two-storey, spiral
  stair).
- b9: `ob@-5957.0,-2949.5` (cream-yellow five-storey); `ob@-6026.4,-3004.8` / `ob@-6038.0,-3017.7` (four-storey
  flats); `ob@-6021.1,-2961.1`; `ob@-6047.7,-2975.2`; `w675484938`; `w615840844`; `ob@-6095.1,-2921.6`,
  `ob@-6089.0,-2915.0`, `ob@-6103.5,-2897.3` (unfinished frame, trusses); `ob@-6105.1,-2942.2` (green pub); tyre
  shacks `ob@-5466.0,-2257.5`, `ob@-5458.2,-2250.3`, `ob@-5461.0,-2266.6`; kiosk row `ob@-5458.8,-2114.0`.
- b10: `w1363427998` (the most visible at the Adoley Addo slip road: arcaded gallery, green hip, three gablets);
  `w1363427999` / `w1363428000`; `ob@-7055.0,-4005.5` (L-shaped plaza at the Total station); `ob@-7034.2,-3976.9`;
  `w666131929`; warehouses `w536875751`, `w536875753`, `w536875755`; the cream "store to let" block by the Busia
  footbridge stairs (no footprint of its own?).
Skip (procedural boxes where Street View has none): b1: the blue box in front of `w1245608395`, three houses in front
of `ob@1917.5,657.1`, the blue house in front of `w1361261983`, the pink two-storey at `ob@219.8,456.9`'s bush lot,
the blue house and mint box round `ob@1028.7,544.5`; b3: the beige hip-roofed house in front of `ob@-1905.6,-100.9`
(a stall shelter); b4: `ob@-2263.2,-179.3`.
No footprint at all: Skones Security (b2), a blue three-storey about (-2160, -158) (b4), the lock-up row in front of
`ob@-3504.3,-451.2` (b7), kiosks at the Kwashieman taxi station and round b9 #19 to #28, the Awoshie lorry-park solar
canopy (b9), container kiosks at Mallam (b10).

More n1.ts fixes: Hotel De Kofcee `w276971956` is three storeys, roof pinkish tan, its outline 8 m behind the front:
b7 drew it on `ob@-4080.3,-664.3`, so skip or match `w276971956`; `ob@-5675.0,-2589.5` describes the galleried
block that b9 drew on `ob@-5702.7,-2564.1` (change it); `ob@-5413.3,-2173.8` has a grey sheet hip roof with eaves,
not a roof on posts; `w666131927` (Mallam bus stop block) lacks its stair tower with the tall arched window;
winnebaRoad4 `ob@-7280.3,-4393.0` is the market block's back, and its twins' roof `#4e5559` reads too dark.

Not ours, for Kobina: the walls layer stands compound walls across open forecourts all along the N1 (b1 to b4 list
them); fuel liveries wrong at the Gulf (drawn Shell) and `ob@-1951.1,-128.5` (red-white-blue, real red and yellow);
props (white kiosks, a black billboard) where Street View has none.

## Found by the helpers, to act on

- Skones Security (Achimota, between `w1131101039` and F&D Court): about six storeys of dark grey cladding with grey
  slatted balcony rails, **no footprint in the data**: missing from the game (b2).
- 20 N1 (`w1131101039`, n1.ts): its rounded top storey is lime / yellow-green panels with windows (Sept 2024), not blue
  glass; the block stands about 8 m east of its OSM outline (b2).
- Visible two-storey frontage under 7 m in the data, left procedural (b2): the green two-storey behind `w751408678`,
  the blue three-storey and the arcade wing either side of `ob@-1297.6,75.4`, shops north of the stall at
  `ob@-1606.5,73.4`, the unfinished two-storey west of CBG (`ob@-1836.8,-92.9`).
- Akro-Gate Towers (n1.ts, `w633139380` and its neighbour): the western louvred block is 3 storeys, not 4; a lower
  ochre-panelled section with recessed balconies between; the UBA block at the east end is salmon pink, 4 storeys,
  with a gabled pediment, not "four beige storeys" (b4, SV Aug 2024 5.60873,-0.24128).
- A second Addae House (the same red frame and blue glass as `w666785983`) by the fuel station and footbridge,
  probably `ob@-1980.0,-153.3`, under 7 m in the data so procedural; the arched cream house `ob@-2037.1,-143.3` (b3).
- n1.ts `frame('ob@637.0,470.5', 6)` is 7 storeys (ground + 6) in Oct 2024 (5.61490,-0.21404 h200); b1 drew its east
  bay `w1355768214` at 7 (b1).
- n1.ts `w1245609716` "Stanford SEED Innovation Center": Google labels the tower "335 Place" (Prudential Life head
  office); its east face in Aug 2024 looked white with pink and beige vertical fins, not dark glass all round (b1,
  low confidence, seen in the background only): look again.
- n1.ts `ob@-3289.7,-480.9`: stands at the Lapaz / Abeka junction (its comment says Kwashieman); walls greyer than
  `#c9b48e` (b6).
- Kit gaps: round arcade columns; pediments, gablets, cross-gables on hips; arched openings above the ground floor;
  a centred single balcony; a front-only fascia colour (coping colours every side); a tank on a steel stand; open
  roof-edge balustrades; external steel stairs; parts on the same floors as the body (z-fight / roof through); curved or bowed fronts;
  one pitched roof over two adjacent outlines; round tanks; a regular checkerboard (mosaic is by hash); arched
  windows and domes; window hoods; the kernel's gable ridge always along the longer side.
