# The forest: what Clay must give as an engine

2 January 2027. Kobina: what an engine like Unreal provides is the measure, users build their own versions of things (a cloud system of a
developer's own, say) with Clay's tools, SDK and plugins, and Accra's things are trees to try parts on, never the forest.

- [`unreal.md`](unreal.md): what Unreal gives its users and how each part is extended or replaced, with links; and Unity, Godot and Bevy in short.
- [`clay.md`](clay.md): what an empty Clay project can do today, from the code. Read, not run. Its largest claims were checked again by hand.
- The list and the order of work: [`docs/ENGINE-GAPS.md`](../../ENGINE-GAPS.md).

## Found

1. **An empty project gets a small part of what the repository holds.** It places models, lights, areas and prefabs on flat ground, runs scripts, turns five
   packs on (sky, water, plants, cars, people), and exports. Physics, a player, sound, effects, graphs, tables, panels and saved games work only in the city.
2. **No system can be swapped.** The five packs are named one by one in five files. The sky, clouds and light are our own classes, joined directly.
3. **Plugins stop at the editor.** None runs in an exported game, and the strongest hooks are kept for our own.
4. **Unreal's strength is not its list of features.** Nearly all of it is kinds a user makes more of; a field said once shows in the editor, the graphs and the
   save; and plugins add kinds beside Epic's.
5. **Clouds are where Unreal itself is weak.** One can change what its clouds are made of, but no documented slot for another cloud system was found.
   Unity's HDRP has one, and it is the better pattern.

## Decided (2 Jan 2027; Kobina can change any)

1. **A system goes in by a door, and ours use the same one.** It says: its name and what it takes the place of; its settings, as fields; what it costs on each
   quality; how it loads, steps, draws and ends; which files it needs. The editor draws its settings from the fields. The five packs are moved onto it.
2. **A door has a written contract.** For clouds: told the camera, the sun, the wind, the time and the quality; gives the picture over the sky, the
   shade on the ground, and what reflections and the sky's light see. What it does not give has a plain stand-in, so a simple one is short to write.
3. **It lives in the project** or in a plugin, which gets a second half that runs in the game. The export takes along what is used.
4. **Three ways in, each needing less code**: a whole system in a script or Rust; a shader or a graph put into ours; our settings changed.
5. **Trusted code**, as decided for plugins on 31 Dec: a system runs in the page with the game.
6. **The proof**: with the SDK alone, somebody else's clouds stand in the same menu as ours, save, shade the ground, show in reflections, keep to
   every quality, answer a script, and go out with an exported game. Every step that needs our code changed names a missing part.
7. *Turned down:* copying Unreal's list feature by feature. Without the doors each would be one more fixed thing.

## Not known

- Unreal's pages were read through a summarising tool; some only as search results (marked in the report). Its source was not read.
- HDRP's contract is from the pages of version 15, its menu from version 12.
- What a door costs in frame time is not measured. Moving the sky behind one must leave the city's picture and its frame as they are.
