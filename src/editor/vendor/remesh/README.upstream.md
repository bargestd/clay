# Remesh

Turns a 3D model into a clean mesh with far fewer faces and bakes the original's look onto it, in the browser.
The work is done by a Rust core compiled to WebAssembly; the view is three.js. Built the way Clay
(`accra-above-1-files`) is built, on Clay's own installed packages.

- **Quads**: a field-aligned quad mesh at the face count you ask for (Instant Meshes), for organic shapes.
- **Triangles**: edge-collapse decimation that keeps hard edges and open borders, for panels and machines.
  Chosen for you when a model is many open pieces (a car's parts).
- **Bake**: new UVs, then base colour, normal, and occlusion/roughness/metalness textures baked from the
  original at 512 to 4096. The normal map carries the detail the new mesh no longer has in its shape.
- **Save**: GLB (triangles, tangents, textures inside), OBJ (quads kept as quads), the textures as PNGs.

## Run

```bash
npm run setup   # link Clay's node_modules, copy three's Draco decoder (no downloads)
npm run dev     # http://127.0.0.1:5183
```

Drop a `.glb`, `.gltf` (with its `.bin` and images), `.obj` or `.fbx` on the page, or use the sample.
`?model=<url>` opens a model by address.

After changing the Rust core:

```bash
npm run wasm    # cargo (offline) + wasm-bindgen + wasm-opt -> src/wasm/pkg
```

The core without a browser, for checking and timing (writes an OBJ and PNGs to `out/`):

```bash
npm run test:core -- blob out/blob 2000 1024
```

## How it works

| Stage | Where | What |
| --- | --- | --- |
| Read | `src/loadModel.ts` | Every mesh in world space as flat arrays; materials' numbers; textures' pixels |
| Prepare | `wasm/remesh-core/src/source.rs`, `bvh.rs` | Weld positions into one surface; a tree for nearest-point and ray queries |
| Quads | `quad.rs` | Instant Meshes through the `quadrs` crate, solved at twice the edge length the count asks for (a pure quad mesh is the quad-dominant one split once). A very dense model is first reduced to a few dozen triangles a quad |
| Triangles | `decimate.rs` | Quadric error edge collapse; creases and borders weighted to stay |
| Clean | `poly.rs` | Drop broken faces, fix edges with three faces, face every piece the original's way, close the holes the quad extraction leaves (not the openings the model has), relax, pull onto the original |
| UVs | `atlas.rs` | Group faces by direction, flatten each group, pack at one scale |
| Bake | `bake.rs` | Per texel: the point of the original along the new surface's normal, its material there, its normal in the new tangent space; then spread the charts' edges |
| Show | `src/viewer.ts`, `src/worker.ts` | The worker posts the mesh as soon as it has UVs and the textures when baked; the view draws original and result under one camera across a divider |

## Limits

- Rigs and animation are not carried: a skinned model is taken in its bind pose.
- Quads suit one continuous surface. Thin parts narrower than a quad are lost at low counts.
- UV charts are flat projections: fine for baking into, not laid out for painting by hand.
- Glass (transmission) is baked as its base colour; alpha is kept in the base colour texture.

## Credits

- Instant Meshes: Jakob, Tarini, Panozzo, Sorkine-Hornung, "Instant Field-Aligned Meshes" (2015).
- [`quadrs`](https://github.com/vidstige/quadrs) (MIT): the Rust implementation used for the quad fields.
- Quadric error metrics: Garland and Heckbert (1997).
- three.js (MIT), wasm-bindgen (MIT/Apache-2.0).
