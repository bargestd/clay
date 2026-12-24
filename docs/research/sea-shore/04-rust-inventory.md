# What in the sea and the shore can be Rust

Read on 22 Dec 2026 from the code in this checkout. `G/` is `src/render/gpuocean`, `W/` is `src/render/water`. Apart from
the ground sampler (`wasm/accra-ground`), nothing of the sea has a Rust twin today. No speeds were measured for this list:
the times quoted are the ones already written in the code's own comments.

## Every frame, on the main thread

| What | Where | Size of the loop | Rust? |
|---|---|---|---|
| The swash chain: 160 columns of 64 nodes, 4 substeps | `G/vendor/chain.js:197` stepColumn | 40,960 node steps; the whole chain is noted as "1 ms CPU a frame" (`G/host.ts:274`) | Yes, first; SIMD across the columns |
| The sea level that drives each column | `G/vendor/chain.js:260` sampleWaveLevel | 160 x 8 x 5 = 6,400 bilinear lookups; needs the 1.3 MB noise in wasm | Yes, with the chain |
| Smoothing and packing the columns for the upload | `G/vendor/chain.js:172-195` | 256 KB a frame | Yes, with the chain |
| Moving the chain's window along the shore | `G/vendor/chain.js:84` shiftWindow | on a shift | Yes, with the chain |
| Whether sea or inland water is in view | was `scenes.ts` sweep | 2,304 lookups each | **Done** on 22 Dec by the beach session (`wasm/accra-ground/src/seen.rs`) |
| The nearest stretch of coast | `accraCoast.ts:182` nearestMainArc | 512 distances, twice | Yes |
| Which blocks of the grid are in view | `G/host.ts:580` | 256 blocks an instance | Yes |
| The wave height under a point | `G/vendor/chain.js:282` sampleWaveHeight | a few | Yes: the same kernel as the buoys and the waders |
| Uniforms | `ocean.js`, `waveField.js` | no loop | No: GPU calls |

## A few times a second

| What | Where | Rust? |
|---|---|---|
| Floating boats and buoys, 200 lookups a hull, 20 or 30 Hz, in the place worker | `src/gen/place/buoy.ts:59` | Yes |
| Tracing a new stretch of coast (a spike when it happens) | `accraCoast.ts:63, 90-129` | Yes, beside `accra-ground` |
| Sea life | `src/gen/place/seaLife.ts:174` | Yes, second wave |

## At load

| What | Where | Rust? |
|---|---|---|
| Inland water: 19.7 million cells, noted as 0.7 s | `W/water.worker.ts:347` | Yes: the largest win at load |
| Sheltered water, the sea's extent and outline | `W/water.worker.ts:298, 178`, `src/gen/seaOutline.ts` | Yes |
| The distance transform they share | `src/gen/distance.ts:6` | Yes, the first of this set |
| The waves' noise: fifteen 256 x 256 FFTs, on the main thread | `G/vendor/noise.js` | Yes, and off the main thread |
| Grid blocks, terrain maps | `G/host.ts:137`, `terrainMaps.ts:133` | Yes |
| Sea life's models | `seaLife/models.ts:832` | Low |

## On an edit

The sea bed (`water.worker.ts:218`, noted as 0.3 to 0.7 s), strokes (`strokes.ts:253`), water placing
(`place/water.ts:66, 211`): yes, last.

## How

- One crate, `accra-sea`, built twice by `tools/build-wasm.mjs`: a small build for the frame (wave sampler, chain,
  sweeps, culling) and a `bake` build for load time (transforms, inland, sheltered, extent, bed, noise).
- `chain.js` stores 32-bit numbers and computes in 64-bit. Bit for bit needs 64-bit in Rust; four columns at a time needs
  32-bit and an agreed tolerance. The proof is a recording of the chain's inputs and outputs, played through both.
- `G/host.ts` can be handed the Rust chain in place of `ChainSim` with no edit to the vendored files, if the fields others
  read are kept: `zBase, lastShift, tCamSnap, islandArcStep, juncWorld, key, cols, view, coastView, mainlandGeometry`.
- People, animals and vehicles know nothing of the water today. Feet, wheels and splashes start from nothing, so all of
  that starts in Rust.

## Left in TypeScript, and why

Uniforms, buffers, passes and the copy of the ocean's frame into WebGL are GPU calls. That copy is 9.3 MB a frame on High
and 16.6 MB on Ultra (by size of the picture), and has never been timed alone.

## Not read for this list

`plankton.ts` and `seaLayout.ts` in full, and the vendored river solver.
