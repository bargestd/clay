# UG Sports Stadium and the trains

## 30 Oct 2026

Kobina: "the university of Ghana sports stadium and a train for the train tracks that go from Tema - Accra-Central",
with screenshots of the stadium on the BHIM Festival's 3D map (bhimfestival.com/map) and 15 photos of Pesa's Link,
unit 002. During the turn: "can you rip the model from the bhim site?" (asked about the licence: "Download it"), "can
we instantiate the seats and reduce the triangle count?", "don't forget to remove the trees an flag from the stadium
and use ours", the seats spell "UG SPORTS (2x)" and "UG 1948" (an aerial photo), "in the actual stadium, the letters
are one seat think"; and, told the train is standard gauge on the Tema-Mpakadan line: "Both lines".

### The stadium

- Source: `models/bhim/stadium.glb` (git-ignored; 3.3 MB, glTF-Transform, meshopt, 108k triangles, 293k with its
  instances expanded, 153 materials, 58 small PNGs). Built on OSM in our site's frame: its cladding lies on the OSM
  stadium outline to 0.97 m rms, no shift or turn improves it.
- `blender/landmarks/ug_stadium.py` rewritten to convert it (the 9 Oct model is in git history). Kept: the stadium
  root and the warm-up track (OSM r18357328). Left out: roads, kerbs, plaza paving (44k triangles), 411 trees,
  stand-in houses, festival props, murals, signs. Pitch level +3.68 m and 0.25 m over the terrain (the track flickered
  in the flattened pitch at exactly 0). Warm-up track draped, cut on an 8 m grid.
- Textures to geometry: the cladding's painted panels (rib pattern averaged over its 6 px period, slivers merged) as
  ribbed panels, 24 a repeat; the door/window bands split per face from the part of the picture each face shows
  (rect decomposition of the crop; the importer's triangles welded and joined back into quads first); paving, tiles
  and slats as their mean colour; the athletes traced (marching squares, RDP, tessellate_polygon); fences as clear
  panels.
- Seats: 10,614 boxes (12 triangles) -> one 4-triangle seat (pan, back), instanced, one set per quadrant and colour
  (10 sets) under `near_seats_*` Empties. Game side: `near_*` instanced parts (src/gen/landmark.ts `near`) are drawn
  with `landmarkDetail` (heroMaterial.ts: double-sided, dithered out over the last 30% of `heroDetailR`), named
  `landmarkseat_` (no shadow), and switched off beyond the range at the streamer's 4 Hz (landmarks.ts `reach`).
- The words: a stroke font (STROKES in the script), seats laid out per stand (u along it, v from the axis), the seat
  nearest each point of a line turned yellow (681 seats); a yellow patch on the step under each, for when the seats
  are not drawn. UG 1948 on the east stand read north to south, UG SPORTS on each bend read from the pitch.
- Trees: the source's trees and palms inside the site to `blender/sites/ug-stadium-plants.json` (64, the game's
  species); pack v_12_6 re-placed. Flags: its six at the VIP gate to `ug-stadium.flags.json` (Ghana, 8 m poles).
- Registry: `grounds` for the warm-up track (bounds now 4166,2933 - 4518,3349).
- Result: 54.7k triangles in the model + 42.5k in seats when near (old model 20.9k), 3.8 MB (old 1.1 MB). Worker
  build 13.0 ms; landmark_parity: same.

### The trains

- References: scratchpad notes (subagent). 002 is a Pesa Link II (223M), 2 cars, 43.73 m, B'2'B', 2.88 m wide;
  001 is a Regio160 (a different body), not built. Both run Tema Harbour - Afienya (1,435 mm); the Accra - Tema line
  is 1,067 mm.
- Routes: `pipeline/accra_pipeline/rail_routes.py` -> `public/data/v1/rail/routes.json` (78 kB): Accra Central -
  Tema Harbour 33.56 km (172 samples up on the Liberation Road bridge and banks, from roads.pkl's rail records),
  Tema Harbour - Afienya 20.19 km (Community 1, Ashaiman, Afienya; OSM has stations only at the Tema end, Ashaiman
  and Afienya are the towns' nearest points).
- Model: `blender/trains/pesa_link.py` -> `public/data/v1/rail/` pesa-car-g/-r (628/616 triangles), -far (60), bogies
  per gauge. Read by a gen worker (new `model` job: protocol GenModel, pool.model()) with the landmark reader.
- Runtime: `src/rail/trains.ts`, `Quality.trains` (draw radius 1500/2500/4000/6000) and `trainNear`
  (150/250/450/700). Shuttles end to end, 40 s at stations, 150 s at the ends, 100 km/h (standard gauge) and 50 km/h
  (old line). Hooked in main.ts after worldLoaded; `__accra.trains()`.

### Measured (M3 Pro, Chromium, 1920x1080, High, dev server; machine loaded: load average 10-13, another user session)

- Frame time A/B for the stadium: not usable (reference pose drifted up to 8.7 ms within a run).
- Stadium, old -> new: landmarks GPU estimate 11.43 -> 16.86 MB; draws at s-air 457 -> 469.
- Trains at Tema Harbour (street, 30 m), off -> on: 256 -> 261 draws, 1.508 -> 1.550 M triangles, 6.80 -> 6.91 ms;
  air pose 247 -> 257 draws, 9.47 -> 9.57 ms (within noise). Glass and bogies cast no shadows (renamed).
- Owed on a quiet machine: the stadium's frame A/B (s-field, s-main), the trains', the bench.

### Not like the real ones yet / not built

- Cars and people ignore the trains at level crossings (the traffic sim has no crossings); no collision in ?game=1.
- The Accra - Tema unit wears 002's body and livery (001 is a Regio160); no headlights at night; no numerals.
- The stadium's west and south aprons: the game's ground is 1.1-1.3 m above the model's apron there (no grading done).
- The aerial photo of the seat words was not on disk, so no overlay sheet was made.

### Later, 30 Oct: the wall, the gate, Fly To

- "how did a wall end up in the stadium" / "delete the walls completely": the walls session's publish (02:48) gave the
  main stand's plot a compound wall 50 m east, across the track. Registry `nowalls` now covers the grounds
  (-120..100, -140..140), the warm-up track and the gate: no generated wall anywhere there (cut at run time, no
  plots run).
- "this is not supposed to be a house but an entrance gate with a roof": OSM way/765264264 (building=roof) is the
  roof of a gate over Jubilee Drive (a lift gate under it, OSM node). Replaced (registry `replaces`); the model draws
  it (group `gate`, 278 triangles): columns, a guard booth each side, raised barrier arms, fascia and a low hipped
  roof. No photograph at hand: its look is a guess. The site radius went to 360 m (landmark_sites.py) to reach it;
  pack v_12_6 re-placed again (bounds to y 3421).
- "can I find the trains with Fly To search?": yes now. The search worker reads rail/routes.json and lists each
  route as "Train, <route> (Pesa Link[ 002])" (group Train); picking one flies to where the train will be when the
  camera arrives (Trains.ahead: the flight's length + 4 s, 70 m off, 18 m up, 120 degrees round from its way of
  travel), host.flyToTrain. Checked in the pane: typing "train" lists both second and third; Enter on 002 lands
  beside it leaving Tema Harbour.
- My mistake: regenerating the registry wrote a cut-tantra entry, and I took it out of landmarks.gen.ts each time,
  thinking it was the bridges session's unpublished model. It had been live since 02:55. The bridges session put it
  back; the stadium's hunks are unchanged. After any regeneration, keep every entry and check that cut-dimples,
  cut-legon, cut-tq, cut-ako-adjei and cut-tantra are there, plus cut-achimota once the Achimota/Odaw session
  publishes it.
