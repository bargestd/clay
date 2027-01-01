# Vehicles, Street people, Graphs, City blocks

Four editors, each a tab beside the city. This chapter says what each one puts in each place of the frame. The frame
itself (top bar, how the toolbox and the dock behave, settings) and Adam have chapters of their own.

Written from the code on 26 Dec 2026. Labels are quoted as they are on screen. Keys are written for a Mac: read ⌘ as Ctrl
elsewhere. What was found wrong on the way is at the end, under "Found while writing (not fixed)".

| Editor | Tab's title | List's title | Dock tabs | Toolbox | Undo and Save |
|---|---|---|---|---|---|
| Vehicles | the vehicle's name | Vehicles · N | **Details** (in Edit: **Edit**), **Look** | in Edit only | the city's |
| Street people | Street people | Faces, Hairstyles or Outfits | **Properties** | none | the city's |
| Graphs | Graphs | Graphs (or Its graphs) | **Details**, **Nodes** | yes | its own |
| City blocks | City blocks | Blocks | **Properties** | yes | the city's |

True of all four:

- Opening one brings its tab to the front. Closing it goes back to the tab it was opened from, or the city.
- A tab behind another keeps what it holds and takes no keys.
- A middle click on the tab closes it, as its **x** does.
- Undo, redo and Save in Vehicles, Street people and City blocks are the city's: one shared history, one Save. An undo there
  may take back something done in the city.
- Vehicles, Street people and City blocks hold the game still while they are in front. Graphs does not.

---

# 1. Vehicles

The traffic's models: eight built here, and the converted cars. View looks at one as the game draws it. Edit changes one.

## 1.1 Opening it

![Vehicles](img/now-vehicles.jpg)

| From | What it opens |
|---|---|
| Top bar **+**, under Open: **Vehicles** | the first vehicle (the sedan built here) |
| Assets, section **Vehicles** (shut at first), click a card | that vehicle |
| Scene entities, Street life, **Cars**: Properties, click a card | that vehicle |
| The same Properties: **Open the vehicles' viewer** | the first converted car (slot 8) |

The Cars row's Properties also has **Save and pack the cars** (**Packing…** while it runs) and says how many cars were changed.

Assets also has a section **Cars**. That is another thing: the downloaded car models as assets to set down in the city, not this
editor. See 1.18.

## 1.2 The tab, unsaved changes, closing

The tab carries the vehicle's name. It never shows the unsaved dot (see the end).

Close with **Esc** (it lets go of what is in hand first, step by step), the tab's **x**, or a middle click on the tab.

If a change is not saved, or is saved but not packed, it asks. While a pack is running it closes at once.

| Question | Text |
|---|---|
| **Save the changes?** | "Some changes are not saved yet." |
| **Pack the changes?** | "The changes are saved, but the game does not have them until the vehicles are packed." |

When there is something to pack it adds: "Save and pack makes them the game's: about 12 s, in the background (reload the game after)."

| Button | Does |
|---|---|
| **Save and pack** | saves, packs in the background, closes. Shown when there is something to pack and the packer can run |
| **Save only** / **Save** | saves and closes. **Save only** when there is also something to pack |
| **Close without saving** / **Close without packing** | closes. The changes are not undone: they stay in the city's unsaved edits |
| **Cancel** | stays. Esc and a click outside the box do the same |

## 1.3 Top bar

**Save & pack** (**Packing…** while it runs), beside the city's undo, redo and Save.

It saves every edit of the world, then runs the packer. The game then has the parts, triangles, looks, wheels and plates.
It takes about 12 seconds; reload the game after. It can be pressed with nothing new, to pack again. It is off, with the reason in
its tip, where there is no dev server ("Needs the dev server, which runs the packer").

While it runs and after, a small box over the view shows its last six lines:

| Text | Means |
|---|---|
| "Packing the cars…" | running |
| "Packed at (time): Reload to see them in the traffic" | done |
| "Not packed: (why)" | failed; the game keeps the cars it had |

Its **x** ("Hide") puts the box away once the pack has ended.

## 1.4 The list

Title: **Vehicles · N**. The **+** in its head is **Add a vehicle** (1.15).

Cards by role: Sedans, Hatchbacks, SUVs, Pickups, Trotros, Lorries, Buses, Okadas, each with its count. A click opens the vehicle.

| On a card | Means |
|---|---|
| "•" before the name | edited here (some kinds of edit are missed: see the end) |
| "built" | one of the eight made by the game's own code |
| "far only" | a built model that is drawn only far off |
| "not in game" | left out of the game |
| Its tip | size, triangles near, share of the traffic, "Edited in this viewer" |

**Removed · n**, folded at the bottom, lists cars taken out, each with **Restore** (**Restoring…**). Restoring packs the cars.

Messages: "Reading the vehicles…"; "The vehicles could not be read: (why)".

## 1.5 View and Edit

Two chips at the top left of the picture: **View** and **Edit**. **Edit** is off for the eight built here: "The eight built
here are made by tools/npc/cars.py: their parts are set there".

## 1.6 View: the options bar

All of this is the picture's only. Nothing here changes the game or is saved.

| Control | Choices, range, as it comes | Does |
|---|---|---|
| **Near**, **Middle**, **Far** | one of three | the level of detail shown. Greyed when the vehicle has no such level |
| (paint colour, no label) | any colour; `#c9ccd1` | the paint |
| (finish, no label) | **Metallic**, **Solid**, **Older**; Metallic | how the paint takes the light |
| **Taxi** | off | yellow wings and plates. Greyed for one that is never a taxi |
| **Brakes** | off | the brake lamps lit |
| **Driver** | off | a man at the wheel. Near level only |
| **Night** | off | the lamps lit, the studio dark |
| **High finish** | on | as High and Ultra draw it; off, as Medium does |
| **Glass** | on | see-through windows. Near level and **High finish** only |
| **Steer** | -0.6 to 0.6; 0 | turns the front wheels. The turn signals blink past 0.16. Greyed with no wheels found, or on Far |

Where each level is drawn in the game (also in the tips):

| Level | Where |
|---|---|
| Near | High: within 42 m. Ultra: within 65 m. Parked cars within 30 m. Medium and Low have none |
| Middle | High: 42 to 170 m. Ultra: 65 to 260 m. Medium: within 110 m. Low has none |
| Far | past the middle level on every preset; all there is on Low |

## 1.7 View: the **Details** tab

**This vehicle**

| Row | Shows |
|---|---|
| **Role** | sedan, hatchback and so on |
| **Size** | length × width × height, m |
| **In traffic** | its share of its role, "Not in the traffic", "Not in the game" or "Far level only" |
| **Wheels** | "Turn and steer" or "Stand still" |
| (credit) | licence, author, **Source ↗**; or "Built here (tools/npc/cars.py)" |

**In the game** (converted cars)

| Control | Does |
|---|---|
| **In the game** | off: the traffic stops choosing it at once, and the next pack leaves its model out of the download |
| (note) "Packed as out of the game: Pack to bring its model back." | shown after it is switched back on |
| **Remove this vehicle…** | takes it out of the vehicles (1.16) |

**Parts** (converted cars, Near level). Opens and shuts what the car has. The picture's only; another car starts shut and whole.
It shows the car as packed: changes not packed yet show in Edit. A car with no cut panels says so and offers only **Show only**.

| Control | Range | Does |
|---|---|---|
| **Open all**, **Shut all** | | every door, window and lid. The bumpers stay on |
| **Front left door (%)**, **Front right door (%)**, **Rear left door (%)**, **Rear right door (%)** or **Sliding door (%)** | 0 to 100 | that door |
| **(the door)'s window (%)** | 0 to 100 | 100 is wound down |
| **Bonnet (%)** | 0 to 100 | |
| **Boot (%)**, **Back door (%)**, or **Rear left door (%)** and **Rear right door (%)** for twin back doors | 0 to 100 | |
| **Front bumper, left half (%)**, **Front bumper, right half (%)**, and **Rear bumper…** the same | 0 to 100 | that half hangs at its outer end |
| **Front bumper off**, **Rear bumper off** | on, off | takes it off |
| **Show only**: **Everything**, **Doors**, **Bonnet**, **Boot**, **Bumpers**, **Body**, **Glass**, **Wheels**, **Lamps**, **Cabin** | any number | only those parts are drawn. A click adds a kind or takes it out |

**Levels of detail**: a table of triangles and download size for Near, Middle and Far, the one shown marked. Vertices are in each row's tip.
For a converted car it says which built model is its far level.

In View the **Look** tab only says "The surfaces' colours, materials and textures are changed in Edit." with **Edit it**.

## 1.8 Edit: the right end of the options bar

Buttons with a picture (only **Pack preview** has its name on it), then **View** and **Edit**.

| Button | Key | Does |
|---|---|---|
| The car as the game draws it | | the finished look |
| The parts in false colours | | each part in its colour, the wheels tinted |
| Panels | | doors, bonnet, boot and bumpers in their colours, the body grey. Again: the parts |
| **Pack preview** | | packs this car alone from the edits as they are, saved or not, and shows the result in place of the editor's copy. Nothing in the game changes. Again: the editor's copy. A dot means the edits have changed since; a click packs it again |
| The mesh | | the triangles' edges |
| See through | X | the edges and vertices behind the faces you see are shown too |

## 1.9 Edit: the toolbox

| Tool | Key | Does |
|---|---|---|
| Select | V | click or drag a box. V again goes to the next of Triangle, Piece, Part, Wheel |
| Move, Turn, Stretch | M, R, S | the gizmo on the selection |
| **Select Vertices and Edges** | A | click near one, or drag a box |
| **Line** | L | click point after point on vertices and edges |
| Shapes: **Rectangle**, **Circle**, **Polygon** | ⇧R, C, N | drawn on a face. The button shows the one used last |
| **Push/Pull** | P | moves a face along its normal |
| **Paint Part** | B | a brush: gives triangles a part or a panel |
| **Erase Part** | E | a brush: puts them back to what the packer found |
| **Panel Outline** | K | where a panel is cut, seen from the side |
| **Hands** | G | where the hands go: the steering wheel, the door handles |

The camera bar has Orbit Camera (O), Pan Camera (H) and **Frame the vehicle** (F). In View it has orbit and frame only.

## 1.10 Edit: options for the tool in hand

| Tool | Options |
|---|---|
| Select | four picture buttons: Triangle (1), Piece (2), Part (3), Wheel (4). Starts on Piece |
| Select Vertices and Edges | **Both**, **Vertices**, **Edges**. A box takes vertices; on **Edges**, the edges wholly in it |
| Rectangle | the hint "⌘: a square" and the measurement box (**Sides**) |
| Circle | **Sides** 3 to 96, starts at 24; measurement box (**Radius**) |
| Polygon | **Sides** 3 to 32, starts at 6; "⌘: upright"; measurement box (**Radius**) |
| Push/Pull | "⌘: leave a face where it was"; measurement box (**Distance**) |
| Paint Part | a list of what to paint: **Parts**, **Panels**, **Body (no panel)** (starts on Glass); **Size** 3 to 80 px, starts at 14. Choosing a part shows the parts view, a panel the panels view |
| Erase Part | **Size**, the same one |
| Panel Outline | **Panel**: which outline is drawn. "(none)" after one that has none |
| Move, Turn, Stretch, Line, Hands | none |

What a click takes:

| Pick | Takes |
|---|---|
| Triangle | the one under the pointer |
| Piece | what is joined to it, or the whole of a piece grouped by hand. **What a piece reaches** narrows it |
| Part | every triangle of the same part |
| Wheel | a wheel and all that turns with it. The tool changes to Move |

The parts, their colours in the parts view and what they do:

| Part | Colour | What it is |
|---|---|---|
| **Paint** | blue | the body's colour, each vehicle's own |
| **Glass** | cyan | windows. The cabin is found behind them |
| **Chrome** | light grey | bright metal: rims, badges, trim |
| **Rubber** | near black | tyres and seals |
| **Plastic** | grey | dark trim: bumpers, grilles, sills |
| **Own colour** | tan | as the model colours it, not the paint |
| **Head lamp** | pale yellow | lit at night |
| **Tail lamp** | red | lit when braking and at night |
| **Turn signal** | amber | blinks on the side the vehicle turns to |
| **Fog lamp** | pale blue | lit at night on about a third of the vehicles |
| **Mirror glass** | magenta | the door mirrors' glass |
| **Cabin trim** | brown | inside the cabin, lit only through the glass |
| **Number plate** | green | a plate on these triangles (better: 1.12, **Number plates**) |
| **Taxi wing** | yellow | paint, yellow on a taxi |
| **Police paint** | dark blue | always the vehicle's own colour |
| **Light bar lens** | pink | a police light bar's lens |
| **Stencilled number** | cream | numbers painted through a stencil |

The panels: **Front doors**, **Rear doors**, **Bonnet**, **Boot**, **Front bumper**, **Rear bumper**, and **Body** for no panel.

## 1.11 The **Edit** tab: what is selected

**Selection · (n vertices, n edges)**, when vertices or edges are selected:

| Button | Does | Shown when |
|---|---|---|
| **Erase** | a vertex takes every edge on it. An edge between flat faces joins them; else the faces go and their other edges stay as lines | always |
| **Common vertex** | selects the vertex joined to both | two vertices, no edge |
| **Close** | makes the triangle, with the edges it lacks | two edges that meet, or any three corners |
| **Merge** | the vertices meet at their middle; the triangles between go | two corners or more |
| **Their faces** | selects the faces on them instead | always |
| **None** | lets them go | always |

**Surface**. Its title says what is selected: "Surface · n triangles", "Wheels · front left wheel", "Surface · the front plate".

- **It is**: what the selection is now, each part (or panel) with its share, then "as packed", "set here", "n set here" or "as outlined",
  and the piece it is in. With nothing: "Nothing selected: click the car, or choose below."

- **Select**

| Control | Does |
|---|---|
| **All**, **None**, **Invert** | every triangle, none, what is not selected |
| **All**, **FL**, **FR**, **RL**, **RR** | wheels, to move them. ⌘-click adds one or takes it out |
| **Part** (swatches) | every triangle of that part. ⌘-click adds |
| **Panel** (swatches, in the panels view) | every triangle of that panel. ⌘-click adds |
| **What a piece reaches** (with the Piece pick, folded): **Colour tolerance** 0 to 1, starts at 1 | how far from the clicked colour a piece reaches. 1 takes all that is joined |
| **Stop at edges over (°)** 5 to 180, starts at 180 | a piece stops where the surface bends more sharply. 180 never stops |

- **Make it** (triangles selected): **A piece** (⌘G) groups them; **Ungroup** (⇧⌘G) takes them out of their pieces; then one button a part.
- **Reflectors · (lamp)**: shown when the selection is one kind of lamp. The same as **Lamp reflectors** in 1.12.
- **Wheel**: **FL**, **FR**, **RL**, **RR**, **None**. Gives a hub, disc or cap the packer missed to its wheel, so it turns with it.
- **Edit it**

| Button | Does |
|---|---|
| **Delete** | takes the triangles away |
| **Split** | each into four |
| **Flip** | turns them to face the other way |
| **Parts as packed** | their parts back to what the packer found |
| **Inside faces** | copies each facing the other way, as cabin trim: a door's inside where the model has none |

- **Pieces · n**: each piece's name (Enter keeps it), its count, **Select** (⌘-click adds), and an **x** that ungroups it.
- **Changes** (folded, when there are any): **Triangles as they came**, **All parts as packed**.

**Panel** (converted cars). It comes first in the panels view and with Panel Outline or Hands in hand; else after **Wheel**, when triangles are selected.

| Control | Does |
|---|---|
| **Designate**, **Outline**, **Hands** | put triangles in a panel; draw the cut (K); place the hands (G) |
| **Open** | every door, lid and bumper opened as designated now, saved or not |
| A button for each panel (**Front left door**, **Front right door**, **Rear left door**, **Rear right door**, **Bonnet**, **Boot**, **Front bumper**, **Rear bumper**) | opens or shuts that one |
| **Hinge** | the panel whose hinge is in hand, or **None in hand**. "(set here)" marks one changed. The gizmo goes on the hinge and the panel swings as it is dragged |
| **Hung** | how it is hung (below), where there is a choice |
| **Opens (°)** 0 to 180 | how far it turns |
| **Along (m)**, **Up (m)**, **Across (m)** or **Out (m)**, steps of 0.005 | where it turns. **Out** is the same on both sides |
| **As found** | the hinge as the packer finds it |
| Panel swatches, with triangles selected | puts them in that panel. **Body** takes them out |
| **As outlined** | back to what the outlines make them |

With **Outline**:

| Control | Range, choices | Does |
|---|---|---|
| **Panel** | the six | which outline |
| **Hinge** | below | how it opens |
| **Sides** (doors) | **Both**, **Left only**, **Right only** | |
| **Half width (m)** (bonnet, boot) | 0.1 to 1.6 | how far either side of the middle |
| **Seal to its lining** (doors) | on, off | the cut edge closed in as far as the lining |
| **Seal (cm)** | 0 to 40 | how deep the cut edge is closed; 0 is open. For a door, when the switch above is off |
| **Opens (°)** | 0 to 180 | starts at the hinge's usual angle. Not for a sliding door |
| **Take the point away** | | the point in hand, when more than three are left |
| **As packed**, **Remove**, **New outline** | | the packer's again; no outline; a first one |

| Panel | Ways it can be hung |
|---|---|
| Front doors | At its front edge |
| Rear doors | At its front edge; Slides back (a van's) |
| Bonnet | At its rear edge; At its front edge |
| Boot | A lid, at its front edge; A tailgate, at its top; Drops down (a pickup's); Two doors, at their outer edges; One door, hung on the left; One door, hung on the right |
| Bumpers | Drops at its ends |

With **Hands**: **Place** (Steering wheel; then for each door, "Front left door, handle" and "Front left door, inside", and so on), a note that says
whether it was placed here, found by the packer or guessed, **Radius (m)** 0.1 to 0.32 for the steering wheel, and **As found**.

## 1.12 The **Edit** tab: the rest

All folded at first. "At once" means the game takes it without a pack.

**Wheels**

| Control | Range | Does |
|---|---|---|
| **Move them**: **All**, **FL**, **FR**, **RL**, **RR** | | select wheels, then move with the gizmo. A table shows each wheel's move in cm (x forward, y up, z out to the right) |
| **Back where they were** | | undoes every move |
| **Where they are found**: **Front axle (m)** | 0 to half the length | ahead of the middle |
| **Rear axle (m)** | minus half the length to 0 | behind it |
| **Radius (m)** | 0.2 to 0.6 | the tyre's |
| **Track (m)** | 0.3 to half the width | from the middle to each side |
| **Front wheels steer** | on, off | |
| **Wheels as found** or **No wheels** | | drops the rings placed here |

The rings show in the parts view. What is inside a ring turns.

**Number plates**

| Control | Range | Does |
|---|---|---|
| **Place the plates** | | front and rear, where the model's own are or on the bumpers |
| **Front plate**, **Rear plate** | on, off | |
| **Width (m)** | 0.2 to 0.7 | the height follows at a quarter |
| **Height (m)** | 0.05 to 0.3 | on its own: the plate's picture stretches |
| **Select it** | | the gizmo on it |
| **As the model has them** | | drops the plates placed here |

**Driver**: **Hidden**, **Man**, **Woman**. Needs a cabin found behind glass ("No cabin found behind its glass: make its windows glass and pack.").

| Section | Controls |
|---|---|
| **Seat** | **Forward (m)** ±0.6, **Height (m)** ±0.3, **Across (m)** ±0.4 (all from where the seat was found), **Recline (°)** 0 to 45, starts at 20 |
| **Arms** | **Wheel forward (m)** -0.25 to 0.35, **Wheel up (m)** ±0.25, **Grip (°)** 10 to 100, starts at 55 |
| Body | **Size (×)** 0.8 to 1.25, **Height (×)** 0.85 to 1.2 |
| Legs | **Thighs up (°)** -30 to 40, **Thighs apart (°)** -5 to 30 (6), **Thigh length (×)** 0.8 to 1.25, **Knees (°)** 0 to 150 (55), **Leg length (×)** 0.8 to 1.25 |
| Feet | **Feet (°)** -30 to 70 (20), **Feet turned out (°)** -30 to 45, **Feet tilted (°)** ±30 |
| Hands | **Wrists bend (°)** ±70, **Wrists aside (°)** ±30, **Wrists twist (°)** ±80 |
| Fingers | **Fingers curl (°)** -20 to 110 (60), **Thumb curl (°)** -30 to 90 (35), **Fingers spread (°)** -10 to 25 |

**Driver as packed** drops the pose. The pose is taken by the game without a pack.

**In the traffic** (at once)

| Control | Range | Does |
|---|---|---|
| **In the game**, **Remove this vehicle…** | | as in Details |
| **How common** | 0 to 5, steps of 0.05 | against the others of its role. A line under it gives its share |
| **As packed** | | |
| **Taxi** | on, off | whether a taxi can be this car |
| **Taxi weight** | 0.05 to 5 | how often, against the other taxis' cars. For taxis that appear from then on |
| **Taxi as by default** | | sedans and hatchbacks: their own weight; others never |

**Paint finish** (at once, on every one of this car)

| Control | Range | Default |
|---|---|---|
| **Gloss** | 0 to 1 | 0.85 |
| **Clear coat** | 0 to 1 | 1 |
| **Metallic share** | 0 to 1 | 0.55 (private cars only) |
| **Flakes** | 0 to 1 | 1 |

**Lamp reflectors** (at once): one section each for Head lamps, Tail lamps, Turn signals and Fog lamps. The bowls seen through a lens when it is off.

| Control | Range | Default |
|---|---|---|
| **Reflectors** | on, off | on |
| **One**, **A large and a small** | | two for head and tail lamps, one for the others |
| **Large one (%)** | 10 to 100, of the lamp's height | 85 (tail and turn: 80) |
| **Small one (%)** | 10 to 100, of the large one | 60 |
| **Large one outermost** | on, off | |

**Headlights** (at once, seen in the game at night on High and Ultra; the studio does not show them)

| Control | Range | Default |
|---|---|---|
| **Reach (m)** | 4 to 120 | 30; okada 24 |
| **Width (°)** | 3 to 60 | 24; okada 18 |
| **Height (°)** | 1 to 40 | 12 |
| **Aim down (°)** | -10 to 20 | 1; trotro, lorry, bus 1.5 |
| **Brightness** | 0 to 600 | 200; okada 130; cars with LED lamps 230 |
| **Warmth** | 0 (cool) to 1 (warm) | 0.55; big vehicles 0.75; LED 0.1 |
| **Beam in the air** | 0 to 3 | 1 |

**Cabin**: for a model with no inside. **A cabin of the packer's**, then **Floor and trims**, **Front seats**, **Rear seats**, **Dash and wheel**,
**Floor height (cm)** ±25 and **Rear seats (cm)** ±50. Needs a pack, and glass that bounds a cabin.

Paint finish, each lamp and Headlights have **As by default**.

## 1.13 The **Look** tab in Edit

How the selected triangles look: a colour, a material, a texture. With nothing selected: "Select a surface (click the car) to give it a
colour, a material and a texture." While the pointer is over this tab the selection's tint lifts, so the look can be seen. **Reset** takes the
look away. A pack makes looks the game's.

| Tab | Holds |
|---|---|
| **Color** | **Body colour** (each car's own paint in the traffic), a palette of 40, **Recent** (the last 8), your own by picker or hex, and picking a colour from the screen |
| **Material** | **The model's** (looks the model came with), **Materials**, **Glass**, **Advanced settings** |
| **Textures** | the textures, and their settings |

- Materials: Standard, Car paint, Metallic paint, Matte paint, Chrome, Brushed aluminium, Steel, Gunmetal, Brass, Bronze, Copper, Gold, Gloss
  plastic, Matte plastic, Powder coat, Rubber, Carbon fibre, Leather, Quilted leather, Suede, Fabric, Wood, Tread plate, Honeycomb grille,
  Hammered metal, Lit strip.
- Glass: Glass, Clear glass, Tinted, Privacy, Green tint, Blue tint, Bronze tint, Mirrored, Frosted.
- Textures: None, Brushed metal, Leather, Carbon fibre, Woven fabric, Tread plate, Perforated, Fine grain, Honeycomb mesh, Ribbed, Hammered,
  Knurled, Wood grain, Suede, Quilted.

| Advanced setting | Range |
|---|---|
| **Roughness**, **Metalness**, **Clear coat** | 0 to 1 |
| **Reflections** | 0 to 2 |
| **Glow** | 0 to 4 |
| Glass: **Opacity (%)**, **Reflections**, **Smoothness** | in place of the ones above |
| Texture: **Size (cm)** | 0.1 to 15 |
| Texture: **Turn (°)** | ±180 |
| Texture: **Relief** | 0 to 3 |
| Texture: **Contrast** | 0 to 2 |

Glass takes no texture. A car can have 15 looks of its own at most. Choosing a material also changes the part: metals make it Chrome, plastics
Plastic, rubber Rubber, glasses Glass, the rest Own colour.

## 1.14 The canvas

**Mouse**

| Gesture | View | Edit |
|---|---|---|
| Drag | turns the car | Select tools: a box. Move, Turn, Stretch: turns the car, unless on the gizmo. Brushes paint |
| Right-drag | turns the car | turns the car, with any tool |
| Middle-drag | moves across | moves across, with any tool |
| Wheel | closer or further (0.6 to 12) | the same (0.2 to 60) |
| Click | nothing | selects; off the car, lets the selection go |
| ⌘-click, ⌘-drag | | adds. On a wheel with the Wheel pick it also takes it out |
| Alt-click, Alt-drag | | takes out |
| Right-click (on a Mac, Ctrl-click too) | nothing | the menu |

View stays above the floor. Edit goes all round, under the car and inside it.

**The view gizmo**, bottom right: drag it to turn the view, click a ball to look from that side (front, back, above, under, right side, left side),
click the middle to reset. A turn takes about a third of a second.

**Move, Turn, Stretch** act on what is selected: triangles, vertices and edges, wheels, a plate, or the hinge in hand. The yellow cube of Stretch sizes
all ways at once.

**Line**. Marks under the pointer say what it would take: a green dot is **Endpoint**, a cyan dot **Midpoint**, a red square **On Edge**. Click point
after point, or press, drag and let go. A line across a face splits it. A loop that closes, flat, makes a face.

**Shapes**. Click twice, or drag. Wholly inside a flat face the shape is cut into it. Otherwise it stands on its own as a plate.

**Push/Pull**. Click a face and move, then click; or drag. The walls start where its edge was.

**Typing a measurement** while drawing, in millimetres: `400,200` for a rectangle, a radius, or a distance (`-20` pushes in). `32s` sets the sides.
Enter makes it, Backspace takes a figure off, Esc stops.

**Panel Outline**. Drag a point. Click the edge to add one. Delete takes the one in hand away. A drag elsewhere turns the car.

**Hands**. Choose what to place, then click it on the car. For the wheel click the rim; if no round piece is found it says so.

**Messages over the view**: "Loading the vehicles…", "Fetching the near level (x MB)…", "Making it…", "It could not be shown: (why)". If the editor
itself fails: "The viewer failed: (why)" and **Close**.

**Right-click menu, triangles in hand**

| Section | Entries |
|---|---|
| A plate, when one is selected | Move it, Turn it, Size it, Take this plate off |
| Making | Group as a piece (⌘G), Ungroup (⇧⌘G), **Make it a part** ▸, **Make it a panel** ▸ (with As found) |
| Changing | **Change** ▸: Move, Turn, Stretch, Split into four, Flip, Parts as packed. Delete n triangles |
| The rest | **Select** ▸: **A click takes** ▸ (triangle, piece, part, wheel), All, None, Invert, **Wheels** ▸, **Every one of a part** ▸, **Every one of a panel** ▸, **A piece** ▸. **View** ▸: As the game draws it, Parts, Panels, Mesh, See through (X), Selection only |

**The quick row**, in the Panels view: a button for each panel in its colour, Body, and As found. It stands over the right-click menu, and by itself after
you select triangles in the picture. One click puts them in that panel.

**Right-click menu, vertices and edges**: Erase, Select common sibling vertex, Close, Merge at their middle, Select their faces, Select none; Move, Line; and what
a click takes: either, vertices only, edges only.

An entry that cannot be used says why: "Select some triangles first", "Not in a piece", "Nothing is selected", "Select vertices or edges first",
"Select two vertices, or an edge".

## 1.15 Window: **Add a vehicle**

Drop a file on "Drop a model here, or choose one", or press **Choose…** (.glb, .gltf, .fbx, .obj, .dae, .blend, .zip, .rar, .kmz).

| Field | As it comes | Is |
|---|---|---|
| **Name** | from the file's name | what the list calls it |
| **Make** | the name's first word | |
| **Role** | Sedan | Sedan, Hatchback, SUV, Pickup, Trotro, Lorry, Bus or Okada. The built model of that role is its far level |
| **How common** | 1 | 0 to 5, steps of 0.1 |
| **Author** | | from the file where it says |
| **Licence** | CC-BY-4.0 | free text; suggests CC-BY-4.0, CC-BY-SA-4.0, CC0-1.0, Sketchfab Standard, 3D Warehouse General Model License |
| **Source** | | a link |
| **Length (m)** | as the file has it | for a file at another scale |
| **Turn** | As it comes | 90°, 180°, 270° |

**Add and pack** (off until there is a file and a name) converts it in Blender and packs: **Converting…**, then **Packing…**. A minute or two. The new car then
opens. **Cancel**, Esc or a click outside closes the window, but not while it works. A name already in the list gives a warning: adding replaces that car.

## 1.16 Window: **Remove the (vehicle)?**

"It leaves the vehicles and the game. Its files move to models/removed-cars, and Removed (at the bottom of the list) restores it. The vehicles are
then packed (about 12 s)." **Remove** (**Removing…**) or **Cancel**.

## 1.17 Status bar, keys, what is kept

Status bar, left to right: the studio light (**Studio**, **Lit room**, **Sky**), **Bright** 0.2 to 7.5 (starts at 1), **Turn** ±180°; then "n triangles · n draws"; then Help.
The light is the picture's only.

| Key | Does | Where |
|---|---|---|
| ← → | previous, next vehicle | both |
| F | the whole vehicle in view | both |
| ? | help (Esc or ? closes it) | both |
| Esc | one step back: the drawing, the line, the selection, the tool; then close | both |
| V, 1, 2, 3, 4 | Select and what it takes | Edit |
| M, R, S | Move, Turn, Stretch | Edit |
| A, L | Vertices and Edges, Line | Edit |
| ⇧R, C, N, P | Rectangle, Circle, Polygon, Push/Pull | Edit |
| B, E, K, G | Paint, Erase, Outline, Hands | Edit |
| O, H | Orbit, Pan | Edit |
| X | see through | Edit |
| Delete, Backspace | the outline's point, the vertices and edges, or the triangles | Edit |
| ⌘A | select all | Edit |
| ⌘G, ⇧⌘G | group as a piece, ungroup | Edit |
| digits `,` `.` `-` `s`, Enter, Backspace | the measurement, while drawing | Edit |

Undo, redo and Save are the city's keys. Keys do nothing while a field is being typed in.

**What Save writes**: `settings.cars` in `public/edits/world.json`, by car. Taken by the game at once: how common, taxi, in the game (its choice in the traffic), paint
finish, reflectors, headlights, the driver's pose. After a pack only: parts, triangles, looks, wheels, plates, panels, outlines, hinges, hands, cabin,
and leaving a model out of the download. Pieces are the editor's own and never reach the game.

**What the browser keeps**: the Look tab's open tab, its folded sections, its advanced settings open or shut, and the recent colours. The tool, view, level and
paint last only while the page is open.

## 1.18 Assets, section Cars (not this editor)

Cards of the downloaded car models, by role, with size, triangles at each level, licence and author. Clicking the picture or **View** sets one down where the
view looks and flies to it; dragging the picture into the view sets it down there. **Levels** sets its levels side by side. **Source ↗** opens where it came
from. "not CC" and ⚠ mark licences to check before shipping. The buttons are off at a quality that draws no placed assets, and say so.

---

# 2. Street people (the People library)

The faces, hair and clothes of the street's people. A change is to a kind, not a person: all who wear that face, hairstyle or palette change.
People built and dressed whole are in **People (Adam)**, another editor.

## 2.1 Opening and closing

![Street people](img/now-people.jpg)

| From | Opens |
|---|---|
| Top bar **+**, under Open: **People library** | **Faces**, the first face |
| Assets, People: a card under Faces, Hair or Clothing | that one |
| Scene entities, Street life: **Faces**, **Hair** or **Clothing**, click a card | that one |
| **Open the people library** (Faces and Clothing rows) | the first face; the first beach outfit |
| **Open the hair editor** (Hair row) | the first hairstyle |

Close with **Esc**, the tab's **x** or a middle click. It never asks and the tab never shows a dot: changes stay in the city's unsaved edits, for the city's Save and undo.

## 2.2 Options bar

Left: the name of what is shown, and a line on when a change reaches the street. Then, for Faces and Clothing (the picture's only, nothing saved):

| Control | Choices | On |
|---|---|---|
| **Skin** | 0 to 1; 0.45 | Faces, Clothing |
| **Face** | the eight faces of that sex | Clothing |
| **Top**, **Bottom** | any colour | Clothing |
| **Colour** (hair) | **Black**, **Soft black**, **Brown**, **Grey** | Faces, Clothing |

Right end: the tabs **Faces**, **Hair**, **Clothing**. There are no toolbox, camera bar, view gizmo or right-click menu in this editor.

## 2.3 List

| Tab | Title | Cards |
|---|---|---|
| Faces | **Faces** | Men 1 to 8, Women 1 to 8. "older" under Man 6, Man 8 and Woman 6 |
| Hair | **Hairstyles** | eight slots for men, eight for women. "groomed" under one changed past its style |
| Clothing | **Outfits** | "The Sketchfab people" (4; "beach" under one) and "Built here" (8, marked "built") |

The eight built here have no picture of their own. Opened, they are shown on the nearest Sketchfab person's outfit.

## 2.4 The view and keys

| Gesture or key | Does |
|---|---|
| Drag left or right | turns the person. Up and down does nothing |
| Wheel | closer or further (0.5 to 2.2) |
| ← → | the previous or next card |
| Esc | close |

Status bar: "Drag to turn, wheel to come closer" and "← → the next". Messages: "Loading the people…", "The people could not be loaded: (why)", "The library failed: (why)" with **Close**.

On **Hair** the view is the hair editor (2.6).

## 2.5 Faces: the **Properties** tab

Shows on everyone with that face at once. 1 means "as the model has it" for a width, height or length. A pick of Shape, nose Shape or Type sets the numbers under it, which
can then be changed.

**Head**

| Section | Control | Range |
|---|---|---|
| **Shape** | **Shape** | As made, Oval, Round, Square, Heart, Diamond, Rectangle, Triangle (pear), Inverted triangle. Also sets the jaw and the chin's width |
| | **Forehead width**, **Temple width**, **Cheekbones**, **Length** | 0.85 to 1.15 |
| | **Temple fullness (mm)** | -5 to 5 |
| **Forehead** | **Height** | 0.85 to 1.2 |
| | **Slope** | -1 (upright) to 1 (leans back) |
| | **Brow ridge (mm)**, **Fullness (mm)** | -2 to 4 |
| **Size** | **Width** | 0.85 to 1.15, the whole head |
| | **Height** | 0.88 to 1.12 |

**Eyes**, **Brows**

| Group | Control | Range |
|---|---|---|
| **Eyes** | **Width** | 0.8 to 1.25 |
| | **Height** | 0.7 to 1.3 |
| | **Raised (mm)** | -3 to 3 |
| | **Iris colour** | 0 dark brown to 1 hazel |
| **Brows** | **Thickness** | 0.5 to 2 |
| | **Raised (mm)** | -3 to 5 |
| | **Arch (mm)** | -2 to 4 |

**Nose**

| Section | Control | Range |
|---|---|---|
| **Shape** | **Shape** | As made, Straight, Broad, Flat, Button, Upturned, Aquiline (Roman), Nubian, Greek |
| | **Height** | 0.8 to 1.2 |
| | **Top width** | 0.8 to 1.3 |
| | **Bottom width** | 0.8 to 1.45 |
| **Profile** | **Bridge**, **Hump**, **Tip protrusion** | -1 to 1 |
| | **Tip lift** | -3 (down) to 1 (up) |

**Lips**

| Section | Control | Range |
|---|---|---|
| **Lips** | **Width** | 0.8 to 1.25 |
| | **Fullness** | 0.7 to 1.6 |
| | **Protrusion (mm)** | -4 to 6 |
| | **Colour** | 0 the skin's own to 1 deep plum |
| **Philtrum** | **Height (mm)** | -3 to 5 |
| | **Width (mm)** | 6 to 16 |
| | **Depth (mm)** | 0 to 1.5 |
| **Cupid's bow** | **Depth (mm)** | 0 to 1.5 |
| **Corners** | **Lift (mm)** | -3 to 3 |
| | **Depth (mm)** | -1 to 3 |

**Chin**

| Section | Control | Range |
|---|---|---|
| **Jaw** | **Jaw width** | 0.8 to 1.2 |
| | **Jaw corners** | -1 pointed to 1 square |
| **Chin** | **Type** | Standard, Cleft, Double, Weak or receding, Protruding, Square, Round, Pointed, Long, Short, Fleshy, Narrow, Wide, Crooked |
| | **Chin width** | 0.4 to 2.2 |
| | **Chin height** | 0.6 to 1.5 |
| | **Protrusion (mm)** | -8 to 14; 6 is the standard |

A type's own form (a cleft, a double chin) has no slider: it stays with the type.

**Beard** (men): **Beard** None, Full, Goatee, Short; then, with one, **Length (mm)** 1 to 25 and **Density** 0 to 1.
**Make-up** (women): **Eyeliner**, **Long lashes**.

**Back to as it came** shows once the face is changed.

## 2.6 Hair

The view holds the hair editor, a page of its own, on the street's man or woman. **Wider** puts it over the whole window; **Back to the slots** brings it back. When the view is
narrower than 1240 px the page is drawn smaller. It opens at the level the street draws (LOD 3).

What is done there comes back into the slot by itself, each as a step in the city's undo: the style, its settings, its grooming, the hairline.

What that page holds, in short:

| Part of the page | Holds |
|---|---|
| Libraries | Hair, Sideburns, Beard, Moustache, Brows, as cards of styles |
| View buttons | Front, ¾ R, ¾ L, Side, Back, Close-up |
| **Look** | colour and dye, scalp shade, skin, lighting, wind, pose and gravity, render (level, cards or strands, resolution, view modes, glTF download) |
| **Head** | the hairline (preset, points: Shift-click adds one, Alt-click takes one out, double-click makes a corner) and the ears |
| **Hair**, **Sideburns**, **Beard**, **Moustache**, **Brows** | that style's settings: fade, texture, length and volume, braids, sections, start point, part, razor lines |
| Toolbox | the grooming brushes and the razor, mirror left and right |
| Foot | Undo, Redo, Reset, Export, Import… |

Only the hair, its settings, its grooming and the hairline come back to the street. The rest is that page's own picture.

**Properties, group This slot**

| Control | Range | Does |
|---|---|---|
| **Style** | every style, by section | a style picked here starts as it was made. One picked in the hair editor keeps what was done to it there |
| **Grooming as it came** | | this style's settings, grooming and hairline as made |
| **Weight** (section **How common**) | 0 to 5, steps of 0.1 | against the other seven of that sex. A line gives the share. People dressed from now on |
| **Slot as it came** | | all of the above, for this slot |

**Group Everyone's hair**

| Control | Range | Does |
|---|---|---|
| **Black**, **Soft black**, **Brown**, **Grey**: **Melanin** | 0 none to 1 black | at once |
| **Redness** | 0 to 1 | at once |
| **Grey** | 0 to 1 | the share of grey strands, at once |
| **As it came** | | that colour. "•" marks one changed |
| **Bake** (section **The street's hair**) | | grows the sixteen slots on the street's heads and puts them in the street, about 10 s |

A style, its settings, its grooming or the hairline show in the street only after **Bake**. The line above the button says where it stands: "The street still shows the hair as last
baked: Bake to see…", "Baking the street's hair…", "Baked in n s; the street shows it.", or "The bake failed: (why)". Pressed while one runs, it bakes again after.

## 2.7 Clothing: the **Properties** tab

**This body**: what the outfit is. **At the beach** 0 to 1, starts at 0.3 (the beach outfit): the share of people at a beach who wear it. **Skirt length** 0.6 to 1.5, starts at 1 (the
Sketchfab dress): changes at once.

**What the street wears**: **Men** 0 to 1, starts at 0.5, the men's share of the grown people. Then a slider 0 to 60 for each outfit. Only the balance counts: the tip gives the share.

| Men | As it comes | Women | As it comes |
|---|---|---|---|
| **T-shirt and jeans** | 31 | **Top and jeans** | 24 |
| **T-shirt and chinos or khakis** | 25 | **Dress** | 24 |
| **Polo or collared shirt** | 8 | **Blouse or top and skirt** | 16 |
| **T-shirt and shorts** | 8 | **Top and trousers** | 14 |
| **Office shirt and trousers** | 8 | **African print dress** | 8 |
| **Kaftan** | 6 | **Kaba and slit** | 7 |
| **Beach shirt and shorts** | 5 | **African print top** | 4 |
| **Suit** | 4 | | |
| **African print shirt** | 3 | | |
| **Smock (fugu)** | 2 | | |

A line under each gives the share of African prints. **Mix as it came** shows once something is changed.

**Everyone's clothes**, section **Colours**: a row of swatches each for **Tops**, **Bottoms**, **Dresses and cloth**, **Shirts**, **Suits**, **Bags**, **Trainers**, **Leather shoes**, **Flats**,
**Sandals and slides**, **Jeans**, **Chinos and khakis**, **Kaftans**. Click a swatch to change it, right-click to take it out (the last one stays), **+** to add one. "•" marks a palette changed.
A colour in the row twice is worn twice as often. **Colours as they came** puts them all back.

All but the skirt goes to people dressed from now on; those on the street keep what they wear.

## 2.8 What Save writes

`settings.faces`, `settings.hair` and `settings.clothing` in `public/edits/world.json`, only what was changed. **Bake** writes `public/data/v1/npc/hair.bin` and `hair.json` at once, without Save.
The browser keeps the hair page's own work (`hair-groom-v1`), which each slot replaces as it opens.

## 2.9 The old People window

`HumansLibrary.tsx`, with its modes Clothes, Rig, Pose and Animations, and the tools under `src/editor/rig`, is still in the code but nothing opens it. Its place was taken by **People (Adam)**: the
main character's rows, **Size his clothes** and **Open the People window**, open Adam.

---

# 3. Graphs

The game's node graphs: what happens when. Nodes joined by wires, checked as they are drawn. The graphs the game has now:

| Graph | Title |
|---|---|
| `bike.crash` | Thrown off the okada |
| `dev.keys` | Dev keys |
| `player.spawn` | The player on foot |
| `road.rage` | Road rage |
| `vehicle.enter-exit` | Getting in and out |
| `vehicle.handling` | How the cars drive |
| `vehicle.horn-lights` | Horn and lamps |
| `vehicle.reset` | Righting the vehicle |
| `world.values` | The world's values |

## 3.1 Opening and closing

![Graphs](img/now-graphs.jpg)

| From | Opens |
|---|---|
| Top bar **+**, under Open: **Graphs** | the tab |
| The switch in the graphs' own bar | any of the four places (3.12) |
| The city's status bar, the graphs button | the place they were in last |

Close with **Esc**, the tab's **x** or a middle click. It does not ask: a graph with changes not saved is held, and comes back when Graphs is opened again, here or in the dock. A page reload loses it.
The tab shows the dot while the open graph is not saved.

## 3.2 Top bar

| Button | Key | Does |
|---|---|---|
| Undo, Redo | ⌘Z, ⇧⌘Z or ⌘Y | the graph's own history, up to 200 steps. Kept through a save, dropped when another graph is opened |
| Save | ⌘S | writes the graph and compiles every graph. The game runs them from its next load |

## 3.3 Options bar

**Graph** and **JSON** are chips at the top left of the graph. The bar has the graph's title and the hint "Drag from a pin to a pin of its colour to wire them · right-click adds a node · Ctrl or ⌘ and a drag boxes nodes in".

**JSON** shows the graph as text, without places. Text pasted or typed there is taken as the graph at once, checked, and laid out by its flow. Until it reads: "Not a graph yet: (why)".

## 3.4 List

Title **Graphs** (**Its graphs** with something selected). A click opens a graph. **Save first**: another graph opened over one not saved drops its changes (see the end).

| Button in its head | Does |
|---|---|
| Follow the selection (pin, on at first) | on: something selected in the city shows only the graphs written for its kind. Off: every graph |
| A new graph (+) | a field for its name, with **Create** and **Cancel** |

A name is lower case words joined by dots, a dash inside a word: `vehicle.boost`. A wrong or taken name says so and **Create** stays off. A new graph starts with one node, "When the game starts". Made while something is
selected, it is for that kind.

With something selected that has no graph: "No graph is written for “(kind)” yet. Its settings are in Properties." with **New graph** and **Every graph**. No graph has a kind of its own today, so this is what shows
whenever something is selected and the pin is on.

## 3.5 Toolbox and camera bar

| Button | Key | Does |
|---|---|---|
| **Add a node** | A | the node search, in the middle of the view |
| **Comment box** | C | round the nodes selected, or on its own |
| **Lay out** | | places the nodes again by their flow. Comment boxes stay |
| **Live values** | | on (at first): a value typed on a "Set game value" node is set in the running game at once |
| **Zoom out**, **Zoom in** | | |
| **Fit the graph** | F | the whole graph in view |

Off with no graph open, or while JSON is shown: "no graph is open", "the graph is shown as JSON".

## 3.6 The canvas

| Gesture | Does |
|---|---|
| Drag the background | moves the view |
| Wheel, pinch | zooms (0.15 to 2). A double-click zooms in |
| Click a node or a wire | selects it |
| ⌘ or Ctrl and click | adds it to the selection or takes it out |
| ⌘ or Ctrl and drag | boxes nodes in |
| Shift | selects nothing extra |
| Drag a node | moves it, and the others selected |
| Drag from a pin to a pin | a wire |
| Let a wire go on the background | the node search, with only the nodes that fit; the one picked is wired on |
| Right-click the background | the node search there |
| Arrow keys, on a focused node | nudge the nodes selected; with Shift, further |

The view fits itself again when its size changes, and when a graph is opened or saved.

**Wires**. White wires say when; coloured ones carry a value. A wire joins only what can flow: the same type, a whole number into a number, or a choice into text. A white output goes to one place and a value input takes one wire: a new
wire replaces the old.

| Pin colour | Carries |
|---|---|
| white, square | when to run |
| red | yes or no |
| teal | a whole number |
| green | a number |
| yellow | a vector |
| pink | text |
| purple | one of a list |
| blue | a vehicle or a person |

**A node** has its title, its id, inputs on the left and outputs on the right. An input with no wire has a field for its value: a tick box, a number, text, three numbers, a list, or a slider for a game value. An outline marks a node with an error or a warning.

**Game value nodes** show the value in the running game now. Greyed: its system is not on this page; a value set is kept until it is.

| Game value | Range | As it comes |
|---|---|---|
| Fan speed (AC units) | 0 to 60 rad/s | 7.5 |
| Wind speed | 0 to 30 m/s | 4.5 |
| Wind from | 0 to 360° | 215 |
| Gusts | 0 to 1 | 0.7 |
| Flies buzzing | 0 to 1 | 0.35 |
| Bars' music | 0 to 1 | 0.6 |

**Comment boxes**. A titled frame behind the nodes. Dragging one carries the nodes wholly inside it. Double-click its title to rename (Enter, Esc or a click away keeps it). Selected, it shows handles to size it (160 × 80 at least) and seven colours.

**The node search**. Type to narrow; ↑ ↓ move, Enter adds, Esc or a click outside closes. Opened on the background it also offers **Comment**. "No node fits." when there is none.

## 3.7 Dock tab **Details**

| Group | Holds |
|---|---|
| The node selected | **Type**, **Id**, what it does, its cost if it has one, **Inputs** and **Outputs** with what each pin is |
| **This graph** (no node selected) | **Id**, what it is for, **Nodes**, **Wires** |
| **Issues · n** | what the compiler says, with the fix where it knows one. A click goes to the node. "No issues: it compiles." |
| **Variables** (open when there are any) | the graph's variables as JSON. Taken once the text reads as JSON; undo does not cover it |

## 3.8 Dock tab **Nodes**

**Add a node**: a search field ("Find a node…") and the nodes by category. A click adds one in the middle of the view. Events and Values are open at first. What each node does is in its tip, and in `docs/game/nodes.md`.

| Category | Nodes |
|---|---|
| Events | When the game starts; When the world loads; Every step; Every few seconds; When an action is pressed; When a vehicle hits something; When something is knocked loose; When someone is knocked down; When someone gets up; When someone is killed; When someone is nearly hit; When someone is bumped; When the player gets in; When the player gets out |
| Flow | Branch; Sequence; Do once; Gate; Flip-flop; Delay |
| Maths | Add; Subtract; Multiply; Divide; Min; Max; Absolute; Clamp; Lerp; Compare; Random |
| Logic | And; Or; Not |
| Vectors | Make vector; Split vector; Add vectors; Scale vector; Distance; Heading of; Along a heading |
| Variables | Get variable; Set variable |
| Player | Player's vehicle; Player; Player on foot; Player position; Spawn player; Get in; Get out |
| Vehicles | Nearest vehicle; Is a vehicle; Vehicle speed; Vehicle position; Vehicle velocity; Vehicle upset; Is the player's; Is a bike; Lights on; Set lights; Spawn vehicle; Reset vehicle; Remove vehicle; Sound horn |
| People | Is a person; Is down; Person position; Knock down; Gesture; Is gesturing; Is the player; Person in front |
| Physics | Set physics value; Physics value |
| Values | Set game value; Game value |
| Camera | Where the camera looks; Camera forward; Camera position |
| World | Nearest road; Is night; Game time |
| Hud | Show message |
| Sound | Play sound |
| Debug | Print |

## 3.9 Keys

| Key | Does |
|---|---|
| ⌘Z; ⇧⌘Z or ⌘Y | undo; redo |
| ⌘S | save |
| ⌘C, ⌘X | copy, cut: the nodes selected, the wires among them, the comments selected |
| ⌘V | paste where the pointer is, in this graph or another |
| ⌘D | duplicate beside |
| ⌘A | select every node and comment |
| Delete, Backspace | remove the nodes and wires selected |
| A, C, F | add a node, comment box, fit |
| Esc | closes the help, then the tab |

They work on **Graph**, not while typing in a field. Copy also puts the nodes on the computer's clipboard as text, where the browser allows it.

## 3.10 Status bar

"Compiles", "n errors" or "n warnings"; "n nodes · n wires"; the last message; **Help**.

| Message | Means |
|---|---|
| "Saving…" | |
| "Saved and compiled: the game runs it from its next load" | done |
| "Saved; it has errors, so the game keeps the last good version" | the file is written, the game's code is not |
| "Not saved: (why)" | |
| "the graphs could not be listed: the dev server has the endpoint…" | there is no dev server, or it is an old one |
| "Listing the graphs…", "No graph open" | |

## 3.11 What Save writes

The graph to `src/game/graphs/(name).graph.json`, with its places and comments. If no graph has an error, the code of all of them to `src/game/graphs/generated`. The browser keeps nothing.

## 3.12 The four places

The graphs show in one place at a time. Four small buttons in their bar switch between them, the present one lit; in a narrow dock they are one button with a menu. The last place chosen is where they open next. Settings, Interface, **Graphs open** sets it too.

| Place | What it is |
|---|---|
| In the dock | the dock tab **Graphs** (bottom right as it comes) |
| In a window | the same, popped out over the view |
| Along the bottom | a pane over the status bar, where Assets and Sounds can be. Its top edge sizes it; with room, the list and the details are both open |
| In a tab of their own | beside City, in the top bar (3.2 to 3.10) |

Changes not saved go with you to the next place. The undo steps do too between the first three; the tab of their own starts afresh.
While that tab is open, the dock says "The graphs are open in a tab of their own." with **Show it**.

| | In its own tab | In the other three |
|---|---|---|
| The city | behind | beside it, still running |
| List and nodes to add | the list pane; the **Nodes** dock tab | one column at the left ("Hide the list", "Show the list"). Shut at first when narrower than 520 px |
| Details | the **Details** dock tab | a column at the right ("Show the details"), shut at first |
| Add a node, Comment box, zoom | toolbox and camera bar | no buttons: right-click, C, and the wheel |
| Lay out, Live | toolbox | **Lay out** and **Live** in its bar |
| Undo, redo | buttons and keys | keys only, with the canvas clicked first |
| Save | ⌘S or the button | the button only. ⌘S there saves the city |
| A, F, Esc | add a node, fit, close | nothing (Esc closes the help) |

---

# 4. City blocks

The city's map cut into 500 m blocks: find one, name it, lock it, isolate it. Isolating shows only the picked blocks, with a row in Scene entities for each building and plant in them, to edit one by one.

## 4.1 Opening and closing

![City blocks](img/now-blocks.jpg)

| From | |
|---|---|
| **G** (can be changed in Settings) | opens it, or closes it when it is in front |
| Top bar **+**, under Open: **City blocks** | |
| The city's status bar: **Blocks** | |

Close with **Esc**, **G**, the tab's **x** or a middle click. The tool in hand before comes back. No dot on the tab and no question: names and locks are the city's unsaved edits.

## 4.2 The map

North is up. It opens on the camera. "Painting the map…" shows until it is drawn.

| Mark | Means |
|---|---|
| Orange fill | picked |
| Orange outline | isolated |
| White outline | under the pointer (outlined in the city too) |
| Hatched, with a small lock | locked |
| Yellow dot | has edits |
| Name in peach | a name of its own. In white: the nearest place, within 2 km |
| Blue dot and wedge | the camera and where it looks |

Names show once a block is wide enough on screen; zoomed out, only blocks with their own name or a lock do. The parts of the grid with no city are left out and cannot be picked.

| Gesture | Does |
|---|---|
| Click | picks that block alone. Off the city: lets all go |
| ⌘ or Ctrl and click | adds it or takes it out |
| Shift and click | picks the rectangle of blocks from the one clicked before |
| ⌘ or Ctrl, Shift and click | adds that rectangle |
| ⌘ or Ctrl and drag | adds every block the rectangle touches |
| Drag | moves the map |
| Wheel | zooms about the pointer |
| Double-click | isolates that block, closes the map and flies there |
| Right-click | nothing |

Moving or zooming with the wheel stops the map following the camera.

## 4.3 Toolbox and camera bar

| Button | Does | Off when |
|---|---|---|
| **Name** | to the name field in the dock | "pick one block first" |
| **Lock** / **Unlock** | the picked blocks. A locked block cannot be isolated or edited, and leaves isolation | "pick blocks on the map first" |
| **Isolate and edit** | the picked blocks. Locked ones are left out. The map closes and the camera flies there | none picked; "the picked blocks are locked" |
| **Fly there** | closes the map and flies to the picked blocks | none picked |
| **Pick the block under the camera** | picks it, and follows the camera | |
| **Pick blocks in the view** | closes the map with the Blocks tool in hand, to pick in the city | |
| **Clear the picks** | | none picked |
| **Show the whole city** | ends the isolation | "nothing is isolated" |

| Camera bar | Key | Does |
|---|---|---|
| **The ground map** | | on at first: the ground under the grid. Off: the grid alone |
| **Follow the camera** | | on at first: keeps the camera in the middle |
| **Zoom out**, **Zoom in** | − + (with or without ⌘) | 4 to 120 m a pixel |
| **The whole city** | | fits it all |

## 4.4 List and dock

The list has three groups, each with its count. A click on a row picks the block and centres the map on it.

| Group | Holds | Empty |
|---|---|---|
| **Isolated** | the blocks isolated now | "None: isolate blocks to edit them." |
| **Named and locked** | those with a name or a lock | "Name a block or lock it and it is listed." |
| **Edited** | those with edits, and what ("2 buildings, 1 plant change") | "None yet." |

**Properties**, one block picked:

| Row | |
|---|---|
| (name field) | Enter or leaving the field keeps it, Esc puts it back. Empty: the nearest place's name again |
| **Block** | its number, across and up |
| **Locked** | on, off |
| **Isolated** | Yes or No |
| **Edits** | what has been edited, or "None" |

Several picked: "n blocks picked", **Locked** (how many), and a list of them. None: "Click a block on the map to pick it."

## 4.5 Status bar and messages

Left: the block under the pointer or the one picked, its number, and "locked", "edited", "isolated"; or how many are picked. Right: the size of the grid.

Messages: "Locked blocks cannot be isolated: unlock them first"; "n locked blocks left out"; "That block is locked: unlock it to edit it"; "Locked blocks are not isolated: unlock them first (Blocks window)".

## 4.6 In the city

- The Blocks tool picks in the view with the same clicks as the map. Picked blocks are outlined in yellow, isolated ones in orange. The ground outside isolated blocks is darkened and hatched.
- **I** isolates the picked blocks, or shows the whole city again. The button beside **Blocks** in the status bar does the same.
- Right-click in the view on a block, without opening the map: **Select block**, **Add to the selected blocks (n)**, **Take out of the selected blocks** or **Deselect block**, **Isolate block** (**Isolate this block instead**, **Isolate it too**), **Stop isolating this
  block**, **Isolate the n selected blocks**, **Show the whole city**. The camera stays where it is. Off for a locked block: "Locked: unlock it in the Blocks window (G) first".
- Scene entities gets a group **Isolated blocks** with a row for each, holding Buildings and Plants. The eye hides them from the view only. The padlock locks the block. Deleting the row only stops isolating it: nothing in it is touched.
- Leaving the editor shows the whole city again.

## 4.7 What Save writes

A block's name and lock with its edits, in `blocks` of `public/edits/world.json`. The picks and the isolation are not saved there. The map's zoom and place start fresh each time.

---

## 4.8 In a project of its own

The same window, called **Blocks**: **G**, the top bar's **+**, the status bar, or **Name, lock and isolate them** in the Floor's Properties. What a window shows and where its blocks come from are apart (`src/editor/blockSource.ts`): the city's are `games/accra/blocks.ts`, a project's `src/editor/blank/blocks.ts`. What differs from the city:

| | |
|---|---|
| Blocks | the floor's, said by where they are from the middle one: "1,0" is one to the east |
| The map | the project seen from above in the light of a plain day, drawn again when something changes and finer as the map comes closer. It opens on all of the blocks and does not follow the camera |
| In place of Edits | how many things stand in it |
| A plus beside the blocks | a click adds a block there |
| **Take out** | the picked ones, when they are empty, unlocked and nobody else's. The last block stays |
| Isolated | what is placed outside is neither drawn nor picked. Ground, water and roads stay, darkened |
| Undo | takes back a name, a lock, and a block added or taken out |
| Saved | `label` and `locked` in `blocks["i,j"]` of the project's `world.json` |

Where people work on it together, and only then:

- Each block held is in its holder's colour on the map, with their name. The list has a group **Claimed**, and Properties says **Whose**.
- **Claim** takes the free ones among the picked blocks, **Let go** gives yours back. A right-click on a block, or **Change whose it is**, has the same choices as Share's page of blocks, by the same rules.
- A block somebody else holds is as a locked one, for the reason that they have it: it is not isolated, named, locked or taken out, and nothing in it is picked. One that is isolated when somebody claims it leaves isolation.
- Something new set down in it still asks its holder first, as before.

`node tools/editor/blockscheck.mjs` goes through all of it, with two people.

---

# Found while writing (not fixed)

From reading the code. None was tried in the running editor. Paths are under `src/editor` unless they start with `src`.

**Work can be lost, or it breaks**

1. `ui/PeopleLibrary.tsx:433`, `:37`, `:531`. Switching tabs keeps the card's number. Faces and hair go to 16, outfits only to 12 (`BODIES`). From Woman 5 to 8, or the last four women's hairstyles, a click on **Clothing** asks for an outfit that is not there and the
   editor should fail with "The library failed: …".
2. `ui/GraphEditor.tsx:693` (the list's click), `:350-365`. Opening another graph while the open one is not saved drops its changes with no question.
3. `ui/GraphEditor.tsx:631` (`fromJson`), `:619` (`fresh`), `:363`. Both mark the graph unsaved, then the reload of the list marks it saved again. So after pasting JSON, or making a new graph, Save reads as nothing to do until something is moved or
   changed on the canvas, and closing loses it.
4. `ui/GraphEditor.tsx:788-791`, `vendor/sculptor/state/bootstrap.ts:80`. In the Graphs tab, on **JSON**, while typing in any field or with no graph open, ⌘Z is not taken by Graphs and goes on to the city's undo: it takes back something in the city, and not the typing.
5. `ui/GraphEditor.tsx:776`. In the dock, a key without ⌘ is stopped inside the tab. The canvas listens for Delete on the whole page, past that point, so Delete seems never to reach it with the canvas in focus. Check in the running editor.

**Against the rule "Ctrl or ⌘ adds or takes out"**

6. `ui/VehiclesLibrary.tsx:1517-1541`, `:1026-1038`. ⌘-click on a triangle, piece, part, vertex or edge already selected does not take it out; only Alt does. The Wheel pick does it right. The swatches (`:2018`, `:2026`) and a piece's **Select** (`:2066`) only add as well.

**Not marked, or misleading**

7. `ui/VehiclesLibrary.tsx:255`. The tab is never marked unsaved, though closing asks. `ui/PeopleLibrary.tsx:160` and `ui/BlocksModal.tsx:27` the same, and those close without a word.
8. `ui/VehiclesLibrary.tsx:595`. Closing asks about any unsaved change in the whole world, not only the vehicles'.
9. `ui/VehiclesLibrary.tsx:168`. The "•" for an edited car looks for the edit letters k p w x g n d q only. Looks, panels, outlines, hinges, hands, wheel moves, cabin, finish, reflectors, headlights and "out of the game" are missed.
10. (Fixed 26 Dec 2026.) **I** isolates in the map too.
11. (Fixed 26 Dec 2026.) The key that closes the map is changed in Settings, under City blocks. The key that opens it is the City's own.
12. `ui/GraphEditor.tsx:273-283`. No graph has a kind (`for`), and following the selection is on at first. So Graphs opens empty whenever something is selected in the city.
13. `ui/PeopleLibrary.tsx:550`. On **Hair** the status bar still says "Drag to turn, wheel to come closer". That is not how the hair page works.
14. `src/npc/faces.ts:160` and `ui/PeopleLibrary.tsx:261`. **Tip lift** goes to -3, its hint says "down (towards -1)".

**Words that are wrong or out of date**

15. `ui/VehiclesLibrary.tsx:2335`. The Wheel button's tip says "a click selects every triangle of its part".
16. `ui/VehiclesLibrary.tsx:2386`. "the paint chosen at the bottom": the paint is in the options bar at the top, in View.
17. `ui/VehiclesLibrary.tsx:2672-2676`, `:2715-2719`. The help is of the old window: "Hide either panel with its button", "the Look panel under it", "Drag the line between Edit and Look".
18. `ui/VehiclesLibrary.tsx:2466`. The tip of **Add a vehicle** does not name .rar and .kmz, which it takes (`:2582`).
19. `modules/heroClothes.tsx:25`, `modules/characterRig.tsx:26`. "Size his clothes" and "Open the People window" say they open the People window; they open Adam.

**No name on it**

20. `ui/VehiclesLibrary.tsx:2438-2454`. Edit's picture buttons (all but **Pack preview**) have only a long tip: no short name and no label for a screen reader.
21. `ui/VehiclesLibrary.tsx:2413-2419`. The paint and the finish have no word beside them.
22. `ui/PeopleLibrary.tsx:520`. The hair's colour is labelled only **Colour**, beside Top and Bottom, which are colours too.

**Odd in use**

23. `ui/VehiclesLibrary.tsx:2480`. In View, a click on Orbit changes the tool that will be in hand in Edit, with nothing to show it.
24. `ui/PeopleLibrary.tsx:324-325`. Pressing a clothes swatch makes an undo step even when nothing is changed, and a right-click makes two.
25. `ui/GraphEditor.tsx:364`, `:610`. Saving a graph fits the whole graph in view again and lets the selection go.

**Dead code**

26. `ui/HumansLibrary.tsx:75`, `:203`, `:239`. The old People window is not drawn anywhere, with it `ui/peopleModes.tsx` and its rig and pose tools.
