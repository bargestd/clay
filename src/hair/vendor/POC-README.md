# Web 3D Hair PoC

Real-time hair for 3D human characters in three.js, built the way AAA games build card-based hair, and tuned for high quality at low cost. Fifty-nine hairstyles are generated procedurally — sixteen men's, twelve women's, and thirty-one Afro-textured styles for men and women — from hair cards, masses of coily hair drawn coil by coil, woven cornrows, locs, twists and braids on parted sections, buns, puffs and knots, and fur shells. Each style has four LODs, and everything renders with a physically based hair shader. An in-browser editor picks styles, beards, moustaches, sideburns and eyebrows from a library of thumbnails, shows any one of them alone, gives each its own settings (length, curl, relaxing, colour), reshapes the hairline, the sideburns and the outlines of the beard, the moustache and the brows point by point, sets each style's fade, strand type, curl, parting and part, grooms the hair and the beard with brushes and razor lines, and undoes any of it.

The styles follow reference renders from CGTrader packs: *12 Real-time man Hairstyles – Hair Collections 05 and 06*, and the women's sheet of *12 Real-time woman Hairstyles – Collection 12*. The pack's own assets aren't used: the strand texture atlas and all the hair are generated from code in this repository. The head is [*Male Head*](https://sketchfab.com/3d-models/male-head-0247a25a04ba46b99629130277fe39b7) by Alexander Antipov, licensed [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/) (`assets-src/male_head.glb`), smoothed and fitted by `scripts/bake-head.ts`.

![Afros, coils, puffs, buns and knots in the viewer's reference look](docs/styles-afro.png)

![Braids, twists and locs](docs/styles-braids.png)

![Fades and short cuts, medium and long styles](docs/styles.png)

## Running it

```bash
npm install
npm run dev        # viewer at http://localhost:5173
npm test           # unit tests (generation, budgets, LODs, colour, head)
npm run e2e        # production build + headless browser test: every style, plus the editor
npm run build      # static site in dist/
npm run bake       # rebuild the strand atlas
npx tsx scripts/bake-head.ts [head.glb]   # rebuild the head assets
node scripts/sheet.mjs [url]              # re-render the images of this page from a running viewer
node scripts/thumbs.mjs [url]             # re-render the library's thumbnails (public/thumbs) from a running viewer
```

The viewer has a library of presets (below), hair colour presets, key/rim light controls, wind, an LOD override with a table of what each LOD draws (cards, strands, coat layers, triangles), and debug views (alpha, root→tip, strand ID, flow, occlusion, tangent, shadow). The **Cards** button in the top bar (also *Cards view* under Render) shows the hair as cards: every card a plain white polygon with its quads outlined, the body of a mass of hair and the head as outlined meshes, on a black backdrop, at whichever LOD is selected. Every style has cards to show: its own, and for short hair, the face's hair and an afro's coat the cards that stand in for their strands and coat layers. *Fine hair as* (under Render) picks what those are drawn as in the finished picture: strands and coat layers, cards (what a game engine gets), or Auto (strands near, cards at LOD 3). It also has live stats, including GPU time where `EXT_disjoint_timer_query_webgl2` exists, and an export of every LOD as glTF. The view is only redrawn when something changes (the stats read *idle* at rest); `?continuous` draws every frame, for measuring. It opens in the **Reference** look (Clay orange backdrop, soft frontal light, the ¾ angles), so the styles can be compared directly with the reference renders. URL parameters `?style=<id>&look=reference|studio|grey` pick a style and look; `?fresh` ignores edits saved in the browser.

## Editing hair

![The editor: a lined-up, bearded Curly Top Fade with the Hair tab, the toolbox and the edits box](docs/editor.png)

The left panel is the **library**: every preset as a thumbnail, in tabs — **Hair** (in sections: Afro & coils; Braids, twists & locs; Ponytails, puffs, buns & knots; Fades & short cuts; Medium; Long), **Beard** (33, in sections: Stubble & short; Full beards; Goatees & chin; Jaw & cheeks), **Moustache** (25: Natural; Thin; Handlebar; Hybrid), **Sideburns** (9) and **Brows** (12). A click applies one; the card in use is outlined, and a dot marks a hairstyle with edits. The thumbnails are rendered from the viewer itself by `scripts/thumbs.mjs`, as PNGs with no background: each card shows its thumbnail on the backdrop of the look in use, so changing the backdrop needs no new thumbnails. A beard, a moustache, a pair of brows or of sideburns shaped by hand can be **saved as a style of your own** (a name and *Save as a style* at the top of its pane): it joins its tab of the library under *Yours*, with a thumbnail taken on the spot (no background either), is kept in the browser and in exported files, and a ✕ on its card removes it.

The bar at the top of the canvas chooses what is **shown**: a tick each for the **Hair** on the head, the **Sideburns**, the **Beard**, the **Moustache** and the **Brows** (with the eyelashes), in any combination (the head's hair without its sideburns, the beard and brows without the hair, ...), and **All** to tick them all again. A double click on a name shows that kind alone: it hides the rest, opens its settings and its tab of the library, and points the camera at it; **All** brings everything back and returns the camera to where it was (unless it has been moved by hand since). While one is shown alone, turning to another's settings or library tab shows that one instead. A combination of several leaves the camera and the panes where they are.

The right panel has seven tabs: **Look** (hair colour presets and melanin / redness / grey / shine sliders, dye, the **skin**: the grey mannequin of the reference renders or a skin tone, lights, the head's **pose** and gravity, render settings), **Head** (what belongs to the head itself: hairline, ears), and one for each kind of hair, with settings of its own: **Hair** (what belongs to the haircut: fade, texture, length and volume, sections and roots, start point, part, razor lines), **Sideburns**, **Beard**, **Moustache** and **Brows**. The grooming tools sit in a **toolbox** along the bottom of the canvas, and undo, redo and files in an **edits** box at its top right. **Undo and redo cover everything**: a brush stroke, a razor line, a slider let go, a point dropped, a style picked, a reset, the skin tone, an import are each one step (the history is kept until the page is reloaded).

### Head

The head shows where hair grows (amber), the ear zones (blue) and the outline (bright line) while points are being edited.

- **Hairline.** A free-form curve on the head. *Presets* cover the M / rectangular / wave / round shapes at low, middle and high positions, natural variations (juvenile, mature, receding, widow's peak) and barbered lineups (square, rounded, with a point). *Sliders* adjust any of them: forehead height, temple recession, widow's peak, nape height, edge softness (crisp lineup to soft natural edge) and irregularity. *Points on the head:* drag a point anywhere (points may pass each other, so an edge can be vertical or overhang); Shift-click the head to add one; Alt-click to remove one; double-click one to make it a sharp corner. Untick *Symmetric* to shape each side on its own. The outline itself is always a smooth line: *irregularity* only thins how densely hair grows along it.
- **Ears.** Click or drag on an ear to centre its zone; sliders set its size, tilt and position. Hair never roots inside the zone, on any style.

The hairline, the sideburns (in their own pane) and the ears feed `scalpPoint()`, so every style follows them: lengths, fades and painted coverage are all measured from the outline.


### Sideburns, beard, moustache and brows

Each has a pane of its own. A beard and a moustache start as short, straight strands; everything else is a setting.

![Beard and moustache styles](docs/styles-facial.png)

- **Style.** The same styles as the library's cards, and *Save as a style* for one of your own. Beards: clean shaven, five o'clock shadow, stubble, heavy stubble, patchy, short boxed, lined-up, faded, beardstache; corporate, full, tapered, big, ducktail, French fork, Garibaldi, Old Dutch, Shenandoah; goatee, circle beard, extended goatee, pointed chin, Balbo, anchor, Royale, chin puff, soul patch; chinstrap, Brett, chin curtain, mutton chops, friendly mutton chops, Imperial. Moustaches, grouped as barbers group them: *natural* (stubble, natural, chevron, lampshade, walrus, painter's brush, toothbrush, pyramid, parted, heavy), *thin* (pencil, parted pencil), *handlebar* (handlebar, petite handlebar, English, Hungarian, Dalí, Fu Manchu) and *hybrid* (horseshoe, Zappa, Imperial, beardstache, joined to the beard, downturned). A beard that is worn with a particular moustache (a circle beard, a Balbo, an anchor) sets it, and one that is worn without (a chin curtain) removes it; a hybrid moustache brings its beard (a Zappa its soul patch, a beardstache its stubble); the others leave the other part alone.
- **Hair.** *Strand length* (to 60 mm for a beard, 30 mm for a moustache, 14 mm for a brow hair; a sideburn takes the haircut's length unless it is given its own). *Coiled (nappy)*: a toggle between straight strands and curling ones, then the **curl settings**: *curl* (waves, then curls, then tight coils), *curl size* and *frizz*. *Relaxed* (to 200%, as on the head's hair): up to 100% the curls open until the hair is straight, hangs longer, lies flatter and takes a gloss; past it the hair is pressed sleeker and flatter still, straight hair included; on brows it is the laminated look, the hairs brushed up and out. *Density*: how many hairs grow. A beard and a moustache also have *fullness* (body: lying close to the skin, to standing out, bushy) and *clumping* (hairs gathering into locks); a beard has *patchiness* (thin and bare patches, the cheeks first). Curl, frizz and relaxing belong to the hair, not the style: they stay when another style is chosen.
- **Colour.** *A colour of its own* gives the part its own melanin, redness and grey (a greying beard under dark hair, ginger sideburns); off, it takes the colour of the hair on the head. It stays through a change of style too.
- **Shape.** *Edit outline on the face* puts points on the outline, as on the hairline: a beard's cheek line (amber) and neckline (blue), a moustache's or a brow's upper edge (amber) and lower edge (blue). Drag a point to move the line there, Shift-click the face to add one, Alt-click one to remove it, double-click one for a sharp corner; untick *Symmetric* to shape each side on its own, and *Reset outline points* to undo it all. The points move each line from where its sliders put it, so the sliders go on working: for a beard, the cheek line and the neckline, how much hair the cheeks and jaw, the chin and the soul patch carry, the chin's width, how far back along the jaw it runs, edge softness (lined up to natural), whether it joins the sideburns, and the *chin shape* a long beard is drawn to (rounded, pointed, forked, squared); for a moustache, thickness, width, droop, how far the ends turn up, a bare strip above the lip, a gap under the nose, and *combed down* (a walrus); for brows, thickness, arch, length, tilt, spacing, tail drop and shaved slits. Sideburns keep their three blue points (*Edit points on the head*) and their sliders: length, width, taper, bottom angle, fade-out.
- **Beard fade.** *Fade height* grows the beard in from the cheek line over that height, from the length set by *fades from* (0: skin); *neck taper* does the same from the neckline.
- **Brushes and the razor** work on the hair of the face as on the head's: *comb* turns the hairs, *lift* stands them off the skin or presses them down, *length* lengthens and trims, *erase* shaves a patch (Shift puts it back), and the *razor* draws a shaved line (through a brow, a slit). What is drawn on a beard, a moustache or a brow belongs to the face, whatever hairstyle is on the head; *Remove brush & razor edits on the face* takes it all off.
- **Eyelashes** (in the Brows pane): length of the upper and of the lower lashes, curl and density.


### Hair

Settings are kept per hairstyle, on top of the style's own defaults; **Reset this style's settings** removes them.

- **Fade.** A clipper gradient from skin (or a guard length) up into the top. Types: taper, low / mid / high, the three as skin fades, drop, burst, shadow, undercut — or none. Sliders: *height* of the blend above the ear, *blend* width, *drop* behind the ear, *burst* (an arc round the ear instead of a level line), *bottom* and *top* length (shown with their clipper guards), *connect* (how quickly the hair above the blend reaches its full length; 0 is a disconnected undercut) and the *gradient* curve. A fade can be put on any style, including a buzz cut or long hair. On hair that is clipper-short all over (the Buzz Cut) the gradient ends at the hair's own length, so it is spread over the whole blend: pick a fade type and the buzz cut fades from skin up to its few millimetres.
- **Texture.** A *strand type* sets the lot in one go: Type 1 straight, 2 wavy, 3 curly, 4A coily, 4C kinky. Then *curl* from straight through wavy and curly to coily, *curl size*, *frizz*, *clumping* (on coily hair: how much it gathers into separate clumps of coils), *relaxed* (straightening as a relaxer or a silk press does, which opens the curl, lets the hair hang longer and lie flatter, and adds gloss), *coil start* (how long a strand grows straight before it starts to coil: cut shorter than that, coily hair is short straight bristles) and *softness* (glossy with defined highlights, to matte and soft as coily hair is). Straight hair never picks up coiled strands unless curl is turned up.
- **Length & volume.** Multipliers on the style's length and volume, and *fullness*: more cards, more locs and braids (from smaller sections), a denser coat. *Hold* is how firmly the hair keeps its shape against gravity when the head is posed (Look → Pose & gravity): below ×1 it is limper and hangs sooner, above it is stiffer, as with gel.
- **Sections & roots.** For braids, twists and locs: the size of the parted sections each rope grows from, their pattern (boxes, bricks, diamonds, or free-form) and the width of the part lines of bare scalp between them.
- **Start point.** Where on top of the head the style starts from: the crown the hair radiates from and the middle of the parting, moved left ↔ right and back ↔ front.
- **Part.** None, right, middle or left, then position, angle, length, a shaved *hard part* width, a *zig-zag*, and how strongly hair is combed away from it.
- **Razor lines.** Lines shaved into the hair, drawn with the Razor tool.

### Toolbox

Tools act on the current style's guide strands, and the cards are rebuilt live (30–60 ms per update in the worker):

| Group | Tool | Key | Effect (Shift inverts) |
|---|---|---|---|
| View | Orbit | O | Orbit the camera |
| Shape | Comb | C | Drag strands in the stroke direction; roots stay planted, lengths are kept |
| | Lift | L | Lift hair off the head (flatten) |
| | Smooth | S | Relax kinks and waviness |
| | Clump | K | Gather strands into a lock (spread) |
| Cut | Length | T | Lengthen (trim) |
| | Erase | E | Remove cards (restore) |
| | Razor | R | Draw a line on the head to shave it into the hair (Shift keeps it straight) |
| Cards | Width | W | Widen cards (narrow) |
| | Select | V | Pick a card: drag its points to reshape it; set its width, roll and length; Delete removes it |

The active tool's options (brush radius, strength, reach into the hair, line width, the selected card) appear above the toolbox. *Mirror* applies every brush dab and razor line to the other side as well. `[` and `]` resize the brush, Alt-drag orbits while a tool is active, and Ctrl/⌘-Z and Shift-Ctrl/⌘-Z undo and redo whole strokes.

Edits are data: an ordered list of operations per style (`src/hair/groom.ts`), and one for the hair of the face, kept with the face. Brush operations are spatial, and card operations find their card by its root and layer, so edits still apply after the hairline or ears change and the hair regrows. Razor lines travel with the edits (so they undo) but act through the style: nothing grows in them, and the scalp shows through. The worker keeps each style's grown guides and only applies new operations; undo replays from the grown guides. Edits and settings are saved in the browser, and **Export** / **Import** move the hairline, sideburns, ears, facial hair (with its outlines, colours and brush edits), the skin tone, the styles saved as your own and every hairstyle's settings and edits as one JSON file. The glTF export includes the groomed result, and the strand hair as lines.

## The hairstyles

| Style | Set | Reference | LOD0 | LOD1 | LOD2 | LOD3 | Generation |
|---|---|---|---:|---:|---:|---:|---:|
| Swept-Back Taper | Men | preview 5 | 32.6k | 13.0k | 2.5k | 610 | 130 ms |
| Fringe Skin Fade | Men | preview 6 | 32.7k | 13.9k | 2.5k | 574 | 80 ms |
| Buzz Cut | Men | preview 10 | shells | shells | shells | shells | 0 ms |
| Textured Quiff | Men | previews 15–16 | 32.7k | 13.8k | 2.6k | 654 | 107 ms |
| Crew Cut | Men | — | 11.2k | 5.2k | 980 | 258 | 45 ms |
| French Crop | Men | — | 17.5k | 7.3k | 1.3k | 388 | 48 ms |
| Slick-Back Undercut | Men | — | 24.5k | 10.4k | 1.9k | 432 | 87 ms |
| Curtains | Men | — | 36.9k | 15.3k | 2.8k | 674 | 129 ms |
| Messy Medium | Men | — | 47.3k | 19.9k | 3.4k | 790 | 146 ms |
| Side-Part Wave | Men | preview 11 | 47.9k | 20.3k | 3.5k | 836 | 129 ms |
| Layered Side Fringe | Men | preview 12 | 44.7k | 18.2k | 3.2k | 784 | 128 ms |
| Messy Textured Crop | Men | set 06 · 14 | 33.8k | 13.7k | 2.5k | 626 | 78 ms |
| Textured Pompadour | Men | set 06 | 31.5k | 12.9k | 2.4k | 524 | 83 ms |
| Bowl Cut | Men | set 06 | 32.6k | 13.7k | 2.5k | 600 | 119 ms |
| Middle-Part Flow | Men | set 06 | 56.9k | 23.3k | 4.0k | 866 | 178 ms |
| Surfer Layers | Men | set 06 | 53.1k | 21.5k | 3.6k | 734 | 159 ms |
| Long Waves | Women | women 1 | 45.1k | 17.7k | 2.9k | 576 | 150 ms |
| Curly Shag | Women | women 2 | 53.3k | 24.7k | 4.5k | 822 | 212 ms |
| Short Curly Crop | Women | women 3 | 49.7k | 20.8k | 3.7k | 860 | 144 ms |
| High Bun & Bangs | Women | women 4 | 54.3k | 22.8k | 4.0k | 936 | 163 ms |
| Long & Straight | Women | women 5 | 44.7k | 18.1k | 3.0k | 522 | 139 ms |
| Long Bob | Women | women 6 | 47.3k | 19.5k | 3.3k | 642 | 141 ms |
| Long Curls | Women | women 7 | 60.8k | 24.3k | 4.8k | 1.0k | 170 ms |
| Blunt Bob | Women | women 8 | 48.4k | 20.4k | 3.3k | 704 | 168 ms |
| Long with Wispy Bangs | Women | women 9 | 43.5k | 17.7k | 2.9k | 530 | 130 ms |
| Curly Bob | Women | women 10 | 49.8k | 23.0k | 4.0k | 862 | 167 ms |
| Half-Up, Slicked | Women | women 11 | 48.5k | 19.7k | 3.2k | 594 | 141 ms |
| Messy Shoulder Waves | Women | women 12 | 51.2k | 21.3k | 3.5k | 666 | 151 ms |
| Curly Top Fade | Afro-textured, men | preview 8 | 14.4k | 6.7k | 1.2k | 480 | 35 ms |
| Locs Top Fade | Afro-textured, men | preview 9 | 32.4k | 13.3k | 4.8k | 846 | 40 ms |
| Cornrows | Afro-textured, men | preview 7 | 41.2k | 24.8k | 5.4k | 268 | 130 ms |
| Afro | Afro-textured, men | — | shells | shells | shells | shells | 6 ms |
| Afro Fade | Afro-textured, men | — | shells | shells | shells | shells | 5 ms |
| High-Top Fade | Afro-textured, men | — | shells | shells | shells | shells | 5 ms |
| Curly High-Top | Afro-textured, men | — | 10.9k | 5.5k | 1.0k | 354 | 31 ms |
| Short Afro Taper | Afro-textured, men | — | shells | shells | shells | shells | 5 ms |
| 360 Waves | Afro-textured, men | — | shells | shells | shells | shells | 0 ms |
| Sponge Twists | Afro-textured, men | — | 15.2k | 8.8k | 1.4k | 696 | 38 ms |
| Two-Strand Twists | Afro-textured, men | — | 7.4k | 3.4k | 474 | 348 | 24 ms |
| Short Locs Fade | Afro-textured, men | — | 10.8k | 6.3k | 816 | 348 | 21 ms |
| Frohawk | Afro-textured, men | — | shells | shells | shells | shells | 5 ms |
| Braided Top Fade | Afro-textured, men | — | 8.5k | 5.1k | 1.1k | 60 | 35 ms |
| Two Braids Fade | Afro-textured, men | — | 5.5k | 3.2k | 652 | 52 | 19 ms |
| Four Braids | Afro-textured, men | — | 12.0k | 7.1k | 1.5k | 108 | 36 ms |
| Freeform Locs | Afro-textured, men | — | 33.5k | 19.4k | 1.5k | 570 | 62 ms |
| TWA | Afro-textured, women | — | shells | shells | shells | shells | 6 ms |
| Big Afro | Afro-textured, women | — | shells | shells | shells | shells | 5 ms |
| Curly Afro | Afro-textured, women | — | 36.1k | 16.0k | 2.9k | 976 | 75 ms |
| Tapered Natural | Afro-textured, women | — | shells | shells | shells | shells | 6 ms |
| Short Ponytail | Afro-textured, women | — | 45.2k | 19.4k | 3.4k | 804 | 174 ms |
| Long Ponytail | Afro-textured, women | — | 49.0k | 20.8k | 3.9k | 924 | 169 ms |
| Afro Puff | Afro-textured, women | — | 39.1k | 16.3k | 2.9k | 620 | 131 ms |
| Two Puffs | Afro-textured, women | — | 35.4k | 14.7k | 2.7k | 592 | 115 ms |
| Bantu Knots | Afro-textured, women | — | 46.7k | 20.6k | 4.0k | 1.1k | 108 ms |
| Twist-Out | Afro-textured, women | — | 64.4k | 23.0k | 3.5k | 520 | 147 ms |
| Silk Press | Afro-textured, women | — | 49.1k | 20.0k | 3.4k | 624 | 146 ms |
| Box Braids | Afro-textured, women | — | 49.3k | 21.9k | 3.1k | 984 | 94 ms |
| Long Twists | Afro-textured, women | — | 31.0k | 13.7k | 1.8k | 528 | 59 ms |
| Long Locs | Afro-textured, women | — | 42.3k | 24.7k | 2.5k | 528 | 68 ms |
| Loc Bob | Afro-textured, women | — | 26.6k | 15.5k | 1.6k | 720 | 57 ms |
| Feed-In Cornrows | Afro-textured, women | — | 31.7k | 19.4k | 4.3k | 244 | 91 ms |

References: *preview N* is Collection 05, *set 06* is Collection 06, *women N* is the women's sheet; the Afro-textured sets are original. The counts are hair triangles, regenerated with `npx tsx scripts/stats.ts`. Generation runs in a Web Worker (the timings above are single runs in Node and vary by machine), and recent results are cached. Shells (buzzed, faded and clipped areas, stubble and short beards, and the coat of a mass of coily hair) come on top of these counts: a 4k-triangle scalp patch (16k where it carries a mass), trimmed to where the style has shells, drawn up to 16 times at LOD0 (one layer per ~0.36 mm of hair), then 10, 5 and 0 layers; a beard adds the face's own triangles the same way. A style listed as *shells* has no cards at all: an afro is its body and its coat.

## How it works

### 1. Strand atlas (offline)

![Strand texture atlas](docs/atlas-preview.png)

`scripts/bake-atlas.ts` rasterizes about 7,400 individual anti-aliased strands into 38 strips: dense, clump, thin, sparse and flyaway, in straight, wavy, spiky and coiled versions; clumps of tight coils lying every which way; the unrolled surfaces of a two-strand twist and a three-strand plait; braid strands and fuzz. Locks clump towards their tips, coils are drawn as real loops (several strands winding together into a ringlet), and strands taper at both ends. Two RGB textures come out of it, kept RGB so browsers never premultiply data channels:

| Texture | R | G | B |
|---|---|---|---|
| `hair_mask.png` | coverage | root → tip of the front strand | strand ID |
| `hair_flow.png` | strand direction x | strand direction y | ambient occlusion |

Attributes are dilated into empty texels so mipmaps never pull in garbage. The strip layout lives in `src/hair/atlas.ts`, shared by the baker and the card generator.

### 2. The head (offline)

`scripts/bake-head.ts` turns a glTF head into three runtime assets:

- **Clean-up:** vertices split along UV seams are welded, and the holes are closed: the eyes, mouth and nostrils with recessed caps, the cut of the neck flat. Two levels of **Loop subdivision**, evaluated on the limit surface, smooth the low-poly mesh (3.7k → 63k triangles), and eyeballs are set into the sockets. That's `head.bin`.
- **Fit:** a uniform scale and offset are solved (Nelder–Mead) so the scalp matches the analytic reference cranium the styles were designed on (3 mm RMS for this head). Lengths, the hairline, the crown whorl and every style's fields keep their meaning on any head.
- **Collision field:** the exact signed distance to the closed mesh (closest triangle through a BVH, inside/outside from ray parity) is sampled on a 3 mm grid, `head_sdf.bin` (2.8 MB, 16-bit). Hair generation samples it trilinearly, which is cheaper than the old analytic field.
- **Scalp patch:** the first subdivision level, on the same limit surface and cropped to where hair can grow, is the base for the fur shells (`scalp.bin`).

### 3. Guide strands

Each style is a small declarative description (`src/hair/styles/*.ts`):

- a **length field** (the hair's length before any clipper work),
- optionally a **fade** (eight numbers: height, blend, drop, burst, bottom, top, connect, curve), a **texture** (curl, curl size, frizz, clumping, relaxed) and a **part**,
- a **direction field** (combing: from the crown whorl, from a part, back, forward),
- a **volume field** (lift),
- growth parameters: gravity, height spring, rise and hold, wander, tip flick, a **hang** height below which long hair leaves the head and falls freely (kept out of the face), and **cut planes** for blunt lines (bobs, bangs, nape lines),
- optionally **buns, knots or puffs**: cards wound around ellipsoids, or balls of coily hair,
- optionally a **mass**: for coily hair that stands rather than hangs, how far it stands off the scalp at each point (a sphere for an afro, a box for a high-top),
- optionally **sections**: the parting that ropes (braids, twists, locs) root in,
- card layers, scalp coverage and shell length, colour, roughness, softness.

`resolveStyle()` (`src/hair/settings.ts`) folds the user's settings into these fields: the fade becomes a clipper length at every point (`min` of the hair's own length and the gradient), curl swaps the atlas strips and winds the guides into helices or waves, relaxing uncoils and lengthens (a relaxed afro falls as cards again), a part bends the direction field, the start point moves the crown and tilts the parting, and razor lines become a distance field nothing grows in. The generator and the renderer only ever see the resolved style.

Roots are sampled with **nested blue noise**. Each pass shrinks the minimum distance, so every coarser LOD's roots are a well-spaced subset of the finer one's, and cards don't jump between LODs. Guides grow along the direction field, projected onto the head. A spring holds them at a target height above the scalp: they rise to the style's volume, then hold or settle. The head's distance field keeps every layer at or above its own height, so layers stack instead of intersecting.

### 4. Cards, braids, locs

- **Cards** follow their guide, lying in their layer: the width points along the head surface, with a twist added. Long curly layers *tile* their strip along the card instead of stretching it. They're bent across their width, as in the reference wireframes, so they keep volume at grazing angles. Rows are added where the guide curves. Each card maps one atlas strip, choosing a long or short strip by length.
- **Cornrows** are real 3-strand braid geometry (lateral `sin φ`, vertical `sin 2φ`), so strands genuinely pass over and under each other. Each strand is a ribbon split into lobes at its hidden low points. Feed strands sweep in from the parts, and tails hang free below the nape. Each row follows the scalp along a slicing plane: rows over the top use vertical planes, and side rows use tilted, near-horizontal planes that run from the temple back over the ear.
- **Locs, twists and braids** are tapered tubes shaded round. Locs have an opaque core and a matted, coil-textured skin; a twist or a box braid wraps the atlas's twist or plait pattern once round the rope, so its strands cross as the real thing's do. A few thick locs keep every LOD; many thin or long ropes get lighter tubes and thin out at the two coarsest LODs. Ropes root in **parted sections** (`src/hair/sections.ts`): a grid laid over the head on a cube (so boxes are the same size everywhere and lines carry on round the head), each rope rising from the middle of its own section with a small knot at its root, and the part lines between sections left as bare scalp. The start point tilts the cube; fullness shrinks the sections.
- **Ponytails** (`tails` on a style): the hair is sleeked to a tie as cards, and the tail is a bundle of cards with a line of its own that leaves the tie the way it is tied and falls under its own weight, clear of the head and the neck. Every card keeps its place across the bundle (half of them on its outside), spread over the scalp round the tie where it starts (so the tail grows out of the hair sleeked to it, with no gap), gathered tight at the tie and thinning to uneven tips, with a few cards wound round the tie. The tail takes the style's length, volume, fullness and curl, hangs free in the gravity response, and can be brushed like any other card.
- **Coily hair that stands** (afros, high-tops, tapers, puffs) is not cards. It is a **mass** (`src/hair/mass.ts`): the scalp patch pushed out along its normals to the hair's shape, lumpy as picked-out hair is, drawn opaque as the body of the hair — and on it a coat of shells that draws the last centimetre **coil by coil** (below). Above a fade the body may stand no further out than a wall rising from the head's own outline at the fade line (leaning out a little), so the hair grows up out of the scalp instead of hanging over the fade as a shelf. Hair that gathers into defined curls (the *clumping* setting) adds **coil clumps**: short cards carrying a clump-of-coils strip, laid over the surface each its own way.

Every vertex is packed into 32 bytes (`f32` position, `i8` volume normal and tangent, `f32` UV, `u8` root→tip, card random, occlusion and across-card position). Ambient occlusion is baked per vertex from a spherical map of the hair volume's outer radius.

### 5. Rendering (`src/render`)

- **Shading:** the Marschner hair BSDF in Karis's 2016 real-time form: R, TT and TRT lobes plus a multiple-scattering diffuse term. Tangents are bent by the flow map and tilted per strand ID, which breaks up the single highlight band of card hair. A per-card cylindrical normal adds roundness.
- **Colour** comes from melanin: eumelanin and pheomelanin concentrations go through Beer–Lambert absorption, with *effective* spectra fitted to real hair swatches. The fit folds in inter-fibre scattering, so dark hair isn't over-saturated. A grey fraction gives salt-and-pepper hair, on the scalp's painted hair too.
- **Softness** broadens and dims the highlights and lifts the multiple-scattering term: coily hair scatters light between its fibres and reads matte and soft where straight hair shows clean bands. It defaults from the curl.
- **Two-pass alpha:**
  1. An opaque pass, alpha-tested with a sharpened edge and alpha-to-coverage under MSAA, drawn **front to back**.
  2. A blended pass for soft ends and flyaways, depth-tested `LESS` against pass 1, drawn **back to front**.

  Both passes use one compiled program, so depths match exactly. Card order comes from **14 pre-sorted index ranges** inside one index buffer, one per view direction. Each frame only changes a draw range: there's no CPU sorting and no upload.
- **Mip alpha correction:** alpha is scaled by mip level, so cards don't thin out with distance.
- **Deep-opacity shadows:** a single key-light depth map. Transmittance falls off exponentially with the distance behind the first occluder. That gives soft volumetric self-shadowing in the hair, plus soft hair shadows on the skin.
- **Scalp map:** everything the skin and the shells need to know about hair at a point — the outline, the shell hair's length, the painted coverage and the share of follicles that carry a strand — is baked into a small cube map (`src/render/scalpMap.ts`), looked up per pixel by direction from the middle of the head. The outline is stored as a distance, not a mask, so hairlines, lineups, beard edges and razor lines are smooth and crisp at any zoom, whatever the mesh's tessellation. It is sampled in JavaScript from the same resolved style that grows the cards (about 50 ms for the full map, about 14 ms for the quarter-resolution preview drawn while a slider moves), so the painted fade, the shells and the cards always agree. The scalp's outline is kept per texel while the hairline stays the same, so a bake does not ask the scalp again about the face and the neck, where its hair is nowhere near.
- **Scalp and shells:** hair is painted on the skin at follicle scale under every style. Each follicle exists with probability equal to the local coverage, so fades break into real dots and buzzed hair shows skin between strands. This also hides card gaps and draws hairlines, eyebrows and stubble. Fades, buzz cuts, clipped sides, stubble and short beards add **fur shells**: a coarse scalp patch (`scalp.bin`, 4k triangles; the head's own triangles on the face) is redrawn up to 16 times at fixed heights, leaned along the combing direction. A jittered follicle grid decides where strands are, the scalp map says how long each is, and instance order (innermost first) gives correct blending without sorting. Because length is read per pixel, a fade is a true gradient: strands shorten continuously, thin out to dots, and hand over to cards above ~5 mm with the shells kept as an undercoat. The follicle grid lies in the plane the surface faces most, and near the switch between two planes one grid hands over to the other follicle for follicle, so no seam or denser band shows. 360 waves ripple their length out from the crown.
- **Beards, moustaches, eyebrows, eyelashes and sideburns with hair of their own** are drawn strand by strand, as buzzed hair is, by a version of the strand shader of their own (`src/render/strandMaterial.ts`): each hair is a camera-facing ribbon with its own length, so a beard is not limited to what the scalp map can hold, and it knows which part it is and takes that part's settings (curl, frizz, relaxing, lean, colour, clumping) from per-part uniforms. The brushes act on each strand when the strands are built (its length, its direction, its lift); a long beard's chin shape draws each tip towards a point, a fork or a flat bottom; lashes are rooted on the lid margins (landmarks in `src/head/face.ts`) rather than on skin the scalp map covers. The same strands are drawn into the shadow map, so a beard shades the neck and its own depths. *Fullness* sets how far the hairs lean out from the skin and how widely they spread; long hair bends down under its own weight; and a coiled hair leaves the skin straight, then winds round its own line, each coil its own size and handedness, short hair getting only as far as a hook. *Relaxed* takes turns out of the coil and widens it until the hair is straight, lets it out to more of its length, leans it flatter and lowers its roughness. Straight, short facial hair is drawn with 3 segments a strand, hair long enough to hang with 6 or 10, coiled hair with 18. The outlines come from `src/head/face.ts`: regions placed by landmarks, with the cheek line, the neckline and the moustache's two edges each a curve that points can move.
- **Showing one kind of hair alone** is a re-bake of the scalp map with the others left out, so the skin, the strands and the outline overlay all agree about what is there.
- **Coily strands** leave the skin straight and only start to coil past their **coil start** (4 mm unless set), so a low cut, a fade's stubble or a short beard is short straight bristles with at most a slight wave, however coily the hair. Past that, and all over the body of a mass of hair, the coat is drawn coil by coil: thick strands on a lattice that wind round their roots as they rise and taper to their tips, of uneven length, each with a shade of its own, never finer than a pixel and a half. (These strands are the ones from the hair shells of a sister project, *accra-above*; how the hair sits on the head and what shapes it is this project's own.)
- **Eyebrows** are painted by the skin shader hair by hair from the brow's own numbers (length, thickness, arch, tilt, tail), inside the outline the scalp map holds (so points and slits shape them), and real brow hairs are drawn over that as strands.
- **LOD** is picked by projected head size, with hysteresis. Coarser LODs drop roots (nested), widen the remaining cards to keep coverage, drop rows, flatten cards to two vertices across, and use fewer shells. **Strands** (short hair, beards, brows) are stored in 64 groups in the order the levels drop them, so a coarser level draws a shorter run of the same buffer and the strands it leaves out are never sent to the GPU: all of them at LOD0, half at LOD1, 22% at LOD2 (each drawn wider, so the hair keeps its weight), none at LOD3, where cards stand in for them (and for an afro's coat layers). With the LOD on automatic the share follows the head's size on screen smoothly rather than in steps. A strand has as few segments as follow it to within half a pixel (3 on the scalp, 5 where hair drawn in to a braid waves; on the face 3 for short straight hair, 6 for hair long enough to hang or that clumps, 10 for longer still, 18 for coils), and about half and a third of those at LOD1 and LOD2. Curl and clump maths are skipped in the vertex shader for hair that has neither, and a strand is drawn in one pass (three.js would otherwise send a double-sided blended mesh twice). What the scalp map says at each root (outline, length, share of follicles with a hair) is read when the strands are built and sent with each strand, and roots with no hair are left out, so the vertex shader reads no texture.
- **What it costs** (M3 Pro, 1888 × 2122 px, `__hair.bench()`: frames drawn back to back, timed once the GPU has finished): a buzz cut 5.0 / 3.1 / 1.9 / 1.2 ms a frame at LOD0–3; an afro with a taper 6.8 / 5.7 / 3.3 / 1.2 ms (its coat is most of that); a quiff of cards with a full beard 10.4 / 6.8 / 3.8 / 1.5 ms. Rebuilding the scalp map and the strands on the main thread, which every slider tick does: 29 ms for an afro, 30 ms for a buzz cut, 44 ms with a full beard (69, 68 and 90 ms for the full-resolution rebuild when the slider is let go).
- **Cards for everything** (`src/render/standIn.ts`): short hair on the scalp, the face's hair and the coat of a mass of hair also exist as hair cards, which stand in for the strands and the coat layers. A card of short hair stands where one of the strands stands and follows that strand's own line (worked out on the CPU as the strand shader works it out), so cards and strands agree about outlines, fades, lengths, the way the hair lies and what the brushes did. One strand in twenty becomes a card at LOD0 and each coarser level keeps a part of those, made wider (2.5%, 1.1%, 0.5%), so a card never moves between levels. Each card shows a few strands' width of an atlas strip (a hair every quarter millimetre) rather than a whole lock squeezed small; a scatter of bristles for hair under 5.5 mm; coil strips for coiled hair; and a beard, a moustache or brows with a colour of their own carry it per vertex. They are blended, not cut out, as the strands are, and under them the skin carries the tone the strands gave it, as a scalp texture does in a game. An afro gets coil cards scattered over its body's mesh: clumps of coils lying on the surface, arched, each turned its own way. A buzz cut with a full beard is 7.2k cards (14k triangles) at LOD0 and 0.7k at LOD3; an afro with a taper and a beard 4.0k cards (34k triangles) and 0.5k. They are made when first needed (the cards view, a level that draws them, the export) and again when the hair changes.
- **Drawn on demand:** a frame is drawn only when the camera, the hair, a control or the wind changes (and twice a second at rest, as a safeguard), so a still view costs the GPU nothing. *Resolution: Auto* draws at the screen's full resolution, lowers it while the view is moving if frames come slower than about 35 a second, and always draws a view at rest at full resolution.
- **Cards view** (`src/render/cardView.ts`): the cards are drawn with a flat material lit from the camera, and their quads' edges as line segments built from each LOD's index buffer (two triangles a quad, the diagonal left out, shared edges once). The head's triangles are outlined without each one's longest edge, which leaves the quads the mesh was cut from.
- **Wind** is a cheap vertex sway that grows with root→tip squared, with a phase per card. *Wind speed* (Look → Lighting) runs the wind's own clock faster or slower and sways the hair further the faster it blows.
- **Gravity response** (`src/hair/swing.ts`, `src/render/swing.ts`): hair is grown with gravity pulling down the head's own −y; when the head is tipped (Look → *Pose & gravity*: nod, tilt, presets from looking down to upside down), hair hangs towards the ground as far as its weight wins over its stiffness. When the head turns on the shoulders (*Turn*, *Over the shoulder*), hair that rests on the shoulders stays on them and loose hair swings round after the head.
  - *How far a strand gives way* is a bending rod: clamped at its root, a rod of length L turns by (L³ − (L − s)³) / 6ℓ³ at s along it, saturating at gravity's own turn. ℓ is its **hold length**: 4.5 cm for straight hair, up to 14.5 cm for coils, ×2.6 for hair styled against gravity (a quiff, a pompadour), 3 cm plus five radii for a rope, times the style's *Hold* setting. So 30 cm of relaxed hair, box braids and locs hang; a crew cut, a quiff and an afro keep their shape; curtains give a little.
  - *The head holds hair up.* Hair lying on top of the head stays put while gravity still presses it there; only the lengths that hang free swing, from where they leave the head. Tip the head far over and that support goes: on its side hair slides off the top, upside down all of it hangs from its roots. A braid woven to the scalp swings from where its tail leaves the head.
  - *On the GPU.* When the hair is grown, every card vertex is given the arm its strand's line swings on and the share of the turn it takes (twice: with and without the head's support), and where it sits from that line, and how far it stays with the shoulders: 25 bytes more per vertex, the same at every LOD. The vertex shader turns the arms, so the response costs the CPU nothing, and cards, ropes, the three strands of a braid, the cards view and the shadow map all move together. An afro's body, its coat and its coil cards lean about the scalp under them by one rule; a beard's strands (and the cards that stand in for them) sag towards wherever down is.
  - *Staying out of the head.* The head's distance field goes to the GPU as a 51 × 69 × 54 half-float 3D texture (the way out of the head and the distance from it). A swung strand's line is walked outwards from its pivot in 12 mm steps, and wherever it comes closer to the head than it was grown, it is put back out and carries on from there; clear of the head it skips ahead. Hair that would hang through the head lies over it instead, and every point of one strand goes the same way round, so braids stay whole.
  - *Looking over a shoulder* (`src/head/neck.ts`, `HairSystem.turn`). The head turns about an upright axis through the top of the neck and the shoulders stay where they are, which leaves gravity where it was: nothing above would answer. Three things do.
    - The skin of the neck twists between the head and the shoulders, between two planes that slope down to the front (the jaw is lower than the nape), below the lowest hair of the nape: every root of the head's hair goes with the head. Hair that grows from the neck (a beard's neckline) goes where its skin goes.
    - When the hair is grown, every strand is checked against the head's distance field for where it comes to **rest on the shoulders**: close to the body, on a surface that faces up (the shoulders, the slope of the upper back; it slides freely down an upright one). From there to its end the strand stays with the shoulders, and over the 10 cm or more before that it goes over smoothly from the head's turn to theirs, so it hangs across the gap instead of kinking. Each card vertex carries that share. Stiff hair does not rest: an afro, a bob and a ponytail that hangs clear of the back go with the head. On the way round, each point is kept out of what it meets, in ten short steps against the head's field as the shoulders turn: hair drawn across the jaw or an ear goes round it, and hair that goes with the head is lifted over a shoulder that turns in under it.
    - Loose hair is slow to follow: it **trails** a quick turn (it stays where it was in the room for a moment), swings round, goes a little past and settles in about a second, on a spring of its own. Hair that lies on the head or the shoulders does not trail.
  - *Motion.* Where the hair hangs follows gravity as a damped spring (`HairSystem.down`, `moving`, `settle()`): it swings past and settles in about a second, by the clock whatever the frame rate, and the viewer draws frames only while it moves. *Move the head* rocks the head and looks from side to side to show it; *Hair answers to gravity* turns the response off (hair then goes with the head and no longer trails; what rests on the shoulders still stays there).
  - *Cost* (M3 Pro, 1888 × 2122 px, LOD 0): nothing with the head upright and facing forward (the shaders skip it). Box braids: 5.7 ms upright, 8.2 ms looking down; turned 65° on the shoulders 6.4 ms, both 8.8 ms. Long straight hair: 11.9 ms upright, 15.1 ms looking down, 13.0 ms turned, 18.9 ms both. A big afro costs the same turned as not (18.6 ms).
  - The viewer draws everything in the head's own space, so a tipped head is the room turned the other way about it: the camera, the lights, "up" and gravity. A head turned on the shoulders is the same, with the shoulders turned back in the head's space. Picking a brush or an outline editor brings the head upright and facing forward: hair is groomed as it was grown.

![Gravity response: box braids, long straight hair, locs and a big afro, upright, looking down, tilted and upside down](docs/gravity.png)

![The head turned on the shoulders: braids and long hair stay draped on the shoulders and the back while the head turns in them; a ponytail that hangs clear goes with the head](docs/turn.png)

Draw calls per frame: head, the body of a mass of hair (when the style has one), strands on the scalp, strands on the face, shells, hair (opaque), hair (blend), plus one shadow pass when the light or hair moves.

### 6. Export

**Download glTF** writes every LOD as its own mesh, and the cards that stand in for short hair, the face's hair and an afro's coat as four more (`<style>_fine_LOD0..3`, with `_OWN_COLOR` where a beard or the brows have a colour of their own), plus an afro's body as a plain mesh (`<style>_body`): a style with no cards of its own (a buzz cut, an afro) still exports as card hair. Each has standard position, normal, tangent and UV attributes, plus the hair channels as custom attributes (`_ROOT_TIP`, `_CARD_RANDOM`, `_AO`, `_ACROSS`) and the gravity response in metres (`_SWING`, `_SWING_HELD`: the arm a vertex's strand swings on and the share of gravity's turn it takes, without and with the head's support; `_RIDE`: where the vertex sits from its strand's line; `_REST`: how far the vertex stays with the shoulders when the head turns on them). The strand mask is set as the alpha map, so the cards import into Unreal, Unity or Blender.

## Using it on your own character

The generator works in head space: metres, +Y up, +Z forward, origin near the centre of the cranium (crown at y ≈ 0.10).

1. Export your head as `.glb`, upright and facing +Z (the glTF convention), and run `npx tsx scripts/bake-head.ts your_head.glb`. The bake fits it to the reference cranium, smooths it, and writes `head.bin`, `scalp.bin` and `head_sdf.bin`. It prints the fit; a scalp RMS under ~5 mm means the head is a good match.
2. Check the hairline and ears with the buzz cut, and fix them in the **Head** tab (export a groom file to keep them; the defaults live in `src/head/scalp.ts`). Facial hair is placed by a handful of landmarks (mouth, base of the nose, chin, jaw angle, brow ridge) in `src/head/face.ts`, measured on the bundled head: set them for yours.
3. Use `HairGenerator` (or `setHeadField` + `setScalpConfig` + `generateHair(resolveStyle(style, settings), scalp, edits)` directly) and `HairSystem` with the baked assets.

## Project layout

```
assets-src/   male_head.glb (the source head, CC BY 4.0)
scripts/      bake-atlas.ts, bake-head.ts (head, scalp patch, distance field), stats.ts, shoot.mjs and sheet.mjs (screenshots), thumbs.mjs (library thumbnails)
scripts/lib/  glb reader, mesh tools (Loop subdivision, BVH distance, SDF grid), PNG writer
src/head/     reference cranium + baked distance field, binary head asset, scalp model (hairline, sideburns, ears, presets), facial hair, the neck (where the head turns on the shoulders)
src/hair/     atlas layout, guide growth, style settings (fade, texture, sections, part, razor lines), grooming ops, root sampling, cards, braids, locs, masses of coily hair, parted sections, gravity response (swing), colour, styles/ (women/, afro/), worker
src/render/   hair / skin / shell / mass materials, scalp map, shared GLSL (Marschner BSDF), deep shadow, gravity response (swing), HairSystem
src/viewer/   the demo app, the library, hairline/sideburn/ear editor, beard and moustache outline editor, panels and toolbox, groom tools and edit store, picking, GPU timer, glTF export
public/thumbs/ the library's thumbnails (hair, beard, moustache, sideburns, brows)
tests/        vitest unit tests, Playwright end-to-end test
```

## Limitations and next steps

- Textures are PNG. For shipping, compress them to KTX2/Basis: BC4/BC5-style channels would cut GPU memory about 4×.
- The head is a bust that turns as one piece, neck and all: the pose is for seeing the hair hang, not an animated character. A rigged character would feed `HairSystem.down` from its head bone; the shaders draw in the head's own space, so the lights, the camera and the shadow matrix go into that space too (as the viewer does), or the shaders are given a model matrix throughout.
- The collision field is 2.8 MB uncompressed. A narrow-band or sparse layout would shrink it several times.
- The atlas has no long curly strips: long curls tile short coil strips. Styles that declare a texture (and any style whose curl is changed) also curl their guides into helices, which gives ringlets; the styles from the women's sheet still rely on the strips alone.
- A beard is single strands, about two per square millimetre: fine to about 60 mm. A beard longer than that needs cards grown from the face, as the scalp's are. A beard's points move its cheek line and neckline up and down; they cannot make an edge overhang, as the hairline's can.
- The brushes on the face act on the strands' roots: a stroke changes the hairs rooted under it, not hairs that only pass through it. The smooth, clump, width and select tools work on the head's hair only.
- A sideburn with hair of its own is drawn as strands over whatever the haircut grows there; a library thumbnail shows the grey mannequin whatever skin tone is set; eyelashes need the lid landmarks of the head in use.
- The glTF export carries strand hair (short hair on the scalp, beard, moustache, brows, sideburns, lashes) as lines, one node per kind: guides for the target engine's own hair, not renderable ribbons.
- The cards that stand in for short hair, beards and an afro's coat are coarser than the strands and coat layers up close: a beard reads as overlapping locks, an afro's outline is lumpier and has no halo of fine hair, brows are a few dark dashes over the painted ones. They match in tone and outline, and are what LOD 3 and the export use; near the camera the strands are the better picture. Stubble under 1.2 mm gets no cards (the skin's painted hair is all there is to it), and the export does not carry that painted layer as a texture.
- Box braids and twists are tubes wrapped in a plait or twist pattern, not woven strands as the cornrows are: the weave is in the texture, so their silhouette is a smooth rope.
- A mass of coily hair has no guide strands, so the brushes (comb, lift, clump, length) do not act on afros, high-tops and puffs: shape those with the fade, the length and volume settings and the hairline. The glTF export carries their coil clumps but not the body or the shells, which are shaders.
- A lineup is a hairline (a property of the head), so the Curly Top Fade opens with a natural edge until a barbered hairline is picked.
- Long hair falls past an invisible body: there are no shoulders to drape over. Adding a shoulder/torso distance field to the collision would let it rest on them.
- Grooming is per style and per head: brush edits are stored in head space, so a very different head may need them redone.
- Gravity is a response, not a simulation: all of the hair follows one damped spring for where it hangs and another for the head's turn on the shoulders, so it swings and settles together. A quick turn about the neck leaves loose hair behind, but a quick nod or tilt does not fling it; hair does not collide with hair, and hair that the head pushes aside spreads out without thickening. Hair that stays on the shoulders while the head turns is stretched across the gap, not drawn up (a braid's end does not rise), and what rests on the shoulders is decided once, with the head facing forward. The bust is a short one: hair in front of where a chest would be hangs free. Guide-based Verlet simulation driving the same per-vertex arms would be the next step. Scalp strands (a buzz cut, a fade, root hair) and a puff or a bun do not respond at all; a beard's strands sag one way or another but do not swing as a whole.
- Self-shadowing uses a single-layer deep-opacity approximation. Multi-layer deep opacity maps or a dual-scattering LUT would give richer light inside thick hair.
- A strand-based LOD0 (`WebGPURenderer` with line or tube rasterization) could replace cards for close-ups.
