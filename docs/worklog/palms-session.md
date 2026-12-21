# Palms session (12 Dec 2026)

Kobina: "we're making eden tree. our own tree system. the coconut, royal palm and banana/plantain you made are shit ...
look around the project and the external hard drive for actual models for these plants and let's use them". Then: "for
the palms, if you could use the textures, bole and fronds from the models and apply them to the old coconut and royal
palm models which could be programmatically generated, that would be nice. study the shapes very well especially the
origin of the fronds which is not an empty hole like you made it and the base/root area."

## What the models taught (the shapes)

Measured in Blender on the models (scratch tools, not kept):

- **Royal palm**, PlantCatalog "Realistic HD Royal palm (19/25)" (19.4 m, 286k triangles): stem 0 to 12.5 m, radius
  0.39 m at 0.2 m flaring from 0.28 at 1.2 m, swelling to 0.28 to 0.35 in its middle, 0.15 at its top; the crownshaft
  12.4 to 15.1 m (0.14 m at its foot, 0.11 at 14.0, 0.09 at 14.6) narrowing into the spear (0.04 m, up to 18.3 m). All
  16 stalks leave the crownshaft between 14.0 and 14.8 m, within 0.19 m of its axis: from inside its narrowing top, no
  hole. Their first 25 to 70 degrees up (the young steeper), reach 3.2 to 3.9 m; the first 0.9 m of a 3.9 m frond is
  bare stalk; the leaflets leave the rachis at 44 to 82 degrees (median 71) in an upper and a lower rank a side. Its
  root mass (1447 pieces, 94% of the stem mesh) mostly underground, about 250 roots over 0.3 m reaching 0.7 m out.
- **Coconut**, evolveduk "Coconut Palm": the crown is a cone of clasping leaf bases (its "boots", 0.53 m tall) on the
  stem's top, the fronds' stalk stubs and the nuts round it; no roots. Date palm 13/78: a knob of leaf bases closing
  over the apex (r 0.27 to 0.39 to 0.04 m), a skirt of roots.

## What was built

- `wasm/accra-trees/src/palm.rs` reworked: still generated, now dressed in a **kit** (the models' own pictures):
  - the crown's foot is a closed body of revolution: the coconut's knob of leaf bases (its boots' picture, three times
    round and once up), the royal palm's crownshaft (its own strip, a slight swell, narrowing to a third at its neck)
    and spear;
  - every frond grows out of it: its foot set into the foot's surface, the young high and steep, the old low; a bare
    stalk (a tube, broad where it clasps, narrowing to the rachis, the stalk's picture) and then the leafy strips;
  - coconut fronds: one strip a side, the frond's photo run along it every 1.5 m, every other run mirrored, the rows
    either side of a run's start their own (no stretched quad across it), leaflets sheared forward, a width profile,
    hanging in a V; the two dead fronds in the same photo dried; four bunches of nuts on stalks under the knob (the
    green nut's skin, darkened, and the model's ripe one), never thinned or swung;
  - royal fronds: four strips (a side's upper and lower rank) on the frond's four baked bands, each as wide as the
    frond's own leaflets reach for its length (0.87 m on 3.92 m);
  - the foot: the stem's flare and 32 (coconut) or 36 (royal) roots as the royal model has them: 2.8 to 6 cm thick,
    hardly tapering, from the bole 2 to 5 cm up down onto the soil and lying on it (half their girth in it), 3 to 22
    cm out, most short, their ends blunt (a last short step to 0.4 of their girth, as mesh.rs caps a chain with a
    point twice its girth long); three or four sides in the near trunk, none in the far one (the look check says how
    it got there).
- `tools/veg/kits/palmkit.py` builds the kits into `tools/veg/kits/coconut/` and `tools/veg/kits/royal/` (PNGs and
  kit.txt, in git; the models are not). The royal's frond is baked from its own leaflets: each blade straightened along
  its own uv, laid at the angle it leaves the rachis, into four bands. Its mesh extraction (`extract.py`, Blender) is
  cached in `tools/veg/kits/out/` (ignored).
- `tools/veg/kits/palmsplice.mjs`: the palms baked alone and put into the live `public/veg/eden.bin` (the last two
  geometries of every part), `eden_twigs_*.webp` (atlas blocks 25 to 28), `eden_bark_*.webp` (layers 8 and 9) and
  `src/veg/eden.gen.ts` (their sizes and leaf colour), every other tree's bytes left as they are. A full bake
  (`tools/veg/treebake.mjs`, the trees session's) builds the palms the same way now: blocks `kit <name>` + `kitpart`,
  barks `kit <name>` (`wasm/accra-trees/src/bin/treebake.rs` Block::Kit, `tools/veg/kits/kits.mjs`).
- `tools/veg/kits/palmlook.mjs`: the look ring (three palms placed with the editor on Black Star Square).
- Then `tools/veg/impbake.mjs --out=<staging>` and its four files copied in (the trees session waited for it).

## Triangles (each palm, per part)

| Part (drawn) | coconut before | coconut after | royal before | royal after | the big Eden trees |
|---|---|---|---|---|---|
| canopy (near, High/Ultra) | 3184 | 6400 | 2656 | 3936 | 3000 to 5700 |
| crownMid | 520 | 824 | 668 | 716 | 550 to 700 |
| crownFar | 144 | 184 | 202 | 272 | 190 to 280 |
| trunkMid (near trunk) | 104 | 974 | 104 | 3249 | 2700 to 4600 |
| trunkFar | 25 | 35 | 25 | 35 | 160 to 340 |

## Look check

`node tools/veg/kits/palmlook.mjs --q=high [--sun=170,62]`: three palms (a coconut, a coconut bent 24 degrees, a royal
palm) placed with the editor on Black Star Square, 45 views each: down from 25, 60 and 150 m, four obliques from the
air, an oblique from 30 m, far (140 m) from four sides, middle (32 m) and eye level (7 m) from eight, up the stem from
its foot, the foot close, the crown close from three sides and from above, under the crown, the joint of stem and
crown's foot, the bark.

First ring (game's own late sun), what was wrong and is fixed:

- **A white line along every coconut frond seen from below.** The frond photo's lower leaflets stop short of the
  rachis; the sky showed through the gap. The kit now paints the rachis as a solid band of its own colour, row by
  row, and both halves of the frond take it (palmkit.py, palm.rs `rachis` with its half-width).
- **The roots read as staples** stuck in the ground round the foot: 48 and 56 roots of 1 to 3 cm. A first try with
  16 and 22 thicker roots leaving the bole up to 0.45 m high stood round the foot as claws (second ring). The royal
  model's own foot (its trunk mesh, rendered in Blender) has many short roots at the soil line, 5 to 25 cm out past
  the bole, a fringe and not a cage. Now 32 (coconut) and 40 (royal), 1.6 to 3.2 cm thick, leaving the bole 2.5 to
  9 cm up, down onto the soil and lying along it (a fifth of their thickness in it) 8 to 30 cm out past the bole; the
  royal's foot swells more (flare 0.35 to 0.5). Small roots get 4 sides in the near trunk (was 5).
- **Then the roots did not show at all**, nor the swollen foot. Not the palm's fault: on the square's paving every
  plant stands 3 to 8 cm too low. Banded height posts beside a palm (`palmlook.mjs --marks`), shot with the ground
  hidden (`--noground`), put its base 7 to 10 cm under `groundAt`; the game's depth pick put the drawn ground 2 to 6 mm
  over it. A plant's height is taken in the gen worker (src/gen/worldEditsPlants.ts, src/gen/vegetation.ts:
  `terrain.heightAt`), whose TerrainSampler has no road bed (`bed` is never set there), while the terrain draws the
  ground laid flat under the roads and the square's paving is a road surface: the bed is +7.6 cm under the coconut's
  first spot, +6.6 under the royal's. Told the trees session (shared placement code, theirs to fix; it sinks their
  root bases too, and floats plants where a bed lowers the ground). The look palms moved to the square's west edge
  (x 3000), where the bed is under 1 cm within 0.8 m of each foot.
- **The royal's stem cut off under the crown** in the view from just under it: not the model. The game's near plane is
  0.12 of the camera's height above the ground (src/main.ts), 1.3 m up there, and that view stood 1.2 m off the stem.
  The view now stands 2.2 m off. With the trunk and the crown each hidden in turn (`--hide=veg_trunk`,
  `--hide=veg_canopy,veg_canopy_pre`) the stem runs whole into the crownshaft.
- **The palms' stems drawn inside out** (and the old palms' before them): from under the royal palm's crown the
  stem's near wall was missing, and through it the crownshaft's open foot showed, which sits inside the stem. Palm
  stems are made by the old generator's `mesh.rs tubes()`, which winds its rings inwards; the bark material is
  one-sided and the Eden trees' own tubes (eden.rs) face out. A count of the faces of every closed piece in the bake
  (`winding.py`, scratch) gave the palms' stems, roots and frond stalks 0% facing out, the Eden trees' boles 100%. The
  stems are turned out after the build (`palm::outward()`, called in treebake.rs's palm branch; mesh.rs untouched), the
  stalks wound the other way (`grid_rev`); every closed piece of both palms now faces out. (A first fix turned the
  crownshaft, knob and nuts instead, which were right: undone.)
- **A dotted fringe round every round part** of the crown (stalks, the crownshaft's top, the nuts): the leaf shader
  thins a card seen edge on, and that ate their outlines. With the trees session's OK, `src/render/vegetation.ts`
  skips it where `aRank < 0` (a flat varying `vSolid`; the palms' solid parts and the fruit spheres).
- **The coconut's knob and the crownshaft's foot drawn as a zigzag** where they meet the stem (second ring): their
  buried part was as wide as the stem, so the two outlines crossed between rings. Their buried part now sits well
  inside the stem (0.72 to 0.76 of its radius, inside even the far stem's five faces) and steps out past it at the
  stem's top, with a ring at that step (`foot_heights`): one clean line where they meet.
- **The near nuts faceted** like cut gems: 8 sides round instead of 6 (canopy 5156 to 5524 triangles); the ripe nut's
  picture taken from its middle, without the model's seams at its edges.

Fourth ring (noon, sun 170/62, the palms on bed-free ground), what was wrong and is fixed:

- **A yellow zigzag where the royal's stem meets its crownshaft**, 5 cm tall, plain from under the crown. The rings of
  the crownshaft's foot were merged when close (`foot_heights`), and a close knot could be merged into the next knot:
  the lip 5 cm below the stem's top went, and the crownshaft came down to the stem as a cone 33 cm tall, crossing the
  stem's nine faces (radii measured from eden.bin by slicing both meshes, `joint.py`, scratch). Knots are never merged
  now, and the lip is 2 cm deep: the crownshaft stays inside the stem to 1 cm under its top.
- **The roots a ring of grey spikes**: fat (1.6 to 3.2 cm), all much the same length, lying on the soil to the
  tube's cap, which mesh.rs makes a point twice the root's girth long. Tried in turn, each shot at the foot: thin
  (1 to 2.4 cm) and many on a low arch with the point buried read as sticks; short thick ones diving into the soil at
  30 to 50 degrees read as teeth (a tube meeting the ground aslant shows a long point). The model's own (its foot
  rendered in Blender, `roots/sheet.jpg` in scratch): short blunt sausages lying on the soil. So now: lying on it,
  half their girth in it, ending in a short step down to 0.4 of their girth, the cap a stub. On four nodes with a
  sharp turn a root cost 70 triangles (mesh.rs rings any turn over 20 degrees three times); the curve now keeps its
  turns gentle where it can, and roots under 2 cm get three sides.
- **The coconut's knob read as a pineapple**: a ball 0.8 m across (twice the stem's girth) of small scales between
  thin stalks. Fewer repeats of the picture (twice round, once up) made the scales bigger and it still read so. The
  model's knob is hardly seen: the stalks' clasping feet and the nuts hide it. Now 1.4 times the stem's girth, the
  picture once round and once up, at 0.75 of its exposure (it stands in the crown's shade).

The roots and the knob were shot again close (`--sets=close --views=...`) after each try, and the crown views at noon
after the last: the royal's join one clean line from under it and from either side; the knob reads as the stem's top
with its leaf bases. The whole ring under the game's own low sun (`palms-high`) after the roots' last change and before
the knob's: nothing broken; the fronds a rich olive with the light through them, the roots hardly seen in the
long shadows.

The whole ring on Medium at noon (`palms-medium-sun170_62`, after the knob's change): nothing broken; Medium draws the
middle crown and the far trunk at every distance (the trees' own ladder, `vegCardPx` 0), so up close the trunk is the
far one's few flat sides with no roots (35 triangles; it was 25), and the crownshaft's join is the same clean line.

- **The fronds pale and flat at noon next to an Eden tree** (`palmlook --ref=0` stands a street tree 14 m south of the
  coconut): the exposure the same as the trees' (0.9 to 0.95), the atlas no paler, but the normals all up. The game's
  leaves take one normal for both sides of a card (`normal = normalize(vNormal)`, no flip for the back), and Eden's
  cards face every way (normal.y averaging -0.27 to +0.04, 46 to 75% facing down: half of a crown in its own shade at
  noon), where every frond's faced the sky (+0.49 coconut, +0.64 royal, 7 to 18% down): every frond lit on both
  sides, then the light through it on top. Now each frond vertex's normal is 0.4 its own facing and 0.6 the way out
  from the crown's middle (the mean of the fronds' midpoints): +0.22 and +0.27, 35% and 28% down; the rising fronds
  face the sky, the hanging halves and the lowest fronds turn out and down (`palmlook-ref13`).

- **The coconut's rachis a zip from below**: the frond picture's rachis is a flat band (made solid by palmkit.py, so
  no sky shows through it), and from under the crown, seen aslant, it read as a pale strip edged with the leaflets'
  dark bases, a zip along every frond. Now a rib in the near crown (`ribs`): a three-sided tube along each frond from
  the stalk's end to a point at the tip, in the picture's own rachis colour, 30 triangles a frond (the coconut's near
  canopy 5,620 to 6,400). On its own round normals the rib faced away from the sun from below and read as a black
  stick among the lit leaflets: it is shaded as its frond is (the leaves' facing leant out from the hub, a quarter
  its own roundness). The royal's rachises read as thin lines already: none there.

After the normals: the whole High ring again at noon (`palms-high-noon14`, 45 views a palm), the crown views under the
game's low sun (`low14`) and on Medium (`med14`): crowns with lit tops and shaded undersides, the foot, roots, knob
and joins as before, nothing floating or missing. After the ribs: the coconut's crown, under and joint views at noon
(`rib16`) and its close set under the low sun (`low17`), the air and middle views at noon (`mid17`). Under the low sun
the rib reads as the frond's midrib; from straight under it at noon the rib covers the pale band, and a thin dotted
line stays at its edge where the picture's leaflet bases are dark. The impostors were baked again from the new
normals and ribs (table unchanged, pictures only) and checked close up with `vegCardPx:4000,vegCrownPx:4000`: the
palms' shapes, a little greener than the models.

- **The royal palm's foot was not the model's** (the model's renders laid beside the game's shots, `report_royal.jpg`
  in scratch): the model stands on a mound of some hundred roots leaving the bole's lowest 0.4 m and reaching 0.7 m
  out over the soil; the game had the flare and a fringe of stubs. Now 72 roots (`ROYAL_MOUND`), 2.8 to 4.8 cm
  thick, from 3 to 42 cm up the bole (most low), each in a fillet down onto the soil (steep at the bole, flat at its
  end), the high ones reaching furthest, with a sideways bend and an S so they cross; its low ones are the fringe
  (the royal's own fringe loop is gone). Shot at its foot (`foot18`): a mound, but the roots fanned straight out like
  fingers and ended in points. Then (`foot19`) 84 roots, each heading off the radial by up to 26 degrees, a stronger
  S, and blunt ends (a last ring at 0.6 of the girth and a low cap; the coconut's caps are lower too): from 7 m the
  royal stands on a mound of roots as the model does. Still short of the model close up (2.6 m): its roots are rounder
  and curlier and some 250; ours are 84 on four sides, and the facets show that near. Five sides: about +750
  triangles a royal; left for Kobina (royals stand only where the editor puts them).
- **Every root cost twice its rings**: built as the stem's side chains, mesh.rs `tubes` starts a chain at its parent
  (the stem's axis at the soil) and rings the turn where the root leaves the bole three times, inside the wood. Roots
  cost 52 to 76 triangles each where their own rings ask 21 to 36: 1,660 of the coconut's 1,884 near-trunk
  triangles, drawn with the crown out to ~110 m (the game has no closer trunk level). The roots are now kept apart
  (`Palm::roots`) and drawn by palm.rs's own `root_tubes`, a ring a point and a blunt cap, faces out (checked: every
  face wound along its normal, as the stem's). The coconut's near trunk 1,884 to 974 triangles; the royal's, with
  its mound of 84, 3,249 (2,331 with the old fringe; 72 roots as side chains were 5,377). The impostors were not baked
  again for the roots: a palm's foot is under a pixel where they are drawn.

Seen and not changed: the royal's nearest leaflets, a metre or two from the camera inside the crown (`under_90`),
read as bands folded at their middle: each rank's strip has three columns (`mid`), so the leaflets' droop bends at one
line. Five columns on the near royal would round it, about +3,900 triangles a royal in card range: left for Kobina.

From straight under a crown at noon the backlit leaflets wash out to near white (`rib16`). That is the shared
light-through term in the leaf shader (`pow(vl,4)*1.6 + vl*0.25`), the trees session's, the same for every tree; the
palms show it most because a player looks up through them. Told the trees session, not changed.

(The fronds' paleness at noon was first put down to the shared light through the leaves: their pictures are no paler
than the trees' (mean sRGB 106/104/50 coconut, 78/97/26 royal, 83/110/41 Eden's) and their light-through values match
(0.46 and 0.67 against 0.54 to 0.76). Beside a tree in the same light it was the normals: see above.)

## Perf

Measured with a scratch A/B (`abprof.mjs`, scratch `palms/ab/`): one build on two look servers, the old palms (the
backup of eden.bin, the atlases, the impostors and both generated modules taken before the first splice, on :5313)
against the live tree (:5314); a fresh Chromium a page, uncapped, 1600 x 900, sounds off; at each pose, after
`idle()`, the median of 240 frames; rounds interleaved (old, new / new, old), 3 rounds, median of the rounds. Apple
M3 Pro. The machine's load was 4 to 5 (Spotlight and media analysis, not the game); no other game tab drew.

Poses: `bench` (1452, -7145, 150 m up: few palms, the reference), `labeye` (Labadi's groves, 1.7 m up), `labair`
(the same, 60 m up), `coast` (8700, -5500, 150 m up). Royal palms stand nowhere in these (none are placed by the
pipeline).

```
Perf: palms remade (kits, closed crowns, roots, ribs, normals)
Scales with: the palms within the near-crown range (vegCardPx 110 on High/Ultra, ~110 m for a 16 m palm), the
  middle crown's on every preset; the trees' own caps
Frame, before -> after (uncapped interval, median of 3 x 240 frames, M3 Pro, 1600 x 900):
  run 2 (final palms)      High              Ultra
  bench                    9.80 -> 9.72      14.47 -> 14.42
  labeye                   8.03 -> 8.42 (+0.39)  14.66 -> 14.94 (+0.28)
  labair                   9.77 -> 10.04 (+0.27) 15.65 -> 16.03 (+0.38)
  coast                    10.68 -> 10.78    16.50 -> 16.65
  run 1 (roots still as side chains): High labeye +0.24, labair +0.38, coast -0.01, bench -0.06;
    Ultra +0.27, +0.47, +0.04, +0.01; Medium bench +0.05, labeye -0.33, labair +0.09, coast +0.52
    (Medium's draw the middle crown and far trunk only; its spread is the noise of these poses, 0.3 to 0.5 ms)
Triangles a palm: see the table above (coconut near crown 3,184 -> 6,400, near trunk 104 -> 974). The scene's
  totals swing 0.2 to 0.8 M between page loads with streaming, so they are not compared here.
Draws: unchanged (the palms ride in the trees' draws). GPU memory: the same textures at the same sizes.
Download: +355 KB (eden.bin +114 KB, the twig atlases +160 KB, bark +44 KB, impostors +37 KB).
Main thread / worker: nothing new (baked geometry).
Per preset: Low the trees' ovals (unchanged); Medium the middle crown 520 -> 824 and far trunk 25 -> 35, nothing
  measurable; High and Ultra the near crown and trunk as above.
Bench flight: not run (mostly aerial over the CBD, few palms: the grove poses are the worst case).
Not measured: other hardware; the royal palm's cost (placed only with the editor: its near trunk is 3,249 and near
  crown 3,936 triangles a palm).
```

So: a regression of about 0.3 ms on High and Ultra where palms are densest (the Labadi grove), in both runs; nothing
measurable elsewhere. High at these poses is over 8.3 ms before the palms. Told to Kobina with what could buy it
back. The coconut's near crown by part: fronds 3,016, nuts 1,536, ribs 780, stalks 780, foot 288 triangles.

## The basics, before any cut (12 Dec 2026, afternoon)

Kobina, on the playground: "before any cut and all let's get the basic right. 1. the barks look like shit. 2. the wavy
fronds movement is not right. fronds just move left, right, up, down depending on wind speed and direction, with their
stalk fixated where it's attached". Then his shot from under a coconut: the stem in black and white stripes, the nuts
patched like footballs, the ribs black.

- **The fronds swing whole.** Each frond, its stalk and its rib are turned as one about the point the frond is
  attached at (`palmSwing`, src/render/vegetation.ts), no longer bent by the trees' limb sway and leaf flutter.
  Swept round towards downwind and lifted where they point into the wind (streamed out a little where they point
  with it), more in the gusts and the harder it blows, and swinging about that on each frond's own beat, side to side
  and up and down; none in still air. The attachment rides in bytes that were free: the card centre's fourth word
  (x, z) and the leaf's fourth byte (y), the way from the card's centre to it in 5 cm steps (`Mesh::piv`, pack.rs
  `cards`); a new card kind, `KIND_PALM` (5). Eden trees' bytes are unchanged (piv empty, 0). Checked: every frond's
  vertices decode to one point within 4 to 5 cm (scratch `pivcheck.mjs`); clips at 0, 4.5 and 13 m/s show the fronds
  turning as pieces, the stalk's foot fixed (scratch `windvid.mjs`, `windrec.mjs`).
- **The bark's rings.** The anti-tiling sampler shifted each cell's picture up and down as well as round, so the
  ring scars of one cell lay between another's where they blended: doubled pale stripes. A palm's stem and roots now
  carry a flag (`palm::ringed`, the tube's third byte, `aTrk.y`), and their bark is shifted round only.
- **The relief.** The coconut model's normal map is strong, and the bark shader takes slopes up by 1.35 and by up to
  1.73 more where cells blend: each ring's ledge faced the sky and its foot the ground, a pale and a black stripe a
  ring. The kit's bark slopes are now 0.4 of the model's (palmkit.py `flatter`).
- **Facets.** The stem the game draws close up (trunkMid) had 9 sides; the derivative tangent frame changes at every
  side, a chevron per ring looking up the stem. Now 12 (trunkMid 974 -> 1049 tris coconut, 3249 -> 3324 royal).
- **Football nuts, black ribs and stalks: a kit bug.** palmkit.py shrank the normal maps weighted by their own alpha,
  which in these maps is a leaflet's byte (0 on wood), so every nut, boot, stalk and the rachis band came out as
  (0, 0, 0): the leaf shader reads that as a normal tipped hard over. Now weighted by the picture's coverage, the bytes
  taken nearest. The rachis band and the stalks also pass a little light (0.3) and count as a leaflet (byte 128): as
  wood they took none and stood black against the glowing leaflets from below.

Perf: the frond swing (leaf shader, palm cards only) and the palms' ringed bark (bark shader, one flag)
Scales with: palm cards drawn near (the crowns within the vegetation's card range on each preset); the bark flag is
  a compare per bark pixel, the swing ~30 ALU ops per palm card vertex, nothing per pixel
Frame, before -> after (uncapped interval, median of 6 x 240 frames, interleaved, M3 Pro, Chromium, 1600x900, High;
  the before is the look server with vegetation.ts as it was at 10:30, scratch vite.vegab-oldshader.config.ts on
  :5313, the after the live tree on :5314, both on the live trees' data):
  bench (150 m up, few palms): 10.03 -> 10.00 ms (-0.03)
  labeye (Labadi's beach groves, 1.7 m up): 8.37 -> 8.44 ms (+0.07)
  labair (the same from 60 m): 10.41 -> 10.29 ms (-0.11)
  (every round within 0.2 ms of its median but one on each side; a first 3-round run on High and Ultra with
  Kobina's Brave tabs busy swung 2 ms between rounds of the same build and is not used)
Draws / triangles: unchanged by the shader; +75 triangles a palm stem close up (trunkMid 9 -> 12 sides)
Main thread: none. Worker: none. Download: eden.bin grows by the two stems' extra sides (not weighed); kit pictures the same size
Per preset: the same shader on all four; Low and Medium not measured
Bench flight: not run (no change to what is streamed or drawn beyond the palms' stems)
Not measured: Medium, Low, Ultra (only the noisy run: +0.25, +0.72, +0.31, -0.16 ms, within its noise); other GPUs

- **Impostors baked again** (12 Dec, ~11:20, at the trees session's request: the palms' kit pictures had changed under
  them): the full `VEG_PORT=5333 node tools/veg/impbake.mjs` (115 layers), the four files backed up first to scratch
  `impbake-backup`. The table changed only for the royal (114: centre y 8.772 -> 8.822, radius 9.977 -> 9.925, half
  height 9.119 -> 9.068). Checked in the game (`palmlook.mjs --fard=`, new option): from 32 m with cards and crowns
  pushed off (`vegCardPx:4000,vegCrownPx:4000`) the coconut, the bent coconut and the royal are palms, the street tree
  beside them leafy; from 180 m (the palms about 50 px tall) the game draws their crowns, and forced to impostors there
  they read as dark leafy blobs, not stars: the 64 px pictures lose the fronds at that size (a trial bake of models 2,
  113, 114 shows the pictures themselves are right, a palm from every side). Not a fault at the sizes the game draws
  impostors (under the far crowns' line: 15 to 36 px at the trees session's measured poses on High), but the reason not to lower the crowns' line for palms.

## The palms' settings, palms grown in the playground, every source model to view (12 Dec 2026)

Kobina: "add them and add check other regular tree options you can add. also why aren't we showing palm trees grown on
the playground? i want to be able to view all the palm models models you got." Then: "check the ext drive I added a
new set of palms".

**Why the playground had no grown palms.** It grew Eden trees only (`ez.rs` through `grow_tree`); the palms were grown
by `palm.rs` in the bake alone (`treebake.rs`, then `palmsplice.mjs`), so the playground could show the baked palms
(`game:113`, `game:114`) but not grow one, and had nothing to set.

**What was built.**
- `palm.rs`: every number the palm grows from is an option (`PalmOpts`, 46 slots: stem, foot and roots, crown, the
  crownshaft or the knob of leaf bases, nuts, detail). `web.rs` gains `grow_palm(opts, kit, block)` and
  `palm_defaults(royal)`; `treebake.rs` reads the options from the models list (`w[6..]`). With no options, and with
  the presets' own numbers, the bake gives the same bytes as before (checked).
- The presets: `tools/veg/plants/palms/coconut.json`, `royal.json`; `tools/veg/palmopts.ts` reads them (`palmOpts`)
  for `palmsplice.mjs` and `treebake.mjs`, and writes `src/veg/palms.gen.ts` (the wind and bark tint the game reads).
- The playground: subjects `palm:coconut`, `palm:royal` (group "Eden Tree · Palms"), grown in the page by the same
  `palm.rs` with the kit's pictures and drawn by the game's own vegetation materials (`Vegetation.debris(look, cap,
  own)`), so what is seen is what the game draws close. Grown in ~11 ms the first time, ~2 ms after. Triangles match
  the bake exactly (coconut stem 1,049 + crown 6,400; royal 3,324 + 3,936). Panel (`tools/veg/palms.ts`): Stem,
  Foot and roots, Crown, Crownshaft and spear (royal) or Knob of leaf bases (coconut), Nuts (coconut), Wind, Detail,
  with Seed and Random seed. Save writes the preset and `palms.gen.ts`.
- What applies when: **wind and bark tint** reach the game on Save (model table row 9, `src/render/vegetation.ts`,
  and row 4); **the shape** (every other setting) reaches it on the next bake: `palmsplice.mjs`, then the impostors.
- The wind: Swing (the steady turn into the wind), Flutter (the beat), Beat speed, Gusts (how much the gusts come and
  go); at defaults the shader's numbers are the old ones (1, 1, 1, 0.4).
- `fitSun()` was missing from the playground's game-model view, so a baked tree opened first looked darker than the
  same tree grown (0.49% of pixels apart at the foot before, 0.05% after).
- Every palm model to view: subjects `source:<id>` (group "Source models · Palms"), served by `tools/veg/palmserve.ts`
  (`/palm-sources`, `/palm-source/<id>`, a fixed list, nothing else on disk) and loaded by `tools/veg/sources.ts`
  (GLB with meshopt; a zip of OBJs through fflate and OBJLoader). The panel says who made it, the licence (from the
  GLB's own credits), what the game took from it, its triangles, meshes, height and load time.
  - The zips lost their material files. Their pictures are paired by a table in `palmserve.ts` (`maps`), worked out
    from each OBJ's shape and uv range against the pictures (scratch `packtools/zipbounds.py`, `zippair.py`), and the
    panel says how. Normal maps and colour pictures are told apart by their mean colour (some are named the wrong
    way round in the Mexican fan palm). Models made with z up are stood up (`up: 'z'`).
  - The Florida royal palm has no cut-out for its fronds (they show as solid ribbons): that came with its lost
    material files.

**The new pack on the drive** (`/Volumes/Arx 1T/Coconut Palm Pack.zip`, 12 Dec 11:53): a grove of coconut palms, two
OBJs in centimetres (`model_0` the wood on `coconutpalm1`: five tall trunks to ~9 m, short ones, cut stumps, green
nuts; `model_1` every frond on `coconutpalm2`), 2048 px colour, normal and roughness pictures, the fronds' cut-out and
transmission. 93,173 triangles as drawn (56,782 once the strips' degenerate joins are dropped). No material files, no
licence file, no author: likely taken from a web viewer, like the Florida and Mexican fan zips. Its bark (grey, with
lens-shaped leaf scars in rings) is the real coconut's and better than ours. Not used: Kobina's word on its source and
licence first.

**Checked.** The four zips and eight GLBs opened headless (`pgcheck.mjs`), each in 3 to 4 s, no page errors; shots
of each (tree, and crown, near and foot for the fan and the Florida). A slider moved by key regrows (fronds 26 -> 22),
Save wrote the preset (restored after). Wind sliders change the motion live (frame-to-frame change 11.5 at
Swing/Flutter 0 against 20.6 at 3, same wind). Not checked: every slider one by one on the picture; the palms in
the game after a changed shape (none was baked).

Perf: the palms' wind settings (model table row 9: one more texel fetch per palm card vertex) and the row-4 bark tint
from the presets
Scales with: palm card vertices drawn near (the crowns within the card range on each preset); nothing per pixel
Frame, before -> after (uncapped interval, median of 3 interleaved rounds x 240 frames, M3 Pro, Chromium, 1600x900;
  the before is vegetation.ts as it was before this round, scratch ab/vite.vegab-preopts.config.ts on :5313, the
  after the live tree on :5314, both on the live trees' data):
  High   bench 9.65 -> 9.70 (+0.05), labeye 8.42 -> 8.46 (+0.03), labair 10.04 -> 10.07 (+0.03), coast 10.66 -> 10.57 (-0.09)
  Medium bench 5.47 -> 5.47 (0.00), labeye 4.06 -> 4.01 (-0.06), labair 5.53 -> 5.52 (-0.01), coast 5.29 -> 5.25 (-0.04)
  (all within the rounds' spread; triangles and draws the same within streaming noise)
Draws / triangles / GPU MB: unchanged (the model table grows by one row: 10 x MAX_DRAWS RGBA float texels)
Main thread: none in the frame. Worker: none. Download: none (palms.gen.ts is a few lines)
Per preset: the same shader on all four; Low and Ultra not measured
Bench flight: not run (nothing streamed or drawn changes)
Not measured: Low, Ultra, other GPUs. At defaults the shader's numbers equal the old constants, so the game's picture
  is the same by construction (not shot in the game this round).

## Two barks, glossy fronds, the neck upright, the royal's dying fronds (12 Dec 2026, from 14:20)

Kobina: "1. use the coconut palm pack's bark as a bark variation our coconut so we have 2 kinds of barks. 2. the frond
leaves in our is not glossy like it should be. look at the evolvduk leaves. 3. also no matter how a palm tree bows or
become gnarly, their neck area always stays up 4. the Royal palm 11 m (11/25) has dead and semi dead fronds and
leaves. let's adopt."

**The pack's bark, the coconut's second bark.** The Coconut Palm Pack (`/Volumes/Arx 1T/Coconut Palm Pack.zip`, read
in place) has **no licence file and no author**; it is used at Kobina's word (his request above), as he asked, and
that is still open: where it came from and whether the shipped game may carry it. `palmkit.py pack_bark()` takes the
left half of `coconutpalm1.png` and its normal map (the bark's 1,024 px), two copies side by side resized to 512 px,
the slopes flattened (0.6), read up the stem at 0.7119 (its rings' aspect on our trunk: 2 x 0.5 x 1.055 / 1.482).
Kit files `bark2_col.png`, `bark2_nrm.png`, `bark2 0.7119` in `kit.txt`. `treebake.mjs` puts it in the bark array after
the palms' own (layer 10) and gives the model `bark2: [layer, vscale]` (eden.gen.ts); `palmsplice.mjs` does the same.
In the game (`vegetation.ts`, model table row 10): a share of the trees (Second bark share, 0.5) wear it, picked by
the tree's own seed, in the vertex shader. Playground: "Second bark share" and "Bark here" (first / second).

**Glossy fronds.** The leaves' roughness per model (row 10 w, Leaves' roughness, 0.55: the evolveduk coconut's own
roughness map) did nothing visible on its own: the fronds' light normal leans out from the crown's hub (`FROND_OWN`
0.4, set 12 Dec so the crown reads as one body), so a lower roughness only spread a dull haze over the crown and never
glinted (shot at 0.75, 0.55, 0.4, 0.3 and 0.05: the same picture). Now the sun's highlight takes each leaflet's own
face and fold (`leafGN`: the card's face from the screen derivatives, towards the eye, with the kit's normal map
slopes on it at 2.2 times), while the diffuse light keeps the crown's normal: `RE_Direct_Leaf` in place of three's
`RE_Direct_Physical` (the same sums, the specular on `leafGN`). Every other leaf: `leafGN` zero, three's own function.
Dead and yellowing leaflets stay matt (roughness 0.85 where the picture is not green: `tx.g - tx.r`).
- The slopes at 0.9 (the diffuse light's) left a near frond's flat strip (two points across) glinting as one whitish
  plate; at 2.2 the glints break up leaflet by leaflet (playground, sun behind).
- The sky's sheen on `leafGN` as well frosted the upper fronds milky white in the game (scratch look13-A against
  look13-B, noon): it stays on the crown's normal. Against the old shader at the same views (look13-old) the crown is
  no paler; the new one glints leaflet by leaflet where the old was matt.
- The game has the sky's light map (`scene.environment`, sky.ts); the playground has none, so the sky's sheen shows
  only in the game.

**The neck upright.** `palm.rs leaning()`: the stem rises upright into its lean over the first 12% (`LEAN_BASE`),
runs straight, and over the top `neck` share (coconut 0.45, royal 0.3) curves back to upright, so the crown always
sits level on the stem. `lean_for()` finds the lean that puts the top `bow` m out. Gnarl (0 by default) wanders the
stem in two slow waves, calm under the neck; a gnarled stem gets 24 rings instead of 12 so its curves stay smooth.
The game's bend of a placed plant (`vegBend`) follows the same three parts (`vegAxis`, row 11: the neck share), so a
palm bent where it is placed keeps its neck upright too.

**The royal's dying fronds**, from the 11 m royal (11/25, `realistic_hd_royal_palm_1125.glb`): its yellowing frond
(`Roy_leaf_stalk_03`: green at the rib, yellow, straw at the tips) and its dead one (`Roy_leaf_stalk_04_1`) baked flat
into the royal's kit, which is now four blocks wide (27 to 30; `treebake.rs` takes a kit of any width in one row).
Royal: Dead fronds 1, Yellowing fronds 2. They hang from the crown's foot, hooked (`curl` 0.3 / 0.35), their leaflets
straight down off the rib, a fringe as on the model (they first lay in a tight sheet along the rib like a cape).

**Files of the trees session's that I changed** (it is offline): `wasm/accra-trees/src/bin/treebake.rs` (a kit's width,
a kit's second bark), `tools/veg/treebake.mjs` (kits' widths, second barks, `bark2` in the models), `src/render/
vegetation.ts` (rows 10 and 11, `vegAxis`, the second bark, the leaves' roughness, `RE_Direct_Leaf`),
`tools/veg/plants.ts` (a side view). Mine: `palm.rs`, `palmkit.py`, `kits.mjs`, `palmsplice.mjs`, `palmopts.ts`,
`palms.ts`, `palmserve.ts`, the two presets, `palms.gen.ts`. Generated: `public/veg` (eden.bin, twigs, barks,
impostors), `eden.gen.ts`, `treeimp.gen.ts` (only the palm's layer 113 moved: its new stem).

**Looked at in the game** (`palmlook.mjs` on the look server with the live tree, scratch :5318, High, noon): the whole
ring of the coconut, the bent coconut and the royal (129 views, no console errors), shot again after the last shader
change; a row of eight placed coconuts (scratch `barkrow.mjs`): four wear the second bark (trunks 0, 1, 2, 6), as the
0.5 share asks, and the two barks read plainly apart (the pack's grey and scaly with fine close rings, the first
smooth with dark ring scars), no seam or repeat up the stems. The bent coconut's crown sits level from every side.
The royal's yellowing and dead fronds hang as fringes under the crown. Labadi's groves from the air and the coast;
the eye-level poses there stand behind compound walls (not a palm fault).
- Up close the new glints are pale patches along a run of leaflets near the rib (the kit's normal map, steepened 2.2
  times): broken leaflet by leaflet, not a plate, but a little chalky at arm's length. Left for Kobina to judge.
- The impostors are baked with a fixed roughness (0.75): no glints beyond the crowns' range.

Perf: the palms' second bark, glossy fronds and upright neck (vegetation.ts: row 10 and 11 of the model table, a hash
  and a compare per trunk vertex, `vegAxis` per palm vertex, `RE_Direct_Leaf` and the leaflet normal per leaf pixel
  of a palm frond); the royal's dying fronds (kit pictures only, no new triangles)
Scales with: palm trunk vertices and palm frond pixels drawn near (the cards' and crowns' range on each preset);
  other leaves take the `leafGN` zero test only
Frame, before -> after (uncapped interval, median of 3 interleaved rounds x 240 frames, M3 Pro, Chromium, 1600x900;
  the before is vegetation.ts as it was this morning, scratch ab/vite.vegab-13old.config.ts on :5317, the after the
  live tree on :5318, both on the new palms' data):
  High   bench 15.86 -> 15.92 (+0.06), labeye 13.08 -> 13.09 (+0.01), labair 15.55 -> 15.29 (-0.25), coast 15.60 -> 15.47 (-0.13)
  Medium bench 6.36 -> 6.46 (+0.10), labeye 4.65 -> 4.72 (+0.07), labair 6.71 -> 6.61 (-0.09), coast 6.24 -> 6.30 (+0.06)
  (all within the rounds' spread, signs mixed. Every number is 3 to 6 ms over 12 Dec's on High, the bench pose too,
  where 11 palm crowns are in view: the machine was loaded (a playground page drawing in the app's browser pane), the
  same for both sides of each round)
Draws / triangles: the same within streaming noise (both sides swing 3.84 / 4.64 M at the bench pose; both sides draw
  the new meshes). The meshes as spliced: coconut canopy 6,400 / crown mid 824 / far 184, trunk 1,470 / 1,049 / 35;
  royal 3,648 / 668 / 260, 4,805 / 3,324 / 35 (the royal's dying fronds are its oldest fronds, not added ones; a
  gnarled stem's 24 rings only when Gnarl > 0, 0 on both presets)
Main thread: none. Worker: none. Download: the second bark, one more 512 px layer in the palms' bark array
Per preset: the same shader on all four; Low and Ultra not measured
Bench flight: not run (nothing streamed changes but the palms' data, re-spliced)
Not measured: Low, Ultra, other GPUs; High's absolute numbers on a quiet machine

## The Eden trees' CPU work in Rust, and the city's colours (12 Dec 2026, 22:00 to 13 Dec 00:30)

Kobina: "VERY IMPORTANT: if there's anything you're doing that can be moved to rust/wasm, do it. it will be faster",
then "i mean in the actual game not playground", "in fact i need this rust migration for the entire eden tree. not
just palms", and "make only 10% of the trees in the city the colored ones. 3% yellow and white, 3% green and white and
the rest 84% green and 10 of the green with flowers".

### What ran outside Rust in the game, and where it is now

Timed in the game (look server :5319, run.html silent, the default start view, High) before anything moved:

| Work | Where | Before | Now |
|---|---|---|---|
| A chunk's plants: hash, size, density, deal (kind, size, colour), packing | generator workers, `buildVegChunk` (TS) | 0.534 µs a plant warm; 1.11 ms a chunk in game | Rust `Plants` (wasm/accra-veg plants.rs): 0.104 µs a plant; 0.30-0.36 ms a chunk in game (three loads) |
| The twig atlas's cover levels (4096 x 2048, 12 levels) | vegetation worker, `coverMips` (TS) | 497 ms cold (texcheck), 513 in game | Rust `TexKit::cover` (tex.rs) in a worker of its own: 63.6 ms alone, 138-227 in game while the city loads |
| Rows flipped, BGRA swizzle, layers and flat pictures halved | vegetation worker (TS) | in the 513 | Rust `TexKit::load / halve_flat / halve_layers` |
| The ground under each plant (`terrain.heightAt`) | generator workers (TS) | 0.10 µs a plant | stays: the terrain's own sampler (another system's code); one call a kept plant after the Rust |
| decodeVeg's unpack of a pack's 12-bit positions | generator workers (TS) | 3.5 ns a plant, 0.08 ms a pack, once a pack | stays: copying the pack into wasm and back costs what the loop does |
| The impostors' index buffer | vegetation worker, at init | 16,384 quads once a session | stays: well under a millisecond, once |
| A selection's answer applied (draw lists, ranges, three.js state) | main thread, `onLists` | 0.054-0.067 ms an answer, 0.275 answers a frame: 0.017 ms a frame | stays: bounded by 4 rungs x 120 models, not by trees; most of it is three.js state for the draws, which only the main thread can set; moving the arithmetic saves under 0.01 ms a frame |
| The selection itself | vegetation worker | already Rust (Selector) | unchanged |

- **Exact.** `tools/veg/dealcheck.ts` builds every chunk of the city (306 packs, 4,640 chunks) both ways at densities
  1, 0.6, 0.25 and three `only` settings: 27,840 builds, 22,773,969 plants, **0 bytes differ** (inst, prm, cells, n).
  `tools/veg/texcheck.ts` decodes every file the game loads and makes it both ways, at every halving a preset asks
  for: **0 bytes differ** at every level (12 of the twig atlas, 10 of a cut-out leaf atlas), every strip (BGRX bark,
  BGRA shrubs), the srgb halving too. The TypeScript (`buildVegChunk`, `coverMips`; the old worker's halve, halveFlat
  and flipInto kept in texcheck.ts) stays as the reference and for the editor's main-thread crowns.
- **How the Rust matches to the bit**: the deal's tables are handed over as the TypeScript holds them
  (src/veg/dealTables.ts: the pools' running weights as their Float32Arrays, sizes' scales as `Math.pow` made them,
  the kinds' look rows), sums in the same order in f64, `Math.imul`'s wrap, `Math.floor` to i32, `Math.round` as
  floor + half; the textures' sRGB tables (LIN f32, ENC 4096 bytes) exported from coverMips.ts.
- **Cover levels made faster without changing a byte**: a byte's cover and its decoded colour read from tables of
  what the division and the decode give; level 0's texels over the cut counted in 32-texel blocks (every tile's
  corner at every level falls on a block corner or the picture's edge, asserted in debug), not a 33 MB table of every
  texel; level 0's cover read from its bytes, not stored as 32 MB of floats; each column's and row's place among the
  tiles worked out once. Native 72 -> 42 ms (`cargo run --release --example texbench`, synthetic 4096 x 2048).
- **The textures' worker** (src/workers/vegTex.worker.ts) is made by src/render/vegetation.ts at load and closes
  itself once the textures are sent: the atlas and its levels pass through the module's memory (about 110 MB at the
  top), which a wasm instance never gives back. The decoder writes straight into the module's memory; one copy out.
  The decoder chose BGRX for the bark normals on one run and I420 on another: planar formats are converted by the
  decoder as before.
- The generator workers load accra-veg (112 KB) once each (`plantsKit()`).

### The city's colours (src/veg/dealt.ts `vegDealCity`, plants.rs `city_deal`)

The pipeline's trees each draw once from three shares, by a hash of their 70 m patch (one in eight by their own hash,
so a patch is mostly one look but not all): 10% the colour kind's eight coloured looks (red, pink, orange, purple,
yellow, red maple, copper, bougainvillea, in the old pool's weights), 3% its yellow-and-green look, 3% its
white-and-green look; the rest are dealt as before from their species' pools with the green tones only (tone & 3),
and 15% of those whose model flowers (ceiba, almond, flamboyant, orange, neem, mango, raintree: two thirds of the
green) show their flowers (tone 6, the flamboyant 7), which is 10% of the green, tree by tree (each by its own hash:
the first cut drew flowering by 70 m patch too, and the look check found whole stands in flower and none round them;
from 25 m down most crowns in view were pink). Palms are as they were. A plant
placed by hand in the editor keeps the tone it was given (`placed`); a pipeline plant moved or edited keeps the city's
deal.

Shares over the whole city (all 306 packs, 3,755,900 trees, Rust build, `cityShares()` in dealcheck.ts):

| | Asked | Before | Now |
|---|---|---|---|
| Green | 84% | 93.0% | 83.97% |
| Green with flowers | 10% of green | 0.84% | 10.00% |
| Green and white | 3% | 1.36% | 2.97% |
| Yellow and green | 3% | 1.19% | 3.03% |
| Other colours | 10% | 4.46% | 10.04% |

(The before shares were tallied with parallel fetches that dropped some packs, 3.68 M trees counted of 3.76 M; as
shares they stand.) "Yellow and white" I read as the colour kind's green_and_yellow look (the yellow variegated twig),
there being no yellow-and-white look; conifers and the rest are dealt by the same shares.

`?vegcity=0` deals every tree as before (the look checks' A/B; plants.rs `set_city_on`, protocol `vegCity`).

### Look check (13 Dec, 00:10-00:50)

In the game (run.html, High, silent), the same 19 views with the old deal (`?vegcity=0`) and the new, as pairs
(docs/screens/look/colours-new2/pairs_*.jpg; colours-old for the before): Achimota woods (1000, 1000) and an open
stretch by a road north of it (3000, 1000), straight down from 25, 60 and 150 m, an oblique from 30 m, four obliques
from 220 m out and 90 m up; at a road's eye level and 12 m up; then twelve views inside the woods at eye level (four
ways, two spots), 12 m up and straight up into the canopy (colours-new2-eye).

- First cut: flowering by 70 m patch put whole stands in flower (most crowns pink from 25 m down). Made per tree; the
  second set has one tree in flower in that view and scattered blossom from 60 and 150 m.
- The coloured looks stand in 70 m stands (red, orange, yellow, white crowns together), as the kinds always have;
  from 220 m they read as stands of flowering species in the wood. Kobina may want them more scattered: say so.
- Leaves, bark, shadows, the variegated looks and the pink look are drawn as before (the textures are byte for byte
  the same); nothing broken found in any shot.
- Not checked: night, Medium (its twig atlas is the half-size level of the same cover levels, checked byte for byte),
  Low (no crowns, no textures), Ultra.

### Perf

Perf: the Eden trees' chunk deal and texture decoding moved to Rust; the city's colour shares
Scales with: plants in a chunk (generator workers, ~0.1 us a plant now); the texture files, once a session
Frame, before -> after (uncapped interval, profile.mjs, one load a value A B A B, M3 Pro, 1920 x 1080, High):
  not readable: another session's Playwright carports looks ran throughout (load average 17.9); the four runs gave
  new 40.7 / 12.9 ms and old 28.1 / 38.8 ms at bench, the order flipping with the load. Triangles and draws at the
  three poses are the same within run-to-run spread (bench 5.27 / 5.30 M new, 5.29 / 5.30 M old; 631 / 637 draws
  new, 638 / 638 old). The frame's own vegetation code is unchanged (0.021-0.024 ms a frame on the main thread).
Main thread: unchanged. Load, main thread: unchanged code, but its WebGL uploads are the big stalls of the
  vegetation's load and swing with the machine: "texture rows" 132-444 ms, "texture layer upload" 61-363 ms in one task.
Worker: a chunk's plants 1.11 -> 0.30-0.36 ms (in game); 0.534 -> 0.104 us a plant (dealcheck, warm, interleaved);
  the twig cover levels 513 -> 138-227 ms in game while the city loads, 497 -> 63.6 ms alone (texcheck, cold).
Memory: the textures' worker closes after the load (its module's ~110 MB goes with it); generator workers +112 KB
  of wasm each.
Download: +15 KB gzipped (accra_veg_bg.wasm 78,013 -> 114,424 bytes; 28.7 -> 43.6 KB gzipped).
Per preset: the same code on all four; Low loads no tree textures.
Bench flight: not run (the machine was loaded by other sessions' runs throughout).
Not measured: other hardware; the frame cost of the colour shares beyond triangles and draws.

## The trees' textures sent to the GPU without dropping frames (13 Dec 2026, 00:45 to 01:35)

Kobina: "Yes, split them" (the trees' texture uploads, which held the main thread and dropped frames while loading).

### What was wrong

- three.js r186, a `DataArrayTexture` sent a layer at a time (`addLayerUpdate`) with `generateMipmaps` on, rebuilds
  the whole array's mip chain on the GPU after every layer it sends: 118 times for the barks and the shrubs (11 + 11 +
  48 + 48 layers), about 17 ms of the GPU's time each. The frames behind them ran late for two seconds, and the next
  GL call waited for the GPU process: measured with `getError` before each call, 1,402 ms of waits in all, p50 18.6 ms,
  max 63.6 ms, on a quiet machine (an uncapped Playwright run on a loaded one: single calls of 91 to 170 ms).
- ANGLE on Metal (measured in a context of its own): an upload into an sRGB texture costs the GPU 1.3 to 2.3 ms a MB,
  a linear one 0.1 to 0.3 ms a MB; and the first part-write into an sRGB texture in a context costs 13 to 22 ms, once.
  A 1 x 1 full write does not pay it; a 16 x 16 texture with an 8 x 8 part-write does (14.5 ms, then a 1024^2
  part-write 0.78 ms and an array's first 1 MB layer 4.4 ms).
- A part of an array layer written first had the driver clear the whole array before it: a dropped frame on the
  bark's first rows. Whole layers do not.

### What it does now

- **Every mip level is made in the textures' worker, in Rust** (`TexKit::mips`, wasm/accra-veg/src/tex.rs): the mean
  of four, sRGB colour averaged as light (the `lin`/`enc` tables), the rest as stored. Against the GPU's own
  `generateMipmap`: within 2/255 on every texture and level, mean 0.03 to 0.14 (`mipCheck()` in tools/veg/texcheck.ts:
  bark colour and normals, shrub colour at two halvings and normals, twig normals at two halvings, the hedges' leaf
  normals; Rust 1.1 to 13.4 ms a texture). Averaging the stored sRGB values instead would differ by up to 73.
  The twigs' and leaves' cut-out colours keep their cover levels (unchanged, 0 bytes differ, `texCheck()`).
- **three makes the storage only** (`dataReady = false`, `mipmaps` = the worker's levels, `generateMipmaps` off); the
  bytes go up from src/render/vegetation.ts in pieces of at most 4 MB a frame (`STRIP_BYTES`), an sRGB byte counted as
  ten (`SRGB_COST`): flat textures by rows, arrays by whole layers. No mip is built on the GPU. Afterwards the texture
  is marked as whole again with `generateMipmaps` on, so a lost context rebuilds it the usual way.
- **The sRGB first-write is paid on the loading screen** (`warmSrgbWrites`, src/render/warm.ts, called from main.ts
  where the vegetation is made).
- Medium: the same path (the longest upload call 0.44 ms).

### Look check (13 Dec, 01:12-01:30, look server :5319, 1280 x 800)

- 15 views on High (two woods at the eye all round, 40 m back at 12 m, an oblique from 30 m, straight down from 60 and
  150 m, an aerial, a road at the eye and from 12 m), old path and new: the leaves moved with the wind between the
  two loads (that is the difference counted), so 6 views again with `vegWind:0` on High and 4 on Medium.
- High, still: the bark close up (the trunk filling the left of the frame), at 3 m and at 8 m, the crowns, the
  flowers and the shrubs show the same in both; what differs is the grass (it moves) and the clouds. Medium: mean
  difference 0.02 to 0.11 of 255, nothing over 8 in 99.97% of the pixels.
- Nothing broken found: no black or missing textures, no blur or sharpening at any distance, bark detail the same.
- Not checked: night; Low (no tree textures); Ultra; a lost context.

### Perf

Perf: the trees' texture uploads in pieces, every mip level made in the worker
Scales with: the texture files (once a session, while loading): 4 MB a frame, an sRGB byte counted as ten
Frame while the trees' textures go up (60 Hz vsync like a player's screen, Playwright, M3 Pro, 1920 x 1080, High,
  looking at the sky from the start point so the trees' uploads stand out; old,new x3 interleaved, load 4.0):
  frames dropped (over 33 ms) in the window: old 21 / 21 / 17, new 4 / 5 / 5; of those with one of our calls in the
  frame: old 21 / 21 / 17, new 2 / 3 / 1. Longest frame 50 ms in both (one new run 33.3).
  the window is longer: old 3.10 s (165 frames), new 3.95 s (231 frames), from the smaller sRGB pieces.
  The 2 s before the trees' textures (other systems loading): 17 to 21 frames dropped, worst 217 to 283 ms, both.
  The impostors after: 345 frames, none dropped, both. After loading: 16.67 ms, both.
Uncapped (same, A B A B): the window's frames are dominated by the rest of the city loading (p99 142 to 230 ms,
  worst 158 to 472 ms in both, no order between them); the GL calls' waits read as 93 to 170 ms in both: uncapped
  runs overstate them (memory: perf measuring traps). Not used for the verdict.
Main thread: our longest call 1.5 to 4.2 ms (old) against 2.9 to 3.6 ms (new) capped; the GPU's share is what moved.
  After removing the A/B switches (01:31, three capped loads, Chrome's own GPU process busy at 50% from something
  else): longest 'texture rows' 4.1 / 7.4 / 18.5 ms, 'texture layers' 0.9 / 3.8 / 5.9 ms. (A load in the hidden
  Browser pane read 108 and 115 ms: a hidden pane runs as a background page, its timings not usable.)
Draws / triangles / GPU MB: unchanged (the same textures, the same levels).
Worker: + the levels, 1 to 13 ms a texture (about 32 ms for all), in the textures' worker while the city loads.
Download: accra_veg_bg.wasm +1 KB (115 KB).
Per preset: the same path on Medium, High, Ultra; Low loads no tree textures.
Bench flight: not run (load only; the frame after loading is unchanged).
Not measured: other hardware and browsers (the sRGB cost is ANGLE on Metal's; elsewhere SRGB_COST only slows the
  load a little); a 120 Hz screen.

### Files

Mine: wasm/accra-veg/src/tex.rs (`mips`), src/workers/vegTex.worker.ts (sends the levels), src/veg/wire.ts (comment),
tools/veg/texcheck.ts (`mipCheck`). The trees session's: src/render/vegetation.ts (`textures()`: send/fill, the
constants). Shared: src/render/warm.ts (`warmSrgbWrites`, appended), src/main.ts (two lines after the multi-draw ask).
Scratch tools (not in the tree): uploadab.mjs, timeline.mjs in the session's scratchpad.
