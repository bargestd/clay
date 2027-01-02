# Prefabs

2 January 2027. Reports: [prefabs.md](prefabs.md) (with links). Kobina asked for short notes in the reply, so there is no page.

## Found
- Unity keeps a link and the fields that differ, by the piece's id; where the copy stands is the copy's. Changes to lists kept by position break.
- Godot kept pieces by name, and renaming lost changes; ids were added in 4.6. Roblox copies stop following once edited.
- O3DE's small patches are closest to ours. Having everything open at once confused people. Figma's named settings are the friendliest part of any.
- Not verified: how Cyberpunk, GTA V, Ubisoft and Guerrilla keep a copy's differences.

## Decided
1. The file has each prefab once; a copy is where it stands plus what differs. In memory its pieces are ordinary things, so drawing, lights and scripts need to know nothing.
2. Pieces go by id. A change to a piece that is gone is kept asleep and comes back with it.
3. Settings with a name: whoever places a copy sets them without opening it.
4. One copy is open at a time, either for itself or for the prefab, and a bar says which. Undo is the editor's own.
5. Prefabs within prefabs (six deep, never within itself), and variants that follow their base.
6. Pieces can be models, lights, areas, effects, sounds, texts, cars and people. A new kind of thing joins with a line in `wasm/clay-doc/src/prefab.rs` and its answers in `src/editor/prefab/piecers.ts`.
7. The engine comes with no prefabs of its own.

## Not built
Putting prefabs into the world from a script; slots; pictures of prefabs in Assets; while a copy is dragged only its models and lights go along; prefabs shared between projects.

## Checked
`node tools/editor/prefabcheck.mjs` on `playground/editor.html`: 18 checks, one of them camera shakes. 500 copies of 3 pieces: placed in 49 ms, one moved 2.3 ms, the prefab changed for all 7.0 ms; file 41 KB against 196 KB laid out. In the city's editor and in every project since 2 January 2027 (Kobina: "put them in"), with camera shakes: tried in a new project (`blankprojectcheck.mjs`), an exported game (`exportcheck.mjs`) and the city (`cityscriptcheck.mjs`). Frame times not measured.
