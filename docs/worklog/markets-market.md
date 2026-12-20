# The market family: produce, grain, smoked fish, foodstuff, shared pieces, sheds (session market, 19 Dec 2026)

A side session of [markets-session.md](markets-session.md). It owns `tools/trade/market/` and
`pipeline/cache/trade/market/`. Nothing committed, no game page opened, nothing measured: those are the main session's.

## How it is made

| File | What it does |
|---|---|
| `source.py` | his models read once into `pipeline/cache/trade/market/src` |
| `fishview.py` | the smoked fish pictured flat from above, below and the side (after `source.py`) |
| `kit.py`, `raster.py`, `pile.py` | charts and layers, shapes; a model pictured flat; heaps (fruit settled evenly over a mound, one sunk in every gap, a dark mound under them) |
| `hard.py` | layer 0: tables, stools, vessels, basket, crate, sacks |
| `produce.py` | layer 1: fruit, vegetables, roots |
| `beds.py`, `fish.py` | layer 2: grain, charcoal, spice, oil, sheet, husks; smoked fish |
| `sheds.py` | layer 3: shed bays, tarpaulins, the coconut cart |
| `bake.py` | the heaps' middle forms: the near heap pictured from above (yams: from the front as well) onto a mound of 55 triangles |
| `make.py` | all of it; **run whole before handing over** (a part alone leaves the heaps' plain middle forms) |
| `quick.py`, `stand.py` | pieces, and whole stands with the other families' pieces, seen without Blender in seconds (not shipped) |
| `look.py` | several `render.py` pictures in one Blender |
| `recipes.json` | twelve recipes |

```bash
uv run --no-project --with numpy --with pillow --with scipy python tools/trade/market/make.py
```

```bash
uv run --no-project --with numpy --with pillow --with scipy python tools/trade/market/stand.py out.jpg fruit,grain "high front"
```

Offline only: no TypeScript and no run-time code.

## Stands (`recipes.json`)

Near: the mean over the variations, `any` and `chance` counted; at most: every chance taken and the dearest of each `any`.
Budget 4,000 near, 500 middle, 24 far.

| Recipe | Near | Middle | Far |
|---|---|---|---|
| `fruit` | 2992 (at most 3243) | 344 | 18 |
| `vegetables` | 3791 (at most 4371) | 382 | 18 |
| `grain` | 3431 (at most 3431) | 490 | 18 |
| `smoked-fish` | 3931 (at most 4249) | 503 | 18 |
| `yam` | 3965 (at most 4173) | 407 | 18 |
| `coconut` | 3329 (at most 3329) | 308 | 18 |
| `pineapple` | 3182 (at most 3379) | 395 | 18 |
| `charcoal` | 3632 (at most 4054) | 455 | 20 |
| `foodstuff` | 4154 (at most 4239) | 536 | 18 |
| `market-shed` | 602 (at most 632) | 40 | 10 |
| `market-shed-bay` | 464 (at most 494) | 22 | 10 |
| `tarpaulin` | 176 (at most 176) | 42 | 10 |

Over the budget, left so: see "Still open". A run of sheds: `market-shed-bay` every 3.0 m, the last one `market-shed`
(it carries the posts of both its ends). `sit` sellers sit at the stool's own place.

## Pieces

| Piece | Near | Middle | Size, m |
|---|---|---|---|
| `table` | 156 | 26 | 1.22 x 0.75 x 0.59 |
| `table-small` | 144 | 26 | 0.64 x 0.65 x 0.59 |
| `stool` | 239 | 34 | 0.33 x 0.45 x 0.32 |
| `chair` | 332 | 30 | 0.60 x 0.82 x 0.63 |
| `tray` | 162 | 24 | 0.58 x 0.04 x 0.57 |
| `basin` | 378 | 40 | 0.61 x 0.22 x 0.60 |
| `basin-plastic` | 306 | 56 | 0.50 x 0.17 x 0.49 |
| `bucket` | 330 | 30 | 0.32 x 0.30 x 0.32 |
| `olonka` | 84 | 30 | 0.15 x 0.17 x 0.15 |
| `tyre-foot` | 314 | 40 | 0.58 x 0.23 x 0.58 |
| `basket` | 432 | 37 | 0.55 x 0.24 x 0.45 |
| `crate` | 172 | 34 | 0.50 x 0.29 x 0.35 |
| `sack` | 224 | 36 | 0.58 x 0.90 x 0.37 |
| `sack-open` | 260 | 41 | 0.54 x 0.52 x 0.47 |
| `sack-jute` | 224 | 36 | 0.60 x 0.90 x 0.36 |
| `tomatoes` | 684 | 55 | 0.32 x 0.16 x 0.34 |
| `onions` | 628 | 55 | 0.34 x 0.16 x 0.35 |
| `garden-eggs` | 656 | 55 | 0.34 x 0.16 x 0.33 |
| `oranges` | 649 | 55 | 0.36 x 0.21 x 0.34 |
| `mangoes` | 536 | 55 | 0.38 x 0.20 x 0.36 |
| `tomatoes-b` | 670 | 55 | 0.34 x 0.16 x 0.34 |
| `onions-b` | 684 | 55 | 0.34 x 0.20 x 0.35 |
| `garden-eggs-b` | 691 | 55 | 0.34 x 0.19 x 0.33 |
| `oranges-b` | 579 | 55 | 0.35 x 0.19 x 0.36 |
| `mangoes-b` | 472 | 55 | 0.39 x 0.18 x 0.36 |
| `peppers-red` | 790 | 55 | 0.27 x 0.11 x 0.28 |
| `peppers-green` | 772 | 55 | 0.27 x 0.13 x 0.27 |
| `oranges-peeled` | 621 | 55 | 0.29 x 0.23 x 0.29 |
| `cabbages` | 650 | 55 | 0.59 x 0.31 x 0.53 |
| `pawpaws` | 576 | 55 | 0.48 x 0.24 x 0.46 |
| `coconuts` | 649 | 55 | 1.01 x 0.40 x 0.82 |
| `watermelons` | 630 | 55 | 0.89 x 0.44 x 0.84 |
| `watermelon-cut` | 165 | 24 | 0.51 x 0.22 x 0.48 |
| `okro` | 880 | 55 | 0.29 x 0.11 x 0.29 |
| `bananas` | 816 | 72 | 0.59 x 0.14 x 0.24 |
| `plantain` | 996 | 90 | 0.62 x 0.23 x 0.31 |
| `plantain-ripe` | 884 | 90 | 0.60 x 0.24 x 0.31 |
| `pineapples` | 1122 | 110 | 0.89 x 0.36 x 0.41 |
| `pineapples-b` | 918 | 90 | 0.70 x 0.34 x 0.43 |
| `pineapple-wall` | 1460 | 172 | 0.85 x 0.71 x 0.55 |
| `yams` | 988 | 72 | 0.78 x 0.49 x 0.64 |
| `yams-low` | 520 | 72 | 0.52 x 0.29 x 0.65 |
| `cassava` | 881 | 55 | 0.62 x 0.22 x 0.65 |
| `rice` | 112 | 12 | 0.59 x 0.17 x 0.59 |
| `rice-bed` | 112 | 12 | 0.42 x 0.07 x 0.42 |
| `gari` | 112 | 12 | 0.59 x 0.20 x 0.59 |
| `gari-bed` | 112 | 12 | 0.42 x 0.07 x 0.42 |
| `beans` | 112 | 12 | 0.57 x 0.17 x 0.57 |
| `beans-bed` | 112 | 12 | 0.42 x 0.07 x 0.42 |
| `maize` | 112 | 12 | 0.55 x 0.17 x 0.55 |
| `maize-bed` | 112 | 12 | 0.42 x 0.07 x 0.42 |
| `groundnuts` | 112 | 12 | 0.59 x 0.17 x 0.59 |
| `groundnuts-bed` | 112 | 12 | 0.42 x 0.07 x 0.42 |
| `agushi` | 112 | 12 | 0.58 x 0.17 x 0.58 |
| `agushi-bed` | 112 | 12 | 0.42 x 0.07 x 0.42 |
| `dried-pepper` | 112 | 12 | 0.59 x 0.15 x 0.59 |
| `dried-pepper-bed` | 112 | 12 | 0.42 x 0.07 x 0.42 |
| `flour` | 112 | 12 | 0.55 x 0.19 x 0.55 |
| `flour-bed` | 112 | 12 | 0.42 x 0.07 x 0.42 |
| `gari-yellow` | 112 | 12 | 0.57 x 0.18 x 0.57 |
| `konkonte` | 112 | 12 | 0.59 x 0.18 x 0.59 |
| `charcoal` | 360 | 55 | 0.34 x 0.18 x 0.36 |
| `charcoal-b` | 272 | 55 | 0.35 x 0.16 x 0.36 |
| `charcoal-bed` | 336 | 55 | 0.47 x 0.17 x 0.48 |
| `spice-ring` | 1264 | 55 | 0.50 x 0.11 x 0.51 |
| `oil-bottles` | 680 | 120 | 0.37 x 0.30 x 0.19 |
| `oil-bottles-b` | 510 | 90 | 0.28 x 0.30 x 0.19 |
| `gallon` | 154 | 42 | 0.27 x 0.42 x 0.21 |
| `sheet` | 48 | 4 | 1.64 x 0.02 x 1.14 |
| `husks` | 877 | 55 | 0.77 x 0.42 x 0.84 |
| `fish-bouquet` | 824 | 161 | 0.65 x 0.50 x 0.63 |
| `fish-bouquet-b` | 984 | 197 | 0.63 x 0.51 x 0.68 |
| `fish-tray` | 620 | 55 | 0.40 x 0.05 x 0.40 |
| `fish-heap` | 500 | 55 | 0.43 x 0.20 x 0.47 |
| `shed-bay` | 434 | 22 | 3.18 x 2.62 x 3.22 |
| `shed-bay-b` | 494 | 22 | 3.16 x 2.60 x 3.19 |
| `shed-end` | 138 | 18 | 0.22 x 2.44 x 2.85 |
| `tarpaulin` | 176 | 42 | 3.28 x 2.45 x 2.72 |
| `tarpaulin-b` | 176 | 42 | 3.25 x 2.48 x 2.73 |
| `coconut-cart` | 520 | 74 | 2.00 x 0.94 x 1.63 |
| `coconut-load` | 1216 | 70 | 1.88 x 0.34 x 1.03 |

Over 900: `pineapple-wall`, `spice-ring` and `coconut-load` are the hero of their stand (limit 1,500); `pineapples` (1,122),
`plantain`, `yams`, `fish-bouquet-b` and `pineapples-b` are 2 to 25 % over.

**Where things are set** (heights to put goods at): table 0.755, small table 0.655, stool 0.45, tray's floor 0.004, basin's rim
0.224, plastic basin's rim 0.166, open sack's goods 0.47, crate 0.294. Grain cones' edge (radius 0.285) goes at 0.214 in a
basin; `*-bed` (radius 0.208) at 0.47 in `sack-open` or 0.12 above a plastic basin's foot. `fish-bouquet` stands at its
basin's foot. A basin turned over (`"tilt": [180, 0]` at 0.224) is the stand under a tray.

## Layers

Four of 1024: 0 wood, steel, plastic, weave, sacking, tyre; 1 skins of fruit and roots; 2 grain, fish, sachets, oil, coal,
sheet; 3 roofing, tarpaulin, poles, wheel, cart. The middle forms' charts fill the room left over in all four.

## Sources and licences

| Source | Used for | Licence |
|---|---|---|
| `market_stock.glb`, "Market Stock" by Francesco Coldesina (topfrank2013), https://sketchfab.com/3d-models/market-stock-d3959e2a0b6448c6b339cc0545af3d9b | the skins of most fruit, the crate's and tables' timber | CC BY 4.0: needs its line in `ATTRIBUTION.md` |
| `free__fruits_and_vegetables_pack_cs2.glb`, "FREE, Fruits and Vegetables Pack (CS2)" by 6lucius, https://sketchfab.com/3d-models/free-fruits-and-vegetables-pack-cs2-6706dd502e214389adc3245a3b019258 | skin grain under onions, green peppers, melons, pineapple, roots | marked CC BY 4.0, **but its name says it comes from Counter-Strike 2, so the uploader may not have had the right to give it. To be cleared or replaced before release** |
| `smoked-fish.zip` (Am151_052) | every smoked fish | no licence in the zip: Kobina is being asked |
| `Roasted Corn 001.zip`, its `Metal_Texture_001.png` | scratches on the aluminium | no licence in the zip: Kobina is being asked |
| ambientCG: Wood089, PaintedWood007A, Metal032, Metal041B, Rubber004, Fabric030, CorrugatedSteel005 | timber, basket, steel, rust, tyre, sacking, roofing | CC0 |
| Poly Haven: dirty_concrete, palm_tree_bark, bark_willow_02, bark_platanus, chinese_cedar_bark, jolcham_oak_bark_01 | the tyre foot's concrete, husks, yam, cassava, charcoal, poles | CC0 |

Not used: the bell peppers, the Low Poly pack (flat colours), the railway kiosk (CC BY-SA). No brand, name or label anywhere.

**Skins:** the photographs give the grain and light; the Ghanaian colours and marks (green-skinned oranges, ribbed tomatoes,
cream garden eggs, peeled oranges' knife lines, yam's bark and cut end) are set over them in `produce.py`. Grain is laid grain
by grain at its real size, not photographed.

## For the main session

1. `ATTRIBUTION.md`: the CC BY line for Market Stock (and the CS2 pack if it stays), and the two zips once Kobina has answered.
2. Kind 4 beds: the renderer's parallax works on them as it is. A bed's picture keeps 20 px off its chart's edges for it: a
   deeper push than the 12 mm of now would need more.
3. A heap's middle form is seen close on Low and Medium. It is a picture on a mound, so it holds to about arm's length.
4. `market-shed`, `market-shed-bay` and `tarpaulin` have no goods and no seller: stands go under them. The shed's lamp spot is
   under its middle purlin.
5. The shed's roof is at 2.1 to 2.6 m; an umbrella (2.48 m) does not go under it.
6. **The red dust turns dark goods brown.** `trade.ts` mixes earth into everything below 0.32 m (12% new, 47% old). Charcoal on
   its sheet goes brown while the coal at the top of a sack, above the line, stays black; the colour cannot be made darker to
   make up for it. The dust would do better laid by the colour's own lightness, or left off goods.
7. **Only the middle mesh casts, and it has no jitter, no `stock` and no `chance`.** So a piece with `chance` 0.5 or more cast a
   shadow where it was not, and a piece moved by its jitter blotted itself. Mine are set round it: what is in the middle mesh is
   always there, jitter at most 15 mm and 6 degrees (round things turn freely). Goods sold out by `stock` still cast. Any
   family's recipe with `chance` from 0.5 to 1 has this.
8. `charcoal-bag` (the stands family's) had that blot too; with its jitter held here it is nearly gone, what is left is its soot.

## Looked at

Every picture below was opened and looked at; what it showed wrong was put right and the piece rendered again.

- **In Blender (`look.py`), front, high, back, below and side:** every near piece, except the ten low grain beds, yellow gari
  and konkonte (from high only, the same shape as the cones).
- **Middle forms in Blender, front and high only:** tomatoes, onions, oranges, okro, charcoal, husks, fish heap, both yams and
  the pineapple wall, coconut load, fish bouquet, oil bottles. The other middle forms only in `quick.py` and `stand.py`.
- **Whole stands in the stands' own renderer** (`shots.mjs`): all twelve shot in ten views, then the changed ones again. Looked
  at: front, back, close, middle, far, under, night, and above or the left; not the right side, and the shed bay from the front
  only. What it showed and what was done: smoked fish and onions near black (made lighter); a dark line down the flour where its picture ran
  into the next one (held off the edge); basins brown with the ground they mirrored (less metal); shadows of things not there;
  dark blots on sacks and the tarpaulin (their middle forms now lie inside the near ones); grey boxes on the shed's roof (now the
  concrete scan). `open` hours given to the nine stands that sell.
- **Changed after their last full round, so seen again from fewer sides:** bananas, pineapple wall, cut watermelon, husks, fish
  heap, cart, open sack (three or four sides each); cabbages, oranges, mangoes (high; their inner mound made darker); the shed
  pieces' and tarpaulins' sawn pole ends, and the last trim of the dark core inside the fish basins (in `quick.py` and
  `stand.py` only).

Against Kobina's smoked fish seller: whole headless fish, cut ends down, tails up and leaning out round a wide basin, few and
fat, silver and bronze, a basket beside. The picture is small: the thin ends up are read as tails. **Different:** his are nearer tuna, up to twice as thick and torn open in places, where ours all come of one
scanned mackerel made fatter; his stall has much more piled behind it (baskets, basins, sacks of beans on shelves), ours has
one or two baskets. The other stands were held against the research pictures and their notes, not a picture of Kobina's.

## Still open

- **Over the budget of 500 middle triangles:** `foodstuff` 536, `smoked-fish` 503. Near, `foodstuff` averages 4,154 and the fullest
  variations of `vegetables`, `smoked-fish`, `yam` and `charcoal` reach 4,054 to 4,371 (the table has each).
- **Middle heaps are soft close up**: the sides of a heap are stretched from the picture above it, most in charcoal and the fish
  heap. On Low and Medium this is what is seen at arm's length.
- The fruit's outline is eight-sided near; it shows within about a metre.
- The bananas are thin from behind (the seller's side).
- The tarpaulin's middle form hangs lower than the near one, and two of its corners still catch a small shadow.
- A stand's middle form always shows the first of each `any`: green peppers become garden eggs as one walks up.
- **Not checked:** anything in the game itself: its light and street, stands under a shed's roof, a market at night (the look
  page's night has no lamps), frame cost.
