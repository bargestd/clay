# Road markings made editable (3 Dec 2026)

Kobina, 3 Dec 2026: "road marking also look flat ... I also can't quite edit road markings". The parent session took
"flat" (the decal shader in `src/render/roadMaterial.ts`). This session made the markings editable in the world editor,
with the city's kerbs as the template. Nothing is committed or staged.

## What was built

- **City markings can be picked.** A click on the paint picks the marking (`mark:<block>:<j>`). Its line shows with
  nodes: drag a node along the ground, double-click the line to add a node, double-click a node to remove it. The Move
  and Turn gizmo moves and turns the whole marking. Delete or the eye takes it out, and undo brings it back. Each block
  has a "Markings" group in Entities with one row per marking line ("Lane line 120", "Stop line 186" and so on).
- **Properties** (built as panel config): Style (13 styles, arrow types included), Colour (white or yellow), Width,
  Wear (0 fresh to 1 worn), and Dash and Gap for "Dashes (your lengths)". It also has a Turn round button for the
  styles where direction matters, "Paint as the city has it", and the Path section (length, points, "Back to where it
  was").
- **The Draw Marking tool** is under Roads, between Kerb and Pavement. Its bar sets Style and Colour, or Arrow for an
  arrow. Each click lays a point, and Enter or a double-click finishes. A hatched area is drawn as a closed outline. A
  new point snaps to a marking's node within 0.6 m. Drawn markings go under "Drawn markings".
- **Generation**: `src/gen/roads.ts` applies the edits inside the markings loop (an O(1) lookup per city line) and then
  lays the drawn markings. Drawn markings are cut to the chunk with `clipLine`; a hatched area goes through
  clipRings, earcut and drape.

## world.json schema

```ts
blocks["ci,cj"].markings = {
  edits?: Record<string, MarkingEdit>;   // key: the line's index among the block's road lines (k - line.first), as kerbs
  added?: MarkingLine[];                 // drawn markings, kept in the block of their first point (crossings indexed)
}
type MarkStyle = 'solid' | 'dash' | 'laneDash' | 'customDash' | 'double' | 'dashSolid' | 'solidDash' | 'edge' | 'stop'
  | 'zebra' | 'giveWay' | 'hatch' | 'arrow';
interface MarkingEdit { hidden?; pts?: [x, y][]; style?; colour?: 0 | 1; width?; wear?; dash?; gap?; arrow? }
interface MarkingLine { id; pts; gaps?; style; colour?; width?; wear?; dash?; gap?; arrow?; closed?; hidden?; name? }
```

What a city edit stores:
- only the fields that differ from the city's;
- a style only if it differs from the line's own;
- `pts` only if a node moved more than 2 cm;
- if a drawn marking replaced it, `{hidden: true}` and nothing else.

`MarkingLine` has `id` and `name`, which the brief's schema did not have. The editor needs them to tie a drawn marking
to its row and keep its name.

## Decal kinds emitted, per style

Checked by reading `aPrm` of the live `decals_44_7` mesh after each change (kind / size byte / seed):

| Style | Kind | Size byte | Seed |
|---|---|---|---|
| solid | 2 | colour | |
| dash (3 in 9) | 1 | colour | from the line |
| laneDash (3 in 12) | 3 | colour | |
| customDash | 22 | colour, plus dash in 0.25 m steps << 2 (3 m: 48) | gap in 0.25 m steps (6 m: 24) |
| double | 17 | colour | |
| dashSolid / solidDash | 18 / 19 | colour | |
| edge | 4 | colour | |
| stop | 5 | colour | |
| zebra | 6 | colour | |
| giveWay | 21 | colour | |
| hatch | 20 (triangles) plus kind 4 edge ribbons 0.15 m wide | colour, plus stripe width in 0.05 m steps << 2 (0.3 m: 24) | |
| arrow | 14 | arrow type 1 to 6 | 0 |

Fade = round(255 × (1 − 0.7 × wear)), so a fresh line is 255. An edited city line with no Wear set keeps the city's own
fade. For example, Stop line 186 restyled to yellow dashes was emitted as kind 1, size 1, fade 174.

## Tested in the editor (:5302, High, 1280×800), with shots

The shots are in `docs/screens/look/markings-edit/` (git-ignored). The test spot is the junction in block 44,7, near
(2120, -6085).

1. `01`: city Stop line 186 picked. It showed its outline, two nodes, and Properties.
2. `02`, `03`: a node dragged 3.5 m. The line went from 9.3 m to 11.6 m, and the paint followed once the block was
   remade.
3. `04`, `05`: Colour set to yellow and Width to 0.8 m. The paint turned wide and yellow.
4. `06`, `07`: Style set to centre dashes. A yellow 3 m dash was drawn, and Width went back to the style's 0.12 m.
5. `08`, `09`: Delete. The paint and the row went, and the edit became `hidden: true`. Undo brought both back.
6. `10` to `15`: drew a dashed line, a double line, a stop line and a hatched area (4 points, closed) with Draw
   Marking.
7. `16`, `17`: saved, reloaded the page, and all four drawn markings and the city edit were still there. The emitted
   kinds after the reload were the same as before.
8. `18` to `20`: gizmo move and turn on the drawn stop line.
9. `21`, `22`: a double-click on the line added a node (2 to 3 points), and a double-click on the node removed it.
10. `23`: Entities → Isolated blocks → Block 44,7 → Markings, with 97 rows (the block has 97 marking lines).

All 13 styles' decal kinds were also checked on the live mesh by restyling one drawn line through each style.

After the test, `public/edits/world.json` was put back exactly as it was. It was unchanged on disk since 19 Nov, and
the snapshot is byte-identical to HEAD. The save had also rewritten `city-edits.json` with identical content (no diff).

## Not tested, or broken

- **Kinds 17 to 22 are not drawn yet.** `roadMaterial.ts` is unchanged at HEAD, so the double line, dashed beside
  solid, the hatch's stripes, give-way triangles and custom dashes are emitted but invisible. Only the hatch's outline
  shows, because it is kind 4. Shot `15` shows the double line missing, and that is why. **Their look is not checked.**
  It needs the parent's shader and a look-check.
- **Arrows are white only.** An arrow's size byte holds its type, so it has no colour bit. The Colour select is
  replaced by Arrow for an arrow.
- **A roads-stage bake does not carry marking edits.** City marking edits are keyed by line index, like kerbs used to
  be. `tools/editor/bakepacks.py` does not carry markings, so a rebuild that renumbers lines puts the edits on the
  wrong lines. Drawn markings are not affected.
- **Changing Style resets Width to the new style's default**, and drops an arrow type or custom dash lengths that the
  new style does not use. Before that fix, a style cycle left `arrow: 1` stored on a dashed line.
- **A hatched area larger than a block** is not drawn in a block it covers without any point or edge inside. This is an
  edge case of `crossesRect` and was not tested.
- **The gizmo drags turned the camera too** (shots `18` and `19`). This happened only when the synthetic drag pressed
  without hovering first. With a hover first (`20`), the camera did not move. It is a test-harness artefact, not seen
  with a real mouse; not investigated further.
- City rows keep the city's name ("Stop line 186") after a restyle.
- The editor's status line kept the draw tool's last message after the tool finished. This is the existing `draw.ts`
  behaviour. The wrapped status made the canvas shorter for a moment.
- Not exercised: Ctrl or ⌘ multi-pick of nodes, Shift range, the node context menu (break, join), Turn round, a drawn
  arrow, a marking crossing a chunk border, and the Low and Medium presets.
- `tsc`: none of this session's files has an error. The 10 errors left are all in `src/editor/model/session.ts`,
  another session's model-editor work in progress.

## Perf

```
Perf: editable road markings
Scales with: edited or drawn markings in a chunk, and only when that chunk's road base is made (worker, generation
  time). Nothing per frame, no new draw, pass, material or shader: markings ride the road decal mesh that already exists.
Road base gen, chunk 44,7 (worker, High, genMs from streaming, 8 alternating A/B rounds, median):
  no marking edits 85.3 ms -> 1 city edit + 4 drawn markings 87.1 ms (+1.8 ms; rounds range 82-178 ms, within noise)
Frame: unchanged by construction (no per-frame code). Not measured with the bench.
Main thread: only while editing (a pick test on click; a 500 ms timer that asks for the road bits round the camera).
Worker: the editor worker sends the marking lines of each block once (transferred buffers).
Per preset: the same on all four (gameplay data; the decals already follow each preset's road detail range).
Not measured: the code before this change (the "no edits" run on the new code stands in as the baseline; an unedited
  city line costs one optional lookup); other machines.
```

The road base already takes about 85 ms per chunk, which is over the 50 ms worker-job rule. That was true before this
work.

## Files

- New: `src/gen/markings.ts` (styles, decal kinds, widths, wear and fade, size byte),
  `src/editor/modules/markings.tsx` (module, picking, Draw Marking tool and bar, rows),
  `src/editor/panels/marking.tsx` (Properties).
- Edited:
  - `src/data/worldEdits.ts`: types.
  - `src/gen/roads.ts`: edits in the markings loop, drawn markings, the hatch, `arrowQuad`, and a `ribbonDecal` with a
    size and seed.
  - `src/gen/worldEdits.ts`: drawn markings in the crossing index.
  - `src/workers/editor.worker.ts`: the marking lines in BlockRoadBits.
  - `src/editor/vendor/sculptor/core/types.ts`: `marking` and `marking.draw`.
  - `src/editor/vendor/sculptor/ui/Toolbar.tsx`, `src/editor/icons.tsx`, `src/editor/pathCursor.ts`.
  - `src/editor/panels/index.ts`, `src/editor/modules/index.ts`.
  - `.claude/launch.json`: the `accra-markings` config on :5302.
