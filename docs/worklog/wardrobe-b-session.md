# Wardrobe Phase B session (21 Nov 2026)

Phase B: the geometry kernel (B1–B8), in `wasm/accra-human/src/wardrobe/geom/`, as ADR-0016 decided. No dependency
was added, and Clay was not touched. The phases run on without a stop (Kobina at 0.8).

## Built

| File | Task | What it does |
| --- | --- | --- |
| `vec.rs` | | f32 3-vectors, as the bakes are; Ericson's closest point on a triangle |
| `bvh.rs` | B1 | median-split BVH (ties by triangle id); closest point with triangle and barycentrics; every triangle within a radius; the k nearest, with a filter (§7.2's region-consistent candidates); first ray hit and every hit; refit |
| `frame.rs` | B2 | §7.1's triangle frames, encode and decode; vertex frames for §7.3's detail (each one's tangent is set by the topology, so it is the same on every body) |
| `laplacian.rs` | B3 | uniform and cotangent Laplacians as positive semi-definite matrices; lumped mass; smoothing with pins, Jacobi style, so vertex order doesn't matter |
| `csr.rs`, `cg.rs` | B4 | CSR from triplets in a fixed order; Jacobi PCG in f64 with its residual reported; the Dirichlet solve (§7.6's inpainting, the relaxation), set up once and solved for many right-hand sides |
| `svd3.rs` | B5 | 3×3 SVD by Jacobi on AᵀA; Kabsch with the reflection guard and rigidScaled's clamp; points on a line turn by the shortest arc; one point only translates |
| `sdf.rs` | B6 | signed distance from the BVH's closest point and angle-weighted pseudo-normals |
| `strain.rs` | B7 | §7.9's strain from the 2×2 deformation gradient's singular values |
| `examples/wardrobe_geom_bench.rs` | B8 | the bench |

There are 25 tests in all (B8): brute force on hm08 for the BVH, analytic answers for the rest.

- **BVH:** closest, radius, k nearest, rays and every hit match brute force; a refit answers as a rebuild does.
- **Frames:** exact under rigid motions.
- **Laplacians:** constants are free; on a flat mesh the cotangent L is zero on linear functions; equilateral triangles
  get 1/√3.
- **Inpainting:** a strip comes out linear.
- **Solver:** 1D Poisson to second order; a harmonic quadratic exactly; random SPD systems as a dense Cholesky solves
  them.
- **SVD:** 500 random matrices, rank 2 among them, reconstructed; Kabsch recovers rotations and scales, never returns a
  reflection, and handles coplanar, collinear and one-point groups.
- **Signed distance:** a sphere's to within its faceting; the sign agrees with ray parity on hm08.
- **Strain:** rigid motions, stretches and shears.

## What the tests caught

- **The SVD's small singular values.** Taken as √λ of AᵀA, a singular value of zero came out near 1e-8·σ₁. On
  collinear points Gram-Schmidt was then left a zero vector, and Kabsch returned a matrix that was not a rotation. σ is
  now |A·v|, and a vanished column is completed by a cross product (ADR-0016's As built).
- **The ray test** aimed at random and hit the body too rarely to test much. It now aims at the body.
- **Two tolerances** were tighter than f32 positions allow.

## Measured (native, median of 5; `docs/adam/wardrobe/phase-b/bench.json`)

| Operation | Time |
| --- | --- |
| BVH build, hm08 | 4.5 ms (depth 14) |
| Refit | 0.41 ms |
| Closest point | 2.0 µs a query; 0.92 µs within 2 cm |
| 4 nearest on the cage | 1.6 µs |
| Within 3 cm | 9.4 µs (154 triangles each) |
| Ray | 0.26 µs |
| Signed distance within 2 cm | 1.0 µs |
| One bone's inpainting, 20k vertices, 30 % known | 4.3 ms, 45 iterations |
| A Dirichlet solve on hm08 | 3.7 ms |
| Kabsch, 12 points | 0.39 µs |

## For Phase C

**The fit's budget is tight.** §13.1 allows 8 ms to fit one editor garment, and a top may have 12k triangles, about
6k vertices. At 1 µs a signed-distance query, pushing out every vertex would take most of the budget before wasm's
slowdown.

So the push-out (§7.4) tests only the vertices that can reach the skin. The binding gives each vertex its height over
the cage (the offset's n), and with the skin within 15 mm of the cage (Phase A), a vertex higher than that plus ε
can't penetrate.

The anchors (§7.2) are found at import, not at fit time, so the 1.6 µs nearest-k query is an import cost.
