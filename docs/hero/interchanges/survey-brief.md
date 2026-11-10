# Survey brief: one interchange or bridge in Accra, from Street View and the satellite (look only)

You are surveying one real structure so that it can be modelled faithfully in Blender for the game "Accra Flight"
(a 3D Accra). Kobina, the owner, checks every model against the real place; he said "street view will help here a lot"
and he rejects models that are not faithful. Your job is research only: you write no code in the repository and
change no repository file.

## Browser
- Use the app's built-in browser (tools `mcp__Claude_Browser__*`). Create ONE tab of your own with
  `mcp__Claude_Browser__tabs_create` and pass its `tabId` to every call. Never touch tabs "seed" or "tab-1" or any tab
  you did not create (other agents and the game are using them). Close your tab at the end (`tabs_close`).
- Do NOT use Playwright or the project's tools that launch it (tools/roads/svlook.mjs, satlook.mjs, lib.mjs): forbidden.
- Google consent page: click "Reject all" (decline optional cookies), never "Accept all".
- Street View URL: `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=LAT,LON&heading=H&pitch=P&fov=F`
  (wait ~6 s after navigating). Satellite: `https://www.google.com/maps/@LAT,LON,MZ/data=!3m1!1e3` with M metres of
  view (e.g. 300m) or `https://www.google.com/maps/@LAT,LON,18z/data=!3m1!1e3`. Note the capture date Street View
  shows (bottom right / "Image capture"); prefer the newest panos (2023-2025). A highway's two carriageways can have
  different dates: try ~15 m over on the other side.
- Every screenshot you take is saved by the tool under a path printed with it ("[Image: source: ...jpg]"). Copy each
  useful one into your folder (below) with a descriptive name, e.g. `cp <path> <folder>/sv_05_north_arm_looking_s.jpg`.

## Output: a folder SCRATCH/refs/<site>/ with
1. `notes.md`: everything a modeller needs, with numbers:
   - where it is: lat/lon of its centre, and of each arm/end; convert to the game's local metres with
     `cd /Users/kobina/WebstormProjects/accra-above-1-files/pipeline && uv run python -c "from accra_pipeline.frame import to_local; print(to_local(LON, LAT))"`
     (x east, y north, metres).
   - its layout: tiers (which road at which level), every carriageway with its lanes, direction and width; where
     each ramp starts and ends (on the ground and at full height); spans and their lengths; pier/bent count, spacing,
     shape (round columns, wall piers, hammerheads, portal frames...), and sizes; deck depth and edge shape; parapet
     type (New Jersey concrete, metal railing on upstand, height); approach walls (reinforced-earth panels, plain cast,
     colour); vertical clearance under each deck; medians (type, width); sidewalks; stairs; lights (types, spacing,
     on the deck, under it); signs; drainage.
   - its look: colours (paint, concrete tone, any bands or stripes), textures, ornaments, murals (what they depict,
     where, how big), planting, fountains, monuments, night lighting if any photos show it.
   - measure: lanes (3.3-3.65 m) and car lengths (~4.5 m) as rulers in Street View; satellite for plan dimensions
     (use the scale bar). Give each number a confidence (measured / estimated / guessed).
   - what you could not see, and conflicting evidence (panos of different years).
2. The images, named so the notes can refer to them, with the lat/lon/heading/date of each Street View in notes.md.
3. A plan sketch: `plan.md` with an ASCII or coordinate description of the layout in local metres (centre lines of
   each carriageway as a few points, deck extents, pier positions). Read the plan off the satellite in your own
   words and numbers (look only, nothing traced or copied into the game).

## The OSM data the game has (to compare; OSM can be metres off at elevated roads)
`cd /Users/kobina/WebstormProjects/accra-above-1-files/pipeline && uv run python SCRATCH/box.py X0 Y0 X1 Y1` lists
the OSM bridges/tunnels/layered ways in a box of local metres (add a 6th argument `all` to list every road). Say where
OSM's lines differ from what you see.

## The game today (optional, to say what is wrong)
The game runs at http://localhost:5199/ in tab "seed" — do NOT drive that tab. You may open the game in your own tab
(`http://localhost:5199/`) and call `__accra.look(x, y, heightAboveGround, headingDeg, pitchDeg)` through
`mcp__Claude_Browser__javascript_tool` to view the site as drawn now; wait ~8 s; screenshot. Keep it short: the
research is the point. Close your tab when done (a game tab costs the machine a lot).

Rules: Google imagery stays in the scratchpad; never put it in the repository. Do not trace: read numbers.
Spend your effort on the views that settle the shape (each arm, each ramp, under the decks, the piers close up), not
on 50 similar shots. Aim for 15-40 good images. Finish with a summary of the structure in your final message
(the notes' first section), which is all the main agent sees directly.
