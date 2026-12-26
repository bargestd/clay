# 7. What is wrong or missing

Met while writing the documentation, 26 December 2026. **Nothing here is fixed**; what the new look settled has been taken out. "Seen" means it was made to happen in the running
editor. "Read" means it comes from the code only and should be tried before it is fixed. Paths are under `src/editor/`.
Smaller points are at the end of chapters [3](03-properties.md#17-found-while-writing-not-fixed), [4](04-models.md#found-while-writing-not-fixed) and
[5](05-adam.md#found-while-writing-not-fixed).

## Crashes and lost work

| | What happens | Where |
|---|---|---|
| Seen | **People library**: with face 15 picked, clicking **Clothing** replaces the whole tab with "The library failed". There are 16 faces and 12 outfits, so faces 13 to 16 do it | `ui/PeopleLibrary.tsx:433` |
| Seen | **Graphs**: change a graph, click another in the list, and the change is gone. No question is asked | `ui/GraphEditor.tsx:350` |
| Seen | **Graphs**: a new graph says "Saved" although no file was written. Save does nothing until something else changes; closing loses it. By the code, pasted JSON does the same | `ui/GraphEditor.tsx:619` |
| Seen | **Graphs**: with JSON showing, ⌘Z undoes something in the **city**, behind the tab | `ui/GraphEditor.tsx:791` |
| Seen | **Adam, Edit the pieces**: two model editors open on top of each other. The top bar has Undo, Redo, Add to the assets and Saved twice | `human/partedit/host.tsx:777`, `boot.tsx:54` |
| Read | **Add to the assets** under a name already used replaces that model without asking | `tools/vite.world.ts:308` (from the root) |
| Read | **Adam**: "Close without saving" keeps the changes, and the next city Save writes them | `human/HumanWindow.tsx:586` |
| Tried, not seen | **Model editor**: Delete with a dialog open may delete what is picked behind it. One try deleted nothing, but in Adam's doubled editor, so it proves little | `model/ModelEditor.tsx:414` |

## Does nothing, or surprises

| | What happens | Where |
|---|---|---|
| Read | With **several things picked**, Properties mostly shows and changes only the first, and does not say so | `vendor/sculptor/ui/Inspector.tsx:29` |
| Read | **Rotation** in the options bar is in radians, with no unit; every panel uses degrees | `vendor/sculptor/ui/ToolOptions.tsx:230` |
| Read | A **tunnel** has no panel, only raw stored values. Its settings are in the Tunnel tool's bar | |
| Read | **Carport** controls draw nothing: carports are off on all four presets | `panels/openings.tsx:143` |
| Read | Choosing a light's **Kind** writes over the name you gave it | `panels/lights.tsx:50` |
| Read | **Weather** says Clear until one is picked, whatever the weather is | `panels/sky.tsx:253` |
| Read | Model editor: Carbon fibre and Lit strip tiles lose their weave and glow; some glass sliders do nothing | `model/looks.ts:146` |
| Read | Adam, Pose: **Axis** does nothing until Sweep runs; changing Bone during a sweep is ignored | `human/PosePanel.tsx:66` |
| Read | Vehicles: clicking Orbit in View changes the tool in hand in Edit | `ui/VehiclesLibrary.tsx:2480` |
| Read | Street people: pressing a clothes swatch adds an undo step even when nothing changes | `ui/PeopleLibrary.tsx:324` |
| Read | Graphs: the dock's Graphs tab mostly opens empty when something is picked, as no graph is written for a kind | `ui/GraphEditor.tsx:273` |

## Against the picking rule

Ctrl/⌘ adds or takes out; Shift is only a range.

| | What happens | Where |
|---|---|---|
| Read | Model editor: Shift adds vertices and edges when Alt is held, and "Shift-click both" is written for Cut lines into | `model/session.ts:423`, `model/ModelEditor.tsx:1532` |
| Read | Model editor: ⌘-click on another object's face replaces the selection; a ⌘ box does not take faces out | `model/session.ts:556`, `:592` |
| Read | Vehicles, Edit: ⌘-click only adds; Alt takes out | `ui/VehiclesLibrary.tsx:1517` |

## Keys that clash or are shown wrongly

| | What happens |
|---|---|
| Seen | Debug says **Labels (L)** and **Performance overlay (P)**. While editing, L is Lower and P is Raise |
| Seen | Right-click ▸ Camera ▸ **Fly** shows F. F is Flatten; Fly has no key |
| Read | **⌘K** is both Find any tool and Break a line at the picked nodes |
| Read | The keys in right-click menus and in some buttons are typed in, so they stay the same after you change a key in Settings |
| Seen | Redo's tooltip says ⌘⇧Z; the menu and Settings say ⇧⌘Z |
| Read | Model editor in the city: ⇧A, ⇧D, ⇧X and D do not reach their brushes, though they are shown |
| Read | Model editor with Blender's keys: the toolbox still shows Clay's letters |
| Read | City blocks: "Isolate and edit" shows I, but the map swallows it |
| Read | Adam: with Anim in hand, `,` and `.` step the clip even from another tab |

## Words that mislead

| | What it says | What is true |
|---|---|---|
| Seen | Bridge: "**Alt**-drag a node up or down" | It is Ctrl/⌘-drag |
| Seen | Car Park: settings "in the Roads panel" | There is no Roads panel now; they are in Properties |
| Seen | River: "Kobina's fountain project's river" | A note to ourselves |
| Seen | Water Feature greyed: "draw the scene straight to the screen, with no frame for the water to read" | It needs High or Ultra |
| Seen | Assets' note: "dropped into src/editor/vendor/…" | A path, for a person placing a chair |
| Seen | Greyed "Place the current tool's entity here … pick one from the **Place group**" | There is no Place group now |
| Read | Main character's "Size his clothes" and "Open the People window" | They only open Adam, not on the main character |
| Read | Help in the model editor, Vehicles and Adam | Parts describe the older windows |

**Thirteen tools show no hint of their own**, only "click the ground to use it": Raise, Lower, Smooth, Noise, Erosion, Road, Paint Road,
Footbridge, Road surface, Clay Bridge, Tunnel, Sound Emitter and Text Label. (Seen.)

## Not marked as unsaved

Vehicles, Street people, City blocks and Adam never show the dot on their tab, even with changes (read).

## Two things under one name

- **Bridge** and **Clay Bridge** sit side by side in the same tray and are different things.
- The **Bridges** tab is about Clay's bridges only; the city's flyovers are in the view and Properties.
- "People library" in the ＋ menu opens a tab called **Street people**.

## Built but never used

- Adam's **Blend** and **Export** are always greyed.
- The old People window (`ui/HumansLibrary.tsx`, `ui/peopleModes.tsx`) is still in the code; nothing opens it.

## Known before, still open

- Not tested since the move: Vehicles' Save & pack, Adam's wardrobe check, the part sheet.
- Changed but not run: the reload check's page reload, the editor's timing tool, the tools check's step for the road panel.
- The editor's effect on frame time has not been measured.
