# Adam: the people editor

This chapter covers Adam, the editor that makes people: how it is opened, everything on screen while it is in front,
every key, and what Save writes. It was written from the code on 26 Dec 2026, not from the running editor.

The frame itself (the top bar, how the toolbox folds and moves, dock groups, the list's place, Settings) has its own
chapter. Here you find only what Adam puts in each place. The tools of the part editor are the model editor's, in
`04-models.md`.

**Keys in this chapter.** `Ctrl/⌘` means ⌘ on a Mac and Ctrl elsewhere. `Alt` is Option on a Mac. Screen labels are in
**bold** and spelled as they appear.

**Words.** A *character* is one person. Its *DNA* is the text that holds all it is: age, sex, build, face, skin, eyes,
hair, clothes. A *bake* makes the body from the DNA. A *live* change is what you see while you drag. A *pin* holds a
value still.

Contents: [Opening](#opening-adam) · [Tab, unsaved state, closing](#the-tab-unsaved-changes-and-closing) ·
[Top bar](#top-bar) · [Options bar](#options-bar) · [Characters list](#characters-list) · [Toolbox](#toolbox) ·
[Camera and view](#camera-and-view) · [On the canvas](#on-the-canvas) · [Dock overview](#dock-overview) ·
[How a number row works](#how-a-number-row-works) · [Presets](#dock-presets) · [Character](#dock-character) ·
[Body](#dock-body) · [Head](#dock-head) · [Reference images](#reference-images) · [Expression](#dock-expression) ·
[Skin](#dock-skin) · [Eyes](#dock-eyes) · [Hair](#dock-hair) · [Body hair](#dock-body-hair) ·
[Wardrobe](#dock-wardrobe) · [Garment](#dock-garment) · [Part editor](#the-part-editor-edit-the-pieces) ·
[Rig](#dock-rig) · [Pose](#dock-pose) · [Anim](#dock-anim) · [Levels](#dock-levels) ·
[Animation bar](#animation-bar) · [Status bar](#status-bar) · [Keys](#keys) · [Mouse](#mouse) ·
[Right-click menus](#right-click-menus) · [Windows](#windows) · [Messages](#messages-and-disabled-states) ·
[What Save writes](#what-save-writes-and-where) · [Kept in the browser](#what-is-kept-in-the-browser) ·
[Found while writing](#found-while-writing-not-fixed)

---

## Opening Adam

![Adam](img/now-adam.jpg)

| Where you are | What to press |
|---|---|
| Top bar | **+** (New or open), then **People (Adam)** |
| City toolbox | **People (Adam)** |
| Find any tool | **People (Adam)** |
| Assets panel, section **Adam** | **Open Adam**. Above it: "(n) characters: parametric people, made in a window of their own." or "No characters yet: …" |
| Scene entities, under Street life, row **Adam** | Its Properties: "Adam's characters: (n, or none yet). Each is a DNA (age, sex, build, proportions, face); Save writes them to the world edits." and **Open Adam** |
| Properties of the character rig row | **Open the People window** |
| Properties of the main character's clothes row | **Size his clothes** |
| A script or the browser console | `window.__adamEditor.open()` and `.close()` |

- If Adam is already open, its tab comes to the front.
- While Adam is in front the game is held still. Behind another tab Adam takes no input and the game is let go.
- The tab stays while you play the game. The window itself is hidden then, and what only the view held is lost.
- The view says "Loading Adam…" first. If it fails: "Adam could not start: (reason)".
- The **Adam** row in the entities list cannot be deleted.
- Saved characters do not show in the game yet. The game reads nothing from them so far.

If no character has been saved, Adam opens on a new one, "Character 1". It is not kept until you change something.

How it first looks: Body in hand, **Parameters**; framing **Body**; lens 50 mm; Studio light; skin on; mesh off; orbit.

## The tab, unsaved changes and closing

The tab is called **Adam**. In the city editor its changes belong to the city's own undo history and Save. So Adam's
tab shows no unsaved dot of its own: look at the top bar's Save.

To close: `Esc` in the window, the tab's x, or a middle click on the tab. On the sandbox page there is a **Close** button.

If the editor has unsaved changes and the characters differ from when Adam opened, it asks:

> **Save the characters?** The characters have changed since the window opened, and the changes are not saved: the game
> starts with them as last saved.

| Button | What it does |
|---|---|
| **Save** | Saves the whole editor, then closes |
| **Close without saving** | Closes. The changes stay in the city's edits and its undo history. A later Save writes them |
| **Cancel** | Stays. `Esc` and a click outside do the same |

`Esc` shuts an open menu, drop-up, dialog or the help first. Only then does it close Adam. Shaping an outline on the
face does not hold `Esc`: it goes to closing.

## Top bar

| Control | What it does |
|---|---|
| Undo, Redo, **Save** | The city's own. Adam's changes are steps in the same history |
| **Save as…** (`Ctrl/⌘ Shift S`) | "The character as it is now under a new name; the one it came from goes back to as last saved". Off until a character is loaded |

On the sandbox page there is no editor top bar. A row shows the title **Adam**, undo and redo, **Save** (**Saved** when
there is nothing new), **Save as…** and **Close**.

## Options bar

From left to right: the tool's icon and name, the tool's own options, a hint line, then three controls that are always
there. The hint line can be switched off in Settings.

### Always at the right end

| Control | Choices | What it does |
|---|---|---|
| Framing (radio buttons) | **Face** (1), **Body** (2), **Far** (3), **Hands** (4), **Feet** (5) | Moves the camera to frame that part |
| Lens | 35, 50, 85, 100 mm. Default 50 | Changes the lens. The framing stays |
| Level | L0 Editor, L1 Close, L2 Near, L3 Middle, L4 Far (`Shift 0` to `Shift 4`) | Shows the person as the game draws them at that distance |

### Per tool

| Tool | Options | Hint |
|---|---|---|
| Presets | **Find a preset** box, "16 placeholders" | Click a face to start from it · the body stays |
| Parameters | **Find a parameter** box; **Changed only** (only values moved from default); a lock and n/32 (pins used, 32 at most) | Drag a value: the body follows as you drag · ⇧ ×10, Alt ×0.1 · 🔒 keeps it through randomise |
| Measurements | Units **cm** or **in**; **Solve to measurements** (off: "Pin a measurement first"); "n pinned" or "none pinned" | Type or drag a measurement: it is pinned, and the body solves to every pin |
| Transform | **Symmetry** (X), **Dots** (D) | Drag a feature's dot: it moves · ⇧ drag scales it · Alt drag turns it · X symmetry |
| Sculpt | **Symmetry** (X), **Dots** (D) | Drag a dot: the face follows as near as a real face can · X symmetry |
| Teeth & Eyeball | none | The head cut down the middle: the teeth and tongue inside, the eyeballs in their sockets (the hair hidden meanwhile) |
| Face blend | none | Press a region of the face and drag toward a slot: the region takes more of that preset |
| Expression | The preset's name, or Cycle, or Talk; **Idle life** switch; **Neutral**; "held to n%" on a child | Pick a preset and its intensity, set the ARKit shapes, or a viseme · I idle life · Space plays the cycle |
| Skin | The skin tone's colour, "n makeup layers" | Drag in the tone picker or a value: the skin follows as you drag · the release is one undo step |
| Eyes | The iris's name or colour, its pattern | Drag a value or pick a colour: the eyes follow as you drag · the release is one undo step |
| Hair | Colour, style name or "No hair", "growing…" while it works | Pick a style or drag a value: the hair regrows as you go (under a second) · a pick or a release is one undo step |
| Body hair | Colour, "n strands" or "none" | Drag a value: the body's hair regrows as you go · a region follows the age and sex until you set it · a release is one undo step |
| Wardrobe | The fit overlays (see [Fit](#fit)), "n worn" or "nothing worn" | Pick a garment for a slot: it is fitted to this body at once · a ring's drag shows as it goes · a change is one undo step |
| Rig | "(bone)'s weights", "skeleton" or "sweeping (bone)"; "limits at (age)" or off | Click a joint or a bone in the tree to pick it: its weights show on the body · its limits at this age show in the panel · Sweep moves it through its range |
| Pose | The bone, or "no bone picked"; the limits | Click a joint to pick its bone · drag a ring at it to turn it within its range · drag an IK goal (orange) or its pole (yellow) · drag elsewhere to orbit |
| Anim | none | Space plays or pauses · , and . step a frame · drag the timeline to scrub · the grid moves under the feet as the body would travel |
| Levels | "L(n) (name) · (n) triangles" | Shift 0–4 shows a level · drag a budget: the body is cut again as you go · Save makes the game's levels from it |

## Characters list

The list is titled **Characters**. It has a **Find a character** box at the top. A row shows the name and
"(age) y · ♀, ♂ or ⚥". The sign follows the Sex value: ♀ below 0.34, ♂ above 0.66, ⚥ between. A **+** dot marks a new
one: "New: kept on its first change". When nothing fits: "No character matches."

| On a row | What it does |
|---|---|
| Click | Opens that character |
| `Ctrl/⌘` click | Adds the row to those picked, or takes it out |
| `Shift` click | Picks the run of rows from the one open |
| Double click | Renames. `Enter` keeps, `Esc` cancels, 64 characters at most |
| Right click | The menu below |

| Button under the list | What it does |
|---|---|
| **New** | Opens [New character](#new-character) |
| **Duplicate** | A copy, named "(name) (copy)" |
| **Remove** | Takes the open character away. Undo brings it back. Off for one not kept yet |

Picking several rows only marks them. Duplicate and Remove act on one character.

### Right-click menu on a row

| Item | When it is off |
|---|---|
| **Open** | "This character is open" |
| **Rename** | |
| **Duplicate** | "Nothing to copy yet" |
| **Save as…** | |
| **Back to as last saved** | "Never saved: nothing to go back to", "No change since it was saved" |
| **New character…** | |
| **Remove (name)** | "Not kept yet: a new character is kept on its first change" |

## Toolbox

Picking a tool brings its dock tab to show. Bringing a mode's dock tab to show picks its tool. The tabs Presets,
Garment and Character do not change the tool.

| Group | Tool | Key | What it is for |
|---|---|---|---|
| 1 | **Presets** | | Starts the face from one of the pack's faces. The body stays |
| 2 | **Blend** | | Always off: "waits for the body presets" |
| 2 | **Parameters** | P | Age, sex, height, weight, muscle, fat, proportions, regional shape |
| 2 | **Measurements** | M | Real measurements in cm or inches |
| 3 | **Transform** | T | Moves, scales or turns a whole feature of the face |
| 3 | **Sculpt** | S | Drags single points of the face |
| 3 | **Teeth & Eyeball** | | Eyelashes and the teeth's shade, in a cut-open head |
| 3 | **Face blend** | | Mixes regions of the face from up to three presets |
| 3 | **Expression** | E | Expressions, face shapes, speech shapes |
| 4 | **Skin** | K | Tone, detail, marks, makeup |
| 4 | **Eyes** | Y | Iris, pupil, whites |
| 4 | **Hair** | G | Hair, brows, lashes, beard, hairline |
| 4 | **Body hair** | B | Hair by region of the body |
| 5 | **Wardrobe** | C | Clothes, shoes, jewellery, uniforms |
| 6 | **Rig** | R | Skeleton, weights, joint limits |
| 6 | **Pose** | J | Poses by hand |
| 6 | **Poses** | | Opens the poses menu, below. Off: "Adam is still loading" |
| 6 | **Anim** | A | Plays the clips |
| 7 | **Levels** | V | The person at each distance, and the triangles |
| 7 | **Export** | | Always off: "waits for Phase 10" |

**The poses menu.** It works in any mode and ticks the pose the body is in.

| Item | What it does |
|---|---|
| **At rest** | "As modelled: standing, the arms down" |
| **T pose** | "The arms straight out to the sides" |
| **A pose** | "The arms half way out" |
| **Saved** | The poses you named |
| **Reset pose** | Puts the A pose on |

The pose stays on the body in every mode. The Head tools show the body at rest while a pose moves the head.

## Camera and view

### Camera bar (top right of the view)

| Button | Key | What it does |
|---|---|---|
| **Orbit Camera** | O | The left button orbits |
| **Pan Camera** | H | The left button pans |
| **Frame the body again** | F | Frames the present framing again |
| **The body from the front** | Home or 0 | Framing Body, from the front |

### View gizmo

Click an end to look along it: **From the front**, **From the back**, **From their left**, **From their right**,
**From above**, **From below**. Its middle is "The body from the front". Drag it to turn the view.

### Age slider (top of the view)

It runs from 0 to 100. The first 50 years take 70% of its length. Stages are marked: Newborn 0, Toddler 2, Child 7,
Teen 14, Young adult 20, Adult 30, Middle age 45, Senior 65, Elder 85.

| Input | What it does |
|---|---|
| Drag or click | Sets the age. It snaps to a stage within 8 pixels |
| `Alt` while dragging | No snap |
| `Esc` while dragging | Puts the age back |
| Arrow keys, when focused | One year |
| `Shift` and an arrow | The next stage |
| `Page Up`, `Page Down` | Ten years |
| `Home`, `End` | 0 and 100 |

A release is one undo step. The slider is hidden in the **Face** framing, while points are on the head, and when
switched off in the status bar.

**The outfit notice.** When a new age changes the clothes, a note says "The outfit at (age)", which versions are worn,
any warnings, and "Kept in the outfit: the garments chosen come back with their age." It goes after 9 seconds, or with
**Close**.

## On the canvas

| What you see | When | How it works |
|---|---|---|
| Dots on the face | Transform, Sculpt, with **Dots** on | A press within 14 pixels takes a dot. White: as made. Cream: sculpted. Light orange: picked. Orange: in hand |
| Tinted face region | Face blend | Press a region and drag toward a slot |
| Three slots | Face blend | The presets to blend from |
| Reference pictures | Whenever some are shown | See [Reference images](#reference-images) |
| Points on the hairline, brows, beard, moustache, sideburns, ears | Hair, when you press an edit button | See [Hair](#dock-hair) |
| Coloured rings and a gizmo on a garment | Garment tab, a ring's gizmo button | Orange is the ring in hand. Cyan is its pair on the other side: click it to move the gizmo there |
| Coloured dots on a garment | Wardrobe **Make**, **Handles in the picture** on | Green a length, red a width, blue a height, yellow a collar's tip (down and across). The value shows by the pointer |
| Pins | Garment tab, **Physics** | Click the cloth to pin or free it |
| Gizmo on a shoe or a piece of jewellery | Their fit sections | Move, Turn, Stretch |
| Orange ring on the body | Status bar, **Dirt**, a stain in hand | A click puts the stain there |
| Skeleton, joints, turning rings | Rig, Pose, Anim | A click within 12 pixels of a joint picks its bone. Fingers are picked in the bone tree, not here |
| Orange goal, yellow pole | Pose, a limb on IK | Drag the goal to move the hand or foot. Drag the pole to swing the elbow or knee |

One bone is in hand at a time. `Shift` and `Ctrl/⌘` do nothing special when picking bones.

**Dragging in Transform**

| Gesture | On a feature's dot | On the eye's dots | On the ear's dots |
|---|---|---|---|
| Drag | Moves the feature | Corners: width. Lids: height. Middle: place | Moves the ear out, up or forward |
| `Shift` drag, up or down | Scales it | Scales it | Size |
| `Alt` drag | Turns it | Tilts it | Turns it |

**Dragging in Sculpt.** The point goes where you drop it, up to 30 mm each way. With Symmetry on, the other side
follows.

**A ring's gizmo.** Move, Turn (red tilts, green turns, blue rolls) and Stretch (red width, blue depth, green length
for a whole garment, yellow cube the size). A pair of rings shares width, depth, size and height. Place and turn are
each ring's own.

## Dock overview

| Group | Tabs | Shown first |
|---|---|---|
| 1 | **Presets**, **Wardrobe**, **Character** | Presets |
| 2 | **Body**, **Head**, **Expression**, **Skin**, **Eyes**, **Hair**, **Body hair**, **Garment**, **Rig**, **Pose**, **Anim**, **Levels** | Body |

Drag a panel group by the grip left of its title to reorder it. `Alt` and up or down moves a focused one. A double
click on a grip puts the order back. `Ctrl/⌘ Shift +` opens and `Ctrl/⌘ Shift −` shuts every group in the tab in use.

## How a number row works

| Input | What it does |
|---|---|
| Drag the field | Changes it live. The release is one undo step |
| Drag the label | Nudges it |
| Click and type | Sets it. Sums such as `12*2` work |
| Arrow keys | One step |
| `Shift` | Ten times the step |
| `Alt` | A tenth of the step |
| Reset button | "Reset to (default)". Off at the default |
| Pin button, where there is one | "Pin: keep it through randomise and blends". Again to let go |
| Chevron, where there is one | A list of presets. Arrows, `Home`, `End` and `Enter` pick, `Esc` closes |

In the tables below a range is "low to high (default)".

---

## Dock: Presets

Three tabs.

**People.** A grid of faces, "Preset 001" and on. A click starts the face from it. The body stays. It is one undo step.
When none fits the search: "No preset matches." Under the grid: "Placeholders made from random face controls, to build
the window with. The face library (licensed scans, Phase 4b) replaces them."

**Hair.** What is worn now, **By the age** and **None**, then groups **Hairstyles**, **Beards** and **Moustaches**
(from 15 years), and **Brows**. A click wears it.

**Clothing.** Ready outfits:

| Button | What it wears |
|---|---|
| **Casual** | A T-shirt, jeans or trousers, shoes |
| **Smart** | A long-sleeved shirt tucked in, trousers, shoes |
| **Outdoors** | Casual, with a hat and glasses |
| **Nothing** | Takes the clothes off |

The pieces are chosen from the library for this body's age and sex.

## Dock: Character

| Row | What it shows or does |
|---|---|
| **Name** | The name, 64 characters at most |
| **Row** | Where it is kept: `humans/(id)` |
| **Kept** | "Not yet: a new character is kept on its first change", or "In the world edits (settings.humans), on Save" |
| **Stature** | The height of the body as baked |
| **Face** | D, how far the face is from the average, and what is typical |
| **Pins · n** | Each pinned value with an x to let it go. A ruler marks a measurement. Empty: "Nothing pinned. The lock by a value keeps it through randomise; a measurement typed is pinned and solved to." |
| **The validator** | Only when it changed or refused something |
| **Duplicate** | A copy of this character |
| **Reset the body** | Age, sex, build, proportions, regional shape and measurement pins back to default. The face and the name stay |

## Dock: Body

The tab shows **Parameters** or **Measurements**, whichever tool is in hand.

### Parameters

**Macros**

| Control | Range (default) | What it does |
|---|---|---|
| **Age** | 0 to 100 years (30) | Face and body age together. Under 18 a plain base layer is always worn |
| **Sex** | 0 to 1 (0.5), step 0.05 | 0 female, 1 male, a blend between. **F** and **M** step toward either end |
| **Height** | cm, step 0.5 | The range follows the age and sex. Reset: "Reset to the average for the age and sex" |
| **Weight** | 0 to 1 (0.5) | Mass for the height |
| **Muscle** | 0 to 1 (0.5) | Muscle tone |
| **Body fat** | 0 to 1 (0.5) | Fat, apart from weight where it can be. It fills the face too |
| **Definition** | 0 to 1 (0) | 0 smooth, 1 ripped. None on a child |

**Age presets** (the chevron on Age): Newborn 0, Baby 1, Toddler 3, Child 6, Preteen 10, Teen 14, Young adult 22,
Adult 30, Middle-aged 45, Older adult 55, Senior 65, Elderly 80.

**Proportions.** Sections are shut at first. "· n" after a title counts the values moved. Every value is -1 to 1 (0).
Limb values act on both sides alike.

| Section | Controls |
|---|---|
| **Arms and hands** | Hand fingers diameter, Hand fingers distance, Hand fingers length, Hand scale, Hand shift, Forearm fat, Forearm muscle, Forearm scale depth, Forearm scale width, Forearm scale height, Upper arm fat, Upper arm muscle, Upper arm scale depth, Upper arm scale width, Upper arm scale height, Upper arm shoulder muscle |
| **Legs** | Leg valgus (knock knees or bow legs), Calf fat, Calf muscle, Calf scale depth, Calf scale width, Calf scale height, Calves height, Thigh fat, Thigh muscle, Thigh scale depth, Thigh scale width, Thigh scale height, Thighs height |
| **Feet** | Foot scale, Foot scale depth, Foot scale width, Foot scale height, Foot shift forward, Foot shift out, Foot shift up |
| **Torso** | Torso muscle lats, Torso muscle pectoral, Torso scale depth, Torso scale width, Torso scale height, Torso shift forward, Torso shift out, Torso shift up, Torso V shape |
| **Hips** | Hip scale depth, Hip scale width, Hip scale height, Hip shift forward, Hip shift out, Hip shift up, Hip waist |
| **Neck** | Neck back scale depth, Neck double, Neck scale depth, Neck scale width, Neck scale height, Neck shift forward, Neck shift out, Neck shift up |
| **Lengths and girths** | Ankle girth, Bust girth, Calf girth, Front chest distance, Hips girth, Knee girth, Forearm length, Calf height, Nape to waist distance, Neck girth, Neck height, Shoulder distance, Thigh girth, Underbust girth, Upper arm girth, Upper arm length, Thigh height, Waist girth, Waist to hip distance, Wrist girth |

**Regional shape**

| Section | Controls |
|---|---|
| **Body shapes**, 0 to 1 (0) | ♀: adrenal, apple, diamond, full hourglass, inverted triangle, lean column, liver, neat hourglass, ovary, rectangle, thyroid, triangle. ♂: adrenal, apple, gonadal, inverted triangle, lean column, liver, rectangle, thyroid, trapezoid, triangle |
| **Chest** | **Cup size** -1 to 1.6 (0), **Firmness** -1.5 to 1 (0), Breast distance, Breast point, Breast shift, **Fullness (low)** -1 to 2 (0), Nipple point, Nipple size. The rest are -1 to 1 |
| **Stomach**, -1 to 1 | Stomach navel out, Stomach navel up, Stomach pregnant, Stomach tone |
| **Buttocks and pelvis** | **Buttocks volume** -1 to 2 (0), Pelvis tone -1 to 1 |

### Measurements

Typing or dragging a value pins it. The body is then solved to every pin at once. "now x" shows when the body is more
than 0.5 cm off. The reset button is "Let the pin go". The step is 0.1 cm.

| Measurement | Range (cm) | Measurement | Range (cm) |
|---|---|---|---|
| **Height** | 40 to 230 | **Shoulders** | 10 to 70 |
| **Chest / bust** | 30 to 200 | **Neck** | 15 to 70 |
| **Waist** | 30 to 200 | **Head** | 30 to 70 |
| **Hips** | 30 to 200 | **Hand** | 5 to 25 |
| **Inseam** | 15 to 110 | **Foot** | 6 to 35 |
| **Arm** | 15 to 90 | | |

After a solve: "Solve ✓" or "Solve stopped", then how many are pinned, the worst miss, the steps and the values set.

## Dock: Head

Four tabs, one per tool: **Transform**, **Sculpt**, **Teeth & Eyeball**, **Face blend**. Coming in frames the face. If
another tool has the picture: "The picture is with another tool." and a button to take it back.

Every tab ends with two groups:

- **Identity** (shut at first): From the mean, Nearest source, Sculpt miss in mm. It warns when the face is "too near a
  source identity".
- **Reference images**: see [below](#reference-images).

### Transform

**Transform** has **Symmetry**, **Dots**, and each feature's place, scale and turn for left and right, with resets.

**Eye.** Two preset lists set both eyes. The rows below are for each side. **Reset the eyes** puts all back.

- **Shape**: Almond, Round, Hooded, Monolid, Upturned, Downturned, Deep-set, Protruding.
- **Spacing**: Close-set, Average, Wide-set.

| Row | Range (default) |
|---|---|
| **Eye Open** | -1 to 1 (0) |
| **Height** | 0.70 to 1.35 × (1) |
| **Width** | 0.75 to 1.25 × (1) |
| **Vertical position** | -5 to 6 mm (0) |
| **Spacing** | -4 to 5 mm (0) |
| **Angle** | -105 to 105° (0) |
| **Depth** | -3 to 3 mm (0) |
| **Lid fold**, **Inner fold** | -1 to 1 (0) |

**Ear**, per side, each -1 to 1 (0): **Size**, **Outwardness**, **Upper outwardness**, **Vertical position** (1 is
about 19 mm), **Forward** (1 is about 12 mm), **Turn**, **Lobe**. **Reset the ears**.

**Nose.** **Nose shapes**: As made, Straight, Broad, Flat, Button, Upturned, Aquiline (Roman), Nubian, Greek.

| Row | Range (default) | Row | Range (default) |
|---|---|---|---|
| **Height** | 0.8 to 1.2 × (1) | **Bridge** | -1 to 1 (0) |
| **Top width** | 0.8 to 1.3 × (1) | **Hump** | -1 to 1 (0) |
| **Bottom width** | 0.8 to 1.45 × (1) | **Tip lift** | -3 to 1 (0) |
| | | **Tip protrusion** | -1 to 1 (0) |

**Lips**

| Section | Rows and ranges (default) |
|---|---|
| **Lips** | Width 0.8 to 1.25 × (1); Fullness 0.7 to 1.6 × (1); Lips' line ±3 mm; Protrusion -4 to 6 mm; the colour strip; Opacity 0 to 1 (1) |
| **Gloss** | Gloss 0 to 1 (0.25); Sharpness 0 to 1 (0.5) |
| **Upper lip** | Fullness; Height ±1; Protrusion -3 to 4 mm |
| **Lower lip** | Fullness; Height ±1; Protrusion -4 to 3 mm |
| **Bite** | -1 to 1 (0). Buttons **Overbite** -0.5, **Normal** 0, **Underbite** 0.5 |
| **Philtrum** | Height -3 to 5 mm; Width -4 to 6 mm; Depth ±1 |
| **Cupid's bow** | Depth ±1 |
| **Corners** | Lift ±3 mm; Depth -1 to 3 mm |

The colour strip runs from pale pink to deep brown. Drag or click it. Left and right arrows step 0.05, with `Shift`
0.25. `Home` and `End` go to the ends. A double click gives the skin's own colour back. `Esc` cancels a drag. Lipstick is
under Skin, Makeup.

**Chin.** **Chin types**: Standard, Cleft, Double, Weak or receding, Protruding, Square, Round, Pointed, Long, Short,
Fleshy, Narrow, Wide, Crooked.

| Section | Rows and ranges (default) |
|---|---|
| **Jaw** | Jaw width 0.8 to 1.2 × (1); Jaw corners ±1 |
| **Chin** | Chin width 0.4 to 2.2 × (1); Chin height 0.6 to 1.5 × (1); Protrusion -10 to 8 mm; Pointed ±1; Crooked ±6 mm |

**Forehead**: Width ±1, Height ±1 (1 is about 17 mm). **Fat**: Face ±1, Cheeks ±1. Each group has its own reset.

### Sculpt

| Control | What it does |
|---|---|
| **Symmetry**, **Dots** | As in the options bar |
| **Asymmetry** | 0 to 1 (0). A natural unevenness |
| The landmark's note | Tells what the point under the pointer is |
| **Moved · n** | Each moved point and how far in mm, with an x to put it back |
| **Reset the sculpt** | Every point back |

Empty: "Nothing sculpted. Drag a dot on the face."

### Teeth & Eyeball

The head is cut down the middle and the hair hidden. **Eyelashes**: 01, 02, 03, 04 or **None**. **Teeth**: **Shade**
0 to 1. There are no teeth before half a year.

### Face blend

**Slots** are three lists: **Empty** or a preset. **Regions** are Brow, Eyes, Nose, Cheeks, Mouth, Jaw, Chin, Ears. Each
shows its mix in percent, or "as the face", with a reset. To blend, press a region on the face and drag toward a slot.

## Reference images

Pictures to work from. They are never part of the character and never reach the game.

**Bringing them in**: **Import…** (several at once), drop files on the view (this switches to Head), or paste while the
Head panel shows. PNG, JPEG, WebP, GIF and AVIF work. Anything over 2048 pixels is made smaller. A new picture takes a
place not yet used: front, left, then right. It starts at 85% opacity and twice the face's height.

**The list**

| Input | What it does |
|---|---|
| Click a row | Picks it, or lets it go |
| Drag a row | Changes the order |
| Double click | Renames, 60 characters at most |
| Eye, lock, delete buttons | Show or hide, lock in place, delete. After a delete: "“(name)” deleted." with **Restore** |
| **Show all**, **Hide all** | All at once |

**Settings of the picked picture**

| Section | Controls |
|---|---|
| **Place · (name)** | **Front**, **Left side**, **Right side**, **Screen**; **Behind the head** or **Over the head**; **Look at it**, **Flip**, **Up**, **Down**, **Place it again** |
| **Align to the face** | **Marks**: Eye centres, Inner eye corners, Outer eye corners (front and screen only), Nasion and chin, Nasion and menton. **Align to the face**, then click the two marks on the picture in either order. **Cancel (Esc)**, **Re-align** |
| **Transform** | Opacity 0 to 100% (85); Size 1 to 300 cm, or 1 to 400% on the screen; Across and Up ±60 cm, or ±150%; Turn ±180°; Auto-fade |
| **Look** | Greyscale; Brightness ±100%; Contrast ±100% |

**On the view**, for a picked picture that is not locked: drag moves, `Shift` drag scales, `Alt` drag turns. Where a
picture is behind the head, a press on the body goes to the body. With Pan in hand or `L` held, the picture is left alone.

There is no undo for pictures except **Restore**.

## Dock: Expression

Expressions are for looking. They are not saved in the character. Three tabs, all added together:

| Tab | Controls |
|---|---|
| **Presets** | Neutral, Smile, Happy, Sad, Angry, Fear, Surprise, Disgust, Contempt, Pain, Effort, Sleepy. **Intensity** 0 to 1 (1) |
| **ARKit** | 52 sliders, 0 to 1, under Brows, Eyes, Cheeks and nose, Jaw, Mouth, Tongue. **Reset the shapes** clears these alone |
| **Visemes** | sil, PP, FF, TH, DD, kk, CH, SS, nn, RR, aa, E, ih, oh, ou. **Strength** 0 to 1 (1) |

Each tab ends with **Life** (**Idle life**, and **Cycle** or **Talk**) and **On show** (shut at first: what is on the
face now). A child's expressions are held back by age, and a note says so.

## Dock: Skin

### Tone

| Control | Range (default) | What it does |
|---|---|---|
| Colour pad | | Melanin across, hemoglobin up. Arrow keys 1%, with `Shift` 10% |
| **Melanin**, **Hemoglobin**, **Pheomelanin** | 0 to 100% (50) | Dark pigment, blood, red pigment |
| **Uneven tone** | on | The face's natural patches |
| **Cheek**, **Body** | | The colours that come out |

**Sample a colour** (shut at first): **Picture…** opens a picture, and a click takes the average of 7 × 7 pixels.
**From screen** shows only where the browser can do it. It sets the nearest tone, and shows **Picked**, **Reached** and
the difference (ΔE).

### Detail

| Control | Range (default) |
|---|---|
| **Roughness** | 0 to 100 (50) |
| **Age detail** | 0 to 100 (50) |
| **Wrinkles** | 0 to 100. Follows the age until set |
| **Pores** | 0 to 200 (100) |
| **Pore size** | 25 to 400 (100) |
| **Detail** | 0 to 200 (100) |
| **Detail brightness** | -100 to 100 (0) |
| **Subsurface** | 0 to 300 (100) |

**Reset the surface** puts the last five back.

### Marks

**Freckles** 0 to 100 (0). **Moles** and **Blemishes** each have **Density** and **Seed**. The dice gives other ones at the
same density. **Age spots** show from 45 years.

### Makeup

**Foundation**, **Blush**, **Eyeshadow**, **Liner**, **Lips**. Each has **Amount** 0 to 100 (0), a **Colour** and
swatches. Picking a colour while the amount is 0 sets it to 60%. **Clear the makeup** takes it all off.

## Dock: Eyes

Coming in frames the eyes. **Look at the eyes** frames them again.

| Control | Choices or range (default) |
|---|---|
| **Colour** | Dark brown, Brown, Amber, Hazel, Green, Blue, Grey, or any colour |
| Pattern | **Default**, **Fine** (silky fibres), **Crypts** (deep pits), **Furrowed** (rings), **Central** (an amber ring round the pupil) |
| **Pupil** | 0 to 100% (50) |
| **Limbal ring** | 0 to 100% (50) |
| Sclera **Tint** | 0 to 100% (0). Yellows the white and brings up its veins |

From 55 years a grey ring shows by itself round the iris.

## Dock: Hair

Five tabs: **Style**, **Colour**, **Face**, **Hairline**, **Look**.

### Style

The first line says what is worn. **Reset this style's settings** puts every group below back.

| Group | Controls |
|---|---|
| **Fade** | **Type**: None, Taper (sideburns and nape), Low fade, Mid fade, High fade, Low skin fade, Mid skin fade, High skin fade, Drop fade, Burst fade, Shadow fade, Undercut (disconnected). Height -10 to 80 mm; Blend 3 to 90 mm; Drop, Burst 0 to 1; Bottom length 0 to 6 mm; Top length 1 to 25 mm; Connect 0 to 50 mm; Gradient 0.4 to 2.5. All off while the type is None |
| **Texture** | **Strand type**: Type 1 · straight, Type 2 · wavy, Type 3 · curly, Type 4A · coily, Type 4C · kinky. Curl 0 to 1; Curl size 3 to 50 mm; Frizz; Clumping 0 to 1; Relaxed 0 to 200%; Softness 0 to 1 |
| **Length & volume** | Length 0.4 to 2 ×; Volume 0.2 to 2.5 ×; Fullness 0.4 to 2 ×; Hold 0.25 to 3 × |
| **Cornrows & braids** | Rows 2 to 24; Spacing 9 to 40 mm; Braid size 4 to 34 mm; Height 0.3 to 1; Weave 18 to 90; Tail 0 to 250 mm; Base hair length 0.15 to 1 ×; Base hair waviness 0 to 1 |
| **Sections & roots** | Parting: Box, Brick, Diamond, Freeform. Section size 9 to 45 mm; Part line 0 to 4 mm |
| **Start point** | Left ↔ right ±60 mm; Back ↔ front -70 to 90 mm |
| **Part** | None, Right, Middle, Left. Position ±65 mm; Angle ±45°; Length 0 to 180 mm; Hard part 0 to 5 mm; Zig-zag 0 to 12 mm; Comb away 0 to 1 |
| **Library** | **By the age**, **None**, **Find a style**, then sections Male, Female and Children. "No style matches…" has **Clear the search** |

By the age: a newborn's down, a toddler's curls or wisps, and nothing from four years until you pick a style. Some groups
show only for styles that use them.

### Colour

| Control | Choices or range (default) |
|---|---|
| **From the skin and age** | The default. Any pick below replaces it |
| Swatches | Jet black, Dark brown, Ash brown, Chestnut, Light brown, Dark blonde, Golden blonde, Platinum, Auburn, Ginger, Salt & pepper, Silver |
| **Melanin**, **Redness**, **Grey** | 0 to 100% |
| **Shine** | 0 to 100% |
| **Scalp shade** | (0) |
| **Dye** | None, The tips, The top, All of it |
| Dye swatches | Blonde, Platinum, Honey, Copper, Burgundy, Red, Blue, Purple, Pink, Green, or any colour |
| **Reach** | 5 to 100%. Off for All of it |
| **Brows, lashes, beard and sideburns** | **Take the hair's colour**, or a colour each. "=" is the hair's colour |

### Face

Sections in this order.

**Brows.** Styles: Natural, Thick, Thin, High arch, Straight, Bold & long, Angled, Close set, One slit, Two slits,
Sparse, None ("No brows: shaved off").

| Part | Controls |
|---|---|
| Hair | Strand length 0 to 14 mm; **Coiled (nappy)**; Curl 0 to 1; Curl size 1.5 to 12 mm (off when not coiled); Frizz; Relaxed; Brushed up; Density |
| Shape | **Edit outline on the face** and **Done editing outline**; **Symmetric**; **Show hair while editing**; **Reset outline points**; Position -12 to 8 mm; Thickness 2 to 9 mm; Inner height 0.4 to 2 ×; Arch 0 to 12 mm; Length 30 to 60 mm; Tilt ±15°; Spacing 8 to 44 mm; Tail drop 0 to 9 mm; Slits 0 to 3 |
| Ends | Inner angle ±65°; Inner round; Inner fade; Tail fade, 0 to 1 |
| Slits in | **Both**, **Left**, **Right**. Off: "Set the number of slits first" |

**Eyelashes.** **Lashes** on or off; Upper 0 to 14 mm; Lower 0 to 9 mm; Curl; Density 0 to 1.

**Moustache** (from 15 years). Style: "The beard's own", None, or

- Natural: Stubble, Natural, Chevron, Lampshade, Walrus, Painter's brush, Toothbrush, Pyramid, Parted, Heavy
- Thin: Pencil, Parted pencil
- Handlebar: Handlebar, Petite handlebar, English, Hungarian, Dalí, Fu Manchu
- Hybrid: Horseshoe, Zappa, Imperial, Beardstache, Joined to beard, Downturned

Strand length 0 to 30 mm; Coiled; Curl; Curl size; Frizz; Relaxed; Density 0.1 to 1; Fullness; Clumping. Shape: outline
editing as for the brows; Thickness 0.15 to 1; Width -18 to 16 mm; Droop 0 to 40; Ends turned up 0 to 24; Above the lip
0 to 6; Combed down 0 to 1; Gap under nose 0 to 8.

**Beard** (from 15 years). **No beard**, "None (clean shaven)", or

- Stubble & short: Five o'clock shadow, Stubble, Heavy stubble, Patchy, Short boxed, Lined-up beard, Faded beard, Beardstache
- Full beards: Corporate beard, Full beard, Tapered beard, Big beard, Ducktail, French fork, Garibaldi, Old Dutch, Shenandoah
- Goatees & chin: Goatee, Circle beard, Extended goatee, Pointed chin, Balbo, Anchor, Royale, Chin puff, Soul patch
- Jaw & cheeks: Chinstrap, Brett, Chin curtain, Mutton chops, Friendly mutton chops, Imperial

| Part | Controls |
|---|---|
| Hair | Strand length 0 to 60 mm; Length at the sides 0 to 1; Coiled (nappy), for the beard and moustache together; Curl; Curl size; Frizz; Relaxed; Density; Fullness; Clumping; Patchiness |
| Shape | Outline editing; Cheek line; Neckline; Cheeks & jaw; Chin 0 to 1; Chin width 6 to 45 mm; Along the jaw; Soul patch; Edge softness 0.8 to 10 mm; **Joins the sideburns**; Chin shape: Rounded, Pointed, Forked, Squared |
| Fade | Fade height 0 to 50; Fades from 0 to 6; Neck taper 0 to 30 mm |

**Sideburns.** Styles: Classic, None, Short, Long, Pointed, Slim, Wide, Faded, To the jaw. Edited ones read Custom.
Strand length 0 to 30 mm; Coiled; Curl; Frizz; Relaxed; Density; **Edit points on the head** (three blue points); Length 0 to
110; Width 4 to 45; Taper ±1; Bottom angle ±50°; Fade out 0 to 40. Without a hairstyle: "The sideburns are the
hairstyle's: pick a style first."

Each section has its own reset.

### Editing points on the face or head

This is the same for the hairline and for the brows', beard's and moustache's outlines.

| Input | What it does |
|---|---|
| Drag a point | Moves the line there |
| `Shift` click the face or head | Adds a point |
| `Alt` click a point | Takes it out |
| Double click a point | Makes it a sharp corner, or smooth again |

The face's hair hides meanwhile, unless **Show hair while editing** is on.

### Hairline

| Control | Choices or range |
|---|---|
| Hairline | Yours: Custom. Natural: Natural, Juvenile (low, rounded), Mature (temple recession), Receding, Widow's peak. Barbered: Lineup (square), Lineup (rounded corners), Lineup with a point. " *" marks an edited one |
| **Edit points on the head**, **Done editing points** | Puts the points on the head |
| **Symmetric** | Both sides alike |
| **Save as custom** | Keeps yours. "(replaces yours)" when there is one already |
| **Forehead height** | ±20 mm |
| **Temple recession** | -12 to 30 mm |
| **Widow's peak** | 0 to 20 mm |
| **Nape height** | ±25 mm |
| **Edge softness** | 1 to 25 mm |
| **Irregularity** | 0 to 4 mm |
| **Show the hairline on the head**, **Hide the hair** | View only |
| **Reset hairline** | Back to the pick |

**Ears** (shut at first) sets the zone the hair keeps clear of. **Place ears on the head**, then drag the blue handle or
click the side of the head, then **Done placing ears**. Zone height 15 to 50 mm; Zone width 10 to 40 mm; Tilt ±35°;
Height on head ±40 mm; Front ↔ back ±40 mm; **Reset ears**.

### Look

**Hair answers to gravity**, a note on the wind, and the view:

| View | What it shows |
|---|---|
| **Beauty** | The hair as it looks |
| **Alpha** | Where the cards are solid |
| **Root → tip** | Dark at the root |
| **Strand ID** | Each strand by its number |
| **Flow** | The strands' direction in the card |
| **Occlusion** | The baked shade |
| **Tangent** | The strands' direction as colour |
| **Cards** | The cards with their outlines |

## Dock: Body hair

The first line reads "By the age and sex", "n regions set" or "Vellus alone", with the strands and the time.
Looks for all regions at once: **By the age**, **Smooth**, **Light**, **Hairy**.

| Tab | Regions |
|---|---|
| **Torso** | Chest, Abdomen, Back, Shoulders |
| **Limbs** | Upper arms, Forearms, Legs |
| **Hands, feet** | Hands, Feet |

Each region has **Density** 0 to 100%, **Length** 0 to 100% ("Now n mm at its longest") and **Direction** ±90°. The
title reads "· by the age" until you set one. **By the age and sex** gives a region back. Notes show under 15 and under 18.

## Dock: Wardrobe

Five tabs: **Outfit**, **Make**, **Import**, **Jewellery**, **Uniforms**. The [Garment](#dock-garment) tab shows the
settings of what is in hand here.

### Outfit

A status line says "Loading the wardrobe…", "Fitting…", "n garments fitted to this body in n ms" or "Nothing worn: pick a
garment for a slot". Then one row a layer, shut at first. Its head shows what is worn, or "nothing worn". Pressing a row
picks the layer and shows its settings in the Garment tab.

| Layer | What goes there |
|---|---|
| **Base** | Next to the skin. It has a **Pants** switch. Under 18: "Base layer · always worn under 18", and it cannot be taken off |
| **Inner** | Shirts, T-shirts, trousers, shorts |
| **Mid** | A jumper, a waistcoat |
| **Outer** | A jacket, a coat |
| **Feet** | Shoes, sandals, boots. The heel sets the ankle |
| **Head** | A cap, a hat. The hair inside it is hidden |
| **Face** | Glasses |

Where a layer takes two, there is a **Top** and a **Bottom** list. A list has a search and **None**, then Long sleeves,
Short sleeves, Sleeveless, Dresses, One-pieces, Trousers, Shorts, Skirts, Base tops, Base bottoms, Shoes, Hats, Glasses,
Variants, Uniforms. A garment that did not pass its fit check reads "QA fail" or "QA warn". When nothing fits the search:
"No garment matches".

**Take off everything** leaves the base layer (under 18) or the pants.

### Make

Makes a garment from a recipe, on this body.

| Control | What it does |
|---|---|
| **Recipe** | "Start from…": Saved, Tops, Trousers and shorts, Skirts, Dresses, One-pieces, Variants. Only what this body may wear |
| **Block** | "A block…": Bodice, Trouser, Skirt, Dress, Onesie. Starts from a plain one |
| In hand | A link to the garment's settings in the Garment tab |
| **Name** and **Save to the Outfit list** | Keeps it and packs it for its ages. Then it is in the Outfit lists. **Save again** replaces it |
| **Copy recipe** | The recipe as text, to the clipboard |
| **Take it off** | Lets it go |

Leaving this tab takes the garment off the body. The recipe stays in hand, and it is made again when you come back.
Saving needs the dev server: "the sandbox has no /__bespoke: start Adam with npm run dev (tools/sandbox-server.mjs)".

### Import

Brings in a garment from a file. The steps, in order:

1. **Drop** or **Choose a file…**: "Drop a garment here: GLB, glTF, OBJ (with its .mtl and textures), or a zip".
2. **What it is**: Name, Model, Category (**Suggest from what it covers**), Ages, Fit, **Tucked in by default**,
   Licence, Author, Source, Link. Licence, author and source must be filled in, or it stops with "Every garment names its
   source, its author and its licence (I8): the package is refused without them".
3. **Detect** (or **Detect again**). **Read and aligned** then shows Frame, Aligned and Cloth.
4. **Structure**: Category, Openings, Unnamed loops, Rigid groups. The paint view has **Orbit**, **Rigid**, **Cloth**, a
   group list with **New group**, and a radius 0.5 to 6 cm (1.5).
5. **Compute the levels** (or **Compute again**).
6. **Try on** (or **Try on again**). **Try-on QA** gives PASS, WARN or FAIL with the poses and numbers.
7. **Package**, or **Package with its report** when the check failed.
8. **Wear it**.

It is written to `public/data/v1/npc/garments/imported/(name)`.

### Jewellery

**Both sides** (on) puts the same piece on the other side too.

| Group | Places |
|---|---|
| **Ears** | Left lobe, Right lobe, Left upper ear, Right upper ear |
| **Face** | Left nostril, Right nostril, Septum, Left brow, Right brow, Lower lip |
| **Neck** | Neck |
| **Wrists** | Left wrist, Right wrist |
| **Left hand**, **Right hand** | One for each finger |
| **Body** | Navel |

Each place offers None and its pieces, by Rings, Bracelets, Earrings, Studs, Chains and Piercings. A worn piece has:

| Control | Choices or range |
|---|---|
| **Metal** | As made, Yellow gold, White gold, Rose gold, Silver, Steel, Black, or any colour |
| **Stones** | As made, Diamond, Ruby, Emerald, Sapphire, Amethyst, Onyx, or any colour |
| **Size** | 0.5 to 2 × (1) |
| Moves | Along or Across, Up, Out: ±20 mm |
| Turns | Round or Tilt, Turn, Spin: ±180° |
| **As fitted** | Moves and turns back |

**Fit for everyone** changes how the piece sits on every person. It has a gizmo (Move, Turn, Size), Size 0.3 to 3 ×, moves
±30 mm, turns ±180°, **As coded**, **As saved** and **Save**. The gizmo is off on a right side: "The gizmo stands on the
left one: wear the same piece there". **Take off all the jewellery** clears it.

### Uniforms

| Uniform | Colours | Styles |
|---|---|---|
| **Ghana Police Service** (adult) | Navy, Black, Camo | Field, Office, Field, worn out, Office, worn out, Buttoned, Buttoned, worn out, Concealed, Concealed, worn out |
| **Ghana Railway** (adult) | Royal blue | Flagman, Platform |

"Worn out" means the shirt hangs outside the trousers. **Round neck under the shirt** adds the undershirt (police). A style
that cannot be worn is off and says why: "Not made in (colour)", "Not in the library yet: …", "Made for adult, not (age)".
A click puts the whole uniform on in place of the outfit. **Edit the pieces** opens the
[part editor](#the-part-editor-edit-the-pieces).

## Dock: Garment

Four tabs. **Outfit settings** is on while Outfit or Uniforms is in hand. **Garment** is on while Make is in hand. **Fit**
and **Physics** are always on.

### Outfit settings

A section a layer, a group a garment.

| Part | Controls |
|---|---|
| **Cut** | Which line and age it is cut for |
| **Colours** | A count of 1 to 4, a picker each, **As made** |
| **Print** | Where: Front, Back, Left sleeve, Right sleeve, Left shoulder, Right shoulder. What: None, Stripes, Ring, Star, Wave, Check, Diamond, or **Image…**. Across ±25 cm (a sleeve ±10); Up ±40 cm (a sleeve -30 to 10); Size 2 to 50 cm (a sleeve to 25); Turn ±180°; Opacity 0 to 100%; Print colour |
| **Fabric** | **Change** opens a picker with **Find a fabric**, by group: Shirting and cotton, Denim and twill, Jersey and knits, Fleece and sweats, Wool and suiting, Satin, crepe and velvet, Corduroy, pile and fur, Patterned, Canvas and rough weaves, Leather, Quilted. Its colours ("Its own colours", **As made**), **Weave size** 0.2 to 3 (1), **Fabric as made** |
| **Tucked in** | A top into its bottom |
| **Edit in Make** | For a garment made here |
| **Walk in it** | Plays the walk |

**Rings** reshape a garment at its openings: **Whole garment**, **Neck**, **Hem**, **Cuffs**, **Sleeve ends**,
**Armholes**, **Waist**, **Leg openings**, **Entry** (a shoe), **Rim** (a hat), **Collars**. Only those it has are listed.

| Ring value | Range |
|---|---|
| **Width**, **Depth**, **Size** | 50 to 200% |
| **Height** | ±15 cm |
| **Length** (whole garment only) | 70 to 130% |
| **Across**, **Forward** | ±10 cm |
| **Tilt**, **Turn**, **Roll** | ±90° |

The three gizmo buttons are **Move (M)**, **Turn (R)** and **Stretch (S)**. They put the ring's gizmo on the body. The
letters are the city editor's: in Adam those keys pick tools instead. **As fitted** puts a ring back.

**Shoe fit** (shoes that are placed models). A fit is kept at ages 14, 20, 30, 45, 65 and 85. A • marks one set by hand.

| Value | Range | Value | Range |
|---|---|---|---|
| Size | 0.8 to 1.8 × | Pitch | ±60° |
| Width, Height, Length | 70 to 140% | Yaw, Roll | ±30° |
| Across | ±40 mm | Foot pitch | 0 to 60° |
| Up | -40 to 60 mm | Lift | 0 to 200 mm |
| Along | -80 to 40 mm | Toe squeeze | 0 to 50% |

**Auto fit** works it out again. **As saved** goes back. **Save** writes it for every person who wears the shoe.

### Fit

| Control | What it does |
|---|---|
| Overlays | **Materials**, **Strain** (the stretch) or **Rigid** (parts that do not bend); **Penetration dots**; **Hidden regions** |
| **Drape the clothes** | **Drape all**, or **As fitted**. The cloth is hung once |
| Per garment | **Fall** 0 to 100%; **Room** -20 to 60 mm; **Softness** 0 to 1; **As fitted** |
| Numbers | Inside the skin, Strain past 0.5 and 0.25, Rigid RMS, Deepest. "· over a gate" marks a bad one |

### Physics

**Cloth physics** (off at first) makes the clothes move as cloth. **Drape again** hangs them afresh.

| Control | What it does |
|---|---|
| **Pins** | **Off**, **Pin**, **Unpin**. A click on the cloth is one undo step. Hold `Alt`, `Ctrl` or `⌘` to turn the view instead |
| **Pin size** | 1 to 15 cm (4). `[` smaller, `]` larger |
| **Show pins** | View only |
| **Stiffness** | 0 to 1 |
| **Weight** | 40 to 800 g/m² |
| **Wrinkles** | 0 to 2 |
| **As made** | Those three back |
| **Carried** | What holds it up: At its neckline or waist, Where it rests on the body, Pins by hand. **Clear pins**, **As saved** |

### Garment (the one being made)

With nothing in hand: "Take a block or a recipe in hand in the Wardrobe's Make section: its shape, parts, cloth and drape
are edited here."

**(Block): the shape.** **Handles in the picture** (on), **Line** (men's, women's, unisex), then the block's own values. A
number's change is made after 0.3 seconds at rest. A value shows only where it applies. Lengths here are in metres.

| Block | Values |
|---|---|
| **Bodice** | Neck (Crew, V, Scoop, Open V (no collar), One shoulder, or a collar), Shoulder, Sleeve (none, short, long), Sleeve length -0.12 to 0.15, Sleeve width -0.01 to 0.04, Sleeve end -0.01 to 0.05, Sleeve hem 0 to 0.019, Hem (crop, waist, past waist, hip), Hem length 0 to 0.12, Hem shape (straight, curved, shirttail), Back (closed, bare), Straps, Armhole (regular, deep), Cut (straight, shaped, boxy), Ease (fitted, regular, loose), Worn (in, out), Layer |
| **Trouser** | Length (booty, above knee, knee, three quarter, full), Leg length 0 to 0.25, Leg (slim, straight, wide), Ease, Rise, Waist height -0.3 to 0.06, Waist size -0.05 to 0.2, Crotch, Waist (band, elastic), Vents |
| **Skirt** | Fit (Regular, Bodycon), Length, Hem length -0.15 to 0.3, Flare 0 to 1 (0.3), Slit, Slit height 0 to 0.9, Waist height -0.1 to 0.06, Waist size -0.08 to 0.25 |
| **Dress** | Fit (Loose, Pencil, Bodycon), Length (Hip (booty), knee, full), Hem length -0.15 to 0.3, Neck, Shoulder, Back, Straps, Flare 0 to 1, Slit, Slit height 0 to 0.9, Waist height -0.1 to 0.08, Waist size -0.13 to 0.25 |
| **Onesie** | Sleeve, Legs, Ease |

**The collar** (its own group when there is one). Kinds: Point, Semi-spread, Spread, Cutaway, Club (round), Button-down,
Polo, Band (mandarin), Camp, Blouse. Stand at the front 1.5 to 4.5 cm; stand at the back 2 to 5.5; point length 4 to 12;
spread 5 to 20; tie space 0 to 3; roll 0 to 1.5; **Point rounding** 0 to 1; Open at the neck; Buttons on the points;
**As the style**.

**Parts.** A check box each, by block: Placket, Cuffs, Pocket, Waistband, Belt loops, Fly and its flap, Drawstring, Snaps,
Zip, Hood, Hem band, Neck band, Armholes bound and others. **Front pockets**, **Back pockets** and **Cargo pockets** are
lists. Some have a style (Placket full or short, Cuff shirt or rib, Pocket chest or kangaroo, Zip full or half). Sizes:
**Placket width** 2 to 4.5 cm, **Placket length** 8 to 24 cm, **Buttons** 1 to 5, **Button spacing** 6 to 12 cm, **Cuff
height** 3 to 12 cm. A part can have its own colour and fabric.

**Cloth.** Fabric, colours, **Weave size** 0.2 to 3, Colour or Tint, Buttons, **Weave** (Woven, Knit, Stretch).

**Colour blocks**, four at most. Region: **Above a line**, **Below a line**, **Side panels**. On: **Body and sleeves**,
**The body**, **The sleeves**. A line has Height 0 to 100% and Tilt ±100%. Side panels have Width 2 to 100%, From and To
0 to 100%.

**Drape and motion.** The drape, **Cloth in motion**, **Walk in it**. **Save** is the same as in Make.

## The part editor (Edit the pieces)

This is the model editor lent a garment that has a hand-made copy: today the police shirts and trousers. It opens in a tab
of its own, on the garment worn, or on the first one if none is worn. Its toolbox, gizmo, right-click menu, Edit tab,
undo and Save are the model editor's (`04-models.md`). Each piece is an object: the cloth, pockets, flaps, zips,
buttons. It adds five dock tabs.

**Garment**

| Control | What it does |
|---|---|
| **Garment** | Which garment |
| **Men's**, **Women's** | Which cut |
| **Pose** | "(rest) (what is saved)" or a pose. Edits made in a pose are saved as cut |
| **The human** | Shows the body under it |
| **Carry to the other line** (on) | A save makes the same changes on the other cut |
| **Save** | Writes your edits (`Ctrl/⌘ S`) |
| **Save and try on** | Saves, then packs it and checks its fit. Wear it from Uniforms to see it |
| **Put back the export** | Takes your edits of this cut away, after asking. They are kept in `.cache/partedit` |
| **Keys** | A short list for the key set in hand, Clay's or Blender's |

Changing garment with unsaved work asks "This garment has changes that are not saved. Leave them?".

**Fabric**. **Of** picks whose fabric: the garment, all pieces of a kind, or the selected piece. Then the fabric, its
colours, **Colour**, **Size** 0.1 to 4 (1), **Turn** ±180° with quick buttons 0°, 45°, 90° and -45°, **Move** across and up
in cm, and **Put back as made**. A kind of piece has no Turn or Move.

**Stitches**. **Sew the selected edges** makes a line of stitching. **Sew (name)** does it from objects made of lines. Each
line has a pick dot, a name, a stitch and an x. A piece's outline can be **As made**, **Not stitched**, or a stitch: Single,
fine; Single, heavy; Twin, fine; Twin, heavy; Twin, wide; Double twin (jeans); Cover stitch.

**Paths**. For the piece in hand: **Its outline** selects its edges; **Lay on the cloth** drops it onto the cloth with a
**Gap** of 0 to 20 mm (1); **Mirror of (name)** makes it the mirror of its other side. **The cloth's openings** selects one.

**Reference**. The Blender model's renders. A click enlarges one. **Every render** shows all of them, not only this style's.
They are read from an external disk, and the tab says so when it is not there.

## Dock: Rig

**Bones.** A tree with the fingers folded at the hands. A click picks a bone, another lets it go. **Weights on the body**
(on) colours how much each part follows it, from grey through blue and green to red.

| Group | Controls |
|---|---|
| **Skeleton** | **Show the skeleton** (on). Rows Full rig and Skinning. **Skin**: Full rig, correctives (default), Full rig, Dual quaternions, Street (18 bones) |
| **Joint limits at (age)** | **Bone**, its range on X, Y and Z, **Limits on** (on), and the ranges measured for this age: shoulder, elbow, hip, knee, ankle, forearm |
| **Range of motion** | **Axis**, **Sweep** or **Stop**. Moves the bone from its low limit to its high and back every 4 seconds |

## Dock: Pose

A pose is not part of the character unless you save it by name. Turning a bone is not an undo step. Saving or removing a
named pose is.

| Group | Controls |
|---|---|
| **Start from** | **Rest**, **T pose**, **A pose**. This also puts limbs back on FK |
| **Bone** | The tree of 18, three turns in steps of 0.5°, **Limits on** |
| **IK and FK** | Left arm, Right arm, Left leg, Right leg: **FK** or **IK**, **Weight** 0 to 100% (100). Legs have **On the ground (the sole flat on it)** |
| **Body** (shut) | Lean forward -30 to 45°; Lean aside ±30°; Twist ±45°; Head turn ±80°; Head nod -40 to 50°; Head tilt ±35° |
| **Twist** (shut) | Upper arm, hand and thigh, each side |
| **Fingers** (shut) | Fingers curl -20 to 110°; Thumb curl -30 to 90°; Fingers spread -10 to 25°; each finger's curl ±110°; Fingers curl ±110° and Thumb curl ±90°, left and right |
| **Toes and palm** (shut) | Toes curl ±40°; Big toe -45 to 30°; Palm cup 0 to 15°, each side |
| **Face joints** (shut) | Jaw open, Jaw forward, Tongue out 0 to 1; Jaw aside ±1; Gaze aside ±30°; Gaze up -30 to 25° |
| **Look** | **Look at the camera**, **Eyes only** |
| **Pose** | **Mirror**, **Left → right**, **Right → left**, **Reset**; **Name this pose** and **Save** (`Enter`); the saved ones, a click to put on, x to remove |

Under the groups: **Skin** as in Rig, and how long the pose took. Rings do not show on a limb that is on IK.

## Dock: Anim

| Group | Controls |
|---|---|
| **Clip** | One list for each kind: Motion capture, At the bars, Free motion capture, Hand-keyed: idles & gestures, Procedural gait, Other. Then its **Length** |
| **Retargeting** | **By the legs** (on), **Feet locked** (on), **Limits on**. Rows show the leg ratio and how far a planted foot slides |
| **Look** | **Look at the camera**, **Eyes only** |

The bar under the view plays it: see [Animation bar](#animation-bar).

## Dock: Levels

| Level | Drawn for a person this tall on screen, or more |
|---|---|
| **L0 Editor** | 400 pixels |
| **L1 Close** | 200 |
| **L2 Near** | 110 |
| **L3 Middle** | 35 |
| **L4 Far** | 8 |

**At its size** sets the camera so the person is that tall. **Close up** comes back. **Triangles on show** counts each part.
**Whole person** at L1 reads "of 60,000" and turns red above it.

**Remesh the body at L(n)**, for L1 to L4:

| Budget | Range | Budget | Range |
|---|---|---|---|
| **Whole body** | 150 to 36,000 | **Eyes** | 0 to 1,500 |
| **Head** | 60 to 12,000 | **Teeth** | 0 to 4,000 |
| **Hands** | 20 to 8,000 | **Tongue** | 0 to 600 |
| **Feet** | 20 to 5,000 | **Lashes** | 0 to 600 |
| **Body** | 150 to 12,000 | **Face first** | 1 to 20 × |

**Hair** (L0 to L2): **Cards at most** 500 to 60,000, and **Every strand** at L0.

**Save for the game** writes the budgets for everyone and makes the game's levels again. **Back to saved** drops your
changes. These budgets are not in undo and not in the city's Save. If it fails: "Not saved: (reason)".

## Animation bar

It sits between the view and the status bar while Anim is in hand. Until the clips are in it says "Loading the clips…" and
all is off.

| Control | What it does |
|---|---|
| Clip name, kind, frames, fps | What is playing |
| **Stop** | Stops and goes to the start |
| **A frame back** (`,`), **A frame on** (`.`) | One frame |
| **Play**, **Pause** (`Space`) | |
| **Loop** (on) | Goes round |
| Speed | A click steps through 0.25, 0.5, 0.75, 1, 1.25, 1.5 and 2 ×. Its chevron, **The speeds**, has a slider and **Reset** |
| Clip menu | Every clip, by kind |
| **Show rig** | The skeleton over the body |
| Timeline | Press or drag to go to a frame. The wheel zooms about the pointer. Left and right arrows step when focused |
| Zoom strip | Drag the frame to scroll, its ends to zoom. Click elsewhere to jump. Double click shows all. Six frames at the least |

## Status bar

Left to right:

| Control | What it does |
|---|---|
| **Studio** | Key, fill and rim lights |
| **In the game** | The game's sun and sky over Accra. An **Hour** slider shows, 5:00 to 19:00 in quarters (14:00) |
| Counts | Triangles (draw calls in the tooltip), characters, bake time, live time, drag-to-pixel time, history steps, "not saved" |
| Message | What happened last |
| **Cycle**, **Talk** | Play the expressions in turn, or a run of speech shapes |
| Idle life (icon) | Blinks, small eye movements, breathing |
| **Wind** | Check box, and the speed. A click on the speed opens speed 0.5 to 15 m/s, direction 0 to 359°, **Sea breeze** (4.5 m/s from 215°). This is the one wind of the whole city |
| Wet | See below |
| Dirt | See below |
| Age slider (icon) | Shows or hides the age slider |
| Mesh (icon, W) | Every triangle's edges |
| Three balls | **Skin**, **Clay**, **Normals** |
| Help (?) | The help window |

**Wet.** The button reads Dry, the preset, Wet or Dried off. Presets: Dry, A glow, Sweaty, Drenched in sweat, Caught in a
shower, Soaked by the rain, Waded in to the waist, Out of the water. **Sweat** and **Rain** 0 to 100%. **Water: up to
the …** 0 to 110% of the height. **Dry off**: Hold, Real time, ×20, ×120. **Dry** clears it. It is for looking only and is
not saved.

**Dirt.** The button reads Clean, the preset, Stained or Dirty. The panel is **Dirt and stains**.

| Control | Choices or range |
|---|---|
| Presets | Clean, Dusty road, A day's work, Muddy, Rolled in mud, Off the beach, Mechanic, After a fight, Wounded, Spilt coffee, Fell on grass, Painter |
| **Dust**, **Grime**, **Mud**, **Sand**, **Sweat marks**, **Dried**, **Washed off** | 0 to 100% |
| **Soil** | Brown earth, Laterite, Pale clay, Cement, ash, Black soil |
| **Put on a stain** | Blood, Coffee, Wine, Sauce, Oil, grease, Grass, Paint. Pick one, then click the body or clothes. Pick it again to stop |
| **Size** | 0.4 to 12 cm (3) |
| **Runs down** | 0 to 40 cm (6), for stains that run |
| **Colour** | For paint |
| Time | Hold, Real time, ×20, ×120 |
| **Undo stain**, **Clean** | The last stain off, or everything |

Dirt is not saved. `Ctrl/⌘ Z` does not touch it: use **Undo stain**.

## Keys

They work while Adam is in front and you are not typing in a box. A focused slider keeps its own keys: arrows, Page,
Home, End, Enter, Space and digits.

| Key | What it does |
|---|---|
| `Esc` | Shuts what is open, else closes Adam |
| `?` | Help |
| `Tab`, `Shift Tab` | Next, previous tool |
| `P` `M` | Parameters, Measurements |
| `T` `S` | Transform, Sculpt |
| `E` `K` `Y` `G` `B` `C` | Expression, Skin, Eyes, Hair, Body hair, Wardrobe |
| `R` `J` `A` `V` | Rig, Pose, Anim, Levels |
| `1` to `5` | Face, Body, Far, Hands, Feet |
| `Shift 0` to `Shift 4` | Level L0 to L4 |
| `F` | Frame again |
| `Home` or `0` | The body from the front |
| `O` `H` | Orbit, Pan |
| `L` held, and drag | Turns the light or the sun |
| `W` | Mesh |
| `I` | Idle life |
| `X` | Symmetry (Head tools) |
| `D` | Dots (Transform, Sculpt) |
| `Space` | Anim: play or pause. Expression: the cycle |
| `,` `.` | A frame back, a frame on (Anim) |
| `[` `]` | Pin smaller, larger (Physics, while pinning) |
| Left, right arrow | The previous, the next character |
| `Ctrl/⌘ Z`, `Ctrl/⌘ Shift Z` | Undo, redo |
| `Ctrl/⌘ S` | Save |
| `Ctrl/⌘ Shift S` | Save as |
| `Ctrl/⌘ Shift +`, `Ctrl/⌘ Shift −` | Open, shut every group in the tab in use |

`Tab` goes round these: Presets, Parameters, Measurements, Face blend, Transform, Sculpt, Teeth & Eyeball, Expression,
Skin, Eyes, Hair, Body hair, Wardrobe, Rig, Pose, Anim, Levels.

## Mouse

| Gesture on the view | What it does |
|---|---|
| Left drag | Orbits. With Pan in hand, pans. On a handle, moves it |
| Right drag, middle drag | Pans, with any tool |
| Wheel | Closer or farther, toward the pointer. From 0.08 to 30 m |
| `L` held, and drag | Turns the light |
| Drag the view gizmo | Turns the view |
| Drop a picture | A new reference image |

`Ctrl/⌘` click and `Shift` click pick rows in the characters list and nothing else. In the views `Shift` scales what you
drag or adds a point to an outline.

## Right-click menus

- **On the view**: none. A right drag pans.
- **On a row in Characters**: see [above](#right-click-menu-on-a-row).
- **On a dock tab**: the frame's own, in the frame's chapter.

## Windows

### New character

| Control | Choices (default) |
|---|---|
| **Name** | |
| **Sex** | Female, Between, Male (Between) |
| **Age** | Baby 1, Child 6, Teen 14, Young adult 22, Adult 30, Middle-aged 45, Senior 65, Elderly 80, or years 0 to 100 (Adult 30) |
| **Skin** | Nine tones (the fifth) |
| **Cancel**, **Create** | `Enter` creates. `Esc` or a click outside cancels |

Under 18 a note says the base layer is always worn. Creating is one undo step.

### Save as

**Name** starts as "(name) (copy)", 64 characters at most. `Enter` or **Save** saves. `Esc`, **Cancel** or a click outside
closes. For one saved before: "The character as it is now becomes a new character under this name, and **(name)** goes back
to as it was last saved. Then the characters are saved." For a new one: "This character has not been saved yet: it is kept
under this name, then the characters are saved." This saves the whole editor, not only the characters.

### Adam: help

A list of the main keys and gestures by subject. `?`, `Esc` or a click outside closes it.

## Messages and disabled states

| Message | Where | Meaning |
|---|---|---|
| "Loading Adam…", "Adam could not start: …" | View | Loading, or it failed |
| "bake ✓ (n) ms; the validator changed (n)" | Status bar | The body was made. Some values were put within what is allowed |
| "refused: …" | Status bar | The change was not taken |
| "Every value is at its default." | Body, **Changed only** | Nothing moved |
| "No parameter matches." | Body | The search found nothing |
| "32 pins: the most a DNA keeps. Unpin one to pin another." | Body | No room for a pin |
| "The face is outside the typical range (D n)." | Body | An unusual face |
| "No beard before 15…", "From 15." | Hair, Face | Too young |
| "No pictures there: PNG, JPEG, WebP, GIF or AVIF." | Reference images | Nothing usable in the drop |
| "The browser could not read …" | Reference images | A broken or unknown picture |
| "(n) pictures in, each at a place not yet taken…" | Reference images | Done |
| "The face has not baked yet: try again in a moment." | Align | Wait for the body |
| "The two marks are on the same spot: click two points apart." | Align | Click again |
| "Aligned on the …" | Align | Done |
| "No limits for this bone." | Rig | Nothing to show |
| "Nothing changed since it opened" | Part editor | Nothing to save |
| "Not saved: …", "Not packed: …" | Levels, part editor | The dev server refused, or is not there |

## What Save writes, and where

| What | How it is saved | Where |
|---|---|---|
| The characters: body, face, skin, eyes, hair, body hair, outfit, jewellery worn | The editor's **Save** | `public/edits/world.json`, `settings.humans`: one DNA for each character |
| Poses saved by name | The editor's **Save** | With the characters' row, and in the People window's list of poses |
| A garment made in Make | **Save to the Outfit list** | `tools/human/bespoke/recipes/saved`, and the garment library |
| A garment brought in | **Package** | `public/data/v1/npc/garments/imported/(name)` |
| Pieces edited by hand | The part editor's **Save** | `tools/human/bespoke/copies/hand/(garment).json` |
| A shoe's fit | Shoe fit **Save** | `tools/human/wardrobe/shoes/fits/`, and the pack's `fits.json` |
| A jewel's fit | Fit for everyone, **Save** | `tools/human/wardrobe/jewellery/fits.json`, and the pack's |
| Level budgets | **Save for the game** | `tools/human/levels.json`, and the pack's levels |

Only the first two go with the city's Save. The rest are written at once, are for everyone, need the dev server, and are
not in undo. The city's Save writes everything changed in the city as well.

**Never saved**: the expression, a pose without a name, wet, dirt and stains, the camera, light, lens, level and look.
A garment being made in Make can be undone but is not saved until **Save to the Outfit list**.

## What is kept in the browser

| What | Where |
|---|---|
| Age slider on or off | localStorage `Adam.ageSlider` |
| Dots on or off | localStorage `chm.head.dots` |
| Dock layout and floating panels | localStorage, the frame's |
| The order of panel groups | localStorage, per tab, `adam/(tab)` |
| Reference images | IndexedDB `adam-ref-images`, per character. Clearing the site's data loses them |
| Garment pictures in the lists | IndexedDB `chm-garment-thumbs`. Drawn again when missing |

If the browser's storage is off, Adam warns that pictures last for this session only.

---

## Found while writing (not fixed)

All from reading the code. None was tried in the running editor. Paths are under `src/editor/human/` unless they start with
`src/`.

### Looks broken

1. `partedit/host.tsx:777-787`: the part editor mounts a second `ModelEditorHost`. `src/editor/boot.tsx:54` has mounted one
   already. In the city editor both may draw the same garment, one on top of the other. Check on screen.
2. `wardrobe/GarmentPanel.tsx:147`: a ring's gizmo is drawn only while **Outfit** is in hand. **Outfit settings** also works
   with **Uniforms** in hand, and there its ring gizmo buttons do nothing in the picture.
3. `wardrobe/GarmentPanel.tsx:148`, `wardrobe/garmentTab.ts:35`: with **Jewellery** in hand the Garment tab shows
   **Outfit settings**, which is switched off then.
4. `AnimBar.tsx:102-111`: `,` and `.` do not check that Adam is in front. With Anim in hand and another tab in front, they
   still step Adam's clip.
5. `PosePanel.tsx:81-84`: **Axis** does nothing until **Sweep** runs, and **Sweep** always starts on the first axis.
6. `PosePanel.tsx:66`: changing **Bone** during a sweep does not change the bone being swept.
7. `PosePanel.tsx:47`: **Bone** shows the left upper arm when no bone is picked.
8. `src/editor/modules/characterRig.tsx:26` and `src/editor/modules/heroClothes.tsx:25`: **Open the People window** and
   **Size his clothes** promise the main character, in Pose and in Edit. `src/editor/ui/HumansLibrary.tsx:78` ignores both
   and just opens Adam as it was.

### May surprise

9. `clay.tsx:48`: Adam's tab is given no unsaved state, so it never shows the dot.
10. `HumanWindow.tsx:586`: **Close without saving** does not drop the changes. They stay in the city's edits, and the next
    Save writes them.
11. `HumanWindow.tsx:582`: the question says "the game starts with them as last saved", but the game does not show these
    characters yet.
12. `HumanWindow.tsx:775`: `Ctrl/⌘` and `Shift` pick several characters, by the project's rule, but nothing acts on them.
    Duplicate and Remove take one.
13. Turning a bone, moving an IK goal and the face joints are not undo steps. Most other changes in Adam are.
14. `DirtControl.tsx:185`: stains have their own **Undo stain**. `Ctrl/⌘ Z` undoes something else.
15. `WindControl.tsx`: the wind in Adam's status bar is the whole city's.
16. `HumanWindow.tsx:432`: `Tab` changes the tool, so it cannot move the focus from control to control.
17. `HumanWindow.tsx:454`: `X` also flips Symmetry in Teeth & Eyeball and Face blend, where no switch shows it.
18. `HairPanel.tsx:726` and `:962`: `Shift` click adds a point to an outline. That adds to a shape, not to a selection, so it
    does not break the rule as written. It is close to it.

### Dead or never on

19. `HumanWindow.tsx:94` and `:98`: **Blend** and **Export** are always off. Export's reason, "waits for Phase 10", is a
    builder's word.
20. `HumanWindow.tsx:989`: the `Later` panel is not used.
21. `src/editor/ui/HumansLibrary.tsx`: the old People window behind `openPeople` cannot be opened any more.

### Labels and words

22. `HumanWindow.tsx:1021`: Help says "Teeth & Eyelashes". The tool is **Teeth & Eyeball**, and it holds lashes and teeth but
    no eyeball control.
23. `HumanWindow.tsx:1014`, `:1027` and `RefImagesPanel.tsx:69`: they say "top bar" for things now in the options bar.
24. `HumanWindow.tsx:1074`: Help says "Pose tool's chevron". It is now the **Poses** tool.
25. `HumanWindow.tsx:610` and the pin tooltips speak of "randomise". There is no randomise control.
26. `HumanWindow.tsx:665`: "16 placeholders" is typed in, not counted.
27. Three lists of ages do not agree. `HumanWindow.tsx:808` has Toddler 3, Child 6, Young adult 22, Middle-aged and Elderly 80.
    `AgeSlider.tsx` has Toddler 2, Child 7, Young adult 20, Middle age and Elder 85. The New character window has its own.
28. `PosePanel.tsx:214`: every kind of clip has a list labelled only "Clip".
29. Import, Uniforms and Rig show builder's words: file paths, "(I8)", "ADR-0013".
30. `partedit/host.tsx`: leaving a garment and **Put back the export** ask with the browser's own box, not the editor's.
