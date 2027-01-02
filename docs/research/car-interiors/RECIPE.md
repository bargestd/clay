# How a design is made

One design, start to end. `H4` (Daily) is the example: read its three files beside this. The rules that every inside keeps are in [RULES.md](RULES.md); they come first.

A design is five things, and nothing else is touched:

| File | What it is | Made by |
|---|---|---|
| `tools/npc/cabins/<ID>.py` | where each surface lies in its pictures (`CUTS`), sizes, what is painted out, what it is made of | you |
| `src/npc/cabins/<ID>.json` | its shapes: door card, dash, wheel, console, pedals, screens | you, some of it by `cabintrace.py measure` |
| `src/npc/cabins/<ID>.seats.bin` | its seats, through Kobina's remesher | `node tools/npc/seats.mjs <ID>` |
| `public/data/v1/npc/cabin-<ID>-{c,n}{,1}.ktx2` | its sheets | `cabinsheet.py <ID>` |

Its pictures: `page/img/designs/<ID>-{cabin,dash,seats,door,roof,boot,bonnet}.jpg`; its words and colours: `page/designs.js`.

## The steps

`P=pipeline/.venv/bin/python`. Every place in a picture is in **thousandths of its width**, both ways, from its top left corner.

1. **Look at the pictures** (`Read`), `cabin` first: it is how the whole should look.
2. **Lay rulers over them**: `$P tools/npc/cabintrace.py grid <out.jpg> <ID>-dash <ID>-seats:150,0,350,320`. A piece gets a finer ruler. Read corners off it, never guess them.
3. **Copy `H4.py` and `H4.json`** and put in your own numbers.
4. `$P tools/npc/cabinsheet.py <ID> --layout` finds each surface a place (it says when too much is asked for: make the boot, bench or door smaller, never the dash). Again after any change of `SIZES`.
5. `$P tools/npc/cabintrace.py measure <ID>` reads the seat's, the back's, the dash's and the wheel's outlines off your cuts into the JSON. Again after any change of `CUTS`.
6. `CABIN_TMP=<your folder> $P tools/npc/cabinsheet.py <ID> --png` paints the sheet: look at `<ID>-c.png` whole. Then `--quick` in place of `--png` for the game's files, and once at the end without either.
7. `node tools/npc/seats.mjs <ID>`; after a new JSON file `touch src/npc/cabin.ts` (the server does not see a new file by itself).
8. **Look at it in a car**: `node tools/npc/insidefits.mjs --out=<jpg> --cars=<a body it fits> --design=<ID> --size=960x640 --views="Driver’s eye,From the back seat"`. The other views: `Driver’s door open`, `The front seats`, `The back seat`, `Up at the roof`, `Boot open`, `Bonnet open`, `Outside`. Two to four views a run.
9. Fix, and look again. Then in a second body it fits, `--light` once (the form other cars have), and `$P tools/npc/cabinstretch.py` as its head says.

## CUTS

| Name | Picture | What |
|---|---|---|
| `seat` | seats, front view | the seat's back, its box exactly: from under the head rest's posts to the seam with the cushion |
| `pad`, `padfront` | the same | the cloth for the cushion's top (a clean lower part of the back does, the cushion itself is seen edge on), and the cushion's front |
| `back` | rear view | the back of the back, its box exactly |
| `head`, `headback` | front, rear | the head rest, a little inside its edge |
| `side` | side view | rows of (y, x of its front edge, x of its rear edge), down the back |
| `padside`, `valance` | side view | rows of (x, y at the top, y at the foot), from the back to the knees: the cushion's side; the plastic under it |
| `bench`, `benchpad` | the bench | its back; its cushion with its front |
| `dash` | dash | its box: as wide as it is, down to where its outer parts end |
| `wheel`, `tube` | dash | the wheel's middle; half the thickness of its rim |
| `hub` | dash | a box round the pad and the spokes, the wheel's middle half way across, a little under the rim on both sides |
| `badge` | dash | the pad's middle as the eye has it: the emblem goes there |
| `console` | dash | four corners: front left, front right, rear right, rear left **as the car stands** (the picture may lie on its side) |
| `door` | door | the inner panel alone, four corners, from the window's foot down; the front of the car to the right |
| `roof`, `visor`, `lamp` | roof | a clear piece of the ceiling (its colour is taken), a visor without its clip, the lamp |
| `floor`, `rear` | boot | a clear piece of carpet; the back of the rear seats |

`fix` (by surface) paints things out: `without` (across from its left to its right), `run` (as another place along it is), `copied` (its twin's picture laid over it), `evened` (the studio's light out of a dash), `like` (one tone).
`rules` (by surface) say what is not the surface's main stuff: a mask (`hue('#...')`, `area(w, h, polygon)`), its roughness, its grain. Screens are always drawn, never cut (`screens`, `MAP` and `SPEED` are the two halves).

## The JSON

All places on a surface run 0 to 1 across and down its cut; forms are metres. `us`, `vs`, `cols`, `rows`, `hub_v` are where the surface has lines: a form can only bend at one, so there is a line at each edge of each form,
and none where nothing bends (they are triangles).

- **card** `form`: `[u0, v0, u1, v1, how far out, how soft its edges are]`. First the whole panel, then the arm rest, then hollows (minus). An edge beyond the panel is -1 or 2.
- **dash** `face`: where on the cut the picture starts to be used (over it the drawn `top` is). `rows`: `[down the cut, ahead, over the lip]`, from the windscreen (`ahead` 1.0 to 0.3: a part of the way to the glass) to the knees
  (metres; plus is away from the driver). `over` is 0 at the lip and falls by about 0.0015 m a thousandth of the picture's width. `hard`: rows with a crease. `form`: plus is a hollow (a shelf, a tray), minus stands out (a hood, a panel).
  `column`: the steering column, -1 to 1 across the cut. `slabs`: screens or a phone that stand by themselves: `u` from and to, `at` [ahead, over the lip] of its middle, `tall`. `dials`: a box lit at night, or null.
- **wheel** `hub`: the plate with the spokes: `[down the hub's cut, half its width]`, from where the pad covers its top edge. `line`: the pad's outline `[half across, down]` from the middle of its top to the middle of its foot. `pad`: how far it stands out.
- **console** `top`: `[from the front to the rear, how high]`; `sink`: hollows. `null`: none (an electric car's open floor).
- **seat** `puff` how full it is, `head` [across, up, deep], `long` the cushion. The outlines are measured.
- **pedals** `[from the wheel's middle, half across, half up]`; an electric or automatic car has two.

## What went wrong before, so that it does not again

- Hoods, dials or a screen cut off by the dash's top: `face` is too low down. Start it above them and let `rows` lean back there; a hood is a minus form with a hollow in it.
- White between the spokes, pale corners: the wall of the picture. The hub's is filled by itself; elsewhere the cut is too large.
- Piping that curls at the top of a back: `cap` is over it. Make it smaller.
- The bench's head rests twice: the picture's are painted out (`run`), the kit makes its own.
- Pale streaks on a dash's upper part: `tone` (from, to) darkens down to there, `evened` takes the clouds out.
- A seat's side in another tone than its front: `like` in `fix`.

## The seats, one by one

`node tools/npc/seats.mjs <design>` takes the full form down through his remesher (back, cushion, head rest: own car 340/160/190, other cars 170/84/96, light 40/18/16). The designs that need other numbers:

| Design | Command |
|---|---|
| H2 | `node tools/npc/seats.mjs H2 --own=420,160,70 --other=210,84,60 --light=54,18,16`, then `pipeline/.venv/bin/python tools/npc/cabins/H2.py` |
| H5 | the same two steps, with H5 |
| S3 | `node tools/npc/seats.mjs S3 --light=40,18,28` |
| C2, M3 | `python tools/npc/cabins/C2.py` (or `M3.py`), which calls `seats.mjs` itself: not `seats.mjs` alone |
| the others | as they are |

After any of them: `node tools/npc/insidepack.mjs`.

**Set by hand, and written over when the design is traced again**: C1's and C2's number plate place (`at`) and wheel `drop` (`cabintrace.py` writes both). The bus's light seats come from `$P tools/npc/cabins/B1.py`, never from `seats.mjs B1` alone.

## A bus, a truck, a glass roof: what else a design and a vehicle may say

- In the design: `holes` (a wheel or a seat one can see through: cut from the picture's own dark places by `tools/npc/cabinholes.py <ID>`), `chairs` (how many rows behind are single seats and not a bench), `double` (the passengers share a
  seat for two). **`cabinholes.py` is run with one design's name.** Without a name, or on B1 and B2, it writes over what was made by hand.
- In `src/npc/cabins.json`: `rows` (the hips of every row), `inner` and `inner2` (a door's inner path drawn by hand), `badge` (where the emblem was moved to). Panes in a roof are found by themselves and get a frame, not a ceiling.
- The bus is not one of the converted vehicles. `designated.py` takes its body from `vehicles0.bin` (`OURS`), the ways in and the wheel arches are felt out (`fit.rs` `ways`, `wheels`), its windows are laid in order of depth, and its doors stay shut (`shut`).

## Which triangles belong to what

`tools/npc/paneltris.py` finds them, his own marks in the editor or on the page lie over them. To put a rule or a vehicle right:

1. `(cd pipeline && uv run python ../tools/npc/paneltris.py --fix [--cars=a,b] --fixes=<file>)`: only what its tables name is changed (`BONNET`, `BOOT`, `WHOLE`, `TOOTH`, `WIPERS`, `side_mirrors`), and his own marks that are wrong are
   written to `<file>` to be put into `public/edits/world.json` and **told to him, vehicle by vehicle**. Without `--fix` it finds everything afresh and is not the same twice: never on a vehicle that is there already.
2. `(cd pipeline && uv run python ../tools/npc/designated.py [--cars=a,b])`: the marks into the packed bodies (`vehicles0d.bin`).
3. `pipeline/.venv/bin/python tools/npc/insideplan.py`, then `node tools/npc/insidepack.mjs [names]`.

Or on the page: "Parts, doors and cuts", then **Open the tools**. Its Save goes to `/__carmarks` (`tools/vite.cars.ts`): this vehicle's marks alone, refused if they were changed elsewhere since, and the vehicle is cut again behind it.

A mark is a number in the packed corner: 1 to 7 are the panels, **8 is a side mirror** (a front door's code with bit 1 of the shade byte set). A rubber strip is told by `uv.y` = 65535, and `uv.x` is how far across it the corner lies.
