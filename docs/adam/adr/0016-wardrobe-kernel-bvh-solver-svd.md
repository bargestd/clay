# ADR-0016: The Wardrobe's geometry kernel: our own BVH, conjugate-gradient solver and 3×3 SVD

Status: proposed (Wardrobe Phase 0, task 0.6), for Kobina's review at 0.8. 21 Nov 2026. It decides what Phase B
builds in `wasm/accra-human/src/wardrobe/geom/` (the folder PROMPT's Phase B owns; Phase 0 wrote `kernel/`, renamed in Phase A). Nothing is built yet. Reversible: the kernel sits behind the
module's own functions, so another implementation can replace it without touching the callers.

## Context

- **W14:** the kernel and the fit are Rust in `wasm/accra-human`, run in a worker and from Node, as one
  implementation.
- **I4 (determinism):** the same body, garment and stack give bit-identical output.
- **The crate's rule** (`Cargo.toml`, PROMPT §2.1): every dependency is pinned to the version in Clay's lockfiles, and a
  new crate is Clay's decision, which needs an ADR.
- **What the fit needs:**
  - **Closest point on the body, with triangle id and barycentrics.** Binding §7.1, push-out §7.4, the weight
    transfer's match test §7.6.
  - **Every triangle within a radius, or the k nearest.** The several anchors of §7.2 and the candidate search for
    each vertex.
  - **Ray casts.** Hide masks §7.8 at import, and inside or outside tests.
  - **A sparse symmetric solve.** The relaxation §7.4, and the weight inpainting §7.6: minimise −L + L·M⁻¹·L with the
    known weights fixed, one right-hand side per bone.
  - **The best rotation of a point set (Kabsch, §7.5).** Rigid groups, and the importer's align step.
- **Sizes:** a garment of up to 20k vertices; the body hm08, with 13,380 vertices and 26,756 triangles; the cage, with
  1–2k vertices.
- **Budgets** (§13.1): 8 ms a garment fitted in the worker, 10 s to import a garment.
- **The recon** (`wardrobe/00-recon.md` §3.1) on Clay's `wasm/remesh-core`:
  - `Bvh::closest(p, max_d2)` returns the triangle id and barycentrics, and `Bvh::ray` gives the first hit.
  - It has no k-nearest or radius query.
  - Its traversal stacks are fixed at 96 entries and silently drop nodes beyond that.
  - It depends on quadrs (and so glam), which can't be switched off.
  - Clay doesn't build it; it is a copy of Kobina's remesher kept for the record.
  - As a `path =` dependency it adds no crate Clay lacks, but our lockfile gains three packages, and its `Remesher`
    wasm exports would probably end up in `accra_human.wasm`.

## Decision

### BVH: ours, modelled on remesh-core's API

`geom/bvh.rs` will be about 300 lines.

- **Build:** a median split on the longest axis. It sorts by centroid with ties broken by triangle id, so the tree is
  the same on every run and machine. 4 triangles a leaf. Positions in f32, as the bakes are.
- **`closest(p, max_d2) -> Option<Near { tri, bary: [f32; 3], point, d2 }>`**: the same shape as remesh-core's, so the
  two can be swapped. The point-to-triangle test is Ericson's, as `math.rs:116` and `contract.ts`'s `closestBary` are.
- **`within(p, r, out: &mut Vec<Near>)`** and **`nearest_k(p, k, out)`**: the queries remesh-core lacks.
  - Results are sorted by distance, then by triangle id, so ties are deterministic.
  - The caller passes the output vector, so nothing is allocated in a hot loop.
- **`ray(o, d, tmax, accept) -> Option<Hit>`**: first hit, filtered per triangle. Also **`ray_all`**, for parity tests
  of inside and outside.
- **Traversal stacks grow** (a `Vec` kept between calls) instead of dropping nodes.
- **Refit:** a refit with the same topology, for the same body at another pose or shape, so the tree is not rebuilt.
- **Tests:**
  - against brute force on random points round hm08 and the test garments: the same triangle and distance, to 1e-6;
  - `within` and `nearest_k` against sorted brute force;
  - a determinism hash over a fixed query set.

**Not remesh-core:**

- it lacks the radius and k-nearest queries;
- its fixed stacks can drop nodes silently;
- it would pull quadrs, glam and the remesher's exports into our build for one structure;
- it is a record copy that Clay doesn't build, so it could drift from Kobina's remesher.

Keeping the same `closest` signature leaves the door open to sharing one later, if Kobina wants one crate for both.

### Sparse solver: conjugate gradient, ours

`geom/cg.rs` will be about 150 lines.

- Matrices in CSR, built once per garment at import, with a row-major fill in fixed order.
- Jacobi-preconditioned conjugate gradient in **f64**:
  - a relative tolerance of 1e-8 and an iteration cap, with the residual reported;
  - sums in fixed order, with no parallel reductions, so it is deterministic.
- Several right-hand sides share the matrix and preconditioner (one per bone in §7.6).
- **Inpainting** is solved on the unknown block only: fixing the known weights leaves a symmetric positive-definite
  system. It is set up as Abdrashitov et al. 2023 do, with cotangent L and lumped M (`research.md`).
- **Tests:**
  - a 1D and a 2D Poisson problem against their analytic solutions;
  - random SPD systems against a dense Cholesky in the test;
  - inpainting on a strip whose weights must come out linear.

**Not a crate** (sprs, nalgebra-sparse, faer): any of them is a new dependency for Clay to approve, and CG is short and
well understood. A direct sparse Cholesky would be faster for many right-hand sides; it is held back until a bench
shows CG over budget.

### 3×3 SVD: ours

`geom/svd3.rs` will be about 120 lines.

- **Cyclic Jacobi eigen-decomposition of AᵀA in f64**, with a fixed number of sweeps (8) and an early exit on a fixed
  threshold, then U = A·V·Σ⁻¹ with Gram-Schmidt for small singular values.
- **Kabsch:** R = U·diag(1, 1, det(U·Vᵀ))·Vᵀ, so a reflection is never returned.
- **Degenerate groups:**
  - a group of collinear points keeps the twist about its line from the previous pose (or the identity);
  - a group of one point translates only.
- **Tests:**
  - random rotations and scales recovered to 1e-10;
  - reflections refused;
  - coplanar and collinear point sets.
  - I6's 0.5 mm RMS gate runs on the test garments' buttons, brim, soles and frames.

McAdams et al.'s 2011 f32 method is the faster choice if a bench needs it. The f64 version is first because it is
simple and exact enough.

## As built (Phase B, 21 Nov 2026)

Phase B built this, in `geom/` (about 1,400 lines with tests), with three changes:

- **The traversal stacks are fixed at 64 entries, not grown.** A median split keeps the tree balanced, so its depth is
  ceil(log2(t / 4)) + 1. hm08's is 14, and 64 holds any mesh under 2⁶² triangles. The depth is asserted at build, so
  no query can drop a node and none allocates.
- **The SVD's singular values are |A·vᵢ|, not √λᵢ of AᵀA.** The square root kept only half the digits of a small
  singular value. On points that lie exactly on a line, that left Gram-Schmidt a zero column, and the rotation was not
  orthonormal (a test caught it).
- **The Jacobi runs up to 12 sweeps**, not 8, with the same early exit.

Measured (`examples/wardrobe_geom_bench.rs`, native, median of 5; `docs/adam/wardrobe/phase-b/bench.json`):

| Operation | Time |
| --- | --- |
| BVH build, hm08 | 4.5 ms |
| BVH refit | 0.4 ms |
| Closest point | 2.0 µs a query (0.9 µs within 2 cm) |
| 4 nearest cage triangles | 1.6 µs |
| Signed distance within 2 cm | 1.0 µs |
| Ray | 0.26 µs |
| One bone's inpainting, 20k vertices | 4.3 ms (45 iterations to 1e-8) |
| Kabsch, 12 points | 0.39 µs |

## Consequences

- No new crate, and our lockfile unchanged: `npm run check-clay` and `--locked` builds keep passing.
- About 600 lines of kernel, each piece tested against brute force or an analytic answer, in Phase B.
- The Node tools' JavaScript stand-ins are measuring aids only, not the kernel: the uniform grid in `contract.ts`'s
  `TriIndex`, used by `check.mjs`, and the push-out in `test_garments.mjs`.

## Open

- Whether Kobina wants one shared BVH crate for the remesher and the Wardrobe later. If so, it is a Clay decision.
