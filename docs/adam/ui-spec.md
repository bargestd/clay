# UI spec: the Adam window

Status: **for Kobina's sign-off before the window is built (§13).** 20 Nov 2026.

Built from the People window's pieces (`HumansLibrary.tsx`, `peopleModes.tsx`) and the model editor's, in the car
editor's look. Pieces are named by their Clay path. **NEW** marks a piece that doesn't exist yet. Each NEW piece is
written as a reusable file at the path it would have in Clay (`src/editor/ui/…`), so it moves over at integration
without becoming a one-off.

Default from ADR-0005: **a sibling window**. **Amended 20 Nov 2026 (Kobina):** the window takes the frame of Clay's
model editor (`src/editor/model/ModelEditor.tsx`, `model.css`, `mdl-v2`), which has more tools and detail than the
People window's. The modes, panels and keys below are unchanged; only the frame round them is the model editor's.

## 1. The window (as built in Phase 4)

```
┌──────────────────────────────────────────────────────────────────────────────────────────────────────────┐
│ ⛹ Adam  Ama  humans/human-1 │ [Save] ↶▾ ↷▾ │ ⌕ find  Changed ◯  🔒 0/32 │ ⟲ ✥ ◎ ⌂ │ Face Body … │ 50mm ▾ │ ? × │
├──┬─────────────┬─────────────────────────────────────────────────────────────────────┬───────────────┬──┤
│👥│ CHARACTERS  │                                                          ●Y          │ BODY          │☰ │
│  │ ⌕ find      │                                                       ●──X  (gizmo)  │ Macros        │  │
│  │ ⛹ Ama  30 y │                         .-"""-.                                      │ Proportions ▸ │  │
│  │ ⛹ Kofi 41 y │                        /  o o  \                                     │ Regional    ▸ │  │
│  │ [New][Dup][×]│                       |   ^   |                                      ├───────────────┤  │
│  ├─────────────┤                         \ '-' /                                      │ CHARACTER     │  │
│▦ │ PRESETS     │                          '---'                                       │ name, stature │🪪│
│  │ ▢ ▢ ▢       │         [▦ │ ⧉ ☰ 📏 │ ☺ ☻ │ 🎨 👁 ✂ 🌱 │ 👕 │ 🦴 🕴 🎞 │ ≡ 📦]  (toolbox)        │ pins, actions │  │
├──┴─────────────┴─────────────────────────────────────────────────────────────────────┴───────────────┴──┤
│ [Studio][In the game ━●━ 14:00] ▦ 26,756 👥 2 ⏱ 1.3 ms ⚡ 4 ms ◔ 8 ms △ 9 ● not saved │ hint │ ▦ ◐ ○  │
└──────────────────────────────────────────────────────────────────────────────────────────────────────────┘
```

- **Root:** `fmod veh-win clay mdl-win mdl-v2` + `chm-win` for the few additions (`human.css`). Classes come from
  `model.css`, `carsLibrary.css` and the main editor's dock (`@sculptor/styles.css`).
- **Top bar (`mdl-top`):**
  - left: the window's name, the character's, its row id (`humans/<id>`, "· new" for a draft); Save; undo and redo
    with their lists;
  - middle: the tool's options (Parameters: find, Changed only, the pins' count; Measurements: units, Solve; Presets:
    find); the camera's tools (orbit, pan), Frame (F), Home; the framings (1–5); the lens;
  - right: help (?) and close (Esc).
- **The tab groups (the model editor's `dock-rail` and `dock-group`s):** a rail of tabs at each edge, a top and a
  bottom group per column sharing its height, the columns' widths and shares dragged, a tab dragged to another group.
  The layout is kept per browser (`localStorage`, `Adam.zones`).
  - left: **Characters** (the model editor's object rows; Ctrl/⌘ toggles, Shift picks a run, a double click renames;
    New, Duplicate, Remove) over **Presets** (the faces, as the model editor's swatches);
  - right: **Body** and **Head** (the tool's properties: a `<Panel>` of `panel/items.ts` builders) over **Character** (name, row,
    where it is kept, the bake's stature and face distance, the validator's notes, the pins with unpin, Duplicate,
    Reset the body).
- **The view (`mdl-view`):** the stage, the view gizmo at its top right (Clay's `ViewGizmo` over the stage's camera),
  and the **toolbox** floating at its foot: Presets; Body's Blend (off), Parameters (P), Measurements (M); Head's
  Face blend, Transform (T), Sculpt (S), Teeth & Eyelashes (Phase 5), Expression (E, Phase 6), Skin (K) and Eyes (Y)
  (Phase 7), Hair (G) and Body hair (B) (Phase 8); then the later modes, off, each naming the phase that brings it
  (Wardrobe; Rig, Pose, Anim; Levels, Export). Picking a tool shows its tab; coming into Head frames the face.
  Pose has a chevron beside it (26 Nov 2026): a drop-up of poses picked from any mode (At rest, T pose, A pose,
  the poses saved by name, the one in hand checked) and Reset pose (the A pose). The pose stays on the body in every
  mode, posed again after each bake and standing where the rest does; a body slider while posed shows its change
  when let go (no live set: it is the rest's); Head shows the rest while a pose moves the head off its dots.
- **Head mode (Phase 5, `head.ts`, `HeadPanel.tsx`):** a Head tool takes a press on the picture before the camera
  does (a press on nothing it handles still orbits).
  - **Face blend:** the three slots float over the picture (top left, top right, bottom), each a preset's picture. A
    region of the face is highlighted under the pointer. Pressed and dragged toward a slot, the region takes more of
    that preset (`face.regionBlends`). The panel picks the slots' presets and lists each region's blend, with a reset.
  - **Transform:** the face's landmarks as dots. A feature's dot dragged moves the feature in the view's plane; ⇧ +
    drag scales it, Alt + drag turns it about the view's axis. The panel lists the 13 features, with a reset each.
  - **Sculpt:** a dot dragged moves its landmark in the view's plane. The face follows as near as the identity prior
    lets it (the miss is in the Identity group). The panel shows the landmark under the pointer and what it is, the
    landmarks moved (with a reset each, and Reset the sculpt), Symmetry and Asymmetry.
  - **Teeth & Eyelashes:** the head cut down the middle (the left half of the skin and parts clipped away). The panel
    picks the lash cards (01–04, None) and the teeth's shade. The lash cards stand in for Clay's hair system's strand
    lashes (Phase 8).
  - **Symmetry (X):** a move is mirrored to the landmark's twin; a midline landmark keeps to the midline.
  - **Identity:** in the Head panel, the face's distance from the mean, from the nearest source identity (kept at
    d_min or more), and the sculpt's worst miss.
- **Expression mode (Phase 6, `expr.ts`, `ExprPanel.tsx`; E):** the face framed, the shapes carried onto the
  character. What shows is the window's, not the DNA's. The tab (right, with Body and Head) is Clay's
  `CompactTabbedView` of three kinds, each with the Life group under it:
  - **Presets:** the 12 (Neutral, Smile, Happy … Sleepy) and the intensity; Neutral is a resting tone, and is what
    shows when nothing else is asked (no preset, viseme, shapes or clip);
  - **ARKit:** the 52 sliders by region (Brows, Eyes, Cheeks and nose, Jaw, Mouth, Tongue), a layer over the preset
    and viseme, with Reset the shapes;
  - **Visemes:** Meta's 15 and the strength;
  - **Life:** idle life (I: blinks, micro-saccades, breathing; seeded by the character, in any mode), the clips, the
    age's cap when below 1 (a child's expressions held back, blinks and looks free), what is asked shape by shape.
  - The top bar names what shows, with Idle life and Neutral. The **transport** in the status bar's middle plays
    the clips in any mode: Cycle (the presets in turn; Space in Expression) and Talk (visemes in a seeded run). The
    correctives fire on their own at the product of their pair.
- **Status bar (`statusbar mdl-foot`):** Studio or In the game (with the hour); triangles, characters, the bake, the
  live set, drag to pixel, the history, "not saved"; the bake's message; the tool's hint; Mesh (W) and the look's balls
  (skin, clay).
- **Later phases** put their pieces in the same frame: the Transport (Phase 9: clips and ROM, beside Phase 6's
  expression clips) in the status bar's middle, Bake and
  A/B in the top bar's middle, the context menu on a right-click without a drag.

## 2. MetaHuman pattern → Clay piece

| MetaHuman Creator pattern | Adam piece | Clay source | New? |
|---|---|---|---|
| Window shell, title, close | the model editor's frame (`mdl-v2`), Esc closes, × | `ModelEditor.tsx`, `model.css`, `carsLibrary.css` | — |
| Mode bar, Tab cycles | the toolbox at the view's foot (the model editor's), Tab / Shift+Tab | `ModelEditor.tsx` toolbox, `peopleModes.tsx MODES` | — |
| Undo / Redo | `UndoRedo` over `useEditor` history | `ui/HistoryMenu.tsx` | — |
| Save | Save → `saveAll()` → `settings.humans` | `editor/actions.ts` | — |
| Bake | Bake → worker job, progress in the status overlay | `wasm/accra-human` | **NEW** button |
| Preview level | level dropdown in the viewport toolbar | `peoplePreview.ts` (override: level choice) | **NEW** |
| Randomize (respects pins) | ⚄ in the top bar | `generateHuman` (Phase 2/11) | **NEW** |
| A/B snapshot compare | A/B: snapshot, then toggle or split screen | — | **NEW** `ui/abCompare.tsx` |
| Export | Export mode + top-bar shortcut | — | **NEW** |
| Help | `?` overlay listing keys per mode | model editor's Help (`ModelEditor.tsx`) | reuse the pattern |
| Tool palette per mode, properties below | the `veh-ctl` top row of tool buttons + `<Panel>` | `panel/Panel.tsx`, `items.ts` `buttons` | **NEW** `ui/toolPalette.tsx` (small) |
| Slider with numeric entry, reset, pin, step | `paramField`: `ScrubField` + reset ↺ + pin 🔒 + arrow-key step; scrubbing is live, release makes one undo entry | `ui/ScrubField.tsx` | **NEW** `ui/panel/paramField.tsx` (an `items.ts` `custom` builder) |
| Pins on groups and measurements | 🔒 on `section` headers and measurement rows | — | **NEW**, part of `paramField` |
| Viewport orbit / pan / zoom | People window's mouse: left orbit, right or middle pan, wheel zoom | `HumansLibrary.tsx` pointer code | rebuilt (inside `Window` today) |
| Frame (F) | **F frames** the active region or the body; **Home resets** | model editor's `frameSel` | adapted (in the People window, F resets) |
| View gizmo | `ViewGizmo` with a driver | `ui/ViewGizmo.tsx` | — |
| Context menu | right-click without a drag: `@sculptor` `openMenuAt` (copy/paste a region, reset a group, pin) | `@sculptor/ui/ContextMenu` | used here; not in the People window |
| Status overlay | tri · level · bake state · texture bytes | `veh-drawn` | extended |
| Context hotkey overlay | hint line that changes with the tool | model editor's status-bar hint | **NEW** `ui/hotkeyHint.tsx` |
| Material preview Skin / Clay / Topology | three buttons in the viewport toolbar | — | **NEW** in `HumanStage` |
| Lighting Studio / game sun at time of day; L+drag rotates | `HumanStage` lights | `model/studio.ts` (reference only; tied to landmarks) | **NEW** `editor/human/stage.ts` |
| Camera presets Face / Body / Far / Hands / Feet, eased | toolbar buttons; eased like the gizmo driver (0.35 s) | `HumansLibrary.tsx` gizmo easing | **NEW** |
| Lens presets 35 / 50 / 85 / 100 mm (85 for face work) | toolbar | — | **NEW** |
| Level Editor / Close / Near / Middle / Far | a select after the lens (`chm-lens`): the body drawn as that street level draws it, on the editor's own buffers (ADR-0014); the far level coloured per vertex; the hair switching with it (`hair/lod.ts`); Stats' triangles as drawn | — | **built (Phase 10)** |
| Preset preview Low / Medium / High / Ultra | dropdown: draws the street program at that preset's `Quality` | `src/core/quality.ts` | **NEW** |
| Toggles: skeleton, joint regressor, hide masks, hair, clothing | toolbar checks | `rig/skeletonView.ts` | partly new |
| Blend slots round the head | 3 slot pucks in the viewport; drag a region toward one | — | **built (Phase 5)** |
| Landmark manipulators (sculpt) | dots on the face; drag in the view's plane → the solve into the identity in the worker | — (screen-space dots, `head.ts`) | **built (Phase 5)** |
| Measurement guides | tape lines on the body with values in cm | — | **NEW** |
| Bottom transport, clips, ROM, expression cycle | `Transport` | `peopleModes.tsx` | — plus ROM and expression |
| Hair mode | the hair library and tab, with the bake refused in the sandbox | `ui/hairTab.tsx`, `modules/hair.tsx` | — |
| Rig / Pose / Animations | the existing modes, extended (§5.4) | `peopleModes.tsx`, `rig/*`, `ui/poseItems.ts` | — |
| In-game editing | **not v1** (§8) | `model/world.ts` (landmarks only) | — |

## 3. The modes

| Mode | Tool palette | Main properties |
|---|---|---|
| Presets | Grid · Search | tagged grid of presets ("Preset 014", designer tags), "Start from preset", refine |
| Body | Blend · Parameters · Measurements | age (identity kept; its label inset in the slider, the row's width, a chevron the slider's height opening 12 age presets, Newborn to Elderly), sex, height, weight, muscle, body fat, regional; measurements in cm with pins |
| Head | Face blend · Transform · Sculpt · Teeth & Eyelashes | slots and regions, features, landmarks, symmetry, asymmetry, lash cards, teeth's shade, the identity check; supersedes the face library's modal (`PeopleLibrary` Faces) once Kobina settles the 16 faces' migration (`phase-5/faces-migration/`) |
| Skin | Tone · Detail & Age · Marks · Makeup | 2D melanin × hemoglobin picker, pheomelanin ratio, roughness, an uneven tone toggle (the template's lighter patches, on by default), age detail, wrinkles, freckles, moles, age spots, scars, makeup layers; as built in Phase 7 (key K): the picker drawn from the LUT with arrow keys, a sampler (a picture, or the screen's eye dropper) inverting a colour through the LUT, moles and blemishes seeded (a dice), the wrinkles and age spots following the age until set (0 is none; the reset follows the age again), makeup per layer an amount, a colour and swatches; scars wait for a DNA field. A drag is live with no bake, its release one undo step |
| Eyes | — | iris colour (Clay's Color field and seven swatches) and pattern (Default, Fine, Crypts, Furrowed, Central), pupil, limbal ring, sclera tint; what the age does; key Y, coming in frames the eyes (as built in Phase 7) |
| Hair | Style · Colour · Face | Clay's high-fidelity hair system and its presets (Kobina, 20 Nov 2026), a baby's hair added; its strand lashes replace the lash cards; shared melanin colour with per-part overrides. As built in Phase 8 (key G): the style from his library (his groups: Men, Women, Afro-textured), Clay's street slots, a baby's and a toddler's (ours), or by the age; its shape, fade and softness; one melanin colour (his pigment model: the skin's and the age's by default, greying later in darker skin), the brows', lashes' and beard's own; the brows, the lashes (strands) and the beard and moustache, presets and numbers (no beard before 15). The Presets window's Hair tab picks a style or a beard in one click |
| Body Hair | Torso · Limbs · Hands, feet | regions × density, length; colour from hair. As built in Phase 8 (key B): each region's density, length and direction over the age's and sex's default; strands bound to the skin; the colour the hair's (or the beard's own), greying later; none under the base layer |
| Wardrobe | (the Wardrobe prompt's panel) | grows out of the Clothes mode |
| Rig · Pose · Animations | as today, plus fingers, twist, face joints, FK/IK, joint limits by age | As built in Phase 9 (ADR-0013), three modes on the window's stage: **Rig** (R) the skeleton over the body, the skinning (the full rig at 8 influences, with or without correctives, dual quaternions, the street's own), each bone's limits at the age and sex with the measured ranges they come from, and a joint's range swept end to end; **Pose** (J) each bone's turns as sliders within those limits, FK or IK a limb (switching keeps the limb where it is: matching), its goal and pole dragged in the view, a foot's sole on the ground, the body's controls, twist, fingers, toes and palm, the face's joints (jaw, tongue, gaze), the look at the camera (eyes only or with the head), mirror and copy a side, named poses kept with the character and in the game's rig row; **Anim** (A, Space plays) Clay's 39 street clips on this body, retargeted by its legs with the feet locked, the slide shown three ways, a grid under the feet moving back as it travels |
| Expression | Presets · ARKit · Visemes | 12 presets + intensity; 52 sliders grouped by region |
| Levels & Performance | — | triangles and bytes per level, against the `Quality` caps, with warnings; the body's level previewed with every kind of hair switching with it (Phase 8's handshake, `hair/lod.ts`: from the console as `editor.setLevel(level)` until this mode) |
| Export | Pack · glTF / VRM · `.human.json` | |

**Minors safeguard:** below 18 the base undergarment layer shows as locked in Wardrobe, with no toggle anywhere. As
built in Phase 8 (ADR-0012): below 18 every character wears the built-in base layer (a plain knit tank top and shorts)
on the stage, in the presets' pictures and at runtime. It is set from the DNA's age at every look and through an age
drag. Nothing in the window removes it, the body is not drawn until it has loaded, and the age's hint says so. The
Wardrobe puts it first in any outfit, under everything.

## 4. Key wireframes

**Body › Measurements**
```
┌ BODY › MEASUREMENTS ───────────┐   viewport: tape guides drawn on the body
│ Units  ◉cm ○in                 │        ┊← shoulder 41.0 →┊
│ Height        172.0 cm  ↺ 🔒    │      ──┼── chest 96.0
│ Chest/bust     96.0 cm  ↺ 🔓    │        │   waist 78.5
│ Waist          78.5 cm  ↺ 🔓    │      ──┼── hips 101.0
│ Hips          101.0 cm  ↺ 🔒    │        ┊ inseam 79.0
│ Inseam         79.0 cm  ↺ 🔓    │
│ …arm, shoulder, neck, head,     │   status: solve ✓ 4 ms · 2 pinned
│   hand, foot                    │
│ [Solve to measurements]         │
│ ⚠ outside typical range (D 2.8) │
└─────────────────────────────────┘
```

**Skin › Tone**
```
┌ SKIN › TONE ───────────────────┐
│ ┌───────────────────────┐ he-  │
│ │ ·  ·  ·  ·  ·  ·  ·   │ mo-  │   one continuous space; no named tones
│ │ ·  ·  ·  ◎  ·  ·  ·   │ glo- │
│ │ ·  ·  ·  ·  ·  ·  ·   │ bin  │
│ └───────── melanin ─────┘      │
│ Pheomelanin ratio ▭▭▭ 0.30 ↺ 🔒 │
│ Pick from image [ 📷 ]          │
└─────────────────────────────────┘
```

**A/B compare (split)**
```
┌──────────── A (snapshot 14:02) ──────────┬──────────── B (now) ──────────────┐
│            .-"""-.                        │            .-"""-.                │
│           /  o o  \                       │           /  o  o \               │
│            \ '-' /       ◀ drag split ▶   │            \ '~' /                │
└───────────────────────────────────────────┴───────────────────────────────────┘
 [A|B|Split]  [Snapshot]  [Swap]
```

## 5. Keys and mouse

| Input | Action | Source |
|---|---|---|
| Left-drag | orbit (the Pan tool pans) | People window |
| Right- or middle-drag | pan; a right-click without a drag opens the context menu | People window + model editor |
| Wheel | zoom toward the pointer | model editor |
| F / Home | frame the active region or the body / reset the camera | model editor (adapted) |
| 1–5 | Face, Body, Far, Hands, Feet framing | **NEW** |
| L + drag | rotate the studio light (L is captured inside this window only; elsewhere it means Line or brush) | **NEW** |
| Tab / Shift+Tab | next / previous tool | People window |
| T, S | Transform, Sculpt (Head) | **NEW** |
| P, M, E, K, Y, G, B | Parameters, Measurements, Expression, Skin, Eyes, Hair, Body hair | **NEW** |
| R, J, A | Rig, Pose, Anim (Space plays or pauses a clip) | **NEW** |
| Pose's chevron (toolbox) | a pose from any mode (At rest, T, A, saved ones) or Reset pose (the A pose), kept on the body in every mode | **NEW** (26 Nov 2026) |
| Click a joint · drag a goal or pole | the bone in hand; a limb's IK goal (orange) or its pole (yellow), in the camera's plane | **NEW** |
| X | symmetry on or off (Head) | **NEW** |
| ⇧ / Alt + drag a feature | scale it / turn it (Transform) | **NEW** |
| ← → | previous / next character in the list | People window |
| Ctrl/⌘+Z, Y, S | undo, redo, save (global bootstrap) | `@sculptor` bootstrap |
| Esc | cancel the drag → clear the tool → close (asks if not saved) | model editor's order |
| ↑ ↓ on a focused field | step; Shift ×10; Alt ×0.1 | `ScrubField` |
| Ctrl/⌘+Shift++ / Ctrl/⌘+Shift+− | every panel group in the dock tab in use opened / shut, in what it shows (its tab view's pane): the tab under the pointer, else the one with the focus, else the one last clicked | Clay's Properties pane (`setPanelGroupsOpen`) |
| Drag a panel group's grip · Alt+↑ ↓ on its head | the groups in the user's order (the grip at the head's far left, before the title, faint until the head is hovered), kept per machine under the dock tab and its tab (`adam/hair/face`); a double click on a grip puts them back | Clay's `Panel.tsx` (override, 26 Nov 2026) |
| Click a panel group's head | open or shut it; kept per machine across reloads and tab switches, by the dock tab, its tab and the group (only where it differs from how the pane opens it) | Clay's `PanelGroup` (override, 26 Nov 2026) |

**Accessibility:** every control reachable by Tab inside the panel, a visible focus ring from the editor's theme, and
contrast at least that of `carsLibrary.css`.

## 6. Long work never freezes the window

- Bake, level generation, measurement solve, landmark solve and export all run in the `accra-human` worker. Progress
  shows in the status overlay, and the latest request wins.
- Slider drags use the live morph set (ADR-0001), and release re-bakes in the worker.

## 7. Saving

- `saveAll()` writes `settings.humans` (`{ [id]: HumanDNA as JSON string }`) the way faces and hair save.
- In the sandbox, that lands in Adam's `data/edits/` (checked in Phase 0). After integration it goes to Clay's
  `public/edits/world.json`.
- Characters that ship are exported as `.human.json` (Export mode).

## 8. In-game editing (not v1)

It would need:
- a person-selection hook in the game: pick a street person or the main character, and get their DNA or variant and
  record;
- the window's panels docked round the game view, as the model editor's `world` mode does with `body.model-world` and
  `holdDraw`;
- the person drawn by a unique close bake while edited, with `useHoldGame` freezing the simulation round them.

Estimated as one phase after Phase 11.
