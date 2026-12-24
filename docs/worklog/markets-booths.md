# MoCa booths, food kiosks, provisions kiosks, container shops (session booths, 19 Dec 2026)

A side session of [markets-session.md](markets-session.md). It owns `tools/trade/booths/` and
`pipeline/cache/trade/booths/`. Nothing committed, no game page opened, nothing measured: those are the main session's.

## How it is made

| File in `tools/trade/booths/` | What it does |
|---|---|
| `brand.py`, `brand/` | the MoCa mark (a cowrie: the old money) and lettering, as outlines, svg and png |
| `lettering.py` | raised letters from the fonts, as outlines |
| `food.py` | the food pictures: our own dishes modelled and rendered in Blender |
| `atlas.py`, `tex.py` | where each picture lies; the four layers |
| `kit.py`, `booths.py` | the parts; every piece, near and mid, `pieces.json` |
| `recipes.py` | writes `recipes.json`, 32 stands |
| `budget.py` | what each recipe draws, counted as `pack.py` counts it, without writing the pack |
| `quick.py` | pictures of pieces and whole recipes with no Blender (no cast shadows) |
| `look.py` | the same in Blender, every side in one run; `@id` a recipe, `--mid --far --night` |

```bash
uv run --no-project --with numpy --with pillow --with opencv-python-headless --with mapbox-earcut python tools/trade/booths/tex.py
```

```bash
uv run --no-project --with numpy --with pillow --with opencv-python-headless --with mapbox-earcut python tools/trade/booths/booths.py
```

```bash
python3 tools/trade/booths/recipes.py
```

```bash
uv run --no-project --with numpy python tools/trade/common.py check booths
```

`booths.py` reads the umbrella's canopy to lay the MoCa print on it: run it again if the umbrella's mesh changes.
All of it is offline. No run-time code, no TypeScript.

## Pieces (triangles near / mid)

| Piece | Near | Mid |
|---|---|---|
| `moca-booth-small` | 1225 | 477 |
| `moca-booth-small-shut` | 1531 | 595 |
| `moca-booth-large` | 1360 | 416 |
| `moca-booth-large-shut` | 1434 | 514 |
| `moca-counter` | 513 | 215 |
| `moca-board` | 76 | 28 |
| `moca-print` | 428 | 228 |
| `food-kiosk-metal` | 500 | 132 |
| `food-kiosk-metal-shut` | 442 | 134 |
| `name-abena` | 567 | 165 |
| `name-nhyira` | 370 | 108 |
| `name-adepa` | 439 | 147 |
| `name-gracious` | 547 | 155 |
| `name-faithful` | 413 | 116 |
| `name-mercy` | 482 | 136 |
| `food-kiosk-timber` | 324 | 96 |
| `food-kiosk-timber-shut` | 308 | 98 |
| `food-trays` | 136 | 40 |
| `food-joint` | 246 | 162 |
| `noodle-counter` | 44 | 18 |
| `noodle-cartons` | 94 | 72 |
| `noodle-packs` | 164 | 18 |
| `egg-trays` | 568 | 40 |
| `sauce-bottles` | 384 | 44 |
| `food-tubs` | 288 | 45 |
| `waakye-pot` | 314 | 55 |
| `stew-pot` | 246 | 55 |
| `spaghetti-bowl` | 182 | 55 |
| `pot-lidded` | 339 | 88 |
| `waakye-leaves` | 18 | 4 |
| `kenkey-basin` | 848 | 135 |
| `fried-fish-tray` | 112 | 39 |
| `cloth-table` | 50 | 40 |
| `waakye-sign` | 32 | 28 |
| `bench-plank` | 36 | 28 |
| `provisions-kiosk` | 302 | 124 |
| `provisions-kiosk-shut` | 266 | 80 |
| `provisions-kiosk-painted` | 302 | 124 |
| `provisions-kiosk-painted-shut` | 266 | 80 |
| `sign-gods-time` | 32 | 12 |
| `sign-nyame-nae` | 32 | 12 |
| `sign-blessed-hour` | 32 | 12 |
| `sign-grace-sons` | 32 | 12 |
| `counter-goods` | 36 | 20 |
| `container-small` | 230 | 64 |
| `container-20ft` | 490 | 82 |
| `container-flap` | 28 | 4 |
| `container-flap-shut` | 30 | 10 |
| `container-doors` | 44 | 24 |
| `container-doors-shut` | 86 | 24 |
| `awning-zinc` | 46 | 28 |
| `gas-cylinder` | 374 | 75 |
| `wok-stove` | 535 | 92 |
| `fridge` | 211 | 24 |
| `water-bags` | 192 | 52 |

## Stands (triangles near / mid / far, the other families' pieces counted)

| Stand | Near | Mid | Far |
|---|---|---|---|
| `moca-counter` | 1802 | 580 | 18 |
| `moca-booth` | 1301 | 505 | 20 |
| `moca-booth-shut` | 1531 | 595 | 10 |
| `moca-booth-large` | 2007 | 508 | 20 |
| `moca-booth-large-shut` | 1434 | 514 | 10 |
| `kitchen-abena` | 2724 | 570 | 20 |
| `kitchen-abena-shut` | 1009 | 299 | 20 |
| `kitchen-nhyira` | 2527 | 513 | 20 |
| `kitchen-nhyira-shut` | 812 | 242 | 20 |
| `kitchen-adepa` | 2596 | 552 | 20 |
| `kitchen-adepa-shut` | 881 | 281 | 20 |
| `timber-gracious` | 3322 | 560 | 20 |
| `timber-gracious-shut` | 855 | 253 | 20 |
| `timber-faithful` | 3188 | 521 | 20 |
| `timber-faithful-shut` | 721 | 214 | 20 |
| `timber-mercy` | 3257 | 541 | 20 |
| `timber-mercy-shut` | 790 | 234 | 20 |
| `food-joint` | 2780 | 529 | 20 |
| `noodle-stand` | 3269 | 517 | 18 |
| `noodle-stand-shut` | 80 | 46 | 10 |
| `waakye` | 2479 | 565 | 18 |
| `kenkey` | 2989 | 554 | 18 |
| `provisions-gods-time` | 1094 | 272 | 20 |
| `provisions-gods-time-shut` | 298 | 92 | 20 |
| `provisions-nyame-nae` | 1094 | 272 | 20 |
| `provisions-nyame-nae-shut` | 298 | 92 | 20 |
| `container-blessed-hour` | 1562 | 288 | 10 |
| `container-blessed-hour-shut` | 348 | 100 | 10 |
| `container-grace-sons` | 1734 | 340 | 20 |
| `container-grace-sons-shut` | 394 | 128 | 20 |
| `container-20` | 1911 | 340 | 10 |
| `container-20-shut` | 638 | 128 | 10 |

Gates in the main worklog: a booth or kiosk 5,000 / 600 / 24, a stand 4,000 / 500 / 24; `pack.py` refuses over 650 at mid.
Every booth and kiosk is inside its gate. Over a stand's 500 at mid, under the refusal: moca-counter 580, waakye 565, kenkey 554,
food-joint 529, noodle-stand 517. A good part of what is left in them is the sisters' pieces. The hawkers' `bofrot-heap` went
from 94 to 153 triangles at mid while this was made; the timber kitchens give it stock 0.72, so their middle form leaves it out,
as the metal kitchens' does their water bags (inside, at the back). Run `budget.py` again before packing: the sisters' counts
still move.

## Layers

Four, 1024 albedo, 512 normal, 512 orm. 0: painted and corrugated steel, cladding, zinc. 1: boards, slats, ply, planks,
sandcrete block, leaves, rusty sheet. 2: print (MoCa's boards, notices, menus, banners, shop signs), the solar panel, used
aluminium. 3: food, cartons, packs, the fridge's front, water bags.
Ribs and corrugation are in the normal map. Rust comes up from the foot and the screws, dust to 0.3 m, bare wood at the
bottom of painted boards.

## Sources and licences

| Source | Licence | What was taken |
|---|---|---|
| ambientCG PaintedMetal006, Metal041B, PaintedWood007A, Planks023A, Concrete034 | CC0 | photo textures |
| Archivo Black, Anton, Bangers and the others in `pipeline/cache/fonts` | OFL | lettering |
| `MTN Kiosk 1m X 1m.zip`, `momo-Kiosk Option 2.zip` (his) | none in the files | shape and measures only: no mesh, no picture, no MTN mark, yellow or wording |
| `images.jpeg`, `images (1).jpeg` (his) | reference | looked at only |
| the food on the signs | our own | modelled and rendered by `food.py` |

Not used: `old_soviet_railway_station_kiosk.glb` (CC BY-SA, not opened for parts), `food-joint-beer_pub_kiosk_pivnaya.glb`,
`food_pack.glb`. So this family adds nothing to `ATTRIBUTION.md`.

Every name is invented: MoCa, agent 407 158, ZONGOLO and MAWUNA noodles, CHALE PURE WATER, the kitchens, the shops, phones
091 555 0xxx. They were not searched for against real businesses.

## Against his references

- **Orange kiosk**: louvres at the customer's left, two sliding panes with half-moon holes, ledges, ribbed cladding, round
  dishes low on the front and one on the sign, tall sign with raised letters, phone strip. Different on purpose: the name.
- **Timber kiosk**: slats, dark posts, counter on brackets, boxed header with big raised letters and a plank cap, three
  overlapping dishes, ply inside with sockets. His has no zinc seen from the front; ours shows it from above.
- **The two zips**: the small booth's two hatches and solar panel, the waist on one side; the large one's chamfered corners,
  two hatches, vents, lit sign, ticker, solar panel.

## Seen and checked

In Blender (`look.py`, sun and sky, not the game's light):

- every piece near, from front, side, back, high and below, the big ones at full size, the small goods cropped close;
- twelve stands whole (one of each kind) at eye height, from the corner and from above, with the sisters' pieces and the shops'
  goods on the shelves; five at night; the twelve far boxes beside their near forms.

In `quick.py` (flat light): the middle forms of the pieces and stands, the shut forms and the other names.

Found there and fixed: the wordmark's a was two shapes fighting for one depth (a black half disc); corner posts standing into the
container rooms; the ticker dark at night (the lit kind takes no texture, its words are shapes now); the timber counter's end
through the side wall; plain flat caps on the timber header; daylight through the top of the shut provisions kiosk; the food
joint's far box in a colour of its own.

### In the stands' own renderer (`playground/trade.html`, `tools/trade/shots.mjs`)

All 32 recipes, ten views each: near from the front, back, both sides, above, below and close, then middle, far and night. The
far forms were shot again from a real 240 m (see "For the main session", 8). Found and fixed:

| Found | Now |
|---|---|
| Shadows with nothing throwing them: a bench, a basin or water bags left out by the seed (`chance`, `stock`), still in the middle mesh that casts | what stands on the ground has no `chance`, no `stock` and at most 3 cm of `jitter`; it varies less for it |
| Shut MoCa booths: signs lit, the ticker saying OPEN, the open awnings in the far form, the window's cream frame round the shutter | unlit, no words, a far form of their own, no frame |
| The shut noodle stand kept the umbrella in its far form and the stove in its solids | its own |
| Daylight under the provisions kiosk's roof at the back; the name board's foot through the zinc | the back wall goes up to the zinc; the board stands on it |
| A bright line between the cold store's shut doors | dark behind the gap |
| The provisions kiosks' and containers' far boxes floated by the height of their blocks | down to the ground |
| The middle form's letters fell apart (the R of MERCY'S) and MoCa's were cut from few corners | more corners: 10 to 45 triangles a name, about 9 a MoCa word |
| The middle form's water bags were one bag's print stretched to 0.6 m | a bag a quad, 20 to 52 triangles |

Still wrong or not checked:

- **Not seen in the city**, nothing measured. The look page has the game's own shader but a plain sun, a bare ground and no real
  lamps: the rooms are black there at night, and how bright the lit panels sit in the game's own night is unseen.
- Two containers, or two kiosks, of one kind carry the same rust in the same places: the patches are in the texture. Colour, names
  and goods vary by seed, rust does not. Side by side it will show.
- The painted provisions kiosk peels in the same patches on its front, its sides and its back.
- The food joint's far form is two boxes, counter and roof, with no posts: from too near, the roof floats.
- The middle form's side flap shows its words mirrored from behind.
- The metal and timber kiosks' shut forms are open underneath (they stand on the ground, so only a camera below it sees that).
- The invented names were not searched against real businesses or trade marks.

## For the main session

1. **"Mobile money" becomes MoCa** in the game: `src/render/kit/models.ts:14` (key `momo`) and `:598` (`'Mobile money'`, in
   container yellow); `pipeline/accra_pipeline/props_textures.py:212` (`MOBILE MONEY`, yellow and black, which reads as MTN)
   and `:234` (`SIGN_NAMES`). The signs' atlas must be baked again after it. Comments only: `src/hero/areas/n1Route9.ts:132`,
   `n1Route5.ts:157`, `busiaHwy7.ts:94`, `docs/worklog/editor-session.md:570`, `docs/research/railways/03-stations.md:362`.
   Records of real places, left alone: `docs/hero/*/inventory.*`, `pipeline/accra_pipeline/trade_extract.py:14`.
2. Copy `tools/trade/booths/brand/moca*` to `public/brand` if the mark is to sit with the city's.
3. A kiosk's name is its own recipe, not an `any`: the middle mesh always takes the first of an `any`, so a name would change
   as one walks up.
4. Used from the sisters by name: `umbrella`, `umbrella-foot`, `chair`, `stool`, `table`, `basin`, `coal-pot`, `ice-chest`,
   `glass-box`, `bofrot-heap`, `shelf-provisions`, `shelf-provisions-b`, `sachet-strips`. The shops' goods were seen on
   the shelves here and fit.
5. Lit panels are kind 5 (signs, lamps). That kind takes no texture in `src/render/trade.ts`, so the large booth's ticker is cut as
   letter shapes, not printed. `lamp` is in each recipe.
6. The shut forms are `hidden` recipes named `<id>-shut`. `moca-counter`, `waakye`, `kenkey` and `food-joint` have
   none: nothing stands there out of hours (the food joint's roof goes too; say if it should stay).
7. **A near stand's shadow is its middle mesh's**, so a piece with `chance` from 0.5 up, or `stock` up to 0.7, throws a shadow even
   when the seed or the stock leaves it out (`lay` in `wasm/accra-trade/src/lib.rs`, `pack.py:239`); one under 0.5 has none when
   it is there. Mine are cleared of it on the ground; small goods on the counters still do it when the stock is low. The other families'
   recipes were not looked at for it.
8. **The look page's far view is the middle form for the bigger stands**: `src/playground/trade.ts` puts the camera 250 m off, and a
   stand's reach is stretched up to 1.6 times (160 m becomes 256). 300 m, or a longer reach, would do. Twelve of mine were hit.
