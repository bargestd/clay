# Vendored: Remesh

Kobina's remesher (`~/WebstormProjects/remesh`, not a git repository), copied with `cp` on 19 Nov 2026 for the model
editor's Remesh tool (`src/editor/model/remesh.ts`, which is the only thing that talks to it):

- `worker.ts`, `protocol.ts`: its `src/worker.ts` and `src/protocol.ts`, byte for byte.
- `wasm/pkg/`: its built Rust core (`src/wasm/pkg`: wasm-bindgen 0.2.129, `--target web`).
- `README.upstream.md`: its README.
- The crate's source is in `wasm/remesh-core` (its `src`, `examples`, `Cargo.toml`, `Cargo.lock`), for the record and
  for rebuilding; this project's `tools/build-wasm.mjs` does not build it. To refresh: `npm run wasm` in the remesh
  project, then copy the four paths again.

The model editor uses the remesh stages only (decimate, quads). The worker goes on to unwrap and bake textures; the
editor lets it go as soon as the mesh is posted, since a hand-built model's look is its materials, not textures.

```bash
R=~/WebstormProjects/remesh
cmp $R/src/worker.ts src/editor/vendor/remesh/worker.ts && cmp $R/src/protocol.ts src/editor/vendor/remesh/protocol.ts \
  && diff -r $R/src/wasm/pkg src/editor/vendor/remesh/wasm/pkg && diff -r $R/wasm/remesh-core/src wasm/remesh-core/src
```
