# The generation module made smaller (20 Dec 2026)

Kobina, on the roads port: the module every generation worker loads went from 699 to 1,016 KB; "that's a huge jump. why? can't you reduce it. aren't you making unnecessary copies".

## What filled it

By function, before wasm-opt (`accra_gen.wasm` keeps its names; 1,016 KB after it):

- **174 KB: copies of the standard library's sort.** `sort_by` is generic over its closure, so each place that calls it gets 5 to 8 KB of its own. Most of these lists are the few crossings of one edge.
- **About 20 KB: the printing of numbers**, for the message of `clamp` with limits not known beforehand, and two debug prints in `skeleton.rs`.
- About 224 KB: the roads port itself. The rest was there before it.

## What was done

- `wasm/accra-ground/src/small.rs`: one small stable sort (insertion, then merges), its two plain forms for numbers, and a `clamp` with no message. Used in accra-ground and accra-gen in place of the standard ones. **Use these in new kernels.**
- The debug prints of `skeleton.rs` are in the tests only.

| | before | after |
|---|---|---|
| accra_gen with the roads port and the other sessions' work (working copy) | 1,016 KB (397 KB gzip) | 858 KB (354 KB gzip) |
| accra_ground there | 113 KB | 92 KB |
| accra_gen as committed, without them | 545 KB | 468 KB |
| accra_ground as committed | 88 KB | 75 KB |

## Proof

A stable order is one order only; `small.rs` is tested against the standard sort and clamp. `portcheck --all` over the city, all ten kinds of job, the module before against after: every value the same. 48 made-up chunks of walls with 671 crashes: the same. The commit's own files, against HEAD: the same over 496 chunks and those crashes.

## Not taken

Measured with `portcheck --bench`, against `opt-level = 3`:

- `opt-level = 2`: 765 KB (325 KB gzip), but road collision 18.9 -> 20.0 ms and base collision 7.2 -> 7.9 ms at the densest chunks.
- `opt-level = "s"`: 738 KB, walls 3.7 -> 8.1 ms (the machine was loaded in part of that run).

The small sort and clamp cost no time that shows. Loading time was not measured.
