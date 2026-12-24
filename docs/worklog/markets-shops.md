# Shops filled with goods (session markets-shops, 19 Dec 2026)

A side session of [markets-session.md](markets-session.md). It owns `tools/trade/shops/`, `pipeline/cache/trade/shops/`,
`src/render/shopStock.ts`, `playground/shops.html`, `src/playground/shops.ts` and `src/playground/shopPieces.ts`. Nothing
committed, no game page opened, nothing measured in the game: those are the main session's.

## What is made

1. **Ten goods pictures** (an array of 512 x 1024 layers, each 1.2 x 2.4 m): provisions (two), phones, cosmetics, clothes
   (two), shoes, fabric, the strips that stand on a counter, the strips that hang in the opening. Each is a shot, square
   on, of real models (`goods.py`): colour, height, normal, roughness. Goods keep inside cells (0.3 m, clothes 0.6) and
   rows, so the shader deals the cells to each shop by its own number and no wall reads as the next one.
2. **The room** (`src/render/shopStock.ts`): a ray into the opening meets the hanging strips, the shelves' ends, the
   counter and what stands on it, the side and back shelves, floor, ceiling and lamp. Lit by the sky through the door,
   the sun's patch and, at night, its own lamp (62% cool tubes, the rest warm bulbs).
3. **Seventeen street-front pieces** (TRP1, near and mid, three layers together).
4. **Ten recipes** (`tools/trade/shops/recipes.json`): `shoe-ground`, `clothes-rails`, `secondhand-heap`,
   `secondhand-table`, and `front-<kind>` for each of the six kinds of shop.

Every brand on a label is invented (`labels.py`); the sneakers' own maps carried a real mark, so they are flat colours.

## What it costs on paper

**The room, per shopfront pixel** (2 samplers, both `sampler2DArray`):

| Pixel's width on the wall (about, at 1080p, 60 degrees) | Reads |
|---|---|
| under 6 to 8.5 mm (to 6-8 m) | 4 to 7: a hanging strip, a counter good, up to 3 looks for depth, colour, normal (shoes: no looks) |
| to 26 mm (about 25 m) | 1 to 3 |
| to 120 mm (about 110 m) | 1, flat: no strips, no counter goods, no depth |
| beyond | 0: the kind's mean colour in the room's light |

`SHOP_ROOM 1` leaves out the strips, the counter's goods, the depth and the normal: 1 read at most, and `uShopN` is unused.
No array is indexed by a loop; the kinds are picked by comparisons. No derivatives are taken, so it may stand in a branch.

**Memory**: 13,981,760 bytes on the GPU (UASTC to ASTC/BC7, mipmapped). **Download**: 6.2 MB (colour 4.03, normal and roughness 2.19), only where the field is on.

**Pieces** (triangles; layers 0 provisions and cosmetics and phones, 1 and 2 see `pictures.py layers`):

| Piece | Near | Mid | Metres |
|---|---|---|---|
| `shelf-provisions` | 150 | 10 | 1.25 x 2.44 x 0.31 |
| `shelf-provisions-b` | 146 | 10 | 1.25 x 2.44 x 0.31 |
| `shelf-phones` | 180 | 12 | 1.25 x 2.44 x 0.31 |
| `shelf-cosmetics` | 146 | 12 | 1.25 x 2.44 x 0.31 |
| `shelf-fabric` | 128 | 14 | 1.25 x 2.44 x 0.31 |
| `shelf-shoes` | 184 | 14 | 1.25 x 2.44 x 0.31 |
| `shoe-board` | 104 | 10 | 1.25 x 1.43 x 0.42 |
| `sachet-strips` | 200 | 16 | 1.26 x 0.71 x 0.06 |
| `clothes-rail` | 860 | 102 | 1.50 x 1.51 x 0.52 |
| `clothes-line` | 408 | 42 | 2.43 x 1.18 x 0.14 |
| `sandal-strings` | 504 | 66 | 1.53 x 0.95 x 0.09 |
| `shoe-rows` | 984 | 82 | 1.51 x 0.12 x 1.17 |
| `mannequin` | 338 | 139 | 0.50 x 1.73 x 0.34 |
| `mannequin-man` | 422 | 191 | 0.45 x 1.73 x 0.30 |
| `mannequin-torso` | 264 | 106 | 0.47 x 0.92 x 0.27 |
| `clothes-heap` | 176 | 40 | 1.48 x 0.38 x 0.98 |
| `bale` | 72 | 10 | 0.94 x 0.47 x 0.64 |

`shoe-rows` (984) is over the 900 a piece: 24 pairs of shoes, each a closed shape. The recipes' sums, every piece out (the other
families' umbrella, stool, table, fridge and the like included; a stand's budget is 4,000 near, 500 mid):

| Recipe | Near | Mid |
|---|---|---|
| `shoe-ground` | 2597 | 263 |
| `clothes-rails` | 2933 | 613 |
| `secondhand-heap` | 1642 | 257 |
| `secondhand-table` | 1013 | 181 |
| `front-provisions` | 1671 | 219 |
| `front-phones` | 1084 | 246 |
| `front-cosmetics` | 649 | 152 |
| `front-clothes` | 2292 | 580 |
| `front-shoes` | 1935 | 202 |
| `front-fabric` | 802 | 269 |

`clothes-rails` (613) and `front-clothes` (580) are over the 500 mid: the mannequins' mids are 106 to 191 each.

**CPU**: none a frame. The room is all in the fragment shader.

TypeScript left: `shopStock.ts` (the GLSL text, three uniform objects, one KTX2 load: browser and GPU calls) and the
playground's two scripts (not shipped). There is no loop in it to move to Rust. The offline tools are Python, as the
family's are.

## For the main session

### Publishing the pictures

Copy `pipeline/cache/trade/shops/room/shops_c.ktx2` and `shops_n.ktx2` to `public/textures/` (any base path works:
`loadShopStock(renderer, uniforms, base)`), and `memory.add` the bytes it returns. Load them only where the quality field
is on.

### `src/core/quality.ts`

A field, for example `shopRoom`: 0 Low, 0 Medium (their walls do not run the facade shader), 1 or 2 High, 2 Ultra. 1 and 2
are the chunk's `SHOP_ROOM`. Which High carries is a measurement I have not made.

### `src/render/materials.ts`

1. Uniforms: one `shopStockUniforms()` object for the city, assigned in `Object.assign(sh.uniforms, {...})` (about 1025).
   Each frame, or when the sun moves: `uShopSky` the sky's irradiance on a wall (linear), `uShopSun` the sun's irradiance
   (black when down), `uShopSunDir` towards the sun in world axes. The M5 shader has none of the three today.
2. `m.defines.SHOP_ROOM = shopRoom` (about 1018) and the value in `customProgramCacheKey` (about 1024), or the two forms
   share a program.
3. Under `#ifdef M5` in the fragment declarations (about 1085), before `${FACADE_GLSL}`:
   `#if SHOP_ROOM > 0` `${SHOP_ROOM_GLSL}` `#endif`. Its names are `shopRoom`, `shLight`, `shCell`, `shHash`, `uShop*`.
   **Samplers**: two more; count what the High and Ultra building programs already hold against 16.
4. A global beside `fGlass`: `float fShop = 0.0; vec4 fShopB = vec4(0.0); vec2 fShopP = vec2(0.0);`
5. In the `isShop` branch (491-513), after `closed`: `fShop = win * (1.0 - closed); fShopP = vec2(xb, yf);
   fShopB = vec4(bw, floor(hs * 991.0) + bi * 7.0, lit01, 0.0);` with `lit01 = step(0.33, bhash(bi + floor(hs * 97.0), 9.0))`
   (the share of shops lit that stands there now). Where `SHOP_ROOM > 0`, drop the `inside` colour and the `emis +=` line:
   the room brings its own night light. The shutter, the sign band and `closed` stay as they are, and so does `uShopR`:
   the gate models stand in front of the room and their holes show it.
6. After `#include <emissivemap_fragment>`, beside the glass block (about 1337), where `sT`, `sN` are known:

   ```glsl
   #if SHOP_ROOM > 0
   if (fShop > 0.003) {
     vec3 nW = normalize((vec4(sN, 0.0) * viewMatrix).xyz), tW = normalize(cross(vec3(0.0, 1.0, 0.0), nW));
     vec3 eye = vHazeW - cameraPosition; float dist = length(eye); vec3 dir = eye / dist;
     vec3 dF = vec3(dot(dir, tW), dir.y, dot(dir, nW));
     vec3 sF = vec3(dot(uShopSunDir, tW), uShopSunDir.y, dot(uShopSunDir, nW));
     float px = dist * 2.0 / (projectionMatrix[1][1] * uResY);          // square on: not the wall's own slant
     vec4 rec = opTex(15);                                              // what it sells (bytes 0..255): openings.ts below
     float kind = rec.x > 0.5 ? rec.x - 1.0 : shopKindByHash(fShopB.y);   // yours: the shares below
     vec3 c = shopRoom(fShopP, dF, vec4(0.275, fShopB.x - 0.275, 0.04, 2.45), vec3(fShopB.x, 3.1, max(rec.w * 0.1, 1.6)),
                       vec4(kind, rec.y / 255.0, fShopB.y + rec.z, fShopB.z), sF, step(0.0, sF.z) /* x the pixel's sun shadow */,
                       uNight, dist, px);
     diffuseColor.rgb *= 1.0 - fShop; roughnessFactor = mix(roughnessFactor, 1.0, fShop);
     totalEmissiveRadiance += c * fShop;
   }
   #endif
   ```

   `tW` must run the way `xb` grows: if a shop's text reads backwards, negate `tW`. `projectionMatrix` is not declared in
   three's fragment shaders: declare it, or use the pixel size the block has (`sPx`) if it is square on.
7. The night pools in front of shops take the shop's own lamp colour only if you copy `hl` from the chunk
   (`shHash(vec2(seed, 5.0)) < 0.62` is cool); otherwise they stay as they are.

### `src/gen/openings.ts`

Texels 6 and 7 are **not free**: they are documented and written as the garage's (`writeRecord`, `garage.kind` is always 0
so far), kept for the porches and garages to come. Two ways:

- `OPEN_W = 16`, and the shop in texel 15. 128 records a row make 2048 texels, still inside every limit.
  The snippet above reads it there; this is the one I would take.
- Or 6 and 7 for both, told apart by a bit, since a building with a shopfront seldom has a garage door on the same wall.

The texel: `[kind + 1 (0: the building has no say, take it by hash), stock 0..255, the shop's number 0..255, depth in 0.1 m]`.
`SHOP_KINDS` gives the kinds' order. By hash, a street reads right at about: provisions 0.4, clothes 0.18, phones 0.14,
cosmetics 0.12, shoes 0.1, fabric 0.06, dealt per bay. Depth 2.4 to 4.5 m; stock 0.6 to 1.

### The authored buildings (`src/gen/hero/build.ts` `shopsBay`, `heroMaterial.ts`)

The empty recess costs five quads a bay (the back wall, and the sides, sill and head of the 1.2 m). Replace them with **one**
quad over the opening at the reveal, `fq(c.op, f, a, e, h0, top, -rv, g)`, flagged as a shop, whose pixels call the room:

- `op = vec4(0.0, e - a, 0.04, top - h0)`, `room = vec3(e - a, max(3.1, top - h0 + 0.3), depth)`, `p` = metres from `a` and
  from `h0`. It needs the quad's width, its point and a seed, which the interior behind glass already carries
  (`vRoom`, `setGlass`): the simplest route is `setGlass(c.gl, { refl: 0, lit: 'always' }, e - a, top - h0, seed, 1)` with a
  new class that takes `shopRoom` in place of `interior`.
- With gate models (`c.shops`) and without: the same quad; a half-closed shutter (`sy`) sets `op.w = sy - h0`.
- A glazed front: the same call for `interior`, its result through the glass as now.
- The shelves down the sides are 0.30 m deep, so an opening as wide as its room shows their ends; the chunk draws them.

### The pieces and recipes

`front-*` recipes carry one key `pack.py` ignores: `front: {shop, bay: [narrowest, widest], clear}`. Their x 0 is the middle
of the bay, z 0 the wall's face, the street at -z, the ground flat (`level`). `clear` is the footway they leave (m): do not
put one out where the pavement is narrower than its reach plus that. `open` is 7 to 20 h; they are taken in with the shop.
`shoe-ground`, `clothes-rails`, `secondhand-heap`, `secondhand-table` stand on their own as the other families' do, and use
the umbrella, stool and table pieces of those families.

At night the pieces outside a shop are lit by nothing of mine: in the playground they stand black against the bright room.
In the game they need the shop's spill from the night pass.

### `ATTRIBUTION.md`

- "Food pack" by Pasha (sketchfab.com/Pasha-), CC BY 4.0: the shapes of tins, jars, bottles and packets in the shops'
  pictures; their labels are our own.
- "Croc" by Faceroblox (sketchfab croc-2ff0466113604708b), CC BY; "Sneakers" by Nelesh_surve, CC BY; "Suede sneaker" by grafi,
  CC BY; "Police derby shoes" by nguyenthiutminh0402, CC BY: the shoes' shapes (the sneakers in flat colours of our own). Their
  titles here are the files' names: take the exact titles from the lines these models already have in `ATTRIBUTION.md`.
- From Kobina's drive, used as bought: slides, flip-flops, high heels, Mary Janes, leather shoes, cebo, spiky sandals.
- Fabrics: Adam's CC0 set, and wax prints of our own (`wax.py`). Garments, bags, phones, mannequins, shelves: our own.

## Rebuilding

```bash
python3 tools/trade/slot.py /Applications/Blender.app/Contents/MacOS/Blender -b -P tools/trade/shops/goods.py -- all
```

```bash
python3 tools/trade/slot.py /Applications/Blender.app/Contents/MacOS/Blender -b -P tools/trade/shops/atlas.py
```

```bash
uv run --no-project --with numpy --with pillow python tools/trade/shops/pictures.py room
```

```bash
uv run --no-project --with numpy --with pillow python tools/trade/shops/pictures.py layers
```

```bash
uv run --no-project --with numpy --with pillow python tools/trade/shops/pieces.py
```

`room` prints the mean colours that `shopStock.ts` holds as `MEAN`. Looking at it:
`node tools/trade/shops/look.mjs <folder> --ring` (the rooms), `--fronts` with it (the street fronts out), `--pieces [name or
recipe ...] [--mid]` (each from seven sides); by hand `playground/shops.html` on any dev server, with sliders for kind,
stock, time, distance, slant, depth, shop and form.

## What was looked at

On the playground page, in full-size pictures and sheets: each of the six rooms from 2.4 m, 5 m, slanting at 48 degrees and at
night; all together from 24 m, 60 m, along the street at 62 degrees, by low sun, from 9 m up, 40% stocked, and in the recess; the
seventeen pieces from seven sides, near and mid; the four ground stands
and the six fronts put together. `common.py check shops`: no faults. Type check: nothing in these files.

Found and fixed: shoe walls torn to shreds when seen along them (shoes now lie at one depth); clothes the same from close up;
empty places paler than the wall behind the goods; the cut ends of the shelves smeared in the recess; mirrored writing on the
left wall; the shoes on the sheet and the slippers inside out; mannequins through their clothes; the bale's straps sunk into
its top; black necks and legs in the clothes' mids; two dummies in the same dress side by side; the counter's goods
running on past it through the side shelves, and cut through at its other end.

Beside the research's photographs (the provisions container and the shoe shop; the other pages' pictures would not load, so
phones, fabric, clothes and night are held only against the research's words):

- Provisions: shelves to the ceiling on three walls, tins and drinks in rows, sachet strips: there. Different: the real counter
  is buried in open cartons of sweets, ours has a row of goods on a clear top; real shelves are dark wood, ours pale with a wood
  edge; goods in the photograph stand less evenly.
- Shoes: sandals hung in the opening and a leaning board: there. Different: the real board shows sandals' soles flat to the
  street, eight or so to a ledge, in a green painted frame; ours has four pairs standing on each of five white ledges.

## Still wrong, or not checked

- Nothing of this has been seen in the game, on a real facade, behind the gate models, or through the game's tone mapping and
  bloom. The lamp's strength (2.3 to 3.8) and the day's light inside are judged on the playground only.
- No frame time was measured. The reads are counted from the source.
- The snippets above for `materials.ts` and the hero builder are written from reading those files; they have not been compiled.
- The rooms are empty of people: the seller behind the counter has to come from Adam.
- Clothes on a side wall still show a little raggedness at their edges from under 2 m.
- `clothes-rails` (613) and `front-clothes` (580) are over the 500 triangles a stand has at mid, and `shoe-rows` (984) is over the
  900 a piece has near: the mannequins' mids are what to cut first.
- Only two garments hang in a clothes shop's opening (a shirt with a print and a patterned one), told apart by hue.
- The clothes' mids have a filled neck and a faint streak between trouser legs; visible only if the mid is drawn closer than
  its 28 m.
- A room ends at its bay: a shop of two bays shows two rooms with a wall between.
- The sneakers, suede sneakers and leather shoes have flat colours, so close up they are plainer than the clogs and sandals.
