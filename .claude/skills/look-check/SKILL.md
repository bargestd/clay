---
name: look-check
description: >-
  The visual inspection every visible change in Accra Flight passes before it is called done: the thing shot in the
  game from every side (aerial top-down and obliques, far, middle distance all round, eye level all round, from below
  under every deck and overhang, from above on every road over it, behind and inside, along every road through it,
  and from each reference picture's spot), every shot looked at full size for defects, compared with the reference,
  fixed, and the whole ring shot again. Load it BEFORE saying a model, road, bridge, interchange, terrain, ground,
  material, shader, prop, building, effect or editor drawing is done, fixed, good, matching or ready; before sending
  Kobina pictures; before asking to publish; and whenever he says something you showed him is broken.
---

# The look check

Kobina, 14 Nov 2026: "you always say something is good but when I check it I see it's partially or completely
broken ... always visually inspect all you do at all sides, from different angles, close up, afar, aerial, from
below, above, all sides, and compare with reference before saying something is done. critiquing your own output. we
are making a AAA game and we can't afford foolish mistakes."

What went wrong before: models were judged by drivecheck numbers, by Blender renders, or by three or four flattering
views lined up with Street View, and then called good. He found what those views did not show: grass through roads,
flaps of geometry hanging off a deck, jagged road edges, faces missing from behind, terrain steps beside the
structure. The rule now: **it is broken until the pictures show it is not**, and the pictures are many, taken in the
game, from everywhere a player can be.

## 1. Shoot the ring, in the game

The game is the truth: not Blender, not the pipeline's numbers, not an editor preview. Use the look server, which has
no hot reload (other sessions' edits would reload the page mid-ring) and saves frames to disk:

1. `preview_start {name: "accra-look"}` (:5271, `tools/vite.look.config.ts`; shots go to `docs/screens/look/<site>/`,
   git-ignored). Open the page that shows the work: `http://localhost:5271/tools/look/run.html?data=<view>` for a
   scratch view (add `&qset=...` as the work needs), or the live data without `data=`. That page drives its frames
   and its timers from workers, so the game draws and streams at ~60 fps when the pane is not on screen (a hidden
   page gets no animation frames and its own timers are held to one a second, then after five minutes one a minute:
   on `tools/occlusion/run.html` the streaming stalls). One game tab at a time: a second shares the GPU, and a
   background tab gets frozen. Add `&ui=0`: the editor is not needed, and its boot (after the city is ready) is other
   sessions' work in progress that can hang the page. A closed tab of this page can keep drawing on the pane's shared
   GPU (its frames come from a worker): if shots slow from seconds to minutes, look for a leftover renderer
   (`ps -Ao pid,pcpu,etime,command -r | grep "Claude Helper"`).
2. In the page (`javascript_tool`; calls time out at 45 s, so start long rings without awaiting them and poll the
   folder with `ls`):
   ```js
   await __accra.ready; await __accra.idle(90000);
   const L = window.L = await import('/tools/look/ring.ts');
   const site = { name: 'alajo', x: 187, y: -2300, z: 7.5, r: 60 };   // centre (local m), its level, its reach
   window.job = L.shoot(site, [...L.ring(site), ...ownViews]);         // poll: ls docs/screens/look/alajo
   ```
   `L.ring(site)` gives 29 views: `air_top`, `air_n/e/s/w` (oblique), `far_*` (8, at 6r or 350 m), `mid_*` (8, at
   2r, 12 m up) and `eye_*` (8, at 1.1r, 1.7 m up), all looking at the centre. In a built-up site most `mid_*` and
   `eye_*` views land in or behind buildings: take `L.ring(site, ['air', 'far'])` there and put the middle and eye
   views on the roads and open ground round it (`L.along` on each road in, `L.toward` from each open corner). Build the site's own views with
   `L.at(id, x, y, z, hd, p)`, `L.toward(id, x, y, z, tx, ty, tz)`, `L.orbit(id, x, y, z, d, h, n)` round one part,
   and `L.along(id, line, eye, every, ahead, zs)` for a driver's eye down a road both ways. A viaduct site with a
   routes file: `await L.routeViews('/blender/sites/<id>-routes.json', within, every)` gives the driver's eye along
   every deck and views from the ground under and beside each raised stretch. Keep a site's own views in a module
   (`docs/screens/look/<site>-views.js`, git-ignored, imported by the page) so every re-shoot is the same set.
3. The views every structure needs on top of the ring (write them down per site before shooting):
   - **From below**: on every road and path under each deck or span, looking up at the soffit and along it both ways;
     at the foot of every pier, abutment and wall (is it sunk, floating, cut by the terrain?).
   - **From above**: on every deck and every road over or past it, at the driver's eye (1.3 m) both ways, and at
     the walker's eye on its footways; looking over each parapet down the face.
   - **Behind and inside**: the back of every wall, wing wall, parapet and sign; inside boxes, culverts, tunnels;
     the ends of every wall and railing (open ends, missing faces).
   - **Where it meets the world**: every seam of the model with the terrain, the roads, kerbs, footways, banks and
     neighbours' walls, close (5 to 10 m) and at a grazing angle.
   - **Each reference**: the Street View or photo's own position, heading and field of view (a Street View pano is
     90 degrees horizontal; a 4:3 crop of it is 72), for a side-by-side and an overlay
     (memory: overlay-on-reference-before-claiming).
   - **The low model and collision**: walk away until the low model shows (does it pop or change shape?); drive
     every road through it (drivecheck too, but drivecheck is never the look check).
   - **Life on it**: the street cars and walkers on its roads (floating, sinking, driving through walls).
   - **Light**: noon and a low sun if the shapes depend on shading; night if it has lights.

## 2. Look at every shot as a critic

- Scan the set in grids (four or nine to a sheet) to find the bad views, then open each bad one and every view of the
  structure itself at full size (`Read` the jpg), and crop and enlarge the joins. A sheet of thumbnails alone hides
  seams and slivers.
- When a defect's cause is not plain, take the same view with the model hidden (`scene.traverse`, `visible = false`
  on `landmark_<id>*`) and with the terrain hidden (`__accra.setTerrain({ terrainVisible: false })`): that tells the
  model's faults from the terrain's and the roads'.
- For each shot write a line: what is in it, then **what is wrong with it**. "Nothing" is allowed only after looking
  for each item on the list below. Expect to find something in most shots of new work.
- The list (every shot, every time):
  - holes, gaps, see-through faces, missing back faces, open ends of walls and railings;
  - flaps, spikes, slivers, stray triangles, faces at wrong angles, geometry hanging in the air or off an edge;
  - floating (a gap under it) or sunk (cut by the ground, the road or another model);
  - terrain, grass or ground poking through roads, decks, footways or floors; grass where it is dirt or concrete;
  - steps, cliffs, ramps or saw-tooth edges in the terrain or a bank; jagged road edges; two road surfaces fighting;
  - flicker or z-fighting (look twice from a slightly different spot), shadow acne, black or inside-out faces;
  - stretched, smeared, swimming or tiled-looking textures; a material that reads as plastic or a flat sheet;
  - wrong colour, wrong size, wrong count or wrong place against the reference (widths, heights, spans, openings);
  - joins that do not line up: parapet with road edge, railing with kerb, deck with abutment, wall with bank;
  - cars, people or props floating, sinking, or inside walls; signs and poles in the wrong place;
  - anything that would look cheap next to GTA V at that distance.
- Then lay each reference beside its shot and list **every difference**, big and small.

## 3. Fix, then shoot the whole ring again

Fix the causes, not the views. After every fix, shoot the **whole** ring and the site's own views again, and look at
all of them again: a fix in one place moves something else. Keep going until a full pass finds nothing that you
would not show Kobina, or until what is left is listed for him.

## 4. Report with the evidence

- Make the sheets: `uv run --no-project --with pillow python tools/sheet.py OUT.jpg 4 id=path ...` (all the views),
  and the reference pairs (`tools/look/pairs.py` style: reference left, game right).
- Say what was checked (which views, how many), what was wrong and is fixed, and **what is still wrong or was not
  checked**, plainly. Never "looks good", "matches", "clean" or "done" without the shot that shows it.
- Pictures for Kobina go through SendUserFile; none go into git (`docs/screens/look/` is ignored).

## Notes from the cases so far

- Alajo, 14 Nov: the first ring found what three flattering views had hidden: floating street cars (the preview had
  the live traffic.bin: a preview that changes roads needs its own traffic run), dirt over the junction (a bare deck
  run past the abutment), sheets hanging off the deck (walls built on edges a triangle filter had cut), rock faces
  floating over the terrain at the toe, cliffs where pieces of a ground mesh were left out. Leaving triangles out of
  a ground mesh always leaves an edge standing over the terrain: look for it, or seal it down.

- The camera cannot go below the terrain + 1.7 m (`src/camera/freecam.ts`): a view from below stands on the road
  under the deck. `__accra.groundAt` is the terrain, not a deck: give heights on decks yourself.
- The pane's device pixel ratio is 2: shots are about 1800 px; `Read` shows them scaled, so crop to see a seam.
- A page on :5173 reloads whenever another session edits the tree; the look server does not (reload it yourself
  after your own game-code edits, in a fresh tab: workers keep old modules). The tool's calls time out at 45 s:
  start a long shoot as `window.job = L.shoot(...).then(f => window.jobDone = f.length)` and poll.
- A view's landmark rebuilt at the same URL comes from the browser cache: new build, new view folder.
- `run.html` drops a frame tick that comes before the last frame is half a period old (18 Nov 2026). Before that,
  on a loaded machine the ticks piled up without end and the page answered nothing (every script from the pane timed
  out): if a look page "hangs", check the machine's load and for leftover pages before suspecting your change.
