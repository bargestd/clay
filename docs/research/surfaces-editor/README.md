# Surfaces and editors: research (22 Dec 2026)

Kobina asked for the game's materials (POM ones too, as La-Palm's thatch) on things in the model editor, every texture
under one roof, painting, segmentation and UV tools, and a rethink of every editor's look and feel. This is research
and a concept. Nothing in the game or the editors was changed, and no benchmark was run.

- `page/index.html`: the findings, with a working mock-up of the editors in one frame (materials, relief, painting,
  UV sheet, density, search, undo). Open it through the dev server: `/docs/research/surfaces-editor/page/index.html`.
- `01-painting-uv-segmentation.md`, `02-material-library.md`, `03-editor-experience.md`: the three reports, with sources
  and what each could not verify.

`page/mock.js` and `page/mock.css` are the concept editor, `page/view.js` its small WebGL2 view, `page/page.js` the rest
of the page. The scans in `page/tex` are CC0 (Poly Haven, ambientCG), the icons Lucide (ISC). `page/img` holds
screenshots, so it stays out of git.

## In short

1. The editors feel off because there are several of them: tools, undo, theme and close button sit in different places.
2. There are nine ways to say what a surface is made of. Thatch is missing from the model editor's list, and needs
   coordinates that run with the roof, which a plain face does not have.
3. Proposal: one record per material and one picker; coordinates by box, from an edge, along a path or unwrapped;
   relief capped by the preset; painting as small masks over tiled materials, never one huge picture per building.
4. Proposal: every editor in one frame. Edit a thing where it stands, tools always in the same place, seven tool
   families in place of 27 tools, one accent colour, regular and compact rows.
5. Order: quick relief, records and picker, materials on models, the frame, parts and trims, rules then paint, UVs and
   decals, one packing.

Open: Kobina's calls are listed at the end of the page.

Correction, 22 Dec 2026: thatch, zinc and bamboo do go on any sloping face without coordinates of its own (`src/gen/landmark.ts`
`finish`); only flat faces, the fringe, the cut edge and the underside need more. They are in the finish list since the
quick relief (`docs/worklog/editor-relief-session.md`). Kobina, 22 Dec: things are edited in the city by default.
