# three-pinata, vendored

Dan Greenheck's three-pinata (MIT, `three-pinata/LICENSE`), the library under `lib/src` of
https://github.com/dgreenheck/three-pinata, copied as it is (`cp -R`, tests left out) on 15 Nov 2026 at its commit
`26c746f` (12 May 2026). Kobina asked for it on 15 Nov 2026: "let's get git@github.com:dgreenheck/three-pinata.git and
build our cracking method into for the destruction".

We use its slicer (`fracture/SliceFragment.ts`: a closed mesh cut by a plane, each cut closed with a face of the inside
material) and its triangulators; not its Voronoi fracture. Our side is `../crackPattern.ts` (where a blow cracks a face
and which pieces it frees) and `../crackFracture.ts` (those pieces cut out of a solid with the slicer, their broken faces
made rough). Changed only at seams marked `ACCRA`; everything else is byte for byte his. To take a newer version: copy
`lib/src` again (without `__tests__`) and put the seams back.

## Seams

| File | What |
|---|---|
| `three-pinata/entities/TriangulationPoint.ts` | `import type { IBinSortable }`: our `verbatimModuleSyntax` keeps a plain import, and the interface is no runtime export (the page would fail to load) |
| `three-pinata/triangulators/ConstrainedTriangulator.ts` | `override triangulate()` (our `noImplicitOverride`) |
| `three-pinata/DestructibleMesh.ts` | `override dispose()` (the same) |
