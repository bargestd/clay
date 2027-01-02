# Prefabs: how others do it, and what we should build

2 Jan 2027. One master, many copies: change the master and every copy follows, and each copy may still differ.

How to read it: a link is the page the claim comes from, read through a page reader that gives back a summary, not word for word. **(s)** means only a
search result's summary was seen. **Unverified** means no page that says it could be opened. "Our reading" is a conclusion, not a source.

## 1. Unity
- **What a copy may change**: any property, components added or removed, children added or removed
  ([overrides](https://docs.unity.com/en-us/engine/6000.0/manual/working-with-gameobjects/prefabs/override/prefab-instance-overrides)).
- **The copy wins.** A changed property no longer follows the master; the rest still does (same page).
- **Always the copy's own**: the root's name, position and rotation (and size and anchors for UI). Apply All and Revert All skip them
  ([default overrides](https://docs.unity.com/en-us/engine/current/script-reference/unityeditor/prefabutility/isdefaultoverride)). Scale is not on that list,
  so a scaled copy is an ordinary override.
- **How it shows**: bold with a blue line beside a changed property, plus and minus badges for added and removed parts, one list of all changes with apply
  and revert for each (first page above).
- **What is stored**: a link to the master, and lists of changed properties, removed components, removed objects, added objects, added components. A
  changed property is the piece's id in the master, the path of the property, and the value
  ([file format](https://docs.unity.com/en-us/engine/current/manual/working-with-scenes/text-scene-format/yaml-prefab-serialization)).
- **Pointing into a copy** from outside needs a small stand-in entry in the scene: the piece's id in the master and which copy it is in (same page).
- **Nested**: a prefab inside another keeps the link to its own master
  ([nested](https://docs.unity.com/en-us/engine/6000.0/manual/working-with-gameobjects/prefabs/nested)). A prefab inside itself is refused
  ([issue tracker](https://issuetracker.unity3d.com/issues/improved-prefabs-base-prefab-can-be-set-as-child-of-variant-prefab-causing-argumentexception-cyclic-nesting-detected-errors) (s)).
- **Variants**: a prefab whose root is a copy of another prefab, with its own changes; it may be built on another variant
  ([variants](https://docs.unity.com/en-us/engine/6000.0/manual/working-with-gameobjects/prefabs/prefab-variants)). So a variant is not a new kind of
  thing in the file, only a prefab that starts from a copy (file format page).
- **Editing the master**: alone, or in place with the rest of the scene grey and locked. In place, the root's transform cannot be edited, and the copy's
  own changes can be shown or hidden. Auto Save can be turned off for heavy prefabs
  ([prefab mode](https://docs.unity.com/en-us/engine/6000.0/manual/working-with-gameobjects/prefabs/editing-in-prefab-mode)).
- **Apply**: one property can go to the inner prefab or the outer one, so the target has to be picked
  ([apply one](https://docs.unity.com/en-us/engine/current/script-reference/unityeditor/prefabutility/applypropertyoverride)); applying everything always goes to the outermost
  ([apply all](https://docs.unity.com/en-us/engine/current/script-reference/unityeditor/prefabutility/applyprefabinstance)).
- **Unpack** breaks the link and keeps the look; nested prefabs stay linked. "Unpack completely" breaks those too
  ([unpack](https://docs.unity.com/en-us/engine/6000.0/manual/working-with-gameobjects/prefabs/unpacking-prefab-instances)).

Known traps:
- **Lists are changed by position.** Change the second entry on a copy, delete the first in the master, and the change now sits on the wrong entry
  ([6.6 manual](https://docs.unity.com/en-us/engine/6000.6/manual/working-with-gameobjects/prefabs/override/prefab-instance-overrides)).
- **Many overrides become hard to follow**; Unity points to variants instead (same page).
- **A master cannot point at something in the scene**; such a link can only live on the copy, and applying it fails without a message
  ([issue tracker](https://issuetracker.unity3d.com/issues/user-isnt-notified-when-a-reference-from-scene-is-applied-to-prefab-from-the-override-window-or-right-clicking-to-the-component) (s)).

## 2. Unreal

| | Level Instance | Packed Level Blueprint | Blueprint class |
|---|---|---|---|
| For | places: a house, a point of interest, a gameplay set-up | dense still scenery | a thing with its own logic |
| Logic inside | yes, but no Level Blueprint when embedded | none: only static meshes are kept | yes |
| Changes per copy | experimental | none | the variables its maker opened |
| While playing | embedded: dissolved into the world at cook. Standalone: streams as a level of its own | one actor, meshes drawn as instances | an actor |

First two columns: [Level Instancing](https://dev.epicgames.com/documentation/en-us/unreal-engine/level-instancing-in-unreal-engine). Third:
[Blueprints overview](https://dev.epicgames.com/documentation/en-us/unreal-engine/overview-of-blueprints-visual-scripting-in-unreal-engine).

- **Cost**: each standalone copy is another level to stream, so many of them are slow. Embedded, the default, joins the world's own grid instead (Level Instancing).
- **Per-copy changes came late.** They are experimental, and a policy class says which properties may be changed (same page). A reported bug: a changed
  value is lost when the construction script runs again after it
  ([UE-377760](https://issues.unrealengine.com/issue/UE-377760) (s)).
- **Editing in place**: one at a time, the rest greyed. Going in **clears the undo history**, and breaking an instance **cannot be undone** (Level Instancing).
- **From outside, pieces inside cannot be pointed at** by default; an experimental setting allows it (same page).
- **Opened variables**: the maker marks a variable with an eye, and only those can be set on a copy, in the details panel (Blueprints overview).
- **Construction script**: runs when the actor is made, and in the editor each time it is moved or a property changes, for set-up such as picking a
  material (Blueprints overview). Another Epic page says it does not run in play
  ([introduction](https://dev.epicgames.com/documentation/en-us/unreal-engine/introduction-to-blueprints-visual-scripting-in-unreal-engine) (s)); the
  [actor life cycle](https://dev.epicgames.com/documentation/en-us/unreal-engine/unreal-engine-actor-lifecycle) has it in every spawn, and that is the one followed here.

## 3. Godot
- **Everything is a scene.** A scene placed in another is a copy; a change to the source reaches all copies except for what a copy changed. Changed
  properties show a revert arrow ([instancing](https://docs.godotengine.org/en/4.6/getting_started/step_by_step/instancing.html)).
- **Closed by default**: only the copy's root shows (same page (s)). "Editable children" opens the inside of one copy. A guide advises it for a single
  exception, scene inheritance for anything to be reused, and no more than two or three levels of inheritance
  ([guide, not official](https://uhiyama-lab.com/en/notes/godot/editable-children-vs-scene-inheritance/)).
- **Inherited scenes cannot delete what they inherit**; people hide it or remove it in play (same guide). Our reading: a gap to avoid.
- **Shared resources** (a material, a shape) change for every copy until "Make Unique" is used (instancing page).
- **In the file**: each node has a name, its parent's path, and since 4.6 a unique id that survives a move or a rename. Values equal to the default are not
  written ([tscn](https://docs.godotengine.org/en/4.6/engine_details/file_formats/tscn.html)). That page does not explain how changes to editable children are
  written. From general knowledge they are node entries without a type under the copy's path, plus an "editable path" line: **unverified**.
- **Why the ids came**: with names and paths only, renaming or moving a node in the source lost the changes and the children that copies had put on it. About
  a dozen issues are listed in [the pull request](https://github.com/godotengine/godot/pull/106837), merged October 2025.
- **Names still go first, ids second**, for the sake of old files and copied nodes with the same id. One case stays wrong: a new node that takes an old
  one's name gets its changes (same pull request).

## 4. Figma
- **Free changes, but only to looks**: text style, fill, stroke, effects, swapping an inner instance. Order, position and structure inside an instance cannot be changed
  ([overrides](https://help.figma.com/hc/en-us/articles/360039150733)).
- **Component properties**: the maker gives the knobs a name and the copy shows them in one panel: show or hide, text, swap an inner instance (with a short
  list of preferred ones), variant, slot. The stated gain is less digging through layers and fewer wrong uses
  ([properties](https://help.figma.com/hc/en-us/articles/5579474826519-Explore-component-properties)).
- **Nested properties can be lifted** to the outer component's panel (same page).
- **Variants are for states, sizes and colours**; an on/off property saves making a variant for each combination (same page).
- **Slots**: a marked area where a copy may put its own content without breaking the link. The slot's place and layout stay the master's. It can be reset, and
  limits on how many things go in only warn. **Deleting the slot in the master deletes what copies put in it**
  ([slots](https://help.figma.com/hc/en-us/articles/38231200344599-Use-slots-to-build-flexible-components-in-Figma)).
- **Swapping** keeps changes by matching layer names, so a renamed layer loses them (overrides page).
- **Detach** keeps the look and drops the link ([detach](https://help.figma.com/hc/en-us/articles/360038665754-Detach-an-instance-from-the-component)).
- **Deleting the master leaves its copies**, and it can be restored from one of them
  ([create components](https://help.figma.com/hc/en-us/articles/360038663154-Create-a-Master-Component-to-reuse-in-Designs) (s)).
- **Several people**: the document is objects with ids and properties. The last write wins for each property, so two people on two properties do not clash. New
  ids carry the maker's own id. The server refuses a parent change that would make a loop
  ([how multiplayer works](https://madebyevan.com/figma/how-figmas-multiplayer-technology-works/)).

## 5. Large games, and two more engines
- **Bethesda, Skyrim**: 2 kit artists and 8 level designers made over 400 interiors from 7 dungeon kits. A change to a kit shows everywhere at once, which
  also spreads mistakes. Players tire of repeats, and notice small clutter before big architecture
  ([kit talk](https://gamedeveloper.com/design/skyrim-s-modular-approach-to-level-design)). Our reading: a kit is a set of single pieces that snap, not a prefab.
- **Bethesda, Fallout 4**: "Create Pack-In" saves a **copy** of the picked objects as one thing to place
  ([wiki](https://falloutck.uesp.net/wiki/Tutorial) (s), the page refused to open). Whether placed ones follow later edits: **unverified**. Starfield's kit has
  them too, a group that acts as one object ([news post](https://nexusmods.com/news/14993) (s)).
- **CD Projekt, Cyberpunk 2077**: the world was built and assembled from a hierarchy of prefabs
  ([GDC listing](https://gdcvault.com/play/1028981/Building-Night-City-The-Technology)); a studio head likened it to Lego
  ([interview report](https://gamingbolt.com/cyberpunk-2077-uses-an-overhauled-streaming-system/amp)). How changes per copy work is not public in what was found.
- **Rockstar, GTA V**: no word from Rockstar found. Modding documents show interiors placed as instances of one definition; the community tool needs a button
  press to refresh them after the definition changes ([Sollumz](https://docs.sollumz.org/documentation/maps/entities.md)). The game has calls to switch **named
  sets of objects** in an interior on and off, and to tint them ([list of calls](https://www.lcpdfr.com/resources/nativedb/index/interior/)). Our reading: one
  interior with switchable sets gives many looks without many copies.
- **Sucker Punch, Infamous**: reused buildings openly and were surprised how little players minded; turned hexagonal blocks of city to vary them
  ([GDC report](https://www.gamedeveloper.com/game-platforms/gdc-i-infamous-i-open-world-trickery)).
- **Ubisoft and Guerrilla**: nothing found that describes prefabs. Nothing is claimed.
- **Roblox packages**, the closest to what we want to do, and it has just changed:
  - Before: an edited copy stopped updating, and mass updates skipped it. The root's name and place never counted as edits. Attributes on the root were the
    settings: a copy's own values survive an update, the others take the new defaults
    ([packages](https://create.roblox.com/docs/projects/assets/packages.md)).
  - Since October 2026, in beta: edits are kept as overrides and laid on again after each update. The copy's value wins; **if the master deleted the piece, the
    override is dropped**; a script is overridden whole or not at all; changes inside a nested package are kept on the outer one
    ([announcement](https://devforum.roblox.com/t/studio-beta-package-overrides-and-usability-improvements/4936628)).
- **O3DE**, the closest to our file: prefabs are JSON, entities keyed by id, a nested prefab is its source file plus a list of JSON patches.
  - A patch that fails is skipped with a warning and the rest are applied. Loops are caught while loading. Only the entities that changed are rebuilt. The
    level itself is a prefab ([developer guide](https://docs.o3de.org/docs/engine-dev/architecture/prefabs/)).
  - Changes are stored in the file that **holds** the copy, so the rule is "where you are editing is where it is saved"
    ([tutorial](https://docs.o3de.org/docs/learning-guide/tutorials/entities-and-prefabs/override-a-prefab/)).
  - Its first system let everything be changed everywhere. Users found overrides confusing, and accidental ones lost work
    ([why they rebuilt it](https://o3de.org/creating-a-prefab-system/)).

## 6. Knowing which piece is which

| | How a piece is known | Renamed or moved in the master | Deleted in the master |
|---|---|---|---|
| Unity | id in the master's file | the change holds (our reading: the id is the target) | kept as "unused", comes back if the piece does, cleared by hand ([page](https://docs.unity.com/en-us/engine/6000.0/manual/working-with-gameobjects/prefabs/override/unused-overrides)) |
| Godot before 4.6 | name and path | the change could be lost | no source found |
| Godot 4.6 | path, then id | holds | no source found |
| Roblox beta | not said | not said | dropped |
| O3DE | id in the patch's path | our reading: holds | patch skipped, with a warning |
| Figma, on a swap | layer name | lost | no source found |

- **Renamed property**: Unity loses the change unless the code says what the old name was (unused overrides page).
- **Inside nested copies** a piece needs a path: this copy, then the piece. Figma's ids for such layers look like a chain of ids joined with semicolons
  ([forum](https://forum.figma.com/ask-the-community-7/can-t-get-node-with-prefix-i-9560) (s), not documented).

## 7. Made during play
- **Unity**: `Instantiate` copies the object with its children and components and **keeps no link** to the prefab. What is switched on wakes inside the call
  ([Instantiate](https://docs.unity.com/en-us/engine/6000.0/script-reference/unityengine/object/instantiate)). A call that keeps the link exists in the editor only
  ([InstantiatePrefab](https://docs.unity.com/en-us/engine/current/script-reference/unityeditor/prefabutility/instantiateprefab) (s)).
- **Unreal**: a plain spawn runs construction straight away. A deferred one lets values be set first, then finishes. Marking a variable "Expose on Spawn" does
  the same ([life cycle](https://dev.epicgames.com/documentation/en-us/unreal-engine/unreal-engine-actor-lifecycle)).
- **Godot**: `instantiate()` builds the nodes, nested scenes too ([PackedScene](https://docs.godotengine.org/en/latest/classes/class_packedscene.html)); the
  maker then adds them to the world. The advice is that a gun sends a signal and the world makes the bullet, so the bullet does not belong to the gun
  ([signals](https://docs.godotengine.org/en/stable/tutorials/scripting/instancing_with_signals.html)).
- **Pools**: for things made often with few alive at once. What was used has to be put back to its start: speed, timers, listeners, animation, particles. Give
  a pool a top size, and catch a thing handed back twice
  ([Unity pooling](https://docs.unity.com/en-us/engine/current/manual/analysis/performance-memory/managed-memory/optimizing-code-managed-memory/reusable-code)).

## What this says we should do

These are recommendations drawn from the above, written without reading our own code; field names are only examples.

**Identity**
- A master has an id. Every piece in it has an id of its own, made once, never reused, never built from its name or place in a list.
- New ids carry the maker's session, so two people never make the same one.
- A piece in the world is a path: `copy id / piece id`, longer when nested. Scripts, graphs, missions and undo use that path.
- Duplicating a piece inside a master gives it a new id. Duplicating a copy keeps the piece ids and gives a new copy id.
- Anything in a list that may be changed on a copy (path nodes, graph nodes, materials) has an id too. A list without ids is changed whole or not at all.

**What is stored**
- The world file gets a list of masters, each with its pieces, its settings and a version number. A copy is one entity:

```json
{ "id": "k7.12", "kind": "prefab", "of": "stall", "at": [0, 0, 0], "turn": 90, "name": "Stall 3",
  "set":     { "sign": "Achumɔ", "lit": true },
  "changes": { "p4": { "colour": "#c33" } },
  "removed": ["p9"],
  "added":   [ { "id": "k7.13", "in": "p1", "kind": "model" } ] }
```

- Only differences are written. Name, place, turn and group belong to the copy and never count as a change. Scale of the whole copy: also the copy's own (we
  differ from Unity here, as a placed thing's size is mostly about where it stands).
- A copy without changes is a few bytes and uses the drawing of every other copy.

**Settings and free changes: both, settings first**
- **Settings** are what the maker opens, with a name, a kind and a limit: number, text, colour, switch, choice, swap (with a list of allowed things), and a link
  to something in the world. One setting may drive several pieces. Scripts and graphs read and set the same settings.
- **Free changes** to single pieces are allowed, but the copy is closed by default: a click picks the copy, and "Open this copy" lets its pieces be changed.
  Each change is marked, listed in one place, and can be undone alone.
- A script or a graph is replaced whole on a copy, never partly. Its settings are what a copy changes.
- **Slots** later: a marked spot where a copy puts its own things. "Added" above already holds them.

**Nesting**
- A prefab may hold copies of others. A loop is refused when it is made, and again on load and by the server.
- Changes to an inner copy are stored on the outermost thing being edited. Inner settings can be lifted to the outer panel.
- A depth limit (five, say), to keep loading bounded.

**Variants**
- A variant is a master whose base is another master, with the same `set`, `changes`, `removed`, `added`. No second mechanism. Two levels are advised; a switch or
  a choice is better than a variant for one small difference.
- Order, weakest first: base master, variant, outer prefab's changes, the copy's settings, the copy's changes.

**Editing the master**
- In place by default: the world goes grey and cannot be picked, a bar says "Editing Stall: 42 copies will change". Alone as the second choice, for big or dark places.
- Undo goes on working through entering and leaving. A change shows in all copies at once, and only the changed pieces are rebuilt.
- Saving is the world's Save. No separate file to forget.

**Apply, revert, detach**
- Apply: one change or all, to a target that is named ("to Stall", "to Market row"), with how many copies it touches. A link to something in the world cannot be
  applied, and it says why.
- Revert: one property, one piece, or everything. Place and name stay.
- Detach: becomes ordinary entities in a group, the same look, with fresh ids; links from scripts are carried over; inner copies stay linked. It can be undone.
- Deleting a master that has copies asks: detach them all, or cancel.

**When the master loses a piece**
- The change is kept but asleep, shown as "2 changes have nothing to change", and one button clears them. If the piece comes back (undo, or another person), so
  does the change. Never dropped silently.
- A renamed property is carried over by a table of old names, on load.

**Undo and several people**
- Operations: make master, change master piece, set a setting, change, add, remove, revert, apply, detach. Each names ids and one property, and the last write
  wins for each property.
- Apply and detach touch many things and go as **one** operation, so undo takes one step and nobody sees half of it.
- One edits a master while another changes a copy: no clash, as they are stored apart.

**During play**
- `spawn("stall", place, { sign: "..." })`: values go in **before** anything inside starts. It gives back a handle; `handle.part("till")` finds a piece by a name
  the maker gave it, not by its path.
- A spawned copy keeps no live link and is not written to the world file. Saved games keep the master, place, settings and changed state.
- Masters are worked out once when loaded (pieces, models, bounds), so a spawn only fills in numbers. Nothing is loaded at that moment.
- The engine pools by itself. Whoever writes the script only says spawn and remove; the engine puts back state, timers and listeners. A cap for each master.
- The same master with different settings must not need its own materials where a number per instance will do.

**Traps to keep off**
1. Names or list positions as identity (Godot before 4.6, Unity lists).
2. Everything open to change everywhere (O3DE's first system).
3. A copy that stops following because one thing in it was touched (Roblox before the beta).
4. Losing undo on going into or out of the master (Unreal).
5. Set-up that runs again and wipes the copy's own values (Unreal): settings and changes are always laid on last.
6. A shared material edited on one copy and changed on all (Godot).
7. Each copy streamed or drawn as a thing of its own (Unreal standalone): in the game, copies dissolve into the same instanced drawing as everything else.
8. A crowd of the same copies side by side: vary the small things first, with settings and a choice picked from the copy's id.

**Order to build**: ids and the copy entity; place, follow, detach; settings; free changes with the list and revert; edit in place and apply; nesting; spawn and
pools; variants; slots.

## Not verified
- How Cyberpunk, GTA V (from its maker), Ubisoft's and Guerrilla's tools handle differences per copy: no open source found.
- Whether Fallout 4's and Starfield's pack-ins follow their master after they are placed.
- How Godot writes changes to editable children, and what it does with a change whose node was deleted.
- Whether Figma keeps a slot's own content when the rest of the main component changes: the help page does not say.
- O3DE's form of a prefab while playing ("spawnables"): not looked into far enough to say.
